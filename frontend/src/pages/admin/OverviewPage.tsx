import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { api, type AdminOverview } from '../../api/endpoints';
import { Icon, type IconName } from '../../components/Icon';
import { ErrorState, Loading } from '../../components/states';
import { earned, RevenueChart } from '../../features/admin/RevenueChart';
import { EventImage } from '../../features/events/EventImage';

const PERIODS = [7, 30, 90];
const heading = 'font-sans text-lg font-bold tracking-tight normal-case [font-stretch:100%]';

/** How a figure moved, in words as well as colour; `good` says which way is welcome. */
function Change({
  now,
  before,
  good = 'up',
}: {
  now: number;
  before: number;
  good?: 'up' | 'down';
}) {
  if (!before) return <span className="text-muted">{now ? 'None before' : 'No change'}</span>;
  const percent = Math.round(((now - before) / before) * 100);
  if (!percent) return <span className="text-muted">No change</span>;
  const way = percent > 0 ? 'up' : 'down';
  return (
    <span className={way === good ? 'text-moss' : 'text-flame-dark'}>
      {`${way === 'up' ? 'Up' : 'Down'} ${Math.abs(percent)}%`}
    </span>
  );
}

function Stat({
  name,
  icon,
  value,
  tint,
  children,
}: {
  name: string;
  icon: IconName;
  value: number;
  tint: string;
  children: ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={name}
      className={`flex flex-col justify-between gap-3 rounded-2xl p-3 sm:gap-5 sm:p-4 ${tint}`}
    >
      <div>
        <p className="text-2xl font-bold">{value.toLocaleString('en-IN')}</p>
        <p className="text-ink/75 text-xs sm:text-sm">{name}</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="bg-card grid size-10 place-items-center rounded-xl text-lg max-sm:hidden">
          <Icon name={icon} />
        </span>
        <span className="text-xs font-semibold sm:text-sm">{children}</span>
      </div>
    </div>
  );
}

const Thumb = ({
  event,
}: {
  event: AdminOverview['topEvents'][number] | AdminOverview['nearlyFull'][number];
}) => (
  <EventImage
    cover={event.cover}
    seed={event.eventCode}
    name={event.name}
    category={event.category}
    className="h-12 w-9 shrink-0 rounded-md object-cover"
  />
);

