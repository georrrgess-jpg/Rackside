/**
 * V26 synthesized cues: the reward and UI kit, the break layers and the pocket tail.
 *
 * - Built from the venue-stinger tone/hiss/bell helpers at play time, so they add no audio files.
 * - Every cue declares its length (CUES[id].len) and never schedules a node past it; tests check this.
 * - Randomness comes from a private PRNG, never the gameplay RNG, so audio can never shift a rack.
 * - The engine routes every cue through the effects bus, which honours mute and the effects level.
 */
import { tone, hiss, bell, type Voice } from './venue-stinger';

/** mulberry32: a tiny private PRNG for audio jitter and variant choice */
export function prng(seed = 0x5eed1e55): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);
/** stereo position of a table voice: callers pass -1..1 across the table; the mix keeps it within ±0.5 */
export const clampPan = (p?: number): number => (p === undefined || !Number.isFinite(p) ? 0 : Math.max(-0.5, Math.min(0.5, p)));

// ---------------------------------------------------------------- pure mappings (tested)
/** pocket entry speed (table units/s) that reads as a full, slammed pot */
export const POT_FULL = 1200;
export function pocketGain(speed: number): number {
  return 0.45 + 0.55 * clamp01(speed / POT_FULL);
}
/** a soft roll-in is dull, a slam is bright */
export function pocketCutoff(speed: number): number {
  return 1800 + 4200 * clamp01(speed / POT_FULL);
}
/** the ball reaches the gully sooner when it went in hard: 700 ms for a crawl, 350 ms for a slam */
export function gullyDelay(speed: number): number {
  return 0.7 - 0.35 * clamp01(speed / POT_FULL);
}
/** below this roll level the roll voice fades and stops */
export const ROLL_ON = 0.02;
export function rollGain(level: number): number {
  const l = clamp01(level);
  return l < ROLL_ON ? 0 : 0.2 * Math.pow(l, 0.75);
}
/** the rumble's band centre rises with speed: 160 Hz at a crawl up to 420 Hz flat out */
export function rollCentre(level: number): number {
  return 160 + 260 * clamp01(level);
}

/**
 * Table-hit variation (AUD-3): a random variant that never repeats back to back, ±3.5% pitch,
 * ±1.5 dB gain and 0–3 ms of start jitter.
 */
export class Varier {
  private last = new Map<string, string>();
  constructor(private rnd: () => number) {}
  pick(fam: string, ids: readonly string[]): string {
    if (ids.length < 2) return ids[0];
    let i = Math.floor(this.rnd() * ids.length) % ids.length;
    if (ids[i] === this.last.get(fam)) i = (i + 1 + (Math.floor(this.rnd() * (ids.length - 1)) % (ids.length - 1))) % ids.length;
    this.last.set(fam, ids[i]);
    return ids[i];
  }
  rate(): number {
    return 1 + (this.rnd() * 2 - 1) * 0.035;
  }
  gain(): number {
    return Math.pow(10, ((this.rnd() * 2 - 1) * 1.5) / 20);
  }
  jitter(): number {
    return this.rnd() * 0.003;
  }
}

// ---------------------------------------------------------------- the kit
/** a felt electric-piano note: a round sine body with a short bright tine */
function ep(v: Voice, f: number, at: number, dur: number, vol: number): void {
  tone(v, f, at, dur, 'sine', vol, { attack: 0.006 });
  tone(v, f * 2, at, Math.min(dur, 0.22), 'triangle', vol * 0.22, { attack: 0.003, lp: 3200 });
}
/** one coin tink: two bright partials and a tiny glint of noise */
function tink(v: Voice, f: number, at: number, vol: number): void {
  tone(v, f, at, 0.14, 'sine', vol, { attack: 0.002 });
  tone(v, f * 2.01, at, 0.07, 'sine', vol * 0.3, { attack: 0.002 });
  hiss(v, at, 0.012, vol * 0.25, 'highpass', 6000, 7000, 0.2, 0.7);
}
const coinFreq = (i: number): number => 1975.5 * Math.pow(2, (Math.min(8, Math.max(0, Math.floor(i))) * 2) / 12);

export interface Cue {
  /** seconds from the start until the last node has stopped */
  len: (arg: number) => number;
  play: (v: Voice, arg: number, rnd: () => number) => void;
}

const PRAISE: number[][] = [[659.3], [523.3, 784], [587.3, 784, 1046.5], [523.3, 659.3, 784, 1046.5]];
const COMBO = [784, 880, 1046.5, 1174.7, 1318.5, 1568, 1760];

