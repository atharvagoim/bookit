import type {
  PaymentOrder,
  PaymentToken,
  Banner,
  Booking,
  EventDetails,
  Page,
  Session,
  User,
  SeatMap,
  StandMap,
} from '../lib/types';
import { ApiError, request } from './client';
import { sessionStore } from './session-store';

export type EventPayload = Omit<EventDetails, 'id' | 'totalSeats' | 'availableSeats'>;
type Data<T> = { data: T };

export interface AnalyticsAnswer {
  title: string;
  query: { intent: string; from?: string; to?: string; limit?: number };
  columns: { key: string; label: string }[];
  rows: Record<string, string | number>[];
}

interface ReportFigures {
  title: string;
  columns: { key: string; label: string }[];
  rows: Record<string, string | number>[];
}
interface Comparison {
  current: ReportFigures;
  previous: ReportFigures;
}

/** What would be booked, so that the server can price an order for it. */
export interface OrderRequest {
  eventId: string;
  booking: { tickets?: number; seats?: string[]; stand?: string };
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AssistantReply {
  answer: string;
  events: EventDetails[];
  total: number;
  /** The search that was run, in the events page's own query parameters. */
  filters: Record<string, string> | null;
  sources: { slug: string; title: string; section: string }[];
}

interface PolicySummary {
  slug: string;
  title: string;
  summary: string;
}

export interface InsightsAnswer {
  period: { days: number; from: string; to: string; previousFrom: string; previousTo: string };
  figures: {
    revenue: Comparison;
    cancellations: Comparison;
    categories: Comparison;
    topEvents: Comparison;
    occupancy: ReportFigures;
  };
  insight: { summary: string; highlights: string[]; concerns: string[] };
}

export interface Recommendations {
  recommendations: { event: EventDetails; reason: string }[];
  basedOn: { categories: { category: string; bookings: number }[]; averagePrice: string | null };
  message?: string;
}

export interface EventDraft {
  description: string;
  highlights: string[];
  faqs: { question: string; answer: string }[];
  promo: string;
}

/**
 * Books with the mock, or for Razorpay confirms the booking that has held the seats since the
 * order was made.
 */
function bookOrConfirm(path: string, body: object, idempotencyKey: string, payment?: PaymentToken) {
  if (typeof payment === 'object' && payment.bookingId) {
    const { bookingId, ...signed } = payment;
    return unwrap(
      request<Data<Booking>>(`/api/bookings/${bookingId}/confirm`, {
        method: 'POST',
        body: { payment: signed },
      }),
    );
  }
  return unwrap(
    request<Data<Booking>>(path, {
      method: 'POST',
      body: { ...body, payment },
      headers: { 'Idempotency-Key': idempotencyKey },
    }),
  );
}

const unwrap = <T>(promise: Promise<Data<T>>) => promise.then((response) => response.data);
const query = (params: Record<string, string | number>) =>
  new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();

type RegisterResult =
  { requiresEmailConfirmation: true } | ({ requiresEmailConfirmation: false } & Session);

type OverviewEvent = Pick<EventDetails, 'id' | 'name' | 'eventCode' | 'category' | 'cover'>;
export interface AdminOverview {
  days: number;
  current: Record<'bookings' | 'tickets' | 'cancellations', number> & { revenue: string };
  previous: AdminOverview['current'];
  daily: {
    day: string;
    revenue: string;
    bookings: number;
    tickets: number;
    cancellations: number;
  }[];
  topEvents: (OverviewEvent & { revenue: string; tickets: number })[];
  nearlyFull: (OverviewEvent & { totalSeats: number; availableSeats: number })[];
  categories: { category: string; revenue: string; tickets: number }[];
  cities: { city: string; revenue: string; tickets: number }[];
  /** 1 is Monday. All seven are always there. */
  weekdays: { weekday: number; bookings: number }[];
  /** Upcoming events under 25%, 50%, 75% and up to 100% full. */
  filling: number[];
  latest: {
    id: string;
    name: string;
    tickets: number;
    total: string;
    status: Booking['status'];
    bookedAt: string;
  }[];
}

/**
 * Reads what the shop shows: as whoever is signed in, or for a guest from the public copy of the
 * same answers. Someone whose session has just ended carries on as a guest.
 */
async function browse<T>(path: string): Promise<T> {
  if (sessionStore.get()) {
    try {
      return await request<T>(`/api${path}`);
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401) || sessionStore.get()) throw error;
    }
  }
  return request<T>(`/api/public${path}`);
}

