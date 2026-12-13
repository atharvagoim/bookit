import { Link } from 'react-router';
import { Icon } from '../../components/Icon';

/** The row above a booking: the way back, what to do here, and the steps to a ticket. */
export function BookingHeader({ title }: { title: string }) {
  const steps = [title.startsWith('Book') ? 'Tickets' : 'Seats', 'Payment', 'Ticket'];
  return (
    <div
      data-booking-header
      // Out of the page’s centred column to both edges, and up over its top padding.
      className="mx-[calc(50%-50vw)] -mt-6 w-screen bg-[#7a2ff0] py-4 text-white"
    >
      {/* The words stay in line with the page below. */}
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4">
        <div className="flex items-center gap-2">
          <Link
            to="/events"
            aria-label="Back"
            className="-ml-2 inline-grid text-white hover:bg-white/15 size-10 place-items-center rounded-full text-xl"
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
              className={`flex items-center gap-2 ${i === 0 ? '' : 'text-white/75'}`}
            >
              {i > 0 && <span aria-hidden="true" className="h-px w-4 bg-white/40 sm:w-8" />}
              <span
                aria-hidden="true"
                className={`grid size-5 place-items-center rounded-full ${i === 0 ? 'bg-white text-[#7a2ff0]' : 'border border-white/50'}`}
              >
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
