import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FESTIVAL_POSTERS, imageFor } from '../lib/artwork';

describe('book fair poster', () => {
  it('ships as a web-sized JPEG', () => {
    const file = resolve(__dirname, '../../public' + FESTIVAL_POSTERS.books);
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file).subarray(0, 2).toString('hex')).toBe('ffd8');
    expect(statSync(file).size).toBeLessThan(200_000);
  });

  it.each([
    ['FST-LITFEST-HYD', 'Hyderabad Books Carnival'],
    ['X-1', 'Delhi Book Fair'],
  ])('is used for the book festival %s (%s)', (code, name) => {
    expect(imageFor(code, 'festival', name)).toBe(FESTIVAL_POSTERS.books);
  });

  it('leaves festivals that are not about books alone', () => {
    expect(imageFor('X-2', 'festival', 'Booker Music Festival')).not.toBe(FESTIVAL_POSTERS.books);
    expect(imageFor('X-3', 'festival', 'Jaipur Literature Festival')).toBe(
      FESTIVAL_POSTERS.general,
    );
  });
});
