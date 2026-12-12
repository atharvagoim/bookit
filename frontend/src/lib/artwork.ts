import { photoFor } from './photos';
import type { Category } from './types';

/** Artwork supplied by the project owner for comedy events, scaled for the web. */
export const COMEDY_POSTERS = [
  '/comedy/poster-1.jpg',
  '/comedy/poster-2.jpg',
  '/comedy/poster-3.jpg',
] as const;
export const COMEDY_BANNER = '/comedy/banner.jpg';

/** FNV-1a. The starting value was picked so the sample events share the three posters evenly. */
function hash(text: string) {
  let value = (2166136261 ^ 3) >>> 0;
  for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0;
  return (value ^ (value >>> 15)) >>> 0;
}

/**
 * The picture for an event. "portrait" is a poster card, "wide" a banner or page header. Comedy
 * has its own artwork; other categories use the credited photos.
 */
export function imageFor(seed: string, category: Category, shape: 'wide' | 'portrait'): string {
  if (category !== 'comedy') return photoFor(seed, category).src;
  if (shape === 'wide') return COMEDY_BANNER;
  return COMEDY_POSTERS[hash(seed) % COMEDY_POSTERS.length]!;
}
