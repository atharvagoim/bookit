import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { sessionStore } from '../api/session-store';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const REFRESH = 'POST /api/auth/refresh';
const SEARCH = 'GET /api/events/search';
const MARKER = 'bookit.signedIn';

const inSeconds = (seconds: number) => Math.floor(Date.now() / 1000) + seconds;
const user = { id: 'u1', name: 'Priya', email: 'p@example.test', role: 'customer' };
const renewed = { body: { data: { accessToken: 'new', expiresAt: inSeconds(3600), user } } };
const ended = {
  status: 401,
  body: { error: { code: 'SESSION_EXPIRED', message: 'Your session has ended. Sign in again' } },
};
const events = { [SEARCH]: page([anEvent()]) };
const refreshes = (calls: { path: string }[]) =>
  calls.filter((c) => c.path === '/api/auth/refresh').length;

/** As after signing in: the marker says a refresh cookie exists. */
function remembered(expiresIn: number) {
  sessionStore.set({ accessToken: 'old', expiresAt: inSeconds(expiresIn), user: user as never });
  sessionStore.remember();
}

describe('staying signed in', () => {
  it('remembers a sign-in made with the form', async () => {
    mockApi({
      'POST /api/auth/login': renewed,
      'GET /api/events': page([]),
      ...events,
    });
    const actions = renderApp('/login');
    await actions.type(screen.getByLabelText('Email'), 'p@example.test');
    await actions.type(screen.getByLabelText('Password'), 'long-enough');
    await actions.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(localStorage.getItem(MARKER)).toBe('1'));
  });

  it('restores the session in a new tab instead of asking to sign in', async () => {
    localStorage.setItem(MARKER, '1');
    const calls = mockApi({ [REFRESH]: renewed, ...events });
    renderApp('/events');
    expect(await screen.findByText('Jazz Night')).toBeInTheDocument();
    expect(refreshes(calls)).toBe(1);
  });

  it('asks to sign in once the session has really ended', async () => {
    localStorage.setItem(MARKER, '1');
    mockApi({ [REFRESH]: ended });
    renderApp('/bookings');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(localStorage.getItem(MARKER)).toBeNull();
  });

  it('does not try to renew for someone who never signed in', async () => {
    const calls = mockApi({});
    renderApp('/bookings');
    await screen.findByRole('heading', { name: 'Sign in' });
    expect(refreshes(calls)).toBe(0);
  });

  it('renews a token that is about to expire before using it', async () => {
    remembered(20);
    const calls = mockApi({ [REFRESH]: renewed, ...events });
    renderApp('/events');
    await screen.findByText('Jazz Night');
    expect(calls[0]!.path).toBe('/api/auth/refresh');
    expect(sessionStore.get()!.accessToken).toBe('new');
  });

  it('renews and repeats a request the server rejects, without signing out', async () => {
    remembered(3600);
    let searches = 0;
    const calls = mockApi({
      [REFRESH]: renewed,
      [SEARCH]: () => (searches++ === 0 ? ended : page([anEvent()])),
    });
    renderApp('/events');
    expect(await screen.findByText('Jazz Night')).toBeInTheDocument();
    expect(refreshes(calls)).toBe(1);
    expect(sessionStore.get()).not.toBeNull();
  });

  it('keeps the sign-in when the server cannot be reached', async () => {
    localStorage.setItem(MARKER, '1');
    mockApi({
      [REFRESH]: { status: 502, body: { error: { code: 'AUTH_PROVIDER_ERROR', message: 'x' } } },
    });
    renderApp('/bookings');
    await screen.findByRole('heading', { name: 'Sign in' });
    expect(localStorage.getItem(MARKER)).toBe('1');
  });

  it('ends the session on the server when signing out', async () => {
    remembered(3600);
    const calls = mockApi({
      'POST /api/auth/logout': { status: 204 },
      'GET /api/events': page([]),
      ...events,
    });
    const actions = renderApp('/events');
    await actions.click(await screen.findByRole('button', { name: 'Account menu' }));
    await actions.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(calls.some((c) => c.path === '/api/auth/logout')).toBe(true));
    expect(localStorage.getItem(MARKER)).toBeNull();
  });

  it('signs this tab out when another tab signs out', async () => {
    signIn();
    mockApi(events);
    renderApp('/events');
    await screen.findByText('Jazz Night');
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: MARKER, newValue: null }));
    });
    // Still looking at the events, now as a guest.
    expect(await screen.findByRole('link', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Account menu' })).not.toBeInTheDocument();
  });
});
