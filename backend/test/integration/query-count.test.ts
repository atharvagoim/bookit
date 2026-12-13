import pg from 'pg';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHarness } from '../support/harness.js';

const h = createHarness();
beforeEach(() => h.truncate());
afterAll(() => h.close());

type User = Awaited<ReturnType<typeof h.createUser>>;

/** How many statements one request sends to the database. */
async function queries(run: () => PromiseLike<{ status: number }>) {
  const spy = vi.spyOn(pg.Client.prototype, 'query');
  try {
    expect((await run()).status).toBeLessThan(300);
    // A connection's own setup is left out: how many are opened depends on timing.
    const sent = spy.mock.calls.map(([query]) => {
      const { text } = typeof query === 'string' ? { text: query } : (query as { text: string });
      return text.trim().slice(0, 6).toLowerCase();
    });
    return sent.filter((word) => ['select', 'insert', 'update', 'delete'].includes(word)).length;
  } finally {
    spy.mockRestore();
  }
}
const get = (path: string, user: User) => () => h.api().get(path).set(user.auth);

async function book(user: User, times: number) {
  for (let i = 0; i < times; i++) {
    const film = await h.createEvent({ category: 'theatre', totalSeats: 24 });
    const res = await h
      .api()
      .post(`/api/events/${film.id}/book`)
      .set(user.auth)
      .send({ seats: ['A1', 'A2'] });
    expect(res.status).toBe(201);
  }
}

describe('the number of queries does not grow with the number of rows', () => {
  it.each([
    '/api/events',
    '/api/events/search',
    '/api/bookings/me',
    '/api/recommendations',
    '/api/admin/events',
    '/api/admin/bookings',
    '/api/admin/overview',
  ])('GET %s', async (path) => {
    const admin = await h.createUser('admin');
    await book(admin, 1);
    const few = await queries(get(path, admin));
    await book(admin, 6);
    expect(await queries(get(path, admin))).toBe(few);
  });

  it('moving a banner', async () => {
    const admin = await h.createUser('admin');
    const add = async () => {
      const { id } = await h.createEvent();
      const made = await h.api().post('/api/admin/banners').set(admin.auth).send({ eventId: id });
      return made.body.data.id as string;
    };
    await add();
    const move = (id: string) => () =>
      h.api().post(`/api/admin/banners/${id}/move`).set(admin.auth).send({ direction: 'up' });
    const second = await add();
    const few = await queries(move(second));
    await add();
    await add();
    const last = await add();
    expect(await queries(move(last))).toBe(few);
    const list = await h.api().get('/api/admin/banners').set(admin.auth);
    expect(list.body.data.map((b: { id: string }) => b.id).indexOf(last)).toBe(3);
  });
});
