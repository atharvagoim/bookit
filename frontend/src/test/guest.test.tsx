import { cleanup, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn as signInAs } from './utils';

const PUBLIC = '/api/public/events';
const session = {
  accessToken: 'token',
  expiresAt: Math.floor(Date.now() / 1000) + 3600,
  user: { id: 'u1', name: 'Priya', email: 'p@example.test', role: 'customer' },
};
const signedIn = {
  'POST /api/auth/login': { body: { data: session } },
  'GET /api/payments/config': { body: { data: { provider: 'mock' } } },
};
type User = ReturnType<typeof renderApp>;

async function signIn(user: User) {
  expect(await screen.findByText(/what you chose is kept/i)).toBeInTheDocument();
  await user.type(screen.getByLabelText('Email'), 'p@example.test');
  await user.type(screen.getByLabelText('Password'), 'secret-pass');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

describe('looking round without an account', () => {
  const pick = anEvent({ id: 'p1', name: 'Picked One' });
  const picks = { body: { data: { basis: 'random', events: [pick] } } };
  const banner = { id: 'b1', image: null, event: anEvent({ id: 'e9', name: 'On the banner' }) };
  const homeData = (at: string) => ({
    [`GET ${at}/events`]: page([anEvent()]),
    [`GET ${at}/banners`]: { body: { data: [banner] } },
    [`GET ${at}/recommendations`]: picks,
  });

  it('shows the same home page as everyone else, using only what is public', async () => {
    const shown = async () => {
      renderApp('/');
      await screen.findByRole('region', { name: 'Our recommendations' });
      await screen.findByText('On the banner');
      const { innerHTML } = screen.getByRole('main');
      cleanup();
      // Generated ids count up from one rendering to the next.
      return innerHTML.replace(/_r_\w+_/g, '');
    };
    const calls = mockApi(homeData('/api/public'));
    const asGuest = await shown();
    expect(calls.every((c) => c.path.startsWith('/api/public/'))).toBe(true);

    signInAs();
    mockApi(homeData('/api'));
    expect(await shown()).toBe(asGuest);
  });

  it('lists, filters and opens events', async () => {
    const calls = mockApi({
      [`GET ${PUBLIC}/search`]: page([anEvent()]),
      [`GET ${PUBLIC}/e1`]: { body: { data: anEvent() } },
    });
    const user = renderApp('/events?category=concert');
    expect(await screen.findByRole('article')).toBeInTheDocument();
    expect(calls[0]!.path).toContain('category=concert');
    await user.click(within(screen.getByRole('article')).getByRole('link'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Jazz Night' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument();
  });

  it('still asks for an account where one is needed', async () => {
    mockApi({});
    renderApp('/bookings');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });
});

describe('booking as a guest', () => {
  it('asks to sign in only then, and comes back with the number of tickets kept', async () => {
    const calls = mockApi({
      ...signedIn,
      [`GET ${PUBLIC}/e1`]: { body: { data: anEvent() } },
      'GET /api/events/e1': { body: { data: anEvent() } },
    });
    const user = renderApp('/events/e1');
    await user.click(await screen.findByRole('button', { name: 'One ticket more' }));
    await user.click(screen.getByRole('button', { name: 'Sign in to book' }));
    expect(calls.some((c) => c.method === 'POST')).toBe(false);

    await signIn(user);
    expect(await screen.findByRole('button', { name: 'Confirm booking' })).toBeInTheDocument();
    expect(screen.getByLabelText('Number of tickets')).toHaveValue(2);
  });

  it('keeps the seats picked for a film', async () => {
    const film = anEvent({ category: 'theatre' });
    const seats = { body: { data: { rows: [{ label: 'A', seats: 12 }], taken: ['A1'] } } };
    mockApi({
      ...signedIn,
      [`GET ${PUBLIC}/e1`]: { body: { data: film } },
      [`GET ${PUBLIC}/e1/seats`]: seats,
      'GET /api/events/e1': { body: { data: film } },
      'GET /api/events/e1/seats': seats,
    });
    const user = renderApp('/events/e1');
    await user.click(await screen.findByRole('button', { name: 'Seat A4' }));
    await user.click(screen.getByRole('button', { name: 'Seat A5' }));
    await user.click(screen.getByRole('button', { name: 'Sign in to book' }));
    await signIn(user);
    expect(await screen.findByRole('button', { name: 'Book seats' })).toBeEnabled();
    expect(screen.getByRole('status', { name: 'Chosen seats' })).toHaveTextContent('A4, A5');
  });

  it('keeps the stand chosen for a match', async () => {
    const match = anEvent({ category: 'sports', name: 'City Football Derby' });
    const stands = {
      body: {
        data: {
          ground: 'football',
          stands: [
            { code: 'EAST', name: 'East Stand', price: '300.00', capacity: 50, available: 40 },
          ],
        },
      },
    };
    mockApi({
      ...signedIn,
      [`GET ${PUBLIC}/e1`]: { body: { data: match } },
      [`GET ${PUBLIC}/e1/stands`]: stands,
      'GET /api/events/e1': { body: { data: match } },
      'GET /api/events/e1/stands': stands,
    });
    const user = renderApp('/events/e1');
    const list = within(await screen.findByRole('group', { name: 'Select a stand' }));
    await user.click(list.getByRole('button', { name: /East Stand/ }));
    await user.click(screen.getByRole('button', { name: 'Sign in to book' }));
    await signIn(user);
    expect(await screen.findByRole('button', { name: 'Book tickets' })).toBeEnabled();
  });

  it('keeps it through making a new account too', async () => {
    mockApi({
      'POST /api/auth/register': {
        status: 201,
        body: { data: { requiresEmailConfirmation: false, ...session } },
      },
      'GET /api/payments/config': signedIn['GET /api/payments/config'],
      [`GET ${PUBLIC}/e1`]: { body: { data: anEvent() } },
      'GET /api/events/e1': { body: { data: anEvent() } },
    });
    const user = renderApp('/events/e1');
    await user.click(await screen.findByRole('button', { name: 'One ticket more' }));
    await user.click(screen.getByRole('button', { name: 'Sign in to book' }));
    await user.click(await screen.findByRole('link', { name: 'Create an account' }));
    await user.type(await screen.findByLabelText('Full name'), 'Priya');
    await user.type(screen.getByLabelText('Email'), 'p@example.test');
    await user.type(screen.getByLabelText('Password'), 'long-enough');
    await user.type(screen.getByLabelText('Age'), '27');
    await user.click(screen.getByRole('checkbox', { name: /I agree/ }));
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByLabelText('Number of tickets')).toHaveValue(2);
  });
});
