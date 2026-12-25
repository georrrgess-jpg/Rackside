/**
 * Rackside audio: one controller for music, effects and ambience.
 *
 * - Separate gain paths (music, effects, ambience) into a master gain and a gentle bus limiter.
 * - Starts only after a user gesture; if the browser withholds playback the game carries on.
 * - Music tracks carry a one-sample marker followed by 0.25 s of silence, then a seamless loop body.
 *   The marker is found after decode, so encoder padding never shifts the loop points.
 * - At most two music buffers stay decoded (the playing track and the one fading out).
 * - Context changes are idempotent: asking for the playing context does nothing; a newer request
 *   always wins over an older one still loading, so two tracks can never start at full volume.
 * - Effects use coarse intensity bins and voice caps so a break never stacks dozens of transients.
 * Nothing here feeds back into the simulation or rules: audio only listens to events.
 */
import MANIFEST from '../assets/audio/manifest.json';
import { playStinger, STINGER_SECONDS, noiseBuffer, type Voice } from './venue-stinger';
import { bedFor, bedNoise, startBed, titleSting, TITLE_STING_SECONDS, type Bed, type BedKind } from './ambience';
import { CUES, CUE_GAIN, Varier, prng, clamp01, clampPan, pocketGain, pocketCutoff, gullyDelay, rollGain, rollCentre, roomImpulse, ROLL_ON } from './synth';

