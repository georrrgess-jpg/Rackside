import { describe, it, expect } from 'vitest';
import { clampPraise, praiseAnchor, praiseScale, praiseAlpha, PRAISE_PUNCH } from '../src/render/praise';
import { View, RAIL, badgeSpot, type Rect } from '../src/render/view';
import { PHY, POCKETS } from '../src/core/table';

const { W, H } = PHY;
const inside = (r: Rect, o: Rect) => r.x >= o.x - 1e-6 && r.y >= o.y - 1e-6 && r.x + r.w <= o.x + o.w + 1e-6 && r.y + r.h <= o.y + o.h + 1e-6;
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** a View fitted the way the match lays out: portrait leaves a side column for the power strip */
function viewFor(w: number, h: number): { v: View; side: Rect } {
  const v = new View();
  const portrait = h > w;
  const side: Rect = portrait ? { x: w - 58, y: h * 0.3, w: 50, h: h * 0.42 } : { x: w - 70, y: 60, w: 58, h: h - 120 };
  const slot: Rect = portrait ? { x: 6, y: 120, w: w - 70, h: h - 260 } : { x: 70, y: 50, w: w - 150, h: h - 70 };
  v.fit(slot, portrait);
  return { v, side };
}

describe('V26 praise popups', () => {
  it('clamps a popup fully inside the felt, scaling it down to fit', () => {
    const felt = { x: 40, y: 100, w: 240, h: 480 };
    // anchored over the left rail, far too wide: scaled to fit, centred on the felt
    const c = clampPraise(10, 120, 320, 70, felt, 8);
    expect(c.k).toBeLessThan(1);
    const r = { x: c.x - (320 * c.k) / 2, y: c.y - (70 * c.k) / 2, w: 320 * c.k, h: 70 * c.k };
    expect(inside(r, { x: felt.x + 8, y: felt.y + 8, w: felt.w - 16, h: felt.h - 16 })).toBe(true);
    // a small popup in the middle is untouched
    expect(clampPraise(160, 300, 100, 40, felt)).toEqual({ x: 160, y: 300, k: 1 });
  });
  it('anchors near the pocket, toward the felt centre, never past it', () => {
    const a = praiseAnchor(0, 0, 100, 0, 40);
    expect(a.y).toBe(0);
    expect(a.x).toBeGreaterThan(20);
    expect(a.x).toBeLessThanOrEqual(60);
  });
  for (const [w, h] of [
    [390, 844],
    [320, 568],
    [844, 390],
  ]) {
    it(`a long label at every pocket stays on the felt at ${w}x${h}`, () => {
      const { v } = viewFor(w, h);
      const a = v.toScreen(0, 0);
      const b = v.toScreen(W, H);
      const felt = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
      for (const P of POCKETS) {
        const p = v.toScreen(P.mx, P.my);
        const an = praiseAnchor(p.x, p.y, felt.x + felt.w / 2, felt.y + felt.h / 2, 74);
        const c = clampPraise(an.x, an.y, 260, 74, felt, 8);
        const r = { x: c.x - 130 * c.k, y: c.y - 37 * c.k, w: 260 * c.k, h: 74 * c.k };
        expect(inside(r, felt)).toBe(true);
      }
    });
  }
  it('punches 0.6 -> 1.15 -> 1 and is static under reduced motion', () => {
    expect(praiseScale(0, false)).toBeCloseTo(0.6, 5);
    const peak = Math.max(...Array.from({ length: 40 }, (_, i) => praiseScale((i / 40) * PRAISE_PUNCH, false)));
    expect(peak).toBeGreaterThan(1.12);
    expect(peak).toBeLessThanOrEqual(1.15 + 1e-9);
    expect(praiseScale(PRAISE_PUNCH, false)).toBe(1);
    expect(praiseScale(0, true)).toBe(1);
  });
  it('fades out over the requested time instead of cutting', () => {
    expect(praiseAlpha(0.5, 1.4)).toBe(1);
    expect(praiseAlpha(0.6, 1.4, 0.5, 0.2)).toBeCloseTo(0.5, 5);
    expect(praiseAlpha(0.8, 1.4, 0.5, 0.2)).toBe(0);
  });
});

describe('V26 called-pocket badge', () => {
  for (const [w, h] of [
    [390, 844],
    [844, 390],
    [320, 568],
  ]) {
    it(`stays on screen and off the side column for all six pockets at ${w}x${h}`, () => {
      const { v, side } = viewFor(w, h);
      const r = 11;
      for (const P of POCKETS) {
        const out = { x: P.x + Math.sign(P.x - W / 2) * 4, y: P.y + Math.sign(P.y - H / 2) * 30 };
        const s = badgeSpot(v.toScreen(P.x, P.y), v.toScreen(out.x, out.y), v.toScreen(W / 2, H / 2), w, h, side, r, 26);
        const box = { x: s.x - r, y: s.y - r, w: 2 * r, h: 2 * r };
        expect(inside(box, { x: 0, y: 0, w, h })).toBe(true);
        expect(overlaps(box, side)).toBe(false);
      }
    });
  }
  // the verifier's two misses: the spin pad under the bottom-right pocket's outer spot (portrait), and the scoreboard
  // bar over the top side pocket (landscape); every HUD piece is an obstacle, not just the power strip
  for (const [w, h, p, kind] of [
    [390, 844, 3, 'spin'],
    [390, 844, 5, 'spin'],
    [844, 390, 1, 'bar'],
    [844, 390, 0, 'bar'],
    [320, 568, 3, 'spin'],
  ] as const) {
    it(`avoids the ${kind === 'spin' ? 'spin pad' : 'scoreboard bar'} for pocket ${p} at ${w}x${h}`, () => {
      const { v, side } = viewFor(w, h);
      const r = 11;
      const P = POCKETS[p];
      const out = { x: P.x + Math.sign(P.x - W / 2) * 4, y: P.y + Math.sign(P.y - H / 2) * 30 };
      const o = v.toScreen(out.x, out.y);
      const hud: Rect[] = [side];
      // a 50 px pad centred on the outer spot, or a full-width bar down to 16 px below it
      hud.push(kind === 'spin' ? { x: o.x - 25, y: o.y - 25, w: 50, h: 50 } : { x: 0, y: 0, w, h: Math.max(0, o.y) + 16 });
      const s = badgeSpot(v.toScreen(P.x, P.y), o, v.toScreen(W / 2, H / 2), w, h, hud, r, 26);
      const box = { x: s.x - r, y: s.y - r, w: 2 * r, h: 2 * r };
      expect(inside(box, { x: 0, y: 0, w, h })).toBe(true);
      for (const q of hud) expect(overlaps(box, q)).toBe(false);
    });
  }
  it('pushes the badge sideways out of a block that covers every inward spot', () => {
    const block = { x: 60, y: 0, w: 120, h: 400 };
    const s = badgeSpot({ x: 120, y: 100 }, { x: 120, y: 70 }, { x: 120, y: 300 }, 400, 800, [block]);
    expect(overlaps({ x: s.x - 11, y: s.y - 11, w: 22, h: 22 }, block)).toBe(false);
  });
  it('keeps the spot outside the rail when it fits', () => {
    const s = badgeSpot({ x: 100, y: 100 }, { x: 100, y: 70 }, { x: 200, y: 300 }, 400, 800, null);
    expect(s).toEqual({ x: 100, y: 70 });
    expect(RAIL).toBeGreaterThan(0);
  });
});
