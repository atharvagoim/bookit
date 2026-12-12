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

    // It sits below the category buttons, directly above the cards it introduces.
    const categories = screen.getByRole('navigation', { name: 'Categories' });
    expect(categories.compareDocumentPosition(headings[0]!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(headings[0]!.closest('section')!.querySelector('article')).not.toBeNull();
  });
});
