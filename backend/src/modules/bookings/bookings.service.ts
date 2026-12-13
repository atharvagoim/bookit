import type { Database } from '../../db/client.js';
import type { BookingRow, EventRow } from '../../db/schema.js';
import {
  AppError,
  conflict,
  forbidden,
  notFound,
  PG_UNIQUE_VIOLATION,
  pgErrorCode,
  validationError,
} from '../../shared/errors.js';
import { multiplyMoney } from '../../shared/money.js';
import type { Clock, Pagination } from '../../shared/validation.js';
import { coverUrls } from '../events/covers.js';
import { EventCache } from '../events/events.cache.js';
import type { PaymentGateway, PaymentToken } from '../payments/gateway.js';
import * as paymentsRepository from '../payments/payments.repository.js';
import * as eventsRepository from '../events/events.repository.js';
import { hasStarted, isCancellable } from './booking.rules.js';
import { bySeat, hasSeatMap, isSeat, rowsFor } from './seat-map.js';
import * as repository from './bookings.repository.js';
import {
  capacities,
  groundOf,
  showOf,
  STANDS,
  standPrice,
  standSeats,
  tierCapacities,
  TIERS,
} from './stands.js';

interface BookCommand {
  userId: string;
  eventId: string;
  tickets: number;
  /** Given for films, already in seat order. */
  seats?: string[];
  /** Given for cricket and football. */
  stand?: string;
  /** The gateway token, when the booking costs money. */
  payment?: PaymentToken;
  /** Only work out the price: everything is checked, then undone. */
  quoteOnly?: boolean;
  idempotencyKey?: string;
}

const keyReused = () =>
  conflict('IDEMPOTENCY_KEY_REUSED', 'This Idempotency-Key was used for a different booking');

/** Thrown to roll a quote back, carrying what was asked for. */
class Quote {
  constructor(readonly amount: string) {}
}

export class BookingsService {
  constructor(
    private readonly db: Database,
    private readonly clock: Clock,
    private readonly cache: EventCache = new EventCache(),
    /** Absent: bookings are not charged. */
    private readonly payments?: PaymentGateway,
  ) {}

  /**
   * Books tickets atomically. The event row lock makes concurrent requests queue, so each
   * one sees the seat count left by the previous commit and a retry sees the original booking.
   */
  async book(command: BookCommand) {
    const result = await this.bookInDatabase(command);
    // After the commit: the seat count that listings show has changed.
    if (!result.replayed) await this.cache.changed(command.eventId);
    return result;
  }

  /**
   * What a booking would cost, by the very rules that would make it: it is run and rolled back,
   * so nothing is held. Then an order for that amount is made with the provider.
   */
  async order(command: Omit<BookCommand, 'payment' | 'idempotencyKey' | 'quoteOnly'>) {
    if (!this.payments?.createOrder) throw notFound('Payment order');
    try {
      await this.bookInDatabase({ ...command, quoteOnly: true });
    } catch (error) {
      if (!(error instanceof Quote)) throw error;
      const { userId, eventId } = command;
      return this.payments.createOrder({ amount: error.amount, userId, eventId });
    }
    throw notFound('Payment order');
  }

