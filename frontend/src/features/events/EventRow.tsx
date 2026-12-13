import type { EventDetails } from '../../lib/types';
import { EventCard } from './EventCard';

/** One row to swipe along on a phone; the usual grid once there is room. */
export function EventRow({ events }: { events: EventDetails[] }) {
  return (
    <ul className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 sm:grid sm:grid-cols-3 sm:gap-x-6 sm:gap-y-8 sm:overflow-visible sm:pb-0 xl:grid-cols-4">
      {events.map((event) => (
        // Narrow enough that the next card peeks in, which shows there is more.
        <li key={event.id} className="w-[44%] shrink-0 snap-start sm:w-auto sm:min-w-0">
          <EventCard event={event} />
        </li>
      ))}
    </ul>
  );
}
