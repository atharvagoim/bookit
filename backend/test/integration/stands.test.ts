import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../support/harness.js';

const h = createHarness();
beforeEach(() => h.truncate());
afterAll(() => h.close());

type User = Awaited<ReturnType<typeof h.createUser>>;
const match = (name: string, overrides: Record<string, unknown> = {}) =>
  h.createEvent({
    category: 'sports',
    name,
    totalSeats: 100,
    ticketPrice: '1000.00',
    ...overrides,
  });
const cricket = (o?: Record<string, unknown>) => match('Mumbai vs Chennai: T20 Night', o);
const football = () => match('City Football Derby');
const stands = (user: User, id: string) => h.api().get(`/api/events/${id}/stands`).set(user.auth);
const book = (user: User, id: string, body: object, key?: string) => {
  const req = h.api().post(`/api/events/${id}/book`).set(user.auth);
  if (key) req.set('Idempotency-Key', key);
  return req.send(body);
};
type Stand = { code: string; name: string; price: string; capacity: number; available: number };

describe('the stands of a ground', () => {
  it('gives a cricket match eight stands, the cheapest at the event price', async () => {
    const res = await stands(await h.createUser(), (await cricket()).id);
    expect(res.status).toBe(200);
    expect(res.body.data.ground).toBe('cricket');
    const list: Stand[] = res.body.data.stands;
    expect(list.map((s) => [s.code, s.price])).toEqual([
      ['PAV', '4000.00'],
      ['ELITE', '3500.00'],
      ['CLUB', '2500.00'],
      ['EAST', '2000.00'],
      ['WEST', '2000.00'],
      ['NORTH', '1500.00'],
      ['SOUTH', '1500.00'],
      ['UPPER', '1000.00'],
    ]);
    expect(list.reduce((sum, s) => sum + s.capacity, 0)).toBe(100);
  });

  it('gives a football match five stands', async () => {
    const res = await stands(await h.createUser(), (await football()).id);
    expect(res.body.data.ground).toBe('football');
    expect(res.body.data.stands.map((s: Stand) => [s.code, s.price])).toEqual([
      ['MAIN', '2400.00'],
      ['EAST', '1700.00'],
      ['WEST', '1700.00'],
      ['NORTH', '1000.00'],
      ['SOUTH', '1000.00'],
    ]);
  });

  it('shares out every seat even when they do not divide evenly', async () => {
    const event = await cricket({ totalSeats: 7 });
    const res = await stands(await h.createUser(), event.id);
    expect(res.body.data.stands.reduce((sum: number, s: Stand) => sum + s.capacity, 0)).toBe(7);
  });

  it('is only for cricket and football, and needs a signed-in user', async () => {
    const run = await match('City Marathon');
    const fete = await h.createEvent({ name: 'Cricket Songs', category: 'festival' });
    for (const event of [run, fete]) {
      expect((await stands(await h.createUser(), event.id)).status).toBe(404);
    }
    expect((await h.api().get(`/api/events/${run.id}/stands`)).status).toBe(401);
  });
});

describe('booking in a stand', () => {
  it('charges the stand price and gives out the lowest free seats', async () => {
    const event = await cricket();
    const user = await h.createUser();
    const res = await book(user, event.id, { stand: 'PAV', tickets: 2 });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      tickets: 2,
      unitPrice: '4000.00',
      totalPrice: '8000.00',
      stand: 'Pavilion Stand',
      seats: ['PAV-1', 'PAV-2'],
    });
    const next = await book(await h.createUser(), event.id, { stand: 'PAV', tickets: 1 });
    expect(next.body.data.seats).toEqual(['PAV-3']);
    const left = await stands(user, event.id);
    expect(left.body.data.stands[0]).toMatchObject({ capacity: 10, available: 7 });
  });

  it('refuses more than a stand has left, though the ground has room', async () => {
    const event = await cricket();
    await book(await h.createUser(), event.id, { stand: 'PAV', tickets: 9 });
    const res = await book(await h.createUser(), event.id, { stand: 'PAV', tickets: 2 });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: 'STAND_FULL', details: { available: 1 } });
    expect(await h.seatsLeft(event.id)).toBe(91);
  });

  it('never oversells a stand when many book at once', async () => {
    const event = await cricket();
    const users = await Promise.all(Array.from({ length: 8 }, () => h.createUser()));
    const results = await Promise.all(
      users.map((u) => book(u, event.id, { stand: 'PAV', tickets: 3 })),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    const seats = results.flatMap((r) => r.body.data?.seats ?? []);
    expect(new Set(seats).size).toBe(9);
  });

  it('returns the seats to the stand on cancellation', async () => {
    const event = await football();
    const user = await h.createUser();
    const booked = await book(user, event.id, { stand: 'MAIN', tickets: 2 });
    await h.api().post(`/api/bookings/${booked.body.data.id}/cancel`).set(user.auth);
    const again = await book(await h.createUser(), event.id, { stand: 'MAIN', tickets: 1 });
    expect(again.body.data.seats).toEqual(['MAIN-1']);
  });

  it('answers a retry with the same booking, and refuses the key for another stand', async () => {
    const event = await cricket();
    const user = await h.createUser();
    const key = randomUUID();
    const first = await book(user, event.id, { stand: 'EAST', tickets: 2 }, key);
    const again = await book(user, event.id, { stand: 'EAST', tickets: 2 }, key);

    expect(again.status).toBe(200);
    expect(again.body.data.id).toBe(first.body.data.id);
    expect((await book(user, event.id, { stand: 'WEST', tickets: 2 }, key)).status).toBe(409);
    expect(await h.seatsLeft(event.id)).toBe(98);
  });

  it.each([
    { tickets: 2 },
    { stand: 'PAV' },
    { stand: 'MAIN', tickets: 1 },
    { stand: 'nowhere', tickets: 1 },
    { stand: 'PAV', tickets: 11 },
    { seats: ['A1'] },
  ])('rejects %j for a cricket match', async (body) => {
    const event = await cricket();
    expect((await book(await h.createUser(), event.id, body)).status).toBe(400);
    expect(await h.bookingCount(event.id)).toBe(0);
  });

  it('rejects a stand for an event that has none', async () => {
    const concert = await h.createEvent();
    const res = await book(await h.createUser(), concert.id, { stand: 'PAV', tickets: 1 });
    expect(res.status).toBe(400);
  });
});
