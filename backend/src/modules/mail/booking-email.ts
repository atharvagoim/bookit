import type { Email } from './mailer.js';

interface Booked {
  id: string;
  tickets: number;
  totalPrice: string;
  stand: string | null;
  seats: string[];
  event: { name: string; venue: string; eventDate: string; category: string };
}

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => ENTITIES[c]!);

// Events are in India, whatever time zone the server runs in.
const when = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'full',
  timeStyle: 'short',
  timeZone: 'Asia/Kolkata',
});

/** A show's numbers only count tickets of a type, so they are not shown as seats. */
function seating({ stand, seats, event }: Booked) {
  if (!seats.length) return '';
  if (!stand) return `Seats ${seats.join(', ')}`;
  if (event.category === 'concert' || event.category === 'comedy') return stand;
  return `${stand}, seats ${seats.map((s) => s.split('-')[1]).join(', ')}`;
}

export function bookingEmail(to: { name: string; email: string }, booking: Booked): Email {
  const { event } = booking;
  const lines = [
    event.name,
    event.venue,
    when.format(new Date(event.eventDate)),
    `Tickets: ${booking.tickets}`,
    seating(booking),
    `Total: ₹${booking.totalPrice}`,
    `Booking reference: ${booking.id.slice(0, 8).toUpperCase()}`,
  ].filter(Boolean);
  const hello = `Hi ${to.name}, your booking is confirmed.`;
  const bye = 'Your ticket is under My bookings on Bookit.';

  return {
    to: to.email,
    subject: `Your tickets for ${event.name}`,
    text: [hello, '', ...lines, '', bye].join('\n'),
    html: `<p>${escape(hello)}</p><p>${lines.map(escape).join('<br>')}</p><p>${escape(bye)}</p>`,
  };
}
