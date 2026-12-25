/**
 * V27 (AUD-7): per-venue ambience beds and the title sting. All procedural (oscillators, filtered noise),
 * so no audio files. Beds are a handful of looping nodes with audio-rate LFOs, no JS timers or rAF; they run
 * through the ambience bus (mute and the Ambience slider apply) and stop with the context on suspend.
 */
import { tone, hiss, type Voice } from './venue-stinger';

export type BedKind = 'rain' | 'crowd' | 'hum' | 'wind';

/** venue → bed. Rooms not listed keep only the shared room tone. */
const BEDS: Record<string, BedKind> = {
  rainline: 'rain',
  glasshouse: 'rain',
  'sunset-motel': 'rain',
  championship: 'crowd',
  'grand-arena': 'crowd',
  'pinnacle-hall': 'crowd',
  'ember-theater': 'crowd',
  'aurora-club': 'crowd',
  'rinkside-lounge': 'crowd',
  'night-market': 'crowd',
  'skyline-arcade': 'crowd',
  'bowling-annex': 'crowd',
  'arena-chalk': 'crowd',
  'arena-hustler': 'crowd',
  'arena-shark': 'crowd',
  'arena-phantom': 'crowd',
  'arena-legend': 'crowd',
  'arena-hidden': 'crowd',
  neighborhood: 'hum',
  'maple-rec': 'hum',
  'corner-diner': 'hum',
  brickworks: 'hum',
  'vinyl-room': 'hum',
  'crown-room': 'hum',
  'gilded-hotel': 'hum',
  'marble-gallery': 'hum',
  'lantern-library': 'hum',
  'clocktower-loft': 'hum',
  'cedar-lodge': 'hum',
  'sapphire-vault': 'hum',
  'caldera-lounge': 'hum',
  harbor: 'wind',
  rooftop: 'wind',
  'seabreak-ferry': 'wind',
  'lighthouse-keep': 'wind',
  observatory: 'wind',
  meridian: 'wind',
  'monorail-lounge': 'wind',
};
export const bedFor = (venue: string): BedKind | null => BEDS[venue] ?? null;
export const BED_VENUES = Object.keys(BEDS);

/** bed level before the ambience bus (that bus is pow(slider, 1.4) * 0.06), tuned so the default 35% sits near -39 dBFS
 *  RMS, about 10 dB under the music (measured with an OfflineAudioContext render) */
export const BED_GAIN: Record<BedKind, number> = { rain: 6, crowd: 10, hum: 14, wind: 7.5 };

/** white noise plus a sparse "drops" layer, from a private PRNG (never the gameplay RNG); built once per context */
export function bedNoise(c: BaseAudioContext): { white: AudioBuffer; drops: AudioBuffer } {
  const make = (sec: number) => c.createBuffer(1, Math.floor(c.sampleRate * sec), c.sampleRate);
  let s = 0x2f6b1d3;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  // lengths are not multiples of each other, so the two loops never line up audibly
  const white = make(3.7);
  const w = white.getChannelData(0);
  for (let i = 0; i < w.length; i++) w[i] = r() * 2 - 1;
  const drops = make(2.9);
  const d = drops.getChannelData(0);
  let env = 0;
  let sign = 1;
  for (let i = 0; i < d.length; i++) {
    if (r() < 22 / c.sampleRate) {
      env = 0.35 + r() * 0.65;
      sign = r() < 0.5 ? -1 : 1;
    }
    env *= 0.9965;
    d[i] = env * sign * (r() * 0.6 + 0.4);
  }
  return { white, drops };
}

export interface Bed {
  kind: BedKind;
  stop(fade: number): void;
}

