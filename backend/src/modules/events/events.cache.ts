import { noCache, type ReadCache } from '../../shared/cache.js';

export interface EventCacheTtls {
  listSeconds: number;
  detailSeconds: number;
  /** Seat counts change with every booking, so they are kept only for a moment. */
  seatsSeconds?: number;
}

/** Short for lists, because "upcoming" moves with the clock as well as with writes. */
export const DEFAULT_EVENT_TTLS: Required<EventCacheTtls> = {
  listSeconds: 60,
  detailSeconds: 300,
  seatsSeconds: 4,
};

const LIST = 'events:list';
const SEATS = 'events:seats';
const detail = (eventId: string) => `events:detail:${eventId}`;

export type SeatCounts = Record<string, number>;

/**
 * Everything the app knows about caching events: what is cached, for how long, and what a change
 * invalidates. Only public event data goes in; bookings and accounts are never cached.
 *
 * Event data and seat counts are kept apart. Bookings, cancellations and seat holds change only the
 * count, which is cached for a few seconds and never invalidated, so a rush of bookings leaves the
 * cached lists and events in place exactly when they are most read. Booking itself never reads
 * any of this: it locks the event row.
 */
export class EventCache {
  private readonly ttls: Required<EventCacheTtls>;

  constructor(
    private readonly cache: ReadCache = noCache,
    ttls: EventCacheTtls = DEFAULT_EVENT_TTLS,
  ) {
    this.ttls = { ...DEFAULT_EVENT_TTLS, ...ttls };
  }

  list<T>(query: unknown, load: () => Promise<T>) {
    return this.cache.cached(LIST, query, this.ttls.listSeconds, load);
  }

  detail<T>(eventId: string, load: () => Promise<T>) {
    return this.cache.cached(detail(eventId), null, this.ttls.detailSeconds, load);
  }

  /** Seat counts for these events, at most a few seconds old. Null when nothing is cached. */
  async seats(eventIds: string[], load: () => Promise<SeatCounts>): Promise<SeatCounts | null> {
    if (this.cache === noCache || !eventIds.length) return null;
    return this.cache.cached(SEATS, [...eventIds].sort(), this.ttls.seatsSeconds, load);
  }

  /**
   * Call after a committed change to an event itself: created, edited, deleted, a cover or seats
   * added. Without an id, only listings changed (a new event). Not for bookings.
   */
  changed(eventId?: string) {
    return this.cache.invalidate(LIST, SEATS, ...(eventId ? [detail(eventId)] : []));
  }
}
