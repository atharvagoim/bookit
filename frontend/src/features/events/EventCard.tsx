import { Icon, categoryIcon } from '../../components/Icon';
import { Link } from 'react-router';
import { categoryLabel, formatPrice, formatShortDate } from '../../lib/format';
import type { EventDetails } from '../../lib/types';
import { availabilityBadge } from './Availability';
import { EventImage } from './EventImage';

/**
 * A poster with its date, then title, venue, category and price. The whole card opens the event
 * page (the title link is stretched over it), and booking happens there.
 */
export function EventCard({ event }: { event: EventDetails }) {
  const badge = availabilityBadge(event);
  return (
    <article className="lift group relative flex flex-col">
      <div className="bg-night relative overflow-hidden rounded-xl">
        <EventImage
          cover={event.cover}
          seed={event.eventCode}
          name={event.name}
          category={event.category}
          shape="portrait"
          className="block aspect-[2/3] w-full transition-transform group-hover:scale-105"
        />
        {badge && (
          <span className="bg-flame absolute top-0 right-0 rounded-bl-lg px-2 py-1 text-xs font-bold text-white uppercase">
            {badge}
          </span>
        )}
      </div>
      <p className="text-brand mt-2 text-xs font-semibold tracking-wide uppercase">
        <Icon name="calendar" className="mr-1.5" />
        {formatShortDate(event.eventDate)}
      </p>
      <h3 className="mt-1 line-clamp-2 font-sans text-base leading-snug font-semibold sm:text-lg">
        <Link to={`/events/${event.id}`} className="after:absolute after:inset-0">
          {event.name}
        </Link>
      </h3>
      <p className="text-ink/80 mt-1 truncate text-sm">
        <Icon name="pin" className="mr-1" />
        {event.venue}
      </p>
      <p className="text-muted mt-1 text-sm">
        <Icon name={categoryIcon(event.category)} className="mr-1" />
        {categoryLabel(event.category)}
      </p>
      <p className="text-moss mt-1 text-sm font-semibold">
        {Number(event.ticketPrice) > 0 ? `From ${formatPrice(event.ticketPrice)}` : 'Free'}
      </p>
    </article>
  );
}