function TopEvents({ events }: { events: AdminOverview['topEvents'] }) {
  return (
    <section aria-labelledby="top-events" className="panel p-5">
      <h2 id="top-events" className={heading}>
        Top events
      </h2>
      {events.length === 0 ? (
        <p className="text-muted mt-3 text-sm">Nothing has sold in this period yet.</p>
      ) : (
        <table className="mt-3 w-full text-left text-sm">
          <thead className="text-muted text-xs">
            <tr>
              <th className="pb-2 font-medium">Event</th>
              <th className="pb-2 text-right font-medium">Tickets</th>
              <th className="pb-2 text-right font-medium">Revenue</th>
            </tr>
          </thead>
          <tbody className="divide-line divide-y">
            {events.map((event) => (
              <tr key={event.id}>
                <td className="py-2.5 pr-3">
                  <div className="flex items-center gap-3">
                    <Thumb event={event} />
                    <div className="min-w-0">
                      <Link
                        to={`/admin/events/${event.id}/edit`}
                        className="line-clamp-1 font-semibold hover:underline"
                      >
                        {event.name}
                      </Link>
                      <span className="text-muted text-xs">{event.eventCode}</span>
                    </div>
                  </div>
                </td>
                <td className="py-2.5 text-right tabular-nums">{event.tickets}</td>
                <td className="py-2.5 pl-3 text-right font-semibold tabular-nums">
                  {earned(event.revenue)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function NearlyFull({ events }: { events: AdminOverview['nearlyFull'] }) {
  return (
    <section aria-labelledby="nearly-full" className="panel p-5">
      <h2 id="nearly-full" className={heading}>
        Nearly full
      </h2>
      {events.length === 0 ? (
        <p className="text-muted mt-2 text-sm">No upcoming event is close to full.</p>
      ) : (
        <ul className="divide-line mt-2 divide-y">
          {events.map((event) => (
            <li key={event.id} className="flex items-center gap-3 py-2.5">
              <Thumb event={event} />
              <div className="min-w-0 flex-1">
                {/* To the list, where seats are added. */}
                <Link
                  to={`/admin/events?q=${encodeURIComponent(event.eventCode)}`}
                  className="line-clamp-1 text-sm font-semibold hover:underline"
                >
                  {event.name}
                </Link>
                <span className="text-muted text-xs">
                  {event.availableSeats
                    ? `${event.availableSeats} seat${event.availableSeats === 1 ? '' : 's'} left`
                    : 'Sold out'}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SummaryCard() {
  return (
    <section
      aria-labelledby="summary"
      className="dark-surface relative isolate overflow-hidden rounded-2xl bg-[#19191e] p-5 text-white"
    >
      <svg
        viewBox="0 0 200 160"
        aria-hidden="true"
        className="absolute -right-6 -bottom-8 -z-10 h-44 text-white/15"
      >
        {[0, 14, 28].map((turn) => (
          <path
            key={turn}
            d="M60 60h110v22a9 9 0 0 0 0 18v22H60v-22a9 9 0 0 0 0-18z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            transform={`rotate(${-turn} 120 110)`}
          />
        ))}
      </svg>
      <h2 id="summary" className={heading}>
        What do the numbers mean?
      </h2>
      <p className="mt-1 mb-4 max-w-xs text-sm text-white/75">
        Have the AI sum up a period: what did well, and what needs a look.
      </p>
      <Link to="/admin/insights" className="btn-light">
        Write a summary
      </Link>
    </section>
  );
}

export function OverviewPage() {
  const [days, setDays] = useState(30);
  const query = useQuery({
    queryKey: ['bookings', 'overview', days],
    queryFn: () => api.adminOverview(days),
    // The last figures stay, dimmed, while the next are fetched.
    placeholderData: keepPreviousData,
  });

  if (query.isPending) return <Loading label="Loading the overview" />;
  if (query.isError) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  const { current, previous, daily, topEvents, nearlyFull } = query.data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div
          role="group"
          aria-label="Period"
          className="bg-ink/5 inline-flex rounded-full p-1 text-sm font-semibold"
        >
          {PERIODS.map((period) => (
            <button
              key={period}
              type="button"
              aria-pressed={days === period}
              onClick={() => setDays(period)}
              className="text-muted aria-pressed:bg-ink aria-pressed:text-paper min-h-9 cursor-pointer rounded-full px-4"
            >
              {period} days
            </button>
          ))}
        </div>
        <p className="text-muted text-sm">Compared with the {query.data.days} days before</p>
      </div>

      <div
        className={`space-y-5 transition-opacity ${query.isPlaceholderData ? 'opacity-50' : ''}`}
      >
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div role="group" aria-label="Revenue" className="bg-tint-sky rounded-2xl p-5">
            <p className="text-4xl font-bold tracking-tight">{earned(current.revenue)}</p>
            <p className="mt-1 mb-8 flex gap-3 text-sm">
              <span className="text-ink/75">Revenue</span>
              <span className="font-semibold">
                <Change now={Number(current.revenue)} before={Number(previous.revenue)} />
              </span>
            </p>
            <RevenueChart daily={daily} />
          </div>
          <div className="grid gap-4 xl:grid-rows-[auto_1fr]">
            <div className="grid grid-cols-3 gap-3 sm:gap-4">
              <Stat name="Bookings" icon="ticket" value={current.bookings} tint="bg-tint-lilac">
                <Change now={current.bookings} before={previous.bookings} />
              </Stat>
              <Stat name="Tickets sold" icon="user" value={current.tickets} tint="bg-tint-mint">
                <Change now={current.tickets} before={previous.tickets} />
              </Stat>
              <Stat
                name="Cancellations"
                icon="close"
                value={current.cancellations}
                tint="bg-tint-sand"
              >
                <Change now={current.cancellations} before={previous.cancellations} good="down" />
              </Stat>
            </div>
            <SummaryCard />
          </div>
        </div>

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <TopEvents events={topEvents} />
          <NearlyFull events={nearlyFull} />
        </div>
      </div>
    </div>
  );
}
