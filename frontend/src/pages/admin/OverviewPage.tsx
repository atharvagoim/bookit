import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { api, type AdminOverview } from '../../api/endpoints';
import { Icon, type IconName } from '../../components/Icon';
import { ErrorState, Loading } from '../../components/states';
import { Bars, ChartCard, Columns, Sparkline } from '../../features/admin/charts';
import { earned, RevenueChart } from '../../features/admin/RevenueChart';
import { EventImage } from '../../features/events/EventImage';
import { categoryLabel, formatDate } from '../../lib/format';

const PERIODS = [7, 30, 90];
const heading = 'font-sans text-base font-bold tracking-tight normal-case [font-stretch:100%]';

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
  trend,
  children,
}: {
  name: string;
  icon: IconName;
  value: number;
  tint: string;
  /** The figure day by day. */
  trend: number[];
  children: ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={name}
      className={`flex flex-col justify-between gap-2 rounded-2xl p-3 sm:p-4 ${tint}`}
    >
      <div>
        <p className="text-xl font-bold sm:text-2xl">{value.toLocaleString('en-IN')}</p>
        <p className="text-ink/75 text-xs sm:text-sm">{name}</p>
      </div>
      <Sparkline values={trend} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="bg-card grid size-8 place-items-center rounded-lg max-sm:hidden">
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
    className="h-10 w-7.5 shrink-0 rounded-md object-cover"
  />
);

