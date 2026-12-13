import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../support/harness.js';

const h = createHarness();
beforeEach(() => h.truncate());
afterAll(() => h.close());

type User = Awaited<ReturnType<typeof h.createUser>>;
const film = (overrides: Record<string, unknown> = {}) =>
  h.createEvent({ category: 'theatre', totalSeats: 30, ticketPrice: '200.00', ...overrides });
const book = (user: User, eventId: string, body: object, key?: string) => {
  const req = h.api().post(`/api/events/${eventId}/book`).set(user.auth);
  if (key) req.set('Idempotency-Key', key);
  return req.send(body);
};
const map = async (user: User, eventId: string) =>
  h.api().get(`/api/events/${eventId}/seats`).set(user.auth);

describe('the seat map of a film', () => {
  it('lays seats out in rows of twelve, the last row holding the rest', async () => {
    const event = await film();
    const res = await map(await h.createUser(), event.id);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      rows: [
        { label: 'A', seats: 12 },
        { label: 'B', seats: 12 },
        { label: 'C', seats: 6 },
      ],
      taken: [],
    });
  });

  it('carries on with AA after Z', async () => {
    const event = await film({ totalSeats: 12 * 27 });
    const res = await map(await h.createUser(), event.id);
    expect(res.body.data.rows.at(-1)).toEqual({ label: 'AA', seats: 12 });
  });

  it('is only for films, and needs a signed-in user', async () => {
    const concert = await h.createEvent();
    expect((await map(await h.createUser(), concert.id)).status).toBe(404);
    expect((await h.api().get(`/api/events/${(await film()).id}/seats`)).status).toBe(401);
    expect((await map(await h.createUser(), randomUUID())).status).toBe(404);
  });
});

describe('booking chosen seats', () => {
  it('books them, shows them as taken and returns them with the booking', async () => {
    const event = await film();
    const user = await h.createUser();
    const res = await book(user, event.id, { seats: ['B7', 'A1'] });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ tickets: 2, totalPrice: '400.00', seats: ['A1', 'B7'] });
    expect(await h.seatsLeft(event.id)).toBe(28);
    expect((await map(await h.createUser(), event.id)).body.data.taken).toEqual(['A1', 'B7']);
    const mine = await h.api().get('/api/bookings/me').set(user.auth);
    expect(mine.body.data[0].seats).toEqual(['A1', 'B7']);
  });

  it('refuses a seat somebody else has, and takes none of the others', async () => {
    const event = await film();
    await book(await h.createUser(), event.id, { seats: ['A1'] });
    const res = await book(await h.createUser(), event.id, { seats: ['A2', 'A1'] });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: 'SEAT_TAKEN', details: { seats: ['A1'] } });
    expect(await h.seatsLeft(event.id)).toBe(29);
    expect(await h.bookingCount(event.id)).toBe(1);
  });

  it('gives one seat to one person when many want it at once', async () => {
    const event = await film();
    const users = await Promise.all(Array.from({ length: 8 }, () => h.createUser()));
    const results = await Promise.all(users.map((u) => book(u, event.id, { seats: ['A5'] })));

    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(7);
    expect(await h.seatsLeft(event.id)).toBe(29);
  });

  it('frees the seats when the booking is cancelled, keeping them on the record', async () => {
    const event = await film();
    const user = await h.createUser();
    const booked = await book(user, event.id, { seats: ['C6'] });
    const res = await h.api().post(`/api/bookings/${booked.body.data.id}/cancel`).set(user.auth);

    expect(res.body.data.seats).toEqual(['C6']);
    expect((await map(user, event.id)).body.data.taken).toEqual([]);
    expect((await book(await h.createUser(), event.id, { seats: ['C6'] })).status).toBe(201);
  });

  it('answers a retry with the same booking, and refuses the key for other seats', async () => {
    const event = await film();
    const user = await h.createUser();
    const key = randomUUID();
    const first = await book(user, event.id, { seats: ['A1', 'A2'] }, key);
    const again = await book(user, event.id, { seats: ['A2', 'A1'] }, key);

    expect(again.status).toBe(200);
    expect(again.body.data.id).toBe(first.body.data.id);
    expect((await book(user, event.id, { seats: ['A3', 'A4'] }, key)).status).toBe(409);
    expect(await h.seatsLeft(event.id)).toBe(28);
  });

  it.each([
    { seats: [] },
    { seats: ['A1', 'A1'] },
    { seats: ['a1'] },
    { seats: ['C7'] },
    { seats: ['D1'] },
    { seats: ['A13'] },
    { seats: Array.from({ length: 11 }, (_, i) => `A${i + 1}`) },
    { seats: ['A1'], tickets: 2 },
    { tickets: 2 },
  ])('rejects %j for a film', async (body) => {
    const event = await film();
    const res = await book(await h.createUser(), event.id, body);
    expect(res.status).toBe(400);
    expect(await h.seatsLeft(event.id)).toBe(30);
    expect(await h.bookingCount(event.id)).toBe(0);
  });

  it('rejects seats for an event without a seat map, which still sells by number', async () => {
    const concert = await h.createEvent();
    const user = await h.createUser();
    expect((await book(user, concert.id, { seats: ['A1'] })).status).toBe(400);
    const res = await book(user, concert.id, { tickets: 2 });
    expect(res.status).toBe(201);
    expect(res.body.data.seats).toEqual([]);
  });
});
