import { createHmac, randomBytes } from 'node:crypto';

export const KEY_ID = 'rzp_test_FakeKeyForTests';
export const KEY_SECRET = 'fake-secret-only-for-tests';

export interface FakePayment {
  id: string;
  order_id: string;
  amount: number;
  status: 'authorized' | 'captured' | 'failed';
}
interface Order {
  id: string;
  amount: number;
  notes: Record<string, string>;
}

const id = (prefix: string) => `${prefix}_${randomBytes(7).toString('hex')}`;

/** Behaves like the parts of Razorpay's REST API the gateway uses. Nothing leaves the process. */
export function fakeRazorpay() {
  const orders = new Map<string, Order>();
  const payments = new Map<string, FakePayment>();
  const calls: { method: string; path: string; body: Record<string, unknown>; auth: string }[] = [];
  const state = { down: false, refundsFail: false };

  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  const fetcher = (async (url: string, init: RequestInit = {}) => {
    const path = new URL(url).pathname.replace('/v1', '');
    const body = init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    const auth = (init.headers as Record<string, string>).Authorization ?? '';
    calls.push({ method: init.method ?? 'GET', path, body, auth });
    if (state.down) return reply({ error: { description: 'down' } }, 500);

    if (path === '/orders') {
      const order = { id: id('order'), amount: body.amount as number, notes: body.notes as never };
      orders.set(order.id, order);
      return reply({ ...order, currency: 'INR' });
    }
    const order = orders.get(path.split('/')[2]!);
    if (path.startsWith('/orders/')) return order ? reply(order) : reply({}, 404);
    const [, , paymentId, action] = path.split('/');
    const payment = payments.get(paymentId!);
    if (!payment) return reply({}, 404);
    if (action === 'capture') {
      payment.status = 'captured';
      return reply(payment);
    }
    if (action === 'refund') {
      return state.refundsFail ? reply({}, 500) : reply({ id: id('rfnd') });
    }
    return reply(payment);
  }) as typeof fetch;

  /** What the checkout window hands back after the visitor pays for an order. */
  function pay(orderId: string, overrides: Partial<FakePayment> = {}) {
    const payment: FakePayment = {
      id: id('pay'),
      order_id: orderId,
      amount: orders.get(orderId)!.amount,
      status: 'authorized',
      ...overrides,
    };
    payments.set(payment.id, payment);
    const signature = createHmac('sha256', KEY_SECRET)
      .update(`${orderId}|${payment.id}`)
      .digest('hex');
    return { orderId, paymentId: payment.id, signature };
  }

  const called = (action: string) => calls.filter((c) => c.path.endsWith(`/${action}`));
  return { fetcher, pay, calls, called, state, orders };
}
