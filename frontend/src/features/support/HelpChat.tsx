import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon, type IconName } from '../../components/Icon';
import { Notice } from '../../components/states';
import { useSession } from '../auth/useSession';
import { Reply, useAssistantChat } from './AssistantChat';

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
    className="bg-brand grid size-8 shrink-0 place-items-center rounded-full text-sm text-white"
  >
    <Icon name="sparkle" />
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
  <p className="bg-brand pop-in ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md px-4 py-2.5 text-sm break-words text-white">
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

/** The assistant as a chat window of its own, for the Help page. */
export function HelpChat() {
  const { exchanges, draft, setDraft, problem, asking, ask, clear } = useAssistantChat();
  const name = useSession()?.user.name.trim().split(/\s+/)[0] ?? 'there';
  const log = useRef<HTMLDivElement>(null);
  const boxId = useId();
  const started = exchanges.length > 0 || asking.isPending;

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
      aria-label="Bookit assistant"
      className="panel flex h-[calc(100dvh-13rem)] max-h-[46rem] min-h-[30rem] flex-col overflow-hidden shadow-lg"
    >
      <header className="border-line flex items-center gap-3 border-b px-4 py-3">
        <Bot />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Bookit assistant</p>
          <p className="text-muted text-xs">AI-generated and can be wrong</p>
        </div>
        {started && (
          <button
            type="button"
            onClick={clear}
            className="border-line hover:border-brand min-h-9 cursor-pointer rounded-full border px-3 text-xs font-semibold"
          >
            New chat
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
          <div className="stagger grid gap-4 sm:grid-cols-3">
            {SUBJECTS.map((subject) => (
              <div key={subject.name} role="group" aria-label={subject.name}>
                <p className="mb-2 text-sm font-semibold">
                  <Icon name={subject.icon} className="text-brand mr-1.5" />
                  {subject.name}
                </p>
                <div className="space-y-2">
                  {subject.questions.map((question) => (
                    <button
                      key={question}
                      type="button"
                      onClick={() => ask(question)}
                      className="border-line hover:border-brand hover:bg-brand/5 w-full cursor-pointer rounded-xl border px-3 py-2.5 text-left text-sm"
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
              <Reply reply={reply} plain />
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
                className="border-brand/30 text-brand hover:bg-brand/5 shrink-0 cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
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
            aria-label="Ask"
            disabled={asking.isPending}
            className="bg-brand hover:bg-brand/90 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-lg text-white disabled:opacity-50"
          >
            <Icon name="send" />
          </button>
        </form>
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
      </div>
    </section>
  );
}
