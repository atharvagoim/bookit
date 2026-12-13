import { eq, inArray, isNotNull, and } from 'drizzle-orm';
import type { Executor, Transaction } from '../../db/client.js';
import { payments } from '../../db/schema.js';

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

/** Which of these bookings have had their money returned. */
export async function refunded(db: Executor, bookingIds: string[]) {
  if (!bookingIds.length) return new Set<string>();
  const rows = await db
    .select({ bookingId: payments.bookingId })
    .from(payments)
    .where(and(inArray(payments.bookingId, bookingIds), isNotNull(payments.refundId)));
  return new Set(rows.map((row) => row.bookingId));
}
