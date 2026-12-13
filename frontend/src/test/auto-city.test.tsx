import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

type Success = (position: { coords: { latitude: number; longitude: number } }) => void;

const PUNE = { latitude: 18.5204, longitude: 73.8567 };

function browserAt(coords: { latitude: number; longitude: number } | null) {
  const getCurrentPosition = vi.fn((success: Success, failure: (e: { code: number }) => void) =>
    coords ? success({ coords }) : failure({ code: 1 }),
  );
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition },
  });
  return getCurrentPosition;
}

afterEach(() => {
  delete (navigator as { geolocation?: unknown }).geolocation;
});

const header = () => within(screen.getByRole('banner'));
const city = (name: string) => header().findByRole('button', { name: `City: ${name}` });

function open(path = '/events') {
  signIn();
  const calls = mockApi({
    'GET /api/events/search': page([anEvent()]),
    'GET /api/events': page([anEvent()]),
  });
  return { calls, user: renderApp(path) };
}

describe('setting the city automatically', () => {
  it('picks the nearest city on opening the app, and filters the events by it', async () => {
    browserAt(PUNE);
    const { calls } = open();
    expect(await city('Pune')).toBeInTheDocument();
    await waitFor(() => expect(calls.at(-1)!.path).toContain('venue=Pune'));
  });

  it('keeps following the visitor on later visits', async () => {
    localStorage.setItem('bookit.city', 'Delhi');
    localStorage.setItem('bookit.cityFrom', 'location');
    browserAt(PUNE);
    open();
    expect(await city('Pune')).toBeInTheDocument();
  });

  it.each([
    ['a city', 'Mumbai', 'Mumbai'],
    ['all cities', '', 'All cities'],
  ])('leaves %s picked by hand alone', async (_case, stored, shown) => {
    if (stored) localStorage.setItem('bookit.city', stored);
    localStorage.setItem('bookit.cityFrom', 'visitor');
    const asked = browserAt(PUNE);
    open();
    expect(await city(shown)).toBeInTheDocument();
    expect(asked).not.toHaveBeenCalled();
  });

  it('remembers a choice from the menu as made by hand', async () => {
    browserAt(PUNE);
    const { user } = open();
    await user.click(await city('Pune'));
    await user.click(header().getByRole('button', { name: 'Chennai' }));
    expect(localStorage.getItem('bookit.cityFrom')).toBe('visitor');
    expect(await city('Chennai')).toBeInTheDocument();
  });

  it('stays quiet when location is refused', async () => {
    const asked = browserAt(null);
    open();
    await screen.findByText('Jazz Night');
    expect(asked).toHaveBeenCalledTimes(1);
    expect(await city('All cities')).toBeInTheDocument();
    expect(screen.queryByText(/location is blocked/i)).not.toBeInTheDocument();
  });

  it('does not replace a city already chosen in the address', async () => {
    browserAt(PUNE);
    const { calls } = open('/events?venue=Goa');
    await screen.findByText('Jazz Night');
    expect(calls.every((c) => !c.path.includes('venue=Pune'))).toBe(true);
  });
});
