import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { aBooking, anEvent, mockApi, payByCard, renderApp, signIn } from './utils';

describe('booking flow', () => {
  it('updates the total live and confirms the booking', async () => {
    signIn();
    const calls = mockApi({
      'GET /api/events/e1': { body: { data: anEvent({ ticketPrice: '19.99' }) } },
      'POST /api/events/e1/book': {
        status: 201,
        body: { data: aBooking({ tickets: 3, totalPrice: '59.97' }) },
      },
    });
    const user = renderApp('/events/e1');
    await user.click(await screen.findByRole('button', { name: 'One ticket more' }));
    await user.click(screen.getByRole('button', { name: 'One ticket more' }));
    expect(screen.getByLabelText('Total price')).toHaveTextContent('₹59.97');

    await user.click(screen.getByRole('button', { name: 'Confirm booking' }));
    await payByCard(user);
    expect(await screen.findByText('You’re going!')).toBeInTheDocument();
    const post = calls.find((c) => c.method === 'POST')!;
    expect(post.body).toEqual({ tickets: 3, payment: expect.stringMatching(/^mock_ok_/) });
    expect(post.headers['Idempotency-Key']).toMatch(/^[\w-]{8,}$/);
  });

  it.each(['0', '1.5', '41'])('blocks %s tickets', async (value) => {
    signIn();
    mockApi({ 'GET /api/events/e1': { body: { data: anEvent() } } });
    const user = renderApp('/events/e1');
    const input = await screen.findByLabelText('Number of tickets');
    await user.clear(input);
    await user.type(input, value);
    expect(screen.getByRole('button', { name: 'Confirm booking' })).toBeDisabled();
  });

  it('does not allow more than 10 tickets in one booking', async () => {
    signIn();
    mockApi({ 'GET /api/events/e1': { body: { data: anEvent({ availableSeats: 40 }) } } });
    const user = renderApp('/events/e1');
    const input = await screen.findByLabelText('Number of tickets');
    await user.clear(input);
    await user.type(input, '11');
    expect(screen.getByRole('button', { name: 'Confirm booking' })).toBeDisabled();
    expect(screen.getByText('Choose a whole number from 1 to 10.')).toBeInTheDocument();
  });

  it('reuses the idempotency key when the same order is retried', async () => {
    signIn();
    let attempts = 0;
    const calls = mockApi({
      'GET /api/events/e1': { body: { data: anEvent() } },
      'POST /api/events/e1/book': () =>
        ++attempts === 1
          ? { status: 502, body: { error: { code: 'BAD_GATEWAY', message: 'Try again' } } }
          : { status: 201, body: { data: aBooking() } },
    });
    const user = renderApp('/events/e1');
    await user.click(await screen.findByRole('button', { name: 'Confirm booking' }));
    await payByCard(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again');
    // The checkout stays open on the failure; paying again is the retry.
    await user.click(screen.getByRole('button', { name: /^Pay / }));
    await screen.findByText('You’re going!');

    const keys = calls.filter((c) => c.method === 'POST').map((c) => c.headers['Idempotency-Key']);
    expect(keys[0]).toBe(keys[1]);
  });
});

describe('my bookings', () => {
  it('offers cancel only where allowed and cancels after confirmation', async () => {
    signIn();
    let cancelled = false;
    const calls = mockApi({
      'GET /api/bookings/me': () => ({
        body: {
          data: [
            aBooking(cancelled ? { status: 'cancelled', cancellable: false } : {}),
            aBooking({
              id: 'b2',
              cancellable: false,
              event: anEvent({ id: 'e2', name: 'Old Show' }),
            }),
          ],
        },
      }),
      'POST /api/bookings/b1000000-0000/cancel': () => {
        cancelled = true;
        return { body: { data: aBooking({ status: 'cancelled' }) } };
      },
    });
    const user = renderApp('/bookings');
    expect(
      await screen.findByRole('button', { name: 'Cancel booking for Jazz Night' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Cancel booking for Old Show' }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel booking for Jazz Night' }));
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Yes, cancel' }),
    );
    expect(await screen.findByText(/seats are back on sale/)).toBeInTheDocument();
    expect(await screen.findByText('cancelled')).toBeInTheDocument();
  });

  it('shows an empty state', async () => {
    signIn();
    mockApi({ 'GET /api/bookings/me': { body: { data: [] } } });
    renderApp('/bookings');
    expect(await screen.findByText('No bookings yet')).toBeInTheDocument();
  });
});
