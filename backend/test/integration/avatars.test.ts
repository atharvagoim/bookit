import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../support/harness.js';

const h = createHarness();
const account = { name: 'Asha', email: 'asha@example.test', password: 'password-123' };
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

beforeEach(() => h.truncate());
afterAll(() => h.close());

async function signedIn() {
  const res = await h.api().post('/api/auth/register').send(account);
  return { Authorization: `Bearer ${res.body.data.accessToken}` };
}
const upload = (auth: Record<string, string>, data: Buffer, type = 'image/png') =>
  h.api().put('/api/auth/account/avatar').set(auth).set('Content-Type', type).send(data);

describe('a profile photo', () => {
  it('is saved, shown to the app and served as a picture', async () => {
    const auth = await signedIn();
    const res = await upload(auth, png);
    expect(res.status).toBe(200);
    const { avatar, id } = res.body.data.user;
    expect(avatar).toMatch(new RegExp(`^/api/auth/account/avatar/${id}\\?v=\\d+$`));

    const picture = await h.api().get(avatar);
    expect(picture.status).toBe(200);
    expect(picture.headers['content-type']).toBe('image/png');
    expect(Buffer.from(picture.body)).toEqual(png);

    expect((await h.api().get('/api/auth/me').set(auth)).body.data.avatar).toBe(avatar);
    const login = await h.api().post('/api/auth/login').send(account);
    expect(login.body.data.user.avatar).toBe(avatar);
  });

  it('can be removed', async () => {
    const auth = await signedIn();
    const { user } = (await upload(auth, png)).body.data;
    const res = await h.api().delete('/api/auth/account/avatar').set(auth);
    expect(res.status).toBe(200);
    expect(res.body.data.user.avatar).toBeUndefined();
    expect((await h.api().get(user.avatar)).status).toBe(404);
  });

  it('must be a real picture, small enough, from someone signed in', async () => {
    const auth = await signedIn();
    expect((await upload(auth, Buffer.from('<svg/>'))).status).toBe(400);
    expect((await upload(auth, Buffer.from('<svg/>'), 'image/svg+xml')).status).toBe(415);
    const huge = Buffer.concat([png, Buffer.alloc(1024 * 1024)]);
    expect((await upload(auth, huge)).status).toBe(413);
    expect((await upload({}, png)).status).toBe(401);
  });
});

describe('before the photos table has been added', () => {
  beforeEach(() => h.owner.query('ALTER TABLE avatars RENAME TO avatars_missing'));
  afterEach(() => h.owner.query('ALTER TABLE avatars_missing RENAME TO avatars'));

  it('still signs people in, without a photo', async () => {
    await signedIn();
    const res = await h.api().post('/api/auth/login').send(account);
    expect(res.status).toBe(200);
    expect(res.body.data.user.avatar).toBeUndefined();
  });

  it('says photos are not ready, rather than failing without a reason', async () => {
    const res = await upload(await signedIn(), png);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('PHOTOS_NOT_READY');
  });
});
