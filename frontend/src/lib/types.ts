/** Shapes returned by the API. */
export const CATEGORIES = [
  'concert',
  'sports',
  'theatre',
  'comedy',
  'festival',
  'workshop',
] as const;
/** The API still knows "conference", which the site no longer offers. */
export type Category = (typeof CATEGORIES)[number] | 'conference';

export interface User {
  /** The address of the profile photo, if one was added. */
  avatar?: string;
  id: string;
  name: string;
  email: string;
  role: 'customer' | 'admin';
  /** A shared demo account: it can look, but not change itself or, as an admin, anything. */
  demo?: true;
}

export interface Session {
  accessToken: string;
  expiresAt: number;
  user: User;
}

interface EventSummary {
  /** The address of an uploaded cover, if there is one. */
  cover?: string | null;
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: Category;
  eventDate: string;
}

export interface EventDetails extends EventSummary {
  description: string;
  ticketPrice: string;
  totalSeats: number;
  availableSeats: number;
}

export interface SeatMap {
  rows: { label: string; seats: number }[];
  taken: string[];
}

export interface StandInfo {
  code: string;
  name: string;
  price: string;
  capacity: number;
  available: number;
}
export interface StandMap {
  /** A match's ground, or a show whose "stands" are ticket types. */
  ground: 'cricket' | 'football' | 'concert' | 'comedy';
  stands: StandInfo[];
}

export interface Banner {
  id: string;
  /** The address of its own picture, if the admin gave it one. */
  image: string | null;
  event: EventDetails;
}

/** A mock token, or what Razorpay's window returns. */
/** A mock token, or Razorpay's signed payment for the booking that holds the seats. */
export type PaymentToken =
  string | { orderId: string; paymentId: string; signature: string; bookingId?: string };

export interface PaymentOrder {
  orderId: string;
  /** Paise. */
  amount: number;
  currency: string;
  keyId: string;
  /** The booking holding the seats until it is paid for. */
  bookingId: string;
  holdExpiresAt: string;
}

export interface Booking {
  /** True once a cancelled booking's money has gone back. */
  refunded?: boolean;
  /** Given when the booking has just been paid for. */
  paymentReference?: string;
  /** The stand's name, for cricket and football. */
  stand?: string | null;
  /** Chosen seats, for films. */
  seats?: string[];
  id: string;
  eventId: string;
  tickets: number;
  unitPrice: string;
  totalPrice: string;
  status: 'confirmed' | 'cancelled';
  bookedAt: string;
  cancelledAt: string | null;
  cancellable: boolean;
  event: EventSummary;
  customer?: { name: string; email: string };
}

export interface Page<T> {
  data: T[];
  meta: { page: number; limit: number; total: number };
}
