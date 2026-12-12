import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CONCERT_POSTERS, imageFor } from '../lib/artwork';
import { photoFor } from '../lib/photos';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const poster = (code: string, name: string, category: 'concert' | 'festival' = 'concert') =>
  imageFor(code, category, 'portrait', name);

/** The concerts in the sample catalogue that no name rule claims. */
const others = [
  'CON-MONSOON',
  'CON-JIOGARDEN',
  'CON-KAMANI-SUFI',
  'CON-ACADEMY-CARNATIC',
  'CON-PALACE-ROCK',
  'CON-RABINDRA-GHAZAL',
  'CON-GACHIBOWLI-EDM',
  'CON-NCPA-BOLLY',
  'CON-SITAR-JAIPUR',
  'CON-ROCK-PUNE',
  'CON-CHOIR-GOA',
  'CON-FUSION-KOCHI',
  'CON-JAZZ-KOL',
];

describe('concert posters', () => {
  it('ships the four posters as web-sized JPEGs', () => {
    expect(Object.keys(CONCERT_POSTERS)).toEqual([
      'lollapalooza',
      'karanAujla',
      'rollingLoud',
      'sunburn',
    ]);
    for (const src of Object.values(CONCERT_POSTERS)) {
      const file = resolve(__dirname, '../../public' + src);
      expect(existsSync(file), src).toBe(true);
      expect(readFileSync(file).subarray(0, 2).toString('hex')).toBe('ffd8');
      expect(statSync(file).size, src).toBeLessThan(200_000);
    }
  });

  it('gives the named festivals their own poster, whatever they are filed under', () => {
    expect(poster('FST-SUNBURN', 'Sunburn Goa Weekender', 'festival')).toBe(
      CONCERT_POSTERS.sunburn,
    );
    expect(poster('FST-LOLLA', 'Lollapalooza India', 'festival')).toBe(
      CONCERT_POSTERS.lollapalooza,
    );
    expect(poster('CON-HIPHOP-DELHI', 'Hip-Hop Block Party')).toBe(CONCERT_POSTERS.rollingLoud);
  });

  it('shares all four posters among the other concerts', () => {
    const all = Object.values(CONCERT_POSTERS);
    for (const src of all) {
      expect(
        others.filter((code) => poster(code, 'A concert') === src).length,
        src,
      ).toBeGreaterThanOrEqual(2);
    }
    expect(poster('CON-MONSOON', 'x')).toBe(poster('CON-MONSOON', 'x'));
  });

  it('keeps photos for other festivals and for wide pictures', () => {
    expect(poster('FST-ZIRO', 'Ziro Festival of Music', 'festival')).toBe(
      photoFor('FST-ZIRO', 'festival').src,
    );
    expect(imageFor('CON-MONSOON', 'concert', 'wide', 'x')).toBe(
      photoFor('CON-MONSOON', 'concert').src,
    );
  });

  it('shows a concert’s poster on its card', async () => {
    const show = anEvent({ id: 'k1', eventCode: 'CON-MONSOON', category: 'concert' });
    signIn();
    mockApi({ 'GET /api/events/search': page([show]) });
    renderApp('/events');
    const card = await screen.findByRole('article');
    expect(Object.values(CONCERT_POSTERS)).toContain(
      card.querySelector('img')!.getAttribute('src'),
    );
  });
});
