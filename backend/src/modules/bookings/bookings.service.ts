import { sql } from 'drizzle-orm';
import type { Database, Transaction } from '../../db/client.js';
import type { BookingRow, EventRow } from '../../db/schema.js';
import {
  conflict,
  forbidden,
  notFound,
  PG_UNIQUE_VIOLATION,
  pgErrorCode,
} from '../../shared/errors.js';
import { multiplyMoney } from '../../shared/money.js';
import type { Clock, Pagination } from '../../shared/validation.js';
import { EventCache } from '../events/events.cache.js';
import * as eventsRepository from '../events/events.repository.js';
import { hasStarted, isCancellable } from './booking.rules.js';
import * as repository from './bookings.repository.js';

interface BookCommand {
  userId: string;
  eventId: string;
  tickets: number;
  idempotencyKey?: string;
}

const keyReused = () =>
  conflict('IDEMPOTENCY_KEY_REUSED', 'This Idempotency-Key was used for a different booking');

export class BookingsService {
  constructor(
    private readonly db: Database,
    private readonly clock: Clock,
    private readonly cache: EventCache = new EventCache(),
    /** How long a booking waits for a busy event before asking the customer to retry. */
    private readonly lockTimeoutMs = 2000,
  ) {}

  /** Applies to this transaction only, so it works through any connection pooler. */
  private limitLockWait(tx: Transaction) {
    return tx.execute(sql`select set_config('lock_timeout', ${`${this.lockTimeoutMs}ms`}, true)`);
  }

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
  private async bookInDatabase({ userId, eventId, tickets, idempotencyKey }: BookCommand) {
    try {
      return await this.db.transaction(async (tx) => {
        await this.limitLockWait(tx);
        const now = this.clock();
        // One statement checks and takes the seats. It locks the event row until commit, so
        // concurrent requests queue here and each sees what the one before it left.
        const reserved = await eventsRepository.reserveSeats(tx, eventId, tickets, now);
        const event = reserved ?? (await eventsRepository.findById(tx, eventId));
        if (!event) throw notFound('Event');

        if (idempotencyKey) {
          const previous = await repository.findByIdempotencyKey(tx, userId, idempotencyKey);
          if (previous) {
            if (previous.eventId !== eventId || previous.tickets !== tickets) throw keyReused();
            // A retry: give back what this attempt just took.
            if (reserved) await eventsRepository.adjustAvailableSeats(tx, eventId, tickets);
            return { booking: this.toDto(previous, event), replayed: true };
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

        const booking = await repository.insert(tx, {
          userId,
          eventId,
          tickets,
          unitPriceSnapshot: reserved.ticketPrice,
          totalPrice: multiplyMoney(reserved.ticketPrice, tickets),
          idempotencyKey,
          bookedAt: now,
        });
        return { booking: this.toDto(booking, reserved), replayed: false };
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
      await this.limitLockWait(tx);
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
      return this.toDto(cancelled, event);
    });
  }

  async listMine(userId: string) {
    const rows = await repository.listForUser(this.db, userId);
    return rows.map(({ booking, event }) => this.toDto(booking, event));
  }

  async listAll(pagination: Pagination) {
    const { rows, total } = await repository.listAll(this.db, pagination);
    return {
      data: rows.map(({ booking, event, customer }) => ({
        ...this.toDto(booking, event),
        customer,
      })),
      meta: { ...pagination, total },
    };
  }

  private toDto(booking: BookingRow, event: EventRow) {
    return {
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
