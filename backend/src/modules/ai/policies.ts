import { MAX_TICKETS_PER_BOOKING } from '../bookings/bookings.validators.js';

export interface Policy {
  id: string;
  title: string;
  text: string;
}

/**
 * The booking rules the application actually enforces, written for customers. Anything the
 * AI assistant says about policy comes from here, so it cannot invent rules. Update this
 * file whenever a rule in the booking or event services changes.
 */
export const BOOKING_POLICIES: readonly Policy[] = [
  {
    id: 'accounts',
    title: 'Accounts',
    text: 'You need an account and must sign in to see events and book tickets.',
  },
  {
    id: 'ticket-limit',
    title: 'Tickets per booking',
    text: `One booking can include 1 to ${MAX_TICKETS_PER_BOOKING} tickets.`,
  },
  {
    id: 'availability',
    title: 'Seat availability',
    text: 'You can only book as many tickets as there are available seats. A sold out event cannot be booked.',
  },
  {
    id: 'past-events',
    title: 'Events that have started',
    text: 'Once an event has already started it cannot be booked, and its bookings cannot be cancelled.',
  },
  {
    id: 'price',
    title: 'Ticket price',
    text: 'The price is fixed at the time you book. A later price change by the organiser does not change what you paid.',
  },
  {
    id: 'cancellation',
    title: 'Cancellation',
    text: 'You can cancel your own booking any time before the event starts. The seats are released and go back on sale. A booking can only be cancelled once.',
  },
  {
    id: 'payments',
    title: 'Payments and refunds',
    text: 'This application does not take payment in real money: checkout runs in test mode. Cancelling a paid booking asks the payment provider to return the money in that test mode.',
  },
];

export const policiesAsText = (): string =>
  BOOKING_POLICIES.map((p) => `${p.title}: ${p.text}`).join('\n');
