import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api, type Recommendations } from '../api/endpoints';
import { Field } from '../components/Field';
import { Notice } from '../components/states';
import { categoryLabel, formatDate, formatMoney } from '../lib/format';

function Results({ result }: { result: Recommendations }) {
  const { categories, averagePrice } = result.basedOn;
  return (
    <section aria-label="Recommendations" className="mt-6 space-y-4">
      {categories.length > 0 && (
        <p className="text-muted text-sm">
          Based on your bookings:{' '}
          {categories.map((c) => `${c.category} (${c.bookings})`).join(', ')}
          {averagePrice ? `, average ticket ${formatMoney(averagePrice)}` : ''}.
        </p>
      )}
      {result.recommendations.length === 0 ? (
        <Notice tone="success">{result.message ?? 'No recommendations this time.'}</Notice>
      ) : (
        <ul className="space-y-4">
          {result.recommendations.map(({ event, reason }) => (
            <li key={event.id} className="panel p-5">
              <h2 className="text-lg font-bold">
                <Link to={`/events/${event.id}`} className="underline-offset-2 hover:underline">
                  {event.name}
                </Link>
              </h2>
              <p className="text-muted text-sm">
                {categoryLabel(event.category)} · {event.venue} · {formatDate(event.eventDate)} ·{' '}
                {formatMoney(event.ticketPrice)}
              </p>
              <p className="mt-2">{reason}</p>
            </li>
          ))}
        </ul>
      )}
      <p className="text-muted text-xs">Suggested by AI from events that are open for booking.</p>
    </section>
  );
}

export function RecommendationsPage() {
  const [budget, setBudget] = useState('');
  const [notes, setNotes] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const recommend = useMutation({ mutationFn: api.recommendEvents });

  function submit(e: FormEvent) {
    e.preventDefault();
    const amount = budget.trim() === '' ? undefined : Number(budget);
    if (amount !== undefined && !(Number.isFinite(amount) && amount > 0 && amount <= 1_000_000)) {
      setProblem('Enter a budget above zero, for example 500, or leave it empty.');
      return;
    }
    setProblem(null);
    recommend.mutate({
      ...(amount === undefined ? {} : { budget: amount }),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
  }

  return (
    <section className="mx-auto max-w-2xl">
      <h1 className="mb-2 text-3xl font-extrabold">Recommended for you</h1>
      <p className="text-muted mb-6">
        Suggestions based on what you have booked before, your budget and anything you tell us.
      </p>
      <form onSubmit={submit} className="panel grid gap-4 p-6">
        <Field label="Budget per ticket (₹)">
          <input
            className="input"
            inputMode="decimal"
            placeholder="Optional, e.g. 500"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
          />
        </Field>
        <Field label="Anything we should know?">
          <input
            className="input"
            maxLength={200}
            placeholder="Optional, e.g. I like live music"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
        {(problem || recommend.isError) && (
          <Notice tone="error">{problem ?? recommend.error?.message}</Notice>
        )}
        <div className="flex justify-end">
          <button type="submit" className="btn-primary" disabled={recommend.isPending}>
            {recommend.isPending ? 'Thinking…' : 'Recommend events'}
          </button>
        </div>
      </form>
      {recommend.isSuccess && <Results result={recommend.data} />}
    </section>
  );
}
