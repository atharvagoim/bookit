import { sql, type SQL } from 'drizzle-orm';
import type { Executor } from '../../db/client.js';
import type { AnalyticsQuery } from './analytics.interpreter.js';

export interface AnalyticsResult {
  title: string;
  columns: { key: string; label: string }[];
  rows: Record<string, string | number>[];
}

const DAY_MS = 86_400_000;

/** Booking-date range, inclusive of both days. Values are bound parameters, never inlined. */
function bookedBetween(from?: string, to?: string): SQL {
  const start = from ? `${from}T00:00:00.000Z` : null;
  const endExclusive = to
    ? new Date(Date.parse(`${to}T00:00:00.000Z`) + DAY_MS).toISOString()
    : null;
  return sql`(${start}::timestamptz is null or b.booked_at >= ${start}::timestamptz)
    and (${endExclusive}::timestamptz is null or b.booked_at < ${endExclusive}::timestamptz)`;
}

const money = (column: SQL) => sql`coalesce(${column}, 0)::numeric(18,2)::text`;

async function rows(db: Executor, query: SQL): Promise<AnalyticsResult['rows']> {
  const result = await db.execute(query);
  return result.rows as AnalyticsResult['rows'];
}

/**
 * Runs one of the predefined reports. Every statement here is fixed SQL: the model only chose
 * the report and its dates, and customer details are never selected.
 */
export async function runAnalytics(
  db: Executor,
  query: AnalyticsQuery,
  now: Date,
): Promise<AnalyticsResult> {
  switch (query.intent) {
    case 'revenue_total':
      return {
        title: 'Total revenue from confirmed bookings',
        columns: [
          { key: 'revenue', label: 'Revenue (₹)' },
          { key: 'bookings', label: 'Bookings' },
          { key: 'tickets', label: 'Tickets' },
        ],
        rows: await rows(
          db,
          sql`select ${money(sql`sum(b.total_price)`)} as revenue, count(*)::int as bookings,
            coalesce(sum(b.tickets), 0)::int as tickets
            from bookings b
            where b.status = 'confirmed' and ${bookedBetween(query.from, query.to)}`,
        ),
      };

    case 'bookings_summary':
      return {
        title: 'Bookings by status',
        columns: [
          { key: 'status', label: 'Status' },
          { key: 'bookings', label: 'Bookings' },
          { key: 'tickets', label: 'Tickets' },
          { key: 'revenue', label: 'Value (₹)' },
        ],
        rows: await rows(
          db,
          sql`select b.status::text as status, count(*)::int as bookings,
            sum(b.tickets)::int as tickets, ${money(sql`sum(b.total_price)`)} as revenue
            from bookings b
            where b.status in ('confirmed', 'cancelled') and ${bookedBetween(query.from, query.to)}
            group by b.status order by b.status`,
        ),
      };

    case 'top_events_by_revenue':
      return {
        title: 'Top events by revenue',
        columns: [
          { key: 'name', label: 'Event' },
          { key: 'eventCode', label: 'Code' },
          { key: 'revenue', label: 'Revenue (₹)' },
          { key: 'tickets', label: 'Tickets' },
        ],
        rows: await rows(
          db,
          sql`select e.name, e.event_code as "eventCode",
            ${money(sql`sum(b.total_price)`)} as revenue, sum(b.tickets)::int as tickets
            from bookings b join events e on e.id = b.event_id
            where b.status = 'confirmed' and ${bookedBetween(query.from, query.to)}
            group by e.id order by sum(b.total_price) desc, e.name
            limit ${query.limit}`,
        ),
      };

    case 'occupancy_by_event':
      return {
        title: 'Occupancy of upcoming events',
        columns: [
          { key: 'name', label: 'Event' },
          { key: 'totalSeats', label: 'Seats' },
          { key: 'sold', label: 'Sold' },
          { key: 'occupancyPercent', label: 'Full (%)' },
        ],
        rows: await rows(
          db,
          sql`select e.name, e.event_code as "eventCode", e.total_seats as "totalSeats",
            (e.total_seats - e.available_seats) as sold,
            (case when e.total_seats = 0 then 0
              else round(100.0 * (e.total_seats - e.available_seats) / e.total_seats, 1) end)::float8
              as "occupancyPercent"
            from events e where e.event_date > ${now.toISOString()}::timestamptz
            order by "occupancyPercent" desc, e.name limit ${query.limit}`,
        ),
      };

    case 'cancellations':
      return {
        title: 'Cancellations',
        columns: [
          { key: 'cancelled', label: 'Cancelled' },
          { key: 'total', label: 'All bookings' },
          { key: 'ratePercent', label: 'Rate (%)' },
        ],
        rows: await rows(
          db,
          sql`select (count(*) filter (where b.status = 'cancelled'))::int as cancelled,
            count(*)::int as total,
            (case when count(*) = 0 then 0
              else round(100.0 * count(*) filter (where b.status = 'cancelled') / count(*), 1) end)::float8
              as "ratePercent"
            from bookings b
            where b.status in ('confirmed', 'cancelled') and ${bookedBetween(query.from, query.to)}`,
        ),
      };

    case 'revenue_by_category':
      return {
        title: 'Revenue by category',
        columns: [
          { key: 'category', label: 'Category' },
          { key: 'bookings', label: 'Bookings' },
          { key: 'revenue', label: 'Revenue (₹)' },
        ],
        rows: await rows(
          db,
          sql`select e.category::text as category, count(*)::int as bookings,
            ${money(sql`sum(b.total_price)`)} as revenue
            from bookings b join events e on e.id = b.event_id
            where b.status = 'confirmed' and ${bookedBetween(query.from, query.to)}
            group by e.category order by sum(b.total_price) desc, e.category`,
        ),
      };
  }
}
