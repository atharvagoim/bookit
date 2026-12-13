/** What the scoring looks at: nothing about the customer beyond the events they booked. */
export interface Candidate {
  id: string;
  name: string;
  venue: string;
  category: string;
  ticketPrice: string;
  description: string;
}

/** Kind matters most, then the city, then price and subject. */
const WEIGHTS = { category: 4, city: 2, price: 1, words: 1 };

const city = (venue: string) => venue.split(',').pop()!.trim().toLowerCase();

const words = (event: Candidate) =>
  new Set(
    `${event.name} ${event.description}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      // Short words say nothing about a subject.
      .filter((word) => word.length > 3),
  );

/** How much of the booked history shares this value. */
const share = (history: Candidate[], matches: (past: Candidate) => boolean) =>
  history.filter(matches).length / history.length;

function score(event: Candidate, history: Candidate[], average: number, liked: Set<string>) {
  const price = Math.abs(Number(event.ticketPrice) - average) / Math.max(average, 1);
  const mine = [...words(event)];
  return (
    WEIGHTS.category * share(history, (p) => p.category === event.category) +
    WEIGHTS.city * share(history, (p) => city(p.venue) === city(event.venue)) +
    WEIGHTS.price * (1 - Math.min(1, price)) +
    WEIGHTS.words * (mine.length ? mine.filter((w) => liked.has(w)).length / mine.length : 0)
  );
}

/** A fair shuffle of a copy. */
function shuffle<T>(list: T[], random: () => number) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

/**
 * Ranks the candidates by how like them the booked events are. With nothing booked there is
 * nothing to compare, so a random few are offered instead.
 */
export function recommend<T extends Candidate>(
  history: Candidate[],
  candidates: T[],
  { limit = 8, random = Math.random }: { limit?: number; random?: () => number } = {},
): { basis: 'history' | 'random'; events: T[] } {
  if (!history.length) {
    return { basis: 'random', events: shuffle(candidates, random).slice(0, limit) };
  }
  const average = history.reduce((sum, e) => sum + Number(e.ticketPrice), 0) / history.length;
  const liked = new Set(history.flatMap((e) => [...words(e)]));
  const ranked = candidates
    .map((event) => ({ event, score: score(event, history, average, liked) }))
    // Sorting is stable, so equal scores stay in the order given: soonest first.
    .sort((a, b) => b.score - a.score);
  return { basis: 'history', events: ranked.slice(0, limit).map((r) => r.event) };
}
