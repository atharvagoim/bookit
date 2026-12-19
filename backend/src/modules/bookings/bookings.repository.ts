import { and, asc, count, desc, eq, inArray, isNull, lte, sql } from 'drizzle-orm';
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

/** Booked, or booked and then cancelled: what a customer or an admin sees as a booking. */
const settled = inArray(bookings.status, ['confirmed', 'cancelled']);

export async function findByOrder(db: Executor, orderId: string) {
  const [row] = await db.select().from(bookings).where(eq(bookings.orderId, orderId));
  return row;
}

export async function setOrder(db: Executor, id: string, orderId: string) {
  await db.update(bookings).set({ orderId }).where(eq(bookings.id, id));
}

export async function markConfirmed(tx: Transaction, id: string) {
  const [row] = await tx
    .update(bookings)
    .set({ status: 'confirmed', holdExpiresAt: null })
    .where(eq(bookings.id, id))
    .returning();
  return row!;
}

/** Holds that have run out, oldest first. */
export function overdueHolds(db: Executor, now: Date, limit: number) {
  return db
    .select({ id: bookings.id, eventId: bookings.eventId, orderId: bookings.orderId })
    .from(bookings)
    .where(and(eq(bookings.status, 'pending'), lte(bookings.holdExpiresAt, now)))
    .orderBy(asc(bookings.holdExpiresAt))
    .limit(limit);
}

/**
 * Ends pending holds for one event and gives their seats back. Run with the event row locked.
 * Without `ids`, every hold of the event that has run out; with `now: null`, those given at once.
 * The key is let go, so that trying again with it makes a fresh hold.
 */
export async function expireHolds(
  tx: Transaction,
  eventId: string,
  { now, ids }: { now: Date | null; ids?: string[] },
) {
  const ended = await tx
    .update(bookings)
    .set({ status: 'expired', idempotencyKey: null })
    .where(
      and(
        eq(bookings.eventId, eventId),
        eq(bookings.status, 'pending'),
        now ? lte(bookings.holdExpiresAt, now) : undefined,
        ids && inArray(bookings.id, ids),
      ),
    )
    .returning({ id: bookings.id, tickets: bookings.tickets });
  if (!ended.length) return 0;
  await tx
    .update(bookingSeats)
    .set({ releasedAt: now ?? sql`now()` })
    .where(
      inArray(
        bookingSeats.bookingId,
        ended.map((b) => b.id),
      ),
    );
  const seats = ended.reduce((sum, b) => sum + b.tickets, 0);
  await tx
    .update(events)
    .set({ availableSeats: sql`${events.availableSeats} + ${seats}`, updatedAt: sql`now()` })
    .where(eq(events.id, eventId));
  return ended.length;
}

/** Takes back the seats of a hold that ran out. Run with the event row locked. */
export async function retakeSeats(tx: Transaction, bookingId: string) {
  await tx
    .update(bookingSeats)
    .set({ releasedAt: null })
    .where(eq(bookingSeats.bookingId, bookingId));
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
    .where(and(eq(bookings.userId, userId), settled))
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
      .where(settled)
      .orderBy(desc(bookings.bookedAt))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ total: count() }).from(bookings).where(settled),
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
