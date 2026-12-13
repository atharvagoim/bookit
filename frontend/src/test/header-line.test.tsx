import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockApi, renderApp } from './utils';

describe('the top bar', () => {
  it.each(['/', '/policies', '/credits'])('has no line under it on %s', (path) => {
    mockApi({});
    renderApp(path);
    expect(screen.getByRole('banner').className).not.toMatch(/(^| )border/);
  });
});
