import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../support/harness.js';

const h = createHarness();
const account = { name: 'Asha', email: 'asha@example.test', password: 'password-123' };

beforeEach(() => h.truncate());
afterAll(() => h.close());

const cookieOf = (res: { headers: Record<string, unknown> }) =>
  ([] as string[]).concat((res.headers['set-cookie'] as string[]) ?? [])[0] ?? '';
const signIn = async () => {
  await h.api().post('/api/auth/register').send(account);
  return h.api().post('/api/auth/login').send(account);
};
const refresh = (cookie: string) => h.api().post('/api/auth/refresh').set('Cookie', cookie);

describe('staying signed in', () => {
  it('sets the refresh token as a cookie scripts cannot read, never in the body', async () => {
    const res = await signIn();
    const cookie = cookieOf(res);
    expect(cookie).toMatch(/^bookit_refresh=.+/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api\/auth/i);
    expect(cookie).toMatch(/Max-Age=2592000/i);
    expect(JSON.stringify(res.body)).not.toContain('refreshToken');
  });

  it('marks the cookie Secure when the page was served over https', async () => {
    await h.api().post('/api/auth/register').send(account);
    const res = await h
      .api()
      .post('/api/auth/login')
      .set('X-Forwarded-Proto', 'https')
      .send(account);
    expect(cookieOf(res)).toMatch(/Secure/i);
  });

  it('gives a new access token for the cookie, and a new cookie', async () => {
    const res = await refresh(cookieOf(await signIn()));
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(account.email);
    expect(cookieOf(res)).toMatch(/^bookit_refresh=.+/);
    const me = await h
      .api()
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${res.body.data.accessToken}`);
    expect(me.status).toBe(200);
  });

  it('refuses without a cookie, and clears a cookie that is no good', async () => {
    expect((await h.api().post('/api/auth/refresh')).status).toBe(401);
    const res = await refresh('bookit_refresh=nonsense');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('SESSION_EXPIRED');
    expect(cookieOf(res)).toMatch(/^bookit_refresh=;/);
  });

  it('ends the session on logout', async () => {
    const cookie = cookieOf(await signIn());
    const out = await h.api().post('/api/auth/logout').set('Cookie', cookie);
    expect(out.status).toBe(204);
    expect(cookieOf(out)).toMatch(/^bookit_refresh=;/);
    expect((await refresh(cookie)).status).toBe(401);
  });

  it('lets the browser send the cookie from the allowed origin', async () => {
    const res = await h.api().get('/health').set('Origin', 'http://localhost:5173');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });
});
