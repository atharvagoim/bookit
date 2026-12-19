# Scaling to 10,000 users

## The target

"10,000 users" is taken to mean 10,000 people active at once, plus a rush where all of them try to
book one event. At one request per user every 10 seconds that is about **1,000 requests per second**,
with short bursts above it.

## How it is deployed

[vercel.json](../vercel.json) deploys one project with two services: the React build as static files,
and the Express app as a **serverless function** (`backend/src/server.ts`, region `icn1`, beside the
Supabase database in Seoul). There is no load balancer or server of our own to size. Vercel starts
as many copies of the function as traffic needs, and pauses them when it falls away.

```
Browser ── static frontend (Vercel)
   │  /api, /health
Vercel functions: copies of the Express app, started and stopped by Vercel
   ├── Upstash Redis (optional): event cache, shared rate limits
   └── Supabase session pooler ── PostgreSQL (source of truth, row locks)
Vercel Cron ── /api/internal/sweep (ends seat holds that ran out)
```

### What each copy keeps to itself

Each copy is a separate process with its own memory, which goes when Vercel stops it. So these
apply to one copy only:

- **The account cache:** a customer's account is remembered for `AUTH_CACHE_SECONDS` (10). Admins
  are never remembered, so removing the role works at once.
- **Merging identical reads:** simultaneous requests for the same cached list share one lookup,
  within one copy.
- **Rate limits without Redis:** each copy counts on its own, so the real limit is the setting times
  the number of copies. With `UPSTASH_REDIS_*` set, all copies share one count.
- **The busy check:** `DB_MAX_WAITING` counts requests waiting for a connection in that copy.

Nothing about a session or a booking is kept in a copy, so any copy can answer any request.

### Database connections

Every copy has its own pool. On Vercel `DB_POOL_MAX` defaults to **3** (elsewhere 10), and
`attachDatabasePool` lets idle connections close before a copy is paused. The number that matters is
**copies × `DB_POOL_MAX`**, which must stay under the Supabase pooler's connection limit (see the
Supabase dashboard). Under a rush Vercel may start more copies than the pooler allows; then requests
wait for a connection, and after `DB_CONNECT_TIMEOUT_MS` get `503 BUSY` with `Retry-After`. Raise the
pooler's limit before raising `DB_POOL_MAX`.

## Booking under a rush (locking)

1. The event row is locked (`SELECT ... FOR UPDATE`). Holds for that event that have run out give
   their seats back first.
2. One statement, `UPDATE events SET available_seats = available_seats - n WHERE id = $1 AND
available_seats >= n AND event_date > now`, checks and takes the seats.
3. Requests for the same event queue on the lock and each sees what the previous one left, so it
   cannot oversell. A database `CHECK` constraint and a unique index on held seats back this up.
   Other events are not affected.
4. A request that waits longer than `DB_LOCK_TIMEOUT_MS`, or finds no free connection, gets
   `503 BUSY` with `Retry-After` instead of piling up.
5. `Idempotency-Key` makes a retry safe: it returns the first booking.

Booking never reads the cache. Booking, cancelling and seat holds do not clear the cached event
lists or events either; only the seat counts shown change, and those are cached for a few seconds
(see [redis.md](redis.md)). The cache stays full during exactly the rush when it is most needed.

### Paying with Razorpay: hold, then pay

Razorpay's window can take minutes, so payment never happens inside the event-row lock.

1. `POST /api/events/:id/order` takes the seats exactly as a booking does, in one short
   transaction, as a `pending` booking with `hold_expires_at` (`BOOKING_HOLD_MINUTES`, default 10).
   The price is worked out inside that same transaction; there is no separate quote. The lock is
   released at commit, and only then is Razorpay's order made, with the booking's id in its notes.
   A second buyer for the same seat gets `SEAT_TAKEN` at once.
