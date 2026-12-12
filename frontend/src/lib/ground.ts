import type { Category } from './types';

/** Mirrors groundOf in the API's stands.ts: which sports events have a stand map. */
export function groundOf(event: { category: Category; eventCode: string; name: string }) {
  if (event.category !== 'sports') return null;
  const about = `${event.eventCode.replaceAll('-', ' ')} ${event.name}`;
  if (/cricket|\bipl\b|\bt20\b|test match|\bodi\b/i.test(about)) return 'cricket';
  if (/football|derby|\bisl\b/i.test(about)) return 'football';
  return null;
}

/** "Pavilion Stand, seats 1, 2" or "Seats A1, A2"; empty when no seats were assigned. */
export function seatSummary({ stand, seats }: { stand?: string | null; seats?: string[] }) {
  if (!seats?.length) return '';
  if (!stand) return `Seats ${seats.join(', ')}`;
  return `${stand}, seats ${seats.map((s) => s.split('-')[1]).join(', ')}`;
}
