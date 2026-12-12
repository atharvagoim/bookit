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

  it('ships each of the other posters as a web-sized 3:4 JPEG', () => {
    for (const kind of ['photography', 'cooking', 'pottery', 'art'] as const) {
      const file = resolve(__dirname, '../../public/workshops/' + kind + '.jpg');
      expect(existsSync(file), kind).toBe(true);
      expect(readFileSync(file).subarray(0, 2).toString('hex')).toBe('ffd8');
      expect(statSync(file).size).toBeLessThan(200_000);
      expect(WORKSHOP_POSTERS[kind]).toBe('/workshops/' + kind + '.jpg');
    }
  });

  it.each([
    ['WRK-PHOTO-HYD', 'Night Photography Walk', 'photography'],
    ['WRK-OLDDELHI-PHOTO', 'Old Delhi Photo Walk', 'photography'],
    ['WRK-BAKE-MUM', 'Sourdough Baking Class', 'cooking'],
    ['WRK-SALSA-PUNE', 'Beginner Salsa Class', 'cooking'],
    ['X-2', 'Thai Cooking at Home', 'cooking'],
    ['WRK-POTTERY-KOL', 'Terracotta Pottery Morning', 'pottery'],
    ['WRK-CLAY', 'Wheel Throwing for Beginners', 'pottery'],
    ['WRK-WARLI-MUMBAI', 'Warli Painting Workshop', 'art'],
    ['WRK-FORTKOCHI-SKETCH', 'Fort Kochi Sketching Walk', 'art'],
    ['WRK-WOOD-BLR', 'Weekend Woodworking', 'art'],
    ['WRK-BLOCK-JAIPUR', 'Block Printing Workshop', 'art'],
  ] as const)('gives %s (%s) the %s poster', (code, name, kind) => {
    expect(imageFor(code, 'workshop', name)).toBe(WORKSHOP_POSTERS[kind]);
  });

  it('leaves other kinds of event alone, whatever their name mentions', () => {
    for (const name of ['Coffee Growers Summit', 'Pottery and Photography Congress']) {
      expect(imageFor('CNF-1', 'conference', name)).toBe(photoFor('CNF-1', 'conference').src);
    }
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
