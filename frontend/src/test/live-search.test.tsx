import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { aBooking, anEvent, mockApi, page, renderApp, signIn } from './utils';

const SEARCH = 'GET /api/events/search';
const MINE = 'GET /api/bookings/me';

const jazz = anEvent({ id: 'j1', name: 'Jazz Night', venue: 'Blue Room, Pune' });
const laughs = anEvent({ id: 'c1', name: 'Laugh Lab', category: 'comedy' });
const soldOut = anEvent({ id: 'c2', name: 'Full House', category: 'comedy', availableSeats: 0 });
const booked = aBooking({
  eventId: 'old',
  event: { ...aBooking().event, id: 'old', category: 'comedy' },
});

/** Answers the search by what was asked, like the server. */
const search = ({ path }: { path: string }) => {
  const query = new URL(path, 'http://x').searchParams;
  const name = query.get('name')?.toLowerCase();
  if (name) return page([jazz].filter((e) => e.name.toLowerCase().includes(name)));
  return page(query.get('category') === 'comedy' ? [soldOut, laughs] : [jazz]);
};

async function open(routes: Parameters<typeof mockApi>[0] = {}) {
  signIn();
  const calls = mockApi({ [SEARCH]: search, [MINE]: { body: { data: [] } }, ...routes });
  const user = renderApp('/credits');
  const box = screen.getByRole('searchbox', { name: 'Search events' });
  const panel = () => within(screen.getByRole('region', { name: 'Search suggestions' }));
  const searches = () =>
    calls
      .filter((c) => c.path.startsWith('/api/events/search'))
      .map((c) => new URL(c.path, 'http://x').searchParams);
  return { user, box, panel, searches };
}

describe('live search in the top bar', () => {
  it('shows matching events as you type, without pressing Enter', async () => {
    const { user, box, panel } = await open();
    await user.type(box, 'jaz');
    const link = await screen.findByRole('link', { name: /Jazz Night/ });
    expect(link).toHaveAttribute('href', '/events/j1');
    expect(panel().getByRole('link', { name: 'See all results for “jaz”' })).toHaveAttribute(
      'href',
      '/events?name=jaz',
    );
  });

  it('waits for typing to pause, so each letter is not a request', async () => {
    const { user, box, searches } = await open();
    await user.type(box, 'jazz n');
    await screen.findByRole('link', { name: /Jazz Night/ });
    expect(
      searches()
        .filter((q) => q.has('name'))
        .map((q) => q.get('name')),
    ).toEqual(['jazz n']);
  });

  it('searches within the chosen city', async () => {
    localStorage.setItem('bookit.city', 'Pune');
    const { user, box, searches } = await open();
    await user.type(box, 'jazz');
    await screen.findByRole('link', { name: /Jazz Night/ });
    expect(searches().at(-1)!.get('venue')).toBe('Pune');
  });

  it('says so when nothing matches', async () => {
    const { user, box, panel } = await open();
    await user.type(box, 'zzz');
    await waitFor(() => expect(panel().getByText('No events match “zzz”')).toBeInTheDocument());
  });

  it('moves through the suggestions with the arrow keys and closes with Escape', async () => {
    const { user, box } = await open();
    await user.type(box, 'jazz');
    const first = await screen.findByRole('link', { name: /Jazz Night/ });
    await user.keyboard('{ArrowDown}');
    expect(first).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(box).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Search suggestions' })).not.toBeInTheDocument();
  });

  it('closes after choosing a suggestion', async () => {
    const { user, box } = await open({ 'GET /api/events/j1': { body: { data: jazz } } });
    await user.type(box, 'jazz');
    await user.click(await screen.findByRole('link', { name: /Jazz Night/ }));
    expect(screen.queryByRole('region', { name: 'Search suggestions' })).not.toBeInTheDocument();
  });

  it('offers nothing to visitors who are not signed in', async () => {
    const calls = mockApi({});
    const user = renderApp('/credits');
    await user.type(screen.getByRole('searchbox', { name: 'Search events' }), 'jazz');
    expect(screen.queryByRole('region', { name: 'Search suggestions' })).not.toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });
});

describe('recommendations in the search box', () => {
  it('suggests upcoming events before anything is typed', async () => {
    const { user, box, panel } = await open();
    await user.click(box);
    expect(await screen.findByRole('link', { name: /Jazz Night/ })).toBeInTheDocument();
    expect(panel().getByRole('heading', { name: 'Coming up' })).toBeInTheDocument();
  });

  it('follows what the visitor books, leaving out sold-out events', async () => {
    const { user, box, panel } = await open({ [MINE]: { body: { data: [booked] } } });
    await user.click(box);
    expect(await screen.findByRole('link', { name: /Laugh Lab/ })).toBeInTheDocument();
    expect(panel().getByRole('heading', { name: 'Because you book Comedy' })).toBeInTheDocument();
    expect(panel().queryByRole('link', { name: /Full House/ })).not.toBeInTheDocument();
  });
});
