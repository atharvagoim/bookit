import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const header = () => within(screen.getByRole('banner'));
const extras = () => [
  header().queryByRole('navigation', { name: 'Browse' }),
  header().queryByRole('searchbox'),
  header().queryByRole('button', { name: /^City: / }),
];
const routes = {
  'GET /api/events/search': page([anEvent()]),
  'GET /api/events/e1': { body: { data: anEvent() } },
  'GET /api/admin/events': page([]),
  'GET /api/auth/me': {
    body: { data: { id: 'u1', name: 'A', email: 'a@b.test', role: 'admin' } },
  },
};

describe('a slim header where browsing is not the point', () => {
  it.each(['/login', '/register'])('keeps only the logo and sign-in links on %s', (path) => {
    mockApi({});
    renderApp(path);
    expect(extras()).toEqual([null, null, null]);
    expect(header().getByRole('link', { name: 'Bookit home' })).toBeInTheDocument();
  });

  it.each(['/admin', '/admin/events/new'])(
    'keeps only the logo and account menu on %s',
    async (path) => {
      signIn('admin');
      mockApi(routes);
      renderApp(path);
      await screen.findAllByRole('heading');
      expect(extras()).toEqual([null, null, null]);
      expect(header().getByRole('link', { name: 'Bookit home' })).toBeInTheDocument();
      expect(header().getByRole('button', { name: 'Account menu' })).toBeInTheDocument();
    },
  );

  it('has no top bar at all on a booking page', async () => {
    signIn();
    mockApi(routes);
    renderApp('/events/e1');
    await screen.findByRole('list', { name: 'Booking steps' });
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    // The way back is still there.
    expect(screen.getByRole('link', { name: 'Back' })).toBeInTheDocument();
  });

  it('keeps everything on the events list', async () => {
    signIn();
    mockApi(routes);
    renderApp('/events');
    await screen.findByText('Jazz Night');
    for (const item of extras()) expect(item).toBeInTheDocument();
  });
});
