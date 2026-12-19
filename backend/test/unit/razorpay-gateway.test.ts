import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { RazorpayGateway } from '../../src/modules/payments/razorpay-gateway.js';
import { fakeRazorpay, KEY_ID, KEY_SECRET, WEBHOOK_SECRET } from '../support/fake-razorpay.js';

const who = { userId: 'u1', eventId: 'e1', bookingId: 'b1' };

async function setUp(amount = '500.00') {
  const razorpay = fakeRazorpay();
  const gateway = new RazorpayGateway(KEY_ID, KEY_SECRET, razorpay.fetcher, WEBHOOK_SECRET);
  const order = await gateway.createOrder({ amount, ...who });
  return { razorpay, gateway, order };
}

describe('RazorpayGateway', () => {
  it('creates an order in paise for one booking, to be captured only by us', async () => {
    const { razorpay, order } = await setUp('499.50');
    expect(order).toEqual({
      orderId: expect.stringMatching(/^order_/),
      amount: 49950,
      currency: 'INR',
      keyId: KEY_ID,
    });
    const [call] = razorpay.calls;
    expect(call!.body).toMatchObject({ amount: 49950, payment_capture: 0, notes: who });
    expect(call!.auth).toBe(`Basic ${Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString('base64')}`);
  });

  it('accepts a genuine payment for the right order and amount, then captures it', async () => {
    const { razorpay, gateway, order } = await setUp();
    const token = razorpay.pay(order.orderId);
    expect(gateway.signed(token)).toBe(true);
    const due = { ...who, orderId: order.orderId, paymentId: token.paymentId, amount: '500.00' };
    await expect(gateway.verify(due)).resolves.toBe('authorized');
    await gateway.capture(token.paymentId, '500.00');
    expect(razorpay.called('capture')[0]!.body).toEqual({ amount: 50000, currency: 'INR' });
    await expect(gateway.verify(due)).resolves.toBe('captured');
    // A second capture is refused by Razorpay, and is no failure.
    await expect(gateway.capture(token.paymentId, '500.00')).resolves.toBeUndefined();
  });

  it('spots a forged signature without calling Razorpay', async () => {
    const { razorpay, gateway, order } = await setUp();
    const before = razorpay.calls.length;
    expect(gateway.signed({ ...razorpay.pay(order.orderId), signature: 'f'.repeat(64) })).toBe(
      false,
    );
    expect(razorpay.calls).toHaveLength(before);
  });

  it.each([
    ['for less than the booking costs', { amount: '900.00' }, {}],
    ['of another amount than the order', {}, { amount: 100 }],
    ['that failed', {}, { status: 'failed' as const }],
    ['made for somebody else', { userId: 'u2' }, {}],
    ['made for another event', { eventId: 'e2' }, {}],
    ['made for another booking', { bookingId: 'b2' }, {}],
  ])('refuses a payment %s', async (_what, wrongDue, wrongPayment) => {
    const { razorpay, gateway, order } = await setUp();
    const token = razorpay.pay(order.orderId, wrongPayment);
    const due = { ...who, orderId: order.orderId, paymentId: token.paymentId, amount: '500.00' };
    await expect(gateway.verify({ ...due, ...wrongDue })).rejects.toMatchObject({ status: 402 });
  });

  it('finds a payment made for an order', async () => {
    const { razorpay, gateway, order } = await setUp();
    await expect(gateway.paidPayment(order.orderId)).resolves.toBeNull();
    razorpay.pay(order.orderId, { status: 'failed' });
    const token = razorpay.pay(order.orderId);
    await expect(gateway.paidPayment(order.orderId)).resolves.toBe(token.paymentId);
  });

  it('checks a webhook with its own secret, and refuses all without one', async () => {
    const { gateway, razorpay } = await setUp();
    const body = Buffer.from('{"event":"payment.captured"}');
    const sign = (secret: string) => createHmac('sha256', secret).update(body).digest('hex');
    expect(gateway.webhookSigned(body, sign(WEBHOOK_SECRET))).toBe(true);
    expect(gateway.webhookSigned(body, sign(KEY_SECRET))).toBe(false);
    expect(gateway.webhookSigned(body, 'short')).toBe(false);
    const without = new RazorpayGateway(KEY_ID, KEY_SECRET, razorpay.fetcher);
    expect(without.webhookSigned(body, sign(WEBHOOK_SECRET))).toBe(false);
  });

  it('refunds a payment', async () => {
    const { razorpay, gateway, order } = await setUp();
    const token = razorpay.pay(order.orderId);
    await expect(gateway.refund(token.paymentId, '500.00')).resolves.toEqual({
      refundId: expect.stringMatching(/^rfnd_/),
    });
    expect(razorpay.called('refund')[0]!.body).toEqual({ amount: 50000 });
  });

  it('reports an outage without leaking the secret', async () => {
    const { razorpay, gateway } = await setUp();
    razorpay.state.down = true;
    const failure = await gateway.createOrder({ amount: '1.00', ...who }).catch((e: unknown) => e);
    expect(failure).toMatchObject({ status: 502, code: 'PAYMENT_PROVIDER_ERROR' });
    expect(JSON.stringify(failure)).not.toContain(KEY_SECRET);
  });

  it('will not start with a live key, which would move real money', () => {
    expect(() => new RazorpayGateway('rzp_live_abc', 'x')).toThrow(/test key/i);
  });
});
