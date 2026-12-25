/**
 * Start-up title: a short cinematic intro, about 7.5 s to the title card. Any tap skips to the card.
 *
 * Storyboard
 *   0.0–2.9  Street. Fade up from black on the corner pool hall across a rainy street at night. A slow
 *            filmic push toward the lit window with the table inside; rain in two depths, ripples in the
 *            puddles, a passing car's headlight sweeping the wet street, window light breathing.
 *   2.4–3.5  Through the window. The push accelerates into the window, the frame softens (a pre-blurred
 *            copy cross-fades in) under a warm light bloom, and opens inside, still soft, on the dark room.
 *   3.4–4.0  The brass lamp flickers on over the table: the room lights up, dust drifts in the cone.
 *   4.0–6.0  A real rack on the felt, drawn with the game's own ball painter in the table's perspective.
 *            The cue draws back and strikes; the break is the real physics engine (seeded, precomputed at
 *            start) projected through a homography fitted to the felt in the art, with a beat of slow
 *            motion at impact. A ball drops in the near corner with a pulse of light.
 *   6.0–7.4  Title. Letterbox bars retract, the camera eases back, the RACKSIDE wordmark resolves out of
 *            a blur with a metallic light sweep, the tagline and the Play button follow.
 *   idle     The camera drifts, the lamp breathes and dust floats, all on the compositor (no JS loop).
 *
 * Technique: two image "shots" (portrait or wide art, chosen by aspect ratio) moved by one camera (a
 * cover-fit transform per frame, focal points in image pixels). Table, ripples and rain are small
 * canvases; table and ripple canvases live inside their shot so the compositor scales them with the
 * camera and they only redraw when something on them moves. One rAF loop, stopped once the break
 * settles; it never runs while the card idles. Reduced motion shows the finished card with an unbroken
 * rack and no movement. The Play tap is the user gesture that unlocks audio (no sound before it).
 */
import { softFocus } from './fx';
import './title.css';
import { art } from '../art';
import { icon } from './icons';
import { BallPainter } from '../render/balls';
import { rack, newSim, step, applyStrike, strikeVec } from '../core/physics';
import { PHY, POCKETS } from '../core/table';

/** pre-rendered films of this same sequence (scripts/record-title.mjs), played on phones instead of the
 *  live renderer: one hardware-decoded layer instead of rain, ripple, table and light layers per frame */
const FILMS = import.meta.glob('../assets/film/*.mp4', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const film = (key: 'tall' | 'wide'): string => FILMS[`../assets/film/title_${key}.mp4`] ?? '';
/** the film's aspect (width / height) per art set; a screen far from it gets the live renderer instead */
const FILM_ASPECT = { tall: 390 / 844, wide: 844 / 390 };
/** the recorder drives the live renderer on a fake clock */
const RECORDING = typeof location !== 'undefined' && location.hash === '#record-title';

export interface TitleOpts {
  reduced: boolean;
  name: string;
  level: number;
  isNew: boolean;
  /** called inside the Play gesture, before the fade-out starts */
  onPlay: () => void;
  /** V26 (MOT-07): called once the title is ~40% faded, so the menu below can play its entrance */
  onReveal?: () => void;
}

type Pt = [number, number];
/** a camera framing: image point (fx, fy) placed at screen fraction (ax, ay), zoom over cover-fit */
interface Frame {
  z: number;
  fx: number;
  fy: number;
  ax: number;
  ay: number;
}
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface ArtSet {
  key: 'tall' | 'wide';
  street: string;
  lamp: string;
  w: number;
  h: number;
  /** felt corners for table (0,0) (W,0) (W,H) (0,H), cushion noses, image px */
  quad: Pt[];
  /** lamp bulb (centre of the shade's rim) and the rim's half width */
  bulb: Pt;
  rim: number;
  /** where the lamp light falls on the felt (shadows point away from it) */
  pool: Pt;
  /** canvas region for the table, cue and balls */
  table: Rect;
  /** lit windows on the street, and the wet street below y */
  windows: Rect[];
  wet: number;
  streetA: Frame;
  streetB: Frame;
  streetC: Frame;
  lampA: Frame;
  lampB: Frame;
  /** final framing for the title card */
  end: Frame;
}

const SETS: Record<'tall' | 'wide', ArtSet> = {
  tall: {
    key: 'tall',
    street: 'title_street',
    lamp: 'title_lamp',
    w: 720,
    h: 1286,
    quad: [
      [126, 495],
      [684, 517],
      [392, 815],
      [-247, 725],
    ],
    bulb: [400, 252],
    rim: 128,
    pool: [420, 610],
    table: { x: 0, y: 440, w: 720, h: 470 },
    windows: [
      { x: 488, y: 606, w: 232, h: 290 },
      { x: 148, y: 640, w: 142, h: 220 },
      { x: 330, y: 640, w: 110, h: 290 },
    ],
    wet: 950,
    streetA: { z: 1.04, fx: 360, fy: 640, ax: 0.5, ay: 0.5 },
    streetB: { z: 1.72, fx: 590, fy: 760, ax: 0.5, ay: 0.52 },
    streetC: { z: 3.5, fx: 612, fy: 812, ax: 0.5, ay: 0.5 },
    lampA: { z: 1.14, fx: 330, fy: 610, ax: 0.5, ay: 0.5 },
    lampB: { z: 1.16, fx: 315, fy: 650, ax: 0.5, ay: 0.56 },
    end: { z: 1, fx: 400, fy: 643, ax: 0.5, ay: 0.5 },
  },
  wide: {
    key: 'wide',
    street: 'title_street_wide',
    lamp: 'title_lamp_wide',
    w: 1280,
    h: 716,
    quad: [
      [522, 336],
      [1076, 350],
      [933, 458],
      [207, 380],
    ],
    bulb: [648, 166],
    rim: 112,
    pool: [650, 372],
    table: { x: 140, y: 300, w: 1000, h: 180 },
    windows: [
      { x: 398, y: 358, w: 484, h: 200 },
      { x: 200, y: 388, w: 96, h: 182 },
      { x: 1008, y: 380, w: 92, h: 160 },
    ],
    wet: 585,
    streetA: { z: 1.03, fx: 640, fy: 400, ax: 0.5, ay: 0.5 },
    streetB: { z: 1.7, fx: 760, fy: 470, ax: 0.5, ay: 0.5 },
    streetC: { z: 3.7, fx: 785, fy: 508, ax: 0.5, ay: 0.5 },
    lampA: { z: 1.04, fx: 650, fy: 270, ax: 0.5, ay: 0.5 },
    lampB: { z: 1.95, fx: 712, fy: 384, ax: 0.5, ay: 0.58 },
    end: { z: 1.18, fx: 640, fy: 360, ax: 0.66, ay: 0.6 },
  },
};

// ---------------------------------------------------------------- timeline (seconds from the first frame)
const T = {
  dive: 2.35, // the push starts to accelerate into the window
  cut: 2.95, // street → interior, under the bloom
  lampOn: 3.45, // the lamp flickers on
  draw: 4.05, // cue draws back
  hit: 4.9, // cue tip meets the cue ball: the break starts
  reveal: 6.0, // title begins
  done: 7.4, // title card is up
};

// ---------------------------------------------------------------- small maths
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (k: number) => k * k * (3 - 2 * k);
const easeIO = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeOut = (k: number) => 1 - Math.pow(1 - k, 3);
const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a), 0, 1);
/** piecewise-linear track through [t, v] keys */
function track(t: number, keys: [number, number][]): number {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
  }
  return keys[keys.length - 1][1];
}
function mixFrame(a: Frame, b: Frame, k: number): Frame {
  return { z: Math.exp(lerp(Math.log(a.z), Math.log(b.z), k)), fx: lerp(a.fx, b.fx, k), fy: lerp(a.fy, b.fy, k), ax: lerp(a.ax, b.ax, k), ay: lerp(a.ay, b.ay, k) };
}

