import { Link } from 'react-router';
import { seatSummary } from '../../lib/ground';
import type { Booking } from '../../lib/types';
import { BillSheet } from './BillSheet';

/** The bill once it is paid: the same page, now with the references. */
export function PaidBill({ booking, onBack }: { booking: Booking; onBack: () => void }) {
  const seats = booking.seats?.join(', ');
  const item = booking.stand ?? (seats ? 'Film seats' : 'Tickets');

  return (
    <BillSheet
      label="Your bill"
      event={booking.event}
      line={{ item, quantity: booking.tickets, unitPrice: booking.unitPrice }}
      total={booking.totalPrice}
      totalLabel="Amount paid"
      paid
      onBack={onBack}
    >
      <div role="status" className="space-y-3">
        <h3 className="text-moss text-2xl font-extrabold">You’re going!</h3>
        {booking.stand && <p className="font-semibold">{seatSummary(booking)}</p>}
        <dl className="grid grid-cols-2 gap-y-2 text-sm">
          <dt className="text-muted">Reference</dt>
          <dd className="text-right font-mono">{booking.id.slice(0, 8).toUpperCase()}</dd>
          {!booking.stand && seats && (
            <>
              <dt className="text-muted">Seats</dt>
              <dd className="text-right font-semibold">{seats}</dd>
            </>
          )}
          {booking.paymentReference && (
            <>
              <dt className="text-muted">Payment</dt>
              <dd className="text-right font-mono break-all">{booking.paymentReference}</dd>
            </>
          )}
        </dl>
        <Link to="/bookings" className="btn-secondary w-full">
          View my bookings
        </Link>
      </div>
    </BillSheet>
  );
}
