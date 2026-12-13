import { describe, expect, it } from 'vitest';
import { eventCategory } from '../../src/db/schema.js';
import { createEventSchema } from '../../src/modules/events/events.validators.js';
import { SAMPLE_DATA_NOTICE, seedEvents } from '../../scripts/seed-data.js';

const now = new Date('2027-01-10T08:00:00.000Z');
const events = seedEvents(now);
const cityOf = (venue: string) => venue.split(',').pop()!.trim();

describe('sample events', () => {
  it('is a rich catalogue: at least 75 events', () => {
    expect(events.length).toBeGreaterThanOrEqual(75);
  });

  it('has a unique event code on every event', () => {
    const codes = events.map((e) => e.eventCode);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('passes the same validation as an event an admin creates', () => {
    for (const event of events) {
      const result = createEventSchema.safeParse({
        eventCode: event.eventCode,
        name: event.name,
        venue: event.venue,
        category: event.category,
        description: event.description,
        eventDate: (event.eventDate as Date).toISOString(),
        ticketPrice: event.ticketPrice,
        totalSeats: event.totalSeats,
      });
      expect(result.success, `${event.eventCode}: ${JSON.stringify(result.error?.issues)}`).toBe(
        true,
      );
    }
  });

  it('covers every offered category with at least ten events each', () => {
    for (const category of eventCategory.enumValues.filter((c) => c !== 'conference')) {
      const count = events.filter((e) => e.category === category).length;
      expect(count, category).toBeGreaterThanOrEqual(10);
    }
  });

  it('has no conference events, a section the site no longer offers', () => {
    expect(events.filter((e) => e.category === 'conference')).toEqual([]);
  });

  it('spreads across at least twelve cities, each venue written as "venue, city"', () => {
    for (const event of events) expect(event.venue).toMatch(/^[^,]+, [^,]+$/);
    expect(new Set(events.map((e) => cityOf(e.venue))).size).toBeGreaterThanOrEqual(12);
  });

  it('dates every event in the future, within the next year, from the given day', () => {
    for (const event of events) {
      const days = ((event.eventDate as Date).getTime() - now.getTime()) / 86_400_000;
      expect(days, event.eventCode).toBeGreaterThan(0);
      expect(days, event.eventCode).toBeLessThanOrEqual(365);
    }
  });

  it('spreads dates out so the home page always has something coming soon', () => {
    const soon = events.filter(
      (e) => (e.eventDate as Date).getTime() - now.getTime() < 14 * 86_400_000,
    );
    expect(soon.length).toBeGreaterThanOrEqual(6);
  });

  it('starts every seat unsold', () => {
    for (const event of events) expect(event.availableSeats).toBe(event.totalSeats);
  });

  it('includes limited-seat and free events to show those states', () => {
    expect(events.filter((e) => e.totalSeats <= 10).length).toBeGreaterThanOrEqual(2);
    expect(events.filter((e) => Number(e.ticketPrice) === 0).length).toBeGreaterThanOrEqual(1);
  });

  it('lists the fourteen chosen films under the category shown as Movies', () => {
    const films = events.filter((e) => e.category === 'theatre');
    expect(films.map((e) => e.name)).toEqual([
      'Eetha',
      'Ramayana',
      'Vrushakarma',
      'Idupu Kayitham',
      'Maatrubhumi: May War Rest in Peace',
      'Spider-Man: Brand New Day',
      'Mayan: Beyond the Shadows',
      'The Hunger Games: Sunrise on the Reaping',
      'Godzilla Minus Zero',
      'Violent Night 2',
      'Dune: Part Two',
      'The Cat in the Hat',
      'Focker In-Law',
      'Above the Below',
    ]);
    // Nothing left over from the plays and screenings these replaced.
    for (const film of films) expect(film.description).toContain(film.name);
  });

  it('keeps the original sample events the screenshots and journeys rely on', () => {
    const codes = events.map((e) => e.eventCode);
    for (const code of ['CON-MONSOON', 'SPT-DERBY', 'THR-LANTERN', 'COM-OPENMIC']) {
      expect(codes).toContain(code);
    }
  });

  it('says plainly that dates, prices and line-ups are illustrative', () => {
    expect(SAMPLE_DATA_NOTICE).toMatch(/sample|illustrative/i);
    expect(SAMPLE_DATA_NOTICE).toMatch(/dates/i);
    expect(SAMPLE_DATA_NOTICE).toMatch(/prices/i);
  });
});
