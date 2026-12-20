import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDatabase } from '../../src/db/client.js';
import { runAnalytics } from '../../src/modules/ai/analytics.repository.js';
import { RazorpayGateway } from '../../src/modules/payments/razorpay-gateway.js';
import { fakeRazorpay, KEY_ID, KEY_SECRET, WEBHOOK_SECRET } from '../support/fake-razorpay.js';
import { appUrl } from '../support/database.js';
import { createHarness } from '../support/harness.js';

const razorpay = fakeRazorpay();
const CRON_SECRET = 'a-cron-secret-only-for-the-tests';
const send = vi.fn(async (_email: { to: string }) => {});
let now = new Date();
const h = createHarness({
  payments: new RazorpayGateway(KEY_ID, KEY_SECRET, razorpay.fetcher, WEBHOOK_SECRET),
  clock: () => now,
  holdMinutes: 10,
  cronSecret: CRON_SECRET,
  mailer: { send },
});
const { db, pool } = createDatabase(appUrl());
afterAll(() => Promise.all([h.close(), pool.end()]));

beforeEach(async () => {
  now = new Date();
  razorpay.reset();
  send.mockClear();
  await h.truncate();
});

const later = (minutes: number) => {
  now = new Date(now.getTime() + minutes * 60_000);
};

type User = Awaited<ReturnType<typeof h.createUser>>;
type Token = ReturnType<typeof razorpay.pay>;

function hold(user: User, eventId: string, body: object, key?: string) {
  const req = h.api().post(`/api/events/${eventId}/order`).set(user.auth);
  if (key) req.set('Idempotency-Key', key);
  return req.send(body);
}
const confirm = (user: User, bookingId: string, payment: Token) =>
  h.api().post(`/api/bookings/${bookingId}/confirm`).set(user.auth).send({ payment });

function hook(event: string, paymentId: string, signature?: string) {
  const signed = razorpay.webhook(event, paymentId);
  return h
    .api()
    .post('/api/payments/razorpay/webhook')
    .set('Content-Type', 'application/json')
    .set('X-Razorpay-Signature', signature ?? signed.signature)
    .send(signed.body);
}
const sweep = (secret = CRON_SECRET) =>
  h.api().post('/api/internal/sweep').set('Authorization', `Bearer ${secret}`);

const statusOf = async (id: string): Promise<string> =>
  (await h.owner.query('SELECT status FROM bookings WHERE id = $1', [id])).rows[0].status;
const paymentsOf = async (id: string) =>
  (await h.owner.query('SELECT * FROM payments WHERE booking_id = $1', [id])).rows;
const mine = async (user: User) =>
  (await h.api().get('/api/bookings/me').set(user.auth)).body.data as unknown[];
const takenSeats = async (eventId: string) =>
  (
    await h
      .api()
      .get(`/api/events/${eventId}/seats`)
      .set((await h.createUser()).auth)
  ).body.data.taken;

/** Holds seats and pays in the pretend window, without telling the server. */
async function holdAndPay(user: User, eventId: string, body: object = { tickets: 1 }) {
  const res = await hold(user, eventId, body);
  expect(res.status).toBe(200);
  const { bookingId, orderId } = res.body.data as { bookingId: string; orderId: string };
  return { bookingId, orderId, payment: razorpay.pay(orderId) };
}

