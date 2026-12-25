import { describe, it, expect } from 'vitest';
import { MatchController, aiMovePlan, aiCueAt, governStep, praiseScore, type Host } from '../src/game/controller';
import { newRack } from '../src/core/match';
import { newSave, type LiveMatch } from '../src/game/save';
import { POCKETS } from '../src/core/table';
import { pullLen, pullPowerOf, bihLift, bihPoint, BIH_LIFT_PX, sweepDur, breakMph, praiseTier, foulLine, panOf, rollLevel } from '../src/ui/hud-math';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const priv = (c: MatchController) => c as Any;

/** a DOM-free element: enough surface for the controller's HUD writes */
function fakeEl(): Any {
  const attrs: Record<string, string> = {};
  const cls = new Set<string>();
  const el: Any = {
    textContent: '',
    dataset: {} as Record<string, string>,
    style: { setProperty() {} },
    classList: {
      toggle: (c: string, on?: boolean) => ((on ?? !cls.has(c)) ? cls.add(c) : cls.delete(c)),
      add: (...c: string[]) => c.forEach((x) => cls.add(x)),
      remove: (...c: string[]) => c.forEach((x) => cls.delete(x)),
      contains: (c: string) => cls.has(c),
    },
    setAttribute: (k: string, v: string) => (attrs[k] = v),
    getAttribute: (k: string) => attrs[k] ?? null,
    removeAttribute: (k: string) => delete attrs[k],
    querySelector: () => null,
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 844 }),
    attrs,
  };
  return el;
}

function fakeScene(): Any {
  const floats: string[] = [];
  const view = { s: 1, toScreen: (x: number, y: number) => ({ x, y }), toTable: (x: number, y: number) => ({ x, y }), dirToScreen: (x: number, y: number) => ({ x, y }), outer: () => ({ x: 0, y: 0, w: 880, h: 440 }) };
  const base: Any = {
    view,
    painter: { roll() {}, markAll() {} },
    warm: true,
    idleFrames: 0,
    shownPull: 0,
    floats,
    addPraise: (t: string) => floats.push(t),
    clearFloats: () => (floats.length = 0),
    rackIn: () => 0,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : () => undefined) });
}

function fakeHost(over: Partial<Host> = {}): Host {
  const s = newSave();
  s.settings.haptics = false;
  return { save: () => s, setLive() {}, finishRack() {}, finishLesson() {}, finishEncounter() {}, recordShot() {}, recordPractice() {}, leaveMatch() {}, openRules() {}, setSetting() {}, reducedMotion: () => false, ...over } as Host;
}

function rig(seed = 5, breaker: 0 | 1 = 0, host = fakeHost()) {
  const core = newRack('v26', seed, 0, breaker);
  const live: LiveMatch = { mode: 'quick', rivalId: 'mia', venueId: 'neighborhood', cupId: null, pinAtStart: null, core, startedAt: 1 };
  const ctl = new MatchController(host, { mode: 'quick', live });
  const p = priv(ctl);
  p.scene = fakeScene();
  p.root = fakeEl();
  p.els = { status: fakeEl(), ff: fakeEl(), slot: fakeEl(), toast: fakeEl() };
  p.leadShown = true;
  return { ctl, p, core };
}

/** play frames until the shot in play settles (or a frame budget runs out); returns the statuses seen */
function playOut(p: Any, maxFrames = 4000): string[] {
  const seen: string[] = [];
  for (let i = 0; i < maxFrames; i++) {
    p.frame(1 / 60);
    seen.push(`${p.phase}|${p.els.status.textContent}`);
    if (p.phase !== 'stroke' && p.phase !== 'roll') break;
  }
  return seen;
}

