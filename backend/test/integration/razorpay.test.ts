import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { RazorpayGateway } from '../../src/modules/payments/razorpay-gateway.js';
import { fakeRazorpay, KEY_ID, KEY_SECRET } from '../support/fake-razorpay.js';
import { createHarness } from '../support/harness.js';

const razorpay = fakeRazorpay();
const h = createHarness({ payments: new RazorpayGateway(KEY_ID, KEY_SECRET, razorpay.fetcher) });

beforeEach(async () => {
  razorpay.calls.length = 0;
  Object.assign(razorpay.state, { down: false, refundsFail: false });
  await h.truncate();
});
afterAll(() => h.close());

type User = Awaited<ReturnType<typeof h.createUser>>;
const post = (user: User, path: string, body: object = {}) =>
  h.api().post(path).set(user.auth).send(body);
const order = (user: User, eventId: string, body: object) =>
  post(user, `/api/events/${eventId}/order`, body);
const book = (user: User, eventId: string, body: object) =>
  post(user, `/api/events/${eventId}/book`, body);

/** Order, pay in the pretend checkout window, and book. */
async function buy(user: User, eventId: string, body: object) {
  const made = await order(user, eventId, body);
  return book(user, eventId, { ...body, payment: razorpay.pay(made.body.data.orderId) });
}

describe('paying with Razorpay', () => {
  it('tells the browser which provider is in use', async () => {
    const res = await h
      .api()
      .get('/api/payments/config')
      .set((await h.createUser()).auth);
    expect(res.body.data).toEqual({ provider: 'razorpay' });
  });

  it('orders exactly what the booking will cost, holding nothing', async () => {
    const event = await h.createEvent({
      category: 'theatre',
      totalSeats: 20,
      ticketPrice: '200.00',
    });
    const user = await h.createUser();
    const res = await order(user, event.id, { seats: ['A1', 'A2'] });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ amount: 40000, currency: 'INR', keyId: KEY_ID });
    expect(await h.seatsLeft(event.id)).toBe(20);
    expect(await h.bookingCount(event.id)).toBe(0);
    expect(JSON.stringify(res.body)).not.toContain(KEY_SECRET);
  });

  it('refuses to order what cannot be booked', async () => {
    const event = await h.createEvent({ totalSeats: 1 });
    const user = await h.createUser();
    expect((await order(user, event.id, { tickets: 2 })).status).toBe(409);
    expect((await h.api().post(`/api/events/${event.id}/order`).send({ tickets: 1 })).status).toBe(
      401,
    );
    expect(razorpay.calls).toHaveLength(0);
  });

  it('books and captures a paid order', async () => {
    const event = await h.createEvent({ ticketPrice: '250.00' });
    const res = await buy(await h.createUser(), event.id, { tickets: 2 });
    expect(res.status).toBe(201);
    expect(res.body.data.paymentReference).toMatch(/^pay_/);
    expect(razorpay.called('capture')).toHaveLength(1);
  });

  it('will not use one payment twice', async () => {
    const event = await h.createEvent();
    const user = await h.createUser();
    const made = await order(user, event.id, { tickets: 1 });
    const payment = razorpay.pay(made.body.data.orderId);
    expect((await book(user, event.id, { tickets: 1, payment })).status).toBe(201);
    const again = await book(user, event.id, { tickets: 1, payment });
    expect(again.status).toBe(402);
    expect(again.body.error.code).toBe('PAYMENT_ALREADY_USED');
    expect(await h.bookingCount(event.id)).toBe(1);
  });

  it('does not take the money if the seat has gone by the time of booking', async () => {
    const event = await h.createEvent({ category: 'theatre', totalSeats: 20 });
    const [first, second] = [await h.createUser(), await h.createUser()];
    const late = await order(second, event.id, { seats: ['A1'] });
    await buy(first, event.id, { seats: ['A1'] });
    razorpay.calls.length = 0;

    const res = await book(second, event.id, {
      seats: ['A1'],
      payment: razorpay.pay(late.body.data.orderId),
    });
    expect(res.status).toBe(409);
    expect(razorpay.called('capture')).toHaveLength(0);
  });

  it('refuses a payment for less than is being booked', async () => {
    const event = await h.createEvent();
    const user = await h.createUser();
    const made = await order(user, event.id, { tickets: 1 });
    const res = await book(user, event.id, {
      tickets: 3,
      payment: razorpay.pay(made.body.data.orderId),
    });
    expect(res.status).toBe(402);
    expect(await h.seatsLeft(event.id)).toBe(10);
  });

  it('refunds in full on cancellation and records it', async () => {
    const event = await h.createEvent({ ticketPrice: '300.00' });
    const user = await h.createUser();
    const booked = await buy(user, event.id, { tickets: 2 });
    const res = await post(user, `/api/bookings/${booked.body.data.id}/cancel`);

    expect(res.body.data).toMatchObject({ status: 'cancelled', refunded: true });
    expect(razorpay.called('refund')[0]!.body).toEqual({ amount: 60000 });
    const mine = await h.api().get('/api/bookings/me').set(user.auth);
    expect(mine.body.data[0].refunded).toBe(true);
  });

  it('still cancels when the refund fails, and says it is not refunded', async () => {
    const event = await h.createEvent();
    const user = await h.createUser();
    const booked = await buy(user, event.id, { tickets: 1 });
    razorpay.state.refundsFail = true;
    const res = await post(user, `/api/bookings/${booked.body.data.id}/cancel`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'cancelled', refunded: false });
    expect(await h.seatsLeft(event.id)).toBe(10);
  });

  it('books nothing when Razorpay is unreachable', async () => {
    const event = await h.createEvent();
    const user = await h.createUser();
    const made = await order(user, event.id, { tickets: 1 });
    const payment = razorpay.pay(made.body.data.orderId);
    razorpay.state.down = true;
    const res = await book(user, event.id, { tickets: 1, payment });
    expect(res.status).toBe(502);
    expect(await h.seatsLeft(event.id)).toBe(10);
  });

  it('rejects a made-up payment', async () => {
    const event = await h.createEvent();
    const payment = { orderId: 'order_x', paymentId: `pay_${randomUUID()}`, signature: 'nope' };
    const res = await book(await h.createUser(), event.id, { tickets: 1, payment });
    expect(res.status).toBe(402);
  });
});
