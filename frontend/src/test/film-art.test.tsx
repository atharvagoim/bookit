import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FILM_POSTERS, imageFor, MOVIE_POSTERS } from '../lib/artwork';

const films = [
  ['Eetha', 'eetha'],
  ['Ramayana', 'ramayana'],
  ['Vrushakarma', 'vrushakarma'],
  ['Idupu Kayitham', 'idupu-kayitham'],
  ['Maatrubhumi: May War Rest in Peace', 'maatrubhumi'],
  ['Spider-Man: Brand New Day', 'spider-man-brand-new-day'],
  ['Mayan: Beyond the Shadows', 'mayan'],
  ['The Hunger Games: Sunrise on the Reaping', 'hunger-games'],
  ['Godzilla Minus Zero', 'godzilla'],
  ['Violent Night 2', 'violent-night-2'],
  ['Dune: Part Two', 'dune-part-two'],
  ['The Cat in the Hat', 'cat-in-the-hat'],
  ['Focker In-Law', 'focker-in-law'],
  ['Above the Below', 'above-the-below'],
] as const;

describe('a poster for each film', () => {
  it.each(films)('shows %s with its own poster, shipped as a web-sized JPEG', (title, file) => {
    const src = `/movies/${file}.jpg`;
    expect(imageFor('ANY-CODE', 'theatre', title)).toBe(src);
    const path = resolve(__dirname, '../../public' + src);
    expect(existsSync(path)).toBe(true);
    expect(readFileSync(path).subarray(0, 2).toString('hex')).toBe('ffd8');
    expect(statSync(path).size).toBeLessThan(220_000);
  });

  it('lists exactly these fourteen, whatever the capitals', () => {
    expect(Object.keys(FILM_POSTERS)).toEqual(films.map(([title]) => title.toLowerCase()));
    expect(imageFor('X', 'theatre', 'DUNE: PART TWO')).toBe('/movies/dune-part-two.jpg');
  });

  it('keeps the general movie posters for other films, and film titles elsewhere', () => {
    expect(MOVIE_POSTERS).toContain(imageFor('X-1', 'theatre', 'A New Release'));
    expect(imageFor('X-2', 'concert', 'Ramayana')).not.toContain('/movies/');
  });
});
