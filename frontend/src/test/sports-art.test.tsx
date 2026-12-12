import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { imageFor, SPORTS_BANNER, SPORTS_POSTERS } from '../lib/artwork';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const poster = (code: string, name: string) => imageFor(code, 'sports', 'portrait', name);

describe('sports artwork', () => {
  it('ships five posters and the wide banner as web-sized JPEGs', () => {
    expect(Object.keys(SPORTS_POSTERS)).toEqual([
      'football',
      'cricket',
      'ipl',
      'marathon',
      'general',
    ]);
    for (const src of [...Object.values(SPORTS_POSTERS), SPORTS_BANNER]) {
      const file = resolve(__dirname, '../../public' + src);
      expect(existsSync(file), src).toBe(true);
      expect(readFileSync(file).subarray(0, 2).toString('hex')).toBe('ffd8');
      expect(statSync(file).size, src).toBeLessThan(320_000);
    }
  });

  // Codes and names of the sports events in the sample catalogue.
  it.each([
    ['football', 'SPT-DERBY', 'City Football Derby'],
    ['football', 'SPT-DERBY-KOLKATA', 'The Kolkata Derby'],
    ['football', 'SPT-ISL-KOCHI', 'Kerala vs Bengaluru: League Match'],
    ['ipl', 'SPT-T20-WANKHEDE', 'Mumbai vs Chennai: T20 Night'],
    ['ipl', 'SPT-T20-CHINNASWAMY', 'Bengaluru vs Kolkata: T20 Night'],
    ['cricket', 'SPT-TEST-EDEN', 'Test Match: Day 1'],
    ['marathon', 'SPT-MARATHON-MUM', 'Mumbai Half Marathon'],
    ['general', 'SPT-KABADDI-HYD', 'Kabaddi League Night'],
    ['general', 'SPT-BADMINTON-BLR', 'Badminton Premier Night'],
    ['general', 'SPT-HOCKEY-DELHI', 'Hockey Legends Match'],
    ['general', 'SPT-CHESS-CHENNAI', 'Rapid Chess Open'],
    ['general', 'SPT-CYCLE-PUNE', 'Sunrise Cycling Challenge'],
    ['general', 'SPT-TENNIS-PUNE', 'City Open Tennis Finals'],
  ] as const)('picks the %s poster for %s', (kind, code, name) => {
    expect(poster(code, name)).toBe(SPORTS_POSTERS[kind]);
  });

  it('works from the name of an event an admin adds with any code', () => {
    expect(poster('X-1', 'Sunday IPL Screening')).toBe(SPORTS_POSTERS.ipl);
    expect(poster('X-2', 'Inter-college Cricket Cup')).toBe(SPORTS_POSTERS.cricket);
    expect(poster('X-3', 'Five-a-side Football')).toBe(SPORTS_POSTERS.football);
  });

  it('uses the sports banner wherever a wide picture is shown', () => {
    expect(imageFor('SPT-DERBY', 'sports', 'wide', 'City Football Derby')).toBe(SPORTS_BANNER);
  });

  it('shows the poster on the card and the banner on the event page', async () => {
    const match = anEvent({
      id: 's1',
      eventCode: 'SPT-DERBY',
      category: 'sports',
      name: 'City Football Derby',
    });
    signIn();
    mockApi({
      'GET /api/events/search': page([match]),
      'GET /api/events/s1': { body: { data: match } },
    });
    const user = renderApp('/events');
    const card = await screen.findByRole('article');
    expect(card.querySelector('img')).toHaveAttribute('src', SPORTS_POSTERS.football);

    await user.click(screen.getByRole('link', { name: 'City Football Derby' }));
    await screen.findByRole('heading', { level: 1, name: 'City Football Derby' });
    expect(document.querySelector('main img')).toHaveAttribute('src', SPORTS_BANNER);
  });
});
