import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api } from '../api/endpoints';
import { cityStore } from '../api/city-store';
import { Pagination } from '../components/Pagination';
import { EmptyState, ErrorState, Loading } from '../components/states';
import { EventGrid } from '../features/events/EventGrid';
import { FilterSidebar, FiltersButton } from '../features/events/FilterSidebar';
import { readFilters, toSearchParams, type Filters } from '../features/events/filters';
import { SortMenu } from '../features/events/SortMenu';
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
  // Ordering is not a filter: it stays when filters change or are cleared.
  const sort = params.get('sort') ?? '';
  const sorted: Record<string, string> = sort ? { sort } : {};
  const search = { ...toSearchParams(filters), ...sorted, page: String(page) };
  const filtered = Object.values(filters).some(Boolean);
  const [filtersShown, setFiltersShown] = useState(false);
  const filtersId = useId();

  const events = useQuery({
    queryKey: ['events', search],
    queryFn: () => api.searchEvents(search),
    placeholderData: keepPreviousData,
  });

  // Searching happens in the top bar; this only returns to the full list.
  function showAll() {
    cityStore.set('');
    setParams(sorted);
  }

  function change(values: Partial<Filters>) {
    const next = { ...filters, ...values };
    // A new choice starts again from the first page.
    const chosen = Object.entries(next).filter(([, value]) => value);
    setParams({ ...Object.fromEntries(chosen), ...sorted });
  }

  function changeSort(next: string) {
    setParams((current) => {
      if (next) current.set('sort', next);
      else current.delete('sort');
      current.delete('page');
      return current;
    });
  }

  const showAllButton = (
    <button type="button" className="btn-secondary min-h-9" onClick={showAll}>
      Show all events
    </button>
  );

  return (
    <>
      <h1 className="sr-only">Upcoming events</h1>
      {/* Phones read top to bottom: toolbar, filters, events. Wide screens put filters aside. */}
      <div className="grid gap-4 lg:grid-cols-[16rem_1fr] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8">
        <div className="flex flex-wrap items-center gap-3 lg:col-start-2 lg:row-start-1">
          {events.data && events.data.data.length > 0 && (
            <p
              className="text-muted order-last w-full text-sm lg:order-first lg:w-auto"
              aria-live="polite"
            >
              {events.data.meta.total} event{events.data.meta.total === 1 ? '' : 's'}
            </p>
          )}
          <SortMenu value={sort} onChange={changeSort} className="lg:ml-auto" />
          <FiltersButton
            shown={filtersShown}
            controls={filtersId}
            onToggle={() => setFiltersShown(!filtersShown)}
          />
        </div>
        <FilterSidebar
          id={filtersId}
          shown={filtersShown}
          className="lg:col-start-1 lg:row-span-2 lg:row-start-1"
          filters={filters}
          onChange={change}
        />
        <div className="min-w-0 lg:col-start-2">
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
