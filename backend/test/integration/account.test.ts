import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../support/harness.js';

const h = createHarness();
const account = { name: 'Asha', email: 'asha@example.test', password: 'password-123' };

beforeEach(() => h.truncate());
afterAll(() => h.close());

const cookieOf = (res: { headers: Record<string, unknown> }) =>
  ([] as string[]).concat((res.headers['set-cookie'] as string[]) ?? [])[0] ?? '';

async function signedIn() {
  const res = await h.api().post('/api/auth/register').send(account);
  return {
    auth: { Authorization: `Bearer ${res.body.data.accessToken}` },
    cookie: cookieOf(res),
  };
}
type Who = Awaited<ReturnType<typeof signedIn>>;

const put = (who: Who, path: string, body: object) =>
  h.api().put(`/api/auth/account/${path}`).set(who.auth).set('Cookie', who.cookie).send(body);
const login = (email: string, password: string) =>
  h.api().post('/api/auth/login').send({ email, password });
const refresh = (cookie: string) => h.api().post('/api/auth/refresh').set('Cookie', cookie);

describe('changing your name', () => {
  it('saves it on your account', async () => {
    const who = await signedIn();
    const res = await put(who, 'name', { name: '  Asha Rao ' });
    expect(res.status).toBe(200);
    expect(res.body.data.user.name).toBe('Asha Rao');
    expect((await login(account.email, account.password)).body.data.user.name).toBe('Asha Rao');
  });

  it('refuses a name that is too short, and anyone not signed in', async () => {
    const who = await signedIn();
    expect((await put(who, 'name', { name: 'A' })).status).toBe(400);
    const res = await h.api().put('/api/auth/account/name').send({ name: 'Someone' });
    expect(res.status).toBe(401);
  });

  it('changes only the account that is signed in, whatever cookie comes along', async () => {
    const who = await signedIn();
    const other = await h
      .api()
      .post('/api/auth/register')
      .send({ ...account, email: 'other@example.test' });
    const res = await put({ ...who, cookie: cookieOf(other) }, 'name', { name: 'Asha Rao' });
    expect(res.body.data.user.email).toBe(account.email);
    expect((await login('other@example.test', account.password)).body.data.user.name).toBe('Asha');
  });
});

describe('changing your email', () => {
  it('needs your password, and then you sign in with the new one', async () => {
    const who = await signedIn();
    const wrong = await put(who, 'email', { email: 'new@example.test', password: 'not-it-at-all' });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.code).toBe('WRONG_PASSWORD');

    const res = await put(who, 'email', { email: 'New@Example.test', password: account.password });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ pending: false, user: { email: 'new@example.test' } });
    expect((await login('new@example.test', account.password)).status).toBe(200);
    expect((await login(account.email, account.password)).status).toBe(401);
  });

  it('will not take an email someone else has', async () => {
    await h
      .api()
      .post('/api/auth/register')
      .send({ ...account, email: 'taken@example.test' });
    const who = await signedIn();
    const res = await put(who, 'email', {
      email: 'taken@example.test',
      password: account.password,
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });
});

describe('changing your password', () => {
  it('needs the current one, keeps you signed in here, and ends other sessions', async () => {
    const who = await signedIn();
    const elsewhere = cookieOf(await login(account.email, account.password));
    const wrong = await put(who, 'password', {
      currentPassword: 'not-it-at-all',
      newPassword: 'another-password',
    });
    expect(wrong.body.error.code).toBe('WRONG_PASSWORD');

    const res = await put(who, 'password', {
      currentPassword: account.password,
      newPassword: 'another-password',
    });
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain('refreshToken');
    expect((await refresh(cookieOf(res))).status).toBe(200);
    expect((await refresh(elsewhere)).status).toBe(401);
    expect((await login(account.email, 'another-password')).status).toBe(200);
    expect((await login(account.email, account.password)).status).toBe(401);
  });

  it('refuses a new password that is too short', async () => {
    const who = await signedIn();
    const res = await put(who, 'password', {
      currentPassword: account.password,
      newPassword: 'short',
    });
    expect(res.status).toBe(400);
  });
});

describe('signing out everywhere', () => {
  it('ends every session, this one too', async () => {
    const who = await signedIn();
    const elsewhere = cookieOf(await login(account.email, account.password));
    const res = await h
      .api()
      .post('/api/auth/account/sign-out-everywhere')
      .set(who.auth)
      .set('Cookie', who.cookie);
    expect(res.status).toBe(204);
    expect(cookieOf(res)).toMatch(/^bookit_refresh=;/);
    expect((await refresh(elsewhere)).status).toBe(401);
    expect((await refresh(who.cookie)).status).toBe(401);
  });
});

describe('age at sign-up', () => {
  const join = (age: unknown) =>
    h
      .api()
      .post('/api/auth/register')
      .send({ ...account, age });
  const stored = async () =>
    (await h.owner.query('SELECT raw_user_meta_data FROM auth.users')).rows[0]?.raw_user_meta_data;

  it('is kept with the account', async () => {
    expect((await join(27)).status).toBe(201);
    expect(await stored()).toMatchObject({ name: 'Asha', age: 27 });
  });

  it.each([12, 121, 20.5, 'twenty'])('refuses %s', async (age) => {
    expect((await join(age)).status).toBe(400);
    expect(await stored()).toBeUndefined();
  });
});
