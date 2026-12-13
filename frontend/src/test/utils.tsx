import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { sessionStore } from '../api/session-store';
import { App } from '../App';
import type { Booking, EventDetails } from '../lib/types';

export function signIn(role: 'customer' | 'admin' = 'customer') {
  sessionStore.set({
    accessToken: 'test-token',
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
    user: { id: 'u1', name: 'Test', email: 't@example.test', role },
  });
}

type Reply = { status?: number; body?: unknown };
export type Call = { method: string; path: string; body: unknown; headers: Record<string, string> };

/** Replaces the network at the fetch boundary; unknown requests fail the test visibly. */
export function mockApi(routes: Record<string, Reply | ((call: Call) => Reply)>) {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const { pathname, search } = new URL(url);
    const call: Call = {
      method: init.method ?? 'GET',
      path: pathname + search,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : (init.body ?? undefined),
      headers: init.headers as Record<string, string>,
    };
    calls.push(call);
    const route = routes[`${call.method} ${pathname}`];
    if (!route) throw new Error(`Unmocked request: ${call.method} ${pathname}`);
    const { status = 200, body } = typeof route === 'function' ? route(call) : route;
    return new Response(status === 204 ? null : JSON.stringify(body), { status });
  });
  return calls;
}

export function renderApp(path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

export const anEvent = (overrides: Partial<EventDetails> = {}): EventDetails => ({
  id: 'e1',
  eventCode: 'JAZZ-1',
  name: 'Jazz Night',
  venue: 'Blue Room',
  category: 'concert',
  description: 'Live jazz.',
  eventDate: new Date(Date.now() + 86_400_000).toISOString(),
  ticketPrice: '250.00',
  totalSeats: 100,
  availableSeats: 40,
  ...overrides,
});

export const aBooking = (overrides: Partial<Booking> = {}): Booking => ({
  id: 'b1000000-0000',
  eventId: 'e1',
  tickets: 2,
  unitPrice: '250.00',
  totalPrice: '500.00',
  status: 'confirmed',
  bookedAt: new Date().toISOString(),
  cancelledAt: null,
  cancellable: true,
  event: anEvent(),
  ...overrides,
});

export const page = <T,>(data: T[]) => ({
  body: { data, meta: { page: 1, limit: 12, total: data.length } },
});

/** Completes the mock checkout with a test card; the default one is approved. */
export async function payByCard(
  user: ReturnType<typeof renderApp>,
  number = '4111 1111 1111 1111',
) {
  const checkout = within(await screen.findByRole('dialog', { name: 'Payment' }));
  await user.type(checkout.getByLabelText('Card number'), number);
  await user.type(checkout.getByLabelText('Expiry (MM/YY)'), '12/39');
  await user.type(checkout.getByLabelText('CVV'), '123');
  await user.click(checkout.getByRole('button', { name: /^Pay / }));
}

/** Seven days of figures for the admin overview; the last day is the busiest. */
export const anOverview = (overrides: object = {}) => ({
  body: {
    data: {
      days: 30,
      current: { revenue: '12000.00', bookings: 24, tickets: 60, cancellations: 3 },
      previous: { revenue: '8000.00', bookings: 30, tickets: 60, cancellations: 0 },
      daily: [1000, 0, 2000, 1500, 500, 2000, 5000].map((revenue, i) => ({
        day: `2031-03-0${i + 1}`,
        revenue: `${revenue}.00`,
        bookings: revenue / 500,
        tickets: revenue / 250,
        cancellations: i === 3 ? 3 : 0,
      })),
      topEvents: [
        {
          id: 'e1',
          name: 'Jazz Night',
          eventCode: 'JAZZ-1',
          category: 'concert',
          cover: null,
          revenue: '9000.00',
          tickets: 36,
        },
      ],
      nearlyFull: [
        {
          id: 'e2',
          name: 'Laugh Lab',
          eventCode: 'COM-1',
          category: 'comedy',
          cover: null,
          totalSeats: 50,
          availableSeats: 4,
        },
      ],
      categories: [
        { category: 'theatre', revenue: '9000.00', tickets: 36 },
        { category: 'comedy', revenue: '3000.00', tickets: 24 },
      ],
      cities: [
        { city: 'Mumbai', revenue: '8000.00', tickets: 40 },
        { city: 'Pune', revenue: '4000.00', tickets: 20 },
      ],
      weekdays: [2, 1, 0, 4, 9, 6, 2].map((bookings, i) => ({ weekday: i + 1, bookings })),
      filling: [12, 5, 3, 2],
      latest: [
        {
          id: 'b1',
          name: 'Jazz Night',
          tickets: 2,
          total: '500.00',
          status: 'confirmed',
          bookedAt: '2031-03-07T12:00:00.000Z',
        },
        {
          id: 'b2',
          name: 'Laugh Lab',
          tickets: 1,
          total: '300.00',
          status: 'cancelled',
          bookedAt: '2031-03-06T12:00:00.000Z',
        },
      ],
      ...overrides,
    },
  },
});
