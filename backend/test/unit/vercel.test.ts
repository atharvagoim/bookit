import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { waitUntil } from '@vercel/functions';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../../src/config/env.js';
import { bookEventHandler } from '../../src/modules/bookings/bookings.routes.js';
import { packaged } from '../../src/shared/packaged.js';

vi.mock('@vercel/functions', async (original) => ({
  ...(await original<object>()),
  waitUntil: vi.fn(),
}));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.resetModules();
});

const root = resolve(import.meta.dirname, '../../..');
const settings = {
  DATABASE_URL: 'postgres://user:pw@localhost:5432/db',
  SUPABASE_URL: 'https://abc.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'publishable',
};

describe('the server on Vercel', () => {
  const start = async (extra: Record<string, string>) => {
    const listen = vi
      .spyOn(http.Server.prototype, 'listen')
      .mockImplementation(() => new EventEmitter() as http.Server);
    for (const [key, value] of Object.entries({ ...settings, ...extra })) vi.stubEnv(key, value);
    const { default: app } = await import('../../src/server.js');
    return { app, listen };
  };

  it('hands over the app instead of opening a port', async () => {
    const { app, listen } = await start({ VERCEL: '1' });
    expect(app).toBeTypeOf('function');
    expect(listen).not.toHaveBeenCalled();
  });

  it('opens a port anywhere else', async () => {
    const { listen } = await start({ VERCEL: '' });
    expect(listen).toHaveBeenCalledTimes(1);
  });

  it('has settings that suit it, each of which can still be changed', () => {
    const host = { VERCEL: '1', VERCEL_PROJECT_PRODUCTION_URL: 'bookit.vercel.app' };
    const env = loadEnv({ ...settings, ...host });
    // One proxy, which sets the visitor's address itself.
    expect(env.TRUST_PROXY).toBe(1);
    // Many copies of the server share the database's few connections.
    expect(env.DB_POOL_MAX).toBe(3);
    expect(env.CORS_ORIGINS).toEqual(['https://bookit.vercel.app']);
    expect(loadEnv({ ...settings, ...host, DB_POOL_MAX: '5' }).DB_POOL_MAX).toBe(5);
    expect(loadEnv(settings)).toMatchObject({ TRUST_PROXY: 0, DB_POOL_MAX: 10 });
  });

  it('is kept running until the booking email has gone', async () => {
    const send = vi.fn(async () => {});
    const booking = {
      id: 'b1',
      tickets: 1,
      totalPrice: '10.00',
      stand: null,
      seats: [],
      event: {
        name: 'Jazz',
        venue: 'Hall',
        eventDate: '2031-01-01T10:00:00Z',
        category: 'concert',
      },
    };
    const service = { book: async () => ({ booking, replayed: false }) };
    const req = {
      body: { tickets: 1 },
      params: { id: '6f9619ff-8b86-4d01-b42d-00cf4fc964ff' },
      get: () => undefined,
      user: { id: 'u1', name: 'Asha', email: 'a@example.test', role: 'customer' },
    };
    const res = { set: vi.fn(), status: () => ({ json: vi.fn() }) };
    const handler = bookEventHandler(service as never, { send });
    await handler(req as never, res as never, vi.fn());
    expect(send).toHaveBeenCalledTimes(1);
    expect(waitUntil).toHaveBeenCalledWith(expect.any(Promise));
  });
});

describe('a file packed with the server', () => {
  it('is found beside the code, or in the place Vercel puts it', () => {
    const dir = mkdtempSync(join(tmpdir(), 'packed-'));
    mkdirSync(join(dir, 'backend'));
    writeFileSync(join(dir, 'backend/notes.md'), 'packed');
    vi.spyOn(process, 'cwd').mockReturnValue(dir);
    // Vercel keeps such files under backend/ but moves the code up, out of backend/dist.
    const moved = new URL('../notes.md', pathToFileURL(join(dir, 'app.js')));
    expect(readFileSync(packaged(moved, 'notes.md'), 'utf8')).toBe('packed');

    // A folder keeps its closing slash, or files in it would be looked for one level up.
    const folder = packaged(new URL('../docs/', moved), 'docs/');
    expect(new URL('a.md', folder).pathname).toMatch(/backend\/docs\/a\.md$/);

    const beside = pathToFileURL(join(dir, 'backend/notes.md'));
    expect(packaged(beside, 'notes.md')).toEqual(beside);
  });
});

describe('vercel.json', () => {
  const config = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));

  it('sends /api to the backend ahead of the page that answers everything else', () => {
    const to = (path: string) =>
      config.rewrites.find((r: { source: string }) => new RegExp(`^${r.source}$`).test(path))
        .destination.service;
    expect(to('/api/events')).toBe('backend');
    expect(to('/api/public/events/1/seats')).toBe('backend');
    expect(to('/health')).toBe('backend');
    for (const path of ['/', '/events/1', '/admin', '/assets/index.js']) {
      expect(to(path), path).toBe('frontend');
    }
  });

  it('starts the file that builds the app, and answers any page address with the app', () => {
    const { backend, frontend } = config.services;
    expect(existsSync(join(root, backend.root, backend.entrypoint))).toBe(true);
    expect(backend.entrypoint).toBe('src/server.ts');
    expect(frontend.rewrites).toEqual([{ source: '/(.*)', destination: '/index.html' }]);
    expect(existsSync(join(root, 'frontend/vercel.json'))).toBe(false);
  });

  it('runs the sweep of run-out seat holds no more than daily, which every plan allows', () => {
    expect(config.crons).toEqual([{ path: '/api/internal/sweep', schedule: '0 3 * * *' }]);
  });
});
