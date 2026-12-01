import { describe, it, expect } from 'vitest';
import { LESSONS } from '../src/game/data';
import { lessonBalls, judgeLesson } from '../src/game/lessons';
import { applyStrike, strikeVec, run, cloneBalls, canPlace } from '../src/core/physics';

/** Brute-force search with the real simulator: proves each lesson can be cleared. */
function solve(id: string) {
  const l = LESSONS.find((x) => x.id === id)!;
  const base = lessonBalls(l);
  const c = base[0];
  const target = l.goal.kind === 'combo' ? l.goal.first : l.goal.ball;
  const t = base[target];
  const toT = Math.atan2(t.y - c.y, t.x - c.x);
  const wide = l.goal.kind === 'kick';
  const span = wide ? Math.PI : 0.12;
  const stepA = wide ? 0.004 : 0.0006;
  const pows = [0.12, 0.18, 0.25, 0.32, 0.4, 0.5, 0.62];
  const spins = l.goal.kind === 'pot-zone' || l.goal.kind === 'safety' ? [-1, -0.6, 0, 0.6, 1] : [0];
  let tries = 0;
  for (const b of spins)
    for (const pow of pows)
      for (let d = 0; d <= span; d += stepA)
        for (const sgn of d === 0 ? [1] : [1, -1]) {
          const B = cloneBalls(base);
          const s = { ang: toT + sgn * d, pow, a: 0, b };
          applyStrike(B, strikeVec(s));
          const sim = run(B);
          tries++;
          if (judgeLesson(l, sim.events, B).success) return { s, tries };
        }
  return null;
}

describe('academy', () => {
  it('has at least six lessons with unique ids and legal setups', () => {
    expect(LESSONS.length).toBeGreaterThanOrEqual(6);
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    for (const l of LESSONS) {
      const B = lessonBalls(l);
      for (const b of B) if (b.on) expect(canPlace(B, b.x, b.y, false, b.n)).toBe(true);
    }
  });
  for (const l of LESSONS) {
    it(`lesson "${l.name}" is solvable with the live simulator and judge`, () => {
      const r = solve(l.id);
      expect(r, `no solution found for ${l.id}`).not.toBeNull();
    });
  }
});
