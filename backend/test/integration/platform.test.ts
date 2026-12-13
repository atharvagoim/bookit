import { pino } from 'pino';
import { afterAll, describe, expect, it } from 'vitest';
import { openApiDocument } from '../../src/app.js';
import { createHarness } from '../support/harness.js';

const h = createHarness();
afterAll(() => h.close());

describe('platform behaviour', () => {
  it('reports health with security headers', async () => {
    const res = await h.api().get('/health');
    expect(res.body).toEqual({ status: 'ok' });
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('only allows configured origins', async () => {
    const allowed = await h.api().get('/health').set('Origin', 'http://localhost:5173');
    const other = await h.api().get('/health').set('Origin', 'https://evil.test');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('returns a JSON 404 for unknown routes', async () => {
    const res = await h.api().get('/nope');
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('hides internal errors and keeps their messages out of the log', async () => {
    const lines: string[] = [];
    const broken = createHarness({
      logger: pino({ level: 'info' }, { write: (line: string) => lines.push(line) }),
      authProvider: {
        signUp: () => Promise.reject(new Error('secret@example.test password=hunter2')),
        signIn: () => Promise.reject(new Error('unused')),
        refresh: () => Promise.reject(new Error('unused')),
        signOut: () => Promise.reject(new Error('unused')),
        rename: () => Promise.reject(new Error('unused')),
        changeEmail: () => Promise.reject(new Error('unused')),
        changePassword: () => Promise.reject(new Error('unused')),
        signOutEverywhere: () => Promise.reject(new Error('unused')),
      },
    });
    const res = await broken
      .api()
      .post('/api/auth/register')
      .send({ name: 'Ab', email: 'a@example.test', password: 'password-1' });
    expect(res.status).toBe(500);
    expect(res.text).not.toContain('hunter2');
    expect(lines.join('')).not.toMatch(/hunter2|password-1|a@example\.test/);
    await broken.close();
  });

  it('documents every required endpoint in OpenAPI', () => {
    const paths = openApiDocument().paths as Record<string, Record<string, unknown>>;
    const documented = Object.entries(paths).flatMap(([path, ops]) =>
      Object.keys(ops).map((method) => `${method.toUpperCase()} ${path}`),
    );
    expect(documented).toEqual(
      expect.arrayContaining([
        'POST /api/auth/register',
        'POST /api/auth/login',
        'GET /api/auth/me',
        'POST /api/events',
        'GET /api/events',
        'GET /api/events/search',
        'GET /api/events/{id}',
        'PUT /api/events/{id}',
        'DELETE /api/events/{id}',
        'POST /api/events/{id}/book',
        'POST /api/events/{id}/add-seats',
        'GET /api/bookings/me',
        'POST /api/bookings/{id}/cancel',
        'GET /api/admin/events',
        'GET /api/admin/bookings',
      ]),
    );
  });
});