  /** The booking itself never reads the cache: the locked database row decides. */
  private async bookInDatabase(command: BookCommand) {
    const { userId, eventId, tickets, seats, stand, idempotencyKey } = command;
    try {
      return await this.db.transaction(async (tx) => {
        const now = this.clock();
        // One statement checks and takes the seats. It locks the event row until commit, so
        // concurrent requests queue here and each sees what the one before it left.
        const reserved = await eventsRepository.reserveSeats(tx, eventId, tickets, now);
        const event = reserved ?? (await eventsRepository.findById(tx, eventId));
        if (!event) throw notFound('Event');
        if (hasSeatMap(event.category) !== Boolean(seats)) {
          const message = seats ? 'This event has no seat map' : 'Choose your seats for this film';
          throw validationError([{ field: 'seats', message }]);
        }
        const ground = groundOf(event);
        // A match needs a stand. A show's ticket type is optional: without one it sells by number.
        const show = showOf(event);
        const offered = ground ? STANDS[ground] : show ? TIERS[show] : [];
        const chosenStand = offered.find((s) => s.code === stand);
        if (ground ? !chosenStand : stand && !chosenStand) {
          const message = offered.length
            ? 'Choose one of the types offered'
            : 'This event has one price';
          throw validationError([{ field: 'stand', message }]);
        }

        if (idempotencyKey) {
          const previous = await repository.findByIdempotencyKey(tx, userId, idempotencyKey);
          if (previous) {
            if (previous.eventId !== eventId || previous.tickets !== tickets) throw keyReused();
            const held = await this.seatsFor(tx, previous.id);
            const same = stand
              ? held.every((seat) => seat.startsWith(`${stand}-`))
              : held.join() === (seats ?? []).join();
            if (!same) throw keyReused();
            // A retry: give back what this attempt just took.
            if (reserved) await eventsRepository.adjustAvailableSeats(tx, eventId, tickets);
            return { booking: this.toDto(previous, event, held), replayed: true };
          }
        }

        if (!reserved) {
          if (hasStarted(event.eventDate, now)) {
            throw conflict('EVENT_STARTED', 'This event has already started and cannot be booked');
          }
          if (event.availableSeats === 0) throw conflict('SOLD_OUT', 'This event is sold out');
          throw conflict(
            'INSUFFICIENT_SEATS',
            `Only ${event.availableSeats} seat(s) are still available`,
            { availableSeats: event.availableSeats },
          );
        }

        if (seats) {
          if (!seats.every((seat) => isSeat(seat, reserved.totalSeats))) {
            throw validationError([{ field: 'seats', message: 'That seat is not in this hall' }]);
          }
          // Safe to check then insert: the event row stays locked until commit.
          const taken = new Set(await repository.takenSeats(tx, eventId));
          const gone = seats.filter((seat) => taken.has(seat));
          if (gone.length) {
            throw conflict('SEAT_TAKEN', `Already booked: ${gone.join(', ')}. Choose again`, {
              seats: gone,
            });
          }
        }

        const assigned = chosenStand
          ? await this.assignStandSeats(tx, chosenStand.code, reserved, tickets)
          : seats;
        const price = chosenStand
          ? standPrice(reserved.ticketPrice, chosenStand)
          : reserved.ticketPrice;

        // Charged before anything is written, so a refusal rolls the seats straight back. The mock
        // answers at once; a real provider needs a hold-then-confirm step, so that the event row
        // is not locked while it is called.
        const total = multiplyMoney(price, tickets);
        if (command.quoteOnly) throw new Quote(total);
        const paid = await this.charge(tx, total, command);

        const booking = await repository.insert(tx, {
          userId,
          eventId,
          tickets,
          unitPriceSnapshot: price,
          totalPrice: multiplyMoney(price, tickets),
          idempotencyKey,
          bookedAt: now,
        });
        if (assigned) await repository.insertSeats(tx, booking.id, eventId, assigned);
        if (paid) await paymentsRepository.insert(tx, { ...paid, bookingId: booking.id });
        return {
          booking: {
            ...this.toDto(booking, reserved, assigned ?? []),
            ...(paid && { paymentReference: paid.paymentId }),
          },
          replayed: false,
        };
      });
    } catch (error) {
      if (error instanceof Quote) throw error;
      // Same key raced across two different events: the unique index rejected the second.
      if (pgErrorCode(error) === PG_UNIQUE_VIOLATION) throw keyReused();
      throw error;
    }
  }

  async cancel(userId: string, bookingId: string) {
    const cancelled = await this.cancelInDatabase(userId, bookingId);
    await this.cache.changed(cancelled.eventId);
    return { ...cancelled, refunded: await this.refund(bookingId) };
  }

  private cancelInDatabase(userId: string, bookingId: string) {
    return this.db.transaction(async (tx) => {
      // Unlocked read to find the event, then lock event before booking: the same order
      // as book(), which rules out deadlocks between the two.
      const found = await repository.findById(tx, bookingId);
      if (!found) throw notFound('Booking');
      if (found.userId !== userId) throw forbidden('You can only cancel your own bookings');

      const event = await eventsRepository.lockById(tx, found.eventId);
      const booking = await repository.lockById(tx, bookingId);
      if (!event || !booking) throw notFound('Booking');

      if (booking.status === 'cancelled') {
        throw conflict('ALREADY_CANCELLED', 'This booking has already been cancelled');
      }
      const now = this.clock();
      if (hasStarted(event.eventDate, now)) {
        throw conflict('EVENT_STARTED', 'Bookings cannot be cancelled after the event starts');
      }

      const cancelled = await repository.markCancelled(tx, bookingId, now);
      await eventsRepository.adjustAvailableSeats(tx, event.id, booking.tickets);
      await repository.releaseSeats(tx, bookingId, now);
      return this.toDto(cancelled, event, await this.seatsFor(tx, bookingId));
    });
  }

  /** Newest first. With a limit, only as many are read. */
  async listMine(userId: string, limit?: number) {
    const rows = await repository.listForUser(this.db, userId, limit);
    const ids = rows.map(({ booking }) => booking.id);
    const [seats, covers, returned] = await Promise.all([
      repository.seatsOf(this.db, ids),
      this.coversOf(rows),
      paymentsRepository.refunded(this.db, ids),
    ]);
    return rows.map(({ booking, event }) => ({
      ...this.toDto(booking, event, seats.get(booking.id), covers.get(event.id)),
      refunded: returned.has(booking.id),
    }));
  }

  /** The hall of a film and the seats already gone. */
  async seatMap(eventId: string) {
    const event = await eventsRepository.findById(this.db, eventId);
    if (!event || !hasSeatMap(event.category)) throw notFound('Seat map');
    const taken = await repository.takenSeats(this.db, eventId);
    return { rows: rowsFor(event.totalSeats), taken: taken.sort(bySeat) };
  }