describe('V26 praise timing (MV3)', () => {
  it('leaves no float alive once the next aim begins', () => {
    const { p } = rig();
    p.beginTurn();
    p.scene.addPraise('GREAT SHOT!', 2, 100, 100);
    expect(p.scene.floats.length).toBe(1);
    p.beginTurn();
    expect(p.phase).toBe('aim');
    expect(p.scene.floats.length).toBe(0);
  });

  it('the first aim input of a turn clears praise too', () => {
    const { ctl, p } = rig();
    p.beginTurn();
    p.scene.addPraise('NICE!', 1, 100, 100);
    ctl.setAim(0.4);
    expect(p.scene.floats.length).toBe(0);
  });

  it('scores a long thin cut above a short straight one', () => {
    const pre = Array.from({ length: 16 }, (_, n) => ({ n, x: 0, y: 0, vx: 0, vy: 0, ux: 0, uy: 0, es: 0, on: true, pk: -1 }));
    const P = POCKETS[2];
    pre[0] = { ...pre[0], x: P.mx - 120, y: P.my + 60 };
    pre[1] = { ...pre[1], x: P.mx - 40, y: P.my + 20 };
    const easy = praiseScore(pre, 1, 2, 0, 0, 0);
    pre[0] = { ...pre[0], x: 120, y: 380 };
    pre[1] = { ...pre[1], x: P.mx - 300, y: P.my + 200 };
    const hard = praiseScore(pre, 1, 2, 0, 0, 0);
    expect(hard).toBeGreaterThan(easy);
    expect(praiseTier(3.4, 0).tier).toBe(3);
    expect(praiseTier(1.2, 3).tier).toBe(0);
  });
});

describe('V26 break moment (MV8)', () => {
  it('a hit-stop paces the sim only: the same break settles identically with and without it', () => {
    const run = (stop: boolean) => {
      const { ctl, p, core } = rig(11, 0);
      p.beginTurn();
      if (!stop) p.startHitStop = () => undefined;
      ctl.shoot(1);
      let hitStopSeen = false;
      for (let i = 0; i < 4000 && (p.phase === 'stroke' || p.phase === 'roll'); i++) {
        p.frame(1 / 60);
        if (p.hitStop > 0) hitStopSeen = true;
      }
      return { pos: core.balls.map((b) => `${b.n}:${b.on ? `${b.x.toFixed(6)},${b.y.toFixed(6)}` : 'off'}`).join(' '), hitStopSeen, mph: p.breakMph };
    };
    const a = run(true);
    const b = run(false);
    expect(a.hitStopSeen).toBe(true);
    expect(b.hitStopSeen).toBe(false);
    expect(a.pos).toBe(b.pos);
    expect(a.mph).toBeGreaterThan(20);
    expect(a.mph).toBeLessThan(40);
  });

  it('maps break power to a believable speed', () => {
    expect(breakMph(1, 1.3, 3200)).toBeGreaterThanOrEqual(25);
    expect(breakMph(1, 1.3, 3200)).toBeLessThanOrEqual(35);
    expect(breakMph(0.5, 1.3, 3200)).toBeLessThan(breakMph(1, 1.3, 3200));
  });
});

describe('V26 status chip (PC-15)', () => {
  it('is never empty in any phase of a running rack', () => {
    const { ctl, p } = rig(7, 0);
    p.beginTurn();
    ctl.shoot(0.9);
    const seen = playOut(p);
    // through the pace and into the next turn
    for (let i = 0; i < 120; i++) {
      p.frame(1 / 60);
      seen.push(`${p.phase}|${p.els.status.textContent}`);
    }
    const blank = seen.filter((x) => x.endsWith('|'));
    expect(blank).toEqual([]);
    expect(new Set(seen.map((x) => x.split('|')[0])).size).toBeGreaterThanOrEqual(3);
  });
});

