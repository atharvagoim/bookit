import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONCERT_POSTERS, HEADLINE_POSTERS, imageFor } from '../lib/artwork';

describe('posters for named music festivals', () => {
  it('ships each as a web-sized JPEG', () => {
    for (const kind of ['magneticFields', 'ziro', 'nh7'] as const) {
      const file = resolve(__dirname, '../../public' + HEADLINE_POSTERS[kind]);
      expect(existsSync(file), kind).toBe(true);
      expect(readFileSync(file).subarray(0, 2).toString('hex')).toBe('ffd8');
      expect(statSync(file).size).toBeLessThan(260_000);
    }
  });

  it.each([
    ['FST-MAGNETIC', 'Magnetic Fields Festival', 'magneticFields'],
    ['FST-ZIRO', 'Ziro Festival of Music', 'ziro'],
    ['FST-NH7', 'NH7 Weekender', 'nh7'],
  ] as const)('gives %s (%s) its own poster', (code, name, kind) => {
    for (const category of ['festival', 'concert'] as const) {
      expect(imageFor(code, category, name)).toBe(HEADLINE_POSTERS[kind]);
    }
  });

  it('does not hand these posters to any other event', () => {
    const own = Object.values(HEADLINE_POSTERS) as string[];
    expect(Object.values(CONCERT_POSTERS).some((src) => own.includes(src))).toBe(false);
    for (const [category, name] of [
      ['conference', 'Ziro Waste Summit'],
      ['concert', 'Zero Hour Live'],
      ['festival', 'Hornbill Festival'],
    ] as const) {
      expect(own).not.toContain(imageFor('X-1', category, name));
    }
  });
});
