import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../support/harness.js';

const h = createHarness();
beforeEach(() => h.truncate());
afterAll(() => h.close());

type User = Awaited<ReturnType<typeof h.createUser>>;
type Tier = { code: string; name: string; price: string; available: number };
const show = (category: string, overrides: Record<string, unknown> = {}) =>
  h.createEvent({ category, totalSeats: 50, ticketPrice: '1000.00', ...overrides });
const tiers = (user: User, id: string) => h.api().get(`/api/events/${id}/stands`).set(user.auth);
const book = (user: User, id: string, body: object, key?: string) => {
  const req = h.api().post(`/api/events/${id}/book`).set(user.auth);
  if (key) req.set('Idempotency-Key', key);
  return req.send(body);
};

describe('ticket types for concerts and comedy', () => {
  it.each([
    [
      'concert',
      [
        ['VIP', 'VIP', '3000.00', 5],
        ['GOLD', 'Gold', '1750.00', 10],
        ['GEN', 'General', '1000.00', 50],
      ],
    ],
    [
      'comedy',
      [
        ['FRONT', 'Front Row', '1600.00', 10],
        ['REG', 'Regular', '1000.00', 50],
      ],
    ],
  ])('offers a %s its types, the cheapest at the event price', async (category, expected) => {
    const res = await tiers(await h.createUser(), (await show(category)).id);
    expect(res.status).toBe(200);
    expect(res.body.data.ground).toBe(category);
    expect(res.body.data.stands.map((t: Tier) => [t.code, t.name, t.price, t.available])).toEqual(
      expected,
    );
  });

  it('offers no types for a free show', async () => {
    const event = await show('concert', { ticketPrice: '0.00' });
    expect((await tiers(await h.createUser(), event.id)).status).toBe(404);
  });

  it('charges the chosen type and records it with the booking', async () => {
    const event = await show('concert');
    const user = await h.createUser();
    const res = await book(user, event.id, { stand: 'VIP', tickets: 2 });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      unitPrice: '3000.00',
      totalPrice: '6000.00',
      stand: 'VIP',
    });
    const mine = await h.api().get('/api/bookings/me').set(user.auth);
    expect(mine.body.data[0].stand).toBe('VIP');
    expect((await tiers(user, event.id)).body.data.stands[0].available).toBe(3);
  });

  it('limits the dearer types, while the cheapest takes whatever is left', async () => {
    const event = await show('comedy');
    await book(await h.createUser(), event.id, { stand: 'FRONT', tickets: 10 });
    const full = await book(await h.createUser(), event.id, { stand: 'FRONT', tickets: 1 });
    expect(full.body.error.code).toBe('STAND_FULL');
    for (let n = 0; n < 4; n++) {
      const res = await book(await h.createUser(), event.id, { stand: 'REG', tickets: 10 });
      expect(res.status).toBe(201);
    }
    expect(await h.seatsLeft(event.id)).toBe(0);
  });

  it('still books by number alone, at the event price', async () => {
    const event = await show('concert');
    const res = await book(await h.createUser(), event.id, { tickets: 2 });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ totalPrice: '2000.00', stand: null });
  });

  it('keeps a retry to the same type', async () => {
    const event = await show('concert');
    const user = await h.createUser();
    const key = randomUUID();
    const first = await book(user, event.id, { stand: 'GOLD', tickets: 1 }, key);
    const again = await book(user, event.id, { stand: 'GOLD', tickets: 1 }, key);
    expect(again.body.data.id).toBe(first.body.data.id);
    expect((await book(user, event.id, { stand: 'VIP', tickets: 1 }, key)).status).toBe(409);
  });

  it.each([
    ['concert', 'FRONT'],
    ['comedy', 'VIP'],
    ['festival', 'GEN'],
  ])('rejects a %s booking of type %s', async (category, stand) => {
    const event = await show(category);
    const res = await book(await h.createUser(), event.id, { stand, tickets: 1 });
    expect(res.status).toBe(400);
  });
});
