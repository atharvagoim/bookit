import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aBooking, anEvent, mockApi, renderApp, signIn } from './utils';

interface Options {
  key: string;
  order_id: string;
  amount: number;
  handler: (response: Record<string, string>) => void;
  modal: { ondismiss: () => void };
}
let opened: Options[] = [];

beforeEach(() => {
  opened = [];
  // Stands in for Razorpay's own window, which the real script would add to the page.
  vi.stubGlobal(
    'Razorpay',
    class {
      constructor(private readonly options: Options) {}
      open() {
        opened.push(this.options);
      }
      on() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

const order = { orderId: 'order_1', amount: 25000, currency: 'INR', keyId: 'rzp_test_abc' };
const paid = {
  razorpay_order_id: 'order_1',
  razorpay_payment_id: 'pay_1',
  razorpay_signature: 'sig',
};

async function open(routes: Parameters<typeof mockApi>[0] = {}) {
  signIn();
  const calls = mockApi({
    'GET /api/events/e1': { body: { data: anEvent({ ticketPrice: '250.00' }) } },
    'GET /api/payments/config': { body: { data: { provider: 'razorpay' } } },
    'POST /api/events/e1/order': { body: { data: order } },
    'POST /api/events/e1/book': {
      status: 201,
      body: { data: { ...aBooking(), paymentReference: 'pay_1' } },
    },
    ...routes,
  });
  const user = renderApp('/events/e1');
  await waitFor(() => expect(calls.some((c) => c.path === '/api/payments/config')).toBe(true));
  await user.click(await screen.findByRole('button', { name: 'Confirm booking' }));
  const checkout = () => within(screen.getByRole('dialog', { name: 'Payment' }));
  const posts = (path: string) => calls.filter((c) => c.path === path && c.method === 'POST');
  return { user, checkout, posts };
}

describe('paying with Razorpay', () => {
  it('opens Razorpay’s window for an order made by the server', async () => {
    const { user, checkout, posts } = await open();
    expect(checkout().queryByLabelText('Card number')).not.toBeInTheDocument();
    expect(checkout().getByText(/test mode: no money is taken/i)).toBeInTheDocument();
    await user.click(checkout().getByRole('button', { name: 'Pay ₹250.00 with Razorpay' }));

    await waitFor(() => expect(opened).toHaveLength(1));
    expect(posts('/api/events/e1/order')[0]!.body).toEqual({ tickets: 1 });
    expect(opened[0]).toMatchObject({ key: 'rzp_test_abc', order_id: 'order_1', amount: 25000 });
    expect(posts('/api/events/e1/book')).toHaveLength(0);
  });

  it('books with what Razorpay returns once paid', async () => {
    const { user, checkout, posts } = await open();
    await user.click(checkout().getByRole('button', { name: /with Razorpay/ }));
    await waitFor(() => expect(opened).toHaveLength(1));
    act(() => opened[0]!.handler(paid));

    expect(await screen.findByText('You’re going!')).toBeInTheDocument();
    expect(posts('/api/events/e1/book')[0]!.body).toEqual({
      tickets: 1,
      payment: { orderId: 'order_1', paymentId: 'pay_1', signature: 'sig' },
    });
  });

  it('books nothing if the window is closed', async () => {
    const { user, checkout, posts } = await open();
    await user.click(checkout().getByRole('button', { name: /with Razorpay/ }));
    await waitFor(() => expect(opened).toHaveLength(1));
    act(() => opened[0]!.modal.ondismiss());
    expect(posts('/api/events/e1/book')).toHaveLength(0);
    // The button comes back once the window's closing has been handled.
    expect(await checkout().findByRole('button', { name: /with Razorpay/ })).toBeEnabled();
  });

  it('shows why an order was refused', async () => {
    const { user, checkout } = await open({
      'POST /api/events/e1/order': {
        status: 409,
        body: { error: { code: 'SOLD_OUT', message: 'This event is sold out' } },
      },
    });
    await user.click(checkout().getByRole('button', { name: /with Razorpay/ }));
    expect(await checkout().findByRole('alert')).toHaveTextContent('sold out');
    expect(opened).toHaveLength(0);
  });
});

describe('a refund on My bookings', () => {
  it('is shown on the cancelled booking', async () => {
    signIn();
    mockApi({
      'GET /api/bookings/me': {
        body: { data: [aBooking({ status: 'cancelled', cancellable: false, refunded: true })] },
      },
    });
    renderApp('/bookings');
    expect(await screen.findByText(/refunded/i)).toBeInTheDocument();
  });
});
