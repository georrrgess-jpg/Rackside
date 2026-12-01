/** Synthesized sound: no audio files, no network. Starts on the first user gesture. */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private amb: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  volume = 0.8;
  ambience = 0.35;
  private last = 0;
  private recent = 0;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 1;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      let seed = 12345;
      for (let i = 0; i < len; i++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        d[i] = (seed / 0x7fffffff) * 2 - 1;
      }
      this.startAmbience();
    } catch {
      this.ctx = null;
    }
  }

  setVolumes(sfx: number, ambience: number): void {
    this.volume = sfx;
    this.ambience = ambience;
    if (this.master) this.master.gain.value = sfx;
    if (this.amb && this.ctx) this.amb.gain.setTargetAtTime(ambience * 0.05, this.ctx.currentTime, 0.3);
  }

  suspend(on: boolean): void {
    if (!this.ctx) return;
    if (on) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  private startAmbience(): void {
    const c = this.ctx!;
    this.amb = c.createGain();
    this.amb.gain.value = this.ambience * 0.05;
    this.amb.connect(c.destination);
    // soft room tone: filtered noise plus a quiet low chord
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    src.connect(lp).connect(this.amb);
    src.start();
    for (const f of [110, 164.8, 220]) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const g = c.createGain();
      g.gain.value = 0.12;
      o.connect(g).connect(this.amb);
      o.start();
    }
  }

  /** limit bursts so a break does not stack hundreds of voices */
  private allow(): boolean {
    const now = performance.now();
    if (now - this.last > 40) this.recent = 0;
    this.last = now;
    return ++this.recent < 6;
  }

  private click(freq: number, gain: number, decay: number, noiseMix = 0.4): void {
    const c = this.ctx;
    if (!c || !this.master || !this.allow()) return;
    const t = c.currentTime;
    const g = c.createGain();
    g.gain.setValueAtTime(Math.min(1, gain), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    g.connect(this.master);
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + decay);
    o.connect(g);
    o.start(t);
    o.stop(t + decay + 0.02);
    if (noiseMix > 0 && this.noise) {
      const n = c.createBufferSource();
      n.buffer = this.noise;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq * 2.2;
      bp.Q.value = 1.2;
      const ng = c.createGain();
      ng.gain.setValueAtTime(gain * noiseMix, t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + decay * 0.5);
      n.connect(bp).connect(ng).connect(this.master);
      n.start(t, Math.random() * 0.5);
      n.stop(t + decay);
    }
  }

  ball(speed: number): void {
    const k = Math.min(1, speed / 1800);
    if (k < 0.02) return;
    this.click(1900 + k * 900, 0.12 + k * 0.55, 0.06 + k * 0.05, 0.6);
  }
  cushion(speed: number): void {
    const k = Math.min(1, speed / 1600);
    if (k < 0.03) return;
    this.click(180 + k * 120, 0.1 + k * 0.4, 0.12, 0.25);
  }
  pocket(): void {
    this.click(140, 0.5, 0.22, 0.5);
    setTimeout(() => this.click(95, 0.3, 0.25, 0.2), 60);
  }
  strike(power: number): void {
    this.click(900 + power * 600, 0.2 + power * 0.5, 0.07, 0.8);
  }
  tap(): void {
    this.click(1400, 0.08, 0.05, 0);
  }
  chime(): void {
    const c = this.ctx;
    if (!c) return;
    [0, 90, 180].forEach((d, i) => setTimeout(() => this.click([784, 988, 1319][i], 0.18, 0.35, 0), d));
  }
  foul(): void {
    this.click(220, 0.18, 0.25, 0);
  }
}

export const sfx = new Sfx();
