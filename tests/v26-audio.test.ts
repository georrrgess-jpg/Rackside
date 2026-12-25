import { describe, it, expect, afterEach, vi } from 'vitest';
import { AudioEngine } from '../src/audio/engine';
import { CUES, Varier, prng, clampPan, pocketGain, pocketCutoff, gullyDelay, rollGain, rollCentre, ROLL_ON } from '../src/audio/synth';
import { haptic, setHapticsSource, HAPTIC, strikeMs } from '../src/ui/haptics';

// ---------------------------------------------------------------- a small mock Web Audio graph
class P {
  value = 0;
  setValueAtTime(v: number) {
    this.value = v;
    return this;
  }
  linearRampToValueAtTime(v: number) {
    this.value = v;
    return this;
  }
  exponentialRampToValueAtTime(v: number) {
    this.value = v;
    return this;
  }
  setTargetAtTime(v: number) {
    this.value = v;
    return this;
  }
  cancelScheduledValues() {
    return this;
  }
}
class N {
  ctx: Ctx;
  out: N[] = [];
  disconnected = false;
  constructor(c: Ctx) {
    this.ctx = c;
    c.nodes.push(this);
  }
  connect<T>(n: T): T {
    this.out.push(n as unknown as N);
    return n;
  }
  disconnect() {
    this.disconnected = true;
    this.out = [];
  }
}
class Src extends N {
  started: number | null = null;
  stopAt: number | null = null;
  buffer: unknown = null;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  onended: (() => void) | null = null;
  playbackRate = new P();
  frequency = new P();
  detune = new P();
  type = 'sine';
  start(t = this.ctx.currentTime) {
    this.started = t;
  }
  stop(t = this.ctx.currentTime) {
    this.stopAt = t;
  }
}
class Ctx {
  nodes: N[] = [];
  currentTime = 10;
  sampleRate = 8000;
  state = 'running';
  destination = {} as unknown;
  onstatechange: (() => void) | null = null;
  resume() {
    return Promise.resolve();
  }
  suspend() {
    return Promise.resolve();
  }
  createGain() {
    return Object.assign(new N(this), { gain: Object.assign(new P(), { value: 1 }) });
  }
  createBiquadFilter() {
    return Object.assign(new N(this), { type: 'lowpass', frequency: new P(), Q: new P(), gain: new P() });
  }
  createStereoPanner() {
    return Object.assign(new N(this), { pan: new P() });
  }
  createConvolver() {
    return Object.assign(new N(this), { buffer: null as unknown });
  }
  createDynamicsCompressor() {
    return Object.assign(new N(this), { threshold: new P(), knee: new P(), ratio: new P(), attack: new P(), release: new P() });
  }
  createOscillator() {
    return new Src(this);
  }
  createBufferSource() {
    return new Src(this);
  }
  createBuffer(ch: number, len: number, sr: number) {
    const data = Array.from({ length: ch }, () => new Float32Array(len));
    return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: (i: number) => data[i] };
  }
  decodeAudioData(_ab: ArrayBuffer, _ok: unknown, bad: (e: unknown) => void) {
    bad(new Error('no decode in tests'));
  }
}
let lastCtx: Ctx | null = null;
function setup(): { e: AudioEngine; c: Ctx } {
  (globalThis as { navigator?: unknown }).navigator = { userAgent: 'test', platform: 'x', maxTouchPoints: 0 };
  (globalThis as { window?: unknown }).window = {
    AudioContext: function () {
      lastCtx = new Ctx();
      return lastCtx;
    },
  };
  (globalThis as { fetch?: unknown }).fetch = () => Promise.reject(new Error('offline'));
  const e = new AudioEngine();
  e.unlock();
  return { e, c: lastCtx! };
}
const srcs = (c: Ctx, from = 0) => c.nodes.slice(from).filter((n): n is Src => n instanceof Src);

afterEach(() => {
  delete (globalThis as { navigator?: unknown }).navigator;
  delete (globalThis as { window?: unknown }).window;
  vi.useRealTimers();
});

describe('V26 audio API (Wave 0 contract)', () => {
  const calls = (e: AudioEngine) => [
    () => e.roll(0.4),
    () => e.roll(0),
    () => e.ratchet(5),
    () => e.ratchet(10),
    () => e.detent(),
    () => e.aimLock(),
    () => e.breakHit(0.9),
    () => e.turn(),
    () => e.praise(1),
    () => e.praise(4),
    () => e.coin(3),
    () => e.tally(),
    () => e.xpFill(800),
    () => e.levelUp(),
    () => e.rankUp(true),
    () => e.rankUp(false),
    () => e.placement(),
    () => e.chestOpen(),
    () => e.equip(),
    () => e.purchase(),
    () => e.sheet(true),
    () => e.sheet(false),
    () => e.musicTone('tense'),
    () => e.musicTone('pause'),
    () => e.musicTone('open'),
    () => e.pocket(3, true, 1, 900, true),
    () => e.pocket(8, true, 0, 300, false),
    () => e.ball(900, -0.8),
    () => e.cushion(700, false, 0.6),
    () => e.combo(3),
  ];
  it('every cue is safe before unlock (no context at all)', () => {
    const e = new AudioEngine();
    for (const f of calls(e)) expect(f).not.toThrow();
    expect(e.musicGain).toBe(0);
  });
  it('every cue runs on a mock context without throwing, and synth cues schedule nodes', () => {
    const { e, c } = setup();
    expect(c).toBeTruthy();
    const before = c.nodes.length;
    for (const f of calls(e)) expect(f).not.toThrow();
    expect(srcs(c, before).length).toBeGreaterThan(20);
  });
  it('mute and a zero effects level silence the synth kit', () => {
    const { e, c } = setup();
    e.setLevels({ muted: true });
    const n = c.nodes.length;
    e.levelUp();
    e.purchase();
    e.roll(0.6);
    expect(c.nodes.length).toBe(n);
    e.setLevels({ muted: false, sfx: 0 });
    e.chestOpen();
    expect(c.nodes.length).toBe(n);
  });
});

