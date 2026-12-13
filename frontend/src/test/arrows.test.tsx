import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

describe('dropdown arrows', () => {
  it('are small on Events, the city and Sort by', async () => {
    signIn();
    mockApi({ 'GET /api/events/search': page([anEvent()]) });
    renderApp('/events');
    await screen.findByRole('article');

    for (const name of [/^Browse categories$/, /^City: /, /^Sort by/]) {
      const arrow = screen.getByRole('button', { name }).querySelector('svg:not([data-icon])')!;
      expect(arrow.getAttribute('class'), String(name)).toMatch(/(^| )w-2( |$)/);
    }
  });
});