const URLS = import.meta.glob('../assets/audio/**/*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
function urlOf(file: string): string | null {
  return URLS[`../assets/audio/${file}`] ?? null;
}

export interface TrackInfo {
  id: string;
  title: string;
  context: string;
  bpm: number;
  loopSeconds: number;
  markerSilence?: number;
  file: string;
  bytes?: number;
  lufs?: number;
  truePeak?: number;
}
interface SfxInfo {
  id: string;
  file: string;
  gain?: number;
}
const M = MANIFEST as unknown as { music: TrackInfo[]; sfx: SfxInfo[]; credits?: Record<string, string> };
export const TRACKS: TrackInfo[] = M.music ?? [];
export const AUDIO_CREDITS: Record<string, string> = M.credits ?? {};

export type MusicContext = 'menu' | 'academy' | 'cup' | 'ranked' | 'results' | 'silent' | { venue: string };

/** venue → table track, per the production brief */
const TABLE_TRACK: Record<string, string> = {
  neighborhood: 'chalk-lines',
  rooftop: 'chalk-lines',
  harbor: 'chalk-lines',
  championship: 'chalk-lines',
  'corner-diner': 'chalk-lines',
  'night-market': 'side-a-at-sunset',
  'skyline-arcade': 'side-a-at-sunset',
  rainline: 'side-a-at-sunset',
  glasshouse: 'side-a-at-sunset',
  'vinyl-room': 'side-a-at-sunset',
  'ember-theater': 'side-a-at-sunset',
  meridian: 'last-table-lit',
  'crown-room': 'last-table-lit',
  'aurora-club': 'last-table-lit',
};
export function trackFor(c: MusicContext): string | null {
  if (c === 'silent') return null;
  if (c === 'menu') return 'after-the-break';
  if (c === 'academy') return 'find-the-angle';
  if (c === 'cup') return 'on-the-hill';
  // the Ranked theme ships with V7; until its file exists the cup track carries ranked racks
  if (c === 'ranked') return TRACKS.some((t) => t.id === 'ranked-night') ? 'ranked-night' : 'on-the-hill';
  if (c === 'results') return null; // keep whatever is playing, ducked
  return TABLE_TRACK[c.venue] ?? 'chalk-lines';
}

interface Playing {
  id: string;
  src: AudioBufferSourceNode;
  gain: GainNode;
}

export interface Levels {
  music: number;
  sfx: number;
  ambience: number;
  muted: boolean;
}

export type AudioState = 'off' | 'blocked' | 'running' | 'suspended';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private mixTap: MediaStreamAudioDestinationNode | null = null;
  private musicBus: GainNode | null = null;
  /** V26 music tone (AUD-6): a lowpass and a small trim between the music bus and the duck */
  private musicLp: BiquadFilterNode | null = null;
  private toneBus: GainNode | null = null;
  private duckBus: GainNode | null = null;
  private fxBus: GainNode | null = null;
  private ambBus: GainNode | null = null;
  private levels: Levels = { music: 0.55, sfx: 0.8, ambience: 0.35, muted: false };
  private buffers = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private musicBuf = new Map<string, { buf: AudioBuffer; loopStart: number; loopEnd: number }>();
  private playing: Playing | null = null;
  private want: string | null = null;
  private token = 0;
  private context: MusicContext = 'menu';
  private preview: string | null = null;
  private hidden = false;
  private voices: { t: number; k: string }[] = [];
  private lastUi = 0;
  private noise: AudioBuffer | null = null;
  private ambStarted = false;
  /** V27 (AUD-7): the venue's ambience bed (rain, crowd, hum or wind) over the shared room tone */
  private bed: Bed | null = null;
  private wantBed: BedKind | null = null;
  private bedBufs: { white: AudioBuffer; drops: AudioBuffer } | null = null;
  private stung = false;
  /** listeners for the Now Playing sheet */
  onChange: (() => void) | null = null;
  failures: string[] = [];

  get state(): AudioState {
    if (!this.ctx) return 'off';
    if (this.ctx.state === 'running') return 'running';
    return this.hidden ? 'suspended' : 'blocked';
  }
  get nowPlaying(): TrackInfo | null {
    const id = this.preview ?? this.playing?.id ?? null;
    return TRACKS.find((t) => t.id === id) ?? null;
  }
  get previewing(): string | null {
    return this.preview;
  }

  /** call from a user gesture (pointerdown/keydown); safe to call repeatedly */
  private sessionArmed = false;
  private keepAlive: HTMLAudioElement | null = null;
  /** V22.2: share the audio session with other apps' music (the game's own music stays off while on) */
  private mix = true;
  /**
   * iOS plays Web Audio through the "ambient" session by default, which the ring/silent switch mutes.
   * Inside a user gesture: ask for the playback session (iOS 17+) and, on older iOS, start a silent
   * looping media element, which moves the page to the playback session as well.
   */
  private armSession(): void {
    if (this.sessionArmed) return;
    this.sessionArmed = true;
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      // 'ambient' mixes with Apple Music and other apps (and follows the silent switch); 'playback' takes the speaker over
      if (nav.audioSession) nav.audioSession.type = this.mix ? 'ambient' : 'playback';
    } catch {
      /* not supported */
    }
    // Web Audio alone already mixes (the default iOS session is ambient); a looping media element would stop other apps' music
    if (this.mix) return;
    const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (!ios) return;
    try {
      const a = document.createElement('audio');
      a.setAttribute('x-webkit-airplay', 'deny');
      a.preload = 'auto';
      a.loop = true;
      a.src = silentWav();
      a.volume = 0.01;
      void a.play().catch(() => undefined);
      this.keepAlive = a;
    } catch {
      /* the game still plays; sound may follow the silent switch */
    }
  }

  /** call from a user gesture (pointerdown/touchend/click/keydown); safe to call repeatedly */
  unlock(): void {
    this.armSession();
    if (this.ctx) {
      // 'suspended' or iOS 'interrupted' (calls, Siri, app switches): resume on the next gesture
      if (this.ctx.state !== 'running' && !this.hidden) {
        this.kick();
        void this.ctx.resume().then(() => this.onChange?.(), () => undefined);
        if (this.keepAlive?.paused) void this.keepAlive.play().catch(() => undefined);
      }
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const c = new AC({ latencyHint: 'interactive' });
      this.ctx = c;
      const limiter = c.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 4;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.12;
      this.master = c.createGain();
      this.limiter = limiter;
      this.master.connect(limiter).connect(c.destination);
      this.musicBus = c.createGain();
      this.duckBus = c.createGain();
      this.fxBus = c.createGain();
      this.ambBus = c.createGain();
      this.musicLp = c.createBiquadFilter();
      this.musicLp.type = 'lowpass';
      this.musicLp.frequency.value = 20000;
      this.musicLp.Q.value = 0.5;
      this.toneBus = c.createGain();
      this.musicBus.connect(this.musicLp).connect(this.toneBus).connect(this.duckBus).connect(this.master);
      this.fxBus.connect(this.master);
      this.ambBus.connect(this.master);
      this.applyLevels(true);
      c.onstatechange = () => this.onChange?.();
      this.kick();
      if (c.state !== 'running') void c.resume().catch(() => undefined);
      void this.loadEffects();
      this.startAmbience();
      this.setContext(this.context, true);
      // the first gesture usually lands on the title (Play, or a tap that skips to the end card): its sting
      if (typeof document !== 'undefined' && document.querySelector?.('.title-screen')) this.titleSting();
    } catch {
      this.ctx = null;
    }
  }

  /**
   * V19 match recording: a copy of the final mix (after master gain and limiter, so mute is respected) as a
   * MediaStream, or null when there is no running audio context. Pair with untapMix().
   */
  tapMix(): MediaStream | null {
    const c = this.ctx;
    if (!c || !this.limiter || c.state !== 'running' || typeof c.createMediaStreamDestination !== 'function') return null;
    try {
      this.untapMix();
      this.mixTap = c.createMediaStreamDestination();
      this.limiter.connect(this.mixTap);
      return this.mixTap.stream;
    } catch {
      this.mixTap = null;
      return null;
    }
  }
  untapMix(): void {
    try {
      if (this.mixTap && this.limiter) this.limiter.disconnect(this.mixTap);
    } catch {
      /* already disconnected */
    }
    this.mixTap = null;
  }

  /** a one-sample silent buffer started inside the gesture: the classic iOS Web Audio unlock */
  private kick(): void {
    const c = this.ctx;
    if (!c) return;
    try {
      const b = c.createBuffer(1, 1, c.sampleRate);
      const src = c.createBufferSource();
      src.buffer = b;
      src.connect(c.destination);
      src.start(0);
    } catch {
      /* ignore */
    }
  }

  /** share audio with other apps (true) or take the speaker over so the silent switch cannot mute the game (false) */
  setMix(on: boolean): void {
    if (this.mix === on) return;
    this.mix = on;
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = on ? 'ambient' : 'playback';
    } catch {
      /* not supported */
    }
    if (on) {
      this.keepAlive?.pause();
      this.keepAlive = null;
    } else if (this.sessionArmed) {
      // called from the settings tap, a user gesture: start the media-element route again
      // (before the first tap anywhere, unlock() arms the session itself)
      this.sessionArmed = false;
      this.armSession();
    }
    this.applyLevels(false);
    if (on) this.switchTo(null);
    else if (this.ctx) this.setContext(this.context, true);
    this.onChange?.();
  }

  setLevels(l: Partial<Levels>): void {
    this.levels = { ...this.levels, ...l };
    this.applyLevels(false);
    this.syncBed();
    if (this.ctx && !this.playing && !this.levels.muted && this.levels.music > 0) this.setContext(this.context, true);
  }

  private applyLevels(now: boolean): void {
    const c = this.ctx;
    if (!c) return;
    const set = (g: GainNode | null, v: number) => {
      if (!g) return;
      if (now) g.gain.value = v;
      else g.gain.setTargetAtTime(v, c.currentTime, 0.05);
    };
    const L = this.levels;
    set(this.master, L.muted ? 0 : 1);
    // perceptual curve: slider 0..1 → gain
    set(this.musicBus, this.mix && !this.preview ? 0 : Math.pow(L.music, 1.6) * 0.8);
    set(this.fxBus, Math.pow(L.sfx, 1.4));
    set(this.ambBus, Math.pow(L.ambience, 1.4) * 0.06);
  }

  /** background tab or app: suspend output and release the clock; resume when visible again */
  suspend(hidden: boolean): void {
    this.hidden = hidden;
    if (!this.ctx) return;
    if (hidden) {
      this.rollStop();
      void this.ctx.suspend();
      this.keepAlive?.pause();
    } else {
      void this.ctx.resume().then(() => this.onChange?.(), () => undefined);
      if (this.keepAlive && !this.levels.muted) void this.keepAlive.play().catch(() => undefined);
    }
  }

  // ------------------------------------------------------------ loading
  private fetchBuf(file: string): Promise<AudioBuffer | null> {
    const c = this.ctx;
    const url = urlOf(file);
    if (!c || !url) return Promise.resolve(null);
    const hit = this.buffers.get(file);
    if (hit) return Promise.resolve(hit);
    let p = this.loading.get(file);
    if (!p) {
      p = readBytes(url)
        .then((ab) => new Promise<AudioBuffer>((res, rej) => c.decodeAudioData(ab, res, rej)))
        .catch(() => {
          this.failures.push(file);
          return null;
        })
        .finally(() => this.loading.delete(file));
      this.loading.set(file, p);
    }
    return p;
  }

  private async loadEffects(): Promise<void> {
    await Promise.all(
      (M.sfx ?? []).map(async (s) => {
        const b = await this.fetchBuf(s.file);
        if (b) this.buffers.set(s.id, b);
      }),
    );
  }

  private async loadTrack(id: string): Promise<{ buf: AudioBuffer; loopStart: number; loopEnd: number } | null> {
    const hit = this.musicBuf.get(id);
    if (hit) return hit;
    const t = TRACKS.find((x) => x.id === id);
    if (!t) return null;
    const buf = await this.fetchBuf(t.file);
    if (!buf) return null;
    // find the marker impulse in the first 0.2 s (encoders add at most ~50 ms of leading padding);
    // the window must end before loop audio starts 0.25 s after the marker, or a loud first beat wins
    const d = buf.getChannelData(0);
    const lim = Math.min(d.length, Math.floor(buf.sampleRate * 0.2));
    let mi = 0;
    let mv = 0;
    for (let i = 0; i < lim; i++) {
      const a = Math.abs(d[i]);
      if (a > mv) {
        mv = a;
        mi = i;
      }
    }
    const loopStart = mi / buf.sampleRate + (t.markerSilence ?? 0.25);
    const loopEnd = Math.min(buf.duration, loopStart + t.loopSeconds);
    // seam repair: MP3 cannot code the jump out of the marker silence cleanly, so the first 1024 samples
    // of the loop body are replaced by the identical music from the post-roll (same audio, clean edge)
    const ls = Math.round(loopStart * buf.sampleRate);
    const le = Math.round(loopEnd * buf.sampleRate);
    if (le + 1024 <= buf.length) for (let ch = 0; ch < buf.numberOfChannels; ch++) buf.getChannelData(ch).copyWithin(ls, le, le + 1024);
    const entry = { buf, loopStart, loopEnd };
    this.musicBuf.set(id, entry);
    // keep at most two decoded tracks (the current one and the one we are moving to)
    for (const k of [...this.musicBuf.keys()]) if (this.musicBuf.size > 2 && k !== id && k !== this.playing?.id) this.musicBuf.delete(k);
    return entry;
  }

  // ------------------------------------------------------------ music
  /** route music for a game context; same track = no restart */
  setContext(c: MusicContext, force = false): void {
    this.context = c;
    // a venue match brings its bed; Results keeps the room it came from; every other screen has room tone only
    if (c !== 'results') {
      this.wantBed = typeof c === 'object' ? bedFor(c.venue) : null;
      this.syncBed();
    }
    if (c === 'results') {
      this.duck(true);
      return;
    }
    this.duck(false);
    if (this.preview) return; // the preview owns the music bus until it ends
    const id = trackFor(c);
    if (!force && id === this.want) return;
    this.want = id;
    this.switchTo(id);
  }

  private switchTo(id: string | null): void {
    const tok = ++this.token;
    if (!this.ctx) return;
    if (this.playing && this.playing.id === id) return;
    // V9: slow, overlapping crossfades between screens (old track out over 2.2 s, new one in over 2.6 s)
    this.fadeOut(id === null ? 1.2 : 2.2);
    if (!id || this.levels.muted || this.levels.music <= 0 || this.mix) {
      this.onChange?.();
      return;
    }
    void this.loadTrack(id).then((e) => {
      if (!e || tok !== this.token || !this.ctx) return;
      if (this.playing && this.playing.id === id) return;
      const c = this.ctx;
      const src = c.createBufferSource();
      src.buffer = e.buf;
      src.loop = true;
      src.loopStart = e.loopStart;
      src.loopEnd = e.loopEnd;
      const g = c.createGain();
      g.gain.value = 0;
      src.connect(g).connect(this.musicBus!);
      const at = c.currentTime + 0.05;
      src.start(at, e.loopStart);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(1, at + 2.6);
      this.playing = { id, src, gain: g };
      this.onChange?.();
    });
  }

  private fadeOut(sec: number): void {
    const p = this.playing;
    if (!p || !this.ctx) return;
    this.playing = null;
    const t = this.ctx.currentTime;
    p.gain.gain.cancelScheduledValues(t);
    p.gain.gain.setValueAtTime(p.gain.gain.value, t);
    p.gain.gain.linearRampToValueAtTime(0, t + sec);
    try {
      p.src.stop(t + sec + 0.05);
    } catch {
      /* already stopped */
    }
  }

  private duck(on: boolean): void {
    if (!this.ctx || !this.duckBus) return;
    this.duckBus.gain.setTargetAtTime(on ? 0.35 : 1, this.ctx.currentTime, 0.25);
  }

  /** Now Playing: audition a track; stopPreview returns to the screen's own music */
  startPreview(id: string): void {
    this.unlock();
    this.preview = id;
    this.want = null;
    this.applyLevels(false); // an audition is heard even while the game's own music is paused for other apps
    const tok = ++this.token;
    this.fadeOut(0.5);
    void this.loadTrack(id).then((e) => {
      if (!e || tok !== this.token || !this.ctx || this.preview !== id) return;
      const c = this.ctx;
      const src = c.createBufferSource();
      src.buffer = e.buf;
      src.loop = true;
      src.loopStart = e.loopStart;
      src.loopEnd = e.loopEnd;
      const g = c.createGain();
      g.gain.value = 0;
      src.connect(g).connect(this.musicBus!);
      const at = c.currentTime + 0.05;
      src.start(at, e.loopStart);
      g.gain.linearRampToValueAtTime(1, at + 0.6);
      this.playing = { id, src, gain: g };
      this.onChange?.();
    });
    this.onChange?.();
  }
  stopPreview(): void {
    if (!this.preview) return;
    this.preview = null;
    this.applyLevels(false);
    this.fadeOut(0.5);
    this.setContext(this.context, true);
  }

  // ------------------------------------------------------------ effects
  private play(id: string, gain = 1, rate = 1, cap = 8, o: PlayOpts = {}): void {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.levels.muted || this.levels.sfx <= 0) return;
    const b = this.buffers.get(id);
    if (!b) return;
    const now = c.currentTime;
    this.voices = this.voices.filter((v) => v.t > now);
    const fam = id.split('-')[0];
    if (this.voices.filter((v) => v.k === fam).length >= cap) return;
    if (this.voices.length >= 14) return;
    const src = c.createBufferSource();
    src.buffer = b;
    src.playbackRate.value = rate;
    const g = c.createGain();
    g.gain.value = gain * ((M.sfx.find((s) => s.id === id)?.gain ?? 1) as number);
    let node: AudioNode = src;
    if (o.lp && o.lp < 16000) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      f.Q.value = 0.5;
      src.connect(f);
      node = f;
    }
    node.connect(g);
    this.toFx(c, g, o.pan);
    if (o.send) g.connect(o.send);
    src.start(now + Math.max(0, o.jitter ?? 0));
    this.voices.push({ t: now + Math.min(0.25, b.duration / rate), k: fam });
    this.lastPlay = { id, rate };
  }
  /** connect a voice to the effects bus, through a stereo panner when it sits off centre */
  private toFx(c: AudioContext, g: AudioNode, pan?: number): void {
    const p = clampPan(pan);
    if (p !== 0 && typeof c.createStereoPanner === 'function') {
      const sp = c.createStereoPanner();
      sp.pan.value = p;
      g.connect(sp).connect(this.fxBus!);
    } else g.connect(this.fxBus!);
  }
  /** the last sample voice started (tests read it to check variation) */
  lastPlay: { id: string; rate: number } | null = null;
  /** V26 (AUD-3): variation from a private PRNG, never from gameplay randomness */
  private rnd = prng();
  private varier = new Varier(this.rnd);
  private vary(): number {
    return this.varier.rate();
  }
  /** recent ball-contact start times, so a break thins out instead of piling up */
  private ballTimes: number[] = [];

  strike(power: number): void {
    const id = power < 0.3 ? 'cue-soft' : power < 0.68 ? 'cue-medium' : 'cue-firm';
    // soft strokes stay soft (and a little duller); firm strokes play a touch lower for weight
    this.play(id, (0.62 + power * 0.38) * this.varier.gain(), this.vary() * (power > 0.85 ? 0.985 : 1), 2, { lp: power < 0.3 ? 5200 : undefined });
  }
  /** ball contact: impact speed in table units/s */
  ball(speed: number, pan?: number): void {
    const v = Math.min(1, speed / 1800);
    if (v < 0.025) return;
    const c = this.ctx;
    // a break fires many contacts at once: each extra contact inside 40 ms plays quieter,
    // and at most 4 ball voices sound together, so a full-power break never piles up
    const now = c ? c.currentTime : 0;
    this.ballTimes = this.ballTimes.filter((t) => now - t < 0.04);
    const crowd = 1 / (1 + 0.3 * this.ballTimes.length);
    this.ballTimes.push(now);
    const id = v < 0.16 ? 'ball-soft' : this.varier.pick('ball', v < 0.52 ? BALL_MED : BALL_HARD);
    // soft touches lose their top end, so a crawl never clicks like a slam
    this.play(id, Math.min(1, 0.38 + 0.8 * Math.pow(v, 0.8)) * crowd * this.varier.gain(), this.vary(), 4, {
      pan,
      jitter: this.varier.jitter(),
      lp: v < 0.16 ? 2600 + v * 18000 : undefined,
    });
  }
  cushion(speed: number, jaw = false, pan?: number): void {
    const v = Math.min(1, speed / 1600);
    if (v < 0.03) return;
    if (jaw) return this.play('jaw', (0.35 + v * 0.45) * this.varier.gain(), this.vary(), 2, { pan });
    const id = v < 0.22 ? 'cushion-light' : this.varier.pick('cushion', CUSHIONS);
    this.play(id, (0.3 + v * 0.6) * this.varier.gain(), this.vary(), 3, { pan, jitter: this.varier.jitter(), lp: v < 0.22 ? 3000 + v * 12000 : undefined });
  }
  /** `step`: V23 combo pitch, the n-th pot of one stroke (plus the shooter's run) plays a little higher, capped */
  /**
   * `step`: V23 combo pitch, the n-th pot of one stroke (plus the shooter's run) plays a little higher, capped.
   * V26 (AUD-4): `speed` (entry speed, table units/s) sets weight and brightness, `side` pockets sit ~6% higher,
   * the ball rumbles down the gully a moment later, and the 8 lands with a sub-boom in a short room reverb.
   */
  pocket(n = 1, first = true, step = 0, speed?: number, side?: boolean): void {
    const up = 1 + 0.045 * Math.min(6, Math.max(0, step));
    const sp = speed === undefined || !Number.isFinite(speed) ? null : speed;
    const weight = sp === null ? 1 : pocketGain(sp) / 0.9;
    const lp = sp === null ? undefined : pocketCutoff(sp);
    const hi = side ? 1.06 : 1;
    if (n === 8) {
      this.play('pocket-eight', Math.min(1, weight), hi, 2, { lp, send: this.reverbSend() });
      this.synth('eightBoom', 0, Math.min(1, 0.7 + 0.3 * weight));
    } else this.play(first ? 'pocket-drop' : 'pocket-short', (first ? 0.9 : 0.6) * weight, this.vary() * up * hi, 2, { lp });
    if (first || n === 8) this.synth('gully', gullyDelay(sp ?? POT_MID), 0.8);
  }
  /** V23: a rising chime for several balls in one stroke or a run (level 1..5); V26 synthesizes it, so 'unlock' means a real unlock */
  combo(level: number): void {
    if (this.gate('combo', 90)) this.synth('combo', level, 0.9 + 0.04 * Math.min(4, Math.max(0, level)));
  }
  tap(): void {
    this.ui('select');
  }
  ui(kind: 'select' | 'confirm' | 'back' | 'toggle'): void {
    const now = performance.now();
    if (now - this.lastUi < 60) return; // one sound per activation
    this.lastUi = now;
    this.play(`ui-${kind}`, kind === 'toggle' ? 0.8 : 0.7, 1, 1);
  }
  chime(): void {
    this.play('unlock', 0.75, 1, 1);
  }
  /** V13: a World Tour room's arrival stinger (synthesized; nothing plays when muted or effects are off) */
  stinger(venueId: string): void {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.levels.muted || this.levels.sfx <= 0 || !this.fxBus) return;
    if (!playStinger(c, this.fxBus, venueId)) return;
    if (!this.duckBus) return;
    const base = this.context === 'results' ? 0.35 : 1;
    const t = c.currentTime;
    this.duckBus.gain.cancelScheduledValues(t);
    this.duckBus.gain.setTargetAtTime(base * 0.5, t, 0.05);
    this.duckBus.gain.setTargetAtTime(base, t + STINGER_SECONDS * 0.8, 0.4);
  }
  /**
   * V24 countdown tick (synthesized, through the effects bus like every sound effect, so volume, mute and the shared
   * audio session all apply): a short woody clock knock for second `n`; the last three are a touch higher and firmer.
   */
  tick(n: number): void {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.levels.muted || this.levels.sfx <= 0 || !this.fxBus) return;
    const t = c.currentTime;
    const hot = n <= 3;
    const f = hot ? 1560 + (3 - n) * 90 : 1180;
    // the knock: a sine body that drops quickly in pitch
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.05);
    const g = c.createGain();
    const peak = hot ? 0.42 : 0.26;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (hot ? 0.11 : 0.08));
    o.connect(g).connect(this.fxBus);
    // the click on top: a band-passed burst of noise (the wood)
    const len = Math.floor(c.sampleRate * 0.025);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (((i * 7919) % 97) / 48.5 - 1) * (1 - i / len);
    const nz = c.createBufferSource();
    nz.buffer = buf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = hot ? 3200 : 2600;
    bp.Q.value = 3;
    const ng = c.createGain();
    ng.gain.value = hot ? 0.3 : 0.18;
    nz.connect(bp).connect(ng).connect(this.fxBus);
    o.start(t);
    o.stop(t + 0.14);
    nz.start(t);
  }
  /** V24 "Time!": a short, rounded two-tone buzzer (synthesized, effects bus), low enough to never sting */
  timeUp(): void {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.levels.muted || this.levels.sfx <= 0 || !this.fxBus) return;
    const t = c.currentTime;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.015);
    g.gain.setValueAtTime(0.3, t + 0.34);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
    lp.connect(g).connect(this.fxBus);
    for (const [f, type] of [[196, 'sawtooth'], [233, 'square']] as const) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * 0.94, t + 0.5);
      const og = c.createGain();
      og.gain.value = type === 'square' ? 0.35 : 0.5;
      o.connect(og).connect(lp);
      o.start(t);
      o.stop(t + 0.55);
    }
  }
  foul(): void {
    this.play('foul', 0.8, 1, 1);
  }
  invalid(): void {
    this.play('invalid', 0.6, 1, 1);
  }
  clock(): void {
    this.play('clock', 0.6, 1, 1);
  }
  outcome(kind: 'win' | 'loss' | 'unlock' | 'cup-title'): void {
    this.play(kind, kind === 'loss' ? 0.65 : 0.9, 1, 1);
    // dip the music under the stinger, then return to the screen's own level
    const c = this.ctx;
    const b = this.buffers.get(kind);
    if (!c || !b || !this.duckBus) return;
    const base = this.context === 'results' ? 0.35 : 1;
    const t = c.currentTime;
    this.duckBus.gain.cancelScheduledValues(t);
    this.duckBus.gain.setTargetAtTime(base * 0.45, t, 0.04);
    this.duckBus.gain.setTargetAtTime(base, t + b.duration * 0.85, 0.4);
  }

  // ------------------------------------------------------------ V26 synthesized cues
  private synthNoise: AudioBuffer | null = null;
  private gates = new Map<string, number>();
  /** true at most once per `ms` for a cue key (real time, so it works before the context runs) */
  private gate(key: string, ms: number): boolean {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const last = this.gates.get(key) ?? -1e9;
    if (now - last < ms) return false;
    this.gates.set(key, now);
    return true;
  }
  private fxOk(): AudioContext | null {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.levels.muted || this.levels.sfx <= 0 || !this.fxBus) return null;
    return c;
  }
  /** play one cue from the synth kit through the effects bus; false when sound is off */
  private synth(id: string, arg = 0, gain = 1, pan?: number): boolean {
    const c = this.fxOk();
    const cue = CUES[id];
    if (!c || !cue) return false;
    try {
      this.synthNoise ??= noiseBuffer(c);
      const g = c.createGain();
      g.gain.value = gain * (CUE_GAIN[id] ?? 1);
      this.toFx(c, g, pan);
      const v: Voice = { c, out: g, t0: c.currentTime + 0.005, noise: this.synthNoise };
      cue.play(v, arg, this.rnd);
      return true;
    } catch {
      return false;
    }
  }
  private reverb: { in: GainNode } | null = null;
  /** a short generated-impulse room for the 8-ball (built once, on first use) */
  private reverbSend(): AudioNode | null {
    const c = this.fxOk();
    if (!c || typeof c.createConvolver !== 'function') return null;
    if (this.reverb) return this.reverb.in;
    try {
      const inp = c.createGain();
      inp.gain.value = 0.32;
      const cv = c.createConvolver();
      cv.buffer = roomImpulse(c);
      inp.connect(cv).connect(this.fxBus!);
      this.reverb = { in: inp };
      return inp;
    } catch {
      return null;
    }
  }

  // roll (AUD-2): one looping noise voice through a bandpass; it only exists while balls roll
  private rollV: { src: AudioBufferSourceNode; bp: BiquadFilterNode; g: GainNode } | null = null;
  private rollOff = 0;
  private rollDog = 0;
  /** total rolling level 0..1 from the match loop; 0 (or 2 s with no report) fades it and frees the nodes within 250 ms */
  roll(level: number): void {
    const l = clamp01(level);
    const c = this.fxOk();
    if (!c) return this.rollStop();
    const t = c.currentTime;
    if (l < ROLL_ON) {
      if (!this.rollV) return;
      this.rollV.g.gain.setTargetAtTime(0, t, 0.06);
      if (!this.rollOff) this.rollOff = setTimeout(() => this.rollStop(), 250) as unknown as number;
      return;
    }
    if (this.rollOff) {
      clearTimeout(this.rollOff);
      this.rollOff = 0;
    }
    // a watchdog: if the caller stops reporting (it only reports changes), the voice still goes away
    clearTimeout(this.rollDog);
    this.rollDog = setTimeout(() => this.roll(0), 2000) as unknown as number;
    if (!this.rollV) {
      try {
        this.synthNoise ??= noiseBuffer(c);
        const src = c.createBufferSource();
        src.buffer = this.synthNoise;
        src.loop = true;
        const bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 0.7;
        bp.frequency.value = rollCentre(l);
        const g = c.createGain();
        g.gain.value = 0;
        src.connect(bp).connect(g).connect(this.fxBus!);
        src.start(t);
        this.rollV = { src, bp, g };
      } catch {
        return;
      }
    }
    this.rollV.g.gain.setTargetAtTime(rollGain(l), t, 0.06);
    this.rollV.bp.frequency.setTargetAtTime(rollCentre(l), t, 0.06);
  }
  private rollStop(): void {
    clearTimeout(this.rollOff);
    clearTimeout(this.rollDog);
    this.rollOff = 0;
    this.rollDog = 0;
    const r = this.rollV;
    if (!r) return;
    this.rollV = null;
    try {
      r.src.stop();
    } catch {
      /* not started */
    }
    for (const n of [r.src, r.bp, r.g]) {
      try {
        n.disconnect();
      } catch {
        /* already gone */
      }
    }
  }
  /** true while the roll voice holds nodes (tests) */
  get rolling(): boolean {
    return !!this.rollV;
  }

  /** the power pull (AUD-8): one tick per 10% (step 1..10), rising, brighter at full power, at most every 40 ms */
  ratchet(step: number): void {
    if (this.gate('ratchet', 40)) this.synth('ratchet', step, 1);
  }
  /** fine-aim wheel or arrow: a 2 ms woody click */
  detent(): void {
    if (this.gate('detent', 28)) this.synth('detent', 0, 1);
  }
  /** a tap snapped the aim onto a ball */
  aimLock(): void {
    if (this.gate('aimLock', 80)) this.synth('aimLock', 0, 1);
  }
  /** the break (AUD-4): a 70 Hz thump, a broadband crack and a scatter of micro-clicks, scaled by power 0..1 */
  breakHit(power: number): void {
    if (this.gate('breakHit', 200)) this.synth('breakHit', clamp01(power), 1);
  }
  /** the turn passes to the player */
  turn(): void {
    if (this.gate('turn', 250)) this.synth('turn', 0, 1);
  }
  /** shot praise: 1 nice, 2 great, 3 superb, 4 a run-out */
  praise(tier: 1 | 2 | 3 | 4): void {
    if (this.gate('praise', 150)) this.synth('praise', tier, 1);
  }
  /** the i-th coin of a flight lands (pitch rises, capped at 8) */
  coin(i: number): void {
    if (this.gate('coin', 30)) this.synth('coin', i, 1);
  }
  /** call on every count-up step; ticks are spaced about 60 ms apart however often it is called */
  tally(): void {
    if (this.gate('tally', 60)) this.synth('tally', 0, 1);
  }
  /** an XP bar fill of `ms` milliseconds */
  xpFill(ms: number): void {
    if (this.gate('xpFill', 200)) this.synth('xpFill', ms, 1);
  }
  levelUp(): void {
    if (this.gate('levelUp', 600)) this.synth('levelUp', 0, 1);
  }
  /** a new tier (major) or a division step inside one */
  rankUp(major: boolean): void {
    if (this.gate('rankUp', 600)) this.synth('rankUp', major ? 1 : 0, major ? 1 : 0.8);
  }
  placement(): void {
    if (this.gate('placement', 1000)) this.synth('placement', 0, 1);
  }
  chestOpen(): void {
    if (this.gate('chestOpen', 600)) this.synth('chestOpen', 0, 1);
  }
  equip(): void {
    if (this.gate('equip', 200)) this.synth('equip', 0, 1);
  }
  purchase(): void {
    if (this.gate('purchase', 400)) this.synth('purchase', 0, 1);
  }
  /** a sheet opens or closes */
  sheet(open: boolean): void {
    if (this.gate('sheet', 80)) this.synth('sheet', open ? 1 : 0, 1);
  }
  /**
   * The music's tone (AUD-6): 'pause' muffles it (~900 Hz), 'tense' closes it a little (~2.5 kHz) and dips it,
   * 'open' swells back to the full mix.
   */
  musicTone(mode: 'open' | 'pause' | 'tense'): void {
    const c = this.ctx;
    if (!c || !this.musicLp || !this.toneBus) return;
    const t = c.currentTime;
    const f = mode === 'pause' ? 900 : mode === 'tense' ? 2500 : 20000;
    const g = mode === 'tense' ? 0.82 : mode === 'pause' ? 0.9 : 1;
    this.musicMode = mode;
    this.musicLp.frequency.cancelScheduledValues(t);
    this.musicLp.frequency.setTargetAtTime(f, t, mode === 'open' ? 0.35 : 0.12);
    this.toneBus.gain.cancelScheduledValues(t);
    this.toneBus.gain.setTargetAtTime(g, t, mode === 'open' ? 0.4 : 0.15);
  }
  /** the current music tone (tests and the Now Playing sheet) */
  musicMode: 'open' | 'pause' | 'tense' = 'open';
  /** the music bus gain right now: 0 while the game's own music is off (shared audio or muted) */
  get musicGain(): number {
    return this.ctx && this.musicBus ? this.musicBus.gain.value * (this.levels.muted ? 0 : 1) : 0;
  }
  /** the music context the engine is routing (Playwright checks) */
  get musicContext(): MusicContext {
    return this.context;
  }
  /** whether the game's own music is paused for other apps */
  get mixing(): boolean {
    return this.mix;
  }

  // ------------------------------------------------------------ coach voice
  private voiceSrc: { src: AudioBufferSourceNode; g: GainNode } | null = null;
  private voiceOn = true;
  setVoice(on: boolean): void {
    this.voiceOn = on;
    if (!on) this.stopVoice();
  }
  /**
   * Play one coach line; a new line replaces the current one and music dips underneath.
   * V26: `onEnd` runs when the line finishes (or at once when nothing plays), so the coach can wait for it.
   */
  voice(id: string, onEnd?: () => void): void {
    const c = this.ctx;
    if (!c || !this.voiceOn || this.levels.muted) return void onEnd?.();
    const file = `vo/vo-${id}.mp3`;
    void this.fetchBuf(file).then((b) => {
      if (!b || !this.ctx || !this.voiceOn || this.levels.muted) return void onEnd?.();
      this.stopVoice();
      const src = c.createBufferSource();
      src.buffer = b;
      const g = c.createGain();
      // voice follows the effects level, with a floor so a low effects slider never makes Velvet inaudible
      g.gain.value = 0.9 * Math.max(0.55, Math.pow(this.levels.sfx, 0.7));
      src.connect(g).connect(this.master!);
      src.start();
      this.voiceSrc = { src, g };
      const base = this.context === 'results' ? 0.35 : 1;
      const t = c.currentTime;
      this.duckBus?.gain.cancelScheduledValues(t);
      this.duckBus?.gain.setTargetAtTime(base * 0.4, t, 0.08);
      this.duckBus?.gain.setTargetAtTime(base, t + b.duration, 0.5);
      src.onended = () => {
        if (this.voiceSrc?.src === src) this.voiceSrc = null;
        onEnd?.();
      };
    });
  }
  stopVoice(): void {
    const v = this.voiceSrc;
    if (!v || !this.ctx) return;
    this.voiceSrc = null;
    const t = this.ctx.currentTime;
    v.g.gain.setTargetAtTime(0, t, 0.05);
    try {
      v.src.stop(t + 0.2);
    } catch {
      /* already stopped */
    }
    this.duckBus?.gain.setTargetAtTime(this.context === 'results' ? 0.35 : 1, t + 0.1, 0.4);
  }

  // ------------------------------------------------------------ ambience
  /** start, swap or stop the venue bed to match the context, mute and the Ambience slider */
  private syncBed(): void {
    const c = this.ctx;
    if (!c || !this.ambBus) return;
    const want = this.levels.muted || this.levels.ambience <= 0 ? null : this.wantBed;
    if ((this.bed?.kind ?? null) === want) return;
    this.bed?.stop(1.6);
    this.bed = null;
    if (!want) return;
    this.bedBufs ??= bedNoise(c);
    this.bed = startBed(c, want, this.ambBus, this.bedBufs);
  }
  /** the current bed (tests and QA) */
  get ambienceBed(): BedKind | null {
    return this.bed?.kind ?? null;
  }

  /**
   * V27 (AUD-7) title sting, once per session: lamp hum, break crack and scatter on the effects bus; the warm chord
   * only when the game's own music may play (music above zero and not "keep my music playing"). The menu theme,
   * which starts at the same gesture, is dipped under it and rises as the chord fades.
   */
  titleSting(): void {
    const c = this.ctx;
    if (!c || this.stung || this.levels.muted || !this.fxBus || !this.master) return;
    this.stung = true;
    const L = this.levels;
    const chordOk = !this.mix && !this.preview && L.music > 0;
    if (L.sfx <= 0 && !chordOk) return;
    this.synthNoise ??= noiseBuffer(c);
    const t0 = c.currentTime + 0.02;
    let chord: GainNode | null = null;
    if (chordOk) {
      chord = c.createGain();
      chord.gain.value = Math.pow(L.music, 1.6) * 0.8 * 2.2;
      chord.connect(this.master);
    }
    titleSting({ c, out: this.fxBus, t0, noise: this.synthNoise }, chord);
    if (chord) {
      const g = chord;
      setTimeout(() => g.disconnect(), (TITLE_STING_SECONDS + 0.5) * 1000);
    }
    if (this.duckBus && this.context !== 'results') {
      this.duckBus.gain.cancelScheduledValues(t0);
      this.duckBus.gain.setTargetAtTime(0.3, t0, 0.04);
      this.duckBus.gain.setTargetAtTime(1, t0 + TITLE_STING_SECONDS * 0.7, 0.5);
    }
  }

  private startAmbience(): void {
    const c = this.ctx;
    if (!c || this.ambStarted) return;
    this.ambStarted = true;
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    let seed = 12345;
    let last = 0;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      last = last * 0.97 + ((seed / 0x7fffffff) * 2 - 1) * 0.03; // brown-ish room tone, no hiss
      d[i] = last * 6;
    }
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    src.connect(lp).connect(this.ambBus!);
    src.start();
  }

  /** fetch every audio file once so the offline worker caches it (hosted build) */
  warmCache(): Promise<number> {
    const files = [...TRACKS.map((t) => t.file), ...(M.sfx ?? []).map((s) => s.file), ...Object.keys(URLS).filter((k) => k.includes('/vo/')).map((k) => k.replace('../assets/audio/', ''))];
    let n = 0;
    return Promise.all(
      files.map((f) => {
        const u = urlOf(f);
        if (!u || u.startsWith('data:')) return Promise.resolve();
        return fetch(u)
          .then((r) => (r.ok ? (n++, r.arrayBuffer()) : null))
          .catch(() => null);
      }),
    ).then(() => n);
  }
}

