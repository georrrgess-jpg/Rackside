import { describe, it, expect } from 'vitest';
import { LESSONS, lessonSteps } from '../src/game/data';
import { lessonBalls, judgeLesson } from '../src/game/lessons';
import { applyStrike, strikeVec, run, canPlace } from '../src/core/physics';

describe('academy drills', () => {
  it('has 68 drills with unique ids, categories and legal setups', () => {
    expect(LESSONS.length).toBe(68); // 48 + 12 V10 drills + 8 V12 drills
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    for (const l of LESSONS) {
      expect(l.cat, l.id).toBeTruthy();
      const B = lessonBalls(l);
      for (const b of B) if (b.on) expect(canPlace(B, b.x, b.y, false, b.n), `${l.id} ball ${b.n}`).toBe(true);
    }
  });
  for (const l of LESSONS) {
    it(`"${l.name}" replays its stored solution witness with the live simulator and judge`, () => {
      expect(l.witness, `${l.id} has no witness: run npx vite-node scripts/solve-drills.ts`).toBeTruthy();
      expect(l.witness!.length).toBe(lessonSteps(l));
      let B = lessonBalls(l);
      l.witness!.forEach((w, step) => {
        if (w.place) {
          expect(l.place).toBeTruthy();
          if (l.place === 'kitchen') expect(w.place[0]).toBeLessThanOrEqual(220);
          B[0].x = w.place[0];
          B[0].y = w.place[1];
        }
        applyStrike(B, strikeVec(w));
        const sim = run(B);
        const out = judgeLesson(l, sim.events, B, { step, call: w.call ?? -1 });
        expect(out.success, `${l.id} step ${step}: ${out.message}`).toBe(true);
        if (step < l.witness!.length - 1) expect(out.next).toBe(true);
      });
      B = lessonBalls(l);
      // a miss always fails, so the drill can't be cleared by accident
      applyStrike(B, strikeVec({ ang: (l.witness![0].ang + Math.PI) % (2 * Math.PI), pow: 0.05, a: 0, b: 0 }));
      expect(judgeLesson(l, run(B).events, B, { step: 0, call: -1 }).success).toBe(false);
    });
  }
});
