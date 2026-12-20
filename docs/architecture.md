# Architecture

A modular monolith: one Express API, one React SPA, one PostgreSQL database.

```mermaid
flowchart LR
  SPA[React SPA] -- REST + bearer token, refresh cookie --> API[Express API]
  API -- register / login / refresh --> Auth[Supabase Auth]
  API -- verify JWT via JWKS --> Auth
  API -- Drizzle, role app_api --> DB[(Supabase PostgreSQL)]
  Auth -- trigger creates profile --> DB
  API -. optional .-> Redis[(Upstash Redis)]
  API -. optional .-> Razorpay[Razorpay test mode]
  Razorpay -. webhook .-> API
  API -. optional .-> Groq[Groq LLM]
  API -. optional .-> SMTP[SMTP mail]
```

The browser talks only to Express (and, for Razorpay, to Razorpay's own payment window). It holds no
Supabase, Razorpay or Groq secret.

## Backend (`backend/src`)

| Path                               | Responsibility                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------------- |
| `app.ts`                           | Composition root: wires dependencies, middleware and routes                     |
| `modules/auth`                     | Register, login, refresh cookie, account changes, demo accounts, `AuthProvider` |
| `modules/users`                    | Profile lookup, profile photos, the short account cache                         |
| `modules/events`                   | Event routes, validators, service, repository, covers, cache                    |
| `modules/bookings`                 | Booking, seat holds, confirming, cancelling, seat maps and stands               |
| `modules/payments`                 | `PaymentGateway` (mock and Razorpay), payments, Razorpay webhook                |
| `modules/banners`                  | Home page banners                                                               |
| `modules/admin`                    | The admin overview figures                                                      |
| `modules/ai`                       | Assistant, support, recommendations, analytics, insights, `LlmProvider`         |
| `modules/recommendations`          | Picks from booking history, without AI                                          |
| `modules/mail`, `modules/policies` | Booking email; the policy pages                                                 |
| `middleware`                       | Authentication, admin check, error handling                                     |
| `shared`                           | Errors, money arithmetic, validation helpers                                    |

Route files act as the controller layer: they parse input, call a service and shape the HTTP reply.
Separate controller files would only forward calls, so there are none. SQL lives in repositories.

`createApp` receives the database, auth provider, token verifier and clock. Production passes the
Supabase implementations; tests pass a local auth provider (dependency inversion).

## Frontend (`frontend/src`)

`api/` (single fetch client, endpoints, session store), `features/` (auth, events, bookings,
admin), `pages/`, `layouts/`, `components/`, `lib/`. Server state lives in TanStack Query; search
filters live in the URL.

## Booking transaction

1. `SELECT ... FOR UPDATE` on the event row. Concurrent bookings for that event queue here. Holds
   for that event that have run out are ended and their seats given back.
2. One `UPDATE` takes the seats only if enough are left and the event has not started.
3. If the `Idempotency-Key` was already used by this user, give the seats back and return the
   original booking.
4. Check the seats or stand chosen, take the price from the event, stand or ticket type, charge the
   mock gateway, and insert the booking with the price snapshot. Commit.

With Razorpay the same transaction ends with a `pending` booking instead of a charge; see below.

Cancellation locks the event and then the booking, the same order, so the two cannot deadlock.
CHECK constraints back every inventory rule at the database level.

## Decisions worth knowing

| Decision                                                    | Reason                                                                 |
| ----------------------------------------------------------- | ---------------------------------------------------------------------- |
| All `/api/events` endpoints need a token                    | The assessment lists them under "Events (Protected)"                   |
| Guests read `/api/public/events`                            | Browsing without an account, without loosening the protected endpoints |
| Roles are read from `profiles` on every request             | A token claim or request body cannot grant admin                       |
| Profiles are created by a database trigger                  | No service-role key is needed                                          |
| `PUT /events/:id` cannot change seat counts                 | Inventory changes only through add-seats and bookings                  |
| Events with any booking cannot be deleted                   | Booking records must keep their event                                  |
| `Idempotency-Key` is optional                               | The assessment's request body works unchanged; the SPA always sends it |
| Access token in `sessionStorage`, refresh token in a cookie | See "Sessions" below                                                   |
| Built-in artwork when there is no cover                     | Every event has a picture before an admin uploads one                  |

## Sessions

Signing in returns a short-lived Supabase access token in the response body and sets the refresh
token as a cookie (`bookit_refresh`): `HttpOnly`, `SameSite=Strict`, path `/api/auth`, 30 days,
`Secure` over https. Page scripts cannot read it, and it is sent only to the auth routes.

The SPA keeps the access token in memory and in `sessionStorage`, so it lasts for the tab, and
renews it through `POST /api/auth/refresh` when a request finds it within a minute of expiring, or
is refused with 401. A new tab, or a return visit, gets its own access token from the cookie. A
marker in `localStorage` (no secret) says a cookie should exist, and its removal signs the other
tabs out.

## Paying with Razorpay: hold, then pay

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

## Limitations

- The access token in `sessionStorage` is readable by injected script for as long as it lasts. The
  refresh token is not.
- Without Redis, rate limits are held in memory, so they are per server copy.
- No soft delete. Payments are the mock or Razorpay in test mode only.
- On Vercel's free plan the sweep of run-out holds can run only daily; holds are also ended
  whenever someone books the same event, so seats come back without it.
- The admin bookings list has no search (the inventory has).
- No password reset by email. Signed-in users can change their password.
