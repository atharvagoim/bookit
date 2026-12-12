import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CITIES } from '../lib/cities';
import { nearestCity } from '../lib/nearest-city';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

describe('finding the nearest city', () => {
  it.each([
    [19.076, 72.8777, 'Mumbai'],
    [28.4595, 77.0266, 'Delhi'], // Gurugram
    [19.033, 73.0297, 'Mumbai'], // Navi Mumbai
    [18.5204, 73.8567, 'Pune'],
    [12.9716, 77.5946, 'Bengaluru'],
    [15.2993, 74.124, 'Goa'],
    [9.9312, 76.2673, 'Kochi'],
  ])('puts %d, %d in %s', (latitude, longitude, city) => {
    expect(nearestCity(latitude, longitude)).toBe(city);
  });

  it('gives no city when none is close', () => {
    expect(nearestCity(51.5072, -0.1276)).toBeNull(); // London
    expect(nearestCity(26.1445, 91.7362)).toBeNull(); // Guwahati
  });

  it('knows where every listed city is', () => {
    const found = new Set<string>();
    for (let latitude = 8; latitude <= 30; latitude += 0.25) {
      for (let longitude = 70; longitude <= 90; longitude += 0.25) {
        const city = nearestCity(latitude, longitude);
        if (city) found.add(city);
      }
    }
    expect([...found].sort()).toEqual([...CITIES].sort());
  });
});

type Success = (position: { coords: { latitude: number; longitude: number } }) => void;
type Failure = (error: { code: number }) => void;

function fakeLocation(run: (success: Success, failure: Failure) => void) {
  const getCurrentPosition = vi.fn(run);
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition },
  });
  return getCurrentPosition;
}
const at = (latitude: number, longitude: number) =>
  fakeLocation((success) => success({ coords: { latitude, longitude } }));

afterEach(() => {
  delete (navigator as { geolocation?: unknown }).geolocation;
});

const header = () => within(screen.getByRole('banner'));

async function useMyLocation() {
  signIn();
  const calls = mockApi({ 'GET /api/events/search': page([anEvent()]) });
  const user = renderApp('/events?category=comedy');
  await screen.findByText('Jazz Night');
  await user.click(header().getByRole('button', { name: /^City: / }));
  await user.click(header().getByRole('button', { name: 'Use my location' }));
  return { calls };
}

describe('“Use my location” in the city menu', () => {
  it('chooses the nearest city, filtering the events and keeping other filters', async () => {
    at(18.5204, 73.8567);
    const { calls } = await useMyLocation();
    expect(await header().findByRole('button', { name: 'City: Pune' })).toBeInTheDocument();
    const last = calls.at(-1)!.path;
    expect(last).toContain('venue=Pune');
    expect(last).toContain('category=comedy');
    expect(localStorage.getItem('bookit.city')).toBe('Pune');
    expect(calls.some((c) => c.path.includes('73.85'))).toBe(false);
  });

  it('does not ask for the location until the visitor does', async () => {
    const asked = at(18.5204, 73.8567);
    signIn();
    mockApi({ 'GET /api/events/search': page([anEvent()]) });
    renderApp('/events');
    await screen.findByText('Jazz Night');
    expect(asked).not.toHaveBeenCalled();
  });

  it.each([
    ['permission is refused', 1, /location is blocked/i],
    ['the position cannot be found', 2, /could not find your location/i],
    ['it takes too long', 3, /could not find your location/i],
  ])('says what happened when %s, and leaves the city alone', async (_case, code, message) => {
    fakeLocation((_success, failure) => failure({ code }));
    await useMyLocation();
    expect(await header().findByRole('status')).toHaveTextContent(message);
    expect(header().getByRole('button', { name: 'City: All cities' })).toBeInTheDocument();
  });

  it('says so when there are no events near the visitor', async () => {
    at(51.5072, -0.1276);
    await useMyLocation();
    expect(await header().findByRole('status')).toHaveTextContent(/no events near you/i);
  });

  it('says so when the browser cannot share a location', async () => {
    await useMyLocation();
    expect(await header().findByRole('status')).toHaveTextContent(/cannot share your location/i);
  });
});
