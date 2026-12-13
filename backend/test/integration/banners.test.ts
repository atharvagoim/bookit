import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness } from '../support/harness.js';

const h = createHarness();
beforeEach(() => h.truncate());
afterAll(() => h.close());

type User = Awaited<ReturnType<typeof h.createUser>>;
type Banner = { id: string; image: string | null; event: { id: string; name: string } };
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);

const add = (user: User, eventId: string) =>
  h.api().post('/api/admin/banners').set(user.auth).send({ eventId });
const list = async (user: User): Promise<Banner[]> =>
  (await h.api().get('/api/banners').set(user.auth)).body.data;
const putImage = (user: User, id: string, body: Buffer, type = 'image/jpeg') =>
  h.api().put(`/api/admin/banners/${id}/image`).set(user.auth).set('Content-Type', type).send(body);

async function setUp(names: string[]) {
  const admin = await h.createUser('admin');
  const ids: string[] = [];
  for (const name of names) {
    const event = await h.createEvent({ name });
    ids.push((await add(admin, event.id)).body.data.id as string);
  }
  return { admin, ids };
}

describe('home page banners', () => {
  it('shows signed-in visitors the chosen events, in the order added', async () => {
    const { admin } = await setUp(['First', 'Second']);
    const shown = await list(await h.createUser());
    expect(shown.map((b) => b.event.name)).toEqual(['First', 'Second']);
    expect(shown[0]!.image).toBeNull();
    expect((await h.api().get('/api/banners')).status).toBe(401);
    expect(await list(admin)).toHaveLength(2);
  });

  it('takes an image for a banner, which anyone can load, and lets it be removed', async () => {
    const { admin, ids } = await setUp(['First']);
    expect((await putImage(admin, ids[0]!, jpeg)).status).toBe(204);
    const [banner] = await list(admin);
    expect(banner!.image).toMatch(new RegExp(`^/api/banners/${ids[0]}/image\\?v=\\d+$`));
    const image = await h.api().get(banner!.image!);
    expect(image.headers['content-type']).toBe('image/jpeg');
    expect(image.headers['cross-origin-resource-policy']).toBe('cross-origin');

    const gone = await h.api().delete(`/api/admin/banners/${ids[0]}/image`).set(admin.auth);
    expect(gone.status).toBe(204);
    expect((await list(admin))[0]!.image).toBeNull();
    expect((await h.api().get(`/api/banners/${ids[0]}/image`)).status).toBe(404);
  });

  it('can point a banner at another event, reorder and remove it', async () => {
    const { admin, ids } = await setUp(['First', 'Second']);
    const other = await h.createEvent({ name: 'Third' });
    const changed = await h
      .api()
      .put(`/api/admin/banners/${ids[0]}`)
      .set(admin.auth)
      .send({ eventId: other.id });
    expect(changed.status).toBe(204);

    const move = (id: string, direction: string) =>
      h.api().post(`/api/admin/banners/${id}/move`).set(admin.auth).send({ direction });
    expect((await move(ids[1]!, 'up')).status).toBe(204);
    expect((await list(admin)).map((b) => b.event.name)).toEqual(['Second', 'Third']);
    expect((await move(ids[1]!, 'up')).status).toBe(204); // already first

    await h.api().delete(`/api/admin/banners/${ids[1]}`).set(admin.auth);
    expect((await list(admin)).map((b) => b.event.name)).toEqual(['Third']);
  });

  it('holds five at most', async () => {
    const { admin } = await setUp(['A-1', 'B-2', 'C-3', 'D-4', 'E-5']);
    const extra = await h.createEvent({ name: 'Sixth' });
    const res = await add(admin, extra.id);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('BANNER_LIMIT');
  });

  it('leaves out events that have started, though the admin still sees them', async () => {
    const admin = await h.createUser('admin');
    const event = await h.createEvent({ name: 'Gone' });
    await add(admin, event.id);
    await h.startEvent(event.id);
    expect(await list(await h.createUser())).toEqual([]);
    const all = await h.api().get('/api/admin/banners').set(admin.auth);
    expect(all.body.data).toHaveLength(1);
  });

  it('is only for admins to change, and checks what it is given', async () => {
    const { admin, ids } = await setUp(['First']);
    const user = await h.createUser();
    const event = await h.createEvent();
    expect((await add(user, event.id)).status).toBe(403);
    expect((await putImage(user, ids[0]!, jpeg)).status).toBe(403);
    expect((await add(admin, randomUUID())).status).toBe(404);
    expect((await putImage(admin, ids[0]!, Buffer.from('<svg/>'), 'image/svg+xml')).status).toBe(
      415,
    );
    expect((await putImage(admin, ids[0]!, Buffer.from('nope'))).status).toBe(400);
    expect((await putImage(admin, randomUUID(), jpeg)).status).toBe(404);
  });
});
