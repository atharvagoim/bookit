# Redis: caching and rate limits

Redis (Upstash) is optional. Without it the app behaves as before: every read goes to PostgreSQL and
each server applies rate limits on its own. PostgreSQL is always the source of truth.

## Set up

1. At [console.upstash.com](https://console.upstash.com) create a Redis database, in the region
   closest to the API server.
2. Copy the **REST URL** and **REST token** into `backend/.env` (never into the frontend or a
   `VITE_` variable, and never into Git):

   ```bash
   UPSTASH_REDIS_REST_URL=https://<your-database>.upstash.io
   UPSTASH_REDIS_REST_TOKEN=<your-token>
   ```

3. Check it, then restart the API:

   ```bash
   npm run redis:check -w backend   # PASS or FAIL with round-trip times
   npm run dev:backend
   ```

## What is cached

| Read                            | Namespace            | Default TTL |
| ------------------------------- | -------------------- | ----------- |
| `GET /api/events` and `/search` | `events:list`        | 60 s        |
| `GET /api/events/:id`           | `events:detail:<id>` | 300 s       |

Keys look like `bookit:v1:events:list:g<generation>:<hash of the query>`. The query is hashed, so
search text never appears in keys or logs.

Nothing else is cached: not bookings, accounts, roles, admin listings, analytics or AI answers. There
are no movie, venue or category tables to cache (movies are a category, venues are text on an event,
categories are a fixed list).

## Invalidation

Creating, editing or deleting an event, adding seats, booking and cancelling each increase a
generation number after the database commit, so older entries are never read again. A value loaded
before a change and stored after it lands under the old number.

Changes made outside the API (the seed script, `make-admin`, SQL) are seen when the TTL runs out.
An event that starts while a list is cached can stay in "upcoming" for up to the list TTL; booking
it is still refused.

## Booking safety

Booking locks the event row in PostgreSQL and never reads the cache, so a stale seat count can be
shown briefly but cannot oversell. Seats held while a customer pays with Razorpay are held in
PostgreSQL, as pending bookings, never in Redis; see [scaling.md](scaling.md). The cache is cleared
for an event after every commit that changes its seats: booking, cancelling, a hold made, ended or
taken back.

## Rate limits

| Rule                     | Applies to                    | Counted by | Default        |
| ------------------------ | ----------------------------- | ---------- | -------------- |
| `general`                | every request                 | address    | 600 per 15 min |
| `auth`                   | register, login               | address    | 20 per 15 min  |
| `search`                 | event list, search and detail | account    | 120 per minute |
| `book`                   | booking                       | account    | 30 per minute  |
| `ai-*` (one per feature) | AI endpoints                  | account    | 20 per 15 min  |

Over the limit: `429 RATE_LIMITED` with `RateLimit`, `RateLimit-Policy` and `Retry-After` headers.
Change the numbers with `RATE_LIMIT_*`. Behind a proxy set `TRUST_PROXY`, or every visitor shares the
proxy's address.

## When Redis fails

- Reads go to PostgreSQL. Each Redis call is limited to `REDIS_TIMEOUT_MS` (500) with one retry, and
  after five failures in a row Redis is left alone for 30 seconds.
- Simultaneous identical reads on one server share a single database query.
- **Rate limits are not switched off**: the server enforces the same limit itself.
- If an invalidation cannot reach Redis, that server stops reading the namespace until it can. Other
  servers may show the older value until its TTL ends.

## Monitoring

Failures are logged as warnings. Every 500 lookups the hit and miss totals are logged at `info`;
each lookup is logged at `debug`.

## Testing

Automated tests use an in-memory fake (`backend/test/support/fake-cache-store.ts`), plus the real
client pointed at an unreachable address for the failure path. They have **not** been run against a
real Upstash database, and no speed-up has been measured. `redis:check` shows your round-trip time:
a cache read costs two of them, which helps only if that is less than a database query.
