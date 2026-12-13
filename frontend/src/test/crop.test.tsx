import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cropRect, cropToFile } from '../lib/crop-image';
import type * as cropImage from '../lib/crop-image';
import { anEvent, mockApi, renderApp, signIn } from './utils';

// jsdom cannot draw, so the drawing is replaced; the arithmetic is tested for real.
vi.mock('../lib/crop-image', async (original) => ({
  ...(await original<typeof cropImage>()),
  cropToFile: vi.fn(async () => new File(['cropped'], 'cover.jpg', { type: 'image/jpeg' })),
  loadPicture: vi.fn(async (source: Blob | string) => ({
    url: typeof source === 'string' ? source : 'blob:picked',
    width: 2000,
    height: 1500,
  })),
}));

describe('the 2:3 crop', () => {
  it('takes the largest 2:3 piece, from the middle', () => {
    expect(cropRect(2000, 1500, { zoom: 1, x: 0.5, y: 0.5 })).toEqual({
      x: 500,
      y: 0,
      width: 1000,
      height: 1500,
    });
  });

  it('shrinks with zoom and can be moved to any edge without leaving the picture', () => {
    expect(cropRect(2000, 1500, { zoom: 2, x: 0, y: 1 })).toEqual({
      x: 0,
      y: 750,
      width: 500,
      height: 750,
    });
    expect(cropRect(600, 2000, { zoom: 1, x: 0.5, y: 1 })).toEqual({
      x: 0,
      y: 1100,
      width: 600,
      height: 900,
    });
  });
});

const file = new File([new Uint8Array(10)], 'a.png', { type: 'image/png' });

async function edit(event = anEvent()) {
  signIn('admin');
  const calls = mockApi({
    'GET /api/auth/me': {
      body: { data: { id: 'u1', name: 'A', email: 'a@b.test', role: 'admin' } },
    },
    'GET /api/events/e1': { body: { data: event } },
    'PUT /api/events/e1/cover': { status: 204 },
  });
  const user = renderApp('/admin/events/e1/edit');
  await screen.findByRole('heading', { name: 'Edit event' });
  const cropper = () => within(screen.getByRole('dialog', { name: 'Crop cover' }));
  const puts = () => calls.filter((c) => c.method === 'PUT');
  return { user, cropper, puts };
}

describe('cropping a cover', () => {
  beforeEach(() => vi.mocked(cropToFile).mockClear());

  it('opens on a chosen picture and sends the cropped one, not the original', async () => {
    const { user, cropper, puts } = await edit();
    await user.upload(screen.getByLabelText('Add cover'), file);
    expect(await screen.findByRole('dialog', { name: 'Crop cover' })).toBeInTheDocument();
    expect(puts()).toHaveLength(0);
    for (const name of ['Zoom', 'Left to right', 'Top to bottom']) {
      expect(cropper().getByRole('slider', { name })).toBeInTheDocument();
    }

    await user.click(cropper().getByRole('button', { name: 'Save cover' }));
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0]!.headers['Content-Type']).toBe('image/jpeg');
    expect(cropToFile).toHaveBeenCalledWith('blob:picked', {
      x: 500,
      y: 0,
      width: 1000,
      height: 1500,
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([
    ['an uploaded cover', '/api/events/e1/cover?v=5', '/api/events/e1/cover?v=5'],
    ['the built-in artwork', null, '/concerts/'],
  ])('can rework %s already on the event', async (_what, cover, source) => {
    const { user, cropper } = await edit(anEvent({ cover }));
    await user.click(screen.getByRole('button', { name: 'Crop current cover' }));
    const image = await screen.findByRole('img', { name: 'Cover being cropped' });
    expect(image.getAttribute('src')).toContain(source);
    expect(cropper().getByRole('button', { name: 'Save cover' })).toBeInTheDocument();
  });

  it('sends nothing when closed', async () => {
    const { user, cropper, puts } = await edit();
    await user.upload(screen.getByLabelText('Add cover'), file);
    await screen.findByRole('dialog');
    await user.click(cropper().getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(puts()).toHaveLength(0);
  });
});
