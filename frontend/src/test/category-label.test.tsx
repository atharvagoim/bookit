import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { categoryLabel } from '../lib/format';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const play = anEvent({ name: 'The Lantern Keeper', category: 'theatre' });

describe('theatre is shown as Movies', () => {
  it('labels the theatre category "Movies" and leaves the others alone', () => {
    expect(categoryLabel('theatre')).toBe('Movies');
    expect(categoryLabel('concert')).toBe('Concert');
    expect(categoryLabel('comedy')).toBe('Comedy');
  });

  it('uses the label on cards and in the filter summary', async () => {
    signIn();
    mockApi({ 'GET /api/events/search': page([play]) });
    renderApp('/events?category=theatre');
    const card = within(await screen.findByRole('article'));
    expect(card.getByText('Movies')).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Filters in use' })).toHaveTextContent('Movies');
    expect(screen.queryByText('Theatre')).not.toBeInTheDocument();
  });

  it('uses the label in the home page category buttons', async () => {
    signIn();
    mockApi({ 'GET /api/events': page([play]) });
    renderApp('/');
    const nav = within(await screen.findByRole('navigation', { name: 'Categories' }));
    expect(nav.getByRole('link', { name: 'Movies' })).toHaveAttribute(
      'href',
      '/events?category=theatre',
    );
  });

  it('uses the label in the admin event form', async () => {
    signIn('admin');
    mockApi({});
    renderApp('/admin/events/new');
    const select = await screen.findByLabelText('Category');
    expect(within(select).getByRole('option', { name: 'Movies' })).toHaveValue('theatre');
  });
});