describe('V26 aim warning (PC-12)', () => {
  it('warns on an opponent ball first and reverts when the aim is legal', () => {
    const { ctl, p, core } = rig(3, 0);
    core.rules.isBreak = false;
    core.rules.open = false;
    core.rules.groups = ['solid', 'stripe'];
    core.rules.bih = 'none';
    core.shotNo = 3;
    // a clear table: the white, one solid, one stripe and the 8
    for (const b of core.balls) b.on = false;
    Object.assign(core.balls[0], { on: true, x: 200, y: 220 });
    Object.assign(core.balls[3], { on: true, x: 500, y: 120 });
    Object.assign(core.balls[11], { on: true, x: 500, y: 320 });
    Object.assign(core.balls[8], { on: true, x: 700, y: 220 });
    p.beginTurn();
    ctl.setAim(Math.atan2(320 - 220, 500 - 200));
    expect(p.els.status.textContent).toBe('Not your ball · foul');
    ctl.setAim(Math.atan2(120 - 220, 500 - 200));
    expect(p.els.status.textContent).toBe('Solids · your shot');
    ctl.setAim(0);
    expect(p.els.status.textContent).toBe('Clear your group before the 8');
  });

  it('a dimmed toggle tapped while the table is busy says "On your turn"', () => {
    const { ctl, p } = rig(3, 1);
    p.beginTurn();
    expect(p.root.dataset.hud).toBe('wait');
    ctl.action('safety');
    expect(p.els.status.textContent).toBe('On your turn');
  });
});

describe('V26 shot cam (MV9)', () => {
  it('points at a pocket only during clutch slow motion', () => {
    const { p, core } = rig(3, 0);
    p.beginTurn();
    const P = POCKETS[2];
    Object.assign(core.balls[8], { on: true, x: P.x - 60, y: P.y + 30, vx: 400, vy: -200 });
    p.praisePre = core.balls;
    p.clutch = true;
    const t = p.slowTarget();
    expect(t).toBeLessThan(1);
    expect(p.cam).toBeGreaterThanOrEqual(0);
    p.clutch = false;
    p.slowTarget();
    expect(p.cam).toBe(-1);
  });
});

describe('V26 rival cue (PC-17)', () => {
  const D = Math.PI / 180;
  const maxSpeed = (m: ReturnType<typeof aiMovePlan>) => {
    let prev = aiCueAt(m, 0);
    let top = 0;
    for (let t = 1 / 60; t <= m.dur + 1e-9; t += 1 / 60) {
      const a = aiCueAt(m, t);
      // between two drawn frames (a cue at alpha 0 is not seen, so a cross-fade may move it there)
      if (a.alpha > 0 && prev.alpha > 0) top = Math.max(top, Math.abs(a.ang - prev.ang) / D / (1 / 60));
      prev = a;
    }
    return top;
  };

  it('never turns faster than 300 deg/s, sweeping or cross-fading', () => {
    for (const gap of [5, 30, 59, 61, 120, 179]) {
      for (const fast of [false, true]) {
        const m = aiMovePlan(0.2, 0.2 + gap * D, null, fast, false, 3);
        expect(maxSpeed(m)).toBeLessThanOrEqual(300);
        expect(aiCueAt(m, m.dur).ang).toBeCloseTo(0.2 + gap * D, 6);
      }
    }
  });

  it('glides the white without a jump, lifts the cue, then fades it in near the line', () => {
    const m = aiMovePlan(1, 1.3, { x: 100, y: 100 }, false, false, 4);
    expect(m.glide).toBeGreaterThanOrEqual(0.28);
    expect(m.glide).toBeLessThanOrEqual(0.3);
    let prev = 0;
    for (let t = 1 / 60; t < m.glide; t += 1 / 60) {
      const a = aiCueAt(m, t);
      expect(a.lifted).toBe(true);
      expect(a.glide - prev).toBeLessThan(0.2);
      prev = a.glide;
    }
    const first = aiCueAt(m, m.glide + 1 / 60);
    expect(Math.abs(first.ang - 1.3) / D).toBeLessThanOrEqual(20);
    // the turn costs at most 0.35 s more than the old 0.38 s move
    expect(m.dur - 0.38).toBeLessThanOrEqual(0.35);
  });

  it('reduced motion lands at once', () => {
    const m = aiMovePlan(0, 2, { x: 1, y: 1 }, false, true, 0);
    expect(aiCueAt(m, 0).ang).toBe(2);
    expect(sweepDur(10, 0.38)).toBe(0.38);
  });
});

