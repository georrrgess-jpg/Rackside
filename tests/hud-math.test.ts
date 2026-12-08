import { describe, it, expect } from 'vitest';
import { powerStep, powerRgb, powerColor, powerZone, powerMilestone, spinLabel, spinStrength, pullIntent, POWER_STEPS, traySlots } from '../src/ui/hud-math';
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

describe('stepped power ramp', () => {
  it('uses four crisp zones with no blended colours', () => {
    const seen = new Set<string>();
    for (let i = 0; i <= POWER_STEPS; i++) seen.add(powerColor(i));
    expect(seen.size).toBe(4);
    expect(powerZone(9)).toBe(0);
    expect(powerZone(10)).toBe(1);
    expect(powerZone(15)).toBe(2);
    expect(powerZone(18)).toBe(3);
    expect(powerZone(-5)).toBe(0);
    expect(powerZone(99)).toBe(3);
  });
  it('never has a green-dominant colour past teal', () => {
    for (let i = 10; i <= POWER_STEPS; i++) {
      const [r, g] = powerRgb(i);
      expect(r).toBeGreaterThan(g - 1);
    }
  });
  it('reports milestones at 25, 50, 75 and 100 percent', () => {
    expect([0, 0.24, 0.25, 0.5, 0.75, 0.995, NaN].map(powerMilestone)).toEqual([0, 0, 1, 2, 3, 4, 0]);
  });
});

describe('spin label', () => {
  it('is empty when centred or inside the dead zone', () => {
    expect(spinLabel(0, 0)).toBe('');
    expect(spinLabel(0.1, -0.1)).toBe('');
  });
  it('names single axes', () => {
    expect(spinLabel(0, 0.5)).toBe('Top');
    expect(spinLabel(0, -0.5)).toBe('Draw');
    expect(spinLabel(-0.5, 0)).toBe('Left');
    expect(spinLabel(0.5, 0)).toBe('Right');
  });
  it('combines diagonals', () => {
    expect(spinLabel(-0.4, 0.4)).toBe('Top-left');
    expect(spinLabel(0.4, -0.4)).toBe('Draw-right');
  });
  it('grades strength', () => {
    expect(spinStrength(0.2, 0)).toBe('light');
    expect(spinStrength(0.5, 0.2)).toBe('medium');
    expect(spinStrength(1, 0)).toBe('full');
  });
});

describe('pull intent', () => {
  it('shoots a real pull', () => {
    expect(pullIntent(0.5, 600, 0.5, false)).toBe('shoot');
    expect(pullIntent(0.03, 800, 0.2, false)).toBe('shoot');
  });
  it('treats a tiny quick touch as a slip', () => {
    expect(pullIntent(0.04, 90, 0.05, false)).toBe('slip');
  });
  it('lets a slow gentle pull through', () => {
    expect(pullIntent(0.04, 500, 0.05, false)).toBe('shoot');
  });
  it('cancels below the dead zone or when flagged', () => {
    expect(pullIntent(0.01, 500, 0.5, false)).toBe('cancel');
    expect(pullIntent(0.6, 500, 0.6, true)).toBe('cancel');
  });
});
