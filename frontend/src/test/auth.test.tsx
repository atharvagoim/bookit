import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { sessionStore } from '../api/session-store';
import { mockApi, page, renderApp, signIn } from './utils';

const session = {
  accessToken: 'abc',
  expiresAt: Math.floor(Date.now() / 1000) + 3600,
  user: { id: 'u1', name: 'Priya', email: 'p@example.test', role: 'customer' },
};

describe('registration', () => {
  it('validates before calling the API', async () => {
    const calls = mockApi({});
    const user = renderApp('/register');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Enter your name')).toBeInTheDocument();
    expect(screen.getByText('Use at least 8 characters')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it.each([
    ['12', 'You must be 13 or older'],
    ['200', 'Enter your age'],
  ])('refuses the age %s', async (age, message) => {
    const calls = mockApi({});
    const user = renderApp('/register');
    await user.type(screen.getByLabelText('Age'), age);
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('needs the policies ticked, and sends the age', async () => {
    const calls = mockApi({
      'POST /api/auth/register': {
        status: 201,
        body: { data: { requiresEmailConfirmation: true } },
      },
    });
    const user = renderApp('/register');
    await user.type(screen.getByLabelText('Full name'), 'Priya');
    await user.type(screen.getByLabelText('Email'), 'p@example.test');
    await user.type(screen.getByLabelText('Password'), 'long-enough');
    await user.type(screen.getByLabelText('Age'), '27');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Tick the box to agree')).toBeInTheDocument();
    expect(calls).toHaveLength(0);

    await user.click(screen.getByRole('checkbox', { name: /I agree/ }));
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    await screen.findByRole('heading', { name: 'Check your email' });
    expect(calls[0]!.body).toEqual({
      name: 'Priya',
      email: 'p@example.test',
      password: 'long-enough',
      age: 27,
    });
  });

  it('creates an account and opens the events page', async () => {
    mockApi({
      'POST /api/auth/register': {
        status: 201,
        body: { data: { requiresEmailConfirmation: false, ...session } },
      },
      'GET /api/events/search': page([]),
    });
    const user = renderApp('/register');
    await user.type(screen.getByLabelText('Full name'), 'Priya');
    await user.type(screen.getByLabelText('Email'), 'p@example.test');
    await user.type(screen.getByLabelText('Password'), 'long-enough');
    await user.type(screen.getByLabelText('Age'), '27');
    await user.click(screen.getByRole('checkbox', { name: /I agree/ }));
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
  });

  it('asks the user to confirm their email when required', async () => {
    mockApi({
      'POST /api/auth/register': {
        status: 201,
        body: { data: { requiresEmailConfirmation: true } },
      },
    });
    const user = renderApp('/register');
    await user.type(screen.getByLabelText('Full name'), 'Priya');
    await user.type(screen.getByLabelText('Email'), 'p@example.test');
    await user.type(screen.getByLabelText('Password'), 'long-enough');
    await user.type(screen.getByLabelText('Age'), '27');
    await user.click(screen.getByRole('checkbox', { name: /I agree/ }));
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
  });
});

describe('login', () => {
  async function submit() {
    const user = renderApp('/bookings');
    await user.type(screen.getByLabelText('Email'), 'p@example.test');
    await user.type(screen.getByLabelText('Password'), 'secret-pass');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
  }

  it('returns to the page that required sign-in', async () => {
    mockApi({
      'POST /api/auth/login': { body: { data: session } },
      'GET /api/bookings/me': { body: { data: [] } },
    });
    await submit();
    expect(await screen.findByRole('heading', { name: 'My bookings' })).toBeInTheDocument();
  });

  it('shows the server error', async () => {
    mockApi({
      'POST /api/auth/login': {
        status: 401,
        body: { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } },
      },
    });
    await submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });
});

describe('session', () => {
  it('signs out when the API rejects the token', async () => {
    signIn();
    mockApi({
      'GET /api/bookings/me': {
        status: 401,
        body: { error: { code: 'TOKEN_EXPIRED', message: 'Expired' } },
      },
    });
    renderApp('/bookings');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(sessionStore.get()).toBeNull();
  });

  it('keeps customers out of the admin area', async () => {
    signIn('customer');
    mockApi({
      'GET /api/auth/me': {
        body: { data: { id: 'u1', name: 'Test', email: 't@example.test', role: 'customer' } },
      },
    });
    renderApp('/admin');
    expect(
      await screen.findByRole('heading', { name: 'Admin access required' }),
    ).toBeInTheDocument();
  });
});
