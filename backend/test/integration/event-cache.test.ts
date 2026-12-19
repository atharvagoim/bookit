import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { RedisCache } from '../../src/shared/cache.js';
import { FakeCacheStore } from '../support/fake-cache-store.js';
import { createHarness } from '../support/harness.js';

const store = new FakeCacheStore();
const h = createHarness({ cache: new RedisCache({ store }) });
afterAll(() => h.close());
beforeEach(async () => {
  await h.truncate();
  store.entries.clear();
  store.down = false;
  store.now = 0;
});

/** Seat counts are kept apart from event data, and only for a few seconds. */
const SEATS_TTL_MS = 4_000;
const book = (user: User, id: string, tickets = 1) =>
  h.api().post(`/api/events/${id}/book`).set(user.auth).send({ tickets });
const generation = (namespace: string) => store.entries.get(`bookit:v1:gen:${namespace}`)?.value;

type User = Awaited<ReturnType<typeof h.createUser>>;
const list = async (user: User, query = '') =>
  (await h.api().get(`/api/events/search${query}`).set(user.auth)).body.data as {
    id: string;
    name: string;
    availableSeats: number;
  }[];
const detail = (user: User, id: string) => h.api().get(`/api/events/${id}`).set(user.auth);
/** A change the application does not know about: only a cache can still show the old value. */
const renameBehindTheBack = (id: string, name: string) =>
  h.owner.query('UPDATE events SET name = $2 WHERE id = $1', [id, name]);
const setSeats = (id: string, seats: number) =>
  h.owner.query('UPDATE events SET available_seats = $2 WHERE id = $1', [id, seats]);

async function warm(seats = 10) {
  const event = await h.createEvent({ name: 'Original', totalSeats: seats });
  const admin = await h.createUser('admin');
  const user = await h.createUser();
  await list(user);
  await detail(user, event.id);
  return { event, admin, user };
}
const names = async (user: User, id: string) => [
  (await list(user))[0]?.name,
  (await detail(user, id)).body.data?.name,
];

describe('cached event reads', () => {
  it('answers repeat list and detail requests from the cache', async () => {
    const { event, user } = await warm();
    await renameBehindTheBack(event.id, 'Changed');
    expect(await names(user, event.id)).toEqual(['Original', 'Original']);
  });

  it('keeps different searches apart', async () => {
    const { user } = await warm();
    expect(await list(user, '?name=nothing')).toEqual([]);
    expect(await list(user, '?page=2')).toEqual([]);
    expect(await list(user)).toHaveLength(1);
  });

  it('still requires sign-in for cached data', async () => {
    const { event } = await warm();
    expect((await h.api().get('/api/events/search')).status).toBe(401);
    expect((await h.api().get(`/api/events/${event.id}`)).status).toBe(401);
  });

  it('caches nothing about users or bookings', async () => {
    const { event, user } = await warm();
    await h.api().post(`/api/events/${event.id}/book`).set(user.auth).send({ tickets: 1 });
    await h.api().get('/api/bookings/me').set(user.auth);
    for (const key of store.entries.keys()) expect(key).toMatch(/^bookit:v1:(gen:)?events:/);
  });

  it('always reads the admin listing from the database', async () => {
    const { event, admin } = await warm();
    await h.api().get('/api/admin/events').set(admin.auth);
    await renameBehindTheBack(event.id, 'Changed');
    const res = await h.api().get('/api/admin/events').set(admin.auth);
    expect(res.body.data[0].name).toBe('Changed');
  });
});

describe('invalidation after writes', () => {
  it('shows a new event at once', async () => {
    const { admin, user } = await warm();
    await h
      .api()
      .post('/api/events')
      .set(admin.auth)
      .send(h.eventInput({ name: 'Brand New' }));
    expect((await list(user)).map((e) => e.name)).toContain('Brand New');
  });

  it('shows an edit at once, in the list and on the event', async () => {
    const { event, admin, user } = await warm();
    await h.api().put(`/api/events/${event.id}`).set(admin.auth).send({ name: 'Edited' });
    expect(await names(user, event.id)).toEqual(['Edited', 'Edited']);
  });

  it('drops a deleted event at once', async () => {
    const { event, admin, user } = await warm();
    await h.api().delete(`/api/events/${event.id}`).set(admin.auth);
    expect(await list(user)).toEqual([]);
    expect((await detail(user, event.id)).status).toBe(404);
  });

  it('shows added seats at once', async () => {
    const { event, admin, user } = await warm(10);
    await h.api().post(`/api/events/${event.id}/add-seats`).set(admin.auth).send({ seats: 5 });
    expect((await list(user))[0]!.availableSeats).toBe(15);
    expect((await detail(user, event.id)).body.data.availableSeats).toBe(15);
  });
});

