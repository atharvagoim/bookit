import { sql } from 'drizzle-orm';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import type { Database } from '../../db/client.js';
import { parse, type Clock } from '../../shared/validation.js';
import { coverUrls } from '../events/covers.js';

const PERIODS = ['7', '30', '90'] as const;
const schema = z.object({ days: z.enum(PERIODS).default('30').transform(Number) });

/** Days begin at midnight in India, where the events are, whatever zone the server is in. */
const ZONE = 'Asia/Kolkata';
/** An event this full is worth adding seats to. */
const NEARLY_FULL = 0.8;

type Row = Record<string, unknown>;

/**
 * How bookings are going: the last so many days, today included, against as many before them.
 * Revenue and tickets are from bookings that still stand. No customer is ever selected.
 */
export async function overview(db: Database, days: number, now: Date) {
  const read = async <T extends Row>(query: ReturnType<typeof sql>) =>
    (await db.execute(query)).rows as T[];
  const at = now.toISOString();
  const today = sql`(${at}::timestamptz at time zone ${ZONE})::date`;
  const day = sql`(b.booked_at at time zone ${ZONE})::date`;
  const recent = sql`${day} > ${today} - ${days}::int`;

  const figures = (within: ReturnType<typeof sql>) => sql`
    select coalesce(sum(b.total_price) filter (where b.status = 'confirmed'), 0)::numeric(18,2)::text as revenue,
      (count(*) filter (where b.status = 'confirmed'))::int as bookings,
      coalesce(sum(b.tickets) filter (where b.status = 'confirmed'), 0)::int as tickets,
      (count(*) filter (where b.status = 'cancelled'))::int as cancellations
    from bookings b where ${within}`;

  /** What was earned, split by something about the event; the biggest first. */
  const split = (by: ReturnType<typeof sql>, name: string) =>
    read(sql`
      select ${by} as ${sql.identifier(name)}, sum(b.total_price)::numeric(18,2)::text as revenue,
        sum(b.tickets)::int as tickets
      from bookings b join events e on e.id = b.event_id
      where b.status = 'confirmed' and ${recent}
      group by 1 order by sum(b.total_price) desc, 1 limit 7`);

  const [
    [current],
    [previous],
    daily,
    topEvents,
    nearlyFull,
    categories,
    cities,
    weekdays,
    [filling],
    latest,
  ] = await Promise.all([
    read(figures(recent)),
    read(figures(sql`${day} > ${today} - ${days * 2}::int and ${day} <= ${today} - ${days}::int`)),
    read(sql`
      select to_char(d.day, 'YYYY-MM-DD') as day,
        coalesce(sum(b.total_price) filter (where b.status = 'confirmed'), 0)::numeric(18,2)::text as revenue,
        (count(b.id) filter (where b.status = 'confirmed'))::int as bookings,
        coalesce(sum(b.tickets) filter (where b.status = 'confirmed'), 0)::int as tickets,
        (count(b.id) filter (where b.status = 'cancelled'))::int as cancellations
      from generate_series(${today} - ${days - 1}::int, ${today}, interval '1 day') as d(day)
      left join bookings b on ${day} = d.day::date
      group by d.day order by d.day`),
    read<Row & { id: string }>(sql`
      select e.id, e.name, e.event_code as "eventCode", e.category,
        sum(b.total_price)::numeric(18,2)::text as revenue, sum(b.tickets)::int as tickets
      from bookings b join events e on e.id = b.event_id
      where b.status = 'confirmed' and ${recent}
      group by e.id order by sum(b.total_price) desc, e.name limit 5`),
    read<Row & { id: string }>(sql`
      select e.id, e.name, e.event_code as "eventCode", e.category,
        e.total_seats as "totalSeats", e.available_seats as "availableSeats"
      from events e
      where e.event_date > ${at}::timestamptz and e.total_seats > 0
        and e.total_seats - e.available_seats >= e.total_seats * ${NEARLY_FULL}::numeric
      order by e.available_seats::numeric / e.total_seats, e.event_date limit 4`),
    split(sql`e.category`, 'category'),
    // Venues are written "place, city": the city is whatever follows the last comma.
    split(sql`btrim(regexp_replace(e.venue, '^.*,', ''))`, 'city'),
    read(sql`
      select w.weekday, count(b.id)::int as bookings
      from generate_series(1, 7) as w(weekday)
      left join bookings b on extract(isodow from ${day}) = w.weekday
        and b.status = 'confirmed' and ${recent}
      group by w.weekday order by w.weekday`),
    // Upcoming events under a quarter full, under half, under three quarters, and the rest.
    read<{ quarters: number[] }>(sql`
      select array_agg((select count(*)::int from events e
        where e.event_date > ${at}::timestamptz and e.total_seats > 0
          and least(3, floor(4.0 * (e.total_seats - e.available_seats) / e.total_seats)) = q)
        order by q) as quarters
      from generate_series(0, 3) as q`),
    read<Row & { bookedAt: Date | string }>(sql`
      select b.id, e.name, b.tickets, b.total_price::text as total, b.status::text as status,
        b.booked_at as "bookedAt"
      from bookings b join events e on e.id = b.event_id
      where b.status in ('confirmed', 'cancelled')
      order by b.booked_at desc, b.id limit 6`),
  ]);

  const covers = await coverUrls(
    db,
    [...topEvents, ...nearlyFull].map((e) => e.id),
  );
  const pictured = <T extends { id: string }>(list: T[]) =>
    list.map((event) => ({ ...event, cover: covers.get(event.id) ?? null }));
  return {
    days,
    current,
    previous,
    daily,
    topEvents: pictured(topEvents),
    nearlyFull: pictured(nearlyFull),
    categories,
    cities,
    weekdays,
    filling: filling!.quarters,
    latest: latest.map((b) => ({ ...b, bookedAt: new Date(b.bookedAt).toISOString() })),
  };
}

/** GET /api/admin/overview?days=7|30|90 */
export function overviewHandler(db: Database, clock: Clock): RequestHandler {
  return async (req, res) => {
    const { days } = parse(schema, req.query);
    res.json({ data: await overview(db, days, clock()) });
  };
}
