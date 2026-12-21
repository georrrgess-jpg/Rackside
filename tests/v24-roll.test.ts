import { describe, expect, it } from 'vitest';
import { ROLL_MAX, ROLL_SOFT, shownRoll } from '../src/render/balls';

describe('V24 rolling presentation: anti-strobe roll angle', () => {
  it('shows slow and medium turns exactly', () => {
    for (const a of [0, 0.1, 0.4, ROLL_SOFT]) expect(shownRoll(a)).toBe(a);
  });
  it('grows monotonically past the soft limit and never exceeds the ceiling', () => {
    let prev = shownRoll(ROLL_SOFT);
    for (let a = ROLL_SOFT + 0.05; a < 6; a += 0.05) {
      const s = shownRoll(a);
      expect(s).toBeGreaterThanOrEqual(prev);
      expect(s).toBeLessThanOrEqual(ROLL_MAX);
      prev = s;
    }
    // a break-speed turn (~2.8 rad a frame) stays well under half a turn, so it never reads as rolling backwards
    expect(shownRoll(2.8)).toBeLessThan(Math.PI / 2);
  });
});
