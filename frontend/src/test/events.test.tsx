import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

describe('event browsing', () => {
  it('shows loading, then events with Book disabled when sold out or started', async () => {
    signIn();
    mockApi({
      'GET /api/events/search': page([
        anEvent(),
        anEvent({ id: 'e2', name: 'Sold Show', availableSeats: 0 }),
        anEvent({
          id: 'e3',
          name: 'Live Now',
          eventDate: new Date(Date.now() - 1000).toISOString(),
        }),
      ]),
    });
    renderApp('/events');
    expect(screen.getByRole('status')).toHaveTextContent('Searching');
    expect(await screen.findByRole('button', { name: 'Book Jazz Night' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Book Sold Show' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Book Live Now' })).toBeDisabled();
  });

  it('sends the chosen filters to the search endpoint', async () => {
    signIn();
    const calls = mockApi({ 'GET /api/events/search': page([]) });
    const user = renderApp('/events');
    const form = within(screen.getByRole('search', { name: 'Filter events' }));
    await user.type(form.getByLabelText('Event name'), 'jazz');
    await user.type(form.getByLabelText('Venue'), 'blue');
    await user.selectOptions(form.getByLabelText('Category'), 'concert');
    await user.type(form.getByLabelText('Max price (₹)'), '900');
    await user.click(form.getByRole('button', { name: 'Search' }));

    expect(await screen.findByText('No events match')).toBeInTheDocument();
    const last = new URLSearchParams(calls.at(-1)!.path.split('?')[1]);
    expect(Object.fromEntries(last)).toMatchObject({
      name: 'jazz',
      venue: 'blue',
      category: 'concert',
      maxPrice: '900',
    });
  });

  it('rejects an inverted price range without searching', async () => {
    signIn();
    const calls = mockApi({ 'GET /api/events/search': page([]) });
    const user = renderApp('/events');
    await user.type(screen.getByLabelText('Min price (₹)'), '500');
    await user.type(screen.getByLabelText('Max price (₹)'), '100');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(screen.getByRole('alert')).toHaveTextContent('below the minimum');
    expect(calls).toHaveLength(1);
  });

  it('offers a retry when loading fails', async () => {
    signIn();
    let attempts = 0;
    mockApi({
      'GET /api/events/search': () =>
        ++attempts === 1
          ? { status: 500, body: { error: { code: 'INTERNAL_ERROR', message: 'Broken' } } }
          : page([anEvent()]),
    });
    const user = renderApp('/events');
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Jazz Night')).toBeInTheDocument();
  });

  it('shows a welcome page to visitors without calling the protected API', () => {
    const calls = mockApi({});
    renderApp('/');
    expect(screen.getByRole('link', { name: 'Create an account' })).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });
});
