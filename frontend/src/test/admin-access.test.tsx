import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { sessionStore } from '../api/session-store';
import { aBooking, anOverview, mockApi, page, renderApp, signIn } from './utils';

const me = 'GET /api/auth/me';
const user = (role: 'customer' | 'admin') => ({
  body: { data: { id: 'u1', name: 'Test', email: 't@example.test', role } },
});
const adminEvents = { 'GET /api/admin/overview': anOverview() };

describe('admin access', () => {
  it('lets an admin straight in without asking the server again', async () => {
    signIn('admin');
    const calls = mockApi(adminEvents);
    renderApp('/admin');
    expect(await screen.findByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/api/auth/me')).toBe(false);
  });

  it('explains why a customer cannot open the admin area instead of redirecting', async () => {
    signIn('customer');
    mockApi({ [me]: user('customer') });
    renderApp('/admin');

    expect(
      await screen.findByRole('heading', { name: 'Admin access required' }),
    ).toBeInTheDocument();
    expect(screen.getByText('t@example.test', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText(/does not have the admin role/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to events' })).toHaveAttribute('href', '/events');
    expect(screen.queryByRole('heading', { level: 1, name: 'Overview' })).not.toBeInTheDocument();
  });

  it('tells the project owner how admin access is granted', async () => {
    signIn('customer');
    mockApi({ [me]: user('customer') });
    renderApp('/admin');
    expect(await screen.findByText(/make-admin/)).toBeInTheDocument();
  });

  it('notices a promotion made after sign-in and lets the user in', async () => {
    signIn('customer'); // the tab still holds the role from sign-in time
    mockApi({ [me]: user('admin'), ...adminEvents });
    const ui = renderApp('/admin');

    expect(await screen.findByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
    expect(sessionStore.get()?.user.role).toBe('admin');
    await ui.click(screen.getByRole('button', { name: 'Account menu' }));
    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument();
  });

  it('checks again on request and gets in once the account has been promoted', async () => {
    signIn('customer');
    let role: 'customer' | 'admin' = 'customer';
    mockApi({ [me]: () => user(role), ...adminEvents });
    const ui = renderApp('/admin');
    await screen.findByRole('heading', { name: 'Admin access required' });

    role = 'admin';
    await ui.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
  });

  it('says so, and offers a retry, when the server cannot be asked', async () => {
    signIn('customer');
    mockApi({
      [me]: {
        status: 500,
        body: { error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side' } },
      },
    });
    renderApp('/admin');
    expect(await screen.findByText(/could not check your access/i)).toBeInTheDocument();
    expect(screen.getByText('Something went wrong on our side')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeInTheDocument();
  });

  it.each(['/admin/bookings', '/admin/analytics', '/admin/insights', '/admin/events/new'])(
    'protects %s the same way',
    async (path) => {
      signIn('customer');
      mockApi({ [me]: user('customer'), 'GET /api/admin/bookings': page([aBooking()]) });
      renderApp(path);
      expect(
        await screen.findByRole('heading', { name: 'Admin access required' }),
      ).toBeInTheDocument();
    },
  );

  it('still sends visitors who are signed out to sign in', async () => {
    mockApi({});
    renderApp('/admin');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });
});