export const CUES: Record<string, Cue> = {
  coin: { len: () => 0.2, play: (v, i) => tink(v, coinFreq(i), 0, 0.15) },
  tally: {
    len: () => 0.1,
    play: (v) => {
      tone(v, 1320, 0, 0.035, 'triangle', 0.07, { attack: 0.002 });
      hiss(v, 0, 0.02, 0.03, 'bandpass', 3000, 2800, 0.1, 2);
    },
  },
  xpFill: {
    len: (ms) => xpSec(ms) + 0.06,
    play: (v, ms) => {
      const d = xpSec(ms);
      hiss(v, 0, d, 0.06, 'bandpass', 700, 5200, 0.85, 3);
      tone(v, 440, 0, d, 'sine', 0.045, { attack: d * 0.7, bend: 2 });
      const n = Math.max(2, Math.round(d * 7));
      for (let i = 0; i < n; i++) tone(v, 1760 * Math.pow(2, i / n), (i / n) * (d - 0.09), 0.08, 'sine', 0.025 + 0.01 * (i / n), { attack: 0.002 });
    },
  },
  levelUp: {
    len: () => 1.6,
    play: (v) => {
      ep(v, 523.3, 0, 0.6, 0.13);
      ep(v, 659.3, 0.09, 0.6, 0.12);
      ep(v, 784, 0.18, 0.7, 0.12);
      tone(v, 130.8, 0.3, 0.8, 'sine', 0.12, { attack: 0.02 });
      bell(v, 1046.5, 0.3, 0.1, 1.2);
    },
  },
  rankUp: {
    len: (major) => (major ? 1.7 : 1.1),
    play: (v, major) => {
      const big = major > 0;
      const notes = big ? [261.6, 329.6, 392, 523.3] : [329.6, 392, 493.9];
      const dur = big ? 1.4 : 0.9;
      const vol = big ? 0.05 : 0.035;
      for (const f of notes) {
        tone(v, f, 0, dur, 'sawtooth', vol, { attack: big ? 0.28 : 0.18, lp: big ? 1700 : 1300 });
        tone(v, f * 1.004, 0, dur, 'square', vol * 0.3, { attack: big ? 0.3 : 0.2, lp: 1100 });
      }
      if (big) {
        tone(v, 65.4, 0, 1.2, 'sine', 0.16, { attack: 0.2 });
        bell(v, 1568, 0.45, 0.09, 1.1);
      } else bell(v, 1318.5, 0.3, 0.06, 0.7);
    },
  },
  placement: {
    len: () => 1.95,
    play: (v) => {
      // the drumroll: 18 snare taps that speed up and swell
      for (let i = 0; i < 18; i++) {
        const at = 0.85 * Math.pow(i / 18, 0.8);
        const k = 0.35 + 0.65 * (i / 17);
        hiss(v, at, 0.05, 0.11 * k, 'bandpass', 1900, 1300, 0.15, 0.9);
        tone(v, 190, at, 0.05, 'triangle', 0.04 * k, { attack: 0.002 });
      }
      // the hit
      tone(v, 62, 0.95, 0.5, 'sine', 0.42, { attack: 0.004, bend: 0.5 });
      hiss(v, 0.95, 0.9, 0.13, 'highpass', 4200, 2600, 0.05, 0.7);
      for (const f of [392, 523.3, 659.3]) tone(v, f, 0.95, 0.9, 'triangle', 0.06, { attack: 0.006 });
    },
  },
  chestOpen: {
    len: () => 1.3,
    play: (v) => {
      tone(v, 95, 0, 0.25, 'sine', 0.4, { attack: 0.004, bend: 0.55 });
      hiss(v, 0, 0.03, 0.12, 'bandpass', 2200, 1800, 0.1, 3);
      hiss(v, 0.04, 0.25, 0.05, 'bandpass', 600, 1400, 0.5, 2);
      [2093, 2349, 2637, 3136, 3520].forEach((f, i) => bell(v, f, 0.22 + 0.07 * i, 0.05, 0.7));
    },
  },
  equip: {
    len: () => 0.75,
    play: (v) => {
      tone(v, 140, 0, 0.14, 'sine', 0.32, { attack: 0.003, bend: 0.5 });
      hiss(v, 0, 0.06, 0.14, 'lowpass', 1600, 500, 0.1, 0.8);
      bell(v, 2637, 0.07, 0.07, 0.6);
      tone(v, 3520, 0.12, 0.4, 'sine', 0.035, { attack: 0.004 });
    },
  },
  purchase: {
    len: () => 1.28,
    play: (v) => {
      for (let i = 0; i < 6; i++) tink(v, coinFreq(i), i * 0.05, 0.11 - i * 0.008);
      tone(v, 110, 0.28, 0.12, 'sine', 0.2, { attack: 0.003, bend: 0.6 });
      bell(v, 1568, 0.3, 0.12, 0.9);
      bell(v, 2093, 0.38, 0.08, 0.8);
    },
  },
  sheet: {
    len: () => 0.18,
    play: (v, open) => {
      const up = open > 0;
      hiss(v, 0, 0.12, 0.05, 'bandpass', up ? 500 : 2200, up ? 2200 : 500, 0.5, 0.9);
    },
  },
  praise: {
    len: (tier) => [0.6, 0.7, 1.25, 1.3][praiseIx(tier)],
    play: (v, tier) => {
      const ix = praiseIx(tier);
      const notes = PRAISE[ix];
      const gap = ix === 3 ? 0.075 : 0.085;
      notes.forEach((f, i) => ep(v, f, i * gap, 0.5, 0.11 - i * 0.008));
      if (ix >= 2) bell(v, notes[notes.length - 1] * 2, notes.length * gap, 0.05, 0.9);
    },
  },
  combo: {
    len: () => 0.75,
    play: (v, level) => {
      const k = Math.min(COMBO.length - 3, Math.max(0, Math.floor(level)));
      ep(v, COMBO[k], 0, 0.45, 0.09);
      ep(v, COMBO[k + 2], 0.07, 0.6, 0.08);
    },
  },
  turn: {
    len: () => 0.3,
    play: (v) => {
      tone(v, 880, 0, 0.12, 'sine', 0.06, { attack: 0.004 });
      tone(v, 1174.7, 0.07, 0.16, 'sine', 0.05, { attack: 0.004 });
    },
  },
  ratchet: {
    len: () => 0.14,
    play: (v, step) => {
      const s = Math.min(10, Math.max(0, Math.round(step)));
      const f = 700 * Math.pow(2, s / 14);
      tone(v, f, 0, 0.025, 'triangle', 0.05 + 0.004 * s, { attack: 0.001 });
      hiss(v, 0, 0.012, 0.045, 'bandpass', 2400 + s * 150, 2000, 0.1, 4);
      if (s >= 10) tone(v, f * 2, 0, 0.08, 'sine', 0.05, { attack: 0.002 });
    },
  },
  detent: {
    len: () => 0.07,
    play: (v) => {
      hiss(v, 0, 0.004, 0.05, 'bandpass', 1900, 1500, 0.1, 5);
      tone(v, 1250, 0, 0.012, 'sine', 0.035, { attack: 0.0008 });
    },
  },
  aimLock: {
    len: () => 0.18,
    play: (v) => {
      tone(v, 1046.5, 0, 0.05, 'triangle', 0.06, { attack: 0.001, bend: 0.7 });
      tone(v, 1568, 0.035, 0.09, 'sine', 0.045, { attack: 0.002 });
      hiss(v, 0, 0.01, 0.05, 'bandpass', 3000, 2600, 0.1, 3);
    },
  },
  breakHit: {
    len: () => 0.23,
    play: (v, power, rnd) => {
      const p = clamp01(power);
      tone(v, 70, 0, 0.12, 'sine', 0.18 + 0.5 * p, { attack: 0.003, bend: 0.6 });
      hiss(v, 0, 0.04, 0.1 + 0.32 * p, 'highpass', 900, 3000, 0.05, 0.6);
      const n = 10 + Math.floor(rnd() * 5);
      for (let i = 0; i < n; i++) {
        const at = 0.01 + rnd() * 0.15;
        hiss(v, at, 0.006 + rnd() * 0.006, (0.05 + 0.1 * p) * (0.5 + rnd() * 0.5), 'bandpass', 2000 + rnd() * 3000, 2500, 0.1, 4);
      }
    },
  },
  gully: {
    // arg: the delay in seconds (gullyDelay); the rumble lasts about half a second after it
    len: (d) => Math.max(0, d) + 0.56,
    play: (v, d) => {
      const at = Math.max(0, d);
      hiss(v, at, 0.45, 0.07, 'lowpass', 320, 140, 0.3, 0.7);
      for (let i = 0; i < 3; i++) tone(v, 190 - i * 22, at + 0.05 + 0.11 * i, 0.06, 'sine', 0.05 - i * 0.012, { attack: 0.003, bend: 0.7 });
    },
  },
  eightBoom: {
    len: () => 0.52,
    play: (v) => {
      tone(v, 48, 0, 0.45, 'sine', 0.45, { attack: 0.005, bend: 0.7 });
      tone(v, 96, 0, 0.18, 'sine', 0.12, { attack: 0.004, bend: 0.6 });
    },
  },
};
/**
 * Output trims, measured against the shipped samples (unlock and win sit near -23 dB RMS, ui-select near -27):
 * reward cues land close to the unlock chime, UI ticks stay a few dB under the menu clicks.
 */
export const CUE_GAIN: Record<string, number> = {
  coin: 1.4,
  tally: 1.6,
  xpFill: 1.5,
  levelUp: 1.8,
  rankUp: 1.8,
  placement: 1.5,
  chestOpen: 1.7,
  equip: 1.6,
  purchase: 1.7,
  sheet: 3,
  praise: 1.6,
  combo: 1.6,
  turn: 1.5,
  ratchet: 1.4,
  detent: 2,
  aimLock: 1.6,
  gully: 1.3,
};
function xpSec(ms: number): number {
  return Math.min(2.5, Math.max(0.2, (Number.isFinite(ms) ? ms : 600) / 1000));
}
function praiseIx(tier: number): number {
  return Math.min(3, Math.max(0, Math.round(tier) - 1));
}

/** a short generated room impulse (stereo, decaying noise) for the 8-ball's reverb */
export function roomImpulse(c: BaseAudioContext, sec = 0.7, seed = 0x8b411): AudioBuffer {
  const n = Math.max(1, Math.floor(c.sampleRate * sec));
  const b = c.createBuffer(2, n, c.sampleRate);
  const r = prng(seed);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < n; i++) d[i] = (r() * 2 - 1) * Math.pow(1 - i / n, 3);
  }
  return b;
}
