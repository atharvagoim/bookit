import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { aBooking, anEvent, mockApi, payByCard, renderApp, signIn } from './utils';

const show = anEvent({ id: 'e1', name: 'Jazz Night', category: 'concert', ticketPrice: '1000.00' });
const tier = (code: string, name: string, price: string, available: number) => ({
  code,
  name,
  price,
  capacity: 50,
  available,
});
const tiers = {
  ground: 'concert',
  stands: [
    tier('VIP', 'VIP', '3000.00', 2),
    tier('GOLD', 'Gold', '1750.00', 0),
    tier('GEN', 'General', '1000.00', 50),
  ],
};
const booked = aBooking({ tickets: 2, totalPrice: '6000.00', stand: 'VIP', seats: ['VIP-1'] });

async function open(routes: Parameters<typeof mockApi>[0] = {}) {
  signIn();
  const calls = mockApi({
    'GET /api/events/e1': { body: { data: show } },
    'GET /api/events/e1/stands': { body: { data: tiers } },
    'POST /api/events/e1/book': { status: 201, body: { data: booked } },
    ...routes,
  });
  const user = renderApp('/events/e1');
  const types = within(await screen.findByRole('group', { name: 'Ticket type' }));
  const total = () => screen.getByLabelText('Total price');
  return { user, calls, types, total };
}

describe('ticket types for a show', () => {
  it('lists them with prices, starting on the cheapest', async () => {
    const { types, total } = await open();
    expect(types.getByRole('button', { name: /VIP.*₹3,000/ })).toBeInTheDocument();
    expect(types.getByRole('button', { name: /Gold.*Sold out/ })).toBeDisabled();
    expect(types.getByRole('button', { name: /General.*₹1,000/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(total()).toHaveTextContent('₹1,000.00');
  });

  it('prices and limits the order by the type picked, and books it', async () => {
    const { user, calls, types, total } = await open();
    await user.click(types.getByRole('button', { name: /VIP/ }));
    await user.click(screen.getByRole('button', { name: 'One ticket more' }));
    expect(total()).toHaveTextContent('₹6,000.00');
    expect(screen.getByRole('button', { name: 'One ticket more' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Confirm booking' }));
    await payByCard(user);
    await screen.findByText('You’re going!');
    const call = calls.find((c) => c.method === 'POST')!;
    expect(call.body).toEqual({ stand: 'VIP', tickets: 2, payment: expect.any(String) });
  });
});

describe('a ticket type on My bookings', () => {
  it('is named, without seat numbers', async () => {
    signIn();
    mockApi({ 'GET /api/bookings/me': { body: { data: [booked] } } });
    renderApp('/bookings');
    expect(await screen.findByText(/VIP ·/)).toBeInTheDocument();
    expect(screen.queryByText(/seats 1/)).not.toBeInTheDocument();
  });
});
