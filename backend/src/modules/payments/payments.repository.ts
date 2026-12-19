import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import type { Executor, Transaction } from '../../db/client.js';
import { bookings, payments } from '../../db/schema.js';

export async function findByReference(db: Executor, reference: string) {
  const [row] = await db.select().from(payments).where(eq(payments.paymentId, reference));
  return row;
}

export async function findByBooking(db: Executor, bookingId: string) {
  const [row] = await db.select().from(payments).where(eq(payments.bookingId, bookingId));
  return row;
}

export async function insert(tx: Transaction, values: typeof payments.$inferInsert) {
  await tx.insert(payments).values(values);
}

export async function markRefunded(db: Executor, bookingId: string, refundId: string) {
  await db.update(payments).set({ refundId }).where(eq(payments.bookingId, bookingId));
}

/** Payments for bookings that no longer stand, whose refund has not gone through yet. */
export function unrefunded(db: Executor, provider: string, limit: number) {
  return db
    .select({
      bookingId: payments.bookingId,
      paymentId: payments.paymentId,
      amount: payments.amount,
    })
    .from(payments)
    .innerJoin(bookings, eq(bookings.id, payments.bookingId))
    .where(
      and(
        isNull(payments.refundId),
        eq(payments.provider, provider),
        inArray(bookings.status, ['cancelled', 'expired']),
      ),
    )
    .limit(limit);
}

/** Which of these bookings have had their money returned. */
export async function refunded(db: Executor, bookingIds: string[]) {
  if (!bookingIds.length) return new Set<string>();
  const rows = await db
    .select({ bookingId: payments.bookingId })
    .from(payments)
    .where(and(inArray(payments.bookingId, bookingIds), isNotNull(payments.refundId)));
  return new Set(rows.map((row) => row.bookingId));
}
