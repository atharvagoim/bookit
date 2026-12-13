import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, render, screen } from '@testing-library/react';
import { Suspense, type ReactNode } from 'react';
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

describe('when the code cannot be fetched', () => {
  const gone = async (): Promise<{ Shown: typeof Shown }> => {
    throw new Error('gone');
  };
  const open = async (Page: () => ReactNode, reload: () => void) => {
    vi.stubGlobal('location', { ...window.location, reload });
    await act(async () => {
      render(
        <Suspense fallback="Loading">
          <Page />
        </Suspense>,
      );
    });
  };

  it('fetching ahead fails quietly, and is tried again when the page is opened', async () => {
    const load = vi.fn(gone).mockImplementationOnce(gone);
    const Page = lazyPage(load, 'Shown');
    const reload = vi.fn();
    await expect(Page.preload()).rejects.toThrow('gone');
    load.mockImplementation(async () => ({ Shown }));
    await open(Page, reload);
    expect(await screen.findByText('The page')).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
  });

  it('an opened page reloads once, as a new release moves the files, then says what is wrong', async () => {
    sessionStorage.clear();
    const reload = vi.fn();
    await open(lazyPage(gone, 'Shown'), reload);
    expect(reload).toHaveBeenCalledTimes(1);
    await open(lazyPage(gone, 'Shown'), reload);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/could not be loaded/)).toBeInTheDocument();
  });
});

describe('what everyone downloads', () => {
  it('leaves out the admin portal, the forms and the checkout', () => {
    const app = read('App.tsx') + read('layouts/AppLayout.tsx');
    expect(app).not.toMatch(/from '[^']*(pages\/admin|AdminLayout|AuthPages|EventDetailPage)/);
  });
});
