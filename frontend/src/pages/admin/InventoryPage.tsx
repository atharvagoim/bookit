import { Icon } from '../../components/Icon';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api/endpoints';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { Pagination } from '../../components/Pagination';
import { EmptyState, ErrorState, Loading, Notice } from '../../components/states';
import { formatDate, formatMoney, hasStarted } from '../../lib/format';
import { EventImage } from '../../features/events/EventImage';
import type { EventDetails } from '../../lib/types';

type Action = { kind: 'seats' | 'delete'; event: EventDetails };

function ActionDialog({
  action,
  onClose,
  onDone,
}: {
  action: Action;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const [seats, setSeats] = useState('');
  const { kind, event } = action;
  const valid = /^[1-9]\d*$/.test(seats);

  const run = useMutation({
    mutationFn: async () => {
      if (kind === 'delete') await api.deleteEvent(event.id);
      else await api.addSeats(event.id, Number(seats));
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      onDone(
        kind === 'delete' ? `${event.name} deleted.` : `${seats} seats added to ${event.name}.`,
      );
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (kind === 'delete' || valid) run.mutate();
  }

  return (
    <Dialog title={kind === 'delete' ? 'Delete event?' : 'Add seats'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {kind === 'delete' ? (
          <p className="text-muted">
            {event.name} will be removed permanently. Events with bookings cannot be deleted.
          </p>
        ) : (
          <Field label={`Seats to add to ${event.name}`}>
            <input
              className="input"
              inputMode="numeric"
              value={seats}
              onChange={(e) => setSeats(e.target.value)}
            />
          </Field>
        )}
        {run.isError && <Notice tone="error">{run.error.message}</Notice>}
        <div className="flex justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Close
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={run.isPending || (kind === 'seats' && !valid)}
          >
            {kind === 'delete' ? 'Delete event' : 'Add seats'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

const STATES = {
  Past: 'bg-ink/5 text-muted',
  'On sale': 'bg-moss/10 text-moss',
  'Sold out': 'bg-flame/10 text-flame-dark',
};

function EventRow({
  event,
  onAct,
}: {
  event: EventDetails;
  onAct: (kind: Action['kind']) => void;
}) {
  const sold = event.totalSeats - event.availableSeats;
  const state = hasStarted(event.eventDate)
    ? 'Past'
    : event.availableSeats
      ? 'On sale'
      : 'Sold out';
  return (
    <li className="grid items-center gap-x-6 gap-y-3 p-4 md:grid-cols-[minmax(0,2fr)_minmax(8rem,1fr)_auto]">
      <div className="flex min-w-0 items-center gap-4">
        <EventImage
          cover={event.cover}
          seed={event.eventCode}
          name={event.name}
          category={event.category}
          className="h-16 w-11 shrink-0 rounded-lg object-cover"
        />
        <div className="min-w-0">
          <h2 className="truncate font-sans text-base font-semibold tracking-normal normal-case [font-stretch:100%]">
            {event.name}
          </h2>
          <p className="text-muted truncate text-xs">
            {event.eventCode} · {formatDate(event.eventDate)}
          </p>
          <p className="mt-1 flex items-center gap-2 text-xs font-semibold">
            {formatMoney(event.ticketPrice)}
            <span className={`rounded-full px-2 py-0.5 ${STATES[state]}`}>{state}</span>
          </p>
        </div>
      </div>
      <div>
        <p className="mb-1.5 text-xs tabular-nums">
          <strong>{sold}</strong> sold ·{' '}
          <span className="text-muted">
            {event.availableSeats} of {event.totalSeats} left
          </span>
        </p>
        <div
          role="meter"
          aria-label={`Seats sold for ${event.name}`}
          aria-valuemin={0}
          aria-valuemax={event.totalSeats || 1}
          aria-valuenow={sold}
          className="bg-brand/15 h-2 overflow-hidden rounded-full"
        >
          <div
            className="bg-brand h-full rounded-full"
            style={{ width: `${(sold / (event.totalSeats || 1)) * 100}%` }}
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-secondary min-h-9 px-3.5 text-xs"
          aria-label={`Add seats to ${event.name}`}
          onClick={() => onAct('seats')}
        >
          Add seats
        </button>
        <Link
          to={`/admin/events/${event.id}/edit`}
          className="btn-secondary min-h-9 px-3.5 text-xs"
          aria-label={`Edit ${event.name}`}
        >
          Edit
        </Link>
        <button
          type="button"
          className="btn-danger min-h-9 w-9 px-0"
          title="Delete"
          aria-label={`Delete ${event.name}`}
          onClick={() => onAct('delete')}
        >
          <Icon name="trash" />
        </button>
      </div>
    </li>
  );
}

export function InventoryPage() {
  const [page, setPage] = useState(1);
  // The overview links here with an event's code already filled in.
  const asked = useSearchParams()[0].get('q') ?? '';
  const [search, setSearch] = useState(asked);
  // Asked for once the typing pauses, not at every letter.
  const [term, setTerm] = useState(asked);
  useEffect(() => {
    const timer = setTimeout(() => {
      setTerm(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);
  const [action, setAction] = useState<Action | null>(null);
  const [message, setMessage] = useState('');
  const events = useQuery({
    queryKey: ['events', 'admin', page, term],
    queryFn: () => api.adminEvents(page, term),
    // The last list stays while the next one is fetched.
    placeholderData: keepPreviousData,
  });

  return (
    <section>
      <input
        type="search"
        aria-label="Search inventory"
        placeholder="Search by name or event code"
        className="input mb-4 max-w-md"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {message && (
        <div className="mb-4">
          <Notice tone="success">{message}</Notice>
        </div>
      )}

      {events.isPending ? (
        <Loading label="Loading inventory" />
      ) : events.isError ? (
        <ErrorState error={events.error} onRetry={() => void events.refetch()} />
      ) : events.data.data.length === 0 ? (
        <EmptyState title={term ? 'No events match' : 'No events yet'}>
          <p>
            {term ? 'Try another name or code.' : 'Create the first one to start selling tickets.'}
          </p>
        </EmptyState>
      ) : (
        <>
          <p className="text-muted mb-4 text-sm">{events.data.meta.total} events in total</p>
          <ul className="panel divide-line divide-y">
            {events.data.data.map((event) => (
              <EventRow key={event.id} event={event} onAct={(kind) => setAction({ kind, event })} />
            ))}
          </ul>
          <Pagination meta={events.data.meta} onChange={setPage} />
        </>
      )}

      {action && (
        <ActionDialog
          action={action}
          onClose={() => setAction(null)}
          onDone={(done) => {
            setAction(null);
            setMessage(done);
          }}
        />
      )}
    </section>
  );
}
