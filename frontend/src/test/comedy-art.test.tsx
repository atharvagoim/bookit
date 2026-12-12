import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { COMEDY_POSTERS, imageFor } from '../lib/artwork';
import { photoFor } from '../lib/photos';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const comedy = anEvent({
  id: 'c1',
  eventCode: 'COM-CANVAS',
  category: 'comedy',
  name: 'Canvas Laugh Club',
});

describe('comedy artwork', () => {
  it('ships the three posters and the wide banner as web-sized JPEGs', () => {
    expect(COMEDY_POSTERS).toHaveLength(3);
    for (const src of COMEDY_POSTERS) {
      const file = resolve(__dirname, '../../public' + src);
      expect(existsSync(file), src).toBe(true);
      expect(readFileSync(file).subarray(0, 2).toString('hex')).toBe('ffd8');
      expect(statSync(file).size, src).toBeLessThan(320_000);
    }
  });

  it('gives a comedy event one of the posters, always the same one, and uses all three', () => {
    const poster = imageFor('COM-CANVAS', 'comedy');
    expect(COMEDY_POSTERS).toContain(poster);
    expect(imageFor('COM-CANVAS', 'comedy')).toBe(poster);
    const used = new Set(Array.from({ length: 40 }, (_, i) => imageFor(`COM-${i}`, 'comedy')));
    expect(used.size).toBe(3);
  });

  it('leaves the other categories with their photos', () => {
    expect(imageFor('CNF-1', 'conference')).toBe(photoFor('CNF-1', 'conference').src);
  });

  it('shows the poster on the card, uncropped in a 3:4 frame', async () => {
    signIn();
    mockApi({ 'GET /api/events/search': page([comedy]) });
    renderApp('/events');
    const image = (await screen.findByRole('article')).querySelector('img')!;
    expect(COMEDY_POSTERS).toContain(image.getAttribute('src'));
    expect(image.className).toContain('aspect-[3/4]');
  });
});

describe('spreading the posters', () => {
  // The comedy events in the sample catalogue, without the one show named an open mic.
  const codes = [
    'COM-OPENMIC',
    'COM-CANVAS',
    'COM-HABITAT-DELHI',
    'COM-CHENNAI',
    'COM-IMPROV-BLR',
    'COM-HINDI-PUNE',
    'COM-SKETCH-KOL',
    'COM-GOA-SUNSET',
    'COM-JAIPUR-NIGHT',
    'COM-LADIES-DELHI',
  ];

  it('shares the three posters fairly among the sample comedy events', () => {
    const counts = COMEDY_POSTERS.map(
      (poster) => codes.filter((code) => imageFor(code, 'comedy') === poster).length,
    );
    for (const count of counts) expect(count).toBeGreaterThanOrEqual(3);
  });

  it('does not give the first four listed events the same poster three times', () => {
    const first = ['COM-CANVAS', 'COM-OPENMIC', 'COM-HABITAT-DELHI', 'COM-CHENNAI'].map((code) =>
      imageFor(code, 'comedy'),
    );
    expect(new Set(first).size).toBe(3);
  });
});