describe('holding seats while the customer pays', () => {
  it('holds the seats, and makes an order for that booking', async () => {
    const event = await h.createEvent({
      category: 'theatre',
      totalSeats: 20,
      ticketPrice: '200.00',
    });
    const user = await h.createUser();
    const res = await hold(user, event.id, { seats: ['A1', 'A2'] });

    expect(res.status).toBe(200);
    const { bookingId, orderId, holdExpiresAt } = res.body.data;
    expect(res.body.data).toMatchObject({ amount: 40000, currency: 'INR', keyId: KEY_ID });
    expect(new Date(holdExpiresAt).getTime()).toBe(now.getTime() + 10 * 60_000);
    expect(razorpay.orders.get(orderId)!.notes).toEqual({
      userId: user.id,
      eventId: event.id,
      bookingId,
    });
    expect(await h.seatsLeft(event.id)).toBe(18);
    expect(await takenSeats(event.id)).toEqual(['A1', 'A2']);
    expect(await statusOf(bookingId)).toBe('pending');
    // Not a booking yet, so not shown as one.
    expect(await mine(user)).toEqual([]);
  });

  it('prices the order inside its one short hold, with no separate quote', async () => {
    const event = await h.createEvent({ category: 'sports', name: 'City Football Derby' });
    const user = await h.createUser();
    const stands = await h.api().get(`/api/events/${event.id}/stands`).set(user.auth);
    const stand = stands.body.data.stands[0];
    const spy = vi.spyOn(pg.Client.prototype, 'query');
    let sent: string[];
    try {
      const res = await hold(user, event.id, { stand: stand.code, tickets: 2 });
      expect(res.status).toBe(200);
      expect(res.body.data.amount).toBe(Math.round(Number(stand.price) * 100) * 2);
      sent = spy.mock.calls.map(([q]) =>
        (typeof q === 'string' ? q : (q as { text: string }).text).trim().toLowerCase(),
      );
    } finally {
      spy.mockRestore();
    }
    // One transaction, which takes the seats and is kept. A quote would be a second one, rolled back.
    expect(sent.filter((q) => q === 'begin')).toHaveLength(1);
    expect(sent.filter((q) => q === 'rollback')).toHaveLength(0);
    expect(sent.filter((q) => q.includes('for update') && q.includes('"events"'))).toHaveLength(1);
  });

  it('tells a second buyer for the same seat at once', async () => {
    const event = await h.createEvent({ category: 'theatre', totalSeats: 20 });
    await hold(await h.createUser(), event.id, { seats: ['A1'] });
    const res = await hold(await h.createUser(), event.id, { seats: ['A1'] });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SEAT_TAKEN');
    expect(razorpay.calls.filter((c) => c.path === '/orders')).toHaveLength(1);
  });

  it('does not hold the event or the booking locked while Razorpay is called', async () => {
    const event = await h.createEvent();
    const user = await h.createUser();
    const locked: Record<string, boolean> = {};
    razorpay.state.onCall = async (path) => {
      if (path !== '/orders' && !path.endsWith('/capture')) return;
      const client = await h.owner.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT 1 FROM events WHERE id = $1 FOR UPDATE NOWAIT', [event.id]);
        await client.query('SELECT 1 FROM bookings WHERE event_id = $1 FOR UPDATE NOWAIT', [
          event.id,
        ]);
        locked[path.split('/').pop()!] = false;
      } catch {
        locked[path.split('/').pop()!] = true;
      } finally {
        await client.query('ROLLBACK');
        client.release();
      }
    };
    const { bookingId, payment } = await holdAndPay(user, event.id);
    expect((await confirm(user, bookingId, payment)).status).toBe(200);
    expect(locked).toEqual({ orders: false, capture: false });
  });

  it('gives a retry with the same Idempotency-Key the same hold', async () => {
    const event = await h.createEvent();
    const user = await h.createUser();
    const first = await hold(user, event.id, { tickets: 2 }, 'checkout-key-1');
    const again = await hold(user, event.id, { tickets: 2 }, 'checkout-key-1');
    expect(again.status).toBe(200);
    expect(again.body.data).toMatchObject({
      bookingId: first.body.data.bookingId,
      orderId: first.body.data.orderId,
    });
    expect(await h.seatsLeft(event.id)).toBe(8);
    expect(razorpay.calls.filter((c) => c.path === '/orders')).toHaveLength(1);
  });

  it('gives the seats straight back if no order can be made', async () => {
    const event = await h.createEvent();
    razorpay.state.down = true;
    const res = await hold(await h.createUser(), event.id, { tickets: 2 });
    expect(res.status).toBe(502);
    expect(await h.seatsLeft(event.id)).toBe(10);
  });

  it('will not book a paid event without an order first', async () => {
    const event = await h.createEvent();
    const res = await h
      .api()
      .post(`/api/events/${event.id}/book`)
      .set((await h.createUser()).auth)
      .send({ tickets: 1 });
    expect(res.status).toBe(402);
    expect(await h.seatsLeft(event.id)).toBe(10);
  });

  it('cannot be cancelled before it is paid for', async () => {
    const event = await h.createEvent();
    const user = await h.createUser();
    const { bookingId } = await holdAndPay(user, event.id);
    const res = await h.api().post(`/api/bookings/${bookingId}/cancel`).set(user.auth);
    expect(res.status).toBe(409);
    expect(await statusOf(bookingId)).toBe('pending');
  });
});

