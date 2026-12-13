import { Link } from 'react-router';
import type { AssistantReply } from '../../api/endpoints';
import { formatPrice, formatShortDate } from '../../lib/format';

/** An answer, with any events and policies it came from. Always plain text, never HTML. */
export function Reply({ reply, onNavigate }: { reply: AssistantReply; onNavigate?: () => void }) {
  return (
    <div className="space-y-2 px-3 py-2">
      <p className="whitespace-pre-line">{reply.answer}</p>
      {reply.events.length > 0 && (
        <ul className="space-y-1.5">
          {reply.events.map((event) => (
            <li key={event.id}>
              <Link
                to={`/events/${event.id}`}
                onClick={onNavigate}
                className="border-line hover:border-ink/40 block rounded-xl border bg-card p-2"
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
          className="block font-semibold underline"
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
