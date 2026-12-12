import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { LimiterFactory } from '../../src/shared/rate-limit.js';
import { createHarness } from '../support/harness.js';

/** Records which limiter saw which key, and enforces the maximum it was built with. */
const seen: string[] = [];
const counts = new Map<string, number>();
const limiterFactory: LimiterFactory = (name, max) => ({
  async limit(key) {
    const id = `${name}|${key}`;
    seen.push(id);
    const used = (counts.get(id) ?? 0) + 1;
    counts.set(id, used);
    return {
      success: used <= max,
      limit: max,
      remaining: Math.max(0, max - used),
      reset: Date.now() + 1000,
    };
  },
});
const h = createHarness({
  limiterFactory,
  rateLimits: { general: 100_000, auth: 2, search: 2, book: 1, ai: 100 },
});
afterAll(() => h.close());
beforeEach(async () => {
  await h.truncate();
  seen.length = 0;
  counts.clear();
});

describe('rate limits on the API', () => {
  it('limits sign-in attempts by client address', async () => {
    const attempt = () =>
      h.api().post('/api/auth/login').send({ email: 'a@example.test', password: 'wrong-pass' });
    await attempt();
    await attempt();
    expect((await attempt()).status).toBe(429);
    expect(seen.filter((s) => s.startsWith('auth|ip:'))).toHaveLength(3);
  });

  it('limits event search per signed-in user, not per office network', async () => {
    const [one, two] = [await h.createUser(), await h.createUser()];
    const search = (user: typeof one) => h.api().get('/api/events/search').set(user.auth);
    await search(one);
    await search(one);
    expect((await search(one)).status).toBe(429);
    expect((await search(two)).status).toBe(200);
    expect(seen).toContain(`search|user:${one.id}`);
  });

  it('refuses a booking over the limit without creating it', async () => {
    const event = await h.createEvent();
    const user = await h.createUser();
    const book = () =>
      h.api().post(`/api/events/${event.id}/book`).set(user.auth).send({ tickets: 1 });
    expect((await book()).status).toBe(201);
    expect((await book()).status).toBe(429);
    expect(await h.bookingCount(event.id)).toBe(1);
  });

  it('does not count unauthenticated requests against anyone’s search bucket', async () => {
    expect((await h.api().get('/api/events/search')).status).toBe(401);
    expect(seen.some((s) => s.startsWith('search|'))).toBe(false);
  });
});
