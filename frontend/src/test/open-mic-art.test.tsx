import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COMEDY_POSTERS, imageFor, OPEN_MIC_POSTER } from '../lib/artwork';

describe('open mic poster', () => {
  it('ships as a web-sized JPEG', () => {
    const file = resolve(__dirname, '../../public' + OPEN_MIC_POSTER);
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file).subarray(0, 2).toString('hex')).toBe('ffd8');
    expect(statSync(file).size).toBeLessThan(220_000);
  });

  it.each([
    ['COM-OPEN-HYD', 'Hyderabad Open Mic'],
    ['X-1', 'Tuesday open-mic night'],
  ])('is used for the comedy open mic %s (%s)', (code, name) => {
    expect(imageFor(code, 'comedy', name)).toBe(OPEN_MIC_POSTER);
  });

  it('goes by the name only: a stand-up show is not an open mic, whatever its code', () => {
    expect(COMEDY_POSTERS).toContain(imageFor('COM-OPENMIC', 'comedy', 'Friday Night Stand-up'));
  });

  it('leaves other comedy shows, and other kinds of open mic, as they were', () => {
    expect(COMEDY_POSTERS).toContain(imageFor('COM-CANVAS', 'comedy', 'Canvas Laugh Club'));
    expect(imageFor('WRK-1', 'workshop', 'Open Mic Writing')).not.toBe(OPEN_MIC_POSTER);
  });
});
