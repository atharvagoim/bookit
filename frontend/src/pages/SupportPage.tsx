import { Link } from 'react-router';
import { Icon, type IconName } from '../components/Icon';
import { AssistantChat, useAssistantChat } from '../features/support/AssistantChat';

const PLACES: { name: string; to: string; icon: IconName; about: string }[] = [
  { name: 'My bookings', to: '/bookings', icon: 'ticket', about: 'See tickets or cancel' },
  { name: 'Policies', to: '/policies', icon: 'shield', about: 'Booking, refunds and privacy' },
  { name: 'Browse events', to: '/events', icon: 'compass', about: 'Find something to book' },
];

export function SupportPage() {
  const chat = useAssistantChat();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-3xl font-extrabold">Help</h1>
        <p className="text-muted mt-1">Answers about your bookings, our policies and events.</p>
      </header>

      <ul className="grid gap-3 sm:grid-cols-3">
        {PLACES.map(({ name, to, icon, about }) => (
          <li
            key={to}
            className="panel hover:border-ink/25 relative flex items-center gap-3 p-4 transition-shadow hover:shadow-md"
          >
            <span className="bg-brand/10 text-brand grid size-10 shrink-0 place-items-center rounded-xl text-lg">
              <Icon name={icon} />
            </span>
            <span>
              {/* Stretched over the card, and named by its title alone. */}
              <Link to={to} className="text-sm font-semibold after:absolute after:inset-0">
                {name}
              </Link>
              <span className="text-muted block text-xs">{about}</span>
            </span>
          </li>
        ))}
      </ul>

      <section aria-labelledby="ask" className="panel p-5 sm:p-6">
        <h2
          id="ask"
          className="font-sans text-lg font-semibold tracking-normal normal-case [font-stretch:100%]"
        >
          Ask a question
        </h2>
        <p className="text-muted mt-1 mb-5 text-sm">
          Answers are AI-generated and can be wrong. Check the linked policy before relying on one.
        </p>
        <AssistantChat chat={chat} label="Your question" submitLabel="Ask" variant="page" />
      </section>
    </div>
  );
}
