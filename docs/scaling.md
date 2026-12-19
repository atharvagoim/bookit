# Scaling to 10,000 users

## The target

"10,000 users" is taken to mean 10,000 people active at once, plus a rush where all of them try to
book one event. At one request per user every 10 seconds that is about **1,000 requests per second**,
with short bursts above it.

## Design

```
Browser ── static frontend on a CDN
   │
Load balancer (health check: /health/ready)
   │
API instances (stateless; add more for more load)
   ├── Upstash Redis: event read cache, shared rate limits
   └── Supabase session pooler ── PostgreSQL (source of truth, row locks)
```

The API keeps no session state, so instances can be added freely. Two things are per instance: a
10 second memory of customer accounts and the merging of identical simultaneous reads.

## Booking under a rush (locking)

1. One statement, `UPDATE events SET available_seats = available_seats - n WHERE id = $1 AND
available_seats >= n AND event_date > now`, checks and takes the seats. It locks only that
   event's row, until the booking is committed.
2. Requests for the same event queue on the lock and each sees what the previous one left, so it
   cannot oversell. A database `CHECK` constraint backs this up. Other events are not affected.
3. A sold-out event takes no lock at all: the statement matches nothing.
4. A request that waits longer than `DB_LOCK_TIMEOUT_MS`, or finds no free connection, gets
   `503 BUSY` with `Retry-After` instead of piling up.
5. Once `DB_MAX_WAITING` requests are already waiting for a connection, new API requests get
   `503 BUSY` at once. Health checks still answer.
6. `Idempotency-Key` makes a retry safe: it returns the first booking.

### Paying with Razorpay: hold, then pay

Razorpay's window can take minutes, so payment never happens inside the event-row lock.

1. `POST /api/events/:id/order` takes the seats exactly as a booking does, in one short
   transaction, as a `pending` booking with `hold_expires_at` (`BOOKING_HOLD_MINUTES`, default 10).
   The lock is released at commit; only then is Razorpay's order made, with the booking's id in its
   notes. Nobody else can take those seats meanwhile: a second buyer gets `SEAT_TAKEN` at once.
2. The customer pays in Razorpay's window. No lock is held.
3. One idempotent step confirms it, reached three ways: the browser
   (`POST /api/bookings/:id/confirm`), Razorpay's webhook, or the sweep. It checks the order, amount,
   buyer and booking and captures the payment with no lock held, then locks event and booking (the
   order booking and cancelling use) only to record it. Confirming twice changes nothing.
4. Holds that run out give their seats back, as `expired`: when anyone next books that event, and
   in the sweep (`/api/internal/sweep`, run by Vercel Cron). The sweep first asks Razorpay whether
   the order was paid, and books it if so. A payment that arrives after its hold ran out is booked if
   the seats are still free, and refunded if not. Failed refunds are tried again by the sweep.

The mock gateway answers at once, so with it booking stays one step inside the lock, as before.
Pending and expired bookings are not shown as bookings to customers or admins, and are not counted
in the figures.

## Settings for a larger deployment

| Setting                                                      | Why                                                                                                            |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Several API instances (or one per CPU core)                  | One Node process uses one core.                                                                                |
| `UPSTASH_REDIS_*`                                            | Cuts database reads and shares rate limits between instances.                                                  |
| `DB_POOL_MAX`                                                | Instances × this must stay within the pooler's connection limit (see the Supabase dashboard).                  |
| `TRUST_PROXY=1`                                              | **Essential behind a load balancer.** Without it everyone shares one address and hits the rate limit together. |
| `AUTH_CACHE_SECONDS`, `DB_LOCK_TIMEOUT_MS`, `LISTEN_BACKLOG` | See `.env.example`.                                                                                            |

## What was test-first

Test-first: the busy responses, identity cache, readiness check and early refusal. **Not** test-first:
the atomic seat reservation (a refactor under the existing booking tests), the listen backlog and the
load test itself, and the move of the lock limit to the connection (its test passed before the
change).

## Measured

`npm run load-test -w backend` (needs the local Docker database; it wipes the `_e2e` database).
8-core, 8 GB Windows laptop; API, load generator and PostgreSQL all on that machine; no network
latency; rate limits lifted. 200 simultaneous connections unless noted.

| Run                                        | Browse           | Ticket rush      |
| ------------------------------------------ | ---------------- | ---------------- |
| Before (10,000 users)                      | 450/s, p95 0.5 s | 216/s, p95 2.1 s |
| After (10,000 users)                       | 382/s, p95 0.8 s | 326/s, p95 1.3 s |
| After, repeat (2,000 users)                | 315/s, p95 1.3 s | 239/s, p95 1.7 s |
| After, event cache in memory (2,000 users) | 832/s, p95 0.5 s | 273/s, p95 1.5 s |

Every run sold exactly the number of seats available. Read the figures with care: single runs vary
by a quarter or more, so only large differences mean something. Caching clearly helps browsing. The
booking change probably helps the rush. The identity cache was not exercised, because each simulated
user browses once.

At 500 simultaneous connections this machine refused some (`ECONNREFUSED`, 1,400 of 5,000), before
and after raising `LISTEN_BACKLOG`: client editions of Windows cap that queue. A Linux server honours
the setting, but that has not been tested.

## Not proven, and what would be next

- **1,000 requests per second has not been demonstrated.** One process here did a few hundred.
  Expect to need several instances and Redis, and load-test the real deployment.
- **Supabase Auth limits.** Sign-ups and sign-ins reach Supabase from the API's address, so its
  per-address limits would throttle 10,000 people signing in at once. Check them, or sign in from
  the browser.
- **Groq limits** bound the AI features long before anything else does.
- For rushes much larger than the seats on sale: a waiting room or queue in front of booking.
- Hosting on a free tier will not carry this load.
