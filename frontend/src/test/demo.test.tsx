import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { sessionStore } from '../api/session-store';
import { anEvent, anOverview, mockApi, page, renderApp } from './utils';

const DEMO = 'GET /api/auth/demo';
const on = { [DEMO]: { body: { data: { available: true } } } };
const session = (role: 'customer' | 'admin') => ({
  accessToken: 'token',
  expiresAt: Math.floor(Date.now() / 1000) + 3600,
  user: { id: 'd1', name: `Demo ${role}`, email: 'demo@bookit.example', role, demo: true as const },
});
const open = (role: 'customer' | 'admin') => ({
  ...on,
  'POST /api/auth/demo': { body: { data: session(role) } },
  'GET /api/events/search': page([anEvent()]),
  'GET /api/admin/overview': anOverview(),
});
const CUSTOMER = { name: 'Try as a customer' };
const ADMIN = { name: 'Try as an admin' };

describe('trying a demo account', () => {
  it('opens the events as a customer in one click', async () => {
    const calls = mockApi(open('customer'));
    const user = renderApp('/login');
    await user.click(await screen.findByRole('button', CUSTOMER));
    expect(await screen.findByRole('article')).toHaveTextContent('Jazz Night');
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ role: 'customer' });
  });

  it('opens the portal as an admin, and says it is for looking only', async () => {
    const calls = mockApi(open('admin'));
    const user = renderApp('/login');
    await user.click(await screen.findByRole('button', ADMIN));
    expect(await screen.findByRole('navigation', { name: 'Admin sections' })).toBeInTheDocument();
    expect(screen.getByText(/demo admin/i)).toHaveTextContent(/changes are not saved/i);
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ role: 'admin' });
  });

  it('is not offered where there is none', async () => {
    const calls = mockApi({ [DEMO]: { body: { data: { available: false } } } });
    renderApp('/login');
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByRole('button', CUSTOMER)).not.toBeInTheDocument();
  });

  it('says so when it does not work', async () => {
    mockApi({
      ...on,
      'POST /api/auth/demo': {
        status: 429,
        body: { error: { code: 'RATE_LIMITED', message: 'Too many tries' } },
      },
    });
    const user = renderApp('/login');
    await user.click(await screen.findByRole('button', CUSTOMER));
    expect(await screen.findByText('Too many tries')).toBeInTheDocument();
  });

  it('has no account to change, only a way out', async () => {
    mockApi({});
    sessionStore.set(session('customer'));
    renderApp('/account');
    const main = within(await screen.findByRole('main'));
    expect(await main.findByText(/shared demo account/i)).toBeInTheDocument();
    expect(main.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(main.queryByRole('button', { name: 'Password' })).not.toBeInTheDocument();
  });
});