interface Cam {
  s: number;
  tx: number;
  ty: number;
}
/** cover-fit an iw×ih image into the viewport with a framing, never showing past its edges */
function camOf(W: number, H: number, iw: number, ih: number, f: Frame): Cam {
  const s = Math.max(W / iw, H / ih) * f.z;
  const tx = clamp(f.ax * W - f.fx * s, W - iw * s, 0);
  const ty = clamp(f.ay * H - f.fy * s, H - ih * s, 0);
  return { s, tx, ty };
}
const camCss = (c: Cam) => `translate3d(${c.tx.toFixed(2)}px,${c.ty.toFixed(2)}px,0) scale(${c.s.toFixed(5)})`;

/** homography taking table coordinates to image pixels, from the four felt corners */
function homography(dst: Pt[]): number[] {
  const src: Pt[] = [
    [0, 0],
    [PHY.W, 0],
    [PHY.W, PHY.H],
    [0, PHY.H],
  ];
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  return [...b.map((v, i) => v / A[i][i]), 1];
}
function proj(h: number[], x: number, y: number): Pt {
  const w = h[6] * x + h[7] * y + 1;
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
}
/** image pixels per table unit around a table point */
function scaleAt(h: number[], x: number, y: number): number {
  const p = proj(h, x, y);
  const a = proj(h, x + 1, y);
  const c = proj(h, x, y + 1);
  return Math.sqrt(Math.abs((a[0] - p[0]) * (c[1] - p[1]) - (a[1] - p[1]) * (c[0] - p[0])));
}

// ---------------------------------------------------------------- the break, recorded from the real engine
interface BreakRec {
  /** x, y per ball per step (index = ball number) */
  pos: Float32Array;
  on: Uint8Array;
  steps: number;
  dir: Pt;
  pots: { n: number; pocket: number; time: number }[];
}
const SEED = 385;
/** balls drawn a touch larger than true scale to match the art's generous table proportions */
const BALL_LOOK = 1.1;
function recordBreak(): BreakRec {
  const B = rack(SEED);
  // the cue ball sits a little up-table of the head string so the strike plays in frame
  B[0].x = 380;
  B[0].y += 6;
  const ang = Math.atan2(PHY.H / 2 - 2 - B[0].y, PHY.W * 0.75 - B[0].x);
  applyStrike(B, strikeVec({ ang, pow: 0.9, a: 0, b: -0.1 }));
  const sim = newSim(B);
  const pos: number[] = [];
  const on: number[] = [];
  const keep = () => {
    for (let n = 0; n < 16; n++) {
      pos.push(B[n].x, B[n].y);
      on.push(B[n].on ? 1 : 0);
    }
  };
  keep();
  let guard = 0;
  while (step(sim) && guard++ < 1500) keep();
  keep();
  const pots = sim.events.filter((e) => e.t === 'pk').map((e) => ({ n: e.a, pocket: (e as { p: number }).p, time: e.time }));
  return { pos: Float32Array.from(pos), on: Uint8Array.from(on), steps: on.length / 16, dir: [Math.cos(ang), Math.sin(ang)], pots };
}

/** sim time advanced by real time: real speed, then a beat of slow motion as the cue ball meets the rack */
function simRate(st: number): number {
  if (st < 0.115) return 1;
  if (st < 0.26) return 0.36;
  return lerp(0.36, 1, smooth(clamp((st - 0.26) / 0.5, 0, 1)));
}

// ---------------------------------------------------------------- the title
export class Title {
  private el: HTMLElement;
  private opts: TitleOpts;
  private reduced: boolean;
  private set: ArtSet;
  private hom: number[];
  private imgs: Partial<Record<string, HTMLImageElement>> = {};
  private raf = 0;
  private timers: number[] = [];
  private anims: Animation[] = [];
  private idle: Animation[] = [];
  private done = false;
  private leaving = false;
  /** the pre-rendered film while it is in use, and its object URL (revoked on teardown) */
  private film: HTMLVideoElement | null = null;
  private filmUrl = '';
  private filmRaf = 0;
  private settled = false;
  private t = 0;
  private last = 0;
  private W = 0;
  private H = 0;
  private dpr = 1;
  // parts
  private street: HTMLElement;
  private lamp: HTMLElement;
  private streetSoft: HTMLCanvasElement;
  private lampSoft: HTMLCanvasElement;
  private dark: HTMLElement;
  private glow: HTMLElement;
  private bloom: HTMLElement;
  private black: HTMLElement;
  private rainCv: HTMLCanvasElement;
  private rippleCv: HTMLCanvasElement;
  private tableCv: HTMLCanvasElement;
  private sweep: HTMLElement;
  private pulse: HTMLElement;
  // table state
  private brk: BreakRec | null = null;
  private painter: BallPainter | null = null;
  private simT = 0;
  private potsShown = 0;
  private prevPos = new Float32Array(32);
  private tableK = 1;
  private tableDirty = true;
  private cueGap = 34;
  private cueAlpha = 1;
  // weather
  private drops: { x: number; y: number; l: number; v: number; z: number }[] = [];
  private ripples: { x: number; y: number; t: number; m: number }[] = [];

