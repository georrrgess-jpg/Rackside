import { describe, it, expect } from 'vitest';
import { PRESETS, preset, presetRack, headBall, simulateBreak, tableSpread, better, eligible, suggestion, recordBreak, readLab, clampToZone, breakReport, type BreakInput, type BreakReport } from '../src/features/breaklab';
import { makeBall, type Ball } from '../src/core/physics';
import { HEAD_STRING, PHY } from '../src/core/table';
import { newSave } from '../src/game/save';

const centre = preset('centre')!;
/** aim at the centre preset's head ball, with an angle offset */
function input(pow: number, b: number, da: number): BreakInput {
  const m = presetRack(centre);
  const c = m.balls[0];
  const h = m.balls[headBall(m.balls)];
  return { x: c.x, y: c.y, ang: Math.atan2(h.y - c.y, h.x - c.x) + da, pow, a: 0, b };
}
const WEAK = input(0.25, 0, 0);
const CLEAN = input(0.8, 0.6, -0.025);
const SCRATCH = input(0.8, 0, 0.005);

function rep(over: Partial<BreakReport>): BreakReport {
  return { preset: 'centre', legal: true, scratch: false, contact: true, potted: 1, eight: false, remaining: 14, spread: 3, rails: 5, head: true, cueCentre: 5, pow: 0.8, input: { x: 176, y: 220, ang: 0, pow: 0.8, a: 0, b: 0 }, at: 1, ...over };
}

describe('Break Lab presets', () => {
  it('has six authored presets with distinct ids, seeds and legal kitchen starts', () => {
    expect(PRESETS).toHaveLength(6);
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(6);
    expect(new Set(PRESETS.map((p) => p.seed)).size).toBe(6);
    const focus = new Set(PRESETS.map((p) => p.focus));
    for (const f of ['Power control', 'Centre-ball accuracy', 'Cue-ball control', 'Starting position']) expect(focus.has(f as never)).toBe(true);
    for (const p of PRESETS) {
      expect(p.name.length).toBeGreaterThan(3);
      expect(p.goal.length).toBeGreaterThan(10);
      const m = presetRack(p);
      // a complete standard rack, cue ball behind the head string, break pending
      expect(m.balls.filter((b) => b.on)).toHaveLength(16);
      expect(m.balls[0].x).toBeLessThanOrEqual(HEAD_STRING);
      expect(m.rules.isBreak).toBe(true);
      expect(m.rules.bih).toBe('kitchen');
      // same seed, same rack
      expect(presetRack(p).balls.map((b) => [b.n, b.x, b.y])).toEqual(m.balls.map((b) => [b.n, b.x, b.y]));
    }
  });

  it('keeps the cue ball inside a preset zone (fixed starts stay put)', () => {
    expect(clampToZone(centre, 10, 10)).toEqual({ x: centre.zone!.x, y: centre.zone!.y });
    const side = preset('rail-top')!;
    const p = clampToZone(side, side.zone!.x, 400);
    expect(Math.hypot(p.x - side.zone!.x, p.y - side.zone!.y)).toBeCloseTo(side.zone!.r, 6);
    expect(clampToZone(preset('open')!, 33, 44)).toEqual({ x: 33, y: 44 });
  });
});

