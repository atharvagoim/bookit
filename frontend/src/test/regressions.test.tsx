import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

describe('editing an event', () => {
  it('keeps the exact stored time when the date field is untouched', async () => {
    signIn('admin');
    const eventDate = '2031-05-01T14:00:42.500Z';
    const calls = mockApi({
      'GET /api/events/e1': { body: { data: anEvent({ eventDate }) } },
      'PUT /api/events/e1': { body: { data: anEvent({ eventDate }) } },
      'GET /api/admin/events': page([]),
    });
    const user = renderApp('/admin/events/e1/edit');
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));
    await screen.findByRole('heading', { level: 1, name: 'Events' });
    expect(calls.find((c) => c.method === 'PUT')!.body).toMatchObject({ eventDate });
  });
});
