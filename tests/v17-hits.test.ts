import { describe, it, expect } from 'vitest';
import { audit, makeCases, play, judge, HZ60, HZ30, jitter } from '../scripts/hit-audit-lib';
import { castCue } from '../src/core/geometry';
import { makeBall, newSim, step, applyStrike, strikeVec, cloneBalls, run, type Ball } from '../src/core/physics';
import { PHY } from '../src/core/table';

const R = PHY.R;

/** cue at (200,220) shooting +x at a ball whose centre is `off` units off the line (so the cut is thin when off is near 2R) */
function grazeCase(off: number): { first: string; guide: string } {
  const B: Ball[] = [makeBall(0, 200, 220), makeBall(1, 500, 220 + off)];
  const g = castCue(B, 200, 220, 1, 0, 0);
  const C = cloneBalls(B);
  applyStrike(C, strikeVec({ ang: 0, pow: 0.6, a: 0, b: 0 }));
  const sim = run(C);
  const hit = sim.events.find((e) => e.t === 'bb' && (e.a === 0 || e.b === 0));
  return { guide: g.kind, first: hit ? 'ball' : 'none' };
}

describe('V17 hit detection: the guide and the sim agree', () => {
  it('has no contact disagreement over 500 generated layouts at 60 Hz, 30 Hz and jittered frames', () => {
    const rep = audit(makeCases(500, 11), { sources: { '60Hz': HZ60, '30Hz': HZ30, jitter: jitter(3) } });
    expect(rep.guideBallCases).toBeGreaterThan(200);
    for (const name of Object.keys(rep.rates)) {
      const r = rep.rates[name];
      expect(r['missed-ball'] ?? 0).toBe(0);
      expect(r['wrong-ball'] ?? 0).toBe(0);
      expect(r['direction'] ?? 0).toBe(0);
      const bad = Object.entries(r).reduce((a, [k, v]) => a + (k === 'ok' ? 0 : v), 0);
      expect(bad / rep.cases).toBeLessThan(0.004);
    }
    expect(rep.frameDivergent).toBe(0);
    expect(rep.maxDirErr).toBeLessThan(0.05);
  });

  it('hairline grazes: a ball the guide says is hit is hit, and one it says is missed is missed', () => {
    const D = 2 * R;
    for (const d of [1e-3, 1e-4, 1e-5]) {
      expect(grazeCase(D - d)).toEqual({ guide: 'ball', first: 'ball' });
      const miss = grazeCase(D + d);
      expect(miss.first).toBe('none');
      expect(miss.guide).not.toBe('ball');
    }
  });

  it('is deterministic and frame-rate independent: same shot, same final balls', () => {
    const cases = makeCases(40, 5);
    for (const c of cases) {
      const a = play(c, HZ60, true);
      const b = play(c, HZ30, true);
      const a2 = play(c, HZ60, true);
      expect(a.hash).toBe(a2.hash);
      expect(a.hash).toBe(b.hash);
      expect(judge(c, a.first).verdict).toBe(judge(c, b.first).verdict);
    }
  });

  it('never lets two balls overlap or pass through each other on a fast head-on hit', () => {
    const B: Ball[] = [makeBall(0, 100, 220), makeBall(1, 400, 220), makeBall(2, 400 + 2 * R + 0.001, 220)];
    applyStrike(B, strikeVec({ ang: 0, pow: 1, a: 0, b: 0 }));
    const sim = newSim(B);
    for (let i = 0; i < 1200 && B.some((b) => b.on && (b.vx || b.vy)); i++) {
      step(sim);
      for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) {
        if (!B[p].on || !B[q].on) continue;
        expect(Math.hypot(B[p].x - B[q].x, B[p].y - B[q].y)).toBeGreaterThan(2 * R - 0.05);
      }
    }
  });
});