describe('confirming the payment', () => {
  it('books when the browser says it has paid, and takes the money once', async () => {
    const event = await h.createEvent({ ticketPrice: '250.00' });
    const user = await h.createUser();
    const { bookingId, payment } = await holdAndPay(user, event.id, { tickets: 2 });
    const res = await confirm(user, bookingId, payment);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      id: bookingId,
      status: 'confirmed',
      paymentReference: payment.paymentId,
    });
    expect(razorpay.called('capture')).toHaveLength(1);
    expect(await mine(user)).toHaveLength(1);
    expect(await h.seatsLeft(event.id)).toBe(8);
  });

  it('refuses a payment for another order, or with a forged signature', async () => {
    const event = await h.createEvent();
    const user = await h.createUser();
    const mineHeld = await holdAndPay(user, event.id);
    const other = await holdAndPay(user, event.id);
    expect((await confirm(user, mineHeld.bookingId, other.payment)).status).toBe(402);
    const forged = { ...mineHeld.payment, signature: 'f'.repeat(64) };
    expect((await confirm(user, mineHeld.bookingId, forged)).status).toBe(402);
    expect(await statusOf(mineHeld.bookingId)).toBe('pending');
    expect(razorpay.called('capture')).toHaveLength(0);
  });

  it('lets only the buyer confirm', async () => {
    const event = await h.createEvent();
    const { bookingId, payment } = await holdAndPay(await h.createUser(), event.id);
    expect((await confirm(await h.createUser(), bookingId, payment)).status).toBe(404);
    expect(await statusOf(bookingId)).toBe('pending');
  });

  it('keeps the booking held when Razorpay cannot be reached', async () => {
    const event = await h.createEvent();
    const user = await h.createUser();
    const { bookingId, payment } = await holdAndPay(user, event.id);
    razorpay.state.down = true;
    expect((await confirm(user, bookingId, payment)).status).toBe(502);
    expect(await statusOf(bookingId)).toBe('pending');
    razorpay.state.down = false;
    expect((await confirm(user, bookingId, payment)).status).toBe(200);
  });

  it('emails the buyer once, whichever way it is confirmed', async () => {
    const event = await h.createEvent();
    const user = await h.createUser();
    const { bookingId, payment } = await holdAndPay(user, event.id);
    await hook('payment.authorized', payment.paymentId);
    await confirm(user, bookingId, payment);
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(send.mock.calls[0]![0]).toMatchObject({ to: user.email });
  });
});

