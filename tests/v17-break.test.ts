import { describe, it, expect } from 'vitest';
import { aggregate, playBreak, SETTINGS } from '../scripts/break-stats';
import { rack, isOpeningRack, strikeVec, strikeVecFor } from '../src/core/physics';
import { FOOT_SPOT, HEAD_STRING, PHY } from '../src/core/table';

const R = PHY.R;
const D = 2 * R;
const setting = (name: string) => SETTINGS.find((s) => s.name === name)!;
const N = 400;

describe('V17 opening rack geometry', () => {
  it('is a tight triangle: apex on the foot spot, rows one ball apart, hairline gaps, no overlaps', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const B = rack(seed);
      const o = B.filter((b) => b.n !== 0);
      expect(o).toHaveLength(15);
      const apex = o.reduce((a, b) => (b.x < a.x ? b : a));
      expect(Math.hypot(apex.x - FOOT_SPOT.x, apex.y - FOOT_SPOT.y)).toBeLessThan(0.1);
      let touching = 0;
      for (let i = 0; i < o.length; i++) for (let j = i + 1; j < o.length; j++) {
        const d = Math.hypot(o[i].x - o[j].x, o[i].y - o[j].y);
        expect(d).toBeGreaterThan(D); // never overlapping
        if (d < D + 2 * PHY.RGAP + 0.01) touching++;
      }
      expect(touching).toBe(30); // all 30 neighbours of a 15-ball triangle sit within a hairline of touching
      expect(Math.max(...o.map((b) => b.x)) - apex.x).toBeLessThan(4 * D * Math.cos(Math.PI / 6) + 1);
      expect(B[0].x).toBeLessThan(HEAD_STRING + 1);
    }
  });

  it('puts the 8 in the middle of the third row and one solid and one stripe in the back corners', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const B = rack(seed);
      const rows = [0, 1, 2, 3, 4].map((r) => B.filter((b) => b.n !== 0 && Math.abs(b.x - (FOOT_SPOT.x + r * (D + PHY.RGAP) * Math.cos(Math.PI / 6))) < 1).sort((a, b) => a.y - b.y));
      expect(rows.map((r) => r.length)).toEqual([1, 2, 3, 4, 5]);
      expect(rows[2][1].n).toBe(8);
      const corners = [rows[4][0].n, rows[4][4].n];
      expect(corners.filter((n) => n >= 1 && n <= 7)).toHaveLength(1);
      expect(corners.filter((n) => n >= 9)).toHaveLength(1);
    }
  });

  it('is deterministic per seed and differs between seeds', () => {
    expect(JSON.stringify(rack(5))).toBe(JSON.stringify(rack(5)));
    expect(JSON.stringify(rack(5))).not.toBe(JSON.stringify(rack(6)));
  });

  it('boosts only the untouched opening rack', () => {
    const B = rack(3);
    expect(isOpeningRack(B)).toBe(true);
    const s = { ang: 0, pow: 1, a: 0, b: 0 };
    expect(strikeVecFor(B, s).vx).toBeCloseTo(strikeVec(s).vx * PHY.BREAKV, 6);
    B[5].x += 40;
    expect(isOpeningRack(B)).toBe(false);
    expect(strikeVecFor(B, s)).toEqual(strikeVec(s));
  });
});

describe('V17 opening break statistics (seeded, deterministic)', () => {
  it('a break replays identically', () => {
    const a = playBreak(11, setting('pow 1.00 centre'));
    expect(JSON.stringify(playBreak(11, setting('pow 1.00 centre')))).toBe(JSON.stringify(a));
  });

  it('full power centre break: hard, spreads the rack to the far cushion, pots about 1-2, rarely scratches', () => {
    const a = aggregate(setting('pow 1.00 centre'), N);
    expect(a.meanPot).toBeGreaterThan(0.9);
    expect(a.meanPot).toBeLessThan(2.2);
    expect(a.scratch / N).toBeLessThan(0.1);
    expect(a.eight / N).toBeLessThan(0.02);
    expect(a.pFoot / N).toBeGreaterThan(0.85);
    expect(a.meanCrossed).toBeGreaterThan(1);
    expect(a.peakObj).toBeGreaterThan(1500);
    expect(a.overlaps).toBe(0);
    expect(a.escaped).toBe(0);
    expect(a.timedOut).toBe(0);
    expect(a.maxPen).toBeLessThan(1);
  });

  it('a human-like full-power break scratches roughly 5-15% of the time and almost never pots the 8', () => {
    const a = aggregate(setting('pow 1.00 mixed'), N);
    expect(a.scratch / N).toBeGreaterThan(0.05);
    expect(a.scratch / N).toBeLessThan(0.14);
    expect(a.eight / N).toBeLessThan(0.02);
    expect(a.meanPot).toBeGreaterThan(0.7);
    expect(a.meanPot).toBeLessThan(2);
  });

  it('the cue ball is not thrown back to the head rail: it ends spread over the table, mostly mid-table', () => {
    const a = aggregate(setting('pow 1.00 mixed'), N);
    const [head, mid, foot] = a.thirds;
    expect(head).toBeGreaterThan(0.1);
    expect(head).toBeLessThan(0.45);
    expect(mid).toBeGreaterThan(0.3);
    expect(foot).toBeGreaterThan(0.12);
    expect(foot).toBeLessThan(0.45);
    const c = aggregate(setting('pow 1.00 centre'), 200);
    expect(c.thirds[0]).toBeLessThan(0.6);
    expect(c.cueX).toBeGreaterThan(260);
  });

  it('power matters: harder breaks drive more balls down the table', () => {
    const lo = aggregate(setting('pow 0.50 centre'), 200);
    const hi = aggregate(setting('pow 1.00 centre'), 200);
    expect(hi.meanRail).toBeGreaterThan(lo.meanRail + 2);
    expect(hi.peakObj).toBeGreaterThan(lo.peakObj * 1.4);
    expect(lo.scratch / 200).toBeLessThan(0.05);
  });

  it('the apex ball does not take all of the momentum (the rack fans out)', () => {
    const a = aggregate(setting('pow 1.00 centre'), 200);
    expect(a.headShare).toBeLessThan(0.1);
    expect(a.sdy).toBeGreaterThan(40);
  });
});
