import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { aBooking, anEvent, mockApi, page, renderApp, signIn } from './utils';

describe('admin forms', () => {
  it('validates and then creates an event', async () => {
    signIn('admin');
    const calls = mockApi({
      'POST /api/events': { status: 201, body: { data: anEvent() } },
      'GET /api/admin/events': page([anEvent()]),
    });
    const user = renderApp('/admin/events/new');
    await user.click(screen.getByRole('button', { name: 'Create event' }));
    expect(await screen.findByText('Enter the venue')).toBeInTheDocument();
    expect(calls).toHaveLength(0);

    await user.type(screen.getByLabelText('Event name'), 'Rock Fest');
    await user.type(screen.getByLabelText('Event code'), 'ROCK-1');
    await user.type(screen.getByLabelText('Venue'), 'Arena');
    await user.type(screen.getByLabelText('Date and time'), '2031-05-01T19:30');
    await user.type(screen.getByLabelText('Ticket price (₹)'), '750');
    await user.type(screen.getByLabelText('Total seats'), '300');
    await user.click(screen.getByRole('button', { name: 'Create event' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Events' })).toBeInTheDocument();
    expect(calls[0]!.body).toMatchObject({ eventCode: 'ROCK-1', totalSeats: 300 });
  });

  it('edits an event and shows a duplicate-code error', async () => {
    signIn('admin');
    const calls = mockApi({
      'GET /api/events/e1': { body: { data: anEvent() } },
      'PUT /api/events/e1': {
        status: 409,
        body: {
          error: { code: 'DUPLICATE_EVENT_CODE', message: 'Event code X is already in use' },
        },
      },
    });
    const user = renderApp('/admin/events/e1/edit');
    expect(await screen.findByLabelText('Event name')).toHaveValue('Jazz Night');
    expect(screen.queryByLabelText('Total seats')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already in use');
    expect(calls.at(-1)!.body).not.toHaveProperty('totalSeats');
  });

  it('adds seats and deletes from the inventory', async () => {
    signIn('admin');
    const calls = mockApi({
      'GET /api/admin/events': page([anEvent()]),
      'POST /api/events/e1/add-seats': { body: { data: anEvent() } },
      'DELETE /api/events/e1': { status: 204 },
    });
    const user = renderApp('/admin/events');

    await user.click(await screen.findByRole('button', { name: 'Add seats to Jazz Night' }));
    await user.type(within(screen.getByRole('dialog')).getByRole('textbox'), '50');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Add seats' }));
    expect(await screen.findByText('50 seats added to Jazz Night.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete Jazz Night' }));
    await user.click(screen.getByRole('button', { name: 'Delete event' }));
    expect(await screen.findByText('Jazz Night deleted.')).toBeInTheDocument();
    expect(calls.map((c) => c.method)).toEqual(expect.arrayContaining(['POST', 'DELETE']));
  });

  it('lists bookings with customers', async () => {
    signIn('admin');
    mockApi({
      'GET /api/admin/bookings': page([
        aBooking({ customer: { name: 'Priya', email: 'p@example.test' } }),
      ]),
    });
    renderApp('/admin/bookings');
    expect(await screen.findByRole('cell', { name: /Priya/ })).toBeInTheDocument();
  });
});