describe('V26 quality governor (PERF-3)', () => {
  it('ignores the first shot, steps down on slow shots and back up after three smooth ones', () => {
    const st = { shots: 0, smooth: 0 };
    const slow = Array.from({ length: 60 }, () => 28);
    const smooth = Array.from({ length: 60 }, (_, i) => 16.6 + (i % 3) * 0.2);
    let cap = 2;
    cap = governStep(cap, slow, st, 3);
    expect(cap).toBe(2);
    cap = governStep(cap, slow, st, 3);
    expect(cap).toBe(1.75);
    cap = governStep(cap, smooth, st, 3);
    cap = governStep(cap, smooth, st, 3);
    expect(cap).toBe(1.75);
    cap = governStep(cap, smooth, st, 3);
    expect(cap).toBe(2);
    // never above 2, never below the floor
    for (let i = 0; i < 6; i++) cap = governStep(cap, smooth, st, 3);
    expect(cap).toBe(2);
    for (let i = 0; i < 6; i++) cap = governStep(cap, slow, st, 3);
    expect(cap).toBe(1.5);
  });
});

describe('V26 HUD math', () => {
  it('pulls 240-320 px for full power on every phone', () => {
    expect(pullLen(182)).toBe(240);
    expect(pullLen(280)).toBe(280);
    expect(pullLen(615)).toBe(320);
    expect(pullLen(NaN)).toBe(240);
    expect(pullPowerOf(120, 240)).toBe(0.5);
    expect(pullPowerOf(500, 240)).toBe(1);
    expect(pullPowerOf(-5, 240)).toBe(0);
  });

  it('lifts ball in hand above a finger only, eased in over 120 ms', () => {
    expect(bihLift(0, 'touch')).toBe(0);
    expect(bihLift(60, 'touch')).toBeGreaterThan(BIH_LIFT_PX / 2);
    expect(bihLift(120, 'touch')).toBe(BIH_LIFT_PX);
    expect(bihLift(500, 'touch')).toBe(BIH_LIFT_PX);
    expect(bihLift(500, 'mouse')).toBe(0);
    expect(bihLift(500, 'pen')).toBe(0);
    // the grab offset is kept: the ball moves with the finger and never jumps on touch-down
    const grab = { x: 4, y: -3 };
    const at0 = bihPoint({ x: 100, y: 200 }, grab, bihLift(0, 'touch'));
    expect(at0).toEqual({ x: 104, y: 197 });
    const moved = bihPoint({ x: 101, y: 200 }, grab, bihLift(8, 'touch'));
    expect(Math.hypot(moved.x - at0.x, moved.y - at0.y)).toBeLessThan(10);
    expect(bihPoint({ x: 100, y: 200 }, { x: 0, y: 0 }, bihLift(150, 'touch')).y).toBe(200 - BIH_LIFT_PX);
  });

  it('keeps foul lines to one short line', () => {
    for (const r of ['scratch', 'wrong-first', 'no-rail', 'no-contact', 'illegal-break']) {
      for (const you of [true, false]) {
        const l = foulLine(r, you, 'Mademoiselle Rouge', true);
        expect(l.length).toBeLessThanOrEqual(40);
        expect(l).toContain('·');
      }
    }
    expect(foulLine('scratch', false, 'Mia', false)).toBe('Scratch · your ball in hand');
  });

  it('fits a narrow status chip with a tighter foul line', () => {
    expect(foulLine('scratch', true, 'Mia', false, 22)).toBe('Scratch · Mia in hand');
    expect(foulLine('scratch', false, 'Mia', false, 22)).toBe('Scratch · ball in hand');
    for (const r of ['scratch', 'wrong-first', 'no-rail', 'no-contact', 'illegal-break', 'clock']) {
      for (const you of [true, false]) {
        const l = foulLine(r, you, 'Mia', false, 24);
        expect(l.length).toBeLessThanOrEqual(24);
        expect(l).toContain('·');
      }
    }
  });

  it('pans and rolls within range', () => {
    expect(panOf(0, 400)).toBe(-0.5);
    expect(panOf(400, 400)).toBe(0.5);
    expect(panOf(200, 400)).toBe(0);
    expect(rollLevel(0)).toBe(0);
    expect(rollLevel(99999)).toBe(1);
  });
});
