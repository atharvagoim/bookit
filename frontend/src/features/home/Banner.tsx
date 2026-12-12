import { useState } from 'react';
import { Link } from 'react-router';
import { categoryLabel, formatDate, formatPrice, hasStarted } from '../../lib/format';
import type { EventDetails } from '../../lib/types';
import { EventImage } from '../events/EventImage';

const arrow =
  'absolute top-1/2 -translate-y-1/2 flex size-10 cursor-pointer items-center justify-center rounded-full bg-white/90 text-2xl leading-none text-ink shadow hover:bg-white';

/** A photo banner of a few featured events. It moves only when asked, never on a timer. */
export function Banner({
  events,
  onBook,
}: {
  events: EventDetails[];
  onBook: (event: EventDetails) => void;
}) {
  const [index, setIndex] = useState(0);
  const current = index % events.length;
  const event = events[current]!;
  const many = events.length > 1;
  const go = (step: number) => setIndex((current + step + events.length) % events.length);

  return (
    <section
      aria-label="Featured events"
      aria-roledescription="carousel"
      className="dark-surface bg-ink relative isolate overflow-hidden rounded-3xl text-white"
    >
      <EventImage
        key={event.id}
        seed={event.eventCode}
        name={event.name}
        category={event.category}
        className="absolute inset-0 -z-20 size-full"
      />
      <div
        aria-hidden="true"
        className="from-ink/90 via-ink/50 to-ink/10 absolute inset-0 -z-10 bg-gradient-to-r"
      />
      <div
        aria-live="polite"
        className="flex min-h-[24rem] flex-col justify-end p-6 pb-14 sm:min-h-[28rem] sm:px-16"
      >
        <p className="text-sm font-bold tracking-widest uppercase opacity-85">
          {categoryLabel(event.category)}
        </p>
        <h2 className="mt-2 max-w-2xl text-5xl sm:text-7xl">{event.name}</h2>
        <p className="mt-3 text-white/85">
          {formatDate(event.eventDate)} · {event.venue} · {formatPrice(event.ticketPrice)}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            className="btn-light"
            disabled={event.availableSeats === 0 || hasStarted(event.eventDate)}
            aria-label={`Book ${event.name}`}
            onClick={() => onBook(event)}
          >
            {event.availableSeats === 0 ? 'Sold out' : 'Book now'}
          </button>
          <Link
            to={`/events/${event.id}`}
            className="btn-secondary border-white/50 text-white hover:border-white"
          >
            See details
          </Link>
        </div>
      </div>
      {many && (
        <>
          <button
            type="button"
            aria-label="Previous slide"
            onClick={() => go(-1)}
            className={`${arrow} left-3`}
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => go(1)}
            className={`${arrow} right-3`}
          >
            ›
          </button>
          <div className="absolute inset-x-0 bottom-4 flex justify-center gap-2">
            {events.map((item, i) => (
              <button
                key={item.id}
                type="button"
                aria-label={`Show slide ${i + 1}`}
                aria-current={i === current}
                onClick={() => setIndex(i)}
                className={`h-2 cursor-pointer rounded-full transition-all ${i === current ? 'w-6 bg-white' : 'w-2 bg-white/50'}`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
