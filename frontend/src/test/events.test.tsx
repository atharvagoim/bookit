import { screen } from '@testing-library/react';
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
