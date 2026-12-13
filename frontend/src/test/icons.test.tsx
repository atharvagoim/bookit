import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { aBooking, anEvent, mockApi, page, renderApp, signIn } from './utils';

/** Which icon sits in an element; icons are decoration, so only their name tells them apart. */
const iconIn = (element: Element) =>
  element.querySelector('svg[data-icon]')?.getAttribute('data-icon');

function expectIcons(within_: ReturnType<typeof within>, role: string, icons: [string, string][]) {
  for (const [name, icon] of icons) {
    expect(iconIn(within_.getByRole(role, { name })), name).toBe(icon);
  }
}

const events = { 'GET /api/events/search': page([anEvent()]) };

describe('icons', () => {
  it('mark the account menu, but not the categories, without changing their names', async () => {
    signIn();
    mockApi(events);
    const user = renderApp('/events');
    await screen.findByRole('article');
    const top = within(screen.getByRole('navigation', { name: 'Browse' }));
    // The categories read as plain words, at a size that suits a phone.
    for (const name of ['Events', 'Concerts', 'Sports', 'Movies']) {
      const link = top.getByRole('link', { name });
      expect(iconIn(link), name).toBeUndefined();
      expect(link.className, name).toContain('text-[clamp(0.875rem,4vw,1rem)]');
    }

    await user.click(screen.getByRole('button', { name: 'Account menu' }));
    const bar = within(screen.getByRole('banner'));
    expectIcons(bar, 'link', [
      ['Account settings', 'user'],
      ['My bookings', 'ticket'],
      ['For you', 'sparkle'],
      ['Help', 'help'],
    ]);
    expectIcons(bar, 'switch', [['Dark mode', 'moon']]);
    expectIcons(bar, 'button', [['Sign out', 'logout']]);
  });

  it('sit beside the venue on a card and the titles of filters, but not the footer’s', async () => {
    signIn();
    mockApi(events);
    renderApp('/events');
    const card = await screen.findByRole('article');
    expect(iconIn(within(card).getByText(anEvent().venue))).toBe('pin');
    for (const [title, icon] of [
      ['Date', 'calendar'],
      ['Categories', 'grid'],
      ['Price', 'rupee'],
    ]) {
      expect(iconIn(screen.getByText(title!, { selector: 'h2, h3, p' })), title).toBe(icon);
    }
    const footer = within(screen.getByRole('contentinfo'));
    expect(iconIn(footer.getByText('Explore'))).toBeUndefined();
    expect(iconIn(footer.getByText('Policies'))).toBeUndefined();
  });

  it('are left off the headings of a page', async () => {
    signIn();
    mockApi({
      'GET /api/events': page([anEvent(), anEvent({ id: 'e2' })]),
      'GET /api/recommendations': { body: { data: { basis: 'random', events: [anEvent()] } } },
    });
    renderApp('/');
    await screen.findByRole('heading', { name: 'Our recommendations' });
    for (const heading of within(screen.getByRole('main')).getAllByRole('heading')) {
      expect(iconIn(heading), heading.textContent!).toBeUndefined();
    }
  });

  it('are left off the headings of the account page too', async () => {
    signIn();
    mockApi({});
    renderApp('/account');
    await screen.findByRole('heading', { level: 1, name: 'Account settings' });
    for (const heading of within(screen.getByRole('main')).getAllByRole('heading')) {
      expect(iconIn(heading), heading.textContent!).toBeUndefined();
    }
  });

  it('label the facts on a ticket', async () => {
    signIn();
    mockApi({ 'GET /api/bookings/me': { body: { data: [aBooking()] } } });
    const user = renderApp('/bookings');
    await user.click(await screen.findByRole('button', { name: /^View ticket for / }));
    const ticket = within(screen.getByRole('article'));
    for (const [label, icon] of [
      ['Date', 'calendar'],
      ['Time', 'clock'],
      ['Paid', 'rupee'],
    ]) {
      expect(iconIn(ticket.getByText(label!)), label).toBe(icon);
    }
  });
});
