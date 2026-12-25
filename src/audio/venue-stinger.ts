/**
 * V13 venue stingers: a short synthesized sound for each room past the Grand Arena, played by the
 * arrival sequence as the name lands (Monorail: a train passing and a station chime; Vault: bolts and
 * glittering bells; Caldera: a rumble and ember crackle; Pinnacle: a brass fanfare). Built from oscillators
 * and noise at play time, so it adds no audio files. Every sound is under about 2.4 s and goes through
 * the effects bus, which already honours the player's mute and effects level.
 */
export const STINGER_VENUES = ['monorail-lounge', 'sapphire-vault', 'caldera-lounge', 'pinnacle-hall'] as const;
export const STINGER_SECONDS = 2.4;

export interface Voice {
  c: AudioContext;
  out: AudioNode;
  t0: number;
  noise: AudioBuffer;
}

export function noiseBuffer(c: AudioContext): AudioBuffer {
  const b = c.createBuffer(1, Math.floor(c.sampleRate * 1.4), c.sampleRate);
  const d = b.getChannelData(0);
  let s = 12345;
  for (let i = 0; i < d.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    d[i] = (s / 4294967296) * 2 - 1;
  }
  return b;
}

/** one pitched voice: attack, then an exponential decay; optional lowpass */
export function tone(v: Voice, freq: number, at: number, dur: number, type: OscillatorType, vol: number, o: { attack?: number; lp?: number; bend?: number; detune?: number } = {}): void {
  const { c, out, t0 } = v;
  const t = t0 + at;
  const osc = c.createOscillator();
  osc.type = type;
  // a partial above Nyquist (the top shimmer of a detuned stack) is clamped here, so the browser logs no range warning
  const top = c.sampleRate / 2 - 1;
  osc.frequency.setValueAtTime(Math.min(top, freq), t);
  if (o.bend) osc.frequency.exponentialRampToValueAtTime(Math.min(top, Math.max(20, freq * o.bend)), t + dur);
  if (o.detune) osc.detune.value = o.detune;
  const g = c.createGain();
  const a = o.attack ?? 0.01;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node: AudioNode = osc;
  if (o.lp) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = o.lp;
    osc.connect(f);
    node = f;
  }
  node.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** filtered noise: a sweep from f0 to f1 with a hump envelope (peak at `peak` of the way through) */
export function hiss(v: Voice, at: number, dur: number, vol: number, type: BiquadFilterType, f0: number, f1: number, peak = 0.5, q = 1): void {
  const { c, out, t0 } = v;
  const t = t0 + at;
  const src = c.createBufferSource();
  src.buffer = v.noise;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + dur * peak);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t);
  src.stop(t + dur + 0.05);
}

/** a struck bell: three inharmonic partials */
export function bell(v: Voice, freq: number, at: number, vol: number, len = 1.3): void {
  tone(v, freq, at, len, 'sine', vol, { attack: 0.004 });
  tone(v, freq * 2.76, at, len * 0.55, 'sine', vol * 0.4, { attack: 0.004 });
  tone(v, freq * 5.4, at, len * 0.3, 'sine', vol * 0.18, { attack: 0.004 });
}

const SCRIPTS: Record<string, (v: Voice) => void> = {
  // a train passes, then the station chime: three falling notes
  'monorail-lounge': (v) => {
    hiss(v, 0.05, 1.15, 0.2, 'bandpass', 260, 2600, 0.45, 0.9);
    hiss(v, 0.5, 0.9, 0.12, 'bandpass', 2600, 420, 0.4, 1.2);
    tone(v, 55, 0.1, 1.0, 'sine', 0.22, { attack: 0.25 });
    for (const [f, at] of [[784, 0.7], [659.3, 0.98], [523.3, 1.26]] as const) {
      tone(v, f, at, 1.05, 'triangle', 0.16, { attack: 0.008 });
      tone(v, f * 2, at, 0.6, 'sine', 0.05, { attack: 0.008 });
    }
  },
  // heavy bolts drawing back, then bright bells
  'sapphire-vault': (v) => {
    for (const [at, k] of [[0, 1], [0.2, 0.7], [0.4, 0.5]] as const) {
      tone(v, 120, at, 0.28, 'sine', 0.46 * k, { attack: 0.004, bend: 0.4 });
      hiss(v, at, 0.07, 0.3 * k, 'highpass', 1800, 2400, 0.1, 0.7);
    }
    tone(v, 70, 0.55, 0.9, 'sine', 0.2, { attack: 0.1, bend: 0.8 });
    bell(v, 1046.5, 0.8, 0.16);
    bell(v, 1568, 0.94, 0.14);
    bell(v, 2093, 1.08, 0.12);
    bell(v, 2637, 1.22, 0.1, 1.1);
  },
  // a low rumble with ember crackle
  'caldera-lounge': (v) => {
    tone(v, 46, 0, 2.0, 'sawtooth', 0.32, { attack: 0.5, lp: 150, detune: -6 });
    tone(v, 49, 0, 2.0, 'sawtooth', 0.26, { attack: 0.6, lp: 140, detune: 8 });
    tone(v, 110, 0.35, 1.7, 'sine', 0.1, { attack: 0.5 });
    tone(v, 164.8, 0.45, 1.6, 'sine', 0.07, { attack: 0.5 });
    hiss(v, 0, 1.8, 0.1, 'lowpass', 500, 120, 0.3, 0.7);
    let s = 7;
    for (let i = 0; i < 18; i++) {
      s = (Math.imul(s, 1103515245) + 12345) >>> 0;
      const at = 0.25 + ((s >>> 8) % 1500) / 1000;
      hiss(v, at, 0.02 + ((s >>> 4) % 25) / 1000, 0.08 + ((s >>> 12) % 10) / 100, 'highpass', 2600 + ((s >>> 16) % 2500), 5000, 0.2, 0.8);
    }
  },
  // a brass fanfare over a shimmer
  'pinnacle-hall': (v) => {
    const chord = (notes: number[], at: number, dur: number, vol: number) => {
      for (const f of notes) {
        tone(v, f, at, dur, 'sawtooth', vol, { attack: 0.05, lp: 1700 });
        tone(v, f * 1.004, at, dur, 'square', vol * 0.35, { attack: 0.06, lp: 1200 });
      }
    };
    chord([261.6, 329.6, 392], 0.05, 0.5, 0.06);
    chord([349.2, 440, 523.3], 0.5, 0.5, 0.06);
    chord([392, 523.3, 659.3, 784], 0.95, 1.4, 0.065);
    tone(v, 130.8, 0.95, 1.4, 'sine', 0.12, { attack: 0.06 });
    for (let i = 0; i < 6; i++) bell(v, 2093 * Math.pow(1.2599, i % 4), 1.1 + i * 0.09, 0.05, 0.9);
  },
};

/** play a venue's stinger; false when it has none */
export function playStinger(c: AudioContext, dest: AudioNode, id: string): boolean {
  const script = SCRIPTS[id];
  if (!script) return false;
  const g = c.createGain();
  g.gain.value = 0.9;
  g.connect(dest);
  script({ c, out: g, t0: c.currentTime + 0.02, noise: noiseBuffer(c) });
  return true;
}