describe('the Razorpay webhook', () => {
  it('confirms a booking', async () => {
    const event = await h.createEvent();
    const { bookingId, payment } = await holdAndPay(await h.createUser(), event.id);
    const res = await hook('payment.authorized', payment.paymentId);
    expect(res.status).toBe(200);
    expect(await statusOf(bookingId)).toBe('confirmed');
    expect(razorpay.called('capture')).toHaveLength(1);
    expect(await paymentsOf(bookingId)).toMatchObject([{ payment_id: payment.paymentId }]);
  });

  it('may arrive before the browser, which then gets the same booking', async () => {
    const event = await h.createEvent();
    const user = await h.createUser();
    const { bookingId, payment } = await holdAndPay(user, event.id);
    await hook('payment.authorized', payment.paymentId);
    const res = await confirm(user, bookingId, payment);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      status: 'confirmed',
      paymentReference: payment.paymentId,
    });
    expect(razorpay.called('capture')).toHaveLength(1);
    expect(await paymentsOf(bookingId)).toHaveLength(1);
  });

  it('can be sent again and again', async () => {
    const event = await h.createEvent();
    const { bookingId, payment } = await holdAndPay(await h.createUser(), event.id);
    for (const name of ['payment.authorized', 'payment.authorized', 'payment.captured']) {
      expect((await hook(name, payment.paymentId)).status).toBe(200);
    }
    const [a, b] = await Promise.all([
      hook('payment.captured', payment.paymentId),
      hook('payment.captured', payment.paymentId),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(razorpay.called('capture')).toHaveLength(1);
    expect(await paymentsOf(bookingId)).toHaveLength(1);
    expect(await h.seatsLeft(event.id)).toBe(9);
  });

  it('rejects a bad signature', async () => {
    const event = await h.createEvent();
    const { bookingId, payment } = await holdAndPay(await h.createUser(), event.id);
    const res = await hook('payment.authorized', payment.paymentId, 'a'.repeat(64));
    expect(res.status).toBe(400);
    expect(await statusOf(bookingId)).toBe('pending');
    expect(razorpay.called('capture')).toHaveLength(0);
  });

  it('accepts and ignores events it does not handle, and orders it does not know', async () => {
    const event = await h.createEvent();
    const { bookingId, payment } = await holdAndPay(await h.createUser(), event.id);
    expect((await hook('refund.processed', payment.paymentId)).status).toBe(200);
    const stranger = razorpay.pay((await holdAndPay(await h.createUser(), event.id)).orderId);
    await h.owner.query('UPDATE bookings SET order_id = NULL WHERE order_id = $1', [
      stranger.orderId,
    ]);
    expect((await hook('payment.authorized', stranger.paymentId)).status).toBe(200);
    expect(await statusOf(bookingId)).toBe('pending');
    expect(razorpay.called('capture')).toHaveLength(0);
  });
});

