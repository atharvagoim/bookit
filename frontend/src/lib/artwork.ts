import { photoFor } from './photos';
import type { Category } from './types';

/** Artwork supplied by the project owner for comedy events, scaled for the web. */
export const COMEDY_POSTERS = [
  '/comedy/poster-1.jpg',
  '/comedy/poster-2.jpg',
  '/comedy/poster-3.jpg',
] as const;

/** For comedy open mics, recognised by their name. */
export const OPEN_MIC_POSTER = '/comedy/open-mic.jpg';

/** Posters of particular films, found by the whole title in lower case. */
export const FILM_POSTERS: Record<string, string> = {
  eetha: '/movies/eetha.jpg',
  ramayana: '/movies/ramayana.jpg',
  vrushakarma: '/movies/vrushakarma.jpg',
  'idupu kayitham': '/movies/idupu-kayitham.jpg',
  'maatrubhumi: may war rest in peace': '/movies/maatrubhumi.jpg',
  'spider-man: brand new day': '/movies/spider-man-brand-new-day.jpg',
  'mayan: beyond the shadows': '/movies/mayan.jpg',
  'the hunger games: sunrise on the reaping': '/movies/hunger-games.jpg',
  'godzilla minus zero': '/movies/godzilla.jpg',
  'violent night 2': '/movies/violent-night-2.jpg',
  'dune: part two': '/movies/dune-part-two.jpg',
  'the cat in the hat': '/movies/cat-in-the-hat.jpg',
  'focker in-law': '/movies/focker-in-law.jpg',
  'above the below': '/movies/above-the-below.jpg',
};

/** For the category shown as Movies, stored as "theatre". */
export const MOVIE_POSTERS = [
  '/movies/poster-1.jpg',
  '/movies/poster-2.jpg',
  '/movies/poster-3.jpg',
  '/movies/poster-4.jpg',
] as const;

export const WORKSHOP_POSTERS = {
  coffee: '/workshops/coffee.jpg',
  photography: '/workshops/photography.jpg',
  cooking: '/workshops/cooking.jpg',
  pottery: '/workshops/pottery.jpg',
  art: '/workshops/art.jpg',
} as const;

/** Which workshop a poster is for, read from the event's name. */
const WORKSHOPS: [RegExp, keyof typeof WORKSHOP_POSTERS][] = [
  [/coffee/i, 'coffee'],
  [/photo/i, 'photography'],
  [/bak(e|ing)|cook|salsa/i, 'cooking'],
  [/pottery|wheel throwing|\bclay\b|terracotta/i, 'pottery'],
];

export const FESTIVAL_POSTERS = {
  food: '/festivals/food.jpg',
  light: '/festivals/light.jpg',
  books: '/festivals/books.jpg',
  general: '/festivals/general.jpg',
} as const;

/** Posters made for one festival, so no other event is given them. */
export const HEADLINE_POSTERS = {
  magneticFields: '/festivals/magnetic-fields.jpg',
  ziro: '/festivals/ziro.jpg',
  nh7: '/festivals/nh7.jpg',
} as const;

const HEADLINERS: [RegExp, keyof typeof HEADLINE_POSTERS][] = [
  [/magnetic fields/i, 'magneticFields'],
  [/\bziro\b/i, 'ziro'],
  [/\bnh7\b/i, 'nh7'],
];

/** Music festivals keep their concert poster or photo. */
const MUSIC_FESTIVALS = /music|nh7|magnetic fields/i;

export const SPORTS_POSTERS = {
  football: '/sports/football.jpg',
  cricket: '/sports/cricket.jpg',
  ipl: '/sports/ipl.jpg',
  marathon: '/sports/marathon.jpg',
  tennis: '/sports/tennis.jpg',
  badminton: '/sports/badminton.jpg',
  general: '/sports/general.jpg',
} as const;

export const CONCERT_POSTERS = {
  lollapalooza: '/concerts/lollapalooza.jpg',
  karanAujla: '/concerts/karan-aujla.jpg',
  rollingLoud: '/concerts/rolling-loud.jpg',
  sunburn: '/concerts/sunburn.jpg',
} as const;

/** Events a poster is actually about, whichever category they are filed under. */
const NAMED_SHOWS: [RegExp, keyof typeof CONCERT_POSTERS][] = [
  [/sunburn/i, 'sunburn'],
  [/lollapalooza/i, 'lollapalooza'],
  [/hip[- ]?hop/i, 'rollingLoud'],
];

/** Which sport an event is, read from its code and name. Checked in order: first match wins. */
const SPORTS: [RegExp, keyof typeof SPORTS_POSTERS][] = [
  [/\b(ipl|t20)\b/i, 'ipl'],
  [/cricket|test match|\bodi\b/i, 'cricket'],
  [/football|derby|\bisl\b/i, 'football'],
  [/marathon/i, 'marathon'],
  // Table tennis is another game.
  [/(?<!table )tennis/i, 'tennis'],
  [/badminton/i, 'badminton'],
];

/** FNV-1a. Starting values are picked so the sample events share each set of posters evenly. */
function hash(text: string, start = 3) {
  let value = (2166136261 ^ start) >>> 0;
  for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619) >>> 0;
  return (value ^ (value >>> 15)) >>> 0;
}

/**
 * The poster for an event. Concerts, movies, comedy, sports, workshops and festivals have supplied artwork
 * (Sunburn and Lollapalooza events too); music festivals and other categories use the credited photos.
 */
export function imageFor(seed: string, category: Category, name = ''): string {
  if (category === 'theatre') {
    const film = FILM_POSTERS[name.trim().toLowerCase()];
    if (film) return film;
  }
  if (category === 'theatre') return MOVIE_POSTERS[hash(seed, 10) % MOVIE_POSTERS.length]!;
  if (category === 'workshop') {
    const kind = WORKSHOPS.find(([pattern]) => pattern.test(name))?.[1];
    return WORKSHOP_POSTERS[kind ?? 'art'];
  }
  if (category === 'comedy' && /open[- ]?mic/i.test(name)) return OPEN_MIC_POSTER;
  if (category === 'comedy') return COMEDY_POSTERS[hash(seed) % COMEDY_POSTERS.length]!;
  if (category === 'concert' || category === 'festival') {
    const headliner = HEADLINERS.find(([pattern]) => pattern.test(name))?.[1];
    if (headliner) return HEADLINE_POSTERS[headliner];
    const named = NAMED_SHOWS.find(([pattern]) => pattern.test(name))?.[1];
    if (named) return CONCERT_POSTERS[named];
    const posters = Object.values(CONCERT_POSTERS);
    if (category === 'concert') return posters[hash(seed, 0) % posters.length]!;
  }
  if (category === 'festival' && !MUSIC_FESTIVALS.test(name)) {
    if (/food/i.test(name)) return FESTIVAL_POSTERS.food;
    if (/\blights?\b/i.test(name)) return FESTIVAL_POSTERS.light;
    if (/\bbooks?\b/i.test(name)) return FESTIVAL_POSTERS.books;
    return FESTIVAL_POSTERS.general;
  }
  if (category === 'sports') {
    const about = `${seed.replaceAll('-', ' ')} ${name}`;
    return SPORTS_POSTERS[SPORTS.find(([pattern]) => pattern.test(about))?.[1] ?? 'general'];
  }
  return photoFor(seed, category).src;
}
