import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompletionRequest, LlmProvider } from '../../src/modules/ai/llm.provider.js';
import { createHarness } from '../support/harness.js';

const path = '/api/assistant/ask';
const complete = vi.fn<(request: CompletionRequest) => Promise<string>>();
const llm: LlmProvider = { complete };
const h = createHarness({ llm });
const unconfigured = createHarness();
const limited = createHarness({ llm, rateLimits: { general: 100_000, auth: 100_000, ai: 1 } });

const reply = async ({ messages }: CompletionRequest) =>
  messages[0]!.content.includes('searchEvents')
    ? JSON.stringify({ searchEvents: true, category: 'comedy' })
    : JSON.stringify({ answer: 'One comedy night is on.', sources: [] });

beforeEach(async () => {
  complete.mockReset().mockImplementation(reply);
  await h.truncate();
});
afterAll(() => Promise.all([h.close(), unconfigured.close(), limited.close()]));

describe('POST /api/assistant/ask', () => {
  const body = { question: 'Any comedy?' };

  it('returns an answer with matching events from the database', async () => {
    await h.createEvent({ name: 'Laugh Lab', category: 'comedy' });
    await h.createEvent({ name: 'Rock Night', category: 'concert' });
    const user = await h.createUser();

    const res = await h.api().post(path).set(user.auth).send(body);
    expect(res.status).toBe(200);
    expect(res.body.data.answer).toBe('One comedy night is on.');
    expect(res.body.data.events.map((e: { name: string }) => e.name)).toEqual(['Laugh Lab']);
  });

  it('needs a signed-in user', async () => {
    expect((await h.api().post(path).send(body)).status).toBe(401);
  });

  it('rejects an empty question and an oversized history', async () => {
    const user = await h.createUser();
    const tooLong = Array.from({ length: 9 }, () => ({ role: 'user', text: 'hi' }));
    for (const bad of [{ question: ' ' }, { question: 'hi there', history: tooLong }]) {
      expect((await h.api().post(path).set(user.auth).send(bad)).status).toBe(400);
    }
    expect(complete).not.toHaveBeenCalled();
  });

  it('says so when AI is not configured', async () => {
    const user = await h.createUser();
    const res = await unconfigured.api().post(path).set(user.auth).send(body);
    expect(res.status).toBe(503);
  });

  it('is rate limited', async () => {
    const user = await h.createUser();
    await limited.api().post(path).set(user.auth).send(body);
    expect((await limited.api().post(path).set(user.auth).send(body)).status).toBe(429);
  });
});

describe('GET /api/policies', () => {
  it('lists the documents for anyone', async () => {
    const res = await h.api().get('/api/policies');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(6);
    expect(res.body.data[0]).toEqual({
      slug: expect.any(String),
      title: expect.any(String),
      summary: expect.any(String),
    });
  });

  it('serves one document and 404s for anything else', async () => {
    const res = await h.api().get('/api/policies/privacy');
    expect(res.body.data.title).toBe('Privacy policy');
    expect(res.body.data.markdown).toContain('## Data we store');
    for (const slug of ['nope', '..%2Fpackage.json']) {
      expect((await h.api().get(`/api/policies/${slug}`)).status).toBe(404);
    }
  });
});
