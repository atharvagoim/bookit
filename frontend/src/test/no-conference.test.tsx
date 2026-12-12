import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../lib/types';
import { anEvent, mockApi, page, renderApp, signIn } from './utils';

describe('no conference section', () => {
  it('is not one of the categories the site offers', () => {
    expect(CATEGORIES).not.toContain('conference');
  });

  it.each(['/', '/events'])('is not offered anywhere on %s', async (path) => {
    signIn();
    mockApi({
      'GET /api/events': page([anEvent({ id: 'e1' })]),
      'GET /api/events/search': page([anEvent({ id: 'e1' })]),
    });
    renderApp(path);
    await screen.findByRole('banner');
    await screen.findByRole('article');
    expect(screen.queryByText(/conference/i)).not.toBeInTheDocument();
  });
});
