import { describe, it, expect, afterEach } from 'vitest';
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

// ---------------------------------------------------------------- V26: the coach tells the truth and teaches fine aim
import { Coach, TIPS, TUT, PROLOGUE, plain, nudgeSide, STEP1_OFFSET } from '../src/ui/onboarding';
import { newSave } from '../src/game/save';

function fakeEl(): Record<string, unknown> {
  const el: Record<string, unknown> = {
    className: '',
    innerHTML: '',
    style: {},
    classList: { add() {}, remove() {}, contains: () => false, toggle() {} },
    setAttribute() {},
    appendChild() {},
    remove() {},
    addEventListener() {},
    querySelector: () => null,
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844, right: 390, bottom: 844 }),
  };
  return el;
}

describe('V26 coach copy', () => {
  it('no line promises a green line or a teal path that the guide never draws', () => {
    const all = [TUT.aim, TUT.cut, TUT.eight, TUT.power(true), TUT.power(false), TUT.hair('left'), TUT.snap(true), TUT.miss, ...TUT.nice, ...TUTORIAL.flatMap((l) => [l.text, l.hint]), ...PROLOGUE, ...Object.values(TIPS).map((t) => (typeof t === 'function' ? t('solid') : t))];
    for (const l of all) {
      expect(l.toLowerCase(), l).not.toMatch(/green|teal line|teal path/);
    }
    expect(plain(TUT.aim)).toContain('white line from the 1');
    expect(plain(TUT.cut)).toContain('Nudge the cue with ‹ ›');
    expect(plain(TUT.cut)).toContain('The white line shows where the 2 will roll');
  });
  it('first-rack tips are 70 characters or fewer, with the key word in bold', () => {
    const tips = [TIPS.break, TIPS.bih, TIPS.on8, TIPS.spin, TIPS.spinreset, TIPS.group('solid'), TIPS.group('stripe'), TIPS.group(null)];
    for (const t of tips) {
      expect(plain(t).length, plain(t)).toBeLessThanOrEqual(70);
      expect(t).toMatch(/<b>[^<]+<\/b>/);
    }
    expect(plain(TIPS.group('stripe'))).toBe('Stripes are yours. Hit a stripe first, every shot.');
  });
  it('reads a miss as left or right from the shooter', () => {
    expect(nudgeSide(0.5, 0.52)).toBe('right');
    expect(nudgeSide(0.52, 0.5)).toBe('left');
    expect(nudgeSide(0.5, 0.501)).toBeNull();
    expect(nudgeSide(Math.PI - 0.01, -Math.PI + 0.01)).toBe('right'); // across the wrap
    expect(STEP1_OFFSET * (180 / Math.PI)).toBeGreaterThanOrEqual(3);
    expect(STEP1_OFFSET * (180 / Math.PI)).toBeLessThanOrEqual(4);
  });
});

describe('V26 fine-aim lesson', () => {
  const g = globalThis as { document?: unknown; window?: unknown; performance?: unknown };
  const realDoc = g.document;
  const realWin = g.window;
  function rig(step: number) {
    g.document = { createElement: () => fakeEl(), querySelector: () => null };
    g.window = { setTimeout: () => 0, clearTimeout() {} };
    const aims: number[] = [];
    const ctl = { mode: 'tutorial', tutorialStep: step, root: fakeEl(), ang: 0, aimedSent: true, setAim(a: number) { this.ang = a; aims.push(a); }, isHeld: false };
    const data = newSave(1);
    data.settings.voice = false;
    const host = { data, root: fakeEl(), ctl, persist() {}, startMatch() {}, go() {}, leaveTutorial() {}, toast() {}, reducedMotion: () => true };
    const coach = new Coach(host as never);
    return { coach, ctl, aims };
  }
  afterEach(() => {
    g.document = realDoc;
    g.window = realWin;
  });
  it('step 1 starts 3–4° off the line, and the coach’s own turn of the cue is not the player’s aim', () => {
    const { coach, ctl } = rig(0);
    coach.onEvent({ t: 'turn', bih: false, on8: false, shots: 0 });
    expect(ctl.ang).toBeCloseTo(TUTORIAL[0].witness![0].ang + STEP1_OFFSET, 6);
    expect(ctl.aimedSent).toBe(false);
  });
  it('two misses snap the aim to the witness', () => {
    const { coach, ctl } = rig(1);
    const w = TUTORIAL[1].witness![0].ang;
    coach.onEvent({ t: 'turn', bih: false, on8: false, shots: 0 });
    ctl.ang = w - 0.01; // a full-ball hit, a little left of the cut
    coach.stepDone(false);
    coach.onEvent({ t: 'turn', bih: false, on8: false, shots: 0 });
    expect(ctl.ang).toBeCloseTo(w - 0.01, 6); // the retry starts where the last shot went
    coach.stepDone(false);
    coach.onEvent({ t: 'turn', bih: false, on8: false, shots: 0 });
    expect(ctl.ang).toBeCloseTo(w, 6);
  });
});
