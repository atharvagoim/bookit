import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../support/harness.js';

const h = createHarness();
beforeEach(() => h.truncate());
afterAll(() => h.close());

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const names = (body: { data: { name: string }[] }) => body.data.map((e) => e.name);

describe('creating events', () => {
  it('lets an admin create one with all seats available', async () => {
    const admin = await h.createUser('admin');
    const res = await h
      .api()
      .post('/api/events')
      .set(admin.auth)
      .send(h.eventInput({ eventCode: 'rock-1', ticketPrice: 99.5, totalSeats: 40 }));
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      eventCode: 'ROCK-1',
      ticketPrice: '99.50',
      totalSeats: 40,
      availableSeats: 40,
    });
  });

  it('forbids customers', async () => {
    const customer = await h.createUser();
    const res = await h.api().post('/api/events').set(customer.auth).send(h.eventInput());
    expect(res.status).toBe(403);
  });

  it('rejects a duplicate event code, ignoring case', async () => {
    await h.createEvent({ eventCode: 'DUP-1' });
    const admin = await h.createUser('admin');
    const res = await h
      .api()
      .post('/api/events')
      .set(admin.auth)
      .send(h.eventInput({ eventCode: 'dup-1' }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_EVENT_CODE');
  });

  it('lets only one of two simultaneous creations win the code', async () => {
    const admin = await h.createUser('admin');
    const create = () =>
      h
        .api()
        .post('/api/events')
        .set(admin.auth)
        .send(h.eventInput({ eventCode: 'RACE-1' }));
    const statuses = (await Promise.all([create(), create()])).map((r) => r.status);
    expect(statuses.sort()).toEqual([201, 409]);
  });

  it.each([
    { ticketPrice: -1 },
    { ticketPrice: '1.999' },
    { totalSeats: 0 },
    { totalSeats: 1.5 },
    { category: 'rave' },
    { eventDate: inDays(-1) },
    { eventDate: 'tomorrow' },
  ])('rejects %j', async (override) => {
    const admin = await h.createUser('admin');
    const res = await h.api().post('/api/events').set(admin.auth).send(h.eventInput(override));
    expect(res.status).toBe(400);
  });
});

