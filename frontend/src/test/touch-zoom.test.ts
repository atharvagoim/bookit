import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(resolve(__dirname, path), 'utf8');

/** Phone browsers zoom into a focused field whose text is under 16px. */
describe('typing on a phone', () => {
  it('gives every text field 16px text on touch screens, whatever its own class', () => {
    expect(read('../index.css')).toMatch(
      /@media \(pointer: coarse\) \{\s*input,\s*select,\s*textarea \{\s*font-size: 16px !important;/,
    );
  });

  it('still lets people pinch to zoom', () => {
    expect(read('../../index.html')).not.toMatch(/user-scalable=no|maximum-scale/);
  });
});
