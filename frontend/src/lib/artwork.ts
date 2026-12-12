import { photoFor } from './photos';
import type { Category } from './types';

/** Artwork supplied by the project owner for comedy events, scaled for the web. */
export const COMEDY_POSTERS = [
  '/comedy/poster-1.jpg',
  '/comedy/poster-2.jpg',
  '/comedy/poster-3.jpg',
] as const;
export const COMEDY_BANNER = '/comedy/banner.jpg';

export const SPORTS_POSTERS = {
  football: '/sports/football.jpg',
  cricket: '/sports/cricket.jpg',
  ipl: '/sports/ipl.jpg',
  marathon: '/sports/marathon.jpg',
  general: '/sports/general.jpg',
} as const;
export const SPORTS_BANNER = '/sports/banner.jpg';

/** Which sport an event is, read from its code and name. Checked in order: first match wins. */
const SPORTS: [RegExp, keyof typeof SPORTS_POSTERS][] = [
  [/\b(ipl|t20)\b/i, 'ipl'],
  [/cricket|test match|\bodi\b/i, 'cricket'],
  [/football|derby|\bisl\b/i, 'football'],
  [/marathon/i, 'marathon'],
];

/** FNV-1a. The starting value was picked so the sample events share the three posters evenly. */
function hash(text: string) {
  let value = (2166136261 ^ 3) >>> 0;
  for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0;
  return (value ^ (value >>> 15)) >>> 0;
}

/**
 * The picture for an event. "portrait" is a poster card, "wide" a banner or page header. Comedy
 * and sports have their own artwork; other categories use the credited photos.
 */
export function imageFor(
  seed: string,
  category: Category,
  shape: 'wide' | 'portrait',
  name = '',
): string {
  if (category === 'comedy') {
    return shape === 'wide' ? COMEDY_BANNER : COMEDY_POSTERS[hash(seed) % COMEDY_POSTERS.length]!;
  }
  if (category === 'sports') {
    if (shape === 'wide') return SPORTS_BANNER;
    const about = `${seed.replaceAll('-', ' ')} ${name}`;
    const kind = SPORTS.find(([pattern]) => pattern.test(about))?.[1] ?? 'general';
    return SPORTS_POSTERS[kind];
  }
  return photoFor(seed, category).src;
}
