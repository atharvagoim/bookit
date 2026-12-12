import { useMutation } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { api } from '../../api/endpoints';
import { Notice } from '../../components/states';
import { useSession } from '../auth/useSession';

/** Pages where the button would be in the way or would repeat what is already there. */
const HIDDEN_ON = new Set(['/support', '/login', '/register']);

const Sparkle = () => (
  <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
    <path
      d="M12 2l2.2 6.3L20.5 10.5l-6.3 2.2L12 19l-2.2-6.3L3.5 10.5l6.3-2.2z"
      fill="currentColor"
    />
    <path d="M19 15l.9 2.6 2.6.9-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9z" fill="currentColor" />
  </svg>
);

function Panel({ onClose }: { onClose: () => void }) {
  const [question, setQuestion] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const support = useMutation({ mutationFn: api.askSupport });
  const box = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();
  const boxId = useId();

  useEffect(() => box.current?.focus(), []);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!question.trim()) {
      setProblem('Type a question first, for example “Can I cancel my booking?”.');
      return;
    }
    setProblem(null);
    support.mutate(question.trim());
  }

  return (
    <div
      role="dialog"
      aria-labelledby={titleId}
      className="text-ink mb-3 flex max-h-[70vh] w-[min(22rem,calc(100vw-2rem))] flex-col rounded-3xl border border-white/60 bg-white/70 p-4 shadow-2xl ring-1 ring-black/10 backdrop-blur-2xl"
    >
      <div className="mb-2 flex items-center justify-between">
        <p id={titleId} className="text-brand flex items-center gap-2 font-bold">
          <Sparkle /> Ask AI
        </p>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="size-8 cursor-pointer rounded-full text-xl hover:bg-black/5"
        >
          ×
        </button>
      </div>

      <div className="min-h-0 overflow-y-auto" aria-live="polite">
        {support.isSuccess ? (
          <p className="rounded-2xl bg-white/80 p-3 text-sm whitespace-pre-line">
            {support.data.answer}
          </p>
        ) : (
          <p className="text-muted text-sm">
            Ask about your bookings or the booking rules. I cannot change or cancel anything.
          </p>
        )}
      </div>

      <form onSubmit={submit} className="mt-3 space-y-2">
        <label htmlFor={boxId} className="sr-only">
          Ask about your bookings
        </label>
        <textarea
          ref={box}
          id={boxId}
          rows={2}
          maxLength={500}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about your bookings"
          className="focus:border-brand w-full rounded-2xl border border-black/10 bg-white/80 px-3 py-2 text-sm outline-none"
        />
        {(problem || support.isError) && (
          <Notice tone="error">{problem ?? support.error?.message}</Notice>
        )}
        <button
          type="submit"
          disabled={support.isPending}
          className="btn bg-brand hover:bg-brand/90 w-full text-white"
        >
          {support.isPending ? 'Thinking…' : 'Send'}
        </button>
      </form>
    </div>
  );
}

/** The frosted "Ask AI" button that floats in the bottom right corner. */
export function AskAiButton() {
  const session = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const shown = open && Boolean(session);

  useEffect(() => {
    if (!shown) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [shown]);

  if (HIDDEN_ON.has(location.pathname)) return null;

  function toggle() {
    // The assistant reads your bookings, so it needs to know who you are.
    if (!session) void navigate('/login', { state: { from: location.pathname } });
    else setOpen(!open);
  }

  return (
    <div className="fixed right-4 bottom-4 z-40 flex flex-col items-end sm:right-6 sm:bottom-6">
      {shown && <Panel onClose={() => setOpen(false)} />}
      <button
        ref={button}
        type="button"
        aria-expanded={shown}
        onClick={toggle}
        className="text-brand from-white/85 via-white/70 to-brand/30 flex min-h-12 cursor-pointer items-center gap-2 rounded-full border border-white/70 bg-linear-to-br px-5 font-bold shadow-xl ring-1 shadow-black/20 ring-black/10 backdrop-blur-xl backdrop-saturate-200 transition-transform hover:scale-105"
      >
        <Sparkle />
        Ask AI
      </button>
    </div>
  );
}
