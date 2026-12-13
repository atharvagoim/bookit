import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, type InsightsAnswer } from '../../api/endpoints';
import { Field } from '../../components/Field';
import { ResultTable } from '../../components/ResultTable';
import { Notice } from '../../components/states';

const PERIODS = [7, 30, 90] as const;

function Points({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h2 className="mb-1 text-lg font-bold">{title}</h2>
      <ul className="list-disc space-y-1 pl-5">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function Answer({ answer }: { answer: InsightsAnswer }) {
  const { period, insight, figures } = answer;
  const comparisons = [
    figures.revenue,
    figures.cancellations,
    figures.categories,
    figures.topEvents,
  ];
  return (
    <section aria-label="Insights" className="mt-6 space-y-5">
      <p className="text-muted text-sm">
        {period.from} to {period.to}, compared with {period.previousFrom} to {period.previousTo}
      </p>
      <div className="panel space-y-4 p-6">
        <p>{insight.summary}</p>
        <Points title="Highlights" items={insight.highlights} />
        <Points title="Needs attention" items={insight.concerns} />
        <p className="text-muted text-xs">
          Written by AI from the figures below. Check them before acting.
        </p>
      </div>

      <h2 className="text-lg font-bold">Figures behind this summary</h2>
      {comparisons.map(({ current, previous }) => (
        <div key={current.title} className="space-y-2">
          <ResultTable label={`${current.title} (current period)`} {...current} />
          <ResultTable label={`${previous.title} (previous period)`} {...previous} />
        </div>
      ))}
      <ResultTable label={figures.occupancy.title} {...figures.occupancy} />
    </section>
  );
}

export function InsightsPage() {
  const [days, setDays] = useState<number>(30);
  const insights = useMutation({ mutationFn: api.generateInsights });

  function submit(e: FormEvent) {
    e.preventDefault();
    insights.mutate(days);
  }

  return (
    <section>
      <form onSubmit={submit} className="panel grid gap-4 p-6 sm:grid-cols-[1fr_auto] sm:items-end">
        <Field label="Period">
          <select className="input" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {PERIODS.map((value) => (
              <option key={value} value={value}>
                Last {value} days
              </option>
            ))}
          </select>
        </Field>
        <button type="submit" className="btn-primary" disabled={insights.isPending}>
          {insights.isPending ? 'Working…' : 'Generate insights'}
        </button>
      </form>
      {insights.isError && (
        <div className="mt-4">
          <Notice tone="error">{insights.error.message}</Notice>
        </div>
      )}
      {insights.isSuccess && <Answer answer={insights.data} />}
    </section>
  );
}
