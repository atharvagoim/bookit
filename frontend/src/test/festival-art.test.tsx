import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CONCERT_POSTERS, FESTIVAL_POSTERS, imageFor } from '../lib/artwork';
import { photoFor } from '../lib/photos';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const festival = (code: string, name: string) => imageFor(code, 'festival', name);

describe('festival posters', () => {
  it('ships each poster as a web-sized JPEG', () => {
    for (const kind of ['food', 'light', 'general'] as const) {
      expect(FESTIVAL_POSTERS[kind]).toBe(`/festivals/${kind}.jpg`);
      const file = resolve(__dirname, '../../public/festivals/' + kind + '.jpg');
      expect(existsSync(file), kind).toBe(true);
      expect(readFileSync(file).subarray(0, 2).toString('hex')).toBe('ffd8');
      expect(statSync(file).size).toBeLessThan(200_000);
    }
  });

  it.each([
    ['FST-FOODLIGHT', 'Foodlight Street Festival', 'food'],
    ['FST-FOODWALK-DELHI', 'Old City Food Festival', 'food'],
    ['FST-DIWALI-JAIPUR', 'Festival of Lights Bazaar', 'light'],
    ['X-1', 'Harbour Light Festival', 'light'],
    ['FST-JLF', 'Jaipur Literature Festival', 'general'],
    ['FST-HORNBILL', 'Hornbill Festival', 'general'],
    ['FST-KALAGHODA', 'Kala Ghoda Arts Festival', 'general'],
    ['FST-RANN', 'Rann Utsav', 'general'],
    ['FST-KITE-AHD', 'International Kite Festival', 'general'],
    ['FST-LITFEST-HYD', 'Hyderabad Books Carnival', 'general'],
  ] as const)('gives %s (%s) the %s poster', (code, name, kind) => {
    expect(festival(code, name)).toBe(FESTIVAL_POSTERS[kind]);
  });

  it('keeps music festivals as they were', () => {
    expect(festival('FST-SUNBURN', 'Sunburn Goa Weekender')).toBe(CONCERT_POSTERS.sunburn);
    expect(festival('FST-LOLLA', 'Lollapalooza India')).toBe(CONCERT_POSTERS.lollapalooza);
    for (const [code, name] of [
      ['FST-NH7', 'NH7 Weekender'],
      ['FST-MAGNETIC', 'Magnetic Fields Festival'],
      ['FST-ZIRO', 'Ziro Festival of Music'],
    ] as const) {
      expect(festival(code, name)).toBe(photoFor(code, 'festival').src);
    }
  });

  it('leaves other kinds of event alone, whatever their name mentions', () => {
    expect(imageFor('CNF-1', 'conference', 'Food and Light Summit')).toBe(
      photoFor('CNF-1', 'conference').src,
    );
  });

  it('shows the poster on the card', async () => {
    const event = anEvent({
      id: 'f1',
      eventCode: 'FST-FOODWALK-DELHI',
      category: 'festival',
      name: 'Old City Food Festival',
    });
    signIn();
    mockApi({ 'GET /api/events/search': page([event]) });
    renderApp('/events');
    const card = await screen.findByRole('article');
    expect(card.querySelector('img')).toHaveAttribute('src', FESTIVAL_POSTERS.food);
  });
});
