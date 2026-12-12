import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { aBooking, anEvent, mockApi, page, payByCard, renderApp, signIn } from './utils';

const film = anEvent({
  id: 'f1',
  eventCode: 'THR-NCPA-BARD',
  name: 'Ramayana',
  category: 'theatre',
  venue: 'NCPA Theatre, Mumbai',
  ticketPrice: '500.00',
  totalSeats: 30,
  availableSeats: 28,
});
const rows = [
  { label: 'A', seats: 12 },
  { label: 'B', seats: 12 },
  { label: 'C', seats: 6 },
];
const SEATS = 'GET /api/events/f1/seats';
const BOOK = 'POST /api/events/f1/book';
const booked = aBooking({
  tickets: 2,
  totalPrice: '1000.00',
  seats: ['B7', 'B8'],
});

async function open(routes: Parameters<typeof mockApi>[0] = {}) {
  signIn();
  const calls = mockApi({
    'GET /api/events/f1': { body: { data: film } },
    [SEATS]: { body: { data: { rows, taken: ['A1', 'A2'] } } },
    ...routes,
  });
  const user = renderApp('/events/f1');
  await screen.findByRole('group', { name: 'Seats' });
  const seat = (name: string) => screen.getByRole('button', { name: `Seat ${name}` });
  const summary = () => within(screen.getByRole('complementary', { name: 'Booking summary' }));
  return { user, calls, seat, summary };
}

describe('choosing seats for a film', () => {
  it('shows the screen, the rows, a key and the film beside them', async () => {
    const { summary } = await open();
    expect(screen.getByText('Screen')).toBeInTheDocument();
    const hall = within(screen.getByRole('group', { name: 'Seats' }));
    expect(hall.getAllByRole('button')).toHaveLength(30);
    for (const label of ['A', 'B', 'C']) expect(hall.getByText(label)).toBeInTheDocument();
    for (const state of ['Available', 'Selected', 'Unavailable']) {
      expect(screen.getByText(state)).toBeInTheDocument();
    }
    expect(summary().getByRole('heading', { name: 'Ramayana' })).toBeInTheDocument();
    // The poster is decoration beside its title, so it has no accessible name of its own.
    const side = screen.getByRole('complementary', { name: 'Booking summary' });
    expect(side.querySelector('img')).toHaveAttribute('src', '/movies/ramayana.jpg');
    expect(screen.queryByLabelText('Number of tickets')).not.toBeInTheDocument();
  });

  it('greys out taken seats and adds up the ones picked', async () => {
    const { user, seat, summary } = await open();
    expect(screen.getByRole('button', { name: 'Seat A1, taken' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Book seats' })).toBeDisabled();

    await user.click(seat('B8'));
    await user.click(seat('B7'));
    expect(seat('B7')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('status', { name: 'Chosen seats' })).toHaveTextContent('B7, B8');
    expect(summary().getByText('Tickets (2)')).toBeInTheDocument();
    expect(summary().getAllByText('₹1,000.00')).not.toHaveLength(0);

    await user.click(seat('B7'));
    expect(seat('B7')).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('button', { name: 'Clear seats' }));
    expect(seat('B8')).toHaveAttribute('aria-pressed', 'false');
  });

  it('books exactly the chosen seats and confirms them', async () => {
    const { user, calls, seat } = await open({ [BOOK]: { status: 201, body: { data: booked } } });
    await user.click(seat('B8'));
    await user.click(seat('B7'));
    await user.click(screen.getByRole('button', { name: 'Book seats' }));
    await payByCard(user);

    expect(await screen.findByRole('heading', { name: 'You’re going!' })).toBeInTheDocument();
    expect(screen.getByText('B7, B8')).toBeInTheDocument();
    const call = calls.find((c) => c.path === '/api/events/f1/book')!;
    expect(call.body).toEqual({ seats: ['B7', 'B8'], payment: expect.stringMatching(/^mock_ok_/) });
    expect(call.headers['Idempotency-Key']).toBeTruthy();
  });

  it('allows ten seats at most', async () => {
    const { user, seat } = await open();
    for (let number = 1; number <= 10; number++) await user.click(seat(`B${number}`));
    await user.click(seat('B11'));
    expect(seat('B11')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText(/up to 10 seats/i)).toBeInTheDocument();
  });

  it('says so when a seat has just gone, and lets it go', async () => {
    let gone = false;
    const { user, seat } = await open({
      [SEATS]: () => ({ body: { data: { rows, taken: gone ? ['A1', 'A2', 'B7'] : ['A1'] } } }),
      [BOOK]: () => {
        gone = true;
        return {
          status: 409,
          body: { error: { code: 'SEAT_TAKEN', message: 'Already booked: B7. Choose again' } },
        };
      },
    });
    await user.click(seat('B7'));
    await user.click(screen.getByRole('button', { name: 'Book seats' }));
    await payByCard(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('Already booked: B7');
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Seat B7, taken' })).toBeDisabled(),
    );
    expect(screen.getByRole('button', { name: 'Book seats' })).toBeDisabled();
  });
});

describe('seats on My bookings', () => {
  it('lists the seats of a film booking', async () => {
    signIn();
    mockApi({
      'GET /api/bookings/me': { body: { data: [booked] } },
      'GET /api/events': page([]),
    });
    renderApp('/bookings');
    expect(await screen.findByText(/Seats B7, B8/)).toBeInTheDocument();
  });
});
