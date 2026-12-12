import { useEffect, useId, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useSession } from '../auth/useSession';
import { AssistantChat, useAssistantChat } from './AssistantChat';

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

/** A dark glass bead with a four-point sparkle, warm on top and blue below. */
function Orb() {
  const gradient = useId();
  return (
    <span data-part="orb" className="liquid-orb grid size-11 place-items-center rounded-full">
      <svg viewBox="0 0 24 24" className="size-7" aria-hidden="true">
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0.1" stopColor="#ff5a36" />
          <stop offset="0.35" stopColor="#ffb066" />
          <stop offset="0.55" stopColor="#ffffff" />
          <stop offset="0.9" stopColor="#1f6bff" />
        </linearGradient>
        <path
          d="M12 1.5C13 8 16 11 22.5 12C16 13 13 16 12 22.5C11 16 8 13 1.5 12C8 11 11 8 12 1.5Z"
          fill={`url(#${gradient})`}
        />
      </svg>
    </span>
  );
}

function Panel({
  chat,
  onClose,
}: {
  chat: ReturnType<typeof useAssistantChat>;
  onClose: () => void;
}) {
  const titleId = useId();

  return (
    <div
      role="dialog"
      aria-labelledby={titleId}
      className="text-ink mb-3 flex max-h-[75vh] w-[min(25rem,calc(100vw-2rem))] flex-col rounded-3xl border border-white/60 bg-white/80 p-4 shadow-2xl ring-1 ring-black/10 backdrop-blur-2xl"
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
      <AssistantChat
        chat={chat}
        label="Ask Bookit"
        submitLabel="Send"
        autoFocus
        onNavigate={onClose}
      />
    </div>
  );
}

/** The frosted "Ask AI" button that floats in the bottom right corner. */
export function AskAiButton() {
  const session = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const chat = useAssistantChat();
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
      {shown && <Panel chat={chat} onClose={() => setOpen(false)} />}
      <button
        ref={button}
        type="button"
        aria-expanded={shown}
        onClick={toggle}
        className="liquid-glass flex cursor-pointer items-center gap-3 rounded-full py-1.5 pr-5 pl-1.5 text-lg font-semibold text-white transition-transform hover:scale-105"
      >
        <Orb />
        Ask AI
        <svg
          data-part="chevron"
          aria-hidden="true"
          viewBox="0 0 24 24"
          className={`size-5 transition-transform ${shown ? 'rotate-180' : ''}`}
        >
          <path
            d="M6 9l6 6 6-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
}