describe('V26 synth kit: lengths', () => {
  it('each cue schedules nodes on a mock context and stops within its declared length', () => {
    const c = new Ctx();
    const args: Record<string, number[]> = { coin: [0, 4, 12], xpFill: [100, 900, 4000], rankUp: [0, 1], sheet: [0, 1], praise: [1, 2, 3, 4], ratchet: [1, 10], breakHit: [0.2, 1], gully: [0.35, 0.7], combo: [0, 5] };
    for (const [id, cue] of Object.entries(CUES)) {
      for (const a of args[id] ?? [0]) {
        const from = c.nodes.length;
        const t0 = c.currentTime;
        cue.play({ c: c as unknown as AudioContext, out: c.createGain() as unknown as AudioNode, t0, noise: c.createBuffer(1, 800, 8000) as unknown as AudioBuffer }, a, prng(1));
        const s = srcs(c, from);
        expect(s.length, id).toBeGreaterThan(0);
        for (const n of s) {
          expect(n.started, id).not.toBeNull();
          expect(n.stopAt, `${id} stops`).not.toBeNull();
          expect(n.stopAt! - t0, `${id}(${a}) within ${cue.len(a)}`).toBeLessThanOrEqual(cue.len(a) + 1e-6);
        }
      }
    }
  });
});

describe('V26 roll voice and weight mappings', () => {
  it('the roll source is disconnected within 300 ms of roll(0)', () => {
    vi.useFakeTimers();
    const { e, c } = setup();
    const from = c.nodes.length;
    e.roll(0.5);
    e.roll(0.7);
    expect(e.rolling).toBe(true);
    const voice = srcs(c, from);
    expect(voice.length).toBe(1); // one looping source, however often it is fed
    e.roll(0);
    vi.advanceTimersByTime(300);
    expect(e.rolling).toBe(false);
    expect(voice[0].disconnected).toBe(true);
  });
  it('the roll voice goes away by itself when the caller stops feeding it', () => {
    vi.useFakeTimers();
    const { e } = setup();
    e.roll(0.4);
    vi.advanceTimersByTime(1000);
    expect(e.rolling).toBe(true); // the caller only reports changes: a steady roll keeps sounding
    vi.advanceTimersByTime(1300);
    expect(e.rolling).toBe(false);
  });
  it('roll level maps to gain and a rising band centre', () => {
    expect(rollGain(0)).toBe(0);
    expect(rollGain(ROLL_ON / 2)).toBe(0);
    expect(rollGain(1)).toBeCloseTo(0.2);
    expect(rollGain(0.5)).toBeLessThan(rollGain(0.9));
    expect(rollCentre(0)).toBe(160);
    expect(rollCentre(1)).toBe(420);
    expect(rollCentre(2)).toBe(420);
  });
  it('pot speed maps to gain 0.45–1, lowpass 1.8–6 kHz and a gully delay of 350–700 ms', () => {
    expect(pocketGain(0)).toBeCloseTo(0.45);
    expect(pocketGain(5000)).toBeCloseTo(1);
    expect(pocketGain(300)).toBeLessThan(pocketGain(900));
    expect(pocketCutoff(0)).toBe(1800);
    expect(pocketCutoff(99999)).toBe(6000);
    expect(gullyDelay(0)).toBeCloseTo(0.7);
    expect(gullyDelay(99999)).toBeCloseTo(0.35);
    expect(pocketGain(NaN)).toBeCloseTo(0.45);
  });
  it('a slow pot is darker than a fast one, and the 8 adds a room send', () => {
    const { e, c } = setup();
    const buf = c.createBuffer(1, 800, 8000);
    const bs = (e as unknown as { buffers: Map<string, unknown> }).buffers;
    for (const id of ['pocket-drop', 'pocket-eight']) bs.set(id, buf);
    const cut = (speed: number) => {
      const from = c.nodes.length;
      e.pocket(2, true, 0, speed, false);
      const f = c.nodes.slice(from).find((n) => (n as unknown as { type?: string }).type === 'lowpass') as unknown as { frequency: P };
      c.currentTime += 1;
      return f.frequency.value;
    };
    expect(cut(200)).toBeLessThan(cut(1100));
    const from = c.nodes.length;
    e.pocket(8, true, 0, 800, false);
    expect(c.nodes.slice(from).some((n) => 'buffer' in n && !(n instanceof Src))).toBe(true); // the convolver
  });
});

