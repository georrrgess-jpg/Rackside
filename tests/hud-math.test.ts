import { describe, it, expect } from 'vitest';
import { powerStep, powerRgb, powerColor, POWER_STEPS, traySlots } from '../src/ui/hud-math';
import { BALL_COLORS } from '../src/render/balls';

describe('power ramp', () => {
  it('buckets and clamps power', () => {
    expect(powerStep(0)).toBe(0);
    expect(powerStep(1)).toBe(POWER_STEPS);
    expect(powerStep(-3)).toBe(0);
    expect(powerStep(9)).toBe(POWER_STEPS);
    expect(powerStep(NaN)).toBe(0);
    expect(powerStep(0.5)).toBe(POWER_STEPS / 2);
  });
  it('runs teal to amber to red', () => {
    expect(powerRgb(0)).toEqual([43, 210, 192]);
    expect(powerRgb(POWER_STEPS / 2)).toEqual([255, 211, 106]);
    expect(powerRgb(POWER_STEPS)).toEqual([255, 61, 90]);
    expect(powerColor(POWER_STEPS)).toBe('255,61,90');
  });
  it('red channel never falls as power rises', () => {
    let last = -1;
    for (let i = 0; i <= POWER_STEPS; i++) {
      const r = powerRgb(i)[0];
      expect(r).toBeGreaterThanOrEqual(last);
      last = r;
    }
  });
});

describe('ball trays', () => {
  it('has no slots while the table is open', () => {
    expect(traySlots(null, () => true)).toEqual([]);
  });
  it('lists seven balls per group in number order with the real colours', () => {
    const solids = traySlots('solid', () => true);
    expect(solids.map((t) => t.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(solids.every((t) => !t.striped && !t.filled)).toBe(true);
    const stripes = traySlots('stripe', () => true);
    expect(stripes.map((t) => t.n)).toEqual([9, 10, 11, 12, 13, 14, 15]);
    expect(stripes.every((t) => t.striped)).toBe(true);
    for (const t of [...solids, ...stripes]) expect(t.color).toBe(BALL_COLORS[t.n]);
  });
  it('fills a slot when its ball leaves the table and flags only new pockets as fresh', () => {
    const gone = new Set([1, 3]);
    const first = traySlots('solid', (n) => !gone.has(n), new Set());
    expect(first.filter((t) => t.filled).map((t) => t.n)).toEqual([1, 3]);
    expect(first.filter((t) => t.fresh).map((t) => t.n)).toEqual([1, 3]);
    gone.add(6);
    const next = traySlots('solid', (n) => !gone.has(n), new Set([1, 3]));
    expect(next.filter((t) => t.fresh).map((t) => t.n)).toEqual([6]);
    expect(next.filter((t) => t.filled)).toHaveLength(3);
  });
});
