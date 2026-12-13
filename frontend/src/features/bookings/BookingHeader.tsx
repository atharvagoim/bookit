import { Link } from 'react-router';
import { Icon } from '../../components/Icon';

/** The row above a booking: the way back, what to do here, and the steps to a ticket. */
export function BookingHeader({ title }: { title: string }) {
  const steps = [title.startsWith('Book') ? 'Tickets' : 'Seats', 'Payment', 'Ticket'];
  return (
    <div
      data-booking-header
      className="border-line flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b pb-3"
    >
      <div className="flex items-center gap-2">
        <Link
          to="/events"
          aria-label="Back"
          className="text-ink hover:bg-ink/5 -ml-2 inline-grid size-10 place-items-center rounded-full text-xl"
        >
          <Icon name="back" />
        </Link>
        <p className="text-lg font-semibold">{title}</p>
      </div>
      <ol aria-label="Booking steps" className="flex items-center gap-2 text-xs font-semibold">
        {steps.map((step, i) => (
          <li
            key={step}
            aria-current={i === 0 ? 'step' : undefined}
            className={`flex items-center gap-2 ${i === 0 ? 'text-ink' : 'text-muted'}`}
          >
            {i > 0 && <span aria-hidden="true" className="bg-line h-px w-4 sm:w-8" />}
            <span
              aria-hidden="true"
              className={`grid size-5 place-items-center rounded-full ${i === 0 ? 'bg-ink text-paper' : 'border-line border'}`}
            >
              {i + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>
    </div>
  );
}
