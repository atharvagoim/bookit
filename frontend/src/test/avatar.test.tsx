import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { sessionStore } from '../api/session-store';
import type * as cropImage from '../lib/crop-image';
import { mockApi, renderApp, signIn } from './utils';

// jsdom cannot draw, so the drawing is replaced.
vi.mock('../lib/crop-image', async (original) => ({
  ...(await original<typeof cropImage>()),
  cropToFile: vi.fn(async () => new File(['cropped'], 'photo.jpg', { type: 'image/jpeg' })),
  loadPicture: vi.fn(async () => ({ url: 'blob:picked', width: 900, height: 600 })),
}));

const user = { id: 'u1', name: 'Priya', email: 't@example.test', role: 'customer' };

async function account(routes: Parameters<typeof mockApi>[0] = {}) {
  signIn();
  const calls = mockApi(routes);
  const ui = renderApp('/account');
  await screen.findByRole('heading', { level: 1, name: 'Account settings' });
  return { ui, calls, main: within(screen.getByRole('main')) };
}

describe('the account sections', () => {
  it('show only their titles until opened', async () => {
    const { ui, main } = await account();
    for (const title of ['Profile', 'Email', 'Password', 'Devices']) {
      expect(main.getByRole('button', { name: title })).toHaveAttribute('aria-expanded', 'false');
    }
    expect(main.queryByRole('textbox')).not.toBeInTheDocument();

    await ui.click(main.getByRole('button', { name: 'Profile' }));
    expect(main.getByRole('button', { name: 'Profile' })).toHaveAttribute('aria-expanded', 'true');
    expect(main.getByRole('textbox', { name: 'Name' })).toBeInTheDocument();

    await ui.click(main.getByRole('button', { name: 'Profile' }));
    expect(main.queryByRole('textbox')).not.toBeInTheDocument();
  });
});

describe('a profile photo', () => {
  it('is framed square, saved and then shown in the top bar', async () => {
    const { ui, calls, main } = await account({
      'PUT /api/auth/account/avatar': {
        body: { data: { user: { ...user, avatar: '/api/auth/account/avatar/u1?v=1' } } },
      },
    });
    await ui.click(main.getByRole('button', { name: 'Profile' }));
    const file = new File(['x'], 'me.png', { type: 'image/png' });
    await ui.upload(main.getByLabelText('Choose photo'), file);
    const crop = within(await screen.findByRole('dialog', { name: 'Crop profile photo' }));
    await ui.click(crop.getByRole('button', { name: 'Save photo' }));

    await waitFor(() => expect(sessionStore.get()!.user.avatar).toBeDefined());
    expect(calls.find((c) => c.method === 'PUT')!.path).toBe('/api/auth/account/avatar');
    const menu = screen.getByRole('button', { name: 'Account menu' });
    expect(menu.querySelector('img')!.getAttribute('src')).toContain('/avatar/u1?v=1');
  });

  it('can be taken away again', async () => {
    const { ui, calls, main } = await account({
      'DELETE /api/auth/account/avatar': { body: { data: { user } } },
    });
    sessionStore.set({
      ...sessionStore.get()!,
      user: { ...sessionStore.get()!.user, avatar: '/api/auth/account/avatar/u1?v=1' },
    });
    await ui.click(main.getByRole('button', { name: 'Profile' }));
    await ui.click(await main.findByRole('button', { name: 'Remove photo' }));
    await waitFor(() => expect(sessionStore.get()!.user.avatar).toBeUndefined());
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
  });
});
