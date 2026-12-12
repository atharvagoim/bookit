import { Link } from 'react-router';
import { AssistantChat, useAssistantChat } from '../features/support/AssistantChat';

export function SupportPage() {
  const chat = useAssistantChat();

  return (
    <section className="mx-auto max-w-2xl">
      <h1 className="mb-2 text-3xl font-extrabold">Help</h1>
      <p className="text-muted mb-6">
        Find events, or ask about your bookings and our{' '}
        <Link to="/policies" className="underline">
          policies
        </Link>
        . To cancel, use{' '}
        <Link to="/bookings" className="underline">
          My bookings
        </Link>
        . Answers are AI-generated and can be wrong.
      </p>
      <div className="panel flex flex-col p-6">
        <AssistantChat chat={chat} label="Your question" submitLabel="Ask" />
      </div>
    </section>
  );
}
