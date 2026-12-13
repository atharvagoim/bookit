import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('building the frontend on its own, as its Docker image does', () => {
  it('declares the Node types its tests are checked with', () => {
    // Without this the build only works where another workspace has installed them.
    const manifest = JSON.parse(readFileSync(resolve(__dirname, '../../package.json'), 'utf8'));
    expect(manifest.devDependencies).toHaveProperty('@types/node');
  });
});
