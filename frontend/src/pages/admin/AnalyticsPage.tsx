import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, type AnalyticsAnswer } from '../../api/endpoints';
import { Field } from '../../components/Field';
import { ResultTable } from '../../components/ResultTable';
import { Notice } from '../../components/states';

/** Which period the report covered. Occupancy looks at upcoming events, so it has no range. */
function describePeriod({ intent, from, to }: AnalyticsAnswer['query']) {
  if (intent === 'occupancy_by_event') return 'upcoming events';
  if (from && to) return `${from} to ${to}`;
  if (from) return `from ${from} onwards`;
  if (to) return `up to ${to}`;
  return 'all time';
}

function Answer({ answer }: { answer: AnalyticsAnswer }) {
  return (
    <section aria-label="Answer" className="mt-6 space-y-3">
      <p className="text-muted text-sm">
        Report used: {answer.title}, {describePeriod(answer.query)}
      </p>
      {answer.rows.length === 0 ? (
        <Notice tone="success">No data for that question and period.</Notice>
      ) : (
        <ResultTable label={answer.title} columns={answer.columns} rows={answer.rows} />
      )}
      <p className="text-muted text-xs">
        The AI chose the report; the figures come straight from the database.
      </p>
    </section>
  );
}

/** Each is answered by one of the reports the server knows. */
const STARTERS = [
  'Which events earned the most?',
  'How many bookings were cancelled?',
  'How full are the upcoming events?',
  'What was the revenue this month?',
];

export function AnalyticsPage() {
  const [question, setQuestion] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const analytics = useMutation({ mutationFn: api.askAnalytics });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!question.trim()) {
      setProblem('Type a question first, for example “Which event earned the most this month?”.');
      return;
    }
    setProblem(null);
    analytics.mutate(question.trim());
  }

  return (
    <section>
      <div className="mb-4 flex flex-wrap gap-2">
        {STARTERS.map((starter) => (
          <button
            key={starter}
            type="button"
            disabled={analytics.isPending}
            onClick={() => {
              setQuestion(starter);
              setProblem(null);
              analytics.mutate(starter);
            }}
            className="border-line hover:border-ink/40 bg-card min-h-10 cursor-pointer rounded-full border px-4 text-sm font-medium"
          >
            {starter}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="panel grid gap-4 p-6">
        <Field label="Ask about your business">
          <input
            className="input"
            maxLength={300}
            placeholder="e.g. Which event earned the most this month?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
        </Field>
        {(problem || analytics.isError) && (
          <Notice tone="error">{problem ?? analytics.error?.message}</Notice>
        )}
        <div className="flex justify-end">
          <button type="submit" className="btn-primary" disabled={analytics.isPending}>
            {analytics.isPending ? 'Working…' : 'Ask'}
          </button>
        </div>
      </form>
      {analytics.isSuccess && <Answer answer={analytics.data} />}
    </section>
  );
}
