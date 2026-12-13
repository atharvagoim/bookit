# Database design

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "has (trigger)"
  PROFILES ||--o{ BOOKINGS : makes
  EVENTS ||--o{ BOOKINGS : receives
  BOOKINGS ||--o{ BOOKING_SEATS : holds
  EVENTS ||--o| EVENT_COVERS : "may have"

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
    booking_status status
    text idempotency_key
    timestamptz booked_at
    timestamptz cancelled_at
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
```

## Rules enforced by the database

- Unique event code, stored upper case.
- `0 <= available_seats <= total_seats`, price not negative, tickets positive.
- `total_price = unit_price_snapshot * tickets`.
- `cancelled_at` is set exactly when status is `cancelled`.
- `(user_id, idempotency_key)` is unique.
- Foreign keys from bookings restrict deletion.
- A seat has one holder per event (a unique index over seats not yet released).
- An event's cover is deleted with the event.
- A profile photo (`avatars`, migration `0007_avatars`) is deleted with the account.
- A changed name or email in Supabase Auth is copied to the profile (migration `0006_account_sync`).

## Access

| Role               | Used by                      | Access                                                                           |
| ------------------ | ---------------------------- | -------------------------------------------------------------------------------- |
| Owner (`postgres`) | Migrations and admin scripts | Everything                                                                       |
| `app_api`          | Express                      | Read profiles; manage events and covers; read, insert, update bookings and seats |
| `authenticated`    | Supabase data API            | Read events, own profile, own bookings and seats                                 |
| `anon`             | Supabase data API            | Nothing                                                                          |

Row Level Security is enabled on all five tables. The `app_api` policies allow all rows because
Express performs per-user authorization; RLS is the second layer for direct Supabase access.

Migrations are in `backend/drizzle`. Change `src/db/schema.ts`, then run
`npm run db:generate -w backend`. `0001_security.sql` is hand written.
