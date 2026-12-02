import { describe, it, expect } from 'vitest';
import { TUTORIAL } from '../src/game/tutorial';
import { lessonBalls, judgeLesson } from '../src/game/lessons';
import { lessonSteps } from '../src/game/data';
import { applyStrike, strikeVec, run, canPlace } from '../src/core/physics';

describe("Velvet's tutorial", () => {
  for (const l of TUTORIAL)
    it(`${l.id} (${l.name}) is legal, solved, and forgiving`, () => {
      const B0 = lessonBalls(l);
      for (const b of B0) if (b.on) expect(canPlace(B0, b.x, b.y, false, b.n)).toBe(true);
      expect(l.witness?.length).toBe(lessonSteps(l));
      const w = l.witness![0];
      const B = lessonBalls(l);
      applyStrike(B, strikeVec(w));
      expect(judgeLesson(l, run(B).events, B, { step: 0, call: w.call ?? -1 }).success).toBe(true);
      // a beginner-sized window: at least 2 degrees of aim succeed at medium power
      let ok = 0;
      for (let d = -0.06; d <= 0.06; d += 0.001) {
        const T = lessonBalls(l);
        applyStrike(T, strikeVec({ ang: w.ang + d, pow: 0.45, a: 0, b: 0 }));
        if (judgeLesson(l, run(T).events, T, { step: 0, call: w.call ?? -1 }).success) ok++;
      }
      expect(ok * 0.001 * (180 / Math.PI)).toBeGreaterThanOrEqual(2);
    });
});
