import { createHmac, randomBytes } from 'node:crypto';

export const KEY_ID = 'rzp_test_FakeKeyForTests';
export const KEY_SECRET = 'fake-secret-only-for-tests';
export const WEBHOOK_SECRET = 'fake-webhook-secret-only-for-tests';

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
const sign = (secret: string, text: string) =>
  createHmac('sha256', secret).update(text).digest('hex');

/** Behaves like the parts of Razorpay's REST API the gateway uses. Nothing leaves the process. */
export function fakeRazorpay() {
  const orders = new Map<string, Order>();
  const payments = new Map<string, FakePayment>();
  const calls: { method: string; path: string; body: Record<string, unknown>; auth: string }[] = [];
  const state: {
    down: boolean;
    refundsFail: boolean;
    /** Runs before each call is answered, while the caller waits. */
    onCall?: (path: string) => Promise<void>;
  } = { down: false, refundsFail: false };

  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  const fetcher = (async (url: string, init: RequestInit = {}) => {
    const path = new URL(url).pathname.replace('/v1', '');
    const body = init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    const auth = (init.headers as Record<string, string>).Authorization ?? '';
    calls.push({ method: init.method ?? 'GET', path, body, auth });
    await state.onCall?.(path);
    if (state.down) return reply({ error: { description: 'down' } }, 500);

    if (path === '/orders') {
      const order = { id: id('order'), amount: body.amount as number, notes: body.notes as never };
      orders.set(order.id, order);
      return reply({ ...order, currency: 'INR' });
    }
    const [, kind, key, action] = path.split('/');
    if (kind === 'orders') {
      const order = orders.get(key!);
      if (!order) return reply({}, 404);
      if (action === 'payments') {
        return reply({ items: [...payments.values()].filter((p) => p.order_id === key) });
      }
      return reply(order);
    }
    const payment = payments.get(key!);
    if (!payment) return reply({}, 404);
    if (action === 'capture') {
      // As Razorpay does: a payment can be captured only once.
      if (payment.status !== 'authorized') {
        return reply({ error: { description: 'already captured' } }, 400);
      }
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
    return {
      orderId,
      paymentId: payment.id,
      signature: sign(KEY_SECRET, `${orderId}|${payment.id}`),
    };
  }

  /** What Razorpay would post to the webhook about a payment, and its signature. */
  function webhook(event: string, paymentId: string) {
    const body = JSON.stringify({
      entity: 'event',
      event,
      payload: { payment: { entity: payments.get(paymentId) } },
    });
    return { body, signature: sign(WEBHOOK_SECRET, body) };
  }

  function reset() {
    calls.length = 0;
    Object.assign(state, { down: false, refundsFail: false, onCall: undefined });
  }

  const called = (action: string) => calls.filter((c) => c.path.endsWith(`/${action}`));
  return { fetcher, pay, webhook, reset, calls, called, state, orders, payments };
}