  constructor(host: HTMLElement, opts: TitleOpts) {
    this.opts = opts;
    this.reduced = opts.reduced || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.set = this.pickSet();
    this.hom = homography(this.set.quad);
    const el = document.createElement('div');
    el.className = `title-screen ${this.set.key}${this.reduced ? ' static' : ''}`;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Rackside: Pool, after dark');
    const letters = 'RACKSIDE'
      .split('')
      .map((ch, i) => `<span style="--i:${i}">${ch}</span>`)
      .join('');
    const sub = opts.isNew ? 'New here? Velvet will show you the ropes.' : `Welcome back${opts.name ? `, ${escapeHtml(opts.name)}` : ''} · Level ${opts.level}`;
    el.innerHTML = `
      <div class="ts-shot ts-street" aria-hidden="true">
        <canvas class="ts-soft"></canvas>
        <i class="ts-win"></i><i class="ts-win"></i><i class="ts-win"></i>
        <div class="ts-wet"><i class="ts-sweep"></i></div>
        <canvas class="ts-ripples"></canvas>
      </div>
      <div class="ts-shot ts-lamp" aria-hidden="true">
        <canvas class="ts-soft"></canvas>
        <canvas class="ts-table"></canvas>
        <i class="ts-pulse"></i>
        <i class="ts-dark"></i>
        <i class="ts-cone"></i>
        <i class="ts-glow"></i>
        <div class="ts-dust"></div>
      </div>
      <canvas class="ts-rain" aria-hidden="true"></canvas>
      <i class="ts-bloom" aria-hidden="true"></i>
      <i class="ts-vignette" aria-hidden="true"></i>
      <i class="ts-scrim" aria-hidden="true"></i>
      <i class="ts-grain" aria-hidden="true"></i>
      <i class="ts-bar top" aria-hidden="true"></i><i class="ts-bar bot" aria-hidden="true"></i>
      <div class="ts-stage">
        <div class="ts-brand">
          <h1 class="ts-word" aria-label="Rackside"><span class="ts-letters" aria-hidden="true">${letters}</span><span class="ts-shine" aria-hidden="true">RACKSIDE</span></h1>
          <p class="ts-tag"><i></i><span>Pool, after dark</span><i></i></p>
        </div>
        <div class="ts-cta">
          <button class="ts-play" type="button" aria-label="Play"><span>Play</span>${icon('play')}</button>
          <p class="ts-sub">${sub}</p>
        </div>
      </div>
      <p class="ts-skip" aria-hidden="true">Tap to skip</p>
      <div class="ts-black" aria-hidden="true"><b>RACKSIDE</b></div>`;
    host.appendChild(el);
    this.el = el;
    const q = <E extends Element>(s: string) => el.querySelector(s) as E;
    this.street = q('.ts-street');
    this.lamp = q('.ts-lamp');
    this.streetSoft = q('.ts-street .ts-soft');
    this.lampSoft = q('.ts-lamp .ts-soft');
    this.dark = q('.ts-dark');
    this.glow = q('.ts-glow');
    this.bloom = q('.ts-bloom');
    this.black = q('.ts-black');
    this.rainCv = q('.ts-rain');
    this.rippleCv = q('.ts-ripples');
    this.tableCv = q('.ts-table');
    this.sweep = q('.ts-sweep');
    this.pulse = q('.ts-pulse');
    this.placeParts();

    el.addEventListener('click', this.onClick);
    document.addEventListener('keydown', this.onKey, true);
    window.addEventListener('resize', this.onResize);

    // decode the art before the first frame; the sequence starts on a black frame that fades up
    const useFilm = !this.reduced && this.filmFits();
    // the film needs only the lamp art (for the card if the film cannot play)
    const want = this.reduced || useFilm ? [this.set.lamp] : [this.set.street, this.set.lamp];
    const ready = Promise.all(want.map((n) => this.load(n)));
    const timeout = new Promise((r) => this.timers.push(window.setTimeout(r, 4000)));
    void Promise.race([ready, timeout]).then(() => {
      if (!this.el.isConnected || this.leaving) return;
      this.mountImages();
      if (this.reduced || this.done) this.finish(true);
      else if (useFilm) this.startFilm();
      else this.start();
    });
  }

  // ------------------------------------------------------------ setup
  private pickSet(): ArtSet {
    return window.innerWidth / Math.max(1, window.innerHeight) >= 1 ? SETS.wide : SETS.tall;
  }

  private load(name: string): Promise<HTMLImageElement | null> {
    const src = art(name);
    if (!src) return Promise.resolve(null);
    const cached = this.imgs[name];
    if (cached) return Promise.resolve(cached);
    const im = new Image();
    im.decoding = 'async';
    im.alt = '';
    im.className = 'ts-img';
    im.src = src;
    this.imgs[name] = im;
    return im.decode().then(
      () => im,
      () => im,
    );
  }

  /** put this set's images into the shots (behind their overlays) and build the soft copies */
  private mountImages(): void {
    const s = this.set;
    for (const [shot, name, soft] of [
      [this.street, s.street, this.streetSoft],
      [this.lamp, s.lamp, this.lampSoft],
    ] as const) {
      shot.querySelector('.ts-img')?.remove();
      const im = this.imgs[name];
      if (!im) continue;
      im.width = s.w;
      im.height = s.h;
      shot.prepend(im);
      softCopy(soft, im, s.w, s.h);
    }
  }

  /** size the shots and position the parts that live in image space */
  private placeParts(): void {
    const s = this.set;
    const px = (r: Rect) => `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`;
    for (const shot of [this.street, this.lamp]) shot.style.cssText = `width:${s.w}px;height:${s.h}px`;
    this.el.querySelectorAll<HTMLElement>('.ts-win').forEach((w, i) => {
      const r = s.windows[i];
      w.style.cssText = r ? `${px(r)};--d:${(i * 0.37).toFixed(2)}s` : 'display:none';
    });
    (this.el.querySelector('.ts-wet') as HTMLElement).style.cssText = px({ x: 0, y: s.wet, w: s.w, h: s.h - s.wet });
    this.rippleCv.style.cssText = px({ x: 0, y: s.wet, w: s.w, h: s.h - s.wet });
    this.tableCv.style.cssText = px(s.table);
    const [bx, by] = s.bulb;
    this.glow.style.cssText = `left:${bx - s.rim * 2.2}px;top:${by - s.rim * 1.3}px;width:${s.rim * 4.4}px;height:${s.rim * 2.6}px`;
    const cone = this.el.querySelector('.ts-cone') as HTMLElement;
    const coneH = s.pool[1] - by + s.rim * 0.4;
    cone.style.cssText = `left:${bx - s.rim * 2.6}px;top:${by}px;width:${s.rim * 5.2}px;height:${coneH}px`;
    const dust = this.el.querySelector('.ts-dust') as HTMLElement;
    dust.style.cssText = `left:${bx - s.rim * 1.6}px;top:${by + 10}px;width:${s.rim * 3.2}px;height:${coneH}px`;
    const ph = proj(this.hom, POCKETS[5].x, POCKETS[5].y);
    this.pulse.style.cssText = `left:${ph[0] - 90}px;top:${ph[1] - 60}px`;
    this.measure();
  }

