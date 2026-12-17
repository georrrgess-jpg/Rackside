/** V23 celebrations: the pure timing and sheet-identity pieces (no browser). */
import { describe, it, expect } from 'vitest';
import { flightMs, FLIGHT_AT, REVEAL_MS, sheetKey, isRedraw, revealSettlesIn } from '../src/features/celebrate';

describe('Results coin flight timing', () => {
  it('ends when the last coin lands, and the level-up wait covers it', () => {
    expect(flightMs(1)).toBe(620);
    expect(flightMs(8)).toBe(7 * 55 + 620 + 40);
    // the longest flight still ends inside the window the level-up sheet waits for
    expect(FLIGHT_AT + flightMs(8)).toBeGreaterThan(REVEAL_MS);
  });
  it('nothing waits for a result the reveal did not stage', () => {
    expect(revealSettlesIn('never-shown')).toBe(0);
  });
});

describe('sheets spring in once', () => {
  it('a sheet put back while it was open is a redraw; a new or reopened one is not', () => {
    const open = new Set([sheetKey({ sheet: 'now-playing' }), sheetKey({ sheet: 'shop', item: 'cue-a' })]);
    expect(isRedraw(open, sheetKey({ sheet: 'now-playing' }))).toBe(true);
    expect(isRedraw(open, sheetKey({ sheet: 'shop', item: 'cue-a' }))).toBe(true);
    // the Shop sheet for another item is a fresh open
    expect(isRedraw(open, sheetKey({ sheet: 'shop', item: 'cue-b' }))).toBe(false);
    expect(isRedraw(new Set(), sheetKey({ sheet: 'now-playing' }))).toBe(false);
  });
});