interface PlayOpts {
  /** lowpass cutoff in Hz (soft hits, slow pots) */
  lp?: number;
  /** stereo position, -1..1 (clamped to ±0.5) */
  pan?: number;
  /** start delay in seconds (0–3 ms of human jitter) */
  jitter?: number;
  /** an extra send (the 8-ball's room) */
  send?: AudioNode | null;
}
const BALL_MED = ['ball-medium-a', 'ball-medium-b'] as const;
const BALL_HARD = ['ball-hard-a', 'ball-hard-b'] as const;
const CUSHIONS = ['cushion-a', 'cushion-b'] as const;
/** a typical pot speed, used when a caller passes none */
const POT_MID = 600;

export const audio = new AudioEngine();
/** backwards-compatible name used by the match controller */
export const sfx = audio;

/** bytes of an audio file: data URIs are decoded locally (no fetch, so a strict connect-src cannot block them) */
function readBytes(url: string): Promise<ArrayBuffer> {
  if (url.startsWith('data:')) {
    try {
      const comma = url.indexOf(',');
      const meta = url.slice(5, comma);
      const body = url.slice(comma + 1);
      if (meta.endsWith(';base64')) {
        const bin = atob(body);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return Promise.resolve(out.buffer);
      }
      return Promise.resolve(new TextEncoder().encode(decodeURIComponent(body)).buffer as ArrayBuffer);
    } catch (e) {
      return Promise.reject(e);
    }
  }
  return fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))));
}

/** a short silent 8 kHz mono WAV as a data URI (for the iOS playback-session keep-alive) */
function silentWav(): string {
  const n = 800;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const w = (o: number, t: string) => [...t].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + n, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true);
  v.setUint32(28, 8000, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  w(36, 'data');
  v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  let bin = '';
  const u = new Uint8Array(buf);
  for (let i = 0; i < u.length; i++) bin += String.fromCharCode(u[i]);
  return 'data:audio/wav;base64,' + btoa(bin);
}
