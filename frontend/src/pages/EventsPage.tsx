import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { api } from '../api/endpoints';
import { cityStore } from '../api/city-store';
import { Pagination } from '../components/Pagination';
import { EmptyState, ErrorState, Loading } from '../components/states';
import { EventGrid } from '../features/events/EventGrid';
import { FilterSidebar } from '../features/events/FilterSidebar';
import { readFilters, toSearchParams, type Filters } from '../features/events/filters';
import { categoryLabel } from '../lib/format';

/** The filters in words, so a narrowed list never looks like the whole list. */
function describe({ category, venue, name }: Filters): string {
  return [category && categoryLabel(category), venue, name && `“${name}”`]
    .filter(Boolean)
    .join(' · ');
}

export function EventsPage() {
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const page = Number(params.get('page')) || 1;
  const search = { ...toSearchParams(filters), page: String(page) };
  const filtered = Object.values(filters).some(Boolean);

  const events = useQuery({
    queryKey: ['events', search],
    queryFn: () => api.searchEvents(search),
    placeholderData: keepPreviousData,
  });

  // Searching happens in the top bar; this only returns to the full list.
  function showAll() {
    cityStore.set('');
    setParams({});
  }

  function change(values: Partial<Filters>) {
    const next = { ...filters, ...values };
    // A new choice starts again from the first page.
    setParams(Object.fromEntries(Object.entries(next).filter(([, value]) => value)));
  }

  const showAllButton = (
    <button type="button" className="btn-secondary min-h-9" onClick={showAll}>
      Show all events
    </button>
  );

  return (
    <>
      <h1 className="mb-6 text-3xl font-extrabold">Upcoming events</h1>
      <div className="grid gap-8 lg:grid-cols-[16rem_1fr]">
        <FilterSidebar filters={filters} onChange={change} />
        <div className="min-w-0">
          {filtered && !(events.data && events.data.data.length === 0) && (
            <div className="mb-6 flex flex-wrap items-center gap-3">
              <p role="status" aria-label="Filters in use" className="text-sm font-semibold">
                Showing: {describe(filters) || 'filtered events'}
              </p>
              {showAllButton}
            </div>
          )}

          {events.isPending ? (
            <Loading label="Searching" />
          ) : events.isError ? (
            <ErrorState error={events.error} onRetry={() => void events.refetch()} />
          ) : events.data.data.length === 0 ? (
            <EmptyState title="No events match">
              <p>Try another search or city from the top bar.</p>
              {filtered && showAllButton}
            </EmptyState>
          ) : (
            <>
              <p className="text-muted mb-4 text-sm" aria-live="polite">
                {events.data.meta.total} event{events.data.meta.total === 1 ? '' : 's'}
              </p>
              <EventGrid events={events.data.data} />
              <Pagination
                meta={events.data.meta}
                onChange={(next) =>
                  setParams((current) => {
                    current.set('page', String(next));
                    return current;
                  })
                }
              />
            </>
          )}
        </div>
      </div>
    </>
  );
}
