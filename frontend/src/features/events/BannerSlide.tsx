import { Link } from 'react-router';
import { apiUrl } from '../../api/client';
import { imageFor } from '../../lib/artwork';
import { formatPrice, formatShortDate } from '../../lib/format';
import type { EventDetails } from '../../lib/types';
import { EventImage } from './EventImage';

/**
 * One 16:9 banner, all of it a link to its event. With its own picture that is all there is, as
 * the picture is expected to carry the words; without one it is made from the event's cover.
 */
export function BannerSlide({ event, image }: { event: EventDetails; image?: string | null }) {
  const picture = event.cover
    ? apiUrl(event.cover)
    : imageFor(event.eventCode, event.category, event.name);
  const price = Number(event.ticketPrice) === 0 ? 'Free' : `From ${formatPrice(event.ticketPrice)}`;

  return (
    <Link
      to={`/events/${event.id}`}
      className="dark-surface bg-ink relative isolate flex aspect-video items-center gap-4 overflow-hidden rounded-2xl p-3 text-white sm:gap-8 sm:rounded-3xl sm:px-16 sm:py-8"
    >
      {image ? (
        <>
          <img src={apiUrl(image)} alt="" className="absolute inset-0 size-full object-cover" />
          <span className="sr-only">
            {event.name} · {event.venue} · {price}
          </span>
          <span className="btn-light absolute right-3 bottom-3 min-h-9 sm:right-6 sm:bottom-6">
            Book now
          </span>
        </>
      ) : (
        <>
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
            <span className="mt-1 block text-sm font-semibold sm:text-lg">{price}</span>
            <span className="btn-light mt-2 min-h-9 sm:mt-4">Book now</span>
          </span>
        </>
      )}
    </Link>
  );
}
