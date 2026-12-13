import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon, type IconName } from '../../components/Icon';
import { Notice } from '../../components/states';
import { useSession } from '../auth/useSession';
import { Reply } from './Reply';
import type { useAssistantChat } from './useAssistantChat';

/** Ready-made questions. Each is answered by a policy, the listings or your own bookings. */
const SUBJECTS: { name: string; icon: IconName; questions: string[] }[] = [
  {
    name: 'Bookings',
    icon: 'ticket',
    questions: [
      'What have I booked?',
      'Can I cancel my booking?',
      'How many tickets can I book at once?',
    ],
  },
  {
    name: 'Find events',
    icon: 'compass',
    questions: ['Comedy shows this month', 'Events under ₹500', 'What should I bring on the day?'],
  },
  {
    name: 'Payments and privacy',
    icon: 'shield',
    questions: [
      'How do refunds work?',
      'What if the organiser cancels?',
      'What data do you store about me?',
    ],
  },
];
/** One or two from each subject, to carry on with. */
const FOLLOW_UPS = SUBJECTS.flatMap(({ questions }) => questions.slice(0, 2));

const Bot = () => (
  <span
    aria-hidden="true"
    className="bg-ink text-paper grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold"
  >
    B
  </span>
);

const FromBot = ({ children }: { children: ReactNode }) => (
  <div className="flex items-start gap-2.5">
    <Bot />
    <div className="bg-ink/5 max-w-[85%] min-w-0 rounded-2xl rounded-tl-md p-1 text-sm">
      {children}
    </div>
  </div>
);

const FromYou = ({ children }: { children: ReactNode }) => (
  <p className="bg-ink text-paper pop-in ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md px-4 py-2.5 text-sm break-words">
    {children}
  </p>
);

const Typing = () => (
  <div role="status" aria-label="Typing" className="flex gap-1 px-3 py-3">
    {[0, 1, 2].map((dot) => (
      <span
        key={dot}
        aria-hidden="true"
        className="bg-ink/50 size-2 animate-bounce rounded-full"
        style={{ animationDelay: `${dot * 150}ms` }}
      />
    ))}
  </div>
);

/**
 * The assistant as a chat window: part of the Help page, or with `onClose` a popup over any page.
 * Only theme colours are used, so it is plain in light and dark alike.
 */
export function ChatWindow({
  chat,
  onClose,
}: {
  /** Held by the caller, so a popup's conversation outlives it being closed. */
  chat: ReturnType<typeof useAssistantChat>;
  onClose?: () => void;
}) {
  const { exchanges, draft, setDraft, problem, asking, ask, clear } = chat;
  const popup = Boolean(onClose);
  const name = useSession()?.user.name.trim().split(/\s+/)[0] ?? 'there';
  const log = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();
  const boxId = useId();
  const started = exchanges.length > 0 || asking.isPending;

  // A popup is opened to ask something, so it is ready for typing.
  useEffect(() => {
    if (popup) box.current?.focus();
  }, [popup]);

  // The log scrolls to its newest message; the page itself stays where it is.
  useEffect(() => {
    if (log.current && started) log.current.scrollTop = log.current.scrollHeight;
  }, [exchanges, asking.status, started]);

  function keys(e: KeyboardEvent) {
    if (e.key !== 'Enter' || e.shiftKey) return;
    e.preventDefault();
    ask(draft);
  }

  return (
    <section
      role={popup ? 'dialog' : undefined}
      aria-labelledby={titleId}
      className={`border-line bg-card text-ink flex flex-col overflow-hidden rounded-2xl border ${
        popup
          ? 'mb-3 h-[min(36rem,calc(100dvh-6.5rem))] w-[min(24rem,calc(100vw-2rem))] shadow-2xl'
          : 'h-[calc(100dvh-13rem)] max-h-[46rem] min-h-[30rem]'
      }`}
    >
      <header className="border-line flex items-center gap-3 border-b px-4 py-3">
        <Bot />
        <div className="min-w-0 flex-1">
          <p id={titleId} className="font-semibold">
            {popup ? 'Ask me' : 'Bookit assistant'}
          </p>
          <p className="text-muted text-xs">AI-generated and can be wrong</p>
        </div>
        {started && (
          <button
            type="button"
            onClick={clear}
            className="border-line hover:border-ink/40 min-h-9 cursor-pointer rounded-full border px-3 text-xs font-semibold"
          >
            New chat
          </button>
        )}
        {onClose && (
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="hover:bg-ink/5 -mr-1 grid size-9 cursor-pointer place-items-center rounded-full"
          >
            <Icon name="close" />
          </button>
        )}
      </header>

      <div
        ref={log}
        role="log"
        aria-label="Conversation"
        className="flex-1 space-y-4 overflow-y-auto p-4"
      >
        <FromBot>
          <p className="px-3 py-2">Hi {name}, how can we help? Pick a question or type your own.</p>
        </FromBot>

        {!started && (
          <div className={`stagger grid gap-4 ${popup ? '' : 'sm:grid-cols-3'}`}>
            {SUBJECTS.map((subject) => (
              <div key={subject.name} role="group" aria-label={subject.name}>
                <p className="mb-2 text-sm font-semibold">
                  <Icon name={subject.icon} className="text-muted mr-1.5" />
                  {subject.name}
                </p>
                <div className="space-y-2">
                  {subject.questions.map((question) => (
                    <button
                      key={question}
                      type="button"
                      onClick={() => ask(question)}
                      className="border-line hover:border-ink/40 hover:bg-ink/5 w-full cursor-pointer rounded-xl border px-3 py-2.5 text-left text-sm"
                    >
                      {question}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {exchanges.map(({ question, reply }, i) => (
          <div key={i} className="space-y-4">
            <FromYou>{question}</FromYou>
            <FromBot>
              <Reply reply={reply} onNavigate={onClose} />
            </FromBot>
          </div>
        ))}
        {asking.isPending && (
          <>
            <FromYou>{asking.variables.question}</FromYou>
            <FromBot>
              <Typing />
            </FromBot>
          </>
        )}
      </div>

      <div className="border-line space-y-2 border-t p-3">
        {started && (
          <div
            role="group"
            aria-label="More questions"
            className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]"
          >
            {FOLLOW_UPS.map((question) => (
              <button
                key={question}
                type="button"
                disabled={asking.isPending}
                onClick={() => ask(question)}
                className="border-line hover:border-ink/40 hover:bg-ink/5 shrink-0 cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
              >
                {question}
              </button>
            ))}
          </div>
        )}
        {(problem || asking.isError) && (
          <Notice tone="error">{problem ?? asking.error?.message}</Notice>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            ask(draft);
          }}
        >
          <label htmlFor={boxId} className="sr-only">
            Your question
          </label>
          <textarea
            ref={box}
            id={boxId}
            rows={1}
            maxLength={500}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={keys}
            placeholder="Type your question"
            className="input field-sizing-content max-h-32 resize-none rounded-3xl py-2.5"
          />
          <button
            type="submit"
            aria-label="Send"
            disabled={asking.isPending}
            className="bg-ink hover:bg-ink/80 text-paper grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-lg disabled:opacity-50"
          >
            <Icon name="send" />
          </button>
        </form>
        {!popup && (
          <p className="text-muted text-center text-xs">
            To cancel, go to{' '}
            <Link to="/bookings" className="underline">
              My bookings
            </Link>
            . For the full wording, read our{' '}
            <Link to="/policies" className="underline" aria-label="Policies">
              policies
            </Link>
            .
          </p>
        )}
      </div>
    </section>
  );
}
