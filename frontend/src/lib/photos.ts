import credits from './photo-credits.json';
import type { Category } from './types';

export interface Photo {
  src: string;
  category: string;
  title: string;
  author: string;
  licence: string;
  licenceUrl: string;
  source: string;
}

/** Openly licensed photos from Wikimedia Commons, resized. They illustrate a category, not a real event. */
export const PHOTOS: readonly Photo[] = credits.map(({ file, ...credit }) => ({
  ...credit,
  src: `/photos/${file}`,
}));

const hash = (text: string) =>
  [...text].reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 7);

/** The same event always gets the same photo from its category. */
export function photoFor(seed: string, category: Category): Photo {
  const pool = PHOTOS.filter((photo) => photo.category === category);
  return pool[hash(seed) % pool.length]!;
}
