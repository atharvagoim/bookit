import { noCache, type ReadCache } from '../../shared/cache.js';

export interface EventCacheTtls {
  listSeconds: number;
  detailSeconds: number;
}

/** Short for lists, because "upcoming" moves with the clock as well as with writes. */
export const DEFAULT_EVENT_TTLS: EventCacheTtls = { listSeconds: 60, detailSeconds: 300 };

const LIST = 'events:list';
const detail = (eventId: string) => `events:detail:${eventId}`;

/**
 * Everything the app knows about caching events: what is cached, for how long, and what a change
 * invalidates. Only public event data goes in; bookings and accounts are never cached.
 */
export class EventCache {
  constructor(
    private readonly cache: ReadCache = noCache,
    private readonly ttls: EventCacheTtls = DEFAULT_EVENT_TTLS,
  ) {}

  list<T>(query: unknown, load: () => Promise<T>) {
    return this.cache.cached(LIST, query, this.ttls.listSeconds, load);
  }

  detail<T>(eventId: string, load: () => Promise<T>) {
    return this.cache.cached(detail(eventId), null, this.ttls.detailSeconds, load);
  }

  /** Call after a committed change. Without an id, only listings changed (a new event). */
  changed(eventId?: string) {
    return this.cache.invalidate(LIST, ...(eventId ? [detail(eventId)] : []));
  }
}
