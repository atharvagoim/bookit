import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, renderApp, signIn } from './utils';

const list = {
  body: { data: [{ slug: 'privacy', title: 'Privacy policy', summary: 'What we store.' }] },
};
const privacy = {
  body: {
    data: {
      slug: 'privacy',
      title: 'Privacy policy',
      summary: 'What we store.',
      markdown: '# Privacy policy\n\nWhat we store.\n\n## Data we store\n\nYour <b>name</b>.\n',
    },
  },
};
const footer = () => within(screen.getByRole('contentinfo'));
const linksIn = (name: string) =>
  within(footer().getByRole('navigation', { name }))
    .getAllByRole('link')
    .map((a) => [a.textContent, a.getAttribute('href')]);

describe('the footer', () => {
  it('links to events, the account pages and every policy', async () => {
    mockApi({});
    renderApp('/');
    await screen.findByRole('contentinfo');
    expect(linksIn('Explore')).toEqual([
      ['All events', '/events'],
      ['Concerts', '/events?category=concert'],
      ['Sports', '/events?category=sports'],
      ['Movies', '/events?category=theatre'],
      ['Comedy', '/events?category=comedy'],
      ['Festivals', '/events?category=festival'],
      ['Workshops', '/events?category=workshop'],
    ]);
    expect(linksIn('Your account')).toEqual([
      ['My bookings', '/bookings'],
      ['For you', '/recommendations'],
      ['Help centre', '/support'],
    ]);
    expect(linksIn('Policies')).toEqual([
      ['Booking', '/policies/booking'],
      ['Cancellation and refunds', '/policies/cancellation-and-refunds'],
      ['Privacy', '/policies/privacy'],
      ['Terms of use', '/policies/terms-of-use'],
      ['Event day guide', '/policies/event-day'],
      ['AI assistant', '/policies/ai-assistant'],
    ]);
  });

  it('says the events are samples and keeps the photo credits', async () => {
    mockApi({});
    renderApp('/');
    await screen.findByRole('contentinfo');
    expect(footer().getByText(/sample events/i)).toBeInTheDocument();
    expect(footer().getByText(new RegExp(`© ${new Date().getFullYear()} Bookit`))).toBeVisible();
    expect(footer().getByRole('link', { name: 'Photo credits' })).toHaveAttribute(
      'href',
      '/credits',
    );
  });
});

describe('policy pages', () => {
  it('lists the policies without signing in', async () => {
    mockApi({ 'GET /api/policies': list });
    renderApp('/policies');
    const main = within(screen.getByRole('main'));
    expect(await main.findByRole('link', { name: 'Privacy policy' })).toHaveAttribute(
      'href',
      '/policies/privacy',
    );
  });

  it('shows one policy as headings and plain text', async () => {
    mockApi({ 'GET /api/policies/privacy': privacy });
    renderApp('/policies/privacy');
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Privacy policy');
    expect(screen.getByRole('heading', { level: 2, name: 'Data we store' })).toBeInTheDocument();
    expect(screen.getByText('Your <b>name</b>.')).toBeInTheDocument();
  });

  it('says so when the policy does not exist', async () => {
    mockApi({
      'GET /api/policies/nope': {
        status: 404,
        body: { error: { code: 'NOT_FOUND', message: 'Policy not found' } },
      },
    });
    renderApp('/policies/nope');
    expect(await screen.findByRole('alert')).toHaveTextContent('Policy not found');
  });
});

describe('the footer’s layout', () => {
  it('pairs its columns on a phone and keeps clear of the Ask AI button', () => {
    mockApi({});
    renderApp('/credits');
    const footer = screen.getByRole('contentinfo');
    // A line to part it from a dark page.
    expect(footer.className).toContain('border-t');
    expect(footer.firstElementChild!.className).toContain('grid-cols-2');
    expect(footer.lastElementChild!.firstElementChild!.className).toContain('sm:pr-44');
  });
});

describe('taken seats after dark', () => {
  it('are shaded with the text colour, so they show in either theme', async () => {
    signIn();
    mockApi({
      'GET /api/events/e1': { body: { data: anEvent({ category: 'theatre' }) } },
      'GET /api/events/e1/seats': {
        body: { data: { rows: [{ label: 'A', seats: 12 }], taken: ['A1'] } },
      },
    });
    renderApp('/events/e1');
    const gone = await screen.findByRole('button', { name: 'Seat A1, taken' });
    expect(gone.className).toContain('bg-ink/20');
  });
});
