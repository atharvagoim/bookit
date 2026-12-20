# Database design

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "has (trigger)"
  PROFILES ||--o{ BOOKINGS : makes
  EVENTS ||--o{ BOOKINGS : receives
  BOOKINGS ||--o{ BOOKING_SEATS : holds
  EVENTS ||--o| EVENT_COVERS : "may have"
  EVENTS ||--o{ BANNERS : "shown in"
  BOOKINGS ||--o| PAYMENTS : "paid by"
  PROFILES ||--o| AVATARS : "may have"

  AUTH_USERS {
    uuid id PK
    text email UK
  }
  PROFILES {
    uuid id PK, FK
    text name
    text email UK
    user_role role
    timestamptz created_at
    timestamptz updated_at
  }
  EVENTS {
    uuid id PK
    text event_code UK
    text name
    text venue
    event_category category
    text description
    timestamptz event_date
    numeric ticket_price
    int total_seats
    int available_seats
    timestamptz created_at
    timestamptz updated_at
  }
  BOOKINGS {
    uuid id PK
    uuid user_id FK
    uuid event_id FK
    int tickets
    numeric unit_price_snapshot
    numeric total_price
    booking_status status "confirmed, cancelled, pending, expired"
    text idempotency_key
    timestamptz booked_at
    timestamptz cancelled_at
    timestamptz hold_expires_at "pending only"
    text order_id UK "provider order"
  }
  BOOKING_SEATS {
    uuid booking_id PK, FK
    uuid event_id FK
    text seat PK
    timestamptz released_at
  }
  EVENT_COVERS {
    uuid event_id PK, FK
    text content_type
    bytea data
    timestamptz updated_at
  }
  BANNERS {
    uuid id PK
    uuid event_id FK
    int position
    text content_type
    bytea data
    timestamptz updated_at
  }
  PAYMENTS {
    uuid booking_id PK, FK
    text provider
    text payment_id UK
    text order_id
    numeric amount
    text refund_id
    timestamptz created_at
  }
  AVATARS {
    uuid user_id PK, FK
    text content_type
    bytea data
    timestamptz updated_at
  }
```

Booking statuses: `confirmed` and `cancelled` are bookings. `pending` holds seats while a customer pays
with Razorpay, until `hold_expires_at`; `expired` was never paid in time and gave its seats back
(migration `0008_seat_holds`). Customers and admins see only the first two, and only they count in
the figures.

## Rules enforced by the database

- Unique event code, stored upper case.
- `0 <= available_seats <= total_seats`, price not negative, tickets positive.
- `total_price = unit_price_snapshot * tickets`.
- `cancelled_at` is set exactly when status is `cancelled`.
- `(user_id, idempotency_key)` is unique.
- A provider order belongs to one booking (`order_id` is unique), and a payment to one booking
  (`payment_id` is unique). Payments hold the provider's references only, never card details.
- Foreign keys from bookings restrict deletion.
- A seat has one holder per event (a unique index over seats not yet released).
- An event's cover and banners are deleted with the event.
- A profile photo (`avatars`, migration `0007_avatars`) is deleted with the account.
- A changed name or email in Supabase Auth is copied to the profile (migration `0006_account_sync`).

## Access

| Role               | Used by                      | Access                                                                                                      |
| ------------------ | ---------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Owner (`postgres`) | Migrations and admin scripts | Everything                                                                                                  |
| `app_api`          | Express                      | Read profiles; manage events, covers, banners and photos; read, insert, update bookings, seats and payments |
| `authenticated`    | Supabase data API            | Read events, own profile, own bookings and seats                                                            |
| `anon`             | Supabase data API            | Nothing                                                                                                     |

Row Level Security is enabled on all eight tables. The `app_api` policies allow all rows because
Express performs per-user authorization; RLS is the second layer for direct Supabase access.

Migrations are in `backend/drizzle`. Change `src/db/schema.ts`, then run
`npm run db:generate -w backend`. `0001_security.sql` is hand written, and the grants and policies at the end of later migrations
are added by hand.
