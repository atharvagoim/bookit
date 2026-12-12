import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const search = 'GET /api/events/search';

async function open(path = '/events') {
  signIn();
  const calls = mockApi({ [search]: page([anEvent()]) });
  const user = renderApp(path);
  await screen.findByText('Jazz Night');
  const lastQuery = () => {
    const searches = calls.filter((c) => c.path.startsWith('/api/events/search'));
    return Object.fromEntries(new URLSearchParams(searches.at(-1)!.path.split('?')[1]));
  };
  return { user, lastQuery };
}
const toggle = () => screen.getByRole('button', { name: /^Sort by/ });

describe('sorting the events list', () => {
  it('starts on soonest first and asks for no particular order', async () => {
    const { lastQuery } = await open();
    expect(toggle()).toHaveTextContent('Soonest first');
    expect(lastQuery()).not.toHaveProperty('sort');
  });

  it('asks the server for the chosen order, keeping filters and returning to page one', async () => {
    const { user, lastQuery } = await open('/events?category=comedy&page=2');
    await user.click(toggle());
    const menu = within(screen.getByRole('list', { name: 'Sort orders' }));
    expect(menu.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Soonest first',
      'Latest first',
      'Price: low to high',
      'Price: high to low',
    ]);
    await user.click(menu.getByRole('button', { name: 'Price: low to high' }));
    await screen.findByText('Jazz Night');
    expect(lastQuery()).toEqual({ category: 'comedy', sort: 'price_asc', page: '1' });
    expect(toggle()).toHaveTextContent('Price: low to high');
    expect(screen.queryByRole('list', { name: 'Sort orders' })).not.toBeInTheDocument();
  });

  it('keeps the order when a filter changes', async () => {
    const { user, lastQuery } = await open('/events?sort=price_desc');
    const side = within(screen.getByRole('complementary', { name: 'Filters' }));
    await user.click(side.getByRole('button', { name: 'Comedy' }));
    await screen.findByText('Jazz Night');
    expect(lastQuery()).toEqual({ category: 'comedy', sort: 'price_desc', page: '1' });
  });

  it('shows neither headline nor filters title, but keeps the headline for screen readers', async () => {
    await open();
    expect(screen.getByRole('heading', { level: 1, name: 'Upcoming events' }).className).toContain(
      'sr-only',
    );
    const side = within(screen.getByRole('complementary', { name: 'Filters' }));
    expect(side.queryByText('Filters')).not.toBeInTheDocument();
  });
});
