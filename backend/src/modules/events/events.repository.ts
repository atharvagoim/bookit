import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  ilike,
  lte,
  or,
  sql,
  type SQL,
  inArray,
} from 'drizzle-orm';
import type { Executor, Transaction } from '../../db/client.js';
import { events, type EventRow } from '../../db/schema.js';
import type { Pagination } from '../../shared/validation.js';
import { MAX_SEATS, type SearchQuery } from './events.validators.js';

/** Treats %, _ and \ in user input literally. */
const contains = (value: string) => `%${value.replace(/[\\%_]/g, '\\$&')}%`;

async function paginate(
  db: Executor,
  where: SQL | undefined,
  { page, limit }: Pagination,
  order: SQL[] = [asc(events.eventDate)],
) {
  const [rows, [totals]] = await Promise.all([
    db
      .select()
      .from(events)
      .where(where)
      .orderBy(...order, asc(events.id))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ total: count() }).from(events).where(where),
  ]);
  return { rows, total: totals?.total ?? 0 };
}

/** Equal prices stay in date order. */
const SEARCH_ORDERS = {
  soonest: [asc(events.eventDate)],
  latest: [desc(events.eventDate)],
  price_asc: [asc(events.ticketPrice), asc(events.eventDate)],
  price_desc: [desc(events.ticketPrice), asc(events.eventDate)],
};

export function searchUpcoming(db: Executor, query: SearchQuery, now: Date) {
  const filters = [
    gt(events.eventDate, now),
    query.name ? ilike(events.name, contains(query.name)) : undefined,
    query.venue ? ilike(events.venue, contains(query.venue)) : undefined,
    query.category ? eq(events.category, query.category) : undefined,
    query.from ? gte(events.eventDate, query.from) : undefined,
    query.to ? lte(events.eventDate, query.to) : undefined,
    query.minPrice ? gte(events.ticketPrice, query.minPrice) : undefined,
    query.maxPrice ? lte(events.ticketPrice, query.maxPrice) : undefined,
  ];
  return paginate(db, and(...filters), query, SEARCH_ORDERS[query.sort ?? 'soonest']);
}

/** Every event, newest first; `q` narrows by name or code. */
export const listAll = (db: Executor, pagination: Pagination, q?: string) =>
  paginate(
    db,
    q ? or(ilike(events.name, contains(q)), ilike(events.eventCode, contains(q))) : undefined,
    pagination,
    [desc(events.eventDate)],
  );

export async function findById(db: Executor, id: string): Promise<EventRow | undefined> {
  const [row] = await db.select().from(events).where(eq(events.id, id)).limit(1);
  return row;
}

/** How many seats each of these events has left, read without any lock. */
export async function seatsLeft(db: Executor, ids: string[]): Promise<Record<string, number>> {
  const rows = await db
    .select({ id: events.id, seats: events.availableSeats })
    .from(events)
    .where(inArray(events.id, ids));
  return Object.fromEntries(rows.map((row) => [row.id, row.seats]));
}

/** Row lock that serialises every inventory change for one event until commit. */
export async function lockById(tx: Transaction, id: string): Promise<EventRow | undefined> {
  const [row] = await tx.select().from(events).where(eq(events.id, id)).for('update');
  return row;
}

export async function findByCode(db: Executor, code: string): Promise<EventRow | undefined> {
  const [row] = await db.select().from(events).where(eq(events.eventCode, code)).limit(1);
  return row;
}

export async function insert(db: Executor, values: typeof events.$inferInsert): Promise<EventRow> {
  const [row] = await db.insert(events).values(values).returning();
  return row!;
}

export async function update(
  db: Executor,
  id: string,
  values: Partial<typeof events.$inferInsert>,
): Promise<EventRow | undefined> {
  const [row] = await db
    .update(events)
    .set({ ...values, updatedAt: sql`now()` })
    .where(eq(events.id, id))
    .returning();
  return row;
}

export async function remove(db: Executor, id: string): Promise<boolean> {
  const rows = await db.delete(events).where(eq(events.id, id)).returning({ id: events.id });
  return rows.length > 0;
}

/** Single atomic statement; returns undefined if the event is missing or would exceed the cap. */
export async function addSeats(
  db: Executor,
  id: string,
  seats: number,
): Promise<EventRow | undefined> {
  const [row] = await db
    .update(events)
    .set({
      totalSeats: sql`${events.totalSeats} + ${seats}`,
      availableSeats: sql`${events.availableSeats} + ${seats}`,
      updatedAt: sql`now()`,
    })
    .where(and(eq(events.id, id), lte(events.totalSeats, MAX_SEATS - seats)))
    .returning();
  return row;
}

/**
 * Takes seats only if enough are left and the event has not started, in a single statement.
 * Returns the event as it is afterwards, or undefined if nothing was taken.
 */
export async function reserveSeats(
  tx: Transaction,
  id: string,
  seats: number,
  now: Date,
): Promise<EventRow | undefined> {
  const [row] = await tx
    .update(events)
    .set({ availableSeats: sql`${events.availableSeats} - ${seats}`, updatedAt: sql`now()` })
    .where(and(eq(events.id, id), gte(events.availableSeats, seats), gt(events.eventDate, now)))
    .returning();
  return row;
}

export async function adjustAvailableSeats(tx: Transaction, id: string, delta: number) {
  await tx
    .update(events)
    .set({ availableSeats: sql`${events.availableSeats} + ${delta}`, updatedAt: sql`now()` })
    .where(eq(events.id, id));
}
