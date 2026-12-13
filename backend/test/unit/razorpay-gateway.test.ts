import { describe, expect, it } from 'vitest';
import { RazorpayGateway } from '../../src/modules/payments/razorpay-gateway.js';
import { fakeRazorpay, KEY_ID, KEY_SECRET } from '../support/fake-razorpay.js';

const who = { userId: 'u1', eventId: 'e1' };

async function setUp(amount = '500.00') {
  const razorpay = fakeRazorpay();
  const gateway = new RazorpayGateway(KEY_ID, KEY_SECRET, razorpay.fetcher);
  const order = await gateway.createOrder({ amount, ...who });
  return { razorpay, gateway, order };
}

describe('RazorpayGateway', () => {
  it('creates an order in paise, to be captured only by us', async () => {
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

  it('captures a genuine payment for the right order and amount', async () => {
    const { razorpay, gateway, order } = await setUp();
    const token = razorpay.pay(order.orderId);
    await expect(gateway.charge({ amount: '500.00', token, ...who })).resolves.toEqual({
      reference: token.paymentId,
      orderId: order.orderId,
    });
    expect(razorpay.called('capture')[0]!.body).toEqual({ amount: 50000, currency: 'INR' });
  });

  it('refuses a forged signature without calling Razorpay', async () => {
    const { razorpay, gateway, order } = await setUp();
    const token = { ...razorpay.pay(order.orderId), signature: 'f'.repeat(64) };
    const before = razorpay.calls.length;
    await expect(gateway.charge({ amount: '500.00', token, ...who })).rejects.toMatchObject({
      status: 402,
      code: 'PAYMENT_DECLINED',
    });
    expect(razorpay.calls).toHaveLength(before);
  });

  it.each([
    ['for less than the booking costs', '900.00', who, {}],
    ['of another amount than the order', '500.00', who, { amount: 100 }],
    ['that failed', '500.00', who, { status: 'failed' as const }],
    ['made for somebody else', '500.00', { userId: 'u2', eventId: 'e1' }, {}],
    ['made for another event', '500.00', { userId: 'u1', eventId: 'e2' }, {}],
  ])('refuses a payment %s, and captures nothing', async (_what, amount, buyer, wrong) => {
    const { razorpay, gateway, order } = await setUp();
    const token = razorpay.pay(order.orderId, wrong);
    await expect(gateway.charge({ amount, token, ...buyer })).rejects.toMatchObject({
      status: 402,
    });
    expect(razorpay.called('capture')).toHaveLength(0);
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