function TopEvents({ events }: { events: AdminOverview['topEvents'] }) {
  return (
    <section aria-labelledby="top-events" className="panel p-4">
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
                <td className="py-2 pr-3">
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
                <td className="py-2 text-right tabular-nums">{event.tickets}</td>
                <td className="py-2 pl-3 text-right font-semibold tabular-nums">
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
    <section aria-labelledby="nearly-full" className="panel p-4">
      <h2 id="nearly-full" className={heading}>
        Nearly full
      </h2>
      {events.length === 0 ? (
        <p className="text-muted mt-2 text-sm">No upcoming event is close to full.</p>
      ) : (
        <ul className="divide-line mt-2 divide-y">
          {events.map((event) => (
            <li key={event.id} className="flex items-center gap-3 py-2">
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

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const QUARTERS = ['0–24%', '25–49%', '50–74%', '75–100%'];
const NO_SALES = 'No sales in this period.';

const toBar = (label: string, { revenue, tickets }: { revenue: string; tickets: number }) => ({
  label,
  value: Number(revenue),
  shown: earned(revenue),
  more: `${tickets} ticket${tickets === 1 ? '' : 's'}`,
});

function Charts({ categories, cities, weekdays, filling }: AdminOverview) {
  return (
    <div className="grid gap-3 sm:gap-4 md:grid-cols-2">
      <ChartCard
        title="Revenue by category"
        about="Confirmed bookings in this period"
        empty={!categories.length && NO_SALES}
      >
        <Bars bars={categories.map((c) => toBar(categoryLabel(c.category), c))} />
      </ChartCard>
      <ChartCard
        title="Revenue by city"
        about="Confirmed bookings in this period"
        empty={!cities.length && NO_SALES}
      >
        <Bars bars={cities.map((c) => toBar(c.city, c))} />
      </ChartCard>
      <ChartCard
        title="When people book"
        about="Bookings by day of the week"
        empty={weekdays.every((d) => !d.bookings) && NO_SALES}
      >
        <Columns
          bars={weekdays.map(({ weekday, bookings }) => ({
            label: WEEKDAYS[weekday - 1]!,
            value: bookings,
            shown: String(bookings),
          }))}
        />
      </ChartCard>
      <ChartCard
        title="How full upcoming events are"
        about="Number of events, by seats sold"
        empty={filling.every((count) => !count) && 'No upcoming events.'}
      >
        <Columns
          bars={filling.map((count, i) => ({
            label: QUARTERS[i]!,
            value: count,
            shown: String(count),
          }))}
        />
      </ChartCard>
    </div>
  );
}

function Latest({ bookings }: { bookings: AdminOverview['latest'] }) {
  return (
    <ChartCard
      title="Latest bookings"
      about="Newest first"
      empty={!bookings.length && 'No bookings yet.'}
    >
      <ul className="divide-line divide-y">
        {bookings.map((booking) => (
          <li key={booking.id} className="flex items-center gap-3 py-2 text-sm first:pt-0">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{booking.name}</p>
              <p className="text-muted text-xs">
                {booking.tickets} ticket{booking.tickets === 1 ? '' : 's'} ·{' '}
                {formatDate(booking.bookedAt)}
              </p>
            </div>
            {booking.status === 'cancelled' && (
              <span className="bg-ink/5 text-muted rounded-full px-2 py-0.5 text-xs font-semibold">
                Cancelled
              </span>
            )}
            <span className="font-semibold tabular-nums">{earned(booking.total)}</span>
          </li>
        ))}
      </ul>
      <Link to="/admin/bookings" className="mt-2 text-sm font-semibold hover:underline">
        See all
      </Link>
    </ChartCard>
  );
}

function SummaryCard() {
  return (
    <section
      aria-labelledby="summary"
      className="dark-surface flex items-center gap-4 overflow-hidden rounded-2xl bg-[#19191e] p-4 text-white"
    >
      <div className="min-w-0 flex-1">
        <h2 id="summary" className={heading}>
          What do the numbers mean?
        </h2>
        <p className="mt-0.5 max-w-xs text-xs text-white/75 max-sm:hidden">
          Have the AI sum up a period: what did well, and what needs a look.
        </p>
      </div>
      <Link to="/admin/insights" className="btn-light min-h-9 shrink-0 px-4">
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
    <div className="space-y-3 sm:space-y-4">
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
        <p className="text-muted text-xs">vs the {query.data.days} days before</p>
      </div>

      <div
        className={`space-y-3 transition-opacity sm:space-y-4 ${query.isPlaceholderData ? 'opacity-50' : ''}`}
      >
        <div className="grid gap-3 sm:gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div role="group" aria-label="Revenue" className="bg-tint-sky rounded-2xl p-4">
            <p className="mb-9 flex flex-wrap items-baseline gap-x-3 text-sm">
              <span className="text-3xl font-bold tracking-tight">{earned(current.revenue)}</span>
              <span className="text-ink/75">Revenue</span>
              <span className="font-semibold">
                <Change now={Number(current.revenue)} before={Number(previous.revenue)} />
              </span>
            </p>
            <RevenueChart daily={daily} />
          </div>
          <div className="grid gap-3 sm:gap-4 xl:grid-rows-[auto_1fr]">
            <div className="grid grid-cols-3 gap-3 sm:gap-4">
              <Stat
                name="Bookings"
                icon="ticket"
                value={current.bookings}
                trend={daily.map((d) => d.bookings)}
                tint="bg-tint-lilac"
              >
                <Change now={current.bookings} before={previous.bookings} />
              </Stat>
              <Stat
                name="Tickets sold"
                icon="user"
                value={current.tickets}
                trend={daily.map((d) => d.tickets)}
                tint="bg-tint-mint"
              >
                <Change now={current.tickets} before={previous.tickets} />
              </Stat>
              <Stat
                name="Cancellations"
                icon="close"
                value={current.cancellations}
                trend={daily.map((d) => d.cancellations)}
                tint="bg-tint-sand"
              >
                <Change now={current.cancellations} before={previous.cancellations} good="down" />
              </Stat>
            </div>
            <SummaryCard />
          </div>
        </div>

        {/* Two columns that fill on their own, so neither leaves a hole beside the other. */}
        <div className="grid items-start gap-3 sm:gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="grid gap-3 sm:gap-4">
            <Charts {...query.data} />
            <TopEvents events={topEvents} />
          </div>
          <div className="grid gap-3 sm:gap-4">
            <Latest bookings={query.data.latest} />
            <NearlyFull events={nearlyFull} />
          </div>
        </div>
      </div>
    </div>
  );
}
