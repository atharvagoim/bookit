import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, renderApp, signIn } from './utils';

describe('leaving an event page', () => {
  it.each(['concert', 'theatre', 'sports'] as const)(
    'has just a black arrow to go back, on a %s page',
    async (category) => {
      signIn();
      mockApi({
        'GET /api/events/e1': {
          body: { data: anEvent({ category, name: 'City Football Derby' }) },
        },
        'GET /api/events/e1/seats': { body: { data: { rows: [], taken: [] } } },
        'GET /api/events/e1/stands': { body: { data: { ground: 'football', stands: [] } } },
      });
      renderApp('/events/e1');
      const back = await screen.findByRole('link', { name: 'Back' });
      expect(back).toHaveAttribute('href', '/events');
      // Just the arrow, in the text's colour: black, or white after dark.
      expect(back.querySelector('svg')).toHaveAttribute('data-icon', 'back');
      expect(back.textContent).toBe('');
      expect(back.className).toContain('text-ink');
      expect(back.className).not.toMatch(/(^| )bg-ink( |$)/);
    },
  );
});
