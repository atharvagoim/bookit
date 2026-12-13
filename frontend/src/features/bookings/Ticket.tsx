import { Icon, type IconName } from '../../components/Icon';
import { categoryLabel, formatDate, formatMoney, formatShortDate } from '../../lib/format';
import { seatSummary } from '../../lib/ground';
import type { Booking } from '../../lib/types';
import { EventImage } from '../events/EventImage';
import { MockQr } from './MockQr';

const timeOf = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { timeStyle: 'short' }).format(new Date(iso));

function Fact({
  icon,
  label,
  value,
  wide,
}: {
  icon: IconName;
  label: string;
  value: string;
  wide?: boolean;
}) {
  return (
    <div className={wide ? 'col-span-2' : undefined}>
      <dt className="text-muted text-[0.65rem] font-semibold tracking-widest uppercase">
        <Icon name={icon} className="mr-1" />
        {label}
      </dt>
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
  return (
    // Two pieces of paper meeting at the tear, each with its corners bitten out there.
    <article className="ticket-paper">
      <div className="tear-below rounded-t-2xl bg-white">
        <header className="flex gap-3 p-4 pr-11">
          <EventImage
            cover={event.cover}
            seed={event.eventCode}
            name={event.name}
            category={event.category}
            className="h-fit w-14 shrink-0 rounded-md"
          />
          <div className="min-w-0">
            <p className="text-muted text-[0.65rem] font-semibold tracking-widest uppercase">
              Bookit e-ticket · {categoryLabel(event.category)}
            </p>
            <h3 className="mt-1 text-base leading-tight font-bold">{event.name}</h3>
            <p className="text-muted mt-1 text-xs">{event.venue}</p>
          </div>
        </header>

        <dl className="border-line mx-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t py-3">
          <Fact icon="calendar" label="Date" value={formatShortDate(event.eventDate)} />
          <Fact icon="clock" label="Time" value={timeOf(event.eventDate)} />
          {places && <Fact icon="ticket" label="Seating" value={places} wide />}
          {holder && <Fact icon="user" label="Name" value={holder} />}
          <Fact icon="rupee" label="Paid" value={formatMoney(booking.totalPrice)} />
          <Fact icon="check" label="Booked" value={formatDate(booking.bookedAt)} wide />
        </dl>
      </div>

      <div className="tear-above rounded-b-2xl bg-white">
        <div className="mx-4 border-t-2 border-dashed border-zinc-300" />
        <div className="flex flex-col items-center gap-1.5 p-3 text-center">
          <p className="poster text-xl">Admits {booking.tickets}</p>
          {cancelled ? (
            <p className="text-flame-dark font-bold">This ticket was cancelled</p>
          ) : (
            <>
              <MockQr value={booking.id} className="size-28 fill-black" />
              <p className="text-muted text-xs">Show this at the entry</p>
            </>
          )}
          <p className="font-mono text-sm font-bold tracking-[0.3em]">{reference}</p>
        </div>
      </div>
    </article>
  );
}
