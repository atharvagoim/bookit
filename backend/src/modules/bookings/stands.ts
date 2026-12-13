export type Ground = 'cricket' | 'football';

export interface Stand {
  code: string;
  name: string;
  /** Times the event's ticket price; the cheapest stand is 1, so "From ₹X" stays true. */
  factor: number;
  /** Per cent of the ground's seats. */
  share: number;
}

export type Show = 'concert' | 'comedy';

/**
 * Ticket types for shows, dearest first. A share below 100 caps a type; the cheapest takes
 * whatever is left, so it has no cap of its own.
 */
export const TIERS: Record<Show, Stand[]> = {
  concert: [
    { code: 'VIP', name: 'VIP', factor: 3, share: 10 },
    { code: 'GOLD', name: 'Gold', factor: 1.75, share: 20 },
    { code: 'GEN', name: 'General', factor: 1, share: 100 },
  ],
  comedy: [
    { code: 'FRONT', name: 'Front Row', factor: 1.6, share: 20 },
    { code: 'REG', name: 'Regular', factor: 1, share: 100 },
  ],
};

export const showOf = (event: { category: string }): Show | null =>
  event.category === 'concert' || event.category === 'comedy' ? event.category : null;

/** Seats each type may sell, rounded up so a small room still has one of each. */
export const tierCapacities = (show: Show, totalSeats: number) =>
  new Map(TIERS[show].map(({ code, share }) => [code, Math.ceil((totalSeats * share) / 100)]));

export const STANDS: Record<Ground, Stand[]> = {
  cricket: [
    { code: 'PAV', name: 'Pavilion Stand', factor: 4, share: 10 },
    { code: 'ELITE', name: 'Elite Lounge', factor: 3.5, share: 6 },
    { code: 'CLUB', name: 'Club House', factor: 2.5, share: 8 },
    { code: 'EAST', name: 'East Stand', factor: 2, share: 16 },
    { code: 'WEST', name: 'West Stand', factor: 2, share: 16 },
    { code: 'NORTH', name: 'North Stand', factor: 1.5, share: 14 },
    { code: 'SOUTH', name: 'South Stand', factor: 1.5, share: 14 },
    { code: 'UPPER', name: 'Upper Stand', factor: 1, share: 16 },
  ],
  football: [
    { code: 'MAIN', name: 'Main Stand', factor: 2.4, share: 24 },
    { code: 'EAST', name: 'East Stand', factor: 1.7, share: 20 },
    { code: 'WEST', name: 'West Stand', factor: 1.7, share: 20 },
    { code: 'NORTH', name: 'North Stand', factor: 1, share: 18 },
    { code: 'SOUTH', name: 'South Stand', factor: 1, share: 18 },
  ],
};

/** Which kind of ground a sports event is played on, read from its code and name. */
export function groundOf(event: { category: string; eventCode: string; name: string }) {
  if (event.category !== 'sports') return null;
  const about = `${event.eventCode.replaceAll('-', ' ')} ${event.name}`;
  if (/cricket|\bipl\b|\bt20\b|test match|\bodi\b/i.test(about)) return 'cricket';
  if (/football|derby|\bisl\b/i.test(about)) return 'football';
  return null;
}

/** Every seat goes to some stand: whole shares first, then the largest remainders. */
export function capacities(ground: Ground, totalSeats: number): Map<string, number> {
  const exact = STANDS[ground].map(({ code, share }) => ({
    code,
    seats: Math.floor((totalSeats * share) / 100),
    remainder: (totalSeats * share) % 100,
  }));
  let spare = totalSeats - exact.reduce((sum, s) => sum + s.seats, 0);
  for (const stand of [...exact].sort((a, b) => b.remainder - a.remainder)) {
    if (spare-- <= 0) break;
    stand.seats += 1;
  }
  return new Map(exact.map((s) => [s.code, s.seats]));
}

/** The stand's price from the event's, worked in paise so nothing is lost to rounding. */
export function standPrice(ticketPrice: string, { factor }: Stand): string {
  const paise = Math.round(
    (Math.round(Number(ticketPrice) * 100) * Math.round(factor * 100)) / 100,
  );
  return (paise / 100).toFixed(2);
}

/** Seats in a stand are stored as "PAV-12". */
export const standSeats = (code: string, taken: string[]) =>
  new Set(taken.filter((s) => s.startsWith(`${code}-`)).map((s) => Number(s.split('-')[1])));
