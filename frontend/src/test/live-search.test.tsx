import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const SEARCH = 'GET /api/events/search';

const jazz = anEvent({ id: 'j1', name: 'Jazz Night', venue: 'Blue Room, Pune' });

/** Answers the search by what was asked, like the server. */
const search = ({ path }: { path: string }) => {
  const name = new URL(path, 'http://x').searchParams.get('name')?.toLowerCase() ?? '';
  return page([jazz].filter((e) => e.name.toLowerCase().includes(name)));
};

async function open(routes: Parameters<typeof mockApi>[0] = {}) {
  signIn();
  const calls = mockApi({ [SEARCH]: search, ...routes });
  const user = renderApp('/credits');
  const box = screen.getByRole('searchbox', { name: 'Search events' });
  const list = () => screen.queryByRole('region', { name: 'Search suggestions' });
  const searches = () =>
    calls
      .filter((c) => c.path.startsWith('/api/events/search'))
      .map((c) => new URL(c.path, 'http://x').searchParams);
  return { user, box, list, searches, calls };
}

describe('live search in the top bar', () => {
  it('shows matching events as you type, without pressing Enter', async () => {
    const { user, box, list } = await open();
    await user.type(box, 'jaz');
    // On a busy machine the answer for "ja" can show first, or all of it can be slow, so wait
    // generously for the one for "jaz".
    const all = await screen.findByRole(
      'link',
      { name: 'See all results for “jaz”' },
      { timeout: 15_000 },
    );
    expect(all).toHaveAttribute('href', '/events?name=jaz');
    const link = within(list()!).getByRole('link', { name: /Jazz Night/ });
    expect(link).toHaveAttribute('href', '/events/j1');
    // The small cover keeps the 2:3 shape of the others.
    expect(link.querySelector('img')!.className).toContain('h-12 w-8');
  });

  it('suggests nothing until something is typed', async () => {
    const { user, box, list, calls } = await open();
    await user.click(box);
    await user.type(box, 'j');
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(list()).not.toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('shows nothing while waiting, never a loading message', async () => {
    const { user, box, list } = await open();
    await user.type(box, 'jazz');
    // Typed but not yet answered: the pause and the request are still ahead.
    expect(list()).not.toBeInTheDocument();
    expect(screen.queryByText(/searching/i)).not.toBeInTheDocument();
    await screen.findByRole('link', { name: /Jazz Night/ });
  });

  it('goes away when the search box is left, by click or by Tab', async () => {
    const { user, box, list } = await open();
    await user.type(box, 'jazz');
    await screen.findByRole('link', { name: /Jazz Night/ });
    await user.click(screen.getByRole('heading', { level: 1 }));
    expect(list()).not.toBeInTheDocument();

    await user.click(box);
    expect(list()).toBeInTheDocument();
    // Past the two suggestion links and out of the search altogether.
    await user.tab();
    await user.tab();
    await user.tab();
    await waitFor(() => expect(list()).not.toBeInTheDocument());
  });

  it('waits for typing to pause, so each letter is not a request', async () => {
    const { user, box, searches } = await open();
    await user.type(box, 'jazz n');
    await screen.findByRole('link', { name: /Jazz Night/ });
    expect(searches().map((q) => q.get('name'))).toEqual(['jazz n']);
  });

  it('searches within the chosen city', async () => {
    localStorage.setItem('bookit.city', 'Pune');
    const { user, box, searches } = await open();
    await user.type(box, 'jazz');
    await screen.findByRole('link', { name: /Jazz Night/ });
    expect(searches().at(-1)!.get('venue')).toBe('Pune');
  });

  it('says so once it is known that nothing matches', async () => {
    const { user, box } = await open();
    await user.type(box, 'zzz');
    expect(await screen.findByText('No events match “zzz”')).toBeInTheDocument();
  });

  it('moves through the suggestions with the arrow keys and closes with Escape', async () => {
    const { user, box, list } = await open();
    await user.type(box, 'jazz');
    const first = await screen.findByRole('link', { name: /Jazz Night/ });
    await user.keyboard('{ArrowDown}');
    expect(first).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(box).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(list()).not.toBeInTheDocument();
  });

  it('closes after choosing a suggestion', async () => {
    const { user, box, list } = await open({ 'GET /api/events/j1': { body: { data: jazz } } });
    await user.type(box, 'jazz');
    await user.click(await screen.findByRole('link', { name: /Jazz Night/ }));
    expect(list()).not.toBeInTheDocument();
  });

  it('offers nothing to visitors who are not signed in', async () => {
    const calls = mockApi({});
    const user = renderApp('/credits');
    await user.type(screen.getByRole('searchbox', { name: 'Search events' }), 'jazz');
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(screen.queryByRole('region', { name: 'Search suggestions' })).not.toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });
});
