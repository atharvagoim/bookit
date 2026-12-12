import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { apiBase } from '../api/base';

describe('where the browser sends API requests', () => {
  it.each(['localhost', '127.0.0.1'])('uses the configured address on %s', (host) => {
    expect(apiBase('http://localhost:4000', host)).toBe('http://localhost:4000');
    expect(apiBase(undefined, host)).toBe('http://localhost:4000');
  });

  it('uses the page’s own address when opened through a tunnel or another device', () => {
    for (const host of ['my-demo.ngrok-free.dev', '192.168.1.20']) {
      expect(apiBase('http://localhost:4000', host)).toBe('');
      expect(apiBase('http://127.0.0.1:4000/', host)).toBe('');
    }
  });

  it('keeps a real API address wherever the page is', () => {
    expect(apiBase('https://api.example.com', 'www.example.com')).toBe('https://api.example.com');
  });

  it('has the dev server pass /api on to the local API and accept ngrok addresses', () => {
    // Read as text: the config cannot be loaded inside the browser-like test environment.
    const config = readFileSync(resolve(__dirname, '../../vite.config.ts'), 'utf8');
    expect(config).toContain("proxy: { '/api': 'http://localhost:4000' }");
    expect(config).toContain("allowedHosts: ['.ngrok-free.dev', '.ngrok-free.app']");
  });
});
