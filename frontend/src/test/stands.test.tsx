import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { aBooking, anEvent, mockApi, payByCard, renderApp, signIn } from './utils';

const match = anEvent({
  id: 'm1',
  eventCode: 'SPT-IPL',
  name: 'Mumbai vs Chennai: T20 Night',
  category: 'sports',
  venue: 'Wankhede Stadium, Mumbai',
  ticketPrice: '1000.00',
});
const stand = (code: string, name: string, price: string, available: number) => ({
  code,
  name,
  price,
  capacity: 20,
  available,
});
const cricket = {
  ground: 'cricket',
  stands: [
    stand('PAV', 'Pavilion Stand', '4000.00', 3),
    stand('ELITE', 'Elite Lounge', '3500.00', 0),
    stand('UPPER', 'Upper Stand', '1000.00', 20),
  ],
};
const booked = aBooking({
  tickets: 2,
  totalPrice: '8000.00',
  stand: 'Pavilion Stand',
  seats: ['PAV-1', 'PAV-2'],
  event: { ...aBooking().event, category: 'sports' },
});
const BOOK = 'POST /api/events/m1/book';

async function open(routes: Parameters<typeof mockApi>[0] = {}, event = match, map = cricket) {
  signIn();
  const calls = mockApi({
    'GET /api/events/m1': { body: { data: event } },
    'GET /api/events/m1/stands': { body: { data: map } },
    ...routes,
  });
  const user = renderApp('/events/m1');
  const list = within(await screen.findByRole('group', { name: 'Select a stand' }));
  const yours = () => within(screen.getByRole('complementary', { name: 'Your selection' }));
  return { user, calls, list, yours };
}

describe('choosing a stand for a match', () => {
  it('lists the stands with prices beside a map of the ground', async () => {
    const { list } = await open();
    expect(list.getByRole('button', { name: /Pavilion Stand.*₹4,000/ })).toBeInTheDocument();
    expect(list.getByRole('button', { name: /Elite Lounge.*Sold out/ })).toBeDisabled();
    expect(screen.getByRole('img', { name: 'Map of the cricket ground' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Number of tickets')).not.toBeInTheDocument();
  });

  it('adds up the chosen stand, offering no more tickets than it has left', async () => {
    const { user, list, yours } = await open();
    expect(yours().getByText(/choose a stand/i)).toBeInTheDocument();
    await user.click(list.getByRole('button', { name: /Pavilion Stand/ }));

    const counts = within(yours().getByRole('group', { name: 'Number of tickets' }));
    const more = () => counts.getByRole('button', { name: 'One ticket more' });
    const fewer = () => counts.getByRole('button', { name: 'One ticket fewer' });
    expect(fewer()).toBeDisabled();
    await user.click(more());
    await user.click(more());
    // Three are left in the stand, so the count stops there.
    expect(more()).toBeDisabled();
    await user.click(fewer());
    expect(counts.getByRole('status', { name: 'Tickets chosen' })).toHaveTextContent('2');
    expect(yours().getByText('Tickets (2)')).toBeInTheDocument();
    expect(yours().getByRole('status', { name: 'Total price' })).toHaveTextContent('₹8,000.00');
  });

  it('can be picked on the map too', async () => {
    const { user, yours } = await open();
    await user.click(document.querySelector('[data-stand="UPPER"]')!);
    expect(yours().getByText('Upper Stand')).toBeInTheDocument();
  });

  it('books the tickets in that stand and shows the seats given', async () => {
    const { user, calls, list, yours } = await open({
      [BOOK]: { status: 201, body: { data: booked } },
    });
    await user.click(list.getByRole('button', { name: /Pavilion Stand/ }));
    await user.click(yours().getByRole('button', { name: 'One ticket more' }));
    await user.click(yours().getByRole('button', { name: 'Book tickets' }));
    await payByCard(user);

    expect(await screen.findByRole('heading', { name: 'You’re going!' })).toBeInTheDocument();
    expect(screen.getByText('Pavilion Stand, seats 1, 2')).toBeInTheDocument();
    const call = calls.find((c) => c.path === '/api/events/m1/book')!;
    expect(call.body).toEqual({
      stand: 'PAV',
      tickets: 2,
      payment: expect.stringMatching(/^mock_ok_/),
    });
    expect(call.headers['Idempotency-Key']).toBeTruthy();
  });

  it('draws a pitch for football', async () => {
    const football = { ground: 'football', stands: [stand('MAIN', 'Main Stand', '2400.00', 5)] };
    await open({}, { ...match, name: 'City Football Derby' }, football);
    expect(screen.getByRole('img', { name: 'Map of the football ground' })).toBeInTheDocument();
  });

  it('keeps the ticket counter for other sports', async () => {
    signIn();
    mockApi({
      'GET /api/events/m1': {
        body: { data: { ...match, eventCode: 'SPT-RUN', name: 'City Marathon' } },
      },
    });
    renderApp('/events/m1');
    expect(await screen.findByLabelText('Number of tickets')).toBeInTheDocument();
  });
});

describe('a stand on My bookings', () => {
  it('names the stand and seat numbers', async () => {
    signIn();
    mockApi({ 'GET /api/bookings/me': { body: { data: [booked] } } });
    renderApp('/bookings');
    expect(await screen.findByText(/Pavilion Stand, seats 1, 2/)).toBeInTheDocument();
  });
});
