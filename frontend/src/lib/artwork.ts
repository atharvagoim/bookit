import { photoFor } from './photos';
import type { Category } from './types';

/** Artwork supplied by the project owner for comedy events, scaled for the web. */
export const COMEDY_POSTERS = [
  '/comedy/poster-1.jpg',
  '/comedy/poster-2.jpg',
  '/comedy/poster-3.jpg',
] as const;
export const COMEDY_BANNER = '/comedy/banner.jpg';

const hash = (text: string) =>
  [...text].reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 7);

/**
 * The picture for an event. "portrait" is a poster card, "wide" a banner or page header. Comedy
 * has its own artwork; other categories use the credited photos.
 */
export function imageFor(seed: string, category: Category, shape: 'wide' | 'portrait'): string {
  if (category !== 'comedy') return photoFor(seed, category).src;
  if (shape === 'wide') return COMEDY_BANNER;
  return COMEDY_POSTERS[hash(seed) % COMEDY_POSTERS.length]!;
}
