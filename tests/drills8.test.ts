import { describe, it, expect } from 'vitest';
import { lesson, lessonSteps, type Lesson } from '../src/game/data';
import { V8_LESSONS, V8_DRILL_CHECKS, type DrillCheck } from '../src/game/drills8';
import { V8_VENUE_IDS } from '../src/game/chapters8';
import { lessonBalls, judgeLesson } from '../src/game/lessons';
import { applyStrike, strikeVec, run, canPlace, cloneBalls, inPlayArea, type Ball } from '../src/core/physics';

type W = NonNullable<Lesson['witness']>[number];
const D = Math.PI / 180;

function shot(l: Lesson, base: Ball[], w: W, step: number) {
  const B = cloneBalls(base);
  applyStrike(B, strikeVec(w));
  const out = judgeLesson(l, run(B).events, B, { step, call: w.call ?? -1 });
  return { out, B };
}

/** table before each shot of the stored witness */
function states(l: Lesson): Ball[][] {
  const out: Ball[][] = [];
  let B = lessonBalls(l);
  for (let s = 0; s < l.witness!.length; s++) {
    out.push(B);
    B = shot(l, B, l.witness![s], s).B;
  }
  return out;
}

describe('V8 Academy drills', () => {
  it('has two drills per World Tour venue with checks declared, tighter as the tour goes on', () => {
    expect(V8_LESSONS.length).toBe(16);
    for (const v of V8_VENUE_IDS) expect(V8_LESSONS.filter((l) => l.venue === v).length, v).toBe(2);
    let prev: DrillCheck | null = null;
    for (const v of V8_VENUE_IDS) {
      for (const l of V8_LESSONS.filter((x) => x.venue === v)) {
        const c = V8_DRILL_CHECKS[l.id];
        expect(c, l.id).toBeTruthy();
        if (prev) {
          expect(c.aim, l.id).toBeLessThanOrEqual(prev.aim);
          expect(c.pow, l.id).toBeLessThanOrEqual(prev.pow);
        }
        prev = c;
      }
    }
  });

  it('Maple Rec and Bowling Annex drills are friendly to new players', () => {
    for (const l of V8_LESSONS.filter((x) => x.venue === 'maple-rec' || x.venue === 'bowling-annex')) {
      const c = V8_DRILL_CHECKS[l.id];
      expect(c.aim, l.id).toBeGreaterThanOrEqual(0.4);
      expect(c.pow, l.id).toBeGreaterThanOrEqual(0.15);
      expect(lesson(l.id)!.precision, l.id).toBe('relaxed');
      expect(l.guideMax, l.id).toBeUndefined();
      expect(lessonSteps(l), l.id).toBe(1);
    }
  });

  it('every layout is legal: balls on the table and not touching', () => {
    for (const l of V8_LESSONS) {
      const B = lessonBalls(l);
      expect(B[0].on, l.id).toBe(true);
      for (const b of B) {
        if (!b.on) continue;
        expect(inPlayArea(b.x, b.y), `${l.id} ball ${b.n}`).toBe(true);
        expect(canPlace(B, b.x, b.y, false, b.n), `${l.id} ball ${b.n}`).toBe(true);
      }
    }
  });

  for (const l0 of V8_LESSONS) {
    const l = lesson(l0.id)!;
    const c = V8_DRILL_CHECKS[l.id];
    describe(`${l.name} (${l.venue})`, () => {
      it('replays its stored witness', () => {
        expect(l.witness, `${l.id}: run npx vite-node scripts/solve-drills.ts ${l.id}`).toBeTruthy();
        expect(l.witness!.length).toBe(lessonSteps(l));
        const S = states(l);
        l.witness!.forEach((w, step) => {
          const r = shot(l, S[step], w, step);
          expect(r.out.success, `${l.id} step ${step}: ${r.out.message}`).toBe(true);
          if (step < l.witness!.length - 1) expect(r.out.next).toBe(true);
        });
      });

      it(`succeeds within ±${c.aim}° aim and ±${Math.round(c.pow * 100)}% power of the witness`, () => {
        const S = states(l);
        l.witness!.forEach((w, step) => {
          for (const f of [-1, -0.5, 0.5, 1]) {
            const r = shot(l, S[step], { ...w, ang: w.ang + f * c.aim * D }, step);
            expect(r.out.success, `${l.id} step ${step} aim ${(f * c.aim).toFixed(2)}°: ${r.out.message}`).toBe(true);
          }
          for (const m of [1 - c.pow, 1 + c.pow]) {
            const r = shot(l, S[step], { ...w, pow: Math.min(1, w.pow * m) }, step);
            expect(r.out.success, `${l.id} step ${step} power x${m}: ${r.out.message}`).toBe(true);
          }
        });
      });

      it('fails its near misses', () => {
        const S = states(l);
        const last = l.witness!.length - 1;
        for (const nm of c.nearMiss) {
          for (let step = 0; step <= last; step++) {
            if (nm.step !== undefined && nm.step !== step) continue;
            if (nm.step === undefined && nm.pow !== undefined && step < last) continue; // pace only matters where a leave is judged
            const w = l.witness![step];
            const r = shot(l, S[step], { ...w, ang: w.ang + (nm.aim ?? 0) * D, pow: Math.min(1, w.pow * (nm.pow ?? 1)) }, step);
            expect(r.out.success, `${l.id} step ${step} near miss ${JSON.stringify(nm)} should fail`).toBe(false);
          }
        }
      });
    });
  }
});
