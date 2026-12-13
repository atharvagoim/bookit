import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { Executor, Transaction } from '../../db/client.js';
import { bookings, bookingSeats, events, profiles, type BookingRow } from '../../db/schema.js';
import type { Pagination } from '../../shared/validation.js';

export async function findByIdempotencyKey(db: Executor, userId: string, key: string) {
  const [row] = await db
    .select()
    .from(bookings)
    .where(and(eq(bookings.userId, userId), eq(bookings.idempotencyKey, key)));
  return row;
}

export async function insert(tx: Transaction, values: typeof bookings.$inferInsert) {
  const [row] = await tx.insert(bookings).values(values).returning();
  return row!;
}

export async function findById(db: Executor, id: string): Promise<BookingRow | undefined> {
  const [row] = await db.select().from(bookings).where(eq(bookings.id, id));
  return row;
}

export async function lockById(tx: Transaction, id: string): Promise<BookingRow | undefined> {
  const [row] = await tx.select().from(bookings).where(eq(bookings.id, id)).for('update');
  return row;
}

export async function markCancelled(tx: Transaction, id: string, cancelledAt: Date) {
  const [row] = await tx
    .update(bookings)
    .set({ status: 'cancelled', cancelledAt })
    .where(eq(bookings.id, id))
    .returning();
  return row!;
}

export function listForUser(db: Executor, userId: string, limit?: number) {
  const found = db
    .select({ booking: bookings, event: events })
    .from(bookings)
    .innerJoin(events, eq(bookings.eventId, events.id))
    .where(eq(bookings.userId, userId))
    .orderBy(desc(bookings.bookedAt));
  return limit === undefined ? found : found.limit(limit);
}

export async function listAll(db: Executor, { page, limit }: Pagination) {
  const [rows, [totals]] = await Promise.all([
    db
      .select({
        booking: bookings,
        event: events,
        customer: { name: profiles.name, email: profiles.email },
      })
      .from(bookings)
      .innerJoin(events, eq(bookings.eventId, events.id))
      .innerJoin(profiles, eq(bookings.userId, profiles.id))
      .orderBy(desc(bookings.bookedAt))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ total: count() }).from(bookings),
  ]);
  return { rows, total: totals?.total ?? 0 };
}

/** Seats somebody holds now, for one event. */
export async function takenSeats(db: Executor, eventId: string): Promise<string[]> {
  const rows = await db
    .select({ seat: bookingSeats.seat })
    .from(bookingSeats)
    .where(and(eq(bookingSeats.eventId, eventId), isNull(bookingSeats.releasedAt)));
  return rows.map((row) => row.seat);
}

export async function insertSeats(
  tx: Transaction,
  bookingId: string,
  eventId: string,
  seats: string[],
) {
  await tx.insert(bookingSeats).values(seats.map((seat) => ({ bookingId, eventId, seat })));
}

export async function releaseSeats(tx: Transaction, bookingId: string, releasedAt: Date) {
  await tx.update(bookingSeats).set({ releasedAt }).where(eq(bookingSeats.bookingId, bookingId));
}

/** The seats of each booking, released ones included: they are part of its record. */
export async function seatsOf(db: Executor, bookingIds: string[]) {
  const found = new Map<string, string[]>();
  if (!bookingIds.length) return found;
  const rows = await db
    .select({ bookingId: bookingSeats.bookingId, seat: bookingSeats.seat })
    .from(bookingSeats)
    .where(inArray(bookingSeats.bookingId, bookingIds));
  for (const { bookingId, seat } of rows) {
    found.set(bookingId, [...(found.get(bookingId) ?? []), seat]);
  }
  return found;
}
