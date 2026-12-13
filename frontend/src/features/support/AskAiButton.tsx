import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useSession } from '../auth/useSession';
import { ChatWindow } from './ChatWindow';
import { useAssistantChat } from './useAssistantChat';

/** Pages where the button would be in the way or would repeat what is already there. */
const HIDDEN_ON = new Set(['/support', '/login', '/register']);

/** The clear glass "Ask me" button that floats in the bottom right corner. */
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
      {shown && <ChatWindow chat={chat} onClose={() => setOpen(false)} />}
      <button
        ref={button}
        type="button"
        aria-expanded={shown}
        onClick={toggle}
        className="liquid-glass flex min-h-12 text-white cursor-pointer items-center justify-center gap-2 rounded-full px-5 font-bold transition-transform hover:scale-105"
      >
        Ask me
      </button>
    </div>
  );
}