  /** The lowest free numbers in the stand. Safe: the event row is locked until commit. */
  private async assignStandSeats(
    tx: Parameters<typeof repository.takenSeats>[0],
    code: string,
    event: EventRow,
    tickets: number,
  ) {
    const capacity = this.roomIn(event).get(code)!;
    const used = standSeats(code, await repository.takenSeats(tx, event.id));
    const free: string[] = [];
    for (let n = 1; n <= capacity && free.length < tickets; n++) {
      if (!used.has(n)) free.push(`${code}-${n}`);
    }
    if (free.length < tickets) {
      const available = Math.max(0, capacity - used.size);
      throw conflict('STAND_FULL', `Only ${available} seat(s) are left in that stand`, {
        available,
      });
    }
    return free;
  }

  private roomIn(event: EventRow) {
    const ground = groundOf(event);
    if (ground) return capacities(ground, event.totalSeats);
    return tierCapacities(showOf(event)!, event.totalSeats);
  }

  /** A match's stands or a show's ticket types, with prices and how much room each has. */
  async stands(eventId: string) {
    const event = await eventsRepository.findById(this.db, eventId);
    const ground = event && groundOf(event);
    // A free show has nothing to choose between.
    const show = event && Number(event.ticketPrice) > 0 ? showOf(event) : null;
    const kind = ground ?? show;
    if (!event || !kind) throw notFound('Stand map');
    const taken = await repository.takenSeats(this.db, eventId);
    const room = this.roomIn(event);
    return {
      ground: kind,
      stands: (ground ? STANDS[ground] : TIERS[show!]).map((stand) => {
        const capacity = room.get(stand.code)!;
        const free = capacity - standSeats(stand.code, taken).size;
        return {
          code: stand.code,
          name: stand.name,
          price: standPrice(event.ticketPrice, stand),
          capacity,
          available: Math.max(0, Math.min(free, event.availableSeats)),
        };
      }),
    };
  }

  private async charge(
    tx: Parameters<typeof paymentsRepository.findByReference>[0],
    amount: string,
    { payment: token, userId, eventId }: BookCommand,
  ) {
    if (!this.payments || Number(amount) === 0) return null;
    if (!token) throw new AppError(402, 'PAYMENT_REQUIRED', 'Pay to complete this booking');
    const used =
      typeof token !== 'string' && (await paymentsRepository.findByReference(tx, token.paymentId));
    if (used) {
      throw new AppError(402, 'PAYMENT_ALREADY_USED', 'That payment has already been used');
    }
    const { reference, orderId } = await this.payments.charge({ amount, token, userId, eventId });
    return { provider: this.payments.provider, paymentId: reference, orderId, amount };
  }

  /**
   * Returns the money after a cancellation has been committed. A failure leaves the booking
   * cancelled and unrefunded, to be settled by hand from the provider's dashboard.
   */
  private async refund(bookingId: string) {
    const payment = this.payments && (await paymentsRepository.findByBooking(this.db, bookingId));
    // A payment taken by another provider cannot be returned by this one.
    if (!payment || payment.provider !== this.payments!.provider) return false;
    try {
      const { refundId } = await this.payments!.refund(payment.paymentId, payment.amount);
      await paymentsRepository.markRefunded(this.db, bookingId, refundId);
      return true;
    } catch {
      return false;
    }
  }

  private async seatsFor(db: Parameters<typeof repository.seatsOf>[0], bookingId: string) {
    return (await repository.seatsOf(db, [bookingId])).get(bookingId) ?? [];
  }

  async listAll(pagination: Pagination) {
    const { rows, total } = await repository.listAll(this.db, pagination);
    const [seats, covers] = await Promise.all([
      repository.seatsOf(
        this.db,
        rows.map(({ booking }) => booking.id),
      ),
      this.coversOf(rows),
    ]);
    return {
      data: rows.map(({ booking, event, customer }) => ({
        ...this.toDto(booking, event, seats.get(booking.id), covers.get(event.id)),
        customer,
      })),
      meta: { ...pagination, total },
    };
  }

  private coversOf(rows: { event: EventRow }[]) {
    return coverUrls(this.db, [...new Set(rows.map(({ event }) => event.id))]);
  }

  private toDto(booking: BookingRow, event: EventRow, seats: string[] = [], cover?: string) {
    const ground = groundOf(event);
    const show = showOf(event);
    const offered = ground ? STANDS[ground] : show ? TIERS[show] : [];
    const code = seats[0]?.split('-')[0];
    return {
      stand: offered.find((s) => s.code === code)?.name ?? null,
      seats: [...seats].sort(bySeat),
      id: booking.id,
      eventId: booking.eventId,
      tickets: booking.tickets,
      unitPrice: booking.unitPriceSnapshot,
      totalPrice: booking.totalPrice,
      status: booking.status,
      bookedAt: booking.bookedAt.toISOString(),
      cancelledAt: booking.cancelledAt?.toISOString() ?? null,
      cancellable: isCancellable(booking.status, event.eventDate, this.clock()),
      event: {
        id: event.id,
        eventCode: event.eventCode,
        name: event.name,
        venue: event.venue,
        category: event.category,
        eventDate: event.eventDate.toISOString(),
        cover: cover ?? null,
      },
    };
  }
}
