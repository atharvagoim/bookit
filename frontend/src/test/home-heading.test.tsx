import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

describe('signed-in home page heading', () => {
  it('heads the event cards with “What’s happening across India?”, once, not “Coming soon”', async () => {
    signIn();
    mockApi({ 'GET /api/events': page([anEvent()]) });
    renderApp('/');
    await screen.findByRole('article');

    const headings = screen.getAllByRole('heading', { name: 'What’s happening across India?' });
    expect(headings).toHaveLength(1);
    expect(headings[0]!.tagName).toBe('H1');
    expect(screen.queryByText('Coming soon')).not.toBeInTheDocument();

    // No row of category buttons: the top bar and footer link to every category.
    expect(screen.queryByRole('navigation', { name: 'Categories' })).not.toBeInTheDocument();
    // It sits directly above the cards it introduces.
    expect(headings[0]!.closest('section')!.querySelector('article')).not.toBeNull();
  });
});

describe('the headings on the home page', () => {
  it('are modest in size', async () => {
    signIn();
    mockApi({ 'GET /api/events': page([anEvent()]) });
    renderApp('/');
    const heading = await screen.findByRole('heading', {
      name: 'What’s happening across India?',
    });
    expect(heading.className).toContain('text-2xl');
    expect(heading.className).toContain('sm:text-3xl');
  });
});
