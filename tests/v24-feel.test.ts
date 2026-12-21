import { describe, it, expect } from 'vitest';
import { clockUrgency, clockColor, clockLevel, tickSecond, TICK_LAST } from '../src/features/hud-polish';
import { liftStep, guideAlpha, GUIDE_IN_T } from '../src/render/fx-v23';
import { smearAlphas } from '../src/render/scene';
import { MatchController, type Host } from '../src/game/controller';
import { newRack } from '../src/core/match';
import { newSave, type LiveMatch } from '../src/game/save';

describe('V24 countdown helpers', () => {
  it('ramps urgency from calm to urgent over the last stretch of a clock', () => {
    expect(clockUrgency(45, 45, 10)).toBe(0);
    expect(clockUrgency(20, 45, 10)).toBe(0);
    expect(clockUrgency(3, 45, 10)).toBe(1);
    expect(clockUrgency(0, 45, 10)).toBe(1);
    const a = clockUrgency(15, 45, 10);
    const b = clockUrgency(8, 45, 10);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(b).toBeLessThan(1);
  });

  it('colours a calm clock teal, a warning gold and an urgent one red', () => {
    expect(clockColor(0)).toBe('hsl(168 70% 58%)');
    expect(clockColor(0.5)).toMatch(/^hsl\(42 /);
    expect(clockColor(1)).toMatch(/^hsl\(358 /);
    expect(clockColor(-3)).toBe(clockColor(0));
  });

  it('names the clock state for CSS', () => {
    expect(clockLevel(30, 10)).toBe('calm');
    expect(clockLevel(9, 10)).toBe('warn');
    expect(clockLevel(TICK_LAST, 10)).toBe('urgent');
    expect(clockLevel(1.2, 10)).toBe('urgent');
  });

  it('ticks once on each of the last five seconds, never earlier and never twice', () => {
    const ticks: number[] = [];
    let prev = 12;
    for (let t = 12; t > 0; t -= 0.1) {
      const left = Math.max(0.001, t - 0.1);
      const s = tickSecond(prev, left);
      if (s) ticks.push(s);
      prev = left;
    }
    expect(ticks).toEqual([5, 4, 3, 2, 1]);
    // a jump (a resumed tab) reports only where it landed
    expect(tickSecond(9.5, 2.4)).toBe(3);
    // held or rising clocks never tick
    expect(tickSecond(4.2, 4.2)).toBe(0);
    expect(tickSecond(4.2, 5.5)).toBe(0);
    expect(tickSecond(0.2, 0)).toBe(0);
  });
});

describe('V24 ball in hand lift and aim fade', () => {
  it('lifts to 1 while held and settles back to exactly 0, dipping once on the drop', () => {
    let v = 0;
    let vel = 0;
    for (let i = 0; i < 60; i++) [v, vel] = liftStep(v, vel, 1, 1 / 60);
    expect(v).toBe(1);
    expect(vel).toBe(0);
    let min = 1;
    for (let i = 0; i < 90; i++) {
      [v, vel] = liftStep(v, vel, 0, 1 / 60);
      min = Math.min(min, v);
    }
    expect(v).toBe(0);
    expect(vel).toBe(0);
    expect(min).toBeLessThan(0);
    expect(min).toBeGreaterThan(-0.2);
  });

  it('fades the aim line in with an ease-out', () => {
    expect(guideAlpha(0)).toBe(0);
    expect(guideAlpha(GUIDE_IN_T)).toBe(1);
    expect(guideAlpha(GUIDE_IN_T / 2)).toBeGreaterThan(0.5);
  });
});

describe('V24 motion smear budget', () => {
  it('draws four trailing copies normally and two when more than six balls are fast (the break)', () => {
    expect(smearAlphas(1)).toHaveLength(4);
    expect(smearAlphas(6)).toHaveLength(4);
    expect(smearAlphas(7)).toHaveLength(2);
    expect(smearAlphas(15)).toHaveLength(2);
    // the nearest copy stays the strongest either way
    for (const n of [1, 15]) {
      const a = smearAlphas(n);
      expect([...a].sort((x, y) => y - x)).toEqual([...a]);
    }
  });
});

describe('V24 start-of-rack lead-in', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const priv = (c: MatchController) => c as any;
  function fakeHost(): Host {
    const s = newSave();
    return { save: () => s, setLive() {}, finishRack() {}, finishLesson() {}, finishEncounter() {}, recordShot() {}, recordPractice() {}, leaveMatch() {}, openRules() {}, setSetting() {}, reducedMotion: () => false } as Host;
  }

  it('is queued once for the opening break of a fresh rack, never again in that rack', () => {
    const core = newRack('lead', 5, 0, 0);
    const live: LiveMatch = { mode: 'quick', rivalId: 'mia', venueId: 'neighborhood', cupId: null, pinAtStart: null, core, startedAt: 1 };
    const ctl = new MatchController(fakeHost(), { mode: 'quick', live });
    priv(ctl).beginTurn();
    expect(priv(ctl).leadPending).toBe(true);
    priv(ctl).leadPending = false;
    // the break passes to the rival after a clock foul: still the opening break, but no second lead-in
    priv(ctl).beginTurn();
    expect(priv(ctl).leadPending).toBe(false);
  });

  it('holds the rival break until the lead-in is over', () => {
    const core = newRack('lead3', 5, 0, 1);
    const live: LiveMatch = { mode: 'quick', rivalId: 'mia', venueId: 'neighborhood', cupId: null, pinAtStart: null, core, startedAt: 1 };
    const ctl = new MatchController(fakeHost(), { mode: 'quick', live });
    const p = priv(ctl);
    p.beginTurn();
    expect(p.phase).toBe('ai');
    expect(p.leadPending).toBe(true);
    // the rival has decided and waited its minimum, but "Rack 'em…" has not played yet: no strike
    p.ai = { gen: null, token: p.aiToken, t: 5, min: 0.2, decision: { strike: { ang: 0.3 }, place: null }, skip: true };
    p.stepAi(0.016);
    expect(p.phase).toBe('ai');
    p.leadPending = false;
    p.stepAi(0.016);
    expect(p.phase).toBe('ai-move');
  });

  it('is not queued after the break', () => {
    const core = newRack('lead2', 5, 0, 0);
    core.rules.isBreak = false;
    core.shotNo = 4;
    const live: LiveMatch = { mode: 'quick', rivalId: 'mia', venueId: 'neighborhood', cupId: null, pinAtStart: null, core, startedAt: 1 };
    const ctl = new MatchController(fakeHost(), { mode: 'quick', live });
    priv(ctl).beginTurn();
    expect(priv(ctl).leadPending).toBe(false);
  });
});

import { AudioEngine } from '../src/audio/engine';

describe('V24 countdown sounds', () => {
  /** a fake audio graph that counts the nodes a sound builds and where they connect */
  function rig(levels: { sfx: number; muted: boolean }) {
    const made: string[] = [];
    const connected: unknown[] = [];
    const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} });
    const node = (kind: string) => {
      made.push(kind);
      const n: Record<string, unknown> = { gain: param(), frequency: param(), Q: param(), type: '', buffer: null, start() {}, stop() {} };
      n.connect = (to: unknown) => {
        connected.push(to);
        return to;
      };
      return n;
    };
    const ctx = {
      state: 'running',
      currentTime: 1,
      sampleRate: 8000,
      createOscillator: () => node('osc'),
      createGain: () => node('gain'),
      createBiquadFilter: () => node('filter'),
      createBufferSource: () => node('src'),
      createBuffer: (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
    };
    const fxBus = { bus: 'fx' };
    const e = new AudioEngine();
    const p = e as unknown as { ctx: unknown; fxBus: unknown; levels: { music: number; sfx: number; ambience: number; muted: boolean } };
    p.ctx = ctx;
    p.fxBus = fxBus;
    p.levels = { music: 0.5, ambience: 0.3, ...levels };
    return { e, made, connected, fxBus };
  }

  it('plays the tick and the time buzzer through the effects bus (so its volume applies)', () => {
    const r = rig({ sfx: 0.8, muted: false });
    r.e.tick(5);
    const n5 = r.made.length;
    expect(n5).toBeGreaterThan(0);
    expect(r.connected).toContain(r.fxBus);
    r.e.tick(2);
    r.e.timeUp();
    expect(r.made.length).toBeGreaterThan(n5 * 2);
  });

  it('stays silent when muted or with effects at zero', () => {
    for (const lv of [{ sfx: 0.8, muted: true }, { sfx: 0, muted: false }]) {
      const r = rig(lv);
      r.e.tick(3);
      r.e.timeUp();
      expect(r.made).toEqual([]);
    }
  });
});
