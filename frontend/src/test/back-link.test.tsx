import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, renderApp, signIn } from './utils';

describe('leaving an event page', () => {
  it.each(['concert', 'theatre', 'sports'] as const)(
    'has a black “Back” button with white text and no arrow, on a %s page',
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
      expect(back.className).toContain('bg-ink');
      expect(back.className).toContain('text-paper'); // white in light, dark in dark
      expect(back).toHaveTextContent(/^Back$/);
    },
  );
});