  private measure(): void {
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const s = this.set;
    const base = Math.max(this.W / s.w, this.H / s.h);
    // table canvas: crisp at the closest lamp framing
    // capped by a pixel budget: the canvas is redrawn and re-uploaded every frame while balls roll
    const budget = this.W >= 1000 ? 1.8e6 : 0.9e6;
    const tk = Math.min(4, base * Math.max(s.lampB.z, s.end.z, 1.25) * this.dpr, Math.sqrt(budget / (s.table.w * s.table.h)));
    this.tableK = tk;
    sizeCanvas(this.tableCv, s.table.w * tk, s.table.h * tk);
    const rk = Math.min(1.5, base * 1.8 * this.dpr);
    sizeCanvas(this.rippleCv, s.w * rk, (s.h - s.wet) * rk);
    const dk = 1; // rain is motion-blurred; 1x keeps its texture upload small
    sizeCanvas(this.rainCv, this.W * dk, this.H * dk);
    // one painter sprite size: the nearest ball on the felt
    let rMax = 0;
    for (const [x, y] of [
      [0, PHY.H],
      [PHY.W, PHY.H],
      [PHY.W, 0],
      [0, 0],
    ]) rMax = Math.max(rMax, PHY.R * BALL_LOOK * scaleAt(this.hom, x, y));
    if (!this.painter) {
      this.painter = new BallPainter();
      this.painter.maxSize = 128;
      this.painter.setFelt('#167a70');
      this.painter.budgetMs = 3;
    }
    this.painter.resize(Math.ceil(2 * rMax * tk));
    this.tableDirty = true;
  }

  // ------------------------------------------------------------ the sequence
  private start(): void {
    this.brk = recordBreak();
    this.restPose();
    this.el.classList.add('run');
    this.seedWeather();
    // compositor-only motion that needs no per-frame JS
    this.anims.push(
      this.sweep.animate(
        [
          { transform: 'translateX(-40%) skewX(-24deg)', opacity: 0 },
          { opacity: 0.9, offset: 0.25 },
          { opacity: 0.9, offset: 0.7 },
          { transform: 'translateX(260%) skewX(-24deg)', opacity: 0 },
        ],
        { duration: 1700, delay: 650, easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'both' },
      ),
    );
    this.dustOn(T.lampOn + 0.4);
    // paint the ball sprites now, while the street plays, rather than at the cut
    this.painter?.markAll();
    for (let n = 0; n < 16; n++) this.painter?.fresh(n);
    this.drawTable();
    this.last = RECORDING ? Date.now() : performance.now();
    this.t = 0;
    this.frame(0);
    this.raf = requestAnimationFrame(this.tick);
  }

  // ------------------------------------------------------------ the film (phones)
  /** a phone-shaped screen close to the film's aspect, and a film for this art set */
  private filmFits(): boolean {
    if (RECORDING || !film(this.set.key)) return false;
    const a = window.innerWidth / Math.max(1, window.innerHeight);
    const r = a / FILM_ASPECT[this.set.key];
    return r > 0.8 && r < 1.3;
  }

  private startFilm(): void {
    const src = film(this.set.key);
    const v = document.createElement('video');
    v.className = 'ts-film';
    v.muted = true;
    v.defaultMuted = true;
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', '');
    v.setAttribute('aria-hidden', 'true');
    v.preload = 'auto';
    v.disablePictureInPicture = true;
    this.film = v;
    this.el.classList.add('film');
    this.el.insertBefore(v, this.el.querySelector('.ts-stage'));
    // if it has not started rolling in time (low-power mode blocks autoplay, a decode error), show the card
    this.timers.push(window.setTimeout(() => !this.el.classList.contains('run') && this.dropFilm(), 3000));
    v.addEventListener('error', () => this.dropFilm(), { once: true });
    v.addEventListener(
      'playing',
      () => {
        if (this.film !== v || this.done) return;
        this.el.classList.add('run');
        // V22: the logo layer fades off the film's first frames (the film fades up from black itself)
        this.black.style.opacity = '0';
        this.timers.push(window.setTimeout(() => (this.black.style.visibility = 'hidden'), 500));
        const watch = (): void => {
          this.filmRaf = 0;
          if (this.film !== v || this.done) return;
          const t = v.currentTime;
          if (t >= T.reveal) this.el.classList.add('reveal');
          if (t >= T.done || v.ended) {
            this.finish(false);
            return;
          }
          this.filmRaf = requestAnimationFrame(watch);
        };
        this.filmRaf = requestAnimationFrame(watch);
      },
      { once: true },
    );
    // a data: URL (the single-file build) plays more reliably everywhere as a blob
    const go = (url: string): void => {
      if (this.film !== v) return;
      v.src = url;
      void v.play().catch(() => this.dropFilm());
    };
    if (src.startsWith('data:'))
      void fetch(src)
        .then((r) => r.blob())
        .then((b) => {
          this.filmUrl = URL.createObjectURL(b);
          go(this.filmUrl);
        })
        .catch(() => this.dropFilm());
    else go(src);
  }

  /** stop using the film: the card is drawn live from the lamp art instead */
  private dropFilm(): void {
    const v = this.film;
    if (!v) return;
    this.film = null;
    if (this.filmRaf) cancelAnimationFrame(this.filmRaf);
    this.filmRaf = 0;
    v.pause();
    v.remove();
    this.el.classList.remove('film');
    if (this.filmUrl) URL.revokeObjectURL(this.filmUrl);
    this.filmUrl = '';
    if (!this.leaving && this.el.isConnected) {
      this.done = false;
      this.finish(true);
    }
  }

  private tick = (now: number): void => {
    if (!this.el.isConnected) return;
    // a capped step: a stalled or hidden tab pauses the film rather than skipping it
    if (RECORDING) now = Date.now(); // the recorder fakes Date, not the rAF timestamp
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.t += dt;
    this.frame(dt);
    if (this.done && this.settled) {
      this.raf = 0;
      return;
    }
    this.raf = requestAnimationFrame(this.tick);
  };

