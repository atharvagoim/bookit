import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PHOTOS, photoFor } from '../lib/photos';
import { CATEGORIES } from '../lib/types';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

const file = (src: string) => resolve(__dirname, '../../public' + src);

describe('the photo library', () => {
  it('has at least two photos for every category', () => {
    for (const category of CATEGORIES) {
      expect(PHOTOS.filter((p) => p.category === category).length, category).toBeGreaterThanOrEqual(
        2,
      );
    }
  });

  it('ships every listed photo as a web-sized JPEG', () => {
    for (const photo of PHOTOS) {
      expect(existsSync(file(photo.src)), photo.src).toBe(true);
      expect(readFileSync(file(photo.src)).subarray(0, 2).toString('hex')).toBe('ffd8');
      expect(statSync(file(photo.src)).size, photo.src).toBeLessThan(260_000);
    }
  });

  it('credits every photo with an author, an open licence and its source page', () => {
    for (const photo of PHOTOS) {
      expect(photo.author, photo.src).not.toBe('');
      expect(photo.licence, photo.src).toMatch(/^(CC0|CC BY|Public domain)/i);
      expect(photo.source).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
    }
  });

  it('gives an event the same photo every time, from its own category', () => {
    const first = photoFor('CON-MONSOON', 'concert');
    expect(photoFor('CON-MONSOON', 'concert')).toBe(first);
    expect(first.category).toBe('concert');
    const seen = new Set(Array.from({ length: 30 }, (_, i) => photoFor(`EV-${i}`, 'sports').src));
    expect(seen.size).toBeGreaterThan(1);
  });
});

describe('photos in the app', () => {
  const event = anEvent({ id: 'e1', eventCode: 'WRK-X', category: 'workshop' });

  it('shows the event’s photo on its card, and the drawn art if it cannot load', async () => {
    signIn();
    mockApi({ 'GET /api/events/search': page([event]) });
    renderApp('/events');
    const card = await screen.findByRole('article');
    const image = card.querySelector('img')!;
    expect(image).toHaveAttribute('src', photoFor('WRK-X', 'workshop').src);
    expect(image).toHaveAttribute('alt', '');

    fireEvent.error(image);
    expect(card.querySelector('img')).toBeNull();
    expect(card.querySelector('svg')).not.toBeNull();
  });

  it('shows the photo on the event page too', async () => {
    signIn();
    mockApi({ 'GET /api/events/e1': { body: { data: event } } });
    renderApp('/events/e1');
    await screen.findByRole('heading', { name: event.name });
    expect(document.querySelector('main img')).toHaveAttribute(
      'src',
      photoFor('WRK-X', 'workshop').src,
    );
  });

  it('lists the credits on a page anyone can open from the footer', async () => {
    mockApi({});
    const user = renderApp('/');
    await user.click(
      within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Photo credits' }),
    );
    expect(await screen.findByRole('heading', { name: 'Photo credits' })).toBeInTheDocument();
    const rows = screen.getAllByRole('listitem');
    expect(rows.length).toBeGreaterThanOrEqual(PHOTOS.length);
    for (const photo of PHOTOS.slice(0, 3)) {
      expect(screen.getAllByText(photo.author, { exact: false }).length).toBeGreaterThan(0);
    }
    expect(screen.getAllByRole('link', { name: 'Source' })[0]).toHaveAttribute(
      'href',
      PHOTOS[0]!.source,
    );
  });
});
