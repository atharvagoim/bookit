import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type * as cropImage from '../lib/crop-image';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

vi.mock('../lib/crop-image', async (original) => ({
  ...(await original<typeof cropImage>()),
  cropToFile: vi.fn(async () => new File(['cropped'], 'cover.jpg', { type: 'image/jpeg' })),
  loadPicture: vi.fn(async () => ({ url: 'blob:picked', width: 800, height: 1200 })),
}));

const admin = {
  'GET /api/auth/me': {
    body: { data: { id: 'u1', name: 'A', email: 'a@b.test', role: 'admin' } },
  },
};
const covered = anEvent({ cover: '/api/events/e1/cover?v=5' });
const file = (name: string, type: string, size = 100) =>
  new File([new Uint8Array(size)], name, { type });

async function edit(event = anEvent(), routes: Parameters<typeof mockApi>[0] = {}) {
  signIn('admin');
  const calls = mockApi({
    ...admin,
    'GET /api/events/e1': { body: { data: event } },
    'PUT /api/events/e1/cover': { status: 204 },
    'DELETE /api/events/e1/cover': { status: 204 },
    ...routes,
  });
  const user = renderApp('/admin/events/e1/edit');
  await screen.findByRole('heading', { name: 'Edit event' });
  return { calls, user };
}

describe('managing an event’s cover', () => {
  it('adds one where there is none', async () => {
    const { calls, user } = await edit();
    expect(screen.queryByRole('button', { name: 'Remove cover' })).not.toBeInTheDocument();
    await user.upload(screen.getByLabelText('Add cover'), file('a.png', 'image/png'));
    await user.click(await screen.findByRole('button', { name: 'Save cover' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PUT')).toBe(true));
    expect(calls.find((c) => c.method === 'PUT')!.headers['Content-Type']).toBe('image/jpeg');
  });

  it('changes or removes an existing one', async () => {
    const { calls, user } = await edit(covered);
    expect(screen.getByRole('img', { name: 'Current cover' }).getAttribute('src')).toContain(
      '/api/events/e1/cover?v=5',
    );
    expect(screen.getByLabelText('Change cover')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove cover' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
  });

  it('can be chosen while creating an event, and is sent once the event exists', async () => {
    signIn('admin');
    const calls = mockApi({
      ...admin,
      'POST /api/events': { status: 201, body: { data: anEvent({ id: 'e9' }) } },
      'PUT /api/events/e9/cover': { status: 204 },
      'GET /api/admin/events': page([]),
    });
    const user = renderApp('/admin/events/new');
    await user.type(await screen.findByLabelText('Event name'), 'Rock Fest');
    await user.type(screen.getByLabelText('Event code'), 'ROCK-1');
    await user.type(screen.getByLabelText('Venue'), 'Arena');
    await user.type(screen.getByLabelText('Date and time'), '2031-05-01T19:30');
    await user.type(screen.getByLabelText('Ticket price (₹)'), '750');
    await user.type(screen.getByLabelText('Total seats'), '300');
    await user.upload(screen.getByLabelText('Add cover'), file('a.jpg', 'image/jpeg'));
    await user.click(await screen.findByRole('button', { name: 'Save cover' }));
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Create event' }));
    await waitFor(() => expect(calls.some((c) => c.path === '/api/events/e9/cover')).toBe(true));
  });

  it.each([
    ['a type it cannot show', file('a.gif', 'image/gif'), /jpeg, png or webp/i],
    ['a picture too big to work with', file('a.jpg', 'image/jpeg', 16_000_000), /15 MB/i],
  ])('refuses %s before sending anything', async (_what, chosen, message) => {
    const { calls } = await edit();
    const user = (await import('@testing-library/user-event')).default.setup({
      applyAccept: false,
    });
    await user.upload(screen.getByLabelText('Add cover'), chosen);
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
  });

  it('is what visitors see on the card', async () => {
    signIn();
    mockApi({ 'GET /api/events/search': page([covered]) });
    renderApp('/events');
    const card = await screen.findByRole('article');
    expect(card.querySelector('img')!.getAttribute('src')).toContain('/api/events/e1/cover?v=5');
  });
});

describe('searching the admin panel', () => {
  it('asks the server for matching events, from the first page', async () => {
    signIn('admin');
    const calls = mockApi({ ...admin, 'GET /api/admin/events': page([anEvent()]) });
    const user = renderApp('/admin');
    await screen.findByText('Jazz Night');
    await user.type(screen.getByRole('searchbox', { name: 'Search inventory' }), 'jazz');
    await waitFor(() =>
      expect(calls.at(-1)!.path).toBe('/api/admin/events?page=1&limit=20&q=jazz'),
    );
  });
});
