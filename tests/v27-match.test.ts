import { describe, it, expect } from 'vitest';
import { pickerPlace, hidesTarget, compactD } from '../src/features/spin-picker';

describe('V27 spin card at the break on short screens', () => {
  it('flags a placement that hides the target, and the compact card clears it at 320x568', () => {
    const root = { w: 320, h: 568 };
    const slot = { left: 28, top: 47, width: 226, height: 413 };
    const cue = { x: 141, y: 365 };
    const aim = { x: 141, y: 163 };
    // the full card (214 x 285) has nowhere to go but over the rack
    const full = pickerPlace(root, slot, { w: 214, h: 285 }, 'right', cue, aim);
    expect(hidesTarget(full)).toBe(true);
    // the compact card (chips beside a 104 px ball) is short enough to sit between the target and the cue ball
    const d = compactD(166, true);
    expect(d).toBe(104);
    const cmp = pickerPlace(root, slot, { w: 254, h: 136 }, 'right', cue, aim);
    expect(hidesTarget(cmp)).toBe(false);
    expect(cmp.cost).toBeLessThan(full.cost);
    expect(cmp.top).toBeGreaterThan(aim.y + 12);
    expect(cmp.top + 136).toBeLessThan(cue.y - 12);
  });
  it('landscape 844x390: the compact card clears the whole break line', () => {
    const root = { w: 844, h: 390 };
    const slot = { left: 6, top: 48, width: 626, height: 338 };
    const cue = { x: 146, y: 215 };
    const aim = { x: 448, y: 215 };
    const full = pickerPlace(root, slot, { w: 197, h: 296 }, 'right', cue, aim);
    expect(full.clear).toBe(false);
    expect(compactD(177, false)).toBe(100);
    const cmp = pickerPlace(root, slot, { w: 302, h: 120 }, 'right', cue, aim);
    expect(cmp.clear).toBe(true);
    expect(cmp.cost).toBe(0);
  });
});

import { wrongBallLine } from '../src/ui/hud-math';
describe('V27 wrong-ball stamp line', () => {
  it('names the ball and its group, never repeating the title', () => {
    expect(wrongBallLine(3)).toBe('Hit the 3, a solid');
    expect(wrongBallLine(11)).toBe('Hit the 11, a stripe');
    expect(wrongBallLine(8)).toBe('Hit the 8 too early');
    expect(wrongBallLine(-1)).toBe('Hit the wrong group');
    for (const n of [-1, 1, 8, 9, 15]) {
      expect(wrongBallLine(n).toLowerCase()).not.toContain('wrong ball');
      // the 320 px stamp fits about 22 characters
      expect(wrongBallLine(n).length).toBeLessThanOrEqual(21);
    }
  });
});
