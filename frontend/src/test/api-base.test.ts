import { describe, expect, it } from 'vitest';
import config from '../../vite.config';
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
    expect(config.server?.proxy).toEqual({ '/api': 'http://localhost:4000' });
    expect(config.server?.allowedHosts).toEqual(['.ngrok-free.dev', '.ngrok-free.app']);
  });
});