describe('V26 variation (AUD-3)', () => {
  it('no two consecutive identical (variant, rate) pairs over 50 hits', () => {
    const { e, c } = setup();
    const buf = c.createBuffer(1, 800, 8000);
    const bs = (e as unknown as { buffers: Map<string, unknown> }).buffers;
    for (const id of ['ball-soft', 'ball-medium-a', 'ball-medium-b', 'ball-hard-a', 'ball-hard-b']) bs.set(id, buf);
    let prev = '';
    let ids = new Set<string>();
    for (let i = 0; i < 50; i++) {
      c.currentTime += 0.5; // past the crowd window and voice caps
      e.ball(700 + (i % 3) * 400, (i % 5) - 2);
      const p = e.lastPlay!;
      const key = `${p.id}@${p.rate.toFixed(5)}`;
      expect(key).not.toBe(prev);
      prev = key;
      ids.add(p.id);
      expect(Math.abs(p.rate - 1)).toBeLessThanOrEqual(0.035 + 1e-9);
    }
    expect(ids.size).toBeGreaterThan(2);
    // the panners never go past ±0.5
    const pans = c.nodes.filter((n) => 'pan' in n).map((n) => (n as unknown as { pan: P }).pan.value);
    expect(pans.length).toBeGreaterThan(10);
    for (const v of pans) expect(Math.abs(v)).toBeLessThanOrEqual(0.5);
    ids = new Set();
  });
  it('the variant picker never repeats back to back, and pan is clamped to ±0.5', () => {
    const v = new Varier(prng(7));
    let last = '';
    for (let i = 0; i < 200; i++) {
      const id = v.pick('ball', ['a', 'b', 'c']);
      expect(id).not.toBe(last);
      last = id;
      const g = 20 * Math.log10(v.gain());
      expect(Math.abs(g)).toBeLessThanOrEqual(1.5 + 1e-9);
      const j = v.jitter();
      expect(j).toBeGreaterThanOrEqual(0);
      expect(j).toBeLessThanOrEqual(0.003);
    }
    expect(clampPan(2)).toBe(0.5);
    expect(clampPan(-9)).toBe(-0.5);
    expect(clampPan(0.2)).toBe(0.2);
    expect(clampPan(undefined)).toBe(0);
    expect(clampPan(NaN)).toBe(0);
  });
});

describe('V26 music tone and the soundtrack offer', () => {
  it('musicTone moves the music lowpass and the soundtrack turns the music bus on', () => {
    const { e, c } = setup();
    const lp = c.nodes.find((n) => (n as unknown as { type?: string }).type === 'lowpass') as unknown as { frequency: P };
    e.musicTone('pause');
    expect(lp.frequency.value).toBe(900);
    expect(e.musicMode).toBe('pause');
    e.musicTone('tense');
    expect(lp.frequency.value).toBe(2500);
    e.musicTone('open');
    expect(lp.frequency.value).toBe(20000);
    // a fresh save mixes with the player's own music, so the game's music bus is silent
    expect(e.mixing).toBe(true);
    expect(e.musicGain).toBe(0);
    e.setMix(false);
    expect(e.musicGain).toBeGreaterThan(0);
    expect(e.musicContext).toBe('menu');
  });
});

describe('V26 haptics', () => {
  afterEach(() => setHapticsSource(() => false));
  it('HAPTIC.strike scales with power from 8 to 28 ms', () => {
    expect(HAPTIC.strike(0)).toBe(8);
    expect(HAPTIC.strike(1)).toBe(28);
    expect(HAPTIC.strike(0.5)).toBe(18);
    expect(HAPTIC.strike(3)).toBe(28);
    expect(strikeMs(NaN)).toBe(8);
    for (let p = 0; p < 1; p += 0.1) expect(HAPTIC.strike(p + 0.1)).toBeGreaterThanOrEqual(HAPTIC.strike(p));
    expect(HAPTIC.break).toBe(35);
    expect(HAPTIC.win).toEqual([30, 50, 30, 50, 70]);
    expect(HAPTIC.eight).toEqual([25, 40, 40]);
  });
  it('haptic() is a no-op when the source is false, and vibrates when it is true', () => {
    const vib = vi.fn();
    (globalThis as { navigator?: unknown }).navigator = { vibrate: vib };
    setHapticsSource(() => false);
    haptic(HAPTIC.foul);
    haptic(12);
    expect(vib).not.toHaveBeenCalled();
    setHapticsSource(() => true);
    haptic(HAPTIC.foul);
    expect(vib).toHaveBeenCalledWith([20, 60, 20]);
    haptic(HAPTIC.strike(0.5));
    expect(vib).toHaveBeenLastCalledWith(18);
  });
  it('haptic() is safe where vibrate does not exist (iPhone Safari)', () => {
    (globalThis as { navigator?: unknown }).navigator = {};
    setHapticsSource(() => true);
    expect(() => haptic(HAPTIC.win)).not.toThrow();
  });
});
