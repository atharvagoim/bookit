import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../support/harness.js';

const h = createHarness();
beforeEach(() => h.truncate());
afterAll(() => h.close());

type User = Awaited<ReturnType<typeof h.createUser>>;
const mine = (user: User) => h.api().get('/api/recommendations').set(user.auth);
const book = (user: User, id: string) =>
  h.api().post(`/api/events/${id}/book`).set(user.auth).send({ tickets: 1 });
const names = (res: { body: { data: { events: { name: string }[] } } }) =>
  res.body.data.events.map((e) => e.name);

describe('GET /api/recommendations', () => {
  it('gives a new customer a random pick of bookable events, without any AI', async () => {
    for (const name of ['One', 'Two', 'Three']) await h.createEvent({ name });
    const full = await h.createEvent({ name: 'Full', totalSeats: 1 });
    await book(await h.createUser(), full.id);
    const past = await h.createEvent({ name: 'Past' });
    await h.startEvent(past.id);

    const res = await mine(await h.createUser());
    expect(res.status).toBe(200);
    expect(res.body.data.basis).toBe('random');
    expect(names(res).sort()).toEqual(['One', 'Three', 'Two']);
  });

  it('follows what the customer has booked, leaving that event out', async () => {
    const seen = await h.createEvent({ name: 'Laughs', category: 'comedy' });
    await h.createEvent({ name: 'Rock', category: 'concert' });
    await h.createEvent({ name: 'More Laughs', category: 'comedy' });
    const user = await h.createUser();
    await book(user, seen.id);

    const res = await mine(user);
    expect(res.body.data.basis).toBe('history');
    expect(names(res)).toEqual(['More Laughs', 'Rock']);
    // Another customer's history does not count.
    expect((await mine(await h.createUser())).body.data.basis).toBe('random');
  });

  it('needs a signed-in user', async () => {
    expect((await h.api().get('/api/recommendations')).status).toBe(401);
  });
});
