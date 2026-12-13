import { and, asc, eq, gt, lte, notExists, sql } from 'drizzle-orm';
import type { Executor } from '../../db/client.js';
import { bookings, events, type EventRow } from '../../db/schema.js';

export interface BookingProfile {
  categories: { category: string; bookings: number }[];
  /** Mean ticket price over the customer's confirmed bookings, or null without history. */
  averagePrice: string | null;
}

/** What the customer tends to book. Only categories and prices: no names, ids or dates. */
export async function bookingProfile(db: Executor, userId: string): Promise<BookingProfile> {
  const [categories, [average]] = await Promise.all([
    db
      .select({
        category: sql<string>`${events.category}::text`,
        bookings: sql<number>`count(*)::int`,
      })
      .from(bookings)
      .innerJoin(events, eq(bookings.eventId, events.id))
      .where(and(eq(bookings.userId, userId), eq(bookings.status, 'confirmed')))
      .groupBy(events.category)
      .orderBy(sql`count(*) desc`, events.category),
    db
      .select({
        average: sql<string | null>`avg(${bookings.unitPriceSnapshot})::numeric(10,2)::text`,
      })
      .from(bookings)
      .where(and(eq(bookings.userId, userId), eq(bookings.status, 'confirmed'))),
  ]);
  return { categories, averagePrice: average?.average ?? null };
}

/** Upcoming events with seats left; for a customer, only those they have not booked. */
export function candidateEvents(
  db: Executor,
  userId: string | undefined,
  { now, budget, limit }: { now: Date; budget?: number; limit: number },
): Promise<EventRow[]> {
  return db
    .select()
    .from(events)
    .where(
      and(
        gt(events.eventDate, now),
        gt(events.availableSeats, 0),
        budget === undefined ? undefined : lte(events.ticketPrice, budget.toFixed(2)),
        (userId &&
          notExists(
            db
              .select({ one: sql`1` })
              .from(bookings)
              .where(
                and(
                  eq(bookings.eventId, events.id),
                  eq(bookings.userId, userId),
                  eq(bookings.status, 'confirmed'),
                ),
              ),
          )) ||
          undefined,
      ),
    )
    .orderBy(asc(events.eventDate), asc(events.id))
    .limit(limit);
}

/** The events the customer holds a confirmed booking for. */
export async function bookedEvents(db: Executor, userId: string): Promise<EventRow[]> {
  const rows = await db
    .select({ event: events })
    .from(bookings)
    .innerJoin(events, eq(bookings.eventId, events.id))
    .where(and(eq(bookings.userId, userId), eq(bookings.status, 'confirmed')));
  return rows.map((row) => row.event);
}
