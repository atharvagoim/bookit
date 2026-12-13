import { describe, expect, it } from 'vitest';
import { recommend, type Candidate } from '../../src/modules/recommendations/content-based.js';

const event = (id: string, overrides: Partial<Candidate> = {}): Candidate => ({
  id,
  name: `Event ${id}`,
  venue: 'Hall, Delhi',
  category: 'concert',
  ticketPrice: '500.00',
  description: '',
  ...overrides,
});
const ids = (list: Candidate[]) => list.map((e) => e.id);

describe('content-based recommendations', () => {
  const history = [
    event('h1', { category: 'comedy', venue: 'Club, Mumbai', ticketPrice: '400.00' }),
    event('h2', { category: 'comedy', venue: 'Bar, Mumbai', ticketPrice: '600.00' }),
  ];

  it('ranks by the kind of event, then the city, then the price', () => {
    const result = recommend(history, [
      event('other'),
      event('sameCity', { venue: 'Stage, Mumbai', ticketPrice: '5000.00' }),
      event('sameKind', { category: 'comedy', ticketPrice: '5000.00' }),
      event('both', { category: 'comedy', venue: 'Stage, Mumbai' }),
    ]);
    expect(result.basis).toBe('history');
    expect(ids(result.events)).toEqual(['both', 'sameKind', 'sameCity', 'other']);
  });

  it('separates otherwise equal events by price, then by words they share', () => {
    const past = [event('h', { name: 'Jazz Nights', ticketPrice: '500.00' })];
    expect(
      ids(
        recommend(past, [
          event('dear', { ticketPrice: '9000.00' }),
          event('near', { ticketPrice: '550.00' }),
        ]).events,
      ),
    ).toEqual(['near', 'dear']);
    expect(
      ids(recommend(past, [event('plain'), event('worded', { name: 'Late Jazz' })]).events),
    ).toEqual(['worded', 'plain']);
  });

  it('keeps the order given for events that score the same, and stops at the limit', () => {
    const candidates = Array.from({ length: 12 }, (_, i) => event(`e${i}`));
    expect(ids(recommend(history, candidates, { limit: 3 }).events)).toEqual(['e0', 'e1', 'e2']);
  });

  it('picks at random when there is nothing to go on', () => {
    const candidates = ['a', 'b', 'c', 'd'].map((id) => event(id));
    const result = recommend([], candidates, { limit: 2, random: () => 0 });
    expect(result.basis).toBe('random');
    expect(result.events).toHaveLength(2);
    // A different draw gives a different pick, and the list given is left alone.
    expect(ids(recommend([], candidates, { limit: 2, random: () => 0.99 }).events)).not.toEqual(
      ids(result.events),
    );
    expect(ids(candidates)).toEqual(['a', 'b', 'c', 'd']);
  });
});
