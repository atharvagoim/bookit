import { Icon } from '../../components/Icon';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api } from '../../api/endpoints';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { Pagination } from '../../components/Pagination';
import { EmptyState, ErrorState, Loading, Notice } from '../../components/states';
import { formatDate, formatMoney, hasStarted } from '../../lib/format';
import type { EventDetails } from '../../lib/types';
import { AdminNav } from './AdminNav';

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

export function InventoryPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  // Asked for once the typing pauses, not at every letter.
  const [term, setTerm] = useState('');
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
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Admin dashboard</h1>
        <Link to="/admin/events/new" className="btn-primary">
          <Icon name="plus" className="mr-1.5" />
          New event
        </Link>
      </div>
      <AdminNav />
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
          <ul className="space-y-3">
            {events.data.data.map((event) => {
              const sold = event.totalSeats - event.availableSeats;
              return (
                <li
                  key={event.id}
                  className="panel grid items-center gap-4 p-5 md:grid-cols-[2fr_1.2fr_auto]"
                >
                  <div>
                    <h2 className="text-lg font-bold">{event.name}</h2>
                    <p className="text-muted text-sm">
                      {event.eventCode} · {formatDate(event.eventDate)}
                      {hasStarted(event.eventDate) && ' · Past'}
                    </p>
                    <p className="text-sm">{formatMoney(event.ticketPrice)}</p>
                  </div>
                  <div>
                    <p className="mb-1 text-sm">
                      <strong>{sold}</strong> sold · {event.availableSeats} of {event.totalSeats}{' '}
                      left
                    </p>
                    <meter
                      className="h-3 w-full"
                      min={0}
                      max={event.totalSeats || 1}
                      value={sold}
                      aria-label={`Seats sold for ${event.name}`}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn-secondary"
                      aria-label={`Add seats to ${event.name}`}
                      onClick={() => setAction({ kind: 'seats', event })}
                    >
                      <Icon name="plus" className="mr-1.5" />
                      Add seats
                    </button>
                    <Link
                      to={`/admin/events/${event.id}/edit`}
                      className="btn-secondary"
                      aria-label={`Edit ${event.name}`}
                    >
                      <Icon name="edit" className="mr-1.5" />
                      Edit
                    </Link>
                    <button
                      type="button"
                      className="btn-danger"
                      aria-label={`Delete ${event.name}`}
                      onClick={() => setAction({ kind: 'delete', event })}
                    >
                      <Icon name="trash" className="mr-1.5" />
                      Delete
                    </button>
                  </div>
                </li>
              );
            })}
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