2. The customer pays in Razorpay's window. No lock is held.
3. One idempotent step confirms it, reached three ways: the browser
   (`POST /api/bookings/:id/confirm`), Razorpay's webhook, or the sweep. It checks the order, amount,
   buyer and booking and captures the payment with no lock held, then locks event and booking (the
   order booking and cancelling use) only to record it. Confirming twice changes nothing.
4. Holds that run out give their seats back, as `expired`: when anyone next books that event, and
   in the sweep. A payment that arrives after its hold ran out is booked if the seats are still
   free, and refunded if not. Failed refunds are tried again by the sweep.

The mock gateway answers at once, so with it booking stays one step inside the lock.

### The sweep (Vercel Cron)

`vercel.json` asks Vercel Cron to call `/api/internal/sweep` daily at 03:00 UTC (`0 3 * * *`). Vercel
sends `CRON_SECRET` as `Authorization: Bearer ...`; without `CRON_SECRET` the endpoint does not
exist. The sweep ends holds that ran out, first asking Razorpay whether each was paid and booking it
if so, and retries failed refunds.

Daily is the most Vercel's free plan allows: a more frequent schedule fails the deployment there.
That is safe because holds also end whenever someone books the same event. On a paid plan,
`* * * * *` would run it every minute. That schedule has not been tried on Vercel.

## Settings for a larger deployment

| Setting                                    | Why                                                                                |
| ------------------------------------------ | ---------------------------------------------------------------------------------- |
| `UPSTASH_REDIS_*`                          | One cache and one set of rate limits for all copies, instead of one per copy.      |
| `DB_POOL_MAX`                              | Copies × this must stay within the pooler's connection limit. Default 3 on Vercel. |
| `TRUST_PROXY`                              | Set to 1 on Vercel automatically, so each visitor is limited by their own address. |
| `CACHE_TTL_SEATS_SECONDS`                  | How old a shown seat count may be (4). Booking itself always uses the database.    |
| `AUTH_CACHE_SECONDS`, `DB_LOCK_TIMEOUT_MS` | See `.env.example`.                                                                |
| `LISTEN_BACKLOG`                           | Only when the server runs as an ordinary process, not on Vercel.                   |

## What was test-first

Test-first: the busy responses, identity cache, readiness check and early refusal, the seat holds,
and keeping the cache through a rush of bookings. **Not** test-first: the atomic seat reservation (a
refactor under the existing booking tests), the listen backlog and the load test itself, and the
move of the lock limit to the connection (its test passed before the change).

## Measured (locally, not on Vercel)

`npm run load-test -w backend` (needs the local Docker database; it wipes the `_e2e` database).
8-core, 8 GB Windows laptop; one ordinary Node process, the load generator and PostgreSQL all on
that machine; no network latency; rate limits lifted. 200 simultaneous connections unless noted.
These runs are older than the seat holds and the separate seat-count cache.

| Run                                        | Browse           | Ticket rush      |
| ------------------------------------------ | ---------------- | ---------------- |
| Before (10,000 users)                      | 450/s, p95 0.5 s | 216/s, p95 2.1 s |
| After (10,000 users)                       | 382/s, p95 0.8 s | 326/s, p95 1.3 s |
| After, repeat (2,000 users)                | 315/s, p95 1.3 s | 239/s, p95 1.7 s |
| After, event cache in memory (2,000 users) | 832/s, p95 0.5 s | 273/s, p95 1.5 s |

Every run sold exactly the number of seats available. Single runs vary by a quarter or more, so only
large differences mean something.

## Not proven, and what would be next

- **Nothing has been measured on Vercel.** The app has not been deployed. Cold starts, the number of
  copies Vercel starts and the pooler's limit will decide what it can carry.
- **1,000 requests per second has not been demonstrated.**
- **Supabase Auth limits.** Sign-ups and sign-ins reach Supabase from the API's addresses, so its
  limits apply to everyone together. Check them before real traffic.
- **Groq limits** bound the AI features long before anything else does.
- For rushes much larger than the seats on sale: a waiting room or queue in front of booking.
