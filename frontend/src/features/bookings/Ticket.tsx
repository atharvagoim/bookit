import { categoryLabel, formatDate, formatMoney, formatShortDate } from '../../lib/format';
import { seatSummary } from '../../lib/ground';
import type { Booking } from '../../lib/types';
import { EventImage } from '../events/EventImage';
import { MockQr } from './MockQr';

const timeOf = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { timeStyle: 'short' }).format(new Date(iso));

function Fact({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? 'col-span-2' : undefined}>
      <dt className="text-muted text-[0.65rem] font-semibold tracking-widest uppercase">{label}</dt>
      <dd className="text-sm font-bold break-words">{value}</dd>
    </div>
  );
}

/** A booking laid out as a paper ticket: the show on top, a tear line, and the stub to scan. */
export function Ticket({ booking, holder }: { booking: Booking; holder?: string }) {
  const { event } = booking;
  const cancelled = booking.status === 'cancelled';
  const reference = booking.id.slice(0, 8).toUpperCase();
  const places = seatSummary(booking);
  // Half circles bitten out of both edges, at the tear.
  const notch = 'bg-card absolute -top-3 size-6 rounded-full';

  return (
    <article className="overflow-hidden rounded-2xl bg-zinc-100">
      <header className="dark-surface bg-ink flex gap-3 p-4 text-white">
        <EventImage
          cover={event.cover}
          seed={event.eventCode}
          name={event.name}
          category={event.category}
          className="h-fit w-16 shrink-0 rounded-md"
        />
        <div className="min-w-0">
          <p className="text-[0.65rem] font-semibold tracking-widest text-white/70 uppercase">
            Bookit e-ticket · {categoryLabel(event.category)}
          </p>
          <h3 className="mt-1 text-lg leading-tight font-bold">{event.name}</h3>
          <p className="mt-1 text-sm text-white/80">{event.venue}</p>
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-4">
        <Fact label="Date" value={formatShortDate(event.eventDate)} />
        <Fact label="Time" value={timeOf(event.eventDate)} />
        {places && <Fact label="Seating" value={places} wide />}
        {holder && <Fact label="Name" value={holder} />}
        <Fact label="Paid" value={formatMoney(booking.totalPrice)} />
        <Fact label="Booked" value={formatDate(booking.bookedAt)} wide />
      </dl>

      <div className="relative border-t-2 border-dashed border-zinc-300">
        <span aria-hidden="true" className={`${notch} -left-3`} />
        <span aria-hidden="true" className={`${notch} -right-3`} />
        <div className="flex flex-col items-center gap-2 p-4 text-center">
          <p className="poster text-2xl">Admits {booking.tickets}</p>
          {cancelled ? (
            <p className="text-flame-dark font-bold">This ticket was cancelled</p>
          ) : (
            <>
              <div className="rounded-lg bg-white p-3">
                <MockQr value={booking.id} className="size-36 fill-black" />
              </div>
              <p className="text-muted text-xs">Show this at the entry</p>
            </>
          )}
          <p className="font-mono text-sm font-bold tracking-[0.3em]">{reference}</p>
        </div>
      </div>
    </article>
  );
}
