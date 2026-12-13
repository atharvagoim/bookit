import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { aBooking, anEvent, mockApi, payByCard, renderApp, signIn } from './utils';

const event = anEvent({ name: 'Jazz Night', venue: 'Blue Room, Pune', ticketPrice: '250.00' });
const paid = { ...aBooking({ tickets: 2, totalPrice: '500.00' }), paymentReference: 'PAY-XYZ' };

async function open(provider: 'mock' | 'razorpay' = 'mock') {
  signIn();
  mockApi({
    'GET /api/events/e1': { body: { data: event } },
    'GET /api/payments/config': { body: { data: { provider } } },
    'POST /api/events/e1/book': { status: 201, body: { data: paid } },
  });
  const user = renderApp('/events/e1');
  await user.click(await screen.findByRole('button', { name: 'One ticket more' }));
  await user.click(screen.getByRole('button', { name: 'Confirm booking' }));
  const bill = () => within(screen.getByRole('dialog', { name: 'Payment' }));
  return { user, bill };
}

describe('the bill', () => {
  it('takes the whole page, listing what is being paid for, with a way back', async () => {
    const { bill } = await open();
    const sheet = screen.getByRole('dialog', { name: 'Payment' });
    expect(sheet.className).toContain('fixed inset-0');
    expect(bill().getByRole('heading', { name: 'Your bill' })).toBeInTheDocument();
    expect(bill().getByText('Jazz Night')).toBeInTheDocument();
    expect(bill().getByText(/Blue Room, Pune/)).toBeInTheDocument();
    expect(bill().getByText('2 × ₹250.00')).toBeInTheDocument();
    expect(bill().getByRole('status', { name: 'Amount due' })).toHaveTextContent('₹500.00');
    expect(bill().getByRole('button', { name: 'Back' })).toBeInTheDocument();
  });

  it('reads like a bill: who it is for, what it comes to, and no coupons yet', async () => {
    const { bill } = await open();
    expect(bill().getByRole('img', { name: 'Bookit' })).toHaveAttribute('src', '/bookit-logo.webp');
    expect(bill().getByText('t@example.test')).toBeInTheDocument();
    const table = within(bill().getByRole('table', { name: 'Charges' }));
    for (const heading of ['Item', 'Amount']) {
      expect(table.getByRole('columnheader', { name: heading })).toBeInTheDocument();
    }
    for (const row of [/Subtotal.*₹500\.00/, /Discount.*₹0\.00/]) {
      expect(table.getByRole('row', { name: row })).toBeInTheDocument();
    }
    // The total's cell is named by its label, so it is read through that.
    expect(table.getByRole('rowheader', { name: 'Total' })).toBeInTheDocument();
    expect(table.getByRole('status', { name: 'Amount due' })).toHaveTextContent('₹500.00');
    const coupons = within(bill().getByRole('region', { name: 'Coupons and offers' }));
    expect(coupons.getByText('No coupons are available right now.')).toBeInTheDocument();
    expect(coupons.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('is part of the page, not a card floating on it', async () => {
    const { bill } = await open();
    const sheet = bill().getByRole('article');
    for (const boxed of ['border', 'shadow', 'rounded', 'bg-card']) {
      expect(sheet.className).not.toContain(boxed);
    }
    const top = bill().getByRole('img', { name: 'Bookit' }).closest('header')!;
    expect(top.className).not.toContain('bg-ink');
  });

  it('has just a black arrow to go back', async () => {
    const { bill } = await open();
    const back = bill().getByRole('button', { name: 'Back' });
    expect(back.querySelector('svg')).toHaveAttribute('data-icon', 'back');
    expect(back.textContent).toBe('');
    expect(back.className).toContain('text-ink');
    expect(back.className).not.toMatch(/(^| )bg-ink( |$)/);
  });

  it('goes back to the booking with the choice kept', async () => {
    const { user, bill } = await open();
    await user.click(bill().getByRole('button', { name: 'Back' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Number of tickets')).toHaveValue(2);
  });

  it('does not mention test mode on the Razorpay step', async () => {
    const { bill } = await open('razorpay');
    expect(bill().getByRole('button', { name: /with Razorpay/ })).toBeInTheDocument();
    expect(bill().queryByText(/test mode/i)).not.toBeInTheDocument();
  });

  it('becomes the paid bill after payment, and Back returns to the event', async () => {
    const { user } = await open();
    await payByCard(user);
    const receipt = within(await screen.findByRole('dialog', { name: 'Your bill' }));
    expect(receipt.getByRole('heading', { name: 'You’re going!' })).toBeInTheDocument();
    expect(receipt.getByText('PAY-XYZ')).toBeInTheDocument();
    expect(receipt.getByRole('status', { name: 'Amount paid' })).toHaveTextContent('₹500.00');

    await user.click(receipt.getByRole('button', { name: 'Back' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm booking' })).toBeInTheDocument();
  });
});
