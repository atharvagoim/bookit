import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cropRect } from '../lib/crop-image';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const jazz = anEvent({ id: 'j1', name: 'Jazz Night' });
const laughs = anEvent({ id: 'c1', name: 'Laugh Lab', category: 'comedy' });
const slides = [
  { id: 'b1', image: null, event: jazz },
  { id: 'b2', image: '/api/banners/b2/image?v=1', event: laughs },
];

async function home(banners = slides) {
  signIn();
  mockApi({
    'GET /api/events': page([jazz, laughs]),
    'GET /api/banners': { body: { data: banners } },
  });
  renderApp('/');
  const region = await screen.findByRole('region', { name: 'Featured event' });
  return () => within(region);
}

afterEach(() => vi.useRealTimers());

describe('the sliding banners', () => {
  it('show one at a time, moving with the arrows and dots', async () => {
    const banner = await home();
    const link = () => banner().getByRole('link');
    expect(link()).toHaveAttribute('href', '/events/j1');
    fireEvent.click(banner().getByRole('button', { name: 'Next banner' }));
    expect(link()).toHaveAttribute('href', '/events/c1');
    fireEvent.click(banner().getByRole('button', { name: 'Next banner' }));
    expect(link()).toHaveAttribute('href', '/events/j1');
    fireEvent.click(banner().getByRole('button', { name: 'Previous banner' }));
    expect(link()).toHaveAttribute('href', '/events/c1');
    fireEvent.click(banner().getByRole('button', { name: 'Show banner 1' }));
    expect(link()).toHaveAttribute('href', '/events/j1');
  });

  it('shows the admin’s own picture when there is one, still naming the event', async () => {
    const banner = await home([slides[1]!]);
    expect(banner().getByRole('link', { name: /Laugh Lab/ })).toBeInTheDocument();
    expect(banner().getByRole('link').querySelector('img')!.getAttribute('src')).toContain(
      '/api/banners/b2/image?v=1',
    );
    expect(banner().queryByRole('button', { name: 'Next banner' })).not.toBeInTheDocument();
  });

  it('moves on by itself, and waits while pointed at', async () => {
    const banner = await home();
    vi.useFakeTimers();
    fireEvent.mouseEnter(banner().getByRole('link'));
    fireEvent.mouseLeave(banner().getByRole('link'));
    act(() => vi.advanceTimersByTime(6000));
    expect(banner().getByRole('link')).toHaveAttribute('href', '/events/c1');
    fireEvent.mouseEnter(screen.getByRole('region', { name: 'Featured event' }));
    act(() => vi.advanceTimersByTime(20_000));
    expect(banner().getByRole('link')).toHaveAttribute('href', '/events/c1');
  });

  it('crops a banner picture as 16:9', () => {
    expect(cropRect(2000, 2000, { zoom: 1, x: 0, y: 0.5 }, 16 / 9)).toEqual({
      x: 0,
      y: 438,
      width: 2000,
      height: 1125,
    });
  });
});
