import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, render, screen } from '@testing-library/react';
import { Suspense } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { lazyPage } from '../lib/lazy-page';

const read = (file: string) => readFileSync(resolve(__dirname, '..', file), 'utf8');
const Shown = () => <p>The page</p>;

describe('a page fetched when needed', () => {
  it('waits for its code, fetching it once', async () => {
    const load = vi.fn(async () => ({ Shown }));
    const Page = lazyPage(load, 'Shown');
    await act(async () => {
      render(
        <Suspense fallback="Loading">
          <Page />
        </Suspense>,
      );
    });
    expect(await screen.findByText('The page')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('appears at once when fetched ahead of time', async () => {
    const Page = lazyPage(async () => ({ Shown }), 'Shown');
    await Page.preload();
    render(<Page />);
    expect(screen.getByText('The page')).toBeInTheDocument();
  });
});

describe('what everyone downloads', () => {
  it('leaves out the admin portal, the forms and the checkout', () => {
    const app = read('App.tsx') + read('layouts/AppLayout.tsx');
    expect(app).not.toMatch(/from '[^']*(pages\/admin|AdminLayout|AuthPages|EventDetailPage)/);
  });
});