  /** advance everything to this.t */
  private frame(dt: number): void {
    const t = this.t;
    const s = this.set;
    if (!this.done) {
      // street → interior camera
      const inStreet = t < T.cut;
      // the interior goes live under the street just before the cut so it is rasterized ahead of time
      this.street.style.visibility = inStreet ? 'visible' : 'hidden';
      this.lamp.style.visibility = t >= T.dive - 0.3 ? 'visible' : 'hidden';
      if (inStreet) {
        const k = easeIO(span(t, 0, 2.8));
        let f = mixFrame(s.streetA, s.streetB, k);
        const d = span(t, T.dive, T.cut);
        if (d > 0) f = mixFrame(f, s.streetC, d * d * d);
        this.street.style.transform = camCss(camOf(this.W, this.H, s.w, s.h, f));
        this.streetSoft.style.opacity = String(smooth(span(t, T.dive + 0.15, T.cut - 0.05)));
        if (t >= T.dive - 0.3) this.lamp.style.transform = camCss(camOf(this.W, this.H, s.w, s.h, this.lampFrame(T.cut)));
      } else {
        this.street.style.transform = '';
        this.lamp.style.transform = camCss(camOf(this.W, this.H, s.w, s.h, this.lampFrame(t)));
        this.lampSoft.style.opacity = String(1 - smooth(span(t, T.cut + 0.05, T.cut + 0.75)));
      }
      this.black.style.opacity = String(1 - easeOut(span(t, 0.05, 1.2)));
      this.bloom.style.opacity = String(track(t, [
        [T.dive + 0.15, 0],
        [T.cut - 0.08, 0.9],
        [T.cut + 0.1, 0.9],
        [T.cut + 0.6, 0],
      ]));
      const dark = this.darkAt(t);
      this.dark.style.opacity = String(dark);
      this.glow.style.opacity = String(clamp(1 - dark / 0.82, 0, 1));
      (this.el.querySelector('.ts-cone') as HTMLElement).style.opacity = String(clamp(1 - dark / 0.82, 0, 1) * 0.9);
      if (t >= T.reveal) this.el.classList.add('reveal');
      if (t >= T.done) this.finish(false);
    }
    if (t < T.cut + 0.1) this.weather(dt, t);
    else if (this.drops.length) {
      this.drops = [];
      this.ripples = [];
      clearCanvas(this.rainCv);
      clearCanvas(this.rippleCv);
    }
    if (t >= T.cut - 0.05) this.tableTick(dt, t);
  }

  private lampFrame(t: number): Frame {
    const s = this.set;
    const k = easeOut(span(t, T.cut, T.reveal + 0.2));
    const f = mixFrame(s.lampA, s.lampB, k);
    return mixFrame(f, s.end, easeIO(span(t, T.reveal - 0.2, T.done + 0.1)));
  }

  /** the room before, during and after the lamp flickers on */
  private darkAt(t: number): number {
    const a = T.lampOn;
    return track(t, [
      [a, 0.8],
      [a + 0.05, 0.3],
      [a + 0.1, 0.74],
      [a + 0.2, 0.74],
      [a + 0.24, 0.22],
      [a + 0.3, 0.6],
      [a + 0.36, 0.14],
      [a + 0.55, 0],
    ]);
  }

  // ------------------------------------------------------------ rain and ripples
  private seedWeather(): void {
    const n = Math.round(clamp((this.W * this.H) / 3600, 60, 160));
    for (let i = 0; i < n; i++) this.drops.push(this.drop(true));
  }

  private drop(anywhere: boolean): { x: number; y: number; l: number; v: number; z: number } {
    const z = Math.random() < 0.28 ? 1 : 0; // near layer: longer, faster, brighter
    return { x: Math.random() * (this.W + 80) - 40, y: anywhere ? Math.random() * this.H : -40 - Math.random() * 80, l: z ? 26 + Math.random() * 18 : 10 + Math.random() * 10, v: z ? 1500 + Math.random() * 500 : 800 + Math.random() * 300, z };
  }