describe('during a rush of bookings', () => {
  it('keeps the list and the event cached, however many bookings there are', async () => {
    const { event, user } = await warm(20);
    const before = [generation('events:list'), generation(`events:detail:${event.id}`)];
    await renameBehindTheBack(event.id, 'Changed');
    for (let i = 0; i < 6; i++) {
      expect((await book(await h.createUser(), event.id)).status).toBe(201);
      expect(await names(user, event.id)).toEqual(['Original', 'Original']);
    }
    const booked = await book(user, event.id);
    await h.api().post(`/api/bookings/${booked.body.data.id}/cancel`).set(user.auth);
    expect([generation('events:list'), generation(`events:detail:${event.id}`)]).toEqual(before);
    expect(await names(user, event.id)).toEqual(['Original', 'Original']);
  });

  it('shows seat counts no more than a few seconds old', async () => {
    const { event, user } = await warm(10);
    const seats = async () => [
      (await list(user))[0]!.availableSeats,
      (await detail(user, event.id)).body.data.availableSeats as number,
    ];
    expect(await seats()).toEqual([10, 10]);
    const booked = await book(user, event.id, 4);
    // Within the few seconds, the count shown may be the one from before.
    for (const shown of await seats()) expect([10, 6]).toContain(shown);
    store.now += SEATS_TTL_MS + 1;
    expect(await seats()).toEqual([6, 6]);
    await h.api().post(`/api/bookings/${booked.body.data.id}/cancel`).set(user.auth);
    store.now += SEATS_TTL_MS + 1;
    expect(await seats()).toEqual([10, 10]);
  });

  it('shows fresh seat counts at once when Redis is down', async () => {
    const { event, user } = await warm(10);
    store.down = true;
    await book(user, event.id, 3);
    expect((await list(user))[0]!.availableSeats).toBe(7);
    expect((await detail(user, event.id)).body.data.availableSeats).toBe(7);
  });

  it('caches seat counts apart from the event, by event', async () => {
    await warm();
    const keys = [...store.entries.keys()].filter(
      (key) => key.includes('events:seats') && !key.includes(':gen:'),
    );
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      expect(store.entries.get(key)!.expiresAt).toBeLessThanOrEqual(store.now + SEATS_TTL_MS);
    }
  });

  it('keeps the cache when a write is refused', async () => {
    const { event, admin, user } = await warm();
    await renameBehindTheBack(event.id, 'Changed');
    await h.api().put(`/api/events/${event.id}`).set(admin.auth).send({ name: '' });
    await h.api().post(`/api/events/${event.id}/book`).set(user.auth).send({ tickets: 10_000 });
    expect(await names(user, event.id)).toEqual(['Original', 'Original']);
  });
});

describe('booking integrity', () => {
  it('books from the database, not from a cache that still shows seats', async () => {
    const { event, user } = await warm(3);
    await setSeats(event.id, 0);
    expect((await detail(user, event.id)).body.data.availableSeats).toBe(3);
    const res = await h
      .api()
      .post(`/api/events/${event.id}/book`)
      .set(user.auth)
      .send({ tickets: 1 });
    expect(res.status).toBe(409);
    expect(await h.bookingCount(event.id)).toBe(0);
  });

  it('never oversells under simultaneous bookings with the cache on', async () => {
    const event = await h.createEvent({ totalSeats: 5 });
    const users = await Promise.all(Array.from({ length: 12 }, () => h.createUser()));
    const results = await Promise.all(
      users.map((u) =>
        h.api().post(`/api/events/${event.id}/book`).set(u.auth).send({ tickets: 1 }),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(5);
    expect(await h.seatsLeft(event.id)).toBe(0);
    expect((await detail(users[0]!, event.id)).body.data.availableSeats).toBe(0);
  });
});

describe('when Redis is down', () => {
  it('reads and writes keep working from the database', async () => {
    const { event, admin, user } = await warm();
    store.down = true;
    await renameBehindTheBack(event.id, 'Fresh');
    expect(await names(user, event.id)).toEqual(['Fresh', 'Fresh']);
    const edit = await h
      .api()
      .put(`/api/events/${event.id}`)
      .set(admin.auth)
      .send({ name: 'Edit' });
    expect(edit.status).toBe(200);

    store.down = false;
    expect(await names(user, event.id)).toEqual(['Edit', 'Edit']);
  });
});