describe('when the hold runs out', () => {
  it('is released by the sweep, and only once it has run out', async () => {
    const event = await h.createEvent({ category: 'theatre', totalSeats: 20 });
    const user = await h.createUser();
    // Held, and never paid for.
    const { bookingId } = (await hold(user, event.id, { seats: ['B3'] })).body.data;
    later(5);
    expect((await sweep()).body.data).toMatchObject({ expired: 0 });
    later(6);
    const res = await sweep();
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ expired: 1 });
    expect(await statusOf(bookingId)).toBe('expired');
    expect(await h.seatsLeft(event.id)).toBe(20);
    expect(await takenSeats(event.id)).toEqual([]);
    expect(await mine(user)).toEqual([]);
  });

  it('needs the cron secret', async () => {
    expect((await sweep('not-the-secret-at-all')).status).toBe(401);
    expect((await h.api().post('/api/internal/sweep')).status).toBe(401);
  });

  it('confirms instead when Razorpay holds a payment nobody told us about', async () => {
    const event = await h.createEvent();
    const { bookingId } = await holdAndPay(await h.createUser(), event.id);
    later(11);
    expect((await sweep()).body.data).toMatchObject({ confirmed: 1, expired: 0 });
    expect(await statusOf(bookingId)).toBe('confirmed');
    expect(razorpay.called('capture')).toHaveLength(1);
  });

  it('still books a late payment if the seats are free', async () => {
    const event = await h.createEvent({ category: 'theatre', totalSeats: 20 });
    const user = await h.createUser();
    const res = await hold(user, event.id, { seats: ['B1'] });
    const { bookingId, orderId } = res.body.data;
    later(11);
    await sweep();
    const late = await confirm(user, bookingId, razorpay.pay(orderId));
    expect(late.status).toBe(200);
    expect(late.body.data.status).toBe('confirmed');
    expect(await h.seatsLeft(event.id)).toBe(19);
    expect(await takenSeats(event.id)).toEqual(['B1']);
  });

  it('refunds a late payment when the seats have gone', async () => {
    const event = await h.createEvent({
      category: 'theatre',
      totalSeats: 20,
      ticketPrice: '300.00',
    });
    const [slow, quick] = [await h.createUser(), await h.createUser()];
    const res = await hold(slow, event.id, { seats: ['A1'] });
    const { bookingId, orderId } = res.body.data;
    later(11);
    await sweep();
    const taken = await holdAndPay(quick, event.id, { seats: ['A1'] });
    await confirm(quick, taken.bookingId, taken.payment);

    const late = await confirm(slow, bookingId, razorpay.pay(orderId));
    expect(late.status).toBe(409);
    expect(late.body.error).toMatchObject({ code: 'HOLD_EXPIRED', details: { refunded: true } });
    expect(razorpay.called('refund').at(-1)!.body).toEqual({ amount: 30000 });
    expect((await paymentsOf(bookingId))[0].refund_id).toMatch(/^rfnd_/);
    expect(await statusOf(bookingId)).toBe('expired');
    expect(await h.seatsLeft(event.id)).toBe(19);
  });

  it('tries a failed refund again on the next sweep', async () => {
    const event = await h.createEvent({ totalSeats: 1 });
    const [slow, quick] = [await h.createUser(), await h.createUser()];
    const { bookingId, payment } = await holdAndPay(slow, event.id);
    // Paid, then the window closed before anybody heard: the sweep sees it as unpaid.
    razorpay.payments.get(payment.paymentId)!.status = 'failed';
    later(11);
    await sweep();
    const taken = await holdAndPay(quick, event.id);
    await confirm(quick, taken.bookingId, taken.payment);
    razorpay.payments.get(payment.paymentId)!.status = 'authorized';

    razorpay.state.refundsFail = true;
    const late = await confirm(slow, bookingId, payment);
    expect(late.body.error).toMatchObject({ code: 'HOLD_EXPIRED', details: { refunded: false } });
    expect((await paymentsOf(bookingId))[0].refund_id).toBeNull();

    razorpay.state.refundsFail = false;
    expect((await sweep()).body.data).toMatchObject({ refunded: 1 });
    expect((await paymentsOf(bookingId))[0].refund_id).toMatch(/^rfnd_/);
  });

  it('is released when someone else books the event, without waiting for the sweep', async () => {
    const event = await h.createEvent({ totalSeats: 2 });
    const { bookingId } = await holdAndPay(await h.createUser(), event.id, { tickets: 2 });
    later(11);
    const res = await hold(await h.createUser(), event.id, { tickets: 2 });
    expect(res.status).toBe(200);
    expect(await statusOf(bookingId)).toBe('expired');
  });
});

describe('bookings that are not paid for', () => {
  it('are left out of the admin lists and figures', async () => {
    const event = await h.createEvent();
    const admin = await h.createUser('admin');
    // One still held, one run out and one paid.
    const run = await hold(await h.createUser(), event.id, { tickets: 1 });
    later(11);
    await sweep();
    await holdAndPay(await h.createUser(), event.id);
    const buyer = await h.createUser();
    const paid = await holdAndPay(buyer, event.id);
    await confirm(buyer, paid.bookingId, paid.payment);
    expect(await statusOf(run.body.data.bookingId)).toBe('expired');

    const list = await h.api().get('/api/admin/bookings').set(admin.auth);
    expect(list.body.meta.total).toBe(1);
    expect(list.body.data.map((b: { id: string }) => b.id)).toEqual([paid.bookingId]);
    const overview = await h.api().get('/api/admin/overview').set(admin.auth);
    expect(overview.body.data.latest.map((b: { id: string }) => b.id)).toEqual([paid.bookingId]);
    for (const intent of ['bookings_summary', 'cancellations'] as const) {
      const report = await runAnalytics(db, { intent }, now);
      expect(JSON.stringify(report.rows), intent).not.toMatch(/pending|expired/);
      expect(report.rows.reduce((n, row) => n + Number(row.bookings ?? row.total), 0)).toBe(1);
    }
  });
});