  private weather(dt: number, t: number): void {
    const cv = this.rainCv;
    const g = cv.getContext('2d');
    if (!g) return;
    const k = cv.width / Math.max(1, this.W);
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, this.W, this.H);
    const fade = 1 - span(t, T.dive + 0.2, T.cut);
    const wind = 0.16;
    for (const z of [0, 1]) {
      g.beginPath();
      for (const d of this.drops) {
        if (d.z !== z) continue;
        d.y += d.v * dt;
        d.x += d.v * dt * wind;
        if (d.y - d.l > this.H) Object.assign(d, this.drop(false));
        g.moveTo(d.x, d.y);
        g.lineTo(d.x - d.l * wind, d.y - d.l);
      }
      g.lineWidth = z ? 1.6 : 1;
      g.strokeStyle = z ? `rgba(230,220,255,${(0.5 * fade).toFixed(3)})` : `rgba(200,188,245,${(0.36 * fade).toFixed(3)})`;
      g.stroke();
    }
    // puddle ripples in image space (they ride the camera)
    const rc = this.rippleCv;
    const rg = rc.getContext('2d');
    if (!rg) return;
    const s = this.set;
    const rk = rc.width / s.w;
    rg.setTransform(rk, 0, 0, rk, 0, 0);
    rg.clearRect(0, 0, s.w, s.h - s.wet);
    const want = s.key === 'tall' ? 22 : 28;
    while (this.ripples.length < want) {
      const y = Math.pow(Math.random(), 0.8) * (s.h - s.wet);
      this.ripples.push({ x: Math.random() * s.w, y, t: -Math.random() * 0.8, m: 0.6 + Math.random() * 0.8 });
    }
    rg.lineWidth = 1.5;
    for (const r of this.ripples) {
      r.t += dt;
      if (r.t <= 0) continue;
      const k2 = r.t / 0.9;
      const depth = 0.5 + (r.y / (s.h - s.wet)) * 0.9; // nearer ripples are larger
      const rx = (4 + 18 * k2) * r.m * depth;
      rg.strokeStyle = `rgba(255,222,176,${((1 - k2) * 0.62 * fade).toFixed(3)})`;
      rg.beginPath();
      rg.ellipse(r.x, r.y, rx, rx * 0.28, 0, 0, Math.PI * 2);
      rg.stroke();
      if (k2 > 0.35) {
        rg.strokeStyle = `rgba(210,190,255,${((1 - k2) * 0.4 * fade).toFixed(3)})`;
        rg.beginPath();
        rg.ellipse(r.x, r.y, rx * 0.55, rx * 0.16, 0, 0, Math.PI * 2);
        rg.stroke();
      }
    }
    this.ripples = this.ripples.filter((r) => r.t < 0.9);
  }

  // ------------------------------------------------------------ table: cue, break, pocket
  /** natural resting turns so numbers face different ways, as a real rack does */
  private restPose(): void {
    const p = this.painter;
    if (!p) return;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let n = 0; n < 16; n++) p.pose(n, -0.55 + (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 1.2);
  }

  private tableTick(dt: number, t: number): void {
    const brk = this.brk;
    if (!brk) return;
    // cue: rests near the ball, draws back, strikes, follows through and withdraws
    const CUE_BACK = this.set.key === 'tall' ? 62 : 96;
    const prevGap = this.cueGap;
    const prevA = this.cueAlpha;
    if (t < T.draw) this.cueGap = 22;
    else if (t < T.hit - 0.16) this.cueGap = lerp(22, CUE_BACK, easeIO(span(t, T.draw, T.hit - 0.4)));
    else if (t < T.hit) {
      const k = span(t, T.hit - 0.16, T.hit);
      this.cueGap = lerp(CUE_BACK, 0, k * k);
    } else this.cueGap = lerp(0, -46, easeOut(span(t, T.hit, T.hit + 0.18))) + 260 * easeIO(span(t, T.hit + 0.35, T.hit + 1.1));
    this.cueAlpha = 1 - span(t, T.hit + 0.5, T.hit + 1.05);
    if (this.cueGap !== prevGap || this.cueAlpha !== prevA) this.tableDirty = true;
    // break clock
    if (t >= T.hit && !this.settled) {
      let left = dt;
      while (left > 0) {
        const h = Math.min(left, 1 / 240);
        this.simT += h * simRate(this.simT);
        left -= h;
      }
      const maxT = (brk.steps - 1) * PHY.DT;
      if (this.simT >= maxT + 0.25) {
        this.simT = maxT + 0.25;
        this.settled = true;
      }
      this.tableDirty = true;
      while (this.potsShown < brk.pots.length && brk.pots[this.potsShown].time <= this.simT) this.potFlash(brk.pots[this.potsShown++].pocket);
    }
    if (this.tableDirty) this.drawTable();
  }

  private potFlash(pocket: number): void {
    const ph = proj(this.hom, POCKETS[pocket].x, POCKETS[pocket].y);
    this.pulse.style.left = `${ph[0] - 90}px`;
    this.pulse.style.top = `${ph[1] - 60}px`;
    if (this.reduced) return;
    this.anims.push(
      this.pulse.animate(
        [
          { opacity: 0, transform: 'scale(0.4)' },
          { opacity: 1, transform: 'scale(1)', offset: 0.18 },
          { opacity: 0, transform: 'scale(1.5)' },
        ],
        { duration: 900, easing: 'ease-out' },
      ),
    );
  }

  /** ball n at sim time st: table position and whether it is still on the cloth */
  private ballAt(n: number, st: number): { x: number; y: number; on: boolean } {
    const b = this.brk!;
    const f = clamp(st / PHY.DT, 0, b.steps - 1);
    const i = Math.floor(f);
    const j = Math.min(b.steps - 1, i + 1);
    const k = f - i;
    const on = b.on[i * 16 + n] === 1;
    return { x: lerp(b.pos[(i * 16 + n) * 2], b.pos[(j * 16 + n) * 2], k), y: lerp(b.pos[(i * 16 + n) * 2 + 1], b.pos[(j * 16 + n) * 2 + 1], k), on };
  }

  private drawTable(): void {
    this.tableDirty = false;
    const cv = this.tableCv;
    const g = cv.getContext('2d');
    const brk = this.brk;
    const p = this.painter;
    if (!g || !brk || !p) return;
    const s = this.set;
    const k = this.tableK;
    g.setTransform(k, 0, 0, k, -s.table.x * k, -s.table.y * k);
    g.clearRect(s.table.x, s.table.y, s.table.w, s.table.h);
    const st = this.simT;
    const H = this.hom;
    const LIFT = s.key === 'tall' ? 0.62 : 0.55;
    if (this.cueAlpha > 0 && !this.reduced) this.drawCue(g, LIFT);
    // balls: positions, rolling, sinking
    type Draw = { n: number; px: number; py: number; r: number; a: number; sink: number };
    const list: Draw[] = [];
    for (let n = 0; n < 16; n++) {
      const b = this.ballAt(n, st);
      const pot = brk.pots.find((q) => q.n === n);
      let x = b.x;
      let y = b.y;
      let sink = 0;
      if (!b.on) {
        if (!pot) continue;
        const k2 = (st - pot.time) / 0.2;
        if (k2 >= 1) continue;
        const pk = POCKETS[pot.pocket];
        sink = clamp(k2, 0, 1);
        x = lerp(x, pk.x, sink);
        y = lerp(y, pk.y, sink);
      }
      const [px, py] = proj(H, x, y);
      const r = PHY.R * BALL_LOOK * scaleAt(H, x, y);
      // roll the sprite by the distance travelled, in its on-screen direction
      const ox = this.prevPos[n * 2];
      const oy = this.prevPos[n * 2 + 1];
      const dist = Math.hypot(x - ox, y - oy);
      if (dist > 0.05 && dist < 200 && st > 0) {
        const [qx, qy] = proj(H, ox, oy);
        const sx = px - qx;
        const sy = py - qy;
        const sl = Math.hypot(sx, sy) || 1;
        p.roll(n, (sx / sl) * dist, (sy / sl) * dist, 0, 1, PHY.R);
      }
      this.prevPos[n * 2] = x;
      this.prevPos[n * 2 + 1] = y;
      list.push({ n, px, py, r, a: 1 - sink, sink });
    }
    p.update((n) => list.some((d) => d.n === n));
    list.sort((a, b) => a.py - b.py);
    // contact shadows first (pointing away from the lamp), then the balls
    const [lx, ly] = s.pool;
    for (const d of list) {
      const ddx = d.px - lx;
      const ddy = d.py - ly;
      const dl = Math.hypot(ddx, ddy) || 1;
      const off = Math.min(0.5, dl / 600) * d.r;
      g.globalAlpha = 0.85 * d.a;
      g.drawImage(shadowSprite(), d.px + (ddx / dl) * off - d.r * 1.25, d.py + (ddy / dl) * off * 0.45 - d.r * 0.55, d.r * 2.5, d.r * 1.1);
    }
    for (const d of list) {
      const rr = d.r * (1 - d.sink * 0.35);
      const cy = d.py - rr * LIFT + d.sink * d.r * 0.4;
      g.globalAlpha = d.a;
      g.drawImage(p.sprite(d.n), d.px - rr, cy - rr, rr * 2, rr * 2);
    }
    g.globalAlpha = 1;
  }

  /** the cue as a tapered, lit stick in the table's perspective, raised a few degrees at the butt */
  private drawCue(g: CanvasRenderingContext2D, LIFT: number): void {
    const brk = this.brk!;
    const H = this.hom;
    const c = this.ballAt(0, 0);
    const [dx, dy] = brk.dir;
    const L = 620; // a 58-inch cue in table units
    const at = (sAlong: number, side: number): Pt => {
      const d = PHY.R + this.cueGap + sAlong;
      const x = c.x - dx * d;
      const y = c.y - dy * d;
      const half = 3.4 + (sAlong / L) * 4.6;
      const k = scaleAt(H, x, y);
      const [px, py] = proj(H, x - dy * half * side, y + dx * half * side);
      const lift = (PHY.R * 0.92 + sAlong * 0.12) * k * LIFT;
      return [px, py - lift];
    };
    const shadowAt = (sAlong: number, side: number): Pt => {
      const d = PHY.R + this.cueGap + sAlong;
      const half = 4 + (sAlong / L) * 7;
      return proj(H, c.x - dx * d - dy * half * side, c.y - dy * d + dx * half * side);
    };
    g.globalAlpha = this.cueAlpha;
    // soft shadow on the cloth
    g.fillStyle = 'rgba(4,10,12,0.28)';
    g.beginPath();
    const s0 = shadowAt(0, 1);
    g.moveTo(s0[0], s0[1]);
    for (const [sa, sd] of [
      [L * 0.6, 1],
      [L * 0.6, -1],
      [0, -1],
    ] as const) {
      const q = shadowAt(sa, sd);
      g.lineTo(q[0], q[1]);
    }
    g.fill();
    const a = at(0, 1);
    const b = at(L, 1);
    const cc = at(L, -1);
    const d = at(0, -1);
    const tip = at(0, 0);
    const butt = at(L, 0);
    const grad = g.createLinearGradient(tip[0], tip[1], butt[0], butt[1]);
    grad.addColorStop(0, '#3d78c4');
    grad.addColorStop(0.012, '#3d78c4');
    grad.addColorStop(0.013, '#f6efdc');
    grad.addColorStop(0.04, '#efe4c8');
    grad.addColorStop(0.041, '#ecd39c');
    grad.addColorStop(0.4, '#d8ad66');
    grad.addColorStop(0.49, '#c99a52');
    grad.addColorStop(0.491, '#f0d07a');
    grad.addColorStop(0.505, '#b8862e');
    grad.addColorStop(0.506, '#5a2a16');
    grad.addColorStop(0.7, '#3a1a0e');
    grad.addColorStop(0.705, '#e2bd66');
    grad.addColorStop(0.712, '#1c100b');
    grad.addColorStop(0.92, '#24140e');
    grad.addColorStop(0.925, '#d8b25c');
    grad.addColorStop(0.93, '#3a1c10');
    grad.addColorStop(1, '#2a140c');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
    g.lineTo(cc[0], cc[1]);
    g.lineTo(d[0], d[1]);
    g.closePath();
    g.fill();
    // lamp highlight running along the top of the shaft, and a dark underside
    const hl = (side: number, w: number, col: string) => {
      const p0 = at(0, side);
      const p1 = at(L, side);
      const q0 = at(0, side * (1 - w));
      const q1 = at(L, side * (1 - w));
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(p0[0], p0[1]);
      g.lineTo(p1[0], p1[1]);
      g.lineTo(q1[0], q1[1]);
      g.lineTo(q0[0], q0[1]);
      g.closePath();
      g.fill();
    };
    const up = a[1] < d[1] ? 1 : -1;
    hl(up, 0.55, 'rgba(255,240,205,0.35)');
    hl(-up, 0.45, 'rgba(20,8,4,0.35)');
    g.globalAlpha = 1;
  }

  // ------------------------------------------------------------ dust and idle motion
  private dustOn(delay: number): void {
    if (this.reduced) return;
    const host = this.el.querySelector('.ts-dust') as HTMLElement;
    if (host.childElementCount) return;
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 16; i++) {
      const m = document.createElement('i');
      const x = 15 + rnd() * 70;
      const y = 8 + rnd() * 80;
      const sz = 2 + rnd() * 3;
      m.style.cssText = `left:${x}%;top:${y}%;width:${sz}px;height:${sz}px`;
      host.appendChild(m);
      const dur = 6000 + rnd() * 6000;
      this.idle.push(
        m.animate(
          [
            { transform: 'translate(0,0)', opacity: 0 },
            { opacity: 0.9, offset: 0.3 },
            { opacity: 0.7, offset: 0.7 },
            { transform: `translate(${(rnd() - 0.5) * 50}px,${18 + rnd() * 40}px)`, opacity: 0 },
          ],
          { duration: dur, delay: delay * 1000 + rnd() * 2500, iterations: Infinity, easing: 'ease-in-out' },
        ),
      );
    }
  }

  /** slow camera drift and lamp breathing on the finished card, compositor only */
  private startIdle(): void {
    const dust = this.el.querySelector('.ts-dust');
    this.idle = this.idle.filter((a) => {
      const keep = !!dust && dust.contains(animTarget(a));
      if (!keep) a.cancel();
      return keep;
    });
    if (this.reduced) return;
    if (this.film) {
      // a slow drift on the held last frame: one composited layer
      this.idle.push(this.film.animate([{ transform: 'none' }, { transform: 'scale(1.035) translate(-0.6%, -0.5%)' }], { duration: 15000, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' }));
      return;
    }
    const s = this.set;
    const c0 = camOf(this.W, this.H, s.w, s.h, s.end);
    const c1 = camOf(this.W, this.H, s.w, s.h, { ...s.end, z: s.end.z * 1.035, fx: s.end.fx + 10, fy: s.end.fy - 6 });
    this.idle.push(this.lamp.animate([{ transform: camCss(c0) }, { transform: camCss(c1) }], { duration: 15000, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' }));
    this.idle.push(this.glow.animate([{ opacity: 1 }, { opacity: 0.82 }, { opacity: 1 }, { opacity: 0.93 }, { opacity: 1 }], { duration: 5200, iterations: Infinity, easing: 'ease-in-out' }));
    const cone = this.el.querySelector('.ts-cone') as HTMLElement;
    this.idle.push(cone.animate([{ opacity: 0.9 }, { opacity: 0.7 }, { opacity: 0.9 }], { duration: 5200, iterations: Infinity, easing: 'ease-in-out' }));
    this.dustOn(0);
  }

  // ------------------------------------------------------------ input
  private onClick = (e: Event): void => {
    const play = (e.target as HTMLElement).closest('.ts-play');
    if (play || this.done) this.play();
    else this.skip();
  };

  private onKey = (e: KeyboardEvent): void => {
    if (this.leaving || !this.el.isConnected) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      this.play();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.skip();
    }
  };

  private onResize = (): void => {
    if (this.leaving) return;
    const next = this.pickSet();
    if (next !== this.set) {
      this.set = next;
      this.hom = homography(next.quad);
      this.el.classList.remove('tall', 'wide');
      this.el.classList.add(next.key);
      this.prevPos.fill(0);
      const names = [next.street, next.lamp];
      if (this.film) {
        // the other orientation's card is drawn live (no second film to seek)
        const v = this.film;
        this.film = null;
        v.remove();
        this.el.classList.remove('film');
        this.done = false;
      }
      this.skip();
      this.placeParts();
      // keep the old art hidden until the new orientation's art is decoded
      this.lamp.style.visibility = 'hidden';
      void Promise.all(names.map((n) => this.load(n))).then(() => {
        if (this.set !== next || !this.el.isConnected) return;
        this.mountImages();
        this.finish(true);
      });
      return;
    }
    this.measure();
    if (this.done) this.finish(true);
  };

  // ------------------------------------------------------------ end states
  /** jump straight to the finished title card */
  skip(): void {
    if (this.done) return;
    this.el.classList.add('skip');
    this.finish(true);
  }

  /** the title card; `jump` lands the film's end state at once (skip, reduced motion, resize) */
  private finish(jump: boolean): void {
    const first = !this.done;
    this.done = true;
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
    if (this.film && jump && this.film.readyState < 2) {
      // skipped before the film had a frame to show: draw the card live instead
      this.film.pause();
      this.film.remove();
      this.film = null;
      this.el.classList.remove('film');
    }
    if (this.film) {
      const v = this.film;
      if (this.filmRaf) cancelAnimationFrame(this.filmRaf);
      this.filmRaf = 0;
      if (jump) {
        // land on the film's last frame
        v.pause();
        if (Number.isFinite(v.duration)) v.currentTime = Math.max(0, v.duration - 0.02);
        this.el.classList.add('run');
        this.black.style.visibility = 'hidden';
      }
      this.el.classList.add('reveal', 'done');
      this.startIdle();
      if (first) softFocus(this.el.querySelector('.ts-play') as HTMLElement | null);
      return;
    }
    if (jump) {
      for (const a of this.anims.splice(0)) a.cancel();
      if (!this.brk) this.brk = recordBreak();
      const brk = this.brk;
      this.street.style.visibility = 'hidden';
      this.lamp.style.visibility = 'visible';
      this.lampSoft.style.opacity = '0';
      this.streetSoft.style.opacity = '0';
      this.dark.style.opacity = '0';
      this.glow.style.opacity = '1';
      (this.el.querySelector('.ts-cone') as HTMLElement).style.opacity = '0.9';
      this.bloom.style.opacity = '0';
      this.black.style.opacity = '0';
      this.black.style.visibility = 'hidden';
      this.drops = [];
      this.ripples = [];
      clearCanvas(this.rainCv);
      // reduced motion keeps the unbroken rack; a skip lands on the settled break
      this.simT = this.reduced ? 0 : (brk.steps - 1) * PHY.DT + 0.25;
      this.potsShown = brk.pots.length;
      this.cueAlpha = 0;
      this.settled = true;
      if (this.reduced || this.prevPos.every((v) => v === 0)) this.restPose();
      for (let n = 0; n < 16; n++) {
        const b = this.ballAt(n, this.simT);
        this.prevPos[n * 2] = b.x;
        this.prevPos[n * 2 + 1] = b.y;
      }
      this.lamp.style.transform = camCss(camOf(this.W, this.H, this.set.w, this.set.h, this.set.end));
      this.painter?.markAll();
      this.drawTable();
      // paint any sprite the frame budget skipped, then redraw once
      this.tableDirty = true;
      requestAnimationFrame(() => this.el.isConnected && this.drawTable());
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    this.el.classList.add('reveal', 'done');
    this.startIdle();
    if (first) softFocus(this.el.querySelector('.ts-play') as HTMLElement | null);
  }

  /** the Play gesture: unlock audio (via onPlay), then dissolve into the menu */
  play(): void {
    if (this.leaving) return;
    if (!this.done) this.finish(true);
    this.leaving = true;
    // V26 (MOT-07): the exit paints first (wordmark lifts, the room pushes back, the layer fades over 280 ms);
    // the audio start and focus work wait past that first frame (the pointerdown already unlocked audio)
    this.el.classList.add('out');
    if (this.reduced) {
      this.opts.onPlay();
      this.destroy();
      return;
    }
    requestAnimationFrame(() => window.setTimeout(() => this.opts.onPlay(), 0));
    // one Web Animation, so its clock starts on the first frame it is actually drawn (the tap's frame can be
    // long): the menu below starts its entrance at ~40% faded and the layer goes the moment it is clear
    const out = this.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' });
    const gone = () => {
      if (this.el.isConnected) this.destroy();
    };
    void out.ready.then(() => this.timers.push(window.setTimeout(() => this.opts.onReveal?.(), 140)));
    out.finished.then(gone, gone);
    // a hidden tab may never run the animation: the layer must still go
    window.setTimeout(gone, 1200);
  }

  destroy(): void {
    if (this.film) {
      this.film.pause();
      this.film.removeAttribute('src');
      this.film.load();
      this.film = null;
    }
    if (this.filmRaf) cancelAnimationFrame(this.filmRaf);
    this.filmRaf = 0;
    if (this.filmUrl) URL.revokeObjectURL(this.filmUrl);
    this.filmUrl = '';
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
    for (const a of [...this.anims, ...this.idle]) a.cancel();
    this.anims = [];
    this.idle = [];
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('keydown', this.onKey, true);
    this.el.removeEventListener('click', this.onClick);
    this.el.remove();
    this.painter = null;
    this.brk = null;
    this.imgs = {};
  }

  get visible(): boolean {
    return this.el.isConnected && !this.leaving;
  }
}

// ---------------------------------------------------------------- helpers
function sizeCanvas(cv: HTMLCanvasElement, w: number, h: number): void {
  const W = Math.max(1, Math.min(4096, Math.round(w)));
  const H = Math.max(1, Math.min(4096, Math.round(h)));
  if (cv.width !== W) cv.width = W;
  if (cv.height !== H) cv.height = H;
}

function clearCanvas(cv: HTMLCanvasElement): void {
  const g = cv.getContext('2d');
  if (!g) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, cv.width, cv.height);
}

/** a soft, blurred copy of an image: drawn small, shown at full size, so it costs one tiny bitmap */
function softCopy(cv: HTMLCanvasElement, im: HTMLImageElement, w: number, h: number): void {
  const sw = Math.max(8, Math.round(w / 10));
  const sh = Math.max(8, Math.round(h / 10));
  cv.width = sw;
  cv.height = sh;
  cv.style.width = `${w}px`;
  cv.style.height = `${h}px`;
  const g = cv.getContext('2d');
  if (!g) return;
  try {
    // two-step downscale smooths the result where canvas filters are unavailable
    const mid = document.createElement('canvas');
    mid.width = sw * 3;
    mid.height = sh * 3;
    mid.getContext('2d')?.drawImage(im, 0, 0, mid.width, mid.height);
    if ('filter' in g) g.filter = 'blur(1.2px)';
    g.drawImage(mid, 0, 0, sw, sh);
    if ('filter' in g) g.filter = 'none';
  } catch {
    /* an undecoded image just leaves the soft copy empty */
  }
}

let SHADOW: HTMLCanvasElement | null = null;
function shadowSprite(): HTMLCanvasElement {
  if (SHADOW) return SHADOW;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(2,8,8,0.75)');
  gr.addColorStop(0.45, 'rgba(2,8,8,0.45)');
  gr.addColorStop(1, 'rgba(2,8,8,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  SHADOW = c;
  return c;
}

function animTarget(a: Animation): Element | null {
  return (a.effect as KeyframeEffect | null)?.target ?? null;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
