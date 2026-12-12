import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { COMEDY_BANNER, COMEDY_POSTERS, imageFor } from '../lib/artwork';
import { photoFor } from '../lib/photos';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const comedy = anEvent({ id: 'c1', eventCode: 'COM-CANVAS', category: 'comedy', name: 'Open Mic' });

describe('comedy artwork', () => {
  it('ships the three posters and the wide banner as web-sized JPEGs', () => {
    expect(COMEDY_POSTERS).toHaveLength(3);
    for (const src of [...COMEDY_POSTERS, COMEDY_BANNER]) {
      const file = resolve(__dirname, '../../public' + src);
      expect(existsSync(file), src).toBe(true);
      expect(readFileSync(file).subarray(0, 2).toString('hex')).toBe('ffd8');
      expect(statSync(file).size, src).toBeLessThan(320_000);
    }
  });

  it('gives a comedy event one of the posters, always the same one, and uses all three', () => {
    const poster = imageFor('COM-CANVAS', 'comedy', 'portrait');
    expect(COMEDY_POSTERS).toContain(poster);
    expect(imageFor('COM-CANVAS', 'comedy', 'portrait')).toBe(poster);
    const used = new Set(
      Array.from({ length: 40 }, (_, i) => imageFor(`COM-${i}`, 'comedy', 'portrait')),
    );
    expect(used.size).toBe(3);
  });

  it('uses the wide banner for comedy wherever a wide picture is shown', () => {
    expect(imageFor('COM-CANVAS', 'comedy', 'wide')).toBe(COMEDY_BANNER);
  });

  it('leaves the other categories with their photos', () => {
    expect(imageFor('WRK-1', 'workshop', 'portrait')).toBe(photoFor('WRK-1', 'workshop').src);
    expect(imageFor('WRK-1', 'workshop', 'wide')).toBe(photoFor('WRK-1', 'workshop').src);
  });

  it('shows the poster on the card, uncropped in a 3:4 frame', async () => {
    signIn();
    mockApi({ 'GET /api/events/search': page([comedy]) });
    renderApp('/events');
    const image = (await screen.findByRole('article')).querySelector('img')!;
    expect(COMEDY_POSTERS).toContain(image.getAttribute('src'));
    expect(image.className).toContain('aspect-[3/4]');
  });

  it('shows the banner on the home page slide and on the event page', async () => {
    signIn();
    mockApi({
      'GET /api/events': page([comedy]),
      'GET /api/events/c1': { body: { data: comedy } },
    });
    renderApp('/');
    const slide = await screen.findByRole('region', { name: 'Featured events' });
    expect(slide.querySelector('img')).toHaveAttribute('src', COMEDY_BANNER);
  });

  it('shows the banner at the top of a comedy event', async () => {
    signIn();
    mockApi({ 'GET /api/events/c1': { body: { data: comedy } } });
    renderApp('/events/c1');
    await screen.findByRole('heading', { name: 'Open Mic' });
    expect(document.querySelector('main img')).toHaveAttribute('src', COMEDY_BANNER);
  });
});

describe('spreading the posters', () => {
  // The comedy events in the sample catalogue.
  const codes = [
    'COM-OPENMIC',
    'COM-CANVAS',
    'COM-HABITAT-DELHI',
    'COM-CHENNAI',
    'COM-IMPROV-BLR',
    'COM-HINDI-PUNE',
    'COM-OPEN-HYD',
    'COM-SKETCH-KOL',
    'COM-GOA-SUNSET',
    'COM-JAIPUR-NIGHT',
    'COM-LADIES-DELHI',
  ];

  it('shares the three posters fairly among the sample comedy events', () => {
    const counts = COMEDY_POSTERS.map(
      (poster) => codes.filter((code) => imageFor(code, 'comedy', 'portrait') === poster).length,
    );
    for (const count of counts) expect(count).toBeGreaterThanOrEqual(3);
  });

  it('does not give the first four listed events the same poster three times', () => {
    const first = ['COM-CANVAS', 'COM-OPENMIC', 'COM-HABITAT-DELHI', 'COM-CHENNAI'].map((code) =>
      imageFor(code, 'comedy', 'portrait'),
    );
    expect(new Set(first).size).toBe(3);
  });
});
