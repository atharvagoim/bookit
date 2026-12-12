import type { Database } from '../../db/client.js';
import type { BookingRow, EventRow } from '../../db/schema.js';
import {
  conflict,
  forbidden,
  notFound,
  PG_UNIQUE_VIOLATION,
  pgErrorCode,
  validationError,
} from '../../shared/errors.js';
import { multiplyMoney } from '../../shared/money.js';
import type { Clock, Pagination } from '../../shared/validation.js';
import { EventCache } from '../events/events.cache.js';
import * as eventsRepository from '../events/events.repository.js';
import { hasStarted, isCancellable } from './booking.rules.js';
import { bySeat, hasSeatMap, isSeat, rowsFor } from './seat-map.js';
import * as repository from './bookings.repository.js';

interface BookCommand {
  userId: string;
  eventId: string;
  tickets: number;
  /** Given for films, already in seat order. */
  seats?: string[];
  idempotencyKey?: string;
}

const keyReused = () =>
  conflict('IDEMPOTENCY_KEY_REUSED', 'This Idempotency-Key was used for a different booking');

export class BookingsService {
  constructor(
    private readonly db: Database,
    private readonly clock: Clock,
    private readonly cache: EventCache = new EventCache(),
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

  /** The booking itself never reads the cache: the locked database row decides. */
  private async bookInDatabase({ userId, eventId, tickets, seats, idempotencyKey }: BookCommand) {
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

        if (idempotencyKey) {
          const previous = await repository.findByIdempotencyKey(tx, userId, idempotencyKey);
          if (previous) {
            if (previous.eventId !== eventId || previous.tickets !== tickets) throw keyReused();
            const held = await this.seatsFor(tx, previous.id);
            if (held.join() !== (seats ?? []).join()) throw keyReused();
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

        const booking = await repository.insert(tx, {
          userId,
          eventId,
          tickets,
          unitPriceSnapshot: reserved.ticketPrice,
          totalPrice: multiplyMoney(reserved.ticketPrice, tickets),
          idempotencyKey,
          bookedAt: now,
        });
        if (seats) await repository.insertSeats(tx, booking.id, eventId, seats);
        return { booking: this.toDto(booking, reserved, seats ?? []), replayed: false };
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
    return cancelled;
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

  async listMine(userId: string) {
    const rows = await repository.listForUser(this.db, userId);
    const seats = await repository.seatsOf(
      this.db,
      rows.map(({ booking }) => booking.id),
    );
    return rows.map(({ booking, event }) => this.toDto(booking, event, seats.get(booking.id)));
  }

  /** The hall of a film and the seats already gone. */
  async seatMap(eventId: string) {
    const event = await eventsRepository.findById(this.db, eventId);
    if (!event || !hasSeatMap(event.category)) throw notFound('Seat map');
    const taken = await repository.takenSeats(this.db, eventId);
    return { rows: rowsFor(event.totalSeats), taken: taken.sort(bySeat) };
  }

  private async seatsFor(db: Parameters<typeof repository.seatsOf>[0], bookingId: string) {
    return (await repository.seatsOf(db, [bookingId])).get(bookingId) ?? [];
  }

  async listAll(pagination: Pagination) {
    const { rows, total } = await repository.listAll(this.db, pagination);
    const seats = await repository.seatsOf(
      this.db,
      rows.map(({ booking }) => booking.id),
    );
    return {
      data: rows.map(({ booking, event, customer }) => ({
        ...this.toDto(booking, event, seats.get(booking.id)),
        customer,
      })),
      meta: { ...pagination, total },
    };
  }

  private toDto(booking: BookingRow, event: EventRow, seats: string[] = []) {
    return {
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
      },
    };
  }
}
