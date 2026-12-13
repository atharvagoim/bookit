import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type * as cropImage from '../lib/crop-image';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

vi.mock('../lib/crop-image', async (original) => ({
  ...(await original<typeof cropImage>()),
  cropToFile: vi.fn(async () => new File(['x'], 'b.jpg', { type: 'image/jpeg' })),
  loadPicture: vi.fn(async () => ({ url: 'blob:picked', width: 1600, height: 1200 })),
}));

const jazz = anEvent({ id: '00000000-0000-4000-8000-000000000001', name: 'Jazz Night' });
const laughs = anEvent({ id: '00000000-0000-4000-8000-000000000002', name: 'Laugh Lab' });
const banners = [
  { id: 'b1', image: null, event: jazz },
  { id: 'b2', image: '/api/banners/b2/image?v=1', event: laughs },
];
const ok = { status: 204 };

async function open(list = banners) {
  signIn('admin');
  const calls = mockApi({
    'GET /api/auth/me': {
      body: { data: { id: 'u1', name: 'A', email: 'a@b.test', role: 'admin' } },
    },
    'GET /api/admin/banners': { body: { data: list } },
    'GET /api/admin/events': page([laughs]),
    'POST /api/admin/banners': { status: 201, body: { data: { id: 'b3' } } },
    'PUT /api/admin/banners/b1': ok,
    'PUT /api/admin/banners/b1/image': ok,
    'DELETE /api/admin/banners/b2/image': ok,
    'DELETE /api/admin/banners/b1': ok,
    'POST /api/admin/banners/b2/move': ok,
  });
  const user = renderApp('/admin/banners');
  await screen.findByRole('heading', { name: 'Home page banners' });
  const card = async (name: string) => within(await screen.findByRole('group', { name }));
  const made = (method: string, path: string) =>
    calls.find((c) => c.method === method && c.path === path);
  return { user, card, made };
}

describe('managing the banners', () => {
  it('is a tab in the admin panel', async () => {
    await open();
    expect(
      within(screen.getByRole('navigation', { name: 'Admin sections' })).getByRole('link', {
        name: 'Banners',
      }),
    ).toHaveAttribute('href', '/admin/banners');
  });

  it('adds a banner for an event found by name', async () => {
    const { user, made } = await open();
    const add = within(await screen.findByRole('group', { name: 'Add a banner' }));
    await user.type(add.getByRole('searchbox', { name: 'Find an event' }), 'laugh');
    await user.click(await add.findByRole('button', { name: /Laugh Lab/ }));
    await waitFor(() =>
      expect(made('POST', '/api/admin/banners')?.body).toEqual({ eventId: laughs.id }),
    );
  });

  it('changes a banner’s event, order and picture, and deletes it', async () => {
    const { user, card, made } = await open();
    const first = await card('Banner 1: Jazz Night');
    await user.click(first.getByRole('button', { name: 'Change event' }));
    await user.type(first.getByRole('searchbox', { name: 'Find an event' }), 'laugh');
    await user.click(await first.findByRole('button', { name: /Laugh Lab/ }));
    await waitFor(() => expect(made('PUT', '/api/admin/banners/b1')).toBeDefined());

    await user.upload(
      first.getByLabelText('Add image'),
      new File(['a'], 'a.png', { type: 'image/png' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Save cover' }));
    await waitFor(() => expect(made('PUT', '/api/admin/banners/b1/image')).toBeDefined());

    const second = await card('Banner 2: Laugh Lab');
    expect(second.getByLabelText('Change image')).toBeInTheDocument();
    await user.click(second.getByRole('button', { name: 'Remove image' }));
    await user.click(second.getByRole('button', { name: 'Move up' }));
    await user.click(first.getByRole('button', { name: 'Delete banner' }));
    await waitFor(() => {
      expect(made('DELETE', '/api/admin/banners/b2/image')).toBeDefined();
      expect(made('POST', '/api/admin/banners/b2/move')?.body).toEqual({ direction: 'up' });
      expect(made('DELETE', '/api/admin/banners/b1')).toBeDefined();
    });
    expect(first.getByRole('button', { name: 'Move up' })).toBeDisabled();
    expect(second.getByRole('button', { name: 'Move down' })).toBeDisabled();
  });

  it('stops at five', async () => {
    await open(Array.from({ length: 5 }, (_, i) => ({ id: `x${i}`, image: null, event: jazz })));
    expect(await screen.findByText(/five banners at most/i)).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Add a banner' })).not.toBeInTheDocument();
  });
});