describe('Break Lab read-out', () => {
  it('is repeatable: the same inputs give the same result', () => {
    for (const i of [WEAK, CLEAN, SCRATCH]) expect(simulateBreak(centre, i)).toEqual(simulateBreak(centre, i));
  });

  it('a weak break is not legal and asks for more power', () => {
    const r = simulateBreak(centre, WEAK);
    expect(r.legal).toBe(false);
    expect(r.scratch).toBe(false);
    expect(r.contact).toBe(true);
    expect(r.potted).toBe(0);
    expect(r.rails).toBeLessThan(4);
    expect(r.remaining).toBe(15);
    expect(eligible(r)).toBe(false);
    expect(suggestion(r)).toMatch(/more power/);
  });

  it('a clean break is legal, scratch-free and pots balls', () => {
    const r = simulateBreak(centre, CLEAN);
    expect(r.legal).toBe(true);
    expect(r.scratch).toBe(false);
    expect(r.potted).toBeGreaterThanOrEqual(1);
    expect(r.remaining).toBe(15 - r.potted + (r.eight && r.scratch ? 1 : 0));
    expect(r.spread).not.toBeNull();
    expect(r.spread!).toBeGreaterThan(1);
    expect(eligible(r)).toBe(true);
  });

  it('a scratch is a foul, never a best, and suggests draw or less power', () => {
    const r = simulateBreak(centre, SCRATCH);
    expect(r.scratch).toBe(true);
    expect(r.legal).toBe(false);
    expect(r.cueCentre).toBeNull();
    expect(eligible(r)).toBe(false);
    expect(suggestion(r)).toBe('A touch of draw or less power keeps the cue ball out of the pockets.');
    expect(recordBreak(readLab(newSave()), r).newBest).toBe(false);
  });

  it('measures spread as mean nearest-neighbour distance in ball diameters, not below two balls', () => {
    const D = 2 * PHY.R;
    const two: Ball[] = [makeBall(0, 100, 100), makeBall(1, 300, 200), makeBall(2, 300 + 3 * D, 200)];
    expect(tableSpread(two)).toBeCloseTo(3, 9);
    const three: Ball[] = [makeBall(0, 100, 100), makeBall(1, 300, 200), makeBall(2, 300 + 2 * D, 200), makeBall(3, 300 + 6 * D, 200)];
    // nearest: 2, 2, 4 diameters
    expect(tableSpread(three)).toBeCloseTo(8 / 3, 9);
    expect(tableSpread([makeBall(0, 100, 100), makeBall(5, 300, 200)])).toBeNull();
    expect(tableSpread([makeBall(0, 100, 100)])).toBeNull();
  });

  it('reads an 8 on a scratched break as dropped and respotted', () => {
    const r = breakReport('centre', {
      pre: [],
      post: [makeBall(0, 100, 220), makeBall(8, 660, 220)],
      events: [],
      judgement: { legalBreak: false, scratched: true, firstContact: 1, potted: [8] } as never,
      strike: { ang: 0, pow: 1, a: 0, b: 0 },
      cue: { x: 176, y: 220 },
    });
    expect(r.eight).toBe(true);
    expect(r.remaining).toBe(1);
    expect(r.spread).toBeNull();
  });
});

describe('Break Lab best per preset', () => {
  it('compares more legal pots first, then spread; ties keep the earlier best', () => {
    const base = rep({ potted: 1, spread: 3 });
    expect(better(rep({ potted: 2, spread: 1 }), base)).toBe(true);
    expect(better(rep({ potted: 0, spread: 9 }), base)).toBe(false);
    expect(better(rep({ potted: 1, spread: 3.5 }), base)).toBe(true);
    expect(better(rep({ potted: 1, spread: 3 }), base)).toBe(false);
    // not measured never beats a measured spread at the same pots
    expect(better(rep({ potted: 14, spread: null }), rep({ potted: 14, spread: 1 }))).toBe(false);
    expect(better(rep({ legal: false }), null)).toBe(false);
    expect(better(rep({ scratch: true }), null)).toBe(false);
    expect(better(base, null)).toBe(true);
  });

  it('records Last every time and Best only for a better legal, scratch-free break', () => {
    let st = readLab(newSave());
    const a = rep({ potted: 1, spread: 3, at: 1 });
    let r = recordBreak(st, a);
    expect(r.newBest).toBe(true);
    st = r.state;
    r = recordBreak(st, rep({ scratch: true, legal: false, potted: 5, at: 2 }));
    expect(r.newBest).toBe(false);
    expect(r.state.best.centre.at).toBe(1);
    expect(r.state.last.centre.at).toBe(2);
    st = r.state;
    r = recordBreak(st, rep({ potted: 1, spread: 3, at: 3 }));
    expect(r.newBest).toBe(false);
    expect(r.state.best.centre.at).toBe(1);
    r = recordBreak(r.state, rep({ potted: 2, spread: 2, at: 4 }));
    expect(r.newBest).toBe(true);
    expect(r.state.best.centre.at).toBe(4);
  });

  it('validates s.ext.breaklab on read', () => {
    const s = newSave();
    const good = rep({});
    s.ext.breaklab = { v: 1, best: { centre: good, soft: { ...good, preset: 'centre' }, bogus: good, stun: { ...rep({ preset: 'stun', scratch: true }) } }, last: { centre: { nope: 1 }, open: rep({ preset: 'open', legal: false }) } };
    const st = readLab(s);
    expect(Object.keys(st.best)).toEqual(['centre']);
    expect(Object.keys(st.last)).toEqual(['open']);
    s.ext.breaklab = 'junk';
    expect(readLab(s)).toEqual({ v: 1, best: {}, last: {} });
    // never touches anything else in the save
    expect(s.live).toBeNull();
  });
});
