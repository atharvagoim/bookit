import { Icon } from '../../components/Icon';
import { useEffect, useId, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useSession } from '../auth/useSession';
import { AssistantChat, useAssistantChat } from './AssistantChat';

/** Pages where the button would be in the way or would repeat what is already there. */
const HIDDEN_ON = new Set(['/support', '/login', '/register']);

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
      className="text-ink mb-3 flex max-h-[75vh] w-[min(25rem,calc(100vw-2rem))] flex-col rounded-3xl border border-ink/10 bg-card/85 p-4 shadow-2xl ring-1 ring-black/10 backdrop-blur-2xl"
    >
      <div className="mb-2 flex items-center justify-between">
        <p id={titleId} className="text-brand flex items-center gap-2 font-bold">
          <Icon name="help" className="text-xl" /> Ask
        </p>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="size-8 cursor-pointer rounded-full text-xl hover:bg-ink/5"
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
        // Other pages have an "Ask" button of their own; this tells them apart when read aloud.
        aria-label="Ask the assistant"
        aria-expanded={shown}
        onClick={toggle}
        className="liquid-glass flex min-h-12 text-white cursor-pointer items-center justify-center gap-2 rounded-full px-5 font-bold transition-transform hover:scale-105"
      >
        <Icon name="help" className="text-xl" />
        <span>Ask</span>
      </button>
    </div>
  );
}
