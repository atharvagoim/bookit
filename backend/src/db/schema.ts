import { sql } from 'drizzle-orm';
import {
  check,
  customType,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const userRole = pgEnum('user_role', ['customer', 'admin']);
export const bookingStatus = pgEnum('booking_status', [
  'confirmed',
  'cancelled',
  /** Seats held while the customer pays. */
  'pending',
  /** Never paid for in time: its seats were given back. */
  'expired',
]);
export const eventCategory = pgEnum('event_category', [
  'concert',
  'conference',
  'sports',
  'theatre',
  'comedy',
  'festival',
  'workshop',
]);

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

/** Application profile for a Supabase Auth user. The FK to auth.users lives in a SQL migration. */
export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  role: userRole('role').notNull().default('customer'),
  createdAt: timestamptz('created_at').notNull().defaultNow(),
  updatedAt: timestamptz('updated_at').notNull().defaultNow(),
});

export const events = pgTable(
  'events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventCode: text('event_code').notNull().unique(),
    name: text('name').notNull(),
    venue: text('venue').notNull(),
    category: eventCategory('category').notNull(),
    description: text('description').notNull().default(''),
    eventDate: timestamptz('event_date').notNull(),
    ticketPrice: numeric('ticket_price', { precision: 10, scale: 2 }).notNull(),
    totalSeats: integer('total_seats').notNull(),
    availableSeats: integer('available_seats').notNull(),
    createdAt: timestamptz('created_at').notNull().defaultNow(),
    updatedAt: timestamptz('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('events_event_date_idx').on(t.eventDate),
    index('events_category_date_idx').on(t.category, t.eventDate),
    index('events_ticket_price_idx').on(t.ticketPrice),
    check('events_code_uppercase', sql`${t.eventCode} = upper(${t.eventCode})`),
    check('events_price_non_negative', sql`${t.ticketPrice} >= 0`),
    check('events_total_seats_non_negative', sql`${t.totalSeats} >= 0`),
    check('events_available_seats_non_negative', sql`${t.availableSeats} >= 0`),
    check('events_available_within_total', sql`${t.availableSeats} <= ${t.totalSeats}`),
  ],
);

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'restrict' }),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'restrict' }),
    tickets: integer('tickets').notNull(),
    unitPriceSnapshot: numeric('unit_price_snapshot', { precision: 10, scale: 2 }).notNull(),
    totalPrice: numeric('total_price', { precision: 16, scale: 2 }).notNull(),
    status: bookingStatus('status').notNull().default('confirmed'),
    idempotencyKey: text('idempotency_key'),
    bookedAt: timestamptz('booked_at').notNull().defaultNow(),
    cancelledAt: timestamptz('cancelled_at'),
    /** Until when a pending booking keeps its seats. */
    holdExpiresAt: timestamptz('hold_expires_at'),
    /** The payment provider's order for a pending booking. */
    orderId: text('order_id'),
  },
  (t) => [
    index('bookings_user_booked_idx').on(t.userId, t.bookedAt),
    index('bookings_event_idx').on(t.eventId),
    uniqueIndex('bookings_user_idempotency_key').on(t.userId, t.idempotencyKey),
    uniqueIndex('bookings_order_id').on(t.orderId),
    // For the sweep of holds that have run out; only pending bookings have an expiry left.
    index('bookings_hold_expires_idx')
      .on(t.holdExpiresAt)
      .where(sql`${t.holdExpiresAt} is not null`),
    check('bookings_tickets_positive', sql`${t.tickets} > 0`),
    check('bookings_unit_price_non_negative', sql`${t.unitPriceSnapshot} >= 0`),
    check('bookings_total_matches', sql`${t.totalPrice} = ${t.unitPriceSnapshot} * ${t.tickets}`),
    check(
      'bookings_cancelled_at_matches_status',
      sql`(${t.status} = 'cancelled') = (${t.cancelledAt} is not null)`,
    ),
  ],
);

/** The seats of a film booking. Cancelling releases them but keeps the record. */
export const bookingSeats = pgTable(
  'booking_seats',
  {
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'restrict' }),
    seat: text('seat').notNull(),
    releasedAt: timestamptz('released_at'),
  },
  (t) => [
    primaryKey({ columns: [t.bookingId, t.seat] }),
    // The last line of defence against selling one seat twice.
    uniqueIndex('booking_seats_one_holder')
      .on(t.eventId, t.seat)
      .where(sql`${t.releasedAt} is null`),
  ],
);

/** A picture an admin uploaded for an event, shown instead of the built-in artwork. */
export const eventCovers = pgTable('event_covers', {
  eventId: uuid('event_id')
    .primaryKey()
    .references(() => events.id, { onDelete: 'cascade' }),
  contentType: text('content_type').notNull(),
  data: bytea('data').notNull(),
  updatedAt: timestamptz('updated_at').notNull().defaultNow(),
});

/** A profile photo, at most one each. */
export const avatars = pgTable('avatars', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => profiles.id, { onDelete: 'cascade' }),
  contentType: text('content_type').notNull(),
  data: bytea('data').notNull(),
  updatedAt: timestamptz('updated_at').notNull().defaultNow(),
});

/** The home page's sliding banners, chosen by an admin. */
export const banners = pgTable('banners', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventId: uuid('event_id')
    .notNull()
    .references(() => events.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  /** A wide picture of its own; without one the banner is drawn from the event's cover. */
  contentType: text('content_type'),
  data: bytea('data'),
  updatedAt: timestamptz('updated_at').notNull().defaultNow(),
});

/** What was paid for a booking. Holds the provider's references, never card or bank details. */
export const payments = pgTable('payments', {
  bookingId: uuid('booking_id')
    .primaryKey()
    .references(() => bookings.id, { onDelete: 'cascade' }),
  provider: text('provider').notNull(),
  /** Unique, so one payment can never pay for two bookings. */
  paymentId: text('payment_id').notNull().unique(),
  orderId: text('order_id'),
  amount: numeric('amount', { precision: 16, scale: 2 }).notNull(),
  refundId: text('refund_id'),
  createdAt: timestamptz('created_at').notNull().defaultNow(),
});

export type EventRow = typeof events.$inferSelect;
export type BookingRow = typeof bookings.$inferSelect;