export const api = {
  logout: () => request<void>('/api/auth/logout', { method: 'POST' }),
  register: (body: { name: string; email: string; password: string; age: number }) =>
    unwrap(request<Data<RegisterResult>>('/api/auth/register', { method: 'POST', body })),
  login: (body: { email: string; password: string }) =>
    unwrap(request<Data<Session>>('/api/auth/login', { method: 'POST', body })),

  /** Whether this server has demo accounts to try, and signing in to one. */
  hasDemo: () => unwrap(request<Data<{ available: boolean }>>('/api/auth/demo')),
  demo: (role: User['role']) =>
    unwrap(request<Data<Session>>('/api/auth/demo', { method: 'POST', body: { role } })),

  /** The current account as the server sees it, including its role right now. */
  me: () => unwrap(request<Data<User>>('/api/auth/me')),
  setPhoto: (file: File) =>
    unwrap(request<Data<{ user: User }>>('/api/auth/account/avatar', { method: 'PUT', file })),
  removePhoto: () =>
    unwrap(request<Data<{ user: User }>>('/api/auth/account/avatar', { method: 'DELETE' })),
  rename: (body: { name: string }) =>
    unwrap(request<Data<{ user: User }>>('/api/auth/account/name', { method: 'PUT', body })),
  changeEmail: (body: { email: string; password: string }) =>
    unwrap(
      request<Data<Session & { pending: boolean }>>('/api/auth/account/email', {
        method: 'PUT',
        body,
      }),
    ),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    unwrap(request<Data<Session>>('/api/auth/account/password', { method: 'PUT', body })),
  signOutEverywhere: () =>
    request<void>('/api/auth/account/sign-out-everywhere', { method: 'POST' }),

  searchEvents: (params: Record<string, string | number>) =>
    browse<Page<EventDetails>>(`/events/search?${query(params)}`),
  myRecommendations: () =>
    unwrap(
      browse<Data<{ basis: 'history' | 'random'; events: EventDetails[] }>>('/recommendations'),
    ),
  upcomingEvents: (limit: number) => browse<Page<EventDetails>>(`/events?limit=${limit}`),
  event: (id: string) => unwrap(browse<Data<EventDetails>>(`/events/${id}`)),
  createEvent: (body: EventPayload & { totalSeats: number }) =>
    unwrap(request<Data<EventDetails>>('/api/events', { method: 'POST', body })),
  updateEvent: (id: string, body: EventPayload) =>
    unwrap(request<Data<EventDetails>>(`/api/events/${id}`, { method: 'PUT', body })),
  deleteEvent: (id: string) => request<void>(`/api/events/${id}`, { method: 'DELETE' }),
  addSeats: (id: string, seats: number) =>
    unwrap(
      request<Data<EventDetails>>(`/api/events/${id}/add-seats`, {
        method: 'POST',
        body: { seats },
      }),
    ),

  book: (eventId: string, tickets: number, idempotencyKey: string, payment?: PaymentToken) =>
    bookOrConfirm(`/api/events/${eventId}/book`, { tickets }, idempotencyKey, payment),
  seatMap: (eventId: string) => unwrap(browse<Data<SeatMap>>(`/events/${eventId}/seats`)),
  bookSeats: (eventId: string, seats: string[], idempotencyKey: string, payment?: PaymentToken) =>
    bookOrConfirm(`/api/events/${eventId}/book`, { seats }, idempotencyKey, payment),
  stands: (eventId: string) => unwrap(browse<Data<StandMap>>(`/events/${eventId}/stands`)),
  bookStand: (
    eventId: string,
    stand: string,
    tickets: number,
    idempotencyKey: string,
    payment?: PaymentToken,
  ) => bookOrConfirm(`/api/events/${eventId}/book`, { stand, tickets }, idempotencyKey, payment),
  paymentConfig: () =>
    unwrap(request<Data<{ provider: 'mock' | 'razorpay' | 'none' }>>('/api/payments/config')),
  /** Holds the seats and makes the order. The same key gets the same hold back. */
  paymentOrder: ({ eventId, booking }: OrderRequest, idempotencyKey: string) =>
    unwrap(
      request<Data<PaymentOrder>>(`/api/events/${eventId}/order`, {
        method: 'POST',
        body: booking,
        headers: { 'Idempotency-Key': idempotencyKey },
      }),
    ),
  myBookings: () => unwrap(request<Data<Booking[]>>('/api/bookings/me')),
  cancelBooking: (id: string) =>
    unwrap(request<Data<Booking>>(`/api/bookings/${id}/cancel`, { method: 'POST' })),

  banners: () => unwrap(browse<Data<Banner[]>>('/banners')),
  adminBanners: () => unwrap(request<Data<Banner[]>>('/api/admin/banners')),
  addBanner: (eventId: string) =>
    request<void>('/api/admin/banners', { method: 'POST', body: { eventId } }),
  changeBanner: (id: string, eventId: string) =>
    request<void>(`/api/admin/banners/${id}`, { method: 'PUT', body: { eventId } }),
  moveBanner: (id: string, direction: 'up' | 'down') =>
    request<void>(`/api/admin/banners/${id}/move`, { method: 'POST', body: { direction } }),
  setBannerImage: (id: string, file: File) =>
    request<void>(`/api/admin/banners/${id}/image`, { method: 'PUT', file }),
  removeBannerImage: (id: string) =>
    request<void>(`/api/admin/banners/${id}/image`, { method: 'DELETE' }),
  removeBanner: (id: string) => request<void>(`/api/admin/banners/${id}`, { method: 'DELETE' }),
  adminOverview: (days: number) =>
    unwrap(request<Data<AdminOverview>>(`/api/admin/overview?days=${days}`)),
  adminEvents: (page: number, q = '') =>
    request<Page<EventDetails>>(
      `/api/admin/events?page=${page}&limit=20${q ? `&q=${encodeURIComponent(q)}` : ''}`,
    ),
  setCover: (id: string, file: File) =>
    request<void>(`/api/events/${id}/cover`, { method: 'PUT', file }),
  removeCover: (id: string) => request<void>(`/api/events/${id}/cover`, { method: 'DELETE' }),
  recommendEvents: (body: { budget?: number; notes?: string }) =>
    unwrap(request<Data<Recommendations>>('/api/recommendations', { method: 'POST', body })),
  generateInsights: (days: number) =>
    unwrap(
      request<Data<InsightsAnswer>>('/api/admin/ai/insights', { method: 'POST', body: { days } }),
    ),
  askAnalytics: (question: string) =>
    unwrap(
      request<Data<AnalyticsAnswer>>('/api/admin/ai/analytics', {
        method: 'POST',
        body: { question },
      }),
    ),
  askSupport: (question: string) =>
    unwrap(
      request<Data<{ answer: string }>>('/api/support/ask', { method: 'POST', body: { question } }),
    ),
  askAssistant: (body: { question: string; history: ChatTurn[] }) =>
    unwrap(request<Data<AssistantReply>>('/api/assistant/ask', { method: 'POST', body })),
  policies: () => unwrap(request<Data<PolicySummary[]>>('/api/policies')),
  policy: (slug: string) =>
    unwrap(
      request<Data<PolicySummary & { markdown: string }>>(
        `/api/policies/${encodeURIComponent(slug)}`,
      ),
    ),
  draftEventContent: (body: {
    name: string;
    venue: string;
    category: string;
    eventDate: string;
    notes?: string;
  }) => unwrap(request<Data<EventDraft>>('/api/admin/ai/event-content', { method: 'POST', body })),
  adminBookings: (page: number) =>
    request<Page<Booking>>(`/api/admin/bookings?page=${page}&limit=20`),
};
