import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { pages } from '../pages';
import { sessionStore } from '../api/session-store';

// Tests are about what pages do, not about fetching them; lazy-page.test.tsx covers that. Not any
// sooner, or a test file could no longer replace a module that a page uses.
beforeAll(async () => {
  await Promise.all(Object.values(pages).map((page) => page.preload()));
});

configure({ asyncUtilTimeout: 15_000 });

// jsdom has no modal dialog support.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};

/**
 * Newer Node versions ship an experimental `localStorage` that hides jsdom's, so tests would see
 * none. A fresh in-memory one per test also stops a remembered setting leaking between tests.
 */
class MemoryStorage implements Storage {
  private readonly items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  setItem(key: string, value: string) {
    this.items.set(key, String(value));
  }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', new MemoryStorage());
});

afterEach(() => {
  cleanup();
  sessionStore.set(null);
  vi.unstubAllGlobals();
});
