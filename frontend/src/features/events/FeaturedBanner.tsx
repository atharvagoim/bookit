import { Link } from 'react-router';
import { apiUrl } from '../../api/client';
import { imageFor } from '../../lib/artwork';
import { formatPrice, formatShortDate } from '../../lib/format';
import type { EventDetails } from '../../lib/types';
import { useCity } from '../header/useCity';
import { EventImage } from './EventImage';

/** The soonest event that can still be booked, one in the visitor's city if there is one. */
function featured(events: EventDetails[], city: string) {
  const open = events.filter((e) => e.availableSeats > 0);
  return (city && open.find((e) => e.venue.includes(city))) || open[0];
}

/** A wide banner that is one big link to an event, made from that event's own cover. */
export function FeaturedBanner({ events }: { events: EventDetails[] }) {
  const event = featured(events, useCity());
  if (!event) return null;
  const picture = event.cover
    ? apiUrl(event.cover)
    : imageFor(event.eventCode, event.category, event.name);

  return (
    <section aria-label="Featured event" className="mb-6">
      <Link
        to={`/events/${event.id}`}
        className="dark-surface bg-ink relative isolate flex h-44 items-center gap-4 overflow-hidden rounded-2xl p-4 text-white sm:h-60 sm:gap-8 sm:rounded-3xl sm:p-6 lg:h-72"
      >
        {/* The cover again, blurred, to fill the width behind a tall poster. */}
        <img
          src={picture}
          alt=""
          className="absolute inset-0 -z-10 size-full scale-125 object-cover opacity-50 blur-2xl"
        />
        <EventImage
          cover={event.cover}
          seed={event.eventCode}
          name={event.name}
          category={event.category}
          className="h-full w-auto shrink-0 rounded-xl shadow-2xl"
        />
        <span className="min-w-0 flex-1">
          <span className="font-display line-clamp-2 text-xl font-extrabold sm:text-4xl lg:text-5xl">
            {event.name}
          </span>
          <span className="mt-1 block truncate text-sm text-white/85 sm:mt-3 sm:text-base">
            {formatShortDate(event.eventDate)} · {event.venue}
          </span>
          <span className="mt-1 block text-sm font-semibold sm:text-lg">
            {Number(event.ticketPrice) === 0 ? 'Free' : `From ${formatPrice(event.ticketPrice)}`}
          </span>
          <span className="btn-light mt-2 min-h-9 sm:mt-4">Book now</span>
        </span>
      </Link>
    </section>
  );
}