/** start one bed into `dest`, fading in; stop() fades it out and releases every node */
export function startBed(c: BaseAudioContext, kind: BedKind, dest: AudioNode, n: { white: AudioBuffer; drops: AudioBuffer }, fadeIn = 2.5): Bed {
  const t = c.currentTime;
  const srcs: AudioScheduledSourceNode[] = [];
  const out = c.createGain();
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(BED_GAIN[kind], t + fadeIn);
  out.connect(dest);
  const loop = (buf: AudioBuffer, rate = 1, offset = 0): AudioBufferSourceNode => {
    const s = c.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.playbackRate.value = rate;
    s.start(t, offset);
    srcs.push(s);
    return s;
  };
  const filt = (type: BiquadFilterType, f: number, q = 0.7): BiquadFilterNode => {
    const b = c.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  };
  const gain = (v: number): GainNode => {
    const g = c.createGain();
    g.gain.value = v;
    return g;
  };
  /** a slow sine LFO added onto a param (audio-rate, so nothing runs on the main thread) */
  const lfo = (p: AudioParam, hz: number, depth: number): void => {
    const o = c.createOscillator();
    o.frequency.value = hz;
    o.connect(gain(depth)).connect(p);
    o.start(t);
    srcs.push(o);
  };
  if (kind === 'rain') {
    // hiss on the glass, a softer patter of drops, and a low roof rumble
    loop(n.white).connect(filt('highpass', 2600)).connect(filt('lowpass', 8500)).connect(gain(0.32)).connect(out);
    loop(n.drops, 1, 0.7).connect(filt('bandpass', 2400, 0.6)).connect(gain(0.5)).connect(out);
    loop(n.drops, 0.62, 1.9).connect(filt('bandpass', 1300, 0.8)).connect(gain(0.3)).connect(out);
    const rumble = gain(0.22);
    loop(n.white, 0.5, 1.1).connect(filt('lowpass', 380)).connect(rumble).connect(out);
    lfo(rumble.gain, 0.05, 0.08);
  } else if (kind === 'crowd') {
    // a distant murmur: noise through three vowel formants, each breathing at its own slow rate
    const src = loop(n.white, 0.9);
    const forms: [number, number, number, number][] = [
      [480, 4, 0.9, 0.13],
      [1150, 5, 0.6, 0.21],
      [2550, 6, 0.32, 0.34],
    ];
    for (const [f, q, v, hz] of forms) {
      const g = gain(v);
      src.connect(filt('bandpass', f, q)).connect(g).connect(out);
      lfo(g.gain, hz, v * 0.45);
    }
  } else if (kind === 'hum') {
    // a mains hum under the lamps, a fridge-like low bed and a faint air hiss
    const hum = gain(1);
    hum.connect(filt('lowpass', 700)).connect(out);
    const h = (f: number, v: number, type: OscillatorType = 'sine') => {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.connect(gain(v)).connect(hum);
      o.start(t);
      srcs.push(o);
    };
    h(120, 0.05);
    h(240, 0.018);
    h(360, 0.006, 'triangle');
    lfo(hum.gain, 0.09, 0.25);
    loop(n.white, 0.7, 0.4).connect(filt('lowpass', 520)).connect(gain(0.2)).connect(out);
    loop(n.white, 1, 2.2).connect(filt('highpass', 5200)).connect(gain(0.035)).connect(out);
  } else {
    // wind: a band of noise whose centre and level drift, plus a thinner whistle higher up
    const band = filt('bandpass', 420, 0.9);
    const g = gain(0.6);
    loop(n.white, 0.8).connect(band).connect(g).connect(out);
    lfo(band.frequency, 0.06, 220);
    lfo(g.gain, 0.09, 0.3);
    const hi = filt('bandpass', 1500, 3);
    const g2 = gain(0.1);
    loop(n.white, 1, 1.6).connect(hi).connect(g2).connect(out);
    lfo(hi.frequency, 0.045, 400);
    lfo(g2.gain, 0.11, 0.07);
  }
  let stopped = false;
  return {
    kind,
    stop(fade: number) {
      if (stopped) return;
      stopped = true;
      const now = c.currentTime;
      out.gain.cancelScheduledValues(now);
      out.gain.setValueAtTime(out.gain.value, now);
      out.gain.linearRampToValueAtTime(0, now + fade);
      for (const s of srcs) {
        try {
          s.stop(now + fade + 0.1);
        } catch {
          /* already stopped */
        }
      }
      setTimeout(() => out.disconnect(), (fade + 0.3) * 1000);
    },
  };
}

export const TITLE_STING_SECONDS = 1.9;

/**
 * The title sting (about 1.8 s): a lamp-hum swell with a filament tick, a crisp break crack and its scatter on
 * `fx` (the effects bus), then a warm felt-EP chord on `chord`, which the caller passes only when the game's
 * own music may sound (music level above zero and not in "keep my music playing" mode).
 */
export function titleSting(v: Voice, chord: AudioNode | null): void {
  // lamp hum swells in, the filament ticks as it catches
  tone(v, 60, 0, 1.35, 'sine', 0.14, { attack: 0.42 });
  tone(v, 120, 0.02, 1.25, 'sawtooth', 0.035, { attack: 0.38, lp: 420 });
  tone(v, 2350, 0.36, 0.07, 'sine', 0.04);
  // the break: a crack, its body, then the rack scattering
  hiss(v, 0.5, 0.1, 0.4, 'highpass', 3200, 1900, 0.06, 0.8);
  tone(v, 1850, 0.5, 0.06, 'triangle', 0.2, { bend: 0.55 });
  tone(v, 190, 0.5, 0.16, 'sine', 0.22, { bend: 0.6 });
  const clacks: [number, number, number][] = [
    [0.57, 3100, 0.12],
    [0.61, 2700, 0.1],
    [0.66, 3400, 0.08],
    [0.74, 2900, 0.06],
    [0.83, 3200, 0.045],
    [0.95, 2600, 0.03],
  ];
  for (const [at, f, vol] of clacks) tone(v, f, at, 0.035, 'sine', vol);
  if (!chord) return;
  // warm EP chord (Fmaj9 voicing), strummed: a sine body, a soft tine an octave up and a short bell on top
  const ch: Voice = { ...v, out: chord };
  const notes = [87.31, 174.61, 220, 261.63, 329.63, 392];
  notes.forEach((f, i) => {
    const at = 0.62 + i * 0.022;
    const vol = i === 0 ? 0.16 : 0.11;
    tone(ch, f, at, 1.25, 'sine', vol, { attack: 0.012, lp: 2400 });
    if (i > 0) tone(ch, f * 2, at, 0.7, 'triangle', vol * 0.22, { attack: 0.006, lp: 3200 });
    if (i > 1) tone(ch, f * 4, at, 0.22, 'sine', vol * 0.12, { attack: 0.003 });
  });
}
