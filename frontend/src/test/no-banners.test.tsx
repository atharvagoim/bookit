import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import * as artwork from '../lib/artwork';
import type { Category } from '../lib/types';
import { CATEGORIES } from '../lib/types';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const events = CATEGORIES.map((category, i) =>
  anEvent({ id: `n${i}`, eventCode: `N-${i}`, name: `${category} night`, category }),
);

describe('no banners', () => {
  it('lists events on the home page as cards, with no featured banner', async () => {
    signIn();
    mockApi({ 'GET /api/events': page(events) });
    renderApp('/');
    await screen.findByRole('heading', { name: 'What’s happening across India?' });
    expect(screen.queryByRole('region', { name: 'Featured events' })).not.toBeInTheDocument();
    // Every event is a card, including the first one.
    expect(screen.getAllByRole('article')).toHaveLength(events.length);
  });

  it.each(CATEGORIES)('has no picture banner on a %s event page', async (category: Category) => {
    const event = anEvent({ id: 'e1', category, name: 'One night' });
    signIn();
    mockApi({
      'GET /api/events/e1': { body: { data: event } },
      'GET /api/events/e1/seats': { body: { data: { rows: [], taken: [] } } },
    });
    renderApp('/events/e1');
    await screen.findByRole('heading', { level: 1, name: 'One night' });
    // A film page shows its small poster in the booking summary; that is not a banner.
    const pictures = [...document.querySelectorAll('main img, main svg.w-full')];
    expect(pictures.filter((p) => !p.closest('[aria-label="Booking summary"]'))).toEqual([]);
  });

  it('ships no banner artwork', () => {
    expect(Object.keys(artwork).filter((name) => /BANNER/.test(name))).toEqual([]);
    for (const file of ['comedy/banner.jpg', 'sports/banner.jpg']) {
      expect(existsSync(resolve(__dirname, '../../public', file)), file).toBe(false);
    }
  });
});
