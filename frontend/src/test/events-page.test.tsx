import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const search = 'GET /api/events/search';
const found = { [search]: page([anEvent()]) };
const lastQuery = (calls: { path: string }[]) =>
  Object.fromEntries(
    new URLSearchParams(
      calls
        .filter((c) => c.path.startsWith('/api/events/search'))
        .at(-1)!
        .path.split('?')[1],
    ),
  );
const heading = () => screen.findByRole('heading', { name: 'Upcoming events' });

describe('one search, in the top bar', () => {
  it('has no search or filter panels on the events page', async () => {
    signIn();
    mockApi(found);
    renderApp('/events');
    await screen.findByText('Jazz Night');

    expect(screen.getAllByRole('search')).toHaveLength(1);
    expect(screen.getByRole('search', { name: 'Site search' })).toBeInTheDocument();
    for (const label of [
      'Ask in plain English',
      'Event name',
      'Venue',
      'From date',
      'Max price (₹)',
    ]) {
      expect(screen.queryByLabelText(label)).not.toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: 'Ask AI' })).not.toBeInTheDocument();
  });

  it('has no second search on the home page, signed in or out', async () => {
    mockApi({});
    renderApp('/');
    expect(screen.queryByRole('search', { name: 'Find events' })).not.toBeInTheDocument();
  });

  it('has no second search on the signed-in home page either', async () => {
    signIn();
    mockApi({ 'GET /api/events': page([anEvent()]) });
    renderApp('/');
    await screen.findByRole('heading', { name: 'Coming soon' });
    expect(screen.queryByRole('search', { name: 'Find events' })).not.toBeInTheDocument();
  });

  it('still sends the filters in the address to the search', async () => {
    signIn();
    const calls = mockApi(found);
    renderApp('/events?name=jazz&category=concert&venue=Pune&maxPrice=900');
    await screen.findByText('Jazz Night');
    expect(lastQuery(calls)).toMatchObject({
      name: 'jazz',
      category: 'concert',
      venue: 'Pune',
      maxPrice: '900',
    });
  });

  it('says what is being filtered', async () => {
    signIn();
    mockApi(found);
    renderApp('/events?name=jazz&category=concert&venue=Pune');
    await heading();
    const summary = screen.getByRole('status', { name: 'Filters in use' });
    expect(summary).toHaveTextContent('Concert');
    expect(summary).toHaveTextContent('Pune');
    expect(summary).toHaveTextContent('“jazz”');
  });

  it('says nothing about filters when there are none', async () => {
    signIn();
    mockApi(found);
    renderApp('/events');
    await screen.findByText('Jazz Night');
    expect(screen.queryByRole('status', { name: 'Filters in use' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show all events' })).not.toBeInTheDocument();
  });

  it('clears every filter, including the remembered city, with Show all events', async () => {
    localStorage.setItem('bookit.city', 'Pune');
    signIn();
    const calls = mockApi(found);
    const user = renderApp('/events?category=concert&venue=Pune');
    await screen.findByText('Jazz Night');

    await user.click(screen.getByRole('button', { name: 'Show all events' }));

    await screen.findByText('Jazz Night');
    expect(lastQuery(calls)).toEqual({ page: '1' });
    expect(
      within(screen.getByRole('banner')).getByRole('button', { name: 'City: All cities' }),
    ).toBeInTheDocument();
  });

  it('suggests another search when nothing matches', async () => {
    signIn();
    mockApi({ [search]: page([]) });
    renderApp('/events?name=zzz');
    expect(await screen.findByRole('heading', { name: 'No events match' })).toBeInTheDocument();
    expect(screen.getByText(/another search or city/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show all events' })).toBeInTheDocument();
  });
});
