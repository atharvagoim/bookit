import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { sessionStore } from '../api/session-store';
import { initTheme } from '../lib/theme';
import { mockApi, renderApp, signIn } from './utils';

afterEach(() => delete document.documentElement.dataset.theme);

async function menu() {
  signIn();
  mockApi({ 'GET /api/bookings/me': { body: { data: [] } } });
  const user = renderApp('/bookings');
  await user.click(await screen.findByRole('button', { name: 'Account menu' }));
  return user;
}

describe('the account menu', () => {
  it('leads with the account page instead of your name', async () => {
    await menu();
    expect(screen.getByRole('link', { name: 'Account settings' })).toHaveAttribute(
      'href',
      '/account',
    );
    expect(screen.queryByText(sessionStore.get()!.user.email)).not.toBeInTheDocument();
  });

  it('turns dark mode on and off, and remembers it', async () => {
    const user = await menu();
    const toggle = screen.getByRole('switch', { name: 'Dark mode' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(document.documentElement.dataset.theme).toBe('dark');

    // A later visit starts the way it was left.
    delete document.documentElement.dataset.theme;
    initTheme();
    expect(document.documentElement.dataset.theme).toBe('dark');

    await user.click(toggle);
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});

async function account(routes: Parameters<typeof mockApi>[0] = {}) {
  signIn();
  const calls = mockApi(routes);
  const user = renderApp('/account');
  await screen.findByRole('heading', { level: 1, name: 'Account settings' });
  // Sections are closed until their title is pressed.
  for (const name of ['Profile', 'Email', 'Password', 'Devices']) {
    await user.click(screen.getByRole('button', { name }));
  }
  const section = (name: string) => within(screen.getByRole('region', { name }));
  return { user, calls, section };
}

const session = (email = 'new@example.test') => ({
  accessToken: 'fresh',
  expiresAt: Math.floor(Date.now() / 1000) + 3600,
  user: { id: 'u1', name: 'Priya', email, role: 'customer' },
});

describe('the account page', () => {
  it('saves a new name', async () => {
    const { user, calls, section } = await account({
      'PUT /api/auth/account/name': {
        body: { data: { user: { ...session().user, name: 'Priya Rao' } } },
      },
    });
    const profile = section('Profile');
    const name = profile.getByLabelText('Name');
    await user.clear(name);
    await user.type(name, 'Priya Rao');
    await user.click(profile.getByRole('button', { name: 'Save name' }));
    expect(await profile.findByRole('status')).toHaveTextContent('Name saved');
    expect(calls.find((c) => c.method === 'PUT')!.body).toEqual({ name: 'Priya Rao' });
    expect(sessionStore.get()!.user.name).toBe('Priya Rao');
  });

  it('changes the email, saying so when it still has to be confirmed', async () => {
    const { user, section } = await account({
      'PUT /api/auth/account/email': {
        body: { data: { ...session('priya@example.test'), pending: true } },
      },
    });
    const email = section('Email');
    await user.type(email.getByLabelText('New email'), 'new@example.test');
    await user.type(email.getByLabelText('Your password'), 'password-123');
    await user.click(email.getByRole('button', { name: 'Change email' }));
    expect(await email.findByRole('status')).toHaveTextContent(
      'Check your inbox at new@example.test',
    );
  });

  it('shows why a password was not changed', async () => {
    const { user, section } = await account({
      'PUT /api/auth/account/password': {
        status: 400,
        body: { error: { code: 'WRONG_PASSWORD', message: 'That is not your current password' } },
      },
    });
    const password = section('Password');
    await user.type(password.getByLabelText('Current password'), 'nope-nope');
    await user.type(password.getByLabelText('New password'), 'another-password');
    await user.click(password.getByRole('button', { name: 'Change password' }));
    expect(await password.findByRole('alert')).toHaveTextContent(
      'That is not your current password',
    );
    expect(sessionStore.get()).not.toBeNull();
  });

  it('signs out of every device', async () => {
    const { user, calls, section } = await account({
      'POST /api/auth/account/sign-out-everywhere': { status: 204 },
    });
    await user.click(section('Devices').getByRole('button', { name: 'Sign out of all devices' }));
    await screen.findByRole('heading', { name: 'Sign in' });
    expect(calls.some((c) => c.path === '/api/auth/account/sign-out-everywhere')).toBe(true);
    expect(sessionStore.get()).toBeNull();
  });
});

describe('signing out', () => {
  it('is in red in the account menu', async () => {
    await menu();
    expect(screen.getByRole('button', { name: 'Sign out' }).className).toContain('text-flame-dark');
  });

  it('has a red button of its own on the account page', async () => {
    const { user } = await account({ 'POST /api/auth/logout': { status: 204 } });
    const out = within(screen.getByRole('main')).getByRole('button', { name: 'Sign out' });
    expect(out.className).toContain('btn-danger');
    await user.click(out);
    await waitFor(() => expect(sessionStore.get()).toBeNull());
    expect(sessionStore.get()).toBeNull();
  });
});