describe('listing and searching', () => {
  beforeEach(async () => {
    await h.createEvent({
      name: 'Jazz Night',
      venue: 'Blue Room',
      category: 'concert',
      ticketPrice: 500,
      eventDate: inDays(3),
    });
    await h.createEvent({
      name: 'DevConf',
      venue: 'Expo Hall',
      category: 'conference',
      ticketPrice: 2000,
      eventDate: inDays(10),
    });
    await h.createEvent({
      name: '100% Cricket',
      venue: 'North Stadium',
      category: 'sports',
      ticketPrice: 100,
      eventDate: inDays(20),
    });
    const past = await h.createEvent({ name: 'Yesterday Show' });
    await h.startEvent(past.id);
  });

  const search = async (query: Record<string, string>) => {
    const user = await h.createUser();
    return h.api().get('/api/events/search').query(query).set(user.auth);
  };

  it('lists only upcoming events, soonest first', async () => {
    const user = await h.createUser();
    const res = await h.api().get('/api/events').set(user.auth);
    expect(names(res.body)).toEqual(['Jazz Night', 'DevConf', '100% Cricket']);
    expect(res.body.meta.total).toBe(3);
  });

  it('paginates', async () => {
    const res = await search({ page: '2', limit: '2' });
    expect(names(res.body)).toEqual(['100% Cricket']);
    expect(res.body.meta).toEqual({ page: 2, limit: 2, total: 3 });
  });

  it.each([
    [{ name: 'jazz' }, ['Jazz Night']],
    [{ venue: 'expo' }, ['DevConf']],
    [{ category: 'sports' }, ['100% Cricket']],
    [{ minPrice: '400', maxPrice: '600' }, ['Jazz Night']],
    [{ from: inDays(5), to: inDays(15) }, ['DevConf']],
    [{ name: '%' }, ['100% Cricket']],
    [{ name: '_' }, []],
  ])('filters by %j', async (query, expected) => {
    expect(names((await search(query as Record<string, string>)).body)).toEqual(expected);
  });

  it('includes the whole end day for a bare date', async () => {
    const day = inDays(3).slice(0, 10);
    expect(names((await search({ from: day, to: day })).body)).toEqual(['Jazz Night']);
  });

  it('rejects inverted ranges', async () => {
    expect((await search({ minPrice: '10', maxPrice: '5' })).status).toBe(400);
    expect((await search({ from: inDays(5), to: inDays(1) })).status).toBe(400);
  });

  it('treats SQL fragments as plain text', async () => {
    const res = await search({ name: "'; DROP TABLE events; --" });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  it('shows past events to admins only through the admin listing', async () => {
    const admin = await h.createUser('admin');
    const res = await h.api().get('/api/admin/events').set(admin.auth);
    expect(res.body.meta.total).toBe(4);
    const customer = await h.createUser();
    expect((await h.api().get('/api/admin/events').set(customer.auth)).status).toBe(403);
  });
});

describe('updating, deleting and adding seats', () => {
  it('updates details without touching inventory', async () => {
    const event = await h.createEvent();
    const admin = await h.createUser('admin');
    const res = await h
      .api()
      .put(`/api/events/${event.id}`)
      .set(admin.auth)
      .send({ name: 'Renamed', availableSeats: 999 });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: 'Renamed', availableSeats: 10 });
  });

  it('rejects changing to a code another event uses', async () => {
    await h.createEvent({ eventCode: 'TAKEN-1' });
    const event = await h.createEvent();
    const admin = await h.createUser('admin');
    const res = await h
      .api()
      .put(`/api/events/${event.id}`)
      .set(admin.auth)
      .send({ eventCode: 'taken-1' });
    expect(res.body.error.code).toBe('DUPLICATE_EVENT_CODE');
  });

  it('allows editing a past event but not moving one into the past', async () => {
    const event = await h.createEvent();
    const admin = await h.createUser('admin');
    const moved = await h
      .api()
      .put(`/api/events/${event.id}`)
      .set(admin.auth)
      .send({ eventDate: inDays(-2) });
    expect(moved.status).toBe(400);

    await h.startEvent(event.id);
    const current = await h.api().get(`/api/events/${event.id}`).set(admin.auth);
    const edited = await h
      .api()
      .put(`/api/events/${event.id}`)
      .set(admin.auth)
      .send({ name: 'Archived', eventDate: current.body.data.eventDate });
    expect(edited.status).toBe(200);
  });

  it('adds seats to both total and available', async () => {
    const event = await h.createEvent();
    const admin = await h.createUser('admin');
    const res = await h
      .api()
      .post(`/api/events/${event.id}/add-seats`)
      .set(admin.auth)
      .send({ seats: 50 });
    expect(res.body.data).toMatchObject({ totalSeats: 60, availableSeats: 60 });
  });

  it.each([0, -5, 2.5, '10', 999_999])('does not add %j seats', async (seats) => {
    const event = await h.createEvent();
    const admin = await h.createUser('admin');
    const res = await h
      .api()
      .post(`/api/events/${event.id}/add-seats`)
      .set(admin.auth)
      .send({ seats });
    expect([400, 409]).toContain(res.status);
    expect(await h.seatsLeft(event.id)).toBe(10);
  });

  it('deletes an event without bookings', async () => {
    const event = await h.createEvent();
    const admin = await h.createUser('admin');
    expect((await h.api().delete(`/api/events/${event.id}`).set(admin.auth)).status).toBe(204);
    expect((await h.api().get(`/api/events/${event.id}`).set(admin.auth)).status).toBe(404);
    expect((await h.api().delete(`/api/events/${event.id}`).set(admin.auth)).status).toBe(404);
  });

  it('keeps an event that has bookings', async () => {
    const event = await h.createEvent();
    const [admin, customer] = [await h.createUser('admin'), await h.createUser()];
    await h.api().post(`/api/events/${event.id}/book`).set(customer.auth).send({ tickets: 1 });
    const res = await h.api().delete(`/api/events/${event.id}`).set(admin.auth);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EVENT_HAS_BOOKINGS');
  });

  it('forbids customers from changing events', async () => {
    const event = await h.createEvent();
    const { auth } = await h.createUser();
    const statuses = [
      await h.api().put(`/api/events/${event.id}`).set(auth).send({ name: 'Hacked' }),
      await h.api().delete(`/api/events/${event.id}`).set(auth),
      await h.api().post(`/api/events/${event.id}/add-seats`).set(auth).send({ seats: 1 }),
    ].map((r) => r.status);
    expect(statuses).toEqual([403, 403, 403]);
  });

  it('answers 404 for unknown and malformed ids', async () => {
    const admin = await h.createUser('admin');
    for (const id of ['00000000-0000-4000-8000-000000000000', 'abc']) {
      const res = await h.api().put(`/api/events/${id}`).set(admin.auth).send({ name: 'Nothing' });
      expect(res.status).toBe(404);
    }
  });
});

describe('sorting search results', () => {
  const names = async (query: Record<string, string>) => {
    const user = await h.createUser();
    const res = await h.api().get('/api/events/search').query(query).set(user.auth);
    expect(res.status).toBe(200);
    return res.body.data.map((e: { name: string }) => e.name);
  };

  beforeEach(async () => {
    for (const [name, ticketPrice, days] of [
      ['Middle', 500, 1],
      ['Dear', 900, 2],
      ['Cheap', 100, 3],
    ] as const) {
      await h.createEvent({ name, ticketPrice, eventDate: inDays(days) });
    }
  });

  it.each([
    [{}, ['Middle', 'Dear', 'Cheap']],
    [{ sort: 'soonest' }, ['Middle', 'Dear', 'Cheap']],
    [{ sort: 'latest' }, ['Cheap', 'Dear', 'Middle']],
    [{ sort: 'price_asc' }, ['Cheap', 'Middle', 'Dear']],
    [{ sort: 'price_desc' }, ['Dear', 'Middle', 'Cheap']],
  ] as [Record<string, string>, string[]][])('orders %j', async (query, expected) => {
    expect(await names(query)).toEqual(expected);
  });

  it('sorts across pages, not just within one', async () => {
    expect(await names({ sort: 'price_asc', limit: '1', page: '3' })).toEqual(['Dear']);
  });

  it('rejects an order it does not know', async () => {
    const user = await h.createUser();
    const res = await h.api().get('/api/events/search').query({ sort: 'random' }).set(user.auth);
    expect(res.status).toBe(400);
  });
});
