import type { EventDetails } from '../../lib/types';
import { EventCard } from './EventCard';

export function EventGrid({ events }: { events: EventDetails[] }) {
  return (
    <ul className="stagger grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6 xl:grid-cols-4">
      {events.map((event) => (
        <li key={event.id} className="min-w-0">
          <EventCard event={event} />
        </li>
      ))}
    </ul>
  );
}
