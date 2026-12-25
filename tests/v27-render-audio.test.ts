/** V27 render-audio: per-venue ambience beds and the title sting (AUD-7), on a mock Web Audio graph. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { AudioEngine } from '../src/audio/engine';
import { bedFor, BED_VENUES, BED_GAIN, bedNoise, startBed } from '../src/audio/ambience';
import { THEMES } from '../src/render/venue-theme';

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
function setup(title = false): { e: AudioEngine; c: Ctx } {
  (globalThis as { navigator?: unknown }).navigator = { userAgent: 'test', platform: 'x', maxTouchPoints: 0 };
  (globalThis as { window?: unknown }).window = {
    AudioContext: function () {
      lastCtx = new Ctx();
      return lastCtx;
    },
  };
  if (title) (globalThis as { document?: unknown }).document = { querySelector: (s: string) => (s === '.title-screen' ? {} : null) };
  (globalThis as { fetch?: unknown }).fetch = () => Promise.reject(new Error('offline'));
  const e = new AudioEngine();
  e.unlock();
  return { e, c: lastCtx! };
}
const srcs = (c: Ctx, from = 0) => c.nodes.slice(from).filter((n): n is Src => n instanceof Src);
/** the sting's chord root (F2) is the only 87.31 Hz partial anywhere in the game */
const hasChord = (c: Ctx, from = 0) => srcs(c, from).some((s) => Math.abs(s.frequency.value - 87.31) < 0.01);

afterEach(() => {
  delete (globalThis as { navigator?: unknown }).navigator;
  delete (globalThis as { window?: unknown }).window;
  delete (globalThis as { document?: unknown }).document;
  vi.useRealTimers();
});

describe('V27 ambience beds (AUD-7)', () => {
  it('maps only real venues, and gives every room one of four beds', () => {
    for (const id of BED_VENUES) expect(THEMES[id], id).toBeTruthy();
    for (const id of Object.keys(THEMES)) expect(bedFor(id), id).not.toBeNull();
    expect(bedFor('rainline')).toBe('rain');
    expect(bedFor('grand-arena')).toBe('crowd');
    expect(bedFor('corner-diner')).toBe('hum');
    expect(bedFor('harbor')).toBe('wind');
    expect(bedFor('no-such-room')).toBeNull();
    for (const k of ['rain', 'crowd', 'hum', 'wind'] as const) expect(BED_GAIN[k]).toBeGreaterThan(0);
  });

  it('bed noise is deterministic and bounded (a private PRNG, not the gameplay RNG)', () => {
    const c = new Ctx() as unknown as BaseAudioContext;
    const a = bedNoise(c);
    const b = bedNoise(c);
    const wa = a.white.getChannelData(0);
    expect(wa.length).toBeGreaterThan(0);
    expect(Array.from(wa.slice(0, 50))).toEqual(Array.from(b.white.getChannelData(0).slice(0, 50)));
    for (const x of wa) expect(Math.abs(x)).toBeLessThanOrEqual(1);
    for (const x of a.drops.getChannelData(0)) expect(Math.abs(x)).toBeLessThanOrEqual(1);
  });

  it('every bed starts looping sources and stop() schedules all of them to end after the fade', () => {
    for (const k of ['rain', 'crowd', 'hum', 'wind'] as const) {
      const c = new Ctx();
      const bc = c as unknown as BaseAudioContext;
      const bed = startBed(bc, k, c.createGain() as unknown as AudioNode, bedNoise(bc));
      const s = srcs(c);
      expect(s.length, k).toBeGreaterThan(1);
      expect(s.every((n) => n.started !== null), k).toBe(true);
      expect(s.every((n) => n.stopAt === null), k).toBe(true);
      bed.stop(1.5);
      expect(s.every((n) => n.stopAt !== null && n.stopAt >= c.currentTime + 1.5), k).toBe(true);
    }
  });

  it('a venue match brings its bed, Results keeps it, menus drop it; mute and the Ambience slider apply', () => {
    const { e, c } = setup();
    expect(e.ambienceBed).toBeNull();
    const from = c.nodes.length;
    e.setContext({ venue: 'rainline' });
    expect(e.ambienceBed).toBe('rain');
    const rain = srcs(c, from);
    expect(rain.length).toBeGreaterThan(3);
    e.setContext('results');
    expect(e.ambienceBed).toBe('rain');
    e.setContext({ venue: 'harbor' });
    expect(e.ambienceBed).toBe('wind');
    expect(rain.every((s) => s.stopAt !== null)).toBe(true);
    e.setLevels({ muted: true });
    expect(e.ambienceBed).toBeNull();
    e.setLevels({ muted: false });
    expect(e.ambienceBed).toBe('wind');
    e.setLevels({ ambience: 0 });
    expect(e.ambienceBed).toBeNull();
    e.setLevels({ ambience: 0.35 });
    e.setContext('menu');
    expect(e.ambienceBed).toBeNull();
    // the same room twice does not restart its bed
    e.setContext({ venue: 'grand-arena' });
    const n = c.nodes.length;
    e.setContext({ venue: 'grand-arena' });
    expect(c.nodes.length).toBe(n);
  });
});

describe('V27 title sting (AUD-7)', () => {
  it('plays on the first gesture over the title, once, without its chord while mixing with the player\'s music', () => {
    const { e, c } = setup(true);
    expect(e.mixing).toBe(true);
    const n = srcs(c).length;
    expect(n).toBeGreaterThan(8);
    expect(hasChord(c)).toBe(false);
    const before = c.nodes.length;
    e.titleSting();
    expect(c.nodes.length).toBe(before);
  });

  it('adds the warm chord when the game music is on, and nothing at all when muted', () => {
    const a = setup();
    a.e.setMix(false);
    const from = a.c.nodes.length;
    a.e.titleSting();
    expect(hasChord(a.c, from)).toBe(true);

    const b = setup();
    b.e.setMix(false);
    b.e.setLevels({ music: 0 });
    const f2 = b.c.nodes.length;
    b.e.titleSting();
    expect(srcs(b.c, f2).length).toBeGreaterThan(0);
    expect(hasChord(b.c, f2)).toBe(false);

    const m = setup();
    m.e.setLevels({ muted: true });
    const f3 = m.c.nodes.length;
    m.e.titleSting();
    expect(m.c.nodes.length).toBe(f3);
  });

  it('is silent before any gesture (no context) and when not over the title', () => {
    const e = new AudioEngine();
    expect(() => e.titleSting()).not.toThrow();
    const plain = setup(false).c;
    const titled = setup(true).c;
    expect(srcs(titled).length - srcs(plain).length).toBeGreaterThan(8);
    expect(hasChord(plain)).toBe(false);
  });
});
