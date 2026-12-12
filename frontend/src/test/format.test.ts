import { describe, expect, it } from 'vitest';
import { cityOf } from '../lib/format';

describe('cityOf', () => {
  it('takes the city from the end of "venue, city"', () => {
    expect(cityOf('Wankhede Stadium, Mumbai')).toBe('Mumbai');
  });

  it('uses the last part when the venue itself contains commas', () => {
    expect(cityOf('Hall A, Convention Centre, Bengaluru')).toBe('Bengaluru');
  });

  it('falls back to the whole text when there is no comma', () => {
    expect(cityOf('Online')).toBe('Online');
  });

  it('ignores stray spaces and trailing commas', () => {
    expect(cityOf('  Prithvi Theatre ,  Mumbai , ')).toBe('Mumbai');
  });
});
