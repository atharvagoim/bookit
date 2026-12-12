import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { imageFor, WORKSHOP_POSTERS } from '../lib/artwork';
import { photoFor } from '../lib/photos';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

describe('workshop posters', () => {
  it('ships the coffee poster as a web-sized JPEG', () => {
    const file = resolve(__dirname, '../../public' + WORKSHOP_POSTERS.coffee);
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file).subarray(0, 2).toString('hex')).toBe('ffd8');
    expect(statSync(file).size).toBeLessThan(200_000);
  });

  it('uses it for coffee workshops, whatever their code', () => {
    expect(imageFor('WRK-COFFEE-BLR', 'workshop', 'Coffee Brewing Basics')).toBe(
      WORKSHOP_POSTERS.coffee,
    );
    expect(imageFor('X-1', 'workshop', 'Sunday COFFEE cupping')).toBe(WORKSHOP_POSTERS.coffee);
  });

  it('leaves other workshops, and other events that mention coffee, alone', () => {
    expect(imageFor('WRK-CLAY', 'workshop', 'Wheel Throwing for Beginners')).toBe(
      photoFor('WRK-CLAY', 'workshop').src,
    );
    expect(imageFor('CNF-1', 'conference', 'Coffee Growers Summit')).toBe(
      photoFor('CNF-1', 'conference').src,
    );
  });

  it('shows the poster on the card', async () => {
    const coffee = anEvent({
      id: 'w1',
      eventCode: 'WRK-COFFEE-BLR',
      category: 'workshop',
      name: 'Coffee Brewing Basics',
    });
    signIn();
    mockApi({ 'GET /api/events/search': page([coffee]) });
    renderApp('/events');
    const card = await screen.findByRole('article');
    expect(card.querySelector('img')).toHaveAttribute('src', WORKSHOP_POSTERS.coffee);
  });
});
