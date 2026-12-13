import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MockPaymentGateway } from '../../src/modules/payments/mock-gateway.js';
import { createHarness } from '../support/harness.js';

const gateway = new MockPaymentGateway();
const charge = vi.spyOn(gateway, 'charge');
const h = createHarness({ payments: gateway });

beforeEach(async () => {
  charge.mockClear();
  await h.truncate();
});
afterAll(() => h.close());

type User = Awaited<ReturnType<typeof h.createUser>>;
const approved = () => `mock_ok_${randomUUID()}`;
const declined = () => `mock_declined_${randomUUID()}`;
const book = (user: User, eventId: string, body: object, key?: string) => {
  const req = h.api().post(`/api/events/${eventId}/book`).set(user.auth);
  if (key) req.set('Idempotency-Key', key);
  return req.send(body);
};

describe('paying for a booking', () => {
  it('books once the payment is approved, and gives its reference', async () => {
    const event = await h.createEvent({ ticketPrice: '250.00' });
    const res = await book(await h.createUser(), event.id, { tickets: 2, payment: approved() });

    expect(res.status).toBe(201);
    expect(res.body.data.paymentReference).toMatch(/^PAY-[A-Z0-9]{10}$/);
    expect(charge).toHaveBeenCalledWith(expect.objectContaining({ amount: '500.00' }));
  });

  it.each([
    [{}, 'PAYMENT_REQUIRED'],
    [{ payment: declined() }, 'PAYMENT_DECLINED'],
    [{ payment: 'anything-else' }, 'PAYMENT_DECLINED'],
  ])('books nothing and keeps the seats free for %j', async (body, code) => {
    const event = await h.createEvent({ category: 'theatre', totalSeats: 20 });
    const user = await h.createUser();
    const res = await book(user, event.id, { seats: ['A1'], ...body });

    expect(res.status).toBe(402);
    expect(res.body.error.code).toBe(code);
    expect(await h.seatsLeft(event.id)).toBe(20);
    expect(await h.bookingCount(event.id)).toBe(0);
    const map = await h.api().get(`/api/events/${event.id}/seats`).set(user.auth);
    expect(map.body.data.taken).toEqual([]);
  });

  it('asks for nothing when the event is free', async () => {
    const event = await h.createEvent({ ticketPrice: '0.00' });
    const res = await book(await h.createUser(), event.id, { tickets: 1 });
    expect(res.status).toBe(201);
    expect(charge).not.toHaveBeenCalled();
  });

  it('does not charge a retry a second time', async () => {
    const event = await h.createEvent();
    const user = await h.createUser();
    const key = randomUUID();
    await book(user, event.id, { tickets: 1, payment: approved() }, key);
    const again = await book(user, event.id, { tickets: 1, payment: approved() }, key);

    expect(again.status).toBe(200);
    expect(charge).toHaveBeenCalledTimes(1);
  });
});
