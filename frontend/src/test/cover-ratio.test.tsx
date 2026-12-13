import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EventImage } from '../features/events/EventImage';
import { aBooking, mockApi, renderApp, signIn } from './utils';

describe('event covers', () => {
  it('are 3:4 wherever they appear, the drawn stand-in included', () => {
    const { container } = render(<EventImage seed="X-1" category="concert" className="w-24" />);
    const image = container.querySelector('img')!;
    expect(image.className).toContain('aspect-[3/4]');
    expect(image.className).toContain('object-cover');

    fireEvent.error(image);
    expect(container.querySelector('svg')!.getAttribute('class')).toContain('aspect-[3/4]');
  });

  it('keep that shape on My bookings, rather than a cropped strip', async () => {
    signIn();
    mockApi({ 'GET /api/bookings/me': { body: { data: [aBooking()] } } });
    renderApp('/bookings');
    await screen.findByText('Jazz Night');
    const image = document.querySelector('main img')!;
    expect(image.className).not.toMatch(/(^| )h-24( |$)|sm:h-auto/);
  });
});
