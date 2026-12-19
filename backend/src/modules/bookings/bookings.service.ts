import type { Logger } from 'pino';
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
import { holds, type PaymentGateway, type PaymentToken } from '../payments/gateway.js';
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
  /** Hold the seats for a payment still to come, instead of booking. */
  hold?: boolean;
  idempotencyKey?: string;
}

/** What paid for a held booking: from the checkout window, or looked up with the provider. */
export interface PaidWith {
  paymentId: string;
  orderId?: string;
  signature?: string;
}

const MINUTE = 60_000;

const keyReused = () =>
  conflict('IDEMPOTENCY_KEY_REUSED', 'This Idempotency-Key was used for a different booking');

const declined = () =>
  new AppError(402, 'PAYMENT_DECLINED', 'That payment could not be accepted. You were not booked');

export class BookingsService {
  constructor(
    private readonly db: Database,
    private readonly clock: Clock,
    private readonly cache: EventCache = new EventCache(),
    /** Absent: bookings are not charged. */
    private readonly payments?: PaymentGateway,
    private readonly options: { holdMinutes?: number; log?: Pick<Logger, 'warn' | 'error'> } = {},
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
   * Holds the seats for a few minutes, then makes the provider's order for exactly that booking.
   * The event row is locked only while the seats are taken, never while the provider is called.
   */
  async order(command: Omit<BookCommand, 'payment' | 'hold'>) {
    const gateway = this.payments;
    if (!holds(gateway)) throw notFound('Payment order');
    const { row, replayed } = await this.bookInDatabase({ ...command, hold: true });
    if (!replayed) await this.cache.changed(command.eventId);
    let orderId = row.orderId;
    if (!orderId) {
      try {
        ({ orderId } = await gateway.createOrder({
          amount: row.totalPrice,
          userId: row.userId,
          eventId: row.eventId,
          bookingId: row.id,
        }));
      } catch (error) {
        // Nothing can be paid for, so nothing is kept back.
        await this.release(row.eventId, row.id);
        throw error;
      }
      await repository.setOrder(this.db, row.id, orderId);
    }
    return {
      ...gateway.describeOrder(orderId, row.totalPrice),
      bookingId: row.id,
      holdExpiresAt: row.holdExpiresAt!.toISOString(),
    };
  }

  private async release(eventId: string, bookingId: string) {
    await this.db.transaction(async (tx) => {
      await eventsRepository.lockById(tx, eventId);
      await repository.expireHolds(tx, eventId, { now: null, ids: [bookingId] });
    });
    await this.cache.changed(eventId);
  }

  /** The booking itself never reads the cache: the locked database row decides. */
  private async bookInDatabase(command: BookCommand) {
    const { userId, eventId, tickets, seats, stand, idempotencyKey } = command;
    try {
      return await this.db.transaction(async (tx) => {
        const now = this.clock();
        // Holds that have run out give their seats back first, sweep or no sweep. Locking the
        // event here keeps the order that every change of seats uses: event, then booking.
        if (await eventsRepository.lockById(tx, eventId)) {
          await repository.expireHolds(tx, eventId, { now });
        }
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
            if (Boolean(command.hold) !== (previous.status === 'pending')) {
              if (previous.status !== 'confirmed') throw keyReused();
              throw conflict('ALREADY_PAID', 'This booking is paid for already. See My bookings');
            }
            // A retry: give back what this attempt just took.
            if (reserved) await eventsRepository.adjustAvailableSeats(tx, eventId, tickets);
            return { booking: this.toDto(previous, event, held), replayed: true, row: previous };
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

        // The mock is charged here, before anything is written, so a refusal rolls the seats
        // straight back; it answers at once. A provider paid in its own window holds instead.
        const total = multiplyMoney(price, tickets);
        if (command.hold && Number(total) === 0) {
          throw conflict('FREE_EVENT', 'This event is free, so there is nothing to pay');
        }
        const paid = command.hold ? null : await this.charge(tx, total, command);

        const minutes = this.options.holdMinutes ?? 10;
        const booking = await repository.insert(tx, {
          userId,
          eventId,
          tickets,
          unitPriceSnapshot: price,
          totalPrice: total,
          idempotencyKey,
          bookedAt: now,
          ...(command.hold && {
            status: 'pending' as const,
            holdExpiresAt: new Date(now.getTime() + minutes * MINUTE),
          }),
        });
        if (assigned) await repository.insertSeats(tx, booking.id, eventId, assigned);
        if (paid) await paymentsRepository.insert(tx, { ...paid, bookingId: booking.id });
        return {
          booking: {
            ...this.toDto(booking, reserved, assigned ?? []),
            ...(paid && { paymentReference: paid.paymentId }),
          },
          replayed: false,
          row: booking,
        };
      });
    } catch (error) {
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
      if (booking.status !== 'confirmed') {
        throw conflict(
          'NOT_CONFIRMED',
          'This booking was never paid for, so there is nothing to cancel',
        );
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

  /**
   * Turns a held booking into a booked one, once. From the browser after paying (with `buyer`),
   * from the provider's webhook, or from the sweep. The payment is checked and taken first, with
   * no lock held; then it is recorded under the same locks as booking and cancelling. A hold that
   * ran out is booked still if its seats are free, and refunded if they have gone.
   */
  async confirm(bookingId: string, paid: PaidWith, buyer?: string) {
    const gateway = this.payments;
    const found = await repository.findById(this.db, bookingId);
    if (!holds(gateway) || !found || (buyer !== undefined && found.userId !== buyer)) {
      throw notFound('Booking');
    }
    if (found.status === 'confirmed') return { ...(await this.settled(found)), replayed: true };
    if (found.status === 'cancelled' || !found.orderId) {
      throw conflict('NOT_PENDING', 'This booking is not waiting for a payment');
    }
    const { orderId } = found;
    if (buyer !== undefined) {
      const { signature } = paid;
      const genuine =
        paid.orderId === orderId &&
        signature !== undefined &&
        gateway.signed({ orderId, paymentId: paid.paymentId, signature });
      if (!genuine) throw declined();
    }
    const record = {
      provider: gateway.provider,
      paymentId: paid.paymentId,
      orderId,
      amount: found.totalPrice,
      bookingId,
    };
    const due = { ...record, userId: found.userId, eventId: found.eventId };
    if ((await gateway.verify(due)) === 'authorized') {
      await gateway.capture(paid.paymentId, found.totalPrice);
    }

    const outcome = await this.db.transaction(async (tx) => {
      const event = await eventsRepository.lockById(tx, found.eventId);
      const booking = await repository.lockById(tx, bookingId);
      if (!event || !booking) throw notFound('Booking');
      if (booking.status === 'confirmed') return { kind: 'already' as const };
      let retaken = false;
      if (booking.status !== 'pending') {
        if (!(await this.canRetake(tx, booking, event))) {
          // Recorded, so that the refund can be tried again if it fails now.
          if (!(await paymentsRepository.findByBooking(tx, bookingId))) {
            await paymentsRepository.insert(tx, record);
          }
          return { kind: 'gone' as const };
        }
        await eventsRepository.adjustAvailableSeats(tx, event.id, -booking.tickets);
        await repository.retakeSeats(tx, bookingId);
        retaken = true;
      }
      const confirmed = await repository.markConfirmed(tx, bookingId);
      await paymentsRepository.insert(tx, record);
      return { kind: 'confirmed' as const, booking: confirmed, event, retaken };
    });

    if (outcome.kind === 'gone') {
      const refunded = await this.refund(bookingId);
      const message = refunded
        ? 'Your hold ran out and the seats have gone. Your payment has been refunded'
        : 'Your hold ran out and the seats have gone. Your payment will be refunded shortly';
      throw new AppError(409, 'HOLD_EXPIRED', message, { refunded });
    }
    if (outcome.kind === 'already') {
      const done = await this.settled(found);
      // Two payments for one booking: the one that came second goes back.
      if (done.booking.paymentReference !== paid.paymentId) {
        await this.payments!.refund(paid.paymentId, found.totalPrice).catch(() =>
          this.options.log?.error({ bookingId }, 'Second payment for a booking not refunded'),
        );
      }
      return { ...done, replayed: true };
    }
    if (outcome.retaken) await this.cache.changed(found.eventId);
    const seats = await this.seatsFor(this.db, bookingId);
    return {
      booking: {
        ...this.toDto(outcome.booking, outcome.event, seats),
        paymentReference: paid.paymentId,
      },
      userId: found.userId,
      replayed: false,
    };
  }

  /** A hold that ran out can be booked again only if all of its seats are still free. */
  private async canRetake(
    tx: Parameters<typeof repository.takenSeats>[0],
    booking: BookingRow,
    event: EventRow,
  ) {
    if (hasStarted(event.eventDate, this.clock())) return false;
    if (event.availableSeats < booking.tickets) return false;
    const seats = await this.seatsFor(tx, booking.id);
    if (!seats.length) return true;
    const taken = new Set(await repository.takenSeats(tx, event.id));
    return seats.every((seat) => !taken.has(seat));
  }

  /** A confirmed booking as the customer sees it, with what paid for it. */
  private async settled(row: BookingRow) {
    const [event, seats, payment] = await Promise.all([
      eventsRepository.findById(this.db, row.eventId),
      this.seatsFor(this.db, row.id),
      paymentsRepository.findByBooking(this.db, row.id),
    ]);
    const booking = { ...this.toDto(row, event!, seats), paymentReference: payment?.paymentId };
    return { booking, userId: row.userId };
  }

  /**
   * Run every few minutes or at least daily. Ends holds that have run out, unless the provider
   * says they were paid, in which case they are booked instead. Then tries again any refund that
   * failed before. Nothing is locked while the provider is asked.
   */
  async sweep(limit = 100) {
    const now = this.clock();
    const gateway = holds(this.payments) ? this.payments : undefined;
    const log = this.options.log;
    const ending = new Map<string, string[]>();
    let confirmed = 0;
    for (const hold of await repository.overdueHolds(this.db, now, limit)) {
      if (gateway && hold.orderId) {
        let paymentId: string | null;
        try {
          paymentId = await gateway.paidPayment(hold.orderId);
        } catch {
          // Not sure whether it was paid, so it is left for the next sweep.
          log?.warn({ bookingId: hold.id }, 'Could not check a hold with the payment provider');
          continue;
        }
        if (paymentId) {
          try {
            await this.confirm(hold.id, { paymentId });
            confirmed++;
            continue;
          } catch (error) {
            // A payment that is not good enough is no payment: the hold ends as unpaid.
            if (!(error instanceof AppError) || error.status >= 500) {
              log?.warn({ bookingId: hold.id }, 'Could not confirm a paid hold');
              continue;
            }
          }
        }
      }
      ending.set(hold.eventId, [...(ending.get(hold.eventId) ?? []), hold.id]);
    }

    let expired = 0;
    for (const [eventId, ids] of ending) {
      const ended = await this.db.transaction(async (tx) => {
        await eventsRepository.lockById(tx, eventId);
        return repository.expireHolds(tx, eventId, { now, ids });
      });
      if (ended) await this.cache.changed(eventId);
      expired += ended;
    }

    let refunded = 0;
    if (this.payments) {
      for (const { bookingId } of await paymentsRepository.unrefunded(
        this.db,
        this.payments.provider,
        20,
      )) {
        if (await this.refund(bookingId)) refunded++;
      }
    }
    return { confirmed, expired, refunded };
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
    if (!token || !this.payments.charge) {
      throw new AppError(402, 'PAYMENT_REQUIRED', 'Pay to complete this booking');
    }
    const used =
      typeof token !== 'string' && (await paymentsRepository.findByReference(tx, token.paymentId));
    if (used) {
      throw new AppError(402, 'PAYMENT_ALREADY_USED', 'That payment has already been used');
    }
    const { reference, orderId } = await this.payments.charge({ amount, token, userId, eventId });
    return { provider: this.payments.provider, paymentId: reference, orderId, amount };
  }

  /**
   * Returns the money for a booking that no longer stands, once that has been committed. A
   * failure leaves it unrefunded, and the sweep tries again.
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
      this.options.log?.warn({ bookingId }, 'Refund failed; the sweep will try again');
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
