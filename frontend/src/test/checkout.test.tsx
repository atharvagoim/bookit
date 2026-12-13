import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { aBooking, anEvent, mockApi, payByCard, renderApp, signIn } from './utils';

const BOOK = 'POST /api/events/e1/book';
const ok = { status: 201, body: { data: { ...aBooking(), paymentReference: 'PAY-ABC123XYZ9' } } };

async function open(routes: Parameters<typeof mockApi>[0] = {}, ticketPrice = '250.00') {
  signIn();
  const calls = mockApi({
    'GET /api/events/e1': { body: { data: anEvent({ ticketPrice }) } },
    [BOOK]: ok,
    ...routes,
  });
  const user = renderApp('/events/e1');
  await user.click(await screen.findByRole('button', { name: 'Confirm booking' }));
  const posts = () => calls.filter((c) => c.method === 'POST');
  const checkout = () => within(screen.getByRole('dialog', { name: 'Payment' }));
  return { user, posts, checkout };
}

describe('the mock payment gateway', () => {
  it('shows the amount and says no money is taken, before booking anything', async () => {
    const { posts, checkout } = await open();
    expect(checkout().getByText(/no money is taken/i)).toBeInTheDocument();
    expect(checkout().getByRole('button', { name: 'Pay ₹250.00' })).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it('books after a test card is approved, never sending the card to the server', async () => {
    const { user, posts } = await open();
    await payByCard(user);
    expect(await screen.findByText('You’re going!')).toBeInTheDocument();
    expect(screen.getByText('PAY-ABC123XYZ9')).toBeInTheDocument();
    expect(JSON.stringify(posts()[0]!.body)).not.toContain('4111');
    expect(posts()[0]!.body).toEqual({ tickets: 1, payment: expect.stringMatching(/^mock_ok_/) });
  });

  it('accepts a test UPI ID', async () => {
    const { user, posts, checkout } = await open();
    await user.click(checkout().getByRole('button', { name: 'UPI' }));
    await user.type(checkout().getByLabelText('UPI ID'), 'success@mock');
    await user.click(checkout().getByRole('button', { name: /^Pay / }));
    await screen.findByText('You’re going!');
    expect(posts()[0]!.body).toHaveProperty('payment', expect.stringMatching(/^mock_ok_/));
  });

  it('shows a decline and lets the visitor try another card', async () => {
    const { user, posts, checkout } = await open({
      [BOOK]: (call) =>
        String((call.body as { payment: string }).payment).startsWith('mock_declined_')
          ? {
              status: 402,
              body: { error: { code: 'PAYMENT_DECLINED', message: 'Payment was declined' } },
            }
          : ok,
    });
    await payByCard(user, '4000 0000 0000 0002');
    expect(await checkout().findByRole('alert')).toHaveTextContent('Payment was declined');

    await user.clear(checkout().getByLabelText('Card number'));
    await user.type(checkout().getByLabelText('Card number'), '4111111111111111');
    await user.click(checkout().getByRole('button', { name: /^Pay / }));
    expect(await screen.findByText('You’re going!')).toBeInTheDocument();
    expect(posts()).toHaveLength(2);
  });

  it.each([
    ['5555 5555 5555 4444', '12/39', '123', /use one of the test cards/i],
    ['4111 1111 1111 1111', '01/20', '123', /expiry/i],
    ['4111 1111 1111 1111', '12/39', '1', /cvv/i],
  ])('refuses %s %s %s before any request', async (number, expiry, cvv, message) => {
    const { user, posts, checkout } = await open();
    await user.type(checkout().getByLabelText('Card number'), number);
    await user.type(checkout().getByLabelText('Expiry (MM/YY)'), expiry);
    await user.type(checkout().getByLabelText('CVV'), cvv);
    await user.click(checkout().getByRole('button', { name: /^Pay / }));
    expect(checkout().getByRole('alert')).toHaveTextContent(message);
    expect(posts()).toHaveLength(0);
  });

  it('books nothing when the checkout is closed', async () => {
    const { user, posts, checkout } = await open();
    await user.click(checkout().getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it('skips the checkout for a free event', async () => {
    const { posts } = await open({}, '0.00');
    await screen.findByText('You’re going!');
    expect(posts()[0]!.body).toEqual({ tickets: 1 });
  });
});
