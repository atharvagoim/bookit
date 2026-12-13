import type { Category } from './types';

/** Mirrors groundOf in the API's stands.ts: which sports events have a stand map. */
export function groundOf(event: { category: Category; eventCode: string; name: string }) {
  if (event.category !== 'sports') return null;
  const about = `${event.eventCode.replaceAll('-', ' ')} ${event.name}`;
  if (/cricket|\bipl\b|\bt20\b|test match|\bodi\b/i.test(about)) return 'cricket';
  if (/football|derby|\bisl\b/i.test(about)) return 'football';
  return null;
}

/** Shows that sell ticket types. Mirrors showOf in the API. */
export const hasTiers = ({ category, ticketPrice }: { category: Category; ticketPrice: string }) =>
  (category === 'concert' || category === 'comedy') && Number(ticketPrice) > 0;

/**
 * "Pavilion Stand, seats 1, 2", "Seats A1, A2" or just "VIP"; empty when nothing was assigned.
 */
export function seatSummary({
  stand,
  seats,
  event,
}: {
  stand?: string | null;
  seats?: string[];
  event: { category: Category };
}) {
  if (!seats?.length) return '';
  if (!stand) return `Seats ${seats.join(', ')}`;
  // A show's numbers only count tickets of that type, so they are not shown as seats.
  if (event.category === 'concert' || event.category === 'comedy') return stand;
  return `${stand}, seats ${seats.map((s) => s.split('-')[1]).join(', ')}`;
}
