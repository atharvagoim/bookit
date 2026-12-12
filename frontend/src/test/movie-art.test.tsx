import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { imageFor, MOVIE_POSTERS } from '../lib/artwork';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

/** The events filed under Movies (stored as "theatre") in the sample catalogue. */
const codes = [
  'THR-LANTERN',
  'THR-NCPA-BARD',
  'THR-RANGA',
  'THR-KAMANI-DANCE',
  'THR-SIRIFORT-MUSICAL',
  'MOV-CLASSIC-HINDI',
  'MOV-OPENAIR-BLR',
  'MOV-ANIME-DELHI',
  'MOV-DOC-KOLKATA',
  'MOV-TAMIL-CHENNAI',
  'MOV-DRIVEIN-AHD',
  'MOV-SHORTS-PUNE',
  'MOV-SILENT-HYD',
  'MOV-FAMILY-GOA',
];

describe('movie posters', () => {
  it('ships four posters as web-sized JPEGs', () => {
    expect(MOVIE_POSTERS).toHaveLength(4);
    for (const src of MOVIE_POSTERS) {
      const file = resolve(__dirname, '../../public' + src);
      expect(existsSync(file), src).toBe(true);
      expect(readFileSync(file).subarray(0, 2).toString('hex')).toBe('ffd8');
      expect(statSync(file).size, src).toBeLessThan(200_000);
    }
  });

  it('shares all four among the sample movie events, each event keeping its own', () => {
    for (const src of MOVIE_POSTERS) {
      const count = codes.filter((code) => imageFor(code, 'theatre') === src).length;
      expect(count, src).toBeGreaterThanOrEqual(3);
    }
    expect(imageFor('MOV-SILENT-HYD', 'theatre')).toBe(imageFor('MOV-SILENT-HYD', 'theatre'));
  });

  it('shows a movie poster on the card', async () => {
    const film = anEvent({ id: 'm1', eventCode: 'MOV-CLASSIC-HINDI', category: 'theatre' });
    signIn();
    mockApi({ 'GET /api/events/search': page([film]) });
    renderApp('/events');
    const card = await screen.findByRole('article');
    expect(MOVIE_POSTERS).toContain(card.querySelector('img')!.getAttribute('src'));
  });
});
