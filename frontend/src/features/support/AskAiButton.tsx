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
    <div
      // On a phone it would sit on top of the booking bar of an event page.
      className={`fixed right-4 bottom-4 z-40 flex flex-col items-end sm:right-6 sm:bottom-6 ${
        location.pathname.startsWith('/events/') ? 'max-sm:hidden' : ''
      }`}
    >
      {shown && <Panel chat={chat} onClose={() => setOpen(false)} />}
      <button
        ref={button}
        type="button"
        aria-expanded={shown}
        onClick={toggle}
        className="liquid-glass text-brand flex min-h-12 min-w-12 cursor-pointer items-center justify-center gap-2 rounded-full px-3.5 sm:px-5 font-bold transition-transform hover:scale-105"
      >
        <Sparkle />
        {/* Only the icon on a phone, where the words would cover the page. */}
        <span className="sr-only sm:not-sr-only">Ask AI</span>
      </button>
    </div>
  );
}
