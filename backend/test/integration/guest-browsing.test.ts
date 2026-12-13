import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../support/harness.js';

const h = createHarness();
beforeEach(() => h.truncate());
afterAll(() => h.close());

describe('browsing without an account', () => {
  it('shows the events, a search and one event, the same as signed in', async () => {
    const jazz = await h.createEvent({ name: 'Jazz Night' });
    await h.createEvent({ name: 'Rock Fest' });
    const user = await h.createUser();
    for (const path of ['', '/search?name=jazz', `/${jazz.id}`]) {
      const guest = await h.api().get(`/api/public/events${path}`);
      const member = await h.api().get(`/api/events${path}`).set(user.auth);
      expect(guest.status, path).toBe(200);
      expect(guest.body, path).toEqual(member.body);
    }
  });

  it('shows which seats and stands are free, but never who has the others', async () => {
    const film = await h.createEvent({ category: 'theatre', totalSeats: 24 });
    const match = await h.createEvent({ category: 'sports', name: 'IPL: Mumbai v Chennai' });
    const user = await h.createUser();
    await h
      .api()
      .post(`/api/events/${film.id}/book`)
      .set(user.auth)
      .send({ seats: ['A1'] });
    const seats = await h.api().get(`/api/public/events/${film.id}/seats`);
    expect(seats.body.data.taken).toEqual(['A1']);
    expect(seats.text).not.toContain(user.id);
    expect((await h.api().get(`/api/public/events/${match.id}/stands`)).status).toBe(200);
  });

  it('shows the same banners, and picks to choose from', async () => {
    const admin = await h.createUser('admin');
    const jazz = await h.createEvent({ name: 'Jazz Night' });
    const gone = await h.createEvent({ name: 'Full House', totalSeats: 1 });
    await h.api().post(`/api/events/${gone.id}/book`).set(admin.auth).send({ tickets: 1 });
    await h.api().post('/api/admin/banners').set(admin.auth).send({ eventId: jazz.id });

    const banners = await h.api().get('/api/public/banners');
    expect(banners.status).toBe(200);
    expect(banners.body).toEqual((await h.api().get('/api/banners').set(admin.auth)).body);

    const picks = await h.api().get('/api/public/recommendations');
    expect(picks.status).toBe(200);
    expect(picks.body.data.basis).toBe('random');
    expect(picks.body.data.events.map((e: { name: string }) => e.name)).toEqual(['Jazz Night']);
    expect((await h.api().get('/api/banners')).status).toBe(401);
    expect((await h.api().get('/api/recommendations')).status).toBe(401);
  });

  it('is for looking only: nothing can be booked, ordered or changed this way', async () => {
    const { id } = await h.createEvent();
    for (const [method, path] of [
      ['post', `/${id}/book`],
      ['post', `/${id}/order`],
      ['post', ''],
      ['put', `/${id}`],
      ['delete', `/${id}`],
      ['post', `/${id}/add-seats`],
      ['post', '/interpret-search'],
    ] as const) {
      const res = await h.api()[method](`/api/public/events${path}`).send({ tickets: 1 });
      expect(res.status, `${method} ${path}`).toBe(404);
    }
    expect(await h.seatsLeft(id)).toBe(10);
  });

  it('leaves the assessment’s endpoints protected', async () => {
    const { id } = await h.createEvent();
    for (const path of ['', '/search', `/${id}`, `/${id}/seats`]) {
      expect((await h.api().get(`/api/events${path}`)).status, path).toBe(401);
    }
    expect((await h.api().post(`/api/events/${id}/book`).send({ tickets: 1 })).status).toBe(401);
  });

  it('limits how fast one visitor can ask', async () => {
    const slow = createHarness({ rateLimits: { general: 1000, auth: 1000, search: 3 } });
    for (let i = 0; i < 3; i++) await slow.api().get('/api/public/events');
    expect((await slow.api().get('/api/public/events')).status).toBe(429);
    await slow.close();
  });
});
