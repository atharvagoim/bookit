import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const search = 'GET /api/events/search';
const events = { [search]: page([anEvent()]) };
const lastSearch = (calls: { path: string }[]) =>
  calls.filter((c) => c.path.startsWith('/api/events/search')).at(-1)!.path;
const header = () => within(screen.getByRole('banner'));

/** Opens the city menu and picks one. */
async function chooseCity(user: ReturnType<typeof renderApp>, name: string) {
  await user.click(await header().findByRole('button', { name: /^City: / }));
  await user.click(header().getByRole('button', { name }));
}

async function openMenu(user: ReturnType<typeof renderApp>) {
  await user.click(await screen.findByRole('button', { name: 'Account menu' }));
}

describe('brand', () => {
  it('is called Bookit everywhere the visitor can see it', async () => {
    mockApi({});
    renderApp('/');
    expect(header().getByRole('link', { name: 'Bookit home' })).toHaveAttribute('href', '/');
    expect(document.body.textContent).not.toMatch(/marquee/i);
  });

  it('is Bookit in the page title too', () => {
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8');
    expect(html).toMatch(/<title>[^<]*Bookit[^<]*<\/title>/);
    expect(html).not.toMatch(/marquee/i);
  });
});

describe('top bar links', () => {
  it('links to all events and to the main categories', async () => {
    signIn();
    mockApi(events);
    renderApp('/events');
    const bar = header();
    expect(await bar.findByRole('link', { name: 'Events' })).toHaveAttribute('href', '/events');
    expect(bar.getByRole('link', { name: 'Concerts' })).toHaveAttribute(
      'href',
      '/events?category=concert',
    );
    expect(bar.getByRole('link', { name: 'Sports' })).toHaveAttribute(
      'href',
      '/events?category=sports',
    );
    expect(bar.getByRole('link', { name: 'Movies' })).toHaveAttribute(
      'href',
      '/events?category=theatre',
    );
    expect(bar.queryByRole('link', { name: 'Theatre' })).not.toBeInTheDocument();
  });

  it('marks the link for the page you are on', async () => {
    signIn();
    mockApi(events);
    renderApp('/events?category=sports');
    const bar = header();
    expect(await bar.findByRole('link', { name: 'Sports' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(bar.getByRole('link', { name: 'Events' })).not.toHaveAttribute('aria-current');
    expect(bar.getByRole('link', { name: 'Concerts' })).not.toHaveAttribute('aria-current');
  });

  it('marks Events when no category is chosen', async () => {
    signIn();
    mockApi(events);
    renderApp('/events');
    expect(await header().findByRole('link', { name: 'Events' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('opens the category when a link is used', async () => {
    signIn();
    const calls = mockApi(events);
    const user = renderApp('/events');
    await user.click(await header().findByRole('link', { name: 'Concerts' }));
    await screen.findByRole('heading', { name: 'Upcoming events' });
    expect(lastSearch(calls)).toContain('category=concert');
  });
});

describe('search in the top bar', () => {
  it('searches event names when Enter is pressed', async () => {
    signIn();
    const calls = mockApi({ ...events, 'GET /api/events': page([anEvent()]) });
    const user = renderApp('/');
    const box = header().getByRole('searchbox', { name: 'Search events' });
    await user.type(box, 'jazz{Enter}');
    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    expect(lastSearch(calls)).toContain('name=jazz');
  });

  it('ignores blanks and shows everything', async () => {
    signIn();
    const calls = mockApi(events);
    const user = renderApp('/events');
    await user.type(
      await header().findByRole('searchbox', { name: 'Search events' }),
      '   {Enter}',
    );
    await screen.findByRole('heading', { name: 'Upcoming events' });
    expect(lastSearch(calls)).not.toContain('name=');
  });

  it('works for visitors who are not signed in', async () => {
    const calls = mockApi({ 'GET /api/public/events/search': page([anEvent()]) });
    const user = renderApp('/');
    await user.type(header().getByRole('searchbox', { name: 'Search events' }), 'jazz{Enter}');
    expect(await screen.findByRole('article')).toHaveTextContent('Jazz Night');
    expect(calls.at(-1)!.path).toContain('name=jazz');
  });
});

describe('city selector', () => {
  it('starts on all cities and lists the cities that have events', async () => {
    signIn();
    mockApi(events);
    const user = renderApp('/events');
    const toggle = await header().findByRole('button', { name: 'City: All cities' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);

    const list = within(header().getByRole('list', { name: 'Cities' }));
    const names = list.getAllByRole('button').map((b) => b.textContent);
    expect(names[0]).toBe('All cities');
    for (const name of [
      'Mumbai',
      'Delhi',
      'Bengaluru',
      'Pune',
      'Hyderabad',
      'Chennai',
      'Kolkata',
    ]) {
      expect(names).toContain(name);
    }
    expect(list.getByRole('button', { name: 'All cities' })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  it('opens on hover, and closes with Escape or a click elsewhere', async () => {
    signIn();
    mockApi(events);
    const user = renderApp('/events');
    const toggle = await header().findByRole('button', { name: 'City: All cities' });
    await user.hover(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await user.unhover(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);
    await user.keyboard('{Escape}');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);
    await user.click(screen.getByRole('heading', { name: 'Upcoming events' }));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes once a city is chosen and shows it on the button', async () => {
    signIn();
    mockApi(events);
    const user = renderApp('/events');
    await chooseCity(user, 'Delhi');
    const toggle = header().getByRole('button', { name: 'City: Delhi' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('filters the events by the chosen city, keeping other filters', async () => {
    signIn();
    const calls = mockApi(events);
    const user = renderApp('/events?category=sports');
    await chooseCity(user, 'Pune');
    await screen.findByRole('heading', { name: 'Upcoming events' });
    const path = lastSearch(calls);
    expect(path).toContain('venue=Pune');
    expect(path).toContain('category=sports');
  });

  it('remembers the city and carries it into the other links', async () => {
    signIn();
    mockApi(events);
    const user = renderApp('/events');
    await chooseCity(user, 'Pune');
    expect(header().getByRole('link', { name: 'Concerts' })).toHaveAttribute(
      'href',
      '/events?category=concert&venue=Pune',
    );
    expect(localStorage.getItem('bookit.city')).toBe('Pune');
  });

  it('starts on the remembered city', async () => {
    localStorage.setItem('bookit.city', 'Chennai');
    signIn();
    mockApi(events);
    renderApp('/events');
    expect(await header().findByRole('button', { name: 'City: Chennai' })).toBeInTheDocument();
  });

  it('includes the city in a search from the top bar', async () => {
    localStorage.setItem('bookit.city', 'Mumbai');
    signIn();
    const calls = mockApi(events);
    const user = renderApp('/events');
    await user.type(
      await header().findByRole('searchbox', { name: 'Search events' }),
      'laugh{Enter}',
    );
    await screen.findByRole('heading', { name: 'Upcoming events' });
    const path = lastSearch(calls);
    expect(path).toContain('name=laugh');
    expect(path).toContain('venue=Mumbai');
  });

  it('goes back to every city when All cities is chosen', async () => {
    localStorage.setItem('bookit.city', 'Pune');
    signIn();
    const calls = mockApi(events);
    const user = renderApp('/events?venue=Pune');
    await chooseCity(user, 'All cities');
    await screen.findByRole('heading', { name: 'Upcoming events' });
    expect(lastSearch(calls)).not.toContain('venue=');
    expect(localStorage.getItem('bookit.city')).toBeNull();
  });
});

describe('account menu', () => {
  it('keeps the account links out of the bar until it is opened', async () => {
    signIn();
    mockApi(events);
    renderApp('/events');
    await screen.findByRole('button', { name: 'Account menu' });
    for (const name of ['My bookings', 'Help', 'Sign out']) {
      expect(header().queryByRole('link', { name })).not.toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Account menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('leads to the account page and the customer links', async () => {
    signIn();
    mockApi(events);
    const user = renderApp('/events');
    await openMenu(user);
    expect(screen.getByRole('button', { name: 'Account menu' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(header().getByRole('link', { name: 'Account settings' })).toHaveAttribute(
      'href',
      '/account',
    );
    expect(header().getByRole('link', { name: 'My bookings' })).toHaveAttribute(
      'href',
      '/bookings',
    );
    expect(header().queryByRole('link', { name: 'For you' })).not.toBeInTheDocument();
    expect(header().getByRole('link', { name: 'Help' })).toHaveAttribute('href', '/support');
    expect(header().queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
  });

  it('adds the Admin link for admins only', async () => {
    signIn('admin');
    mockApi(events);
    const user = renderApp('/events');
    await openMenu(user);
    expect(header().getByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin');
  });

  it('closes with Escape, with a click elsewhere, and after choosing a link', async () => {
    signIn();
    mockApi({ ...events, 'GET /api/bookings/me': { body: { data: [] } } });
    const user = renderApp('/events');
    const toggle = await screen.findByRole('button', { name: 'Account menu' });

    await user.click(toggle);
    await user.keyboard('{Escape}');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);
    await user.click(screen.getByRole('heading', { name: 'Upcoming events' }));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);
    await user.click(header().getByRole('link', { name: 'My bookings' }));
    expect(await screen.findByRole('heading', { name: 'My bookings' })).toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('signs out from the menu', async () => {
    signIn();
    mockApi(events);
    const user = renderApp('/events');
    await openMenu(user);
    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await header().findByRole('link', { name: 'Login' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Account menu' })).not.toBeInTheDocument();
  });

  it('shows visitors one purple Login button instead of a menu', async () => {
    mockApi({});
    renderApp('/');
    const bar = header();
    const login = bar.getByRole('link', { name: 'Login' });
    expect(login).toHaveAttribute('href', '/login');
    expect(login.className).toContain('btn-brand');
    expect(bar.queryByRole('link', { name: /Sign in|Join us/ })).not.toBeInTheDocument();
    expect(bar.queryByRole('button', { name: 'Account menu' })).not.toBeInTheDocument();
  });
});

describe('Bookit logo artwork', () => {
  const publicFile = (name: string) => resolve(__dirname, '../../public', name);
  const pngSize = (name: string) => {
    const bytes = readFileSync(publicFile(name));
    // PNG signature, then the IHDR chunk holds width and height as big-endian 32-bit numbers.
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), bytes: bytes.length };
  };

  it('uses the supplied logo image in the header, linking home', async () => {
    mockApi({});
    renderApp('/');
    const link = header().getByRole('link', { name: 'Bookit home' });
    // Decorative: the link already has a name, so the image has an empty alt.
    const image = link.querySelector('img');
    expect(image).toHaveAttribute('alt', '');
    expect(image).toHaveAttribute('src', '/bookit-logo.webp');
    expect(image).toHaveAttribute('width');
    expect(image).toHaveAttribute('height');
  });

  it('uses the same logo in the footer', async () => {
    mockApi({});
    renderApp('/');
    const image = within(screen.getByRole('contentinfo')).getByRole('img', { name: 'Bookit' });
    expect(image).toHaveAttribute('src', '/bookit-logo.webp');
  });

  it('ships a small copy of the logo, without empty margins to work round', () => {
    const bytes = readFileSync(publicFile('bookit-logo.webp'));
    expect(bytes.toString('latin1', 8, 12)).toBe('WEBP');
    expect(bytes.length).toBeLessThan(40_000);
    mockApi({});
    renderApp('/');
    const image = header().getByRole('link', { name: 'Bookit home' }).querySelector('img')!;
    // The drawing itself is 685 by 206.
    expect(image.width / image.height).toBeCloseTo(685 / 206, 1);
  });

  it('uses the ticket from the logo as the tab icon', () => {
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8');
    expect(html).toMatch(/<link rel="icon" type="image\/png" href="\/favicon\.png"/);
    const { width, height } = pngSize('favicon.png');
    expect(width).toBe(height);
    expect(width).toBeGreaterThanOrEqual(64);
  });
});

describe('categories dropdown under Events', () => {
  const toggle = () => header().getByRole('button', { name: 'Browse categories' });
  const others = ['Comedy', 'Festival', 'Workshop'];

  async function open(path = '/events') {
    signIn();
    const calls = mockApi(events);
    const user = renderApp(path);
    await screen.findByRole('heading', { name: 'Upcoming events' });
    return { calls, user };
  }

  it('stays closed until asked', async () => {
    await open();
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    for (const name of others) {
      expect(header().queryByRole('link', { name })).not.toBeInTheDocument();
    }
  });

  it('lists all events and the categories that have no link of their own', async () => {
    const { user } = await open();
    await user.click(toggle());
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');

    const menu = within(header().getByRole('list', { name: 'Categories' }));
    expect(menu.getByRole('link', { name: 'All events' })).toHaveAttribute('href', '/events');
    for (const name of others) {
      expect(menu.getByRole('link', { name })).toHaveAttribute(
        'href',
        `/events?category=${name.toLowerCase()}`,
      );
    }
    // Concerts, Sports and Movies are already in the bar.
    expect(menu.getAllByRole('link').map((a) => a.textContent)).toEqual(['All events', ...others]);
  });

  it('carries the chosen city into the categories', async () => {
    localStorage.setItem('bookit.city', 'Pune');
    const { user } = await open();
    await user.click(toggle());
    expect(header().getByRole('link', { name: 'Comedy' })).toHaveAttribute(
      'href',
      '/events?category=comedy&venue=Pune',
    );
  });

  it('opens on hover and closes when the pointer leaves', async () => {
    const { user } = await open();
    await user.hover(toggle());
    expect(header().getByRole('link', { name: 'Festival' })).toBeInTheDocument();
    await user.unhover(toggle());
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows the category that is chosen and then closes', async () => {
    const { calls, user } = await open();
    await user.click(toggle());
    await user.click(header().getByRole('link', { name: 'Comedy' }));
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
    await screen.findByRole('heading', { name: 'Upcoming events' });
    expect(lastSearch(calls)).toContain('category=comedy');
  });

  it('closes with a second click, with Escape and with a click elsewhere', async () => {
    const { user } = await open();
    await user.click(toggle());
    await user.click(toggle());
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle());
    await user.keyboard('{Escape}');
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle());
    await user.click(screen.getByRole('heading', { name: 'Upcoming events' }));
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');
  });
});
