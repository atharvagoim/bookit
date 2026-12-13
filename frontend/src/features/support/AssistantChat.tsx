import { useMutation } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api, type AssistantReply, type ChatTurn } from '../../api/endpoints';
import { Notice } from '../../components/states';
import { formatPrice, formatShortDate } from '../../lib/format';

const SUGGESTIONS = [
  'Comedy shows this month',
  'Events under ₹500',
  'Can I cancel my booking?',
  'What have I booked?',
];
/** How much of the chat goes with a follow-up question. The server accepts up to eight turns. */
const REMEMBERED = 6;

interface Exchange {
  question: string;
  reply: AssistantReply;
}

const asHistory = (chat: Exchange[]): ChatTurn[] =>
  chat
    .flatMap(({ question, reply }): ChatTurn[] => [
      { role: 'user', text: question },
      { role: 'assistant', text: reply.answer.slice(0, 2000) },
    ])
    .slice(-REMEMBERED);

/** The conversation. Held by the caller so it outlives a closed panel. */
export function useAssistantChat() {
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const asking = useMutation({
    mutationFn: api.askAssistant,
    onSuccess: (reply, { question }) => {
      setExchanges((before) => [...before, { question, reply }]);
      // Cleared only on success, so a failed question is not lost.
      setDraft('');
    },
  });

  function ask(text: string) {
    const question = text.trim();
    if (asking.isPending) return;
    if (question.length < 2) {
      setProblem('Type a question first, for example “Can I cancel my booking?”.');
      return;
    }
    setProblem(null);
    asking.mutate({ question, history: asHistory(exchanges) });
  }

  return { exchanges, draft, setDraft, problem, asking, ask };
}

function Reply({ reply, onNavigate }: { reply: AssistantReply; onNavigate?: () => void }) {
  return (
    <div className="space-y-2 rounded-2xl bg-card/80 p-3 text-sm">
      <p className="whitespace-pre-line">{reply.answer}</p>
      {reply.events.length > 0 && (
        <ul className="space-y-1.5">
          {reply.events.map((event) => (
            <li key={event.id}>
              <Link
                to={`/events/${event.id}`}
                onClick={onNavigate}
                className="border-line hover:border-brand block rounded-xl border bg-card p-2"
              >
                <span className="block font-semibold">{event.name}</span>
                <span className="text-muted block text-xs">
                  {formatShortDate(event.eventDate)} · {event.venue} ·{' '}
                  <span className="text-moss font-semibold">
                    {Number(event.ticketPrice) === 0 ? 'Free' : formatPrice(event.ticketPrice)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {reply.filters && reply.total > reply.events.length && (
        <Link
          to={`/events?${new URLSearchParams(reply.filters)}`}
          onClick={onNavigate}
          className="text-brand block font-semibold underline"
        >
          See all {reply.total} results
        </Link>
      )}
      {reply.sources.length > 0 && (
        <ul aria-label="Sources" className="text-muted text-xs">
          {reply.sources.map((source) => (
            <li key={`${source.slug}-${source.section}`}>
              <Link to={`/policies/${source.slug}`} onClick={onNavigate} className="underline">
                {source.title}: {source.section}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AssistantChat({
  chat,
  label,
  submitLabel,
  autoFocus,
  onNavigate,
  variant = 'panel',
}: {
  chat: ReturnType<typeof useAssistantChat>;
  label: string;
  submitLabel: string;
  autoFocus?: boolean;
  onNavigate?: () => void;
  /** The floating panel is glassy and tight; a page of its own is a plain, roomy form. */
  variant?: 'panel' | 'page';
}) {
  const page = variant === 'page';
  const { exchanges, draft, setDraft, problem, asking, ask } = chat;
  const box = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const boxId = useId();

  useEffect(() => {
    if (autoFocus) box.current?.focus();
  }, [autoFocus]);
  // jsdom has no scrollIntoView, hence the optional call.
  // Braces matter: newer browsers return a promise, which React would take for a cleanup.
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'nearest' });
  }, [exchanges, asking.status]);

  function submit(e: FormEvent) {
    e.preventDefault();
    ask(draft);
  }

  return (
    <>
      <div className="min-h-0 space-y-3 overflow-y-auto" aria-live="polite">
        {exchanges.length === 0 && !asking.isPending && (
          <div className={page ? 'grid gap-2 sm:grid-cols-2' : 'flex flex-wrap gap-2'}>
            {page && <p className="text-sm font-semibold sm:col-span-2">Common questions</p>}
            {SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => ask(suggestion)}
                className={
                  page
                    ? 'border-line hover:border-brand cursor-pointer rounded-xl border px-4 py-3 text-left text-sm font-medium'
                    : 'border-brand/30 text-brand bg-card/80 hover:bg-card cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold'
                }
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}
        {exchanges.map(({ question, reply }, i) => (
          <div key={i} className="space-y-2">
            <p className="bg-brand ml-auto w-fit max-w-[85%] rounded-2xl px-3 py-2 text-sm text-white">
              {question}
            </p>
            <Reply reply={reply} onNavigate={onNavigate} />
          </div>
        ))}
        {asking.isPending && <p className="text-muted text-sm">Thinking…</p>}
        <div ref={end} />
      </div>

      <form onSubmit={submit} className="mt-3 space-y-2">
        <label htmlFor={boxId} className={page ? 'block text-sm font-semibold' : 'sr-only'}>
          {label}
        </label>
        <textarea
          ref={box}
          id={boxId}
          rows={page ? 3 : 2}
          maxLength={500}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey) return;
            e.preventDefault();
            ask(draft);
          }}
          placeholder="Find events or ask about policies"
          className={
            page
              ? 'input resize-none py-2.5'
              : 'focus:border-brand w-full resize-none rounded-2xl border border-ink/10 bg-card/80 px-3 py-2 text-sm outline-none'
          }
        />
        {(problem || asking.isError) && (
          <Notice tone="error">{problem ?? asking.error?.message}</Notice>
        )}
        {page ? (
          <div className="flex items-center justify-between gap-3">
            <p className="text-muted text-xs">Press Enter to send</p>
            <button type="submit" disabled={asking.isPending} className="btn-primary px-8">
              {asking.isPending ? 'Thinking…' : submitLabel}
            </button>
          </div>
        ) : (
          <button
            type="submit"
            disabled={asking.isPending}
            className="btn text-brand from-card/85 via-white/70 to-brand/30 w-full rounded-full border border-ink/10 bg-linear-to-br shadow-lg ring-1 shadow-black/15 ring-black/10 backdrop-blur-xl backdrop-saturate-200 transition-transform hover:scale-[1.02]"
          >
            {asking.isPending ? 'Thinking…' : submitLabel}
          </button>
        )}
      </form>
    </>
  );
}
