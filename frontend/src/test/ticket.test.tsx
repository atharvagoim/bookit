import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Booking } from '../lib/types';
import { aBooking, anEvent, mockApi, renderApp, signIn } from './utils';

const film = anEvent({
  id: 'f1',
  name: 'Ramayana',
  category: 'theatre',
  venue: 'PVR Icon, Mumbai',
});
const seats = aBooking({ id: 'abcd1234-0000', seats: ['E4', 'E5'], event: film });
const other = aBooking({ id: 'ffff9999-0000', event: anEvent({ id: 'e2', name: 'Old Show' }) });

async function myBookings(data: Booking[] = [seats, other]) {
  signIn();
  mockApi({ 'GET /api/bookings/me': { body: { data } } });
  const user = renderApp('/bookings');
  await screen.findByRole('heading', { name: 'My bookings' });
  await screen.findAllByRole('listitem');
  const open = async (name: string) => {
    await user.click(screen.getByRole('button', { name: `View ticket for ${name}` }));
    return within(screen.getByRole('dialog', { name: 'Your ticket' }));
  };
  return { user, open };
}

const code = () => screen.getByRole('img', { name: 'Ticket QR code' }).innerHTML;

describe('my bookings, compact', () => {
  it('shows each booking as a small row', async () => {
    await myBookings();
    const row = screen.getByRole('button', { name: 'View ticket for Ramayana' }).closest('li')!;
    expect(row).toHaveTextContent('2 tickets · Seats E4, E5 · ₹500.00');
    expect(row.querySelector('img, svg')!.getAttribute('class')).toMatch(/(^| )w-14( |$)/);
    // When it was bought is on the ticket, not on every row.
    expect(row).not.toHaveTextContent('Booked');
  });
});

describe('the ticket', () => {
  it('opens on tapping a booking, with everything needed at the door', async () => {
    const { open } = await myBookings();
    const ticket = await open('Ramayana');
    for (const text of ['Ramayana', 'PVR Icon, Mumbai', 'Seats E4, E5', 'ABCD1234', '₹500.00']) {
      expect(ticket.getByText(text, { exact: false }), text).toBeInTheDocument();
    }
    expect(ticket.getByText('Admits 2')).toBeInTheDocument();
    expect(ticket.getByRole('img', { name: 'Ticket QR code' })).toBeInTheDocument();
  });

  it('opens without a ring round the close button', async () => {
    const { open } = await myBookings();
    await open('Ramayana');
    // The dialog takes the focus; tabbing still reaches Close, ring and all.
    expect(screen.getByRole('dialog')).toHaveFocus();
  });

  it('has a code of its own for each booking', async () => {
    const { user, open } = await myBookings();
    await open('Ramayana');
    const first = code();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await open('Old Show');
    expect(code()).not.toBe(first);
  });

  it('has no code once the booking is cancelled', async () => {
    const { open } = await myBookings([{ ...seats, status: 'cancelled', cancellable: false }]);
    const ticket = await open('Ramayana');
    expect(ticket.getByText('This ticket was cancelled')).toBeInTheDocument();
    expect(ticket.queryByRole('img', { name: 'Ticket QR code' })).not.toBeInTheDocument();
  });
});

describe('the popup is the ticket itself', () => {
  it('is ticket sized, with no box or title bar around it', async () => {
    const { open } = await myBookings();
    await open('Ramayana');
    const dialog = screen.getByRole('dialog', { name: 'Your ticket' });
    expect(dialog.className).toContain('w-[min(20rem,calc(100vw-2rem))]');
    expect(dialog.className).toContain('bg-transparent');
    // Named for screen readers, without a visible title above the ticket.
    expect(screen.getByRole('heading', { name: 'Your ticket' }).className).toContain('sr-only');
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it('stays white, whatever the theme', async () => {
    const { open } = await myBookings();
    const ticket = await open('Ramayana');
    const paper = ticket.getByRole('article');
    expect(paper.className).toContain('ticket-paper');
    expect(paper.innerHTML).not.toMatch(/bg-night|bg-ink|bg-stub|bg-card/);
  });
});

describe('a booking row, tidied', () => {
  const row = (name: string) =>
    screen.getByRole('button', { name: `View ticket for ${name}` }).closest('li')!;

  it('has a plain-case title, a status badge and a quiet Cancel', async () => {
    await myBookings();
    const li = within(row('Ramayana'));
    expect(li.getByRole('heading', { name: 'Ramayana' }).className).toContain('normal-case');
    expect(li.getByText('confirmed').className).toContain('rounded-full');
    expect(li.getByRole('button', { name: /^Cancel booking/ }).className).not.toContain(
      'btn-danger',
    );
  });

  it('fades the poster of a cancelled booking', async () => {
    await myBookings([{ ...seats, status: 'cancelled', cancellable: false }]);
    expect(row('Ramayana').querySelector('img, svg')!.getAttribute('class')).toContain('grayscale');
  });
});
