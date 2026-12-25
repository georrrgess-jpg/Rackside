import { frameTap } from './frame-tap';
import { sfx } from '../audio/engine';
import { PHY, POCKETS, HEAD_STRING } from '../core/table';
import type { Ball } from '../core/physics';
import { objLineLen, type GuideGeom } from '../core/geometry';
import { View, RAIL, Rect, badgeSpot } from './view';
import { BallPainter, BALL_COLORS } from './balls';
import { bakeTable, TableLook } from './table';
import { venueTheme } from './venue-theme';
import { drawVenueHalo } from './venue-light';
import { cueSvgString, cueTier, cueBuildOf, type CueTier, type CueBuild } from './cuemodel';
import { ITEMS } from '../game/data';
import { bakePraise, clampPraise, drawPraise, praiseAnchor, praiseLife, type Praise, type PRect } from './praise';
import { FxLayer, heatColor, C_GOLD, C_WARM, C_WHITE, C_EMBER, C_RED, liftStep, drawLift, guideAlpha, GUIDE_IN_T } from './fx-v23';

const { R, W, H } = PHY;
/** V24 motion smear: alpha of each trailing copy, nearest first */
const SMEAR_A = [0.3, 0.2, 0.12, 0.05];
/** the same streak in two copies, for a busy table (a break: more than SMEAR_BUSY balls fast at once) */
const SMEAR_A2 = [0.32, 0.13];
const SMEAR_BUSY = 6;
/** pure: the smear copies' alphas, nearest first: four, or two when more than SMEAR_BUSY balls are fast at once */
export function smearAlphas(fast: number): readonly number[] {
  return fast > SMEAR_BUSY ? SMEAR_A2 : SMEAR_A;
}
/** ball-ball contact flash: about two frames */
const HIT_T = 0.036;
const HIT_N = 8;
/** pocket rim flicker after a pot, and the drop into the pocket (gravity ease-in) */
const RING_T = 0.32;
const DROP_T = 0.26;
const FLOAT_T = 1.4;

/**
 * V17: the last two table bakes and the last frozen table image outlive the match. A rematch or the next rack at the
 * same size and look skips the bake, its first-draw raster and the PNG read-back (about 60 ms native, 240 ms at 4x).
 */
const bakeCache: { k: string; c: HTMLCanvasElement }[] = [];
let bgCache: { k: string; url: string } | null = null;

/** Aim-guide line lengths in table units. Pro shows the aim line and a faint ghost ball only. */
export const GUIDE_LENS: Record<'full' | 'short' | 'pro', { obj: number; cue: number; reb: number } | null> = {
  full: { obj: 170, cue: 70, reb: 80 },
  short: { obj: 100, cue: 45, reb: 50 },
  pro: null,
};

const easeOut = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeBack = (t: number) => {
  const c = 1.9;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};
/** V26 rack-in: the drop stagger, one ball's drop, when the frame starts to lift, and the whole length (s) */
const RACK_STEP = 0.03;
const RACK_DROP = 0.2;
const RACK_LIFT = 0.66;
export const RACK_T = 0.9;
/** V26 shot cam: how far the camera pushes in on the pocket (scale 1 + CAM_ZOOM) */
export const CAM_ZOOM = 0.08;
/** V26: the cue's idle breath ends this long (s) after the aim last changed */
export const BREATH_END = 4;
/** V10 cue strike FX timings (s) and pool sizes */
const FLASH_T = 0.09;
const CHALK_T = 0.5;
const CHALK_N = 7;
const KICK_T = 0.14;
const CUSH_T = 0.2;
const CUSH_N = 6;
/** ease-out-back with a modest overshoot, for the follow-through */
const easeOutBack = (t: number) => {
  const c = 1.5;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

export interface CueLook {
  butt: string;
  wrap: string;
  shaft: string;
  accent: string;
  ferrule: string;
  tip: string;
  pattern?: string;
  accent2?: string;
  /** material tier; looked up from the cue catalog by colours when not given */
  tier?: CueTier;
  /** V8 material and grip; looked up from the catalog when not given */
  mat?: string;
  grip?: string;
  /** V10 generator params (audit-content 3.4); looked up from the catalog when not given */
  shaftKind?: CueBuild['shaft'];
  points?: number;
  joint?: CueBuild['joint'];
  sleeve?: CueBuild['sleeve'];
}

type LookInfo = { tier: CueTier } & CueBuild;
const tierMemo = new Map<string, LookInfo>();
function lookInfo(l: CueLook): LookInfo {
  const key = `${l.butt}|${l.wrap}|${l.accent}|${l.pattern ?? ''}`;
  let t = tierMemo.get(key);
  if (t) return t;
  const it = ITEMS.find((i) => i.slot === 'cue' && i.colors && i.colors.butt === l.butt && i.colors.wrap === l.wrap && i.colors.accent === l.accent && (i.pattern ?? '') === (l.pattern ?? ''));
  t = { tier: it ? cueTier(it) : 'standard', ...cueBuildOf(it ?? {}) };
  tierMemo.set(key, t);
  return t;
}
/** the equipped cue's tier, found by matching its look against the catalog (memoised) */
export function tierOfLook(l: CueLook): CueTier {
  return l.tier ?? lookInfo(l).tier;
}
/** the equipped cue's build (material, grip and V10 params); the match look carries colours only */
export function buildOfLook(l: CueLook): CueBuild {
  const i = lookInfo(l);
  return { mat: l.mat ?? i.mat, grip: l.grip ?? i.grip, shaft: l.shaftKind ?? i.shaft, points: l.points ?? i.points, joint: l.joint ?? i.joint, sleeve: l.sleeve ?? i.sleeve };
}

export interface Zone {
  x: number;
  y: number;
  r: number;
  color: string;
}

export interface DrawState {
  balls: Ball[];
  /** interpolated positions for balls (canonical) */
  px: Float64Array;
  py: Float64Array;
  /** `stroke`: a stroke is in flight (the controller's pull is drawn exactly, never eased) */
  cue: { show: boolean; ang: number; pull: number; alpha: number; look: CueLook; stroke?: boolean } | null;
  guide: { g: GuideGeom; mode: 'full' | 'short' | 'pro'; legal: boolean; pot?: number } | null;
  ownBalls: number[];
  callPocket: number;
  callKind: '8' | 'bank' | null;
  bih: 'none' | 'kitchen' | 'anywhere';
  bihActive: boolean;
  /** requested but illegal ball-in-hand spot */
  bihGhost?: { x: number; y: number } | null;
  /** V24: the player is holding the cue ball (ball in hand drag): it lifts, and settles when let go */
  bihHeld?: boolean;
  zones: Zone[];
  targetPocket: number;
  time: number;
  reducedMotion: boolean;
  /** V26 shot cam: the pocket index the camera pushes in on (clutch slow-mo); -1 or undefined: rest */
  cam?: number;
  /** V26: lift the cue off the cloth (it is not drawn at the cue ball) */
  liftCue?: boolean;
}

interface Ring {
  p: number;
  t: number;
  /** the 8 gets a gold ring */
  gold: boolean;
}
interface Drop {
  n: number;
  x: number;
  y: number;
  p: number;
  t: number;
}
interface Float {
  text: string;
  x: number;
  y: number;
  t: number;
  color: string;
  /** text scale (praise uses 1.4–1.9) */
  size?: number;
  /** screen-space offset from its table anchor, so simultaneous popups stack instead of overlapping */
  ox?: number;
  oy?: number;
}
interface Confetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  vr: number;
  w: number;
  h: number;
  c: string;
  t: number;
  /** V26: 0 paper, 1 brass coin, 2 ribbon */
  kind?: number;
  drag?: number;
}
const CONFETTI_COLORS = ['#ffc45f', '#49e4d2', '#ff6b9a', '#b68cff', '#fff2d8', '#7cff9a'];

export class Scene {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  view = new View();
  painter = new BallPainter();
  dpr = 1;
  cssW = 0;
  cssH = 0;
  private layer: HTMLCanvasElement | null = null;
  private layerKey = '';
  private look: TableLook = { felt: '#137d73', feltDark: '#0d5c55', brass: false };
  /** ball-ball contact flashes: HIT_N slots of x, y (table units), age, strength (fixed pool) */
  private hits = new Float32Array(HIT_N * 4).fill(1);
  private hitLive = false;
  private rings: Ring[] = [];
  drops: Drop[] = [];
  private floats: Float[] = [];
  /** V26 praise popups (baked labels) and a pool of spent ones */
  private praises: Praise[] = [];
  private praisePool: Praise[] = [];
  private confetti: Confetti[] = [];
  private shake = 0;
  /** V23 effects layer: sparks, rings, dust, pocket pops and the win bloom (fixed pools, finite lives) */
  fx = new FxLayer();
  /** V23: balls potted since the last stroke, and the shooter's run going into it (escalates the pocket pops) */
  private shotPots = 0;
  private heat = 0;
  /** contact-ring cooldown (s) */
  private ringCool = 0;
  /** where the 8 last dropped (table units), for the winning bloom */
  private pot8: { x: number; y: number } | null = null;
  /** last visible cue, kept for the follow-through after contact */
  private lastCue: { ang: number; pull: number; drop: number; look: CueLook; alpha: number; x: number; y: number } | null = null;
  private follow: { ang: number; look: CueLook; x: number; y: number; t: number; alpha: number; pow: number } | null = null;
  /**
   * Stroke presentation (never changes timing): the controller's pull is authoritative. The scene only
   * eases the pull-back while aiming and the return after a cancelled pull; a forward stroke is drawn
   * exactly, so the tip meets the cue ball on the contact frame.
   */
  private cueAnim = { shown: 0, prev: 0, stroke: false, peak: 0, easing: false, t: -1 };
  /** V10 strike: the power of a stroke that just made contact (set by cueStrike, used by the next draw) */
  private strikePow = -1;
  /** tip impact flash at the contact point (t counts up; inactive once t >= FLASH_T) */
  private flash = { t: 1, x: 0, y: 0, k: 0 };
  /** chalk puff: CHALK_N particles of x, y, vx, vy, age, size (fixed pool, no per-frame allocation) */
  private chalk = new Float32Array(CHALK_N * 6);
  private chalkLive = false;
  private chalkCol = '#3f78c8';
  /** camera micro-kick on hard strokes: screen direction and strength */
  private kick = { t: 1, k: 0, dx: 0, dy: 0 };
  /** aiming idle: the cue breathes a little once the aim has been still for a moment */
  private breath = { t0: 0, ang: NaN, v: 0 };
  /** V24 ball in hand: the lift spring (0 resting, 1 held up) and whether it is held */
  private lift = { v: 0, vel: 0, held: false };
  /** V24 aim line fade-in: seconds since the guide appeared (>= GUIDE_IN_T: fully shown) */
  private guideT = GUIDE_IN_T;
  private guideOn = false;
  private feelT = -1;
  /** a V24 feel animation (lift, aim fade) is still moving: the next frame must draw */
  private get feelBusy(): boolean {
    return this.guideT < GUIDE_IN_T || this.lift.v !== (this.lift.held ? 1 : 0) || this.lift.vel !== 0;
  }
  /**
   * V24 feel: steps the ball-in-hand lift and the aim-line fade from the frame time (before the frame signature, so an
   * idle table still skips). Letting go of a lifted cue ball drops it with a soft ring on the cloth.
   */
  private feel(st: DrawState): void {
    const dt = this.feelT < 0 ? 0 : Math.max(0, Math.min(0.1, st.time - this.feelT));
    this.feelT = st.time;
    const rm = st.reducedMotion;
    const on = !!st.guide;
    if (on && !this.guideOn) this.guideT = rm ? GUIDE_IN_T : 0;
    this.guideOn = on;
    if (this.guideT < GUIDE_IN_T) this.guideT = rm ? GUIDE_IN_T : Math.min(GUIDE_IN_T, this.guideT + dt);
    const L = this.lift;
    const held = !!st.bihHeld && st.bihActive && st.balls[0].on && !rm;
    if (L.held && !held && L.v > 0.3 && st.balls[0].on && !rm) this.fx.ring(st.px[0], st.py[0], R * 0.9, R * 2.4, 0.3, C_WARM, 1.8);
    L.held = held;
    if (rm || !st.balls[0].on) {
      L.v = held ? 1 : 0;
      L.vel = 0;
    } else if (L.v !== (held ? 1 : 0) || L.vel !== 0) [L.v, L.vel] = liftStep(L.v, L.vel, held ? 1 : 0, dt);
  }
  /** forward-stroke speed lines: the pull drawn on the previous frame */
  private prevShown = NaN;
  /** cushion hits: CUSH_N slots of wall, x, y, age, strength */
  private cush = new Float32Array(CUSH_N * 5).fill(9);
  private cushLive = false;
  private flashImg: HTMLCanvasElement | null = null;
  private streakImg: HTMLCanvasElement | null = null;
  /** the pull currently shown (the pull strip strokes forward from here) */
  get shownPull(): number {
    return this.cueAnim.shown;
  }
  /** Table Clarity: stronger guide contrast (balls are handled by the painter) */
  private clarity = false;
  private hidden = new Set<number>();
  /** static table canvas behind the dynamic one; redrawn only on layout or look changes */
  private bg: HTMLCanvasElement | null = null;
  private bgKey = '';
  private lastTr = '';
  /** idle-frame skip: signature of the last drawn frame (NaN forces the next draw) */
  private lastSig = NaN;
  private sigGuide: unknown = null;
  private sigGen = 0;
  /** reduced motion, as of the last drawn frame: effects added while it is on stay still and short */
  private rm = false;
  /** low quality (device-pixel ratio capped low): skip the optional flourishes */
  private get lite(): boolean {
    return this.dpr < 1.5;
  }
  /**
   * Consecutive frames with nothing to redraw. The match loop can use this to stop requesting
   * animation frames while the player is idle (any running rAF loop makes the browser re-upload the
   * full-screen canvas each frame, even when nothing is drawn).
   */
  idleFrames = 0;
  /** frames drawn / skipped since load (for profiling) */
  stats = { drawn: 0, skipped: 0 };

  setBackground(c: HTMLCanvasElement): void {
    this.bg = c;
    this.bgKey = '';
    this.lastSig = NaN;
  }

  private paintBg(): void {
    const bg = this.bg!;
    const key = `${this.layerKey}|${this.canvas.width}x${this.canvas.height}|${this.view.e},${this.view.f}`;
    if (key === this.bgKey) return;
    this.bgKey = key;
    bg.style.backgroundImage = '';
    // the same table image was frozen by the previous match: show it, no paint and no read-back
    const gk = `${this.layerSig}|${key}|${this.layerStale ? 's' : ''}`;
    if (bgCache && bgCache.k === gk) {
      bg.width = 0;
      bg.height = 0;
      bg.style.backgroundImage = `url(${bgCache.url})`;
      bg.style.backgroundSize = '100% 100%';
      bg.style.backgroundRepeat = 'no-repeat';
      return;
    }
    bg.width = this.canvas.width;
    bg.height = this.canvas.height;
    const g = bg.getContext('2d')!;
    const dpr = this.dpr;
    const o = this.view.outer();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, bg.width, bg.height);
    const vth = this.venue ? venueTheme(this.venue) : null;
    if (vth) drawVenueHalo(g, vth, o.x * dpr, o.y * dpr, o.w * dpr, o.h * dpr, 22 * dpr, dpr);
    g.fillStyle = 'rgba(8,4,16,0.45)';
    roundRectPath(g, (o.x + 4) * dpr, (o.y + 10) * dpr, o.w * dpr, o.h * dpr, 22 * dpr);
    g.fill();
    this.view.apply(g, dpr);
    g.drawImage(this.layer!, -RAIL, -RAIL, W + 2 * RAIL, H + 2 * RAIL);
    this.freezeBg(key);
  }

  /**
   * Hand the finished table to the compositor as a plain image and empty the canvas bitmap.
   * A live canvas is re-uploaded on every frame the page animates (measured: about half the commit
   * cost of an idle aim frame in software compositing); a static background image is not.
   */
  private freezeT = 0;
  private freezeBg(key: string): void {
    const bg = this.bg!;
    if (typeof bg.toBlob !== 'function' || typeof URL === 'undefined' || !URL.createObjectURL) return;
    // the read-back for toBlob is a main-thread stall: wait until the size has settled (a toolbar
    // slide resizes several times in a row) and the live canvas serves meanwhile
    clearTimeout(this.freezeT);
    this.freezeT = window.setTimeout(() => {
      if (key === this.bgKey && this.bg === bg) this.encodeBg(bg, key);
    }, 600);
  }
  private encodeBg(bg: HTMLCanvasElement, key: string): void {
    bg.toBlob((blob) => {
      if (!blob || key !== this.bgKey || this.bg !== bg) return;
      const url = URL.createObjectURL(blob);
      const im = new Image();
      im.onload = () => {
        if (key !== this.bgKey || this.bg !== bg) return URL.revokeObjectURL(url);
        bg.style.backgroundImage = `url(${url})`;
        bg.style.backgroundSize = '100% 100%';
        bg.style.backgroundRepeat = 'no-repeat';
        bg.width = 0;
        bg.height = 0;
        if (bgCache) URL.revokeObjectURL(bgCache.url);
        bgCache = { k: `${this.layerSig}|${key}|${this.layerStale ? 's' : ''}`, url };
      };
      im.onerror = () => URL.revokeObjectURL(url);
      im.src = url;
    });
  }

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true })!;
  }

  /** V13: the room being played; its rail inlays are baked into the table (a new room re-bakes) */
  private venue = '';
  setVenue(id: string): void {
    if (id === this.venue) return;
    this.venue = id;
    this.layerKey = '';
    this.lastSig = NaN;
  }

  setLook(look: TableLook): void {
    this.look = look;
    this.clarity = !!look.clarity;
    this.painter.setFelt(look.felt);
    this.painter.setSet(look.balls, this.clarity);
    this.layerKey = '';
    this.lastSig = NaN;
  }

  /** Size the canvas to its CSS box and fit the table into `slot` (CSS px, canvas-relative). */
  layout(cssW: number, cssH: number, slot: Rect, portrait: boolean, dpr: number): void {
    this.cssW = cssW;
    this.cssH = cssH;
    this.dpr = dpr;
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    // an orientation change drops any stroke in flight (it would be drawn in the old frame)
    if (portrait !== this.view.portrait) this.resetCue();
    this.view.fit(slot, portrait);
    this.painter.resize(2 * R * this.view.s * dpr);
    this.sideRect = undefined;
    this.layerKey = '';
    this.lastSig = NaN;
  }

  private layerScale = 0;
  private layerLook = '';
  /** identity of the bake in `layer` (scale, baked look, venue): the key of the cross-match caches */
  private layerSig = '';
  /** the table bake is a stretched copy from a slightly different size; re-bake it once play is idle */
  private layerStale = false;
  private ensureLayer(): void {
    const scale = this.view.s * this.dpr;
    const tr = this.look.trim;
    const look = `${this.look.felt}|${this.look.feltDark}|${this.look.brass}|${this.look.weave ?? ''}|${tr ? tr.wood + tr.wood2 + tr.metal + tr.dia + (tr.sight ?? '') + (tr.cap ?? '') + (tr.finish ?? '') : ''}|${this.venue}|${this.clarity ? 1 : 0}`;
    const key = `${scale.toFixed(4)}|${look}`;
    if (key === this.layerKey && this.layer) return;
    // a small resize (a phone toolbar sliding, a status line) keeps the old bake, drawn scaled: a full
    // re-bake costs a visible hitch, and it is done later while nothing moves
    if (this.layer && look === this.layerLook && Math.abs(scale / this.layerScale - 1) < 0.15) {
      this.layerKey = key;
      // same size again (a layout that changed nothing): the bake is already exact
      this.layerStale = Math.abs(scale / this.layerScale - 1) > 1e-4;
      return;
    }
    this.bakeLayer(scale, look, key);
  }
  private bakeLayer(scale: number, look: string, key: string): void {
    // everything the bake reads, whole (the balls are not baked; V24: clarity is, it softens the cloth and rail light):
    // a field added to TableLook can never serve a stale table
    const { balls: _b, clarity: _c, ...baked } = this.look;
    const sig = JSON.stringify([scale.toFixed(4), baked, this.venue, !!this.look.clarity]);
    let hit = bakeCache.find((e) => e.k === sig);
    if (!hit) {
      hit = { k: sig, c: bakeTable(scale, this.venue ? { ...this.look, venue: this.venue } : this.look) };
      bakeCache.unshift(hit);
      bakeCache.length = Math.min(bakeCache.length, 2);
    }
    this.layer = hit.c;
    this.layerSig = sig;
    this.layerKey = key;
    this.layerScale = scale;
    this.layerLook = look;
    this.layerStale = false;
  }
  /** Re-bake a stretched table at its true size after ~1 s with nothing changing on screen. */
  private refreshStaleLayer(): void {
    if (!this.layerStale || this.idleFrames < 60) return;
    const scale = this.view.s * this.dpr;
    this.bakeLayer(scale, this.layerLook, this.layerKey);
    this.bgKey = '';
    this.lastSig = NaN;
  }

  hideBall(n: number, on: boolean): void {
    if (on) this.hidden.add(n);
    else this.hidden.delete(n);
    this.lastSig = NaN;
  }

  /**
   * Ball-ball contact at (x, y) (the touch point, table units) with impact speed s: a two-frame additive
   * flash exactly at the contact, only for firm hits. Fixed pool, no allocation; none in reduced motion.
   */
  addSpark(x: number, y: number, s: number, nx = 0, ny = 0): void {
    const k = Math.min(1, s / 1500);
    if (this.rm) return;
    // V23: firm contacts throw a few sparks sideways off the contact (along the tangent) and a quick ring
    if (s > 420) {
      const kk = Math.min(1, (s - 420) / 1400);
      const fx = this.fx;
      // V26: only hard contacts ring, and only for ~90 ms (a slow ring stayed on empty cloth after both balls left)
      if (kk >= 0.7 && this.ringCool <= 0) {
        fx.ring(x, y, R * 0.5, R * (1.3 + 0.9 * kk), 0.09, C_WHITE, 1.2 + 1.2 * kk);
        this.ringCool = 0.06;
      }
      // V26: a soft flash and two or three short white-hot streaks along the contact normal (they replace the stick sparks)
      fx.glow(x, y, R * (2.2 + 2.2 * kk), 0.1 + 0.04 * kk);
      const n = kk > 0.55 ? 3 : 2;
      const nl = Math.hypot(nx, ny);
      if (nl > 0) fx.sparks(x, y, nx / nl, ny / nl, n, 0.34, 520 + 520 * kk, C_WHITE, 0.07 + 0.03 * kk, 1.5 + 0.9 * kk);
      else fx.sparks(x, y, 1, 0, n, Math.PI, 420 + 420 * kk, C_WHITE, 0.08, 1.5);
    }
    if (k < 0.4) return;
    const a = this.hits;
    let slot = 0;
    let age = -1;
    for (let i = 0; i < HIT_N; i++) {
      const t = a[i * 4 + 2];
      if (t >= HIT_T) {
        slot = i;
        break;
      }
      if (t > age) {
        age = t;
        slot = i;
      }
    }
    const o = slot * 4;
    a[o] = x;
    a[o + 1] = y;
    a[o + 2] = 0;
    a[o + 3] = k;
    this.hitLive = true;
  }
  addPocket(n: number, x: number, y: number, p: number): void {
    this.rings.push({ p, t: 0, gold: n === 8 });
    if (n !== 0) this.pocketPop(n, p);
    // reduced motion: the ball simply leaves the table, with a still glow on the pocket
    if (!this.rm) this.drops.push({ n, x, y, p, t: 0 });
  }
  /** celebratory burst from the top of the table (screen space, cheap rectangles) */
  addConfetti(n = 90): void {
    if (this.rm) return;
    if (this.lite) n = Math.min(n, 48);
    const o = this.view.outer();
    // V26 (MV17): a curtain along the table's top edge over ~300 ms (not two clumps): paper, brass coins and ribbons,
    // each with its own drag so they separate as they fall
    for (let i = 0; i < n; i++) {
      const kind = i % 7 === 0 ? 1 : i % 5 === 0 ? 2 : 0;
      this.confetti.push({
        x: o.x + o.w * (0.04 + 0.92 * Math.random()),
        y: o.y - 6 + Math.random() * 18,
        vx: (Math.random() - 0.5) * 220,
        vy: -(90 + Math.random() * 260),
        r: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * (kind === 2 ? 8 : 14),
        w: kind === 1 ? 7 + Math.random() * 3 : kind === 2 ? 3 : 5 + Math.random() * 5,
        h: kind === 1 ? 7 : kind === 2 ? 14 + Math.random() * 8 : 8 + Math.random() * 8,
        c: kind === 1 ? '#e8b74f' : CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        t: -Math.random() * 0.3,
        kind,
        drag: kind === 1 ? 0.5 : kind === 2 ? 2.4 : 0.9 + Math.random() * 1.2,
      });
    }
  }
  addFloat(text: string, x: number, y: number, color = '#ffc45f', size = 1): void {
    // popups never overlap: a new one shares the column of the ones still showing and stacks above them
    // in screen space (the portrait table is rotated, so table axes are no guide), or below at the top edge
    let ox = 0;
    let oy = 0;
    const live = this.floats.filter((f) => f.t < 0.9);
    if (live.length) {
      const hOf = (sz: number) => (24 + 6 * Math.min(1, this.view.s)) * sz + 10;
      let top = Infinity;
      let bot = -Infinity;
      for (const f of live) {
        const h = hOf(f.size ?? 1);
        top = Math.min(top, (f.oy ?? 0) - h / 2);
        bot = Math.max(bot, (f.oy ?? 0) + h / 2);
      }
      const h = hOf(size);
      const a = live[0];
      x = a.x;
      y = a.y;
      ox = a.ox ?? 0;
      const base = this.view.toScreen(x, y).y - 18;
      oy = base + top - h / 2 > 90 ? top - h / 2 : bot + h / 2;
    }
    this.floats.push({ text, x, y, t: 0, color, size, ox, oy });
  }
  /** V24: drop any praise or combo floats (the rack-end banner takes their place) */
  clearFloats(fadeMs?: number): void {
    if (!this.floats.length && !this.praises.length) return;
    this.floats = [];
    // V26: praise fades out over fadeMs instead of cutting (0 or none: gone at once)
    if (fadeMs && fadeMs > 0 && !this.rm) {
      for (const p of this.praises) {
        if (p.fadeAt < 0) {
          p.fadeAt = p.t;
          p.fadeDur = fadeMs / 1000;
        }
      }
    } else {
      for (const p of this.praises) this.praisePool.push(p);
      this.praises.length = 0;
    }
    this.lastSig = NaN;
  }
  /**
   * V26: a praise popup by the pocket at (x, y) (table units): a baked label (gradient, bevel, glow), a burst with rays
   * on tiers 2-3, potted-ball icons for multi-pots, a rebound glyph for a bank. Kept inside the felt; one at a time.
   */
  addPraise(text: string, tier: 1 | 2 | 3, x: number, y: number, o?: { balls?: number[]; glyph?: 'bank' | 'combo' }): void {
    const t = (Math.max(1, Math.min(3, tier | 0)) as 1 | 2 | 3);
    for (const p of this.praises) this.praisePool.push(p);
    this.praises.length = 0;
    const sp = bakePraise(text, t, this.dpr, o ?? {}, (n) => this.painter.sprite(n));
    const p = this.praisePool.pop() ?? ({} as Praise);
    p.sp = sp;
    p.tier = t;
    p.ax = x;
    p.ay = y;
    p.t = 0;
    p.life = praiseLife(t);
    p.fadeAt = -1;
    p.fadeDur = 0;
    p.rot = Math.random() * Math.PI;
    this.praises.push(p);
    this.fxFresh = true;
    this.lastSig = NaN;
  }
  /** V26 rack-in: the thin wooden triangle round the rack, lifting away (scale up, shadow out, fade) before the break */
  private drawRackFrame(ox: number, oy: number): void {
    const r = this.rack!;
    const ctx = this.ctx;
    const v = this.view;
    const dpr = this.dpr;
    const u = Math.max(0, (r.t - RACK_LIFT) / (RACK_T - RACK_LIFT));
    const a = Math.min(1, r.t / 0.12) * (1 - u * u);
    if (a <= 0) return;
    const lift = u * u * (3 - 2 * u);
    const ax = W * 0.75 - R * 1.55;
    const bx = W * 0.75 + 4 * Math.sqrt(3) * R + R * 1.45;
    const hh = (bx - ax) / Math.sqrt(3);
    const cx = (ax * 2 + bx) / 3;
    const cy = H / 2;
    const sc = 1 + 0.12 * lift;
    const path = (dx: number, dy: number) => {
      ctx.beginPath();
      ctx.moveTo(cx + (ax - cx) * sc + dx, cy + dy);
      ctx.lineTo(cx + (bx - cx) * sc + dx, cy - hh * sc + dy);
      ctx.lineTo(cx + (bx - cx) * sc + dx, cy + hh * sc + dy);
      ctx.closePath();
    };
    ctx.setTransform(v.a * dpr, v.b * dpr, v.c * dpr, v.d * dpr, (v.e + ox) * dpr, (v.f + oy) * dpr);
    ctx.lineJoin = 'round';
    // its shadow on the cloth drifts away and softens as it lifts
    ctx.globalAlpha = a * 0.4 * (1 - 0.6 * lift);
    ctx.strokeStyle = '#05030a';
    ctx.lineWidth = 4.6 + 3 * lift;
    path(3 + 10 * lift, 3 + 10 * lift);
    ctx.stroke();
    ctx.globalAlpha = a;
    ctx.strokeStyle = '#4a2412';
    ctx.lineWidth = 4.2;
    path(0, 0);
    ctx.stroke();
    ctx.strokeStyle = '#b5713e';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,224,170,0.55)';
    ctx.lineWidth = 0.7;
    path(-0.6, -0.6);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** V26: the felt's on-screen rectangle (CSS px) */
  feltRect(): PRect {
    const a = this.view.toScreen(0, 0);
    const b = this.view.toScreen(W, H);
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
  }
  /** V26: where the live praise popup is drawn (CSS px centre, fit scale and size), or null */
  praiseBox(): { x: number; y: number; k: number; w: number; h: number } | null {
    const p = this.praises[0];
    if (!p) return null;
    const felt = this.feltRect();
    const ps = this.view.toScreen(p.ax, p.ay);
    const an = praiseAnchor(ps.x, ps.y, felt.x + felt.w / 2, felt.y + felt.h / 2, p.sp.h);
    const c = clampPraise(an.x, an.y, p.sp.w, p.sp.h, felt, 8);
    return { ...c, w: p.sp.w * c.k, h: p.sp.h * c.k };
  }
  /**
   * V26: the break's first contact at (x, y) (table units) with power 0..1: a white additive flash and a shock ring at
   * the apex, a chalk-dust puff kicked back toward the cue, and a shake scaled by power (much stronger above 0.8).
   */
  breakImpact(x: number, y: number, power: number): void {
    if (this.rm) return;
    const p = Math.max(0, Math.min(1, power));
    const fx = this.fx;
    fx.glow(x, y, R * (7 + 7 * p), 0.2 + 0.08 * p);
    fx.glow(x, y, R * (3 + 2 * p), 0.1);
    fx.ring(x, y, R * 0.8, R * (2.6 + 2.4 * p), 0.16 + 0.06 * p, C_WHITE, 1.6 + 2 * p);
    fx.dust(x, y, -1, 0, 0.6 + 0.4 * p);
    fx.dust(x, y, -0.35, 0.94, 0.45 + 0.3 * p);
    fx.dust(x, y, -0.35, -0.94, 0.45 + 0.3 * p);
    fx.sparks(x, y, -1, 0, 3, 1.3, 420 + 380 * p, C_WHITE, 0.09, 1.8);
    this.addShake(p > 0.8 ? 0.75 + 2 * (p - 0.8) : 0.25 + 0.5 * p);
    this.fxFresh = true;
    this.lastSig = NaN;
  }
  /** V26: a pocket flash: a red rim flash for a foul (~400 ms), a gold burst ring for the 8 (~500 ms). Pooled, additive */
  pocketFlash(p: number, kind: 'foul' | 'eight'): void {
    const P = POCKETS[p];
    if (!P || this.rm) return;
    const rad = P.corner ? 22 : 20;
    const fx = this.fx;
    if (kind === 'foul') {
      fx.ring(P.x, P.y, rad + 0.5, rad + 5, 0.4, C_RED, 3.2);
      fx.ring(P.x, P.y, rad * 0.9, rad * 2.1, 0.32, C_RED, 2);
    } else {
      // V26 fix: a fuller burst: a hot gold bloom over the mouth, a thick fast ring then the wide one, white core, sparks
      fx.glow(P.x, P.y, rad * 2.6, 0.16);
      fx.glow(P.x, P.y, rad * 6, 0.5);
      fx.ring(P.x, P.y, rad * 0.9, rad * 2.2, 0.22, C_GOLD, 7);
      fx.ring(P.x, P.y, rad * 0.8, rad * 3.6, 0.5, C_GOLD, 4);
      fx.ring(P.x, P.y, rad * 0.6, rad * 2, 0.34, C_WHITE, 2.4);
      fx.sparks(P.x, P.y, W / 2 - P.x, H / 2 - P.y, 14, 1, 520, C_GOLD, 0.4, 2.2);
    }
    this.fxFresh = true;
    this.lastSig = NaN;
  }
  /**
   * V26: the rack-in: the 15 balls drop into the triangle in a staggered wave from the apex back (scale 1.25 -> 1 as
   * their shadows tighten, a clack every few balls), then a thin wooden rack frame lifts away. Returns its length in ms
   * (0 under reduced motion: the rack is simply there).
   */
  rackIn(reduced: boolean): number {
    this.rack = null;
    if (reduced || this.rm) return 0;
    const st = this.drawSt;
    // racking order: nearest the apex first
    const order: number[] = [];
    for (let n = 1; n < 16; n++) order.push(n);
    if (st) order.sort((a, b) => st.px[a] - st.px[b] || st.py[a] - st.py[b]);
    const delay = new Float32Array(16);
    order.forEach((n, i) => (delay[n] = i * RACK_STEP));
    this.rack = { t: 0, t0: performance.now(), delay, clack: 0 };
    this.fxFresh = true;
    this.lastSig = NaN;
    return Math.round(RACK_T * 1000);
  }
  /** V26: jump the rack-in to its end state */
  rackInSkip(): void {
    if (!this.rack) return;
    this.rack = null;
    this.lastSig = NaN;
  }
  /** V26 rack-in state: elapsed (s), each ball's drop delay, and how many clacks have played */
  private rack: { t: number; t0: number; delay: Float32Array; clack: number } | null = null;
  /** V26: an effect was added since the last update (its first step is clamped) */
  private fxFresh = false;
  /** a ball's rack-in drop (0 not yet in, 1 landed); 1 when no rack-in runs */
  private rackU(n: number): number {
    const r = this.rack;
    if (!r || n === 0) return 1;
    return Math.max(0, Math.min(1, (r.t - r.delay[n]) / RACK_DROP));
  }
  addShake(k: number): void {
    this.shake = Math.max(this.shake, k);
  }
  clearFx(): void {
    this.hits.fill(1);
    this.hitLive = false;
    this.rings = [];
    this.drops = [];
    this.floats = [];
    for (const p of this.praises) this.praisePool.push(p);
    this.praises.length = 0;
    this.fx.clear();
    this.shotPots = 0;
    this.pot8 = null;
    this.resetCue();
    this.lastSig = NaN;
  }

  /** drop the follow-through and any eased pull (reset, replay, resume, orientation change) */
  resetCue(): void {
    this.follow = null;
    this.lastCue = null;
    this.cueAnim = { shown: 0, prev: 0, stroke: false, peak: 0, easing: false, t: -1 };
    this.strikePow = -1;
    this.flash.t = 1;
    this.chalkLive = false;
    this.kick.t = 1;
    this.cushLive = false;
    this.prevShown = NaN;
    this.breath.ang = NaN;
    this.lastSig = NaN;
  }

  /**
   * The cue tip met the cue ball this frame (called by the controller on the contact frame, before the
   * draw). The next draw starts the follow-through, the tip flash and the chalk puff, and a hard stroke
   * gives the table a small camera kick. Reduced motion: the cue simply goes.
   */
  cueStrike(pow: number, _ai = false): void {
    this.strikePow = Math.max(0, Math.min(1, pow));
    this.shotPots = 0;
  }
  /** V23: the shooter's scoring run going into this stroke (0 for the rival): later pots in a hot run pop brighter */
  setHeat(run: number): void {
    this.heat = Math.max(0, run | 0);
  }

  /**
   * V23 pocket pop: a glow ring opens out of the pocket, coloured by how many balls this shot has dropped and how hot
   * the run is; the 8, a third pot or a long run also sprays sparks back over the cloth.
   */
  private pocketPop(n: number, p: number): void {
    const P = POCKETS[p];
    if (n === 8) this.pot8 = { x: P.x, y: P.y };
    if (this.rm) return;
    const i = this.shotPots++;
    const lvl = Math.min(4, i + (this.heat >= 5 ? 2 : this.heat >= 2 ? 1 : 0));
    const col = n === 8 ? C_GOLD : heatColor(lvl);
    const rad = P.corner ? 22 : 20;
    const big = n === 8 || lvl >= 2;
    this.fx.glow(P.x, P.y, rad * (n === 8 ? 5 : big ? 4 : 3), n === 8 ? 0.6 : 0.4);
    this.fx.ring(P.x, P.y, rad * 0.7, rad * (big ? 2.6 : 1.9), big ? 0.55 : 0.42, col, big ? 3.2 : 2.2);
    if (big) this.fx.ring(P.x, P.y, rad * 0.5, rad * 1.5, 0.3, C_WHITE, 1.6);
    const dx = W / 2 - P.x;
    const dy = H / 2 - P.y;
    if (n === 8) this.fx.sparks(P.x, P.y, dx, dy, 12, 0.9, 520, C_GOLD, 0.42, 2.2);
    else if (big) this.fx.sparks(P.x, P.y, dx, dy, 4 + 2 * lvl, 0.75, 380 + 40 * lvl, col, 0.32, 1.8);
  }

  /**
   * V23 winning ball: a warm bloom where the 8 dropped (the table centre when the rack ended another way) and a light
   * at the screen edges. Nothing in reduced motion (the banner and the confetti rule there already).
   */
  winFlash(): void {
    if (this.rm) return;
    const p = this.pot8 ?? { x: W / 2, y: H / 2 };
    this.fx.bloom(p.x, p.y, this.pot8 ? 1 : 0.6, 1.1);
    this.fx.vignette(0.9, C_GOLD, 1.0);
    if (this.pot8) this.fx.ring(p.x, p.y, 10, 120, 0.8, C_GOLD, 4);
    this.lastSig = NaN;
  }

  /**
   * A ball hit a cushion (wall 0 top, 1 bottom, 2 left, 3 right, -1 jaw) at the given speed: a short light
   * ripple runs along the cushion nose from the contact point. Fixed pool, no allocation.
   */
  addCushionHit(w: number, x: number, y: number, s: number): void {
    if (this.rm || w < 0) return;
    const k = Math.min(1, (s - 320) / 1500);
    if (k <= 0) return;
    const c = this.cush;
    // reuse the oldest slot
    let slot = 0;
    let age = -1;
    for (let i = 0; i < CUSH_N; i++) {
      const a = c[i * 5 + 3];
      if (a >= CUSH_T) {
        slot = i;
        age = 1e9;
        break;
      }
      if (a > age) {
        age = a;
        slot = i;
      }
    }
    const o = slot * 5;
    c[o] = w;
    c[o + 1] = w === 2 ? 0 : w === 3 ? W : x;
    c[o + 2] = w === 0 ? 0 : w === 1 ? H : y;
    c[o + 3] = 0;
    c[o + 4] = k;
    this.cushLive = true;
    // V23: a firm hit knocks a little chalk and lint off the cushion nose
    if (k > 0.2) this.fx.dust(c[o + 1], c[o + 2], w === 2 ? 1 : w === 3 ? -1 : 0, w === 0 ? 1 : w === 1 ? -1 : 0, k);
  }

  /** anything of the cue strike or cushion FX still animating */
  private cueFxBusy(): boolean {
    return this.flash.t < FLASH_T || this.chalkLive || this.kick.t < KICK_T || this.cushLive || this.strikePow >= 0;
  }

  update(dt: number): void {
    // V26: the first step after an effect is added is short: the frame's dt also covers time before the add (a sleeping
    // loop's heartbeat), which would otherwise eat into a short flash or a popup unseen
    const fdt = this.fxFresh ? Math.min(dt, 1 / 30) : dt;
    this.fxFresh = false;
    if (this.hitLive) {
      let live = false;
      for (let i = 0; i < HIT_N; i++) {
        this.hits[i * 4 + 2] += dt;
        if (this.hits[i * 4 + 2] < HIT_T) live = true;
      }
      this.hitLive = live;
    }
    for (const r of this.rings) r.t += dt;
    for (const d of this.drops) d.t += dt;
    for (const f of this.floats) f.t += dt;
    if (this.rack) {
      const r = this.rack;
      // V26: on wall-clock time (never behind it), so a slow device drops frames and still ends inside the lead-in
      r.t = Math.max(r.t + fdt, (performance.now() - r.t0) / 1000);
      // a soft clack as every third ball lands (one per frame when catching up)
      const landed = Math.floor((r.t - RACK_DROP) / RACK_STEP) + 1;
      const due = Math.min(5, Math.max(0, Math.floor((landed - 1) / 3) + 1));
      if (due > r.clack) {
        try {
          sfx.ball(160 + 60 * r.clack, 0);
        } catch {
          /* audio is optional */
        }
        r.clack = due;
      }
      if (r.t >= RACK_T) this.rack = null;
    }
    if (this.praises.length) {
      const p = this.praises[0];
      // V26: a popup is read, not timed: at most 50 ms a step, so a slow or sleeping frame never skips most of it
      p.t += Math.min(fdt, 0.05);
      if (p.t >= p.life || (p.fadeAt >= 0 && p.t >= p.fadeAt + p.fadeDur)) {
        this.praisePool.push(p);
        this.praises.length = 0;
      }
    }
    if (this.confetti.length) {
      for (const c of this.confetti) {
        c.t += dt;
        if (c.t < 0) continue;
        const dg = c.drag ?? 1.2;
        c.vy += 900 * dt;
        c.vy *= 1 - dg * 0.5 * dt;
        c.vx *= 1 - dg * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.r += c.vr * dt;
      }
      this.confetti = this.confetti.filter((c) => c.t < 2.6 && c.y < this.cssH + 40);
    }
    if (this.follow) this.follow.t += dt;
    this.fx.update(fdt);
    if (this.ringCool > 0) this.ringCool -= dt;
    this.updateCueFx(dt);
    if (this.follow && this.follow.t > Scene.followDur(this.follow.pow)) this.follow = null;
    if (this.rings.length && this.rings[0].t >= RING_T) this.rings = this.rings.filter((r) => r.t < RING_T);
    if (this.drops.length && this.drops[0].t >= DROP_T) this.drops = this.drops.filter((d) => d.t < DROP_T);
    if (this.floats.length && this.floats[0].t >= FLOAT_T) this.floats = this.floats.filter((f) => f.t < FLOAT_T);
    this.shake = Math.max(0, this.shake - dt * 3);
  }

  /**
   * Cheap signature of everything the dynamic canvas shows. NaN while anything is animating.
   * When it matches the last drawn frame, the canvas is left untouched: on phones the cost of an
   * idle frame is mostly the compositor uploading the full-screen canvas, not the drawing itself.
   */
  private frameSig(st: DrawState): number {
    this.sigCore = NaN;
    if (this.cueFxBusy() || this.fx.busy || this.feelBusy || this.camBusy || (st.cam !== undefined && st.cam >= 0 && !st.reducedMotion)) return NaN;
    if (this.rack || this.hitLive || this.rings.length || this.drops.length || this.floats.length || this.praises.length || this.confetti.length || this.follow || this.shake > 0 || this.cueAnim.easing) return NaN;
    this.drawSt = st;
    if (this.painter.pending(this.onTable)) return NaN;
    const v = this.view;
    let h = 0x2545f491;
    const mix = (x: number) => {
      h = Math.imul(h ^ (x | 0), 0x01000193);
    };
    mix(this.canvas.width);
    mix(this.canvas.height);
    mix(Math.round(v.s * 1e4));
    mix(Math.round(v.e * 8));
    mix(Math.round(v.f * 8));
    for (const b of st.balls) {
      if (!b.on) {
        mix(-1);
        continue;
      }
      mix(Math.round(st.px[b.n] * 16));
      mix(Math.round(st.py[b.n] * 16));
    }
    const c = st.cue;
    if (c && c.show) {
      mix(Math.round(c.ang * 2e4));
      mix(Math.round(c.pull * 8));
      mix(Math.round(c.alpha * 64));
      const l = c.look;
      mix(strHash(l.butt + l.wrap + l.shaft + l.accent + (l.accent2 ?? '') + l.ferrule + l.tip + (l.pattern ?? '') + (l.tier ?? '')));
    } else mix(-2);
    const g = st.guide;
    if (g) {
      if (g.g !== this.sigGuide) {
        this.sigGuide = g.g;
        this.sigGen++;
      }
      mix(this.sigGen);
      mix(g.mode.length);
      mix(g.legal ? 1 : 0);
      mix((g.pot ?? -1) + 3);
    } else mix(-3);
    mix(st.ownBalls.length);
    for (const n of st.ownBalls) mix(n);
    mix(st.callPocket + 5);
    mix(st.callKind === '8' ? 1 : st.callKind === 'bank' ? 2 : 0);
    mix(st.bih.length + (st.bihActive ? 16 : 0));
    if (st.bihGhost) {
      mix(Math.round(st.bihGhost.x * 8));
      mix(Math.round(st.bihGhost.y * 8));
    }
    for (const z of st.zones) {
      mix(Math.round(z.x));
      mix(Math.round(z.y));
      mix(Math.round(z.r));
      mix(z.color.length);
    }
    mix(st.targetPocket + 7);
    mix(st.reducedMotion ? 1 : 0);
    mix(this.clarity ? 1 : 0);
    this.sigCore = h;
    mix(Math.round(this.breath.v * 12));
    // the only idle animation left: a slow pulse on a called / target pocket, at 15 fps
    if (!st.reducedMotion && (st.targetPocket >= 0 || (st.callPocket >= 0 && st.callKind))) mix(Math.floor(st.time * 15));
    return h;
  }

  /**
   * V17: the first draws of a match are staged, so no single task is the whole first frame (it was about
   * 500 ms at 4x): the HUD and any intro card paint first, then the table bake and its backdrop, then the rest.
   */
  private stage = 0;
  /** the staged first draws are over (a table held behind an intro card keeps drawing until then) */
  get warm(): boolean {
    return this.stage >= 3;
  }
  /** V26: the frame signature without the idle breath and pocket pulse (equal: the frame is only a breath) */
  private sigCore = NaN;
  private lastCore = NaN;
  /** V26: how long the last painted frame took (ms), for the recorder's back-off */
  drawMs = 0;
  draw(st: DrawState): void {
    const n = this.stats.drawn;
    const t0 = frameTap.fn ? performance.now() : 0;
    this.paint(st);
    if (this.stats.drawn !== n && frameTap.fn) {
      try {
        this.drawMs = performance.now() - t0;
        frameTap.work = this.drawMs;
        frameTap.minor = this.sigCore === this.lastCore && this.sigCore === this.sigCore;
        this.lastCore = this.sigCore;
        frameTap.table = this.view.outer();
        frameTap.fn();
      } catch {
        frameTap.fn = null;
      }
    }
  }
  private paint(st: DrawState): void {
    if (this.stage < 2) {
      if (this.stage++) {
        this.ensureLayer();
        if (this.bg) this.paintBg();
      }
      this.lastSig = NaN;
      return;
    }
    this.stage = 3;
    this.breathe(st);
    this.feel(st);
    const sig = this.frameSig(st);
    if (sig === this.lastSig) {
      this.stats.skipped++;
      this.idleFrames++;
      this.refreshStaleLayer();
      if (sig === this.lastSig) return;
    }
    this.idleFrames = 0;
    this.lastSig = sig;
    this.stats.drawn++;
    this.rm = st.reducedMotion;
    this.fx.rm = this.rm;
    this.fx.lite = this.lite;
    const ctx = this.ctx;
    const dpr = this.dpr;
    const v = this.view;
    this.ensureLayer();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    let ox = 0;
    let oy = 0;
    if (this.shake > 0 && !st.reducedMotion) {
      ox = Math.sin(st.time * 90) * this.shake * 5;
      oy = Math.cos(st.time * 77) * this.shake * 4;
    }
    // hard-stroke camera kick: a quick push along the shot with a tiny zoom punch, then a soft settle
    let ks = 0;
    if (this.kick.t < KICK_T && !st.reducedMotion) {
      const u = this.kick.t / KICK_T;
      const e = (u < 0.22 ? u / 0.22 : (1 - (u - 0.22) / 0.78) ** 2) * this.kick.k;
      ox += this.kick.dx * 2.4 * e;
      oy += this.kick.dy * 2.4 * e;
      ks = 0.008 * e;
    }
    // V26 shot cam: on clutch slow-mo the camera pushes in on the pocket (compositor transform only, never a re-bake)
    const camK = this.stepCam(st);
    if (camK > 0 && this.bg) {
      const P = POCKETS[this.camP];
      const ps = v.toScreen(P.x, P.y);
      const s1 = 1 + CAM_ZOOM * camK;
      // a scale about the pocket is a scale about the canvas centre plus a shift (the recorder reads this form)
      ox += (ps.x - this.cssW / 2) * (1 - s1);
      oy += (ps.y - this.cssH / 2) * (1 - s1);
      ks = (1 + ks) * s1 - 1;
    }
    if (this.bg) {
      // the table is static: shake moves both canvases with a compositor transform
      this.paintBg();
      const tr = ox || oy || ks ? `translate(${ox.toFixed(1)}px,${oy.toFixed(1)}px)${ks ? ` scale(${(1 + ks).toFixed(4)})` : ''}` : '';
      if (tr !== this.lastTr) {
        this.canvas.style.transform = tr;
        this.bg.style.transform = tr;
        this.lastTr = tr;
      }
      ox = oy = 0;
    } else {
      const o = v.outer();
      ctx.fillStyle = 'rgba(8,4,16,0.45)';
      roundRectPath(ctx, (o.x + 4 + ox) * dpr, (o.y + 10 + oy) * dpr, o.w * dpr, o.h * dpr, 22 * dpr);
      ctx.fill();
    }

    const T = (ctx2: CanvasRenderingContext2D) => {
      v.apply(ctx2, dpr);
      if (ox || oy) {
        const m = ctx2.getTransform();
        m.e += ox * dpr;
        m.f += oy * dpr;
        ctx2.setTransform(m);
      }
    };
    T(ctx);
    if (!this.bg) ctx.drawImage(this.layer!, -RAIL, -RAIL, W + 2 * RAIL, H + 2 * RAIL);

    // kitchen tint during ball in hand after a break foul
    if (st.bih === 'kitchen' && st.bihActive) {
      ctx.fillStyle = 'rgba(73,228,210,0.08)';
      ctx.fillRect(0, 0, HEAD_STRING, H);
      ctx.strokeStyle = 'rgba(73,228,210,0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(HEAD_STRING, 0);
      ctx.lineTo(HEAD_STRING, H);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // lesson zones and target pocket
    for (const z of st.zones) {
      ctx.fillStyle = z.color.replace('1)', '0.12)');
      ctx.strokeStyle = z.color;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const ringT = st.reducedMotion ? -1 : st.time;
    if (st.targetPocket >= 0) this.pocketRing(st.targetPocket, '#ffc45f', ringT, 1);
    if (st.callPocket >= 0 && st.callKind) this.pocketRing(st.callPocket, st.callKind === '8' ? '#ffc45f' : '#b68cff', ringT, 1.25, st.callKind === '8' ? '8' : 'B');

    // own-group rings while aiming
    if (st.ownBalls.length) {
      ctx.strokeStyle = 'rgba(255,196,95,0.5)';
      ctx.lineWidth = 2.2;
      for (const n of st.ownBalls) {
        const b = st.balls[n];
        if (!b.on) continue;
        ctx.beginPath();
        ctx.arc(st.px[n], st.py[n], R + 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (st.guide) {
      // V24: the aim line fades in as a turn begins
      const ga = this.guideT < GUIDE_IN_T ? guideAlpha(this.guideT) : 1;
      if (ga < 1) ctx.globalAlpha = ga;
      this.drawGuide(st);
      ctx.globalAlpha = 1;
    }

    if (st.bihGhost) {
      ctx.strokeStyle = 'rgba(255,107,107,0.95)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(st.bihGhost.x, st.bihGhost.y, R, 0, Math.PI * 2);
      ctx.moveTo(st.bihGhost.x - 7, st.bihGhost.y - 7);
      ctx.lineTo(st.bihGhost.x + 7, st.bihGhost.y + 7);
      ctx.moveTo(st.bihGhost.x + 7, st.bihGhost.y - 7);
      ctx.lineTo(st.bihGhost.x - 7, st.bihGhost.y + 7);
      ctx.stroke();
    }
    // ball in hand halo
    if (st.bihActive && st.balls[0].on) {
      ctx.strokeStyle = 'rgba(255,242,216,0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(st.px[0], st.py[0], R + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // V24: a held cue ball lifts off the cloth (its shadow drifts and softens), then settles when it is let go
    if ((this.lift.v !== 0 || this.lift.held) && st.balls[0].on) drawLift(ctx, st.px[0], st.py[0], this.lift.v, R);

    this.drawCushionHits();
    this.fx.drawUnder(ctx);

    // balls, shadows, occlusion, pocket drops (screen space so the light stays fixed)
    this.drawBalls(st, ox, oy);

    // cue stick
    T(ctx);
    this.drawChalk();
    if (st.cue && st.cue.show && st.balls[0].on) {
      const c = st.cue;
      let shown: number;
      if (c.stroke) {
        // a stroke in flight: draw the controller's timeline exactly (the tip meets the ball on the contact frame)
        const a = this.cueAnim;
        a.stroke = true;
        a.peak = Math.max(a.peak, c.pull);
        a.easing = false;
        a.prev = c.pull;
        a.t = st.time;
        shown = a.shown = st.reducedMotion ? 0 : c.pull;
      } else shown = this.strokePull(c.pull, st.time, st.reducedMotion) + this.breath.v;
      // forward-stroke speed: one or two faint after-images between last frame's cue and this one
      const dp = this.prevShown - shown;
      if (c.stroke && dp > 7 && !this.lite && !st.reducedMotion) {
        this.drawCue(c.ang, shown + dp * 0.62, c.look, c.alpha * 0.16, st.px[0], st.py[0], false);
        this.drawCue(c.ang, shown + dp * 0.3, c.look, c.alpha * 0.28, st.px[0], st.py[0], false);
      }
      this.drawCue(c.ang, shown, c.look, c.alpha, st.px[0], st.py[0]);
      this.prevShown = c.stroke ? shown : NaN;
      const lc = this.lastCue;
      if (lc) {
        lc.ang = c.ang;
        lc.drop = lc.pull - c.pull;
        lc.pull = c.pull;
        lc.look = c.look;
        lc.alpha = c.alpha;
        lc.x = st.px[0];
        lc.y = st.py[0];
      } else this.lastCue = { ang: c.ang, pull: c.pull, drop: 0, look: c.look, alpha: c.alpha, x: st.px[0], y: st.py[0] };
    } else if (this.lastCue) {
      // the cue just struck: drive through the contact point with a little overshoot, settle, then fade.
      // Only after a stroke (never when the cue is simply hidden); never in reduced motion.
      const a = this.cueAnim;
      const lc = this.lastCue;
      // (V10: only a contact reported by cueStrike follows through; the cue is never guessed to have struck)
      const pow = this.strikePow;
      if (pow >= 0 && !st.reducedMotion) {
        const f = this.follow;
        if (f) {
          f.ang = lc.ang;
          f.look = lc.look;
          f.x = lc.x;
          f.y = lc.y;
          f.t = 0;
          f.alpha = lc.alpha;
          f.pow = pow;
        } else this.follow = { ang: lc.ang, look: lc.look, x: lc.x, y: lc.y, t: 0, alpha: lc.alpha, pow };
        this.startStrikeFx(lc.ang, lc.x, lc.y, lc.look, pow);
      } else this.prevShown = NaN;
      this.strikePow = -1;
      this.lastCue = null;
      a.shown = a.prev = a.peak = 0;
      a.stroke = a.easing = false;
      a.t = -1;
    } else this.strikePow = -1;
    if (this.follow) {
      // follow-through: contact (pull -4), an ease-out-back push past the ball, a short settle, then a fade
      const f = this.follow;
      const push = Scene.followPush(f.pow);
      const reach = 12 + 28 * f.pow;
      let d: number;
      let fade = 1;
      if (f.t < push) d = reach * easeOutBack(f.t / push);
      else if (f.t < push + 0.08) d = reach * (1 - 0.22 * easeInOut((f.t - push) / 0.08));
      else {
        const u = Math.min(1, (f.t - push - 0.08) / 0.2);
        d = reach * (0.78 - 0.12 * u);
        fade = 1 - easeInOut(u);
      }
      const shown = -4 - d;
      const dp = this.prevShown - shown;
      if (dp > 7 && !this.lite) this.drawCue(f.ang, shown + dp * 0.4, f.look, f.alpha * 0.22, f.x, f.y, false);
      this.prevShown = f.t < push ? shown : NaN;
      this.drawCue(f.ang, shown, f.look, f.alpha * fade, f.x, f.y);
    }
    this.drawStrikeFx();

    // effects
    // ball-ball contact flashes
    this.drawHits(ox, oy);
    T(ctx);
    this.fx.drawOver(ctx, 1 / v.s);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.fx.screenBusy) {
      const fx = this.fx;
      const bx = (v.a * fx.bloomX + v.c * fx.bloomY + v.e + ox) * dpr;
      const by = (v.b * fx.bloomX + v.d * fx.bloomY + v.f + oy) * dpr;
      fx.drawScreen(ctx, this.canvas.width, this.canvas.height, bx, by, R * v.s * dpr);
    }
    // floats: upright text in screen space
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of this.floats) {
      const p = v.toScreen(f.x, f.y);
      p.x += f.ox ?? 0;
      p.y += f.oy ?? 0;
      const k = f.t / FLOAT_T;
      const a = k < 0.1 ? k / 0.1 : k > 0.72 ? (1 - k) / 0.28 : 1;
      // pop in with a little overshoot, drift up, fade
      const sc = st.reducedMotion ? 1 : k < 0.16 ? 0.4 + 0.6 * easeBack(k / 0.16) : 1;
      const yy = p.y - 18 - (st.reducedMotion ? 0 : easeOut(k) * 30);
      ctx.globalAlpha = Math.max(0, a);
      ctx.save();
      ctx.translate(p.x, yy);
      ctx.scale(sc, sc);
      ctx.font = `italic 800 ${Math.round((24 + 6 * Math.min(1, v.s)) * (f.size ?? 1))}px "Barlow Condensed", "Arial Narrow", sans-serif`;
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(23,17,39,0.9)';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    if (camK > 0 && this.bg) {
      // a slightly darker edge while the camera is in
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 0.5 * camK;
      ctx.drawImage(this.camVig(), 0, 0, this.canvas.width, this.canvas.height);
      ctx.globalAlpha = 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (this.praises.length) {
      const b = this.praiseBox();
      if (b) drawPraise(ctx, this.praises[0], b.x, b.y, b.k, dpr, st.reducedMotion);
    }
    if (this.confetti.length && !st.reducedMotion) {
      for (const c of this.confetti) {
        if (c.t < 0) continue;
        ctx.globalAlpha = c.t > 2 ? Math.max(0, (2.6 - c.t) / 0.6) : 1;
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.r);
        ctx.scale(1, Math.cos(c.r * 1.7));
        ctx.fillStyle = c.c;
        if (c.kind === 1) {
          // a brass coin: a disc with a bright rim
          ctx.beginPath();
          ctx.arc(0, 0, c.w / 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff0b8';
          ctx.fillRect(-c.w * 0.3, -c.w * 0.12, c.w * 0.6, c.w * 0.24);
        } else ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
  }

  /** V26 shot cam: 0 at rest, 1 fully pushed in on `camP`; eased in, punched back out */
  private cam = { k: 0, t: -1 };
  private camP = 0;
  private get camBusy(): boolean {
    return this.cam.k > 0;
  }
  private stepCam(st: DrawState): number {
    const c = this.cam;
    const dt = c.t < 0 ? 0 : Math.max(0, Math.min(0.1, st.time - c.t));
    c.t = st.time;
    const on = st.cam !== undefined && st.cam >= 0 && !st.reducedMotion && !!POCKETS[st.cam];
    if (on) this.camP = st.cam!;
    if (st.reducedMotion) return (c.k = 0);
    const target = on ? 1 : 0;
    // in over ~0.45 s (ease toward), out in a quick punch (~0.16 s)
    const tau = on ? 0.16 : 0.055;
    c.k += (target - c.k) * (dt > 0 ? 1 - Math.exp(-dt / tau) : 0);
    if (Math.abs(target - c.k) < 0.004) c.k = target;
    return c.k;
  }
  private camVigImg: HTMLCanvasElement | null = null;
  private camVig(): HTMLCanvasElement {
    if (this.camVigImg) return this.camVigImg;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(64, 64, 30, 64, 64, 92);
    gr.addColorStop(0, 'rgba(4,2,10,0)');
    gr.addColorStop(0.6, 'rgba(4,2,10,0.35)');
    gr.addColorStop(1, 'rgba(4,2,10,0.85)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    return (this.camVigImg = c);
  }

  /** follow-through: push (ease-out-back, 120-160 ms), settle 80 ms, fade 200 ms */
  static followPush(pow: number): number {
    return 0.12 + 0.04 * pow;
  }
  static followDur(pow: number): number {
    return Scene.followPush(pow) + 0.28;
  }

  /**
   * The pull to draw this frame. While aiming, the visible cue eases toward the controller's pull (a short
   * 35 ms smoothing, presentation only); a forward stroke is drawn exactly as given so the visible tip
   * reaches the cue ball on the contact frame; a cancelled pull (the controller drops to 0 from a held
   * pull) eases back to the aim position. Static mode (reduced motion, low quality): no lead-in, the cue
   * follows the input directly and stays still through the stroke.
   */
  private strokePull(raw: number, time: number, still: boolean): number {
    const a = this.cueAnim;
    const dt = a.t < 0 ? 0 : Math.max(0, Math.min(0.1, time - a.t));
    a.t = time;
    const prev = a.prev;
    a.prev = raw;
    // the cue at rest (or a cancelled pull) is exactly 0; a stroke in flight never is
    if (raw === 0) {
      a.stroke = false;
      a.peak = 0;
    }
    // V10: strokes are flagged by the controller (DrawState.cue.stroke) and drawn exactly by the caller; the
    // old jump heuristics are gone (a quick first pull used to read as a stroke and lose its smoothing).
    // A drop from a held pull that does not land on 0 still reads as a stroke for hosts without the flag.
    if (!a.stroke && prev >= 6 && raw < prev - 6 && raw !== 0) {
      a.stroke = true;
      a.peak = Math.max(raw, prev);
    }
    if (a.stroke) {
      a.peak = Math.max(a.peak, raw);
      a.easing = false;
      if (still) return (a.shown = 0);
      return (a.shown = raw);
    }
    if (still) {
      a.easing = false;
      return (a.shown = raw);
    }
    const cancel = raw === 0 && a.shown > 0.05;
    const tau = cancel ? 0.09 : 0.035;
    const k = dt > 0 ? 1 - Math.exp(-dt / tau) : 1;
    a.shown += (raw - a.shown) * k;
    if (Math.abs(raw - a.shown) < 0.05) a.shown = raw;
    a.easing = a.shown !== raw;
    return a.shown;
  }

  /** the DrawState being drawn (for the allocation-free onTable predicate) */
  private drawSt: DrawState | null = null;
  private onTable = (n: number): boolean => {
    const st = this.drawSt;
    return !!st && st.balls[n].on && !this.hidden.has(n);
  };
  /** per-frame ball centres in device px (fixed buffers) */
  private bx = new Float32Array(16);
  private by = new Float32Array(16);
  /** per-frame smear scratch: screen speed, then its x and y parts */
  private smearV = new Float32Array(48);

  /**
   * Balls in screen space (the light is fixed to the screen): soft cast shadows that lean away from the
   * lamp over the table centre, occlusion where two balls touch, light motion blur on fast balls, the
   * sprites at whole device pixels, then the pocket drops.
   */
  private drawBalls(st: DrawState, ox: number, oy: number): void {
    const ctx = this.ctx;
    const v = this.view;
    const dpr = this.dpr;
    const pt = this.painter;
    const S = pt.size;
    const snap = dpr >= 1.5;
    this.drawSt = st;
    pt.update(this.onTable);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const bx = this.bx;
    const by = this.by;
    for (let n = 0; n < 16; n++) {
      const x = st.px[n];
      const y = st.py[n];
      bx[n] = (v.a * x + v.c * y + v.e + ox) * dpr;
      by[n] = (v.b * x + v.d * y + v.f + oy) * dpr;
    }
    const cX = (v.a * (W / 2) + v.c * (H / 2) + v.e + ox) * dpr;
    const cY = (v.b * (W / 2) + v.d * (H / 2) + v.f + oy) * dpr;
    const sh = pt.shadow;
    if (sh) {
      const half = sh.width / 2;
      const lean = 0.0055;
      // V24: the shadow also stretches away from the lamp over the table centre (longer toward the rails)
      const reach = 1 / Math.max(1, Math.hypot(cX, cY) * 0.9);
      for (let n = 0; n < 16; n++) {
        if (!this.onTable(n)) continue;
        if (this.rack) {
          // V26 rack-in: the shadow starts wide and faint and tightens as the ball lands
          const u = this.rackU(n);
          if (u <= 0) continue;
          if (u < 1) {
            const e = 1 - (1 - u) * (1 - u);
            const k = 1.5 - 0.5 * e;
            ctx.globalAlpha = 0.35 + 0.65 * e;
            ctx.drawImage(sh, bx[n] + pt.shadowOff.x * (1 + 2 * (1 - e)) - half * k, by[n] + pt.shadowOff.y * (1 + 2 * (1 - e)) - half * k, sh.width * k, sh.height * k);
            ctx.globalAlpha = 1;
            continue;
          }
        }
        const X = bx[n];
        const Y = by[n];
        const dx = X - cX;
        const dy = Y - cY;
        const dl = Math.hypot(dx, dy);
        const tx = X + pt.shadowOff.x + dx * lean;
        const ty = Y + pt.shadowOff.y + dy * lean;
        const st = Math.min(0.3, dl * reach * 0.32);
        if (st < 0.02) {
          ctx.drawImage(sh, tx - half, ty - half);
          continue;
        }
        const ux = dx / dl;
        const uy = dy / dl;
        // scale by 1 + st along (ux, uy), 1 across, about the shadow centre; nudged outward by the extra length
        ctx.setTransform(1 + st * ux * ux, st * ux * uy, st * ux * uy, 1 + st * uy * uy, tx + ux * half * st * 0.35, ty + uy * half * st * 0.35);
        ctx.drawImage(sh, -half, -half);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    // occlusion between touching or nearly touching balls, under both
    const ao = pt.aoSprite;
    if (ao) {
      const aw = ao.width / 2;
      const lim = 2.3 * R;
      for (let i = 0; i < 16; i++) {
        if (!this.onTable(i)) continue;
        for (let j = i + 1; j < 16; j++) {
          if (!this.onTable(j)) continue;
          const dx = st.px[i] - st.px[j];
          const dy = st.py[i] - st.py[j];
          const d2 = dx * dx + dy * dy;
          if (d2 > lim * lim) continue;
          // V26 rack-in: no contact shade until both balls have landed
          if (this.rack && (this.rackU(i) < 1 || this.rackU(j) < 1)) continue;
          const d = Math.sqrt(d2);
          const a = Math.max(0, Math.min(1, 1 - (d - 2 * R) / (0.3 * R)));
          if (a <= 0.02) continue;
          ctx.globalAlpha = a * 0.85;
          ctx.drawImage(ao, (bx[i] + bx[j]) / 2 - aw, (by[i] + by[j]) / 2 - aw);
        }
      }
      ctx.globalAlpha = 1;
    }
    const half = S / 2;
    if (!st.reducedMotion && !this.lite) {
      // V24 motion smear: each fast ball leaves a short trail of fading copies of its own sprite along its last
      // frame and a bit of travel (close enough together to read as one streak), under all balls
      // a busy table (the break) draws each streak in two copies instead of four: the same length and weight
      const thr = 4 * dpr;
      const sv = this.smearV;
      let fast = 0;
      for (let n = 0; n < 16; n++) {
        sv[n] = 0;
        if (!this.onTable(n)) continue;
        const b = st.balls[n];
        const svx = ((v.a * b.vx + v.c * b.vy) * dpr) / 60;
        const svy = ((v.b * b.vx + v.d * b.vy) * dpr) / 60;
        const sp = Math.hypot(svx, svy);
        if (sp <= thr) continue;
        sv[n] = sp;
        sv[n + 16] = svx;
        sv[n + 32] = svy;
        fast++;
      }
      // V26 (MV17): one tapered capsule per fast ball (a baked gradient sprite, stretched along the velocity) instead of
      // the stacked copies, which read as strobing; one drawImage per ball
      const A = smearAlphas(fast);
      for (let n = 0; fast && n < 16; n++) {
        const sp = sv[n];
        if (!sp) continue;
        const k = Math.min(1, (sp - thr) / (8 * dpr));
        const len = Math.min(sp * 1.25, S * 1.3) + S * 0.35;
        const ux = sv[n + 16] / sp;
        const uy = sv[n + 32] / sp;
        const tr = this.trailSprite(n, S);
        const tail = tr.width - S / 2;
        const fx = len / tail;
        ctx.globalAlpha = Math.min(0.6, A[0] * 1.7) * k;
        ctx.setTransform(ux * fx, uy * fx, -uy, ux, bx[n], by[n]);
        ctx.drawImage(tr, -tail, -tr.height / 2);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
    }
    for (let n = 0; n < 16; n++) {
      if (!this.onTable(n)) continue;
      if (this.rack) {
        const u = this.rackU(n);
        if (u <= 0) continue;
        if (u < 1) {
          const e = 1 - (1 - u) * (1 - u);
          const sz = S * (1.25 - 0.25 * e);
          ctx.globalAlpha = Math.min(1, u * 3);
          ctx.drawImage(pt.sprite(n), bx[n] - sz / 2, by[n] - sz / 2, sz, sz);
          ctx.globalAlpha = 1;
          continue;
        }
      }
      let X = bx[n] - half;
      let Y = by[n] - half;
      if (snap) {
        X = Math.round(X);
        Y = Math.round(Y);
      }
      ctx.drawImage(pt.sprite(n), X, Y);
    }
    if (this.rack) this.drawRackFrame(ox, oy);
    if (this.rings.length || this.drops.length) this.drawPots(st, ox, oy);
  }

  /**
   * Pocket drops: the ball rolls over the lip along its entry line and falls (gravity ease-in), clipped to the
   * pocket hole plus the table side, so it slides under the far lip instead of shrinking on top of the rail. It
   * darkens with depth and rattles a little when it came in at an angle. A short warm flicker runs along the
   * far side of the liner (gold for the 8).
   */
  private drawPots(st: DrawState, ox: number, oy: number): void {
    const ctx = this.ctx;
    const v = this.view;
    const dpr = this.dpr;
    const S = this.painter.size;
    const tableT = () => ctx.setTransform(v.a * dpr, v.b * dpr, v.c * dpr, v.d * dpr, (v.e + ox) * dpr, (v.f + oy) * dpr);
    for (const r of this.rings) {
      const P = POCKETS[r.p];
      const rad = P.corner ? 22 : 20;
      const k = Math.min(1, r.t / RING_T);
      let ux = P.x - W / 2;
      let uy = P.y - H / 2;
      const ul = Math.hypot(ux, uy) || 1;
      ux /= ul;
      uy /= ul;
      const ang = Math.atan2(uy, ux);
      const flick = this.rm ? 1 : 0.75 + 0.25 * Math.sin(r.t * 95);
      tableT();
      ctx.globalAlpha = (1 - k) * (1 - k) * flick * (r.gold ? 0.85 : 0.55);
      ctx.strokeStyle = r.gold ? '#ffd56a' : '#ffd9ae';
      ctx.lineWidth = r.gold ? 2.2 : 1.6;
      ctx.beginPath();
      ctx.arc(P.x, P.y, rad - 0.6, ang - 1.05, ang + 1.05);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (const d of this.drops) {
      const P = POCKETS[d.p];
      const rad = P.corner ? 22 : 20;
      const k = Math.min(1, d.t / DROP_T);
      let ux = P.x - d.x;
      let uy = P.y - d.y;
      let ul = Math.hypot(ux, uy);
      if (ul < 0.5) {
        ux = P.x - W / 2;
        uy = P.y - H / 2;
        ul = Math.hypot(ux, uy);
      }
      ux /= ul;
      uy /= ul;
      // ideal entry: straight into a corner from the table centre, square into a side pocket
      let ix = P.corner ? P.x - W / 2 : 0;
      let iy = P.corner ? P.y - H / 2 : Math.sign(P.y - H / 2);
      const il = Math.hypot(ix, iy) || 1;
      ix /= il;
      iy /= il;
      const off = Math.abs(ux * iy - uy * ix);
      const e = k * k;
      const ex = P.x + ux * rad * 0.6;
      const ey = P.y + uy * rad * 0.6;
      let x = d.x + (ex - d.x) * e;
      let y = d.y + (ey - d.y) * e;
      if (off > 0.3) {
        const lat = Math.sin(k * 40) * (1 - k) * (1 - k) * R * 0.14 * Math.min(1, (off - 0.3) * 3);
        x += -uy * lat;
        y += ux * lat;
      }
      ctx.save();
      tableT();
      // clip: the hole's far half plus everything on the table side of the line through the hole centre
      // (one simple outline, so the clip never depends on winding)
      const wx = -uy,
        wy = ux;
      const aw = Math.atan2(wy, wx);
      ctx.beginPath();
      ctx.moveTo(P.x + wx * 200, P.y + wy * 200);
      ctx.lineTo(P.x + wx * rad, P.y + wy * rad);
      ctx.arc(P.x, P.y, rad, aw, aw - Math.PI, true);
      ctx.lineTo(P.x - wx * 200, P.y - wy * 200);
      ctx.lineTo(P.x - wx * 200 - ux * 400, P.y - wy * 200 - uy * 400);
      ctx.lineTo(P.x + wx * 200 - ux * 400, P.y + wy * 200 - uy * 400);
      ctx.closePath();
      ctx.clip();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const X = (v.a * x + v.c * y + v.e + ox) * dpr;
      const Y = (v.b * x + v.d * y + v.f + oy) * dpr;
      // V24: shrinks and darkens on a smooth curve as it sinks (perspective plus the hole's shade), fading out at the bottom
      const sk = k * k * (3 - 2 * k);
      const sz = S * (1 - 0.42 * sk);
      ctx.globalAlpha = k > 0.8 ? Math.max(0, 1 - (k - 0.8) / 0.2) : 1;
      ctx.drawImage(this.painter.sprite(d.n), X - sz / 2, Y - sz / 2, sz, sz);
      // depth: the ball darkens as it sinks below the cloth
      ctx.globalCompositeOperation = 'source-atop';
      ctx.globalAlpha = Math.min(0.92, sk * 1.1);
      ctx.fillStyle = '#05030a';
      ctx.beginPath();
      ctx.arc(X, Y, sz / 2 + 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /** ball-ball contact flashes: one additive sprite at the touch point, two frames long */
  private drawHits(ox: number, oy: number): void {
    if (!this.hitLive) return;
    const fl = this.painter.flash;
    if (!fl) return;
    const ctx = this.ctx;
    const v = this.view;
    const dpr = this.dpr;
    const a = this.hits;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < HIT_N; i++) {
      const o = i * 4;
      const t = a[o + 2];
      if (t >= HIT_T) continue;
      const k = a[o + 3];
      const x = a[o];
      const y = a[o + 1];
      const X = (v.a * x + v.c * y + v.e + ox) * dpr;
      const Y = (v.b * x + v.d * y + v.f + oy) * dpr;
      const sz = fl.width * (0.7 + 0.5 * k);
      ctx.globalAlpha = Math.min(1, (0.35 + 0.65 * k) * (1 - (t / HIT_T) * 0.55));
      ctx.drawImage(fl, X - sz / 2, Y - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /**
   * V26: the HUD pieces over the table (power strip, spin pad, scoreboard, top buttons, control row) in canvas CSS px,
   * read once per layout; looked for again at most once a second while none is found
   */
  private sideRect: Rect[] | undefined;
  private sideAt = 0;
  private sideCol(): Rect[] {
    const now = performance.now();
    if (this.sideRect !== undefined && (this.sideRect.length || now - this.sideAt < 1000)) return this.sideRect;
    this.sideAt = now;
    const out: Rect[] = [];
    this.sideRect = out;
    try {
      const root = this.canvas.closest('.match') ?? this.canvas.parentElement;
      if (!root) return out;
      const c = this.canvas.getBoundingClientRect();
      const els = root.querySelectorAll('.side > *, .mt-top > *, .ctrl > *');
      for (let i = 0; i < els.length; i++) {
        const el = els[i] as HTMLElement;
        if (!el.offsetParent) continue;
        const a = el.getBoundingClientRect();
        if (a.width && a.height) out.push({ x: a.left - c.left, y: a.top - c.top, w: a.width, h: a.height });
      }
    } catch {
      /* no HUD: canvas-only clamping */
    }
    return out;
  }
  private pocketRing(p: number, color: string, time: number, scale: number, label?: string): void {
    const ctx = this.ctx;
    const P = POCKETS[p];
    const pulse = time < 0 ? 0.85 : 0.72 + 0.28 * Math.sin((Math.floor(time * 15) / 15) * 3.6);
    ctx.strokeStyle = color;
    ctx.globalAlpha = pulse;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(P.x, P.y, 27 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    if (label) {
      // small upright badge just outside the rail; V26: on the felt side when that spot is off the canvas or under the
      // side HUD column (it was cut in half at the screen edge on the side pockets in portrait)
      const out = { x: P.x + Math.sign(P.x - W / 2) * 4, y: P.y + Math.sign(P.y - H / 2) * 30 };
      const v = this.view;
      const sp = badgeSpot(v.toScreen(P.x, P.y), v.toScreen(out.x, out.y), v.toScreen(W / 2, H / 2), this.cssW, this.cssH, this.sideCol(), 11, 26 + 27 * scale * v.s * 0.4);
      const m = ctx.getTransform();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#171127';
      ctx.font = '700 13px "DM Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, sp.x, sp.y + 0.5);
      ctx.setTransform(m);
    }
  }

  /** V26 motion trail sprites: a tapered capsule in the ball's colour, head at the right (baked per ball and size) */
  private trails: (HTMLCanvasElement | null)[] = [];
  private trailS = 0;
  private trailSprite(n: number, S: number): HTMLCanvasElement {
    if (this.trailS !== S) {
      this.trails = [];
      this.trailS = S;
    }
    const hit = this.trails[n];
    if (hit) return hit;
    const w = Math.max(4, Math.round(S * 2));
    const h = Math.max(2, Math.round(S));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    const hex = BALL_COLORS[n] ?? '#ffffff';
    const v = parseInt(hex.slice(1), 16);
    const rgb = `${(v >> 16) & 255},${(v >> 8) & 255},${v & 255}`;
    const hx = w - h / 2;
    const gr = g.createLinearGradient(0, 0, hx, 0);
    gr.addColorStop(0, `rgba(${rgb},0)`);
    gr.addColorStop(0.55, `rgba(${rgb},0.45)`);
    gr.addColorStop(1, `rgba(${rgb},0.95)`);
    g.fillStyle = gr;
    const r0 = h * 0.46;
    const r1 = h * 0.06;
    g.beginPath();
    g.moveTo(0, h / 2 - r1);
    g.lineTo(hx, h / 2 - r0);
    g.arc(hx, h / 2, r0, -Math.PI / 2, Math.PI / 2);
    g.lineTo(0, h / 2 + r1);
    g.closePath();
    g.fill();
    return (this.trails[n] = c);
  }

  /** V26: the illegal-contact mark, a red ring with a cross (baked once per ball size) */
  private crossImg: HTMLCanvasElement | null = null;
  private crossSprite(): HTMLCanvasElement {
    const px = Math.max(8, Math.round(R * 2.5 * this.view.s * this.dpr));
    if (this.crossImg && this.crossImg.width === px) return this.crossImg;
    const c = this.crossImg ?? document.createElement('canvas');
    c.width = c.height = px;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, px, px);
    const m = px / 2;
    const r = px * 0.4;
    const lw = Math.max(1.5, px * 0.075);
    g.lineCap = 'round';
    g.beginPath();
    g.arc(m, m, r, 0, Math.PI * 2);
    g.fillStyle = 'rgba(120,10,16,0.28)';
    g.fill();
    const k = r * 0.46;
    const path = () => {
      g.beginPath();
      g.arc(m, m, r, 0, Math.PI * 2);
      g.moveTo(m - k, m - k);
      g.lineTo(m + k, m + k);
      g.moveTo(m + k, m - k);
      g.lineTo(m - k, m + k);
    };
    path();
    g.strokeStyle = 'rgba(10,4,8,0.7)';
    g.lineWidth = lw * 2.1;
    g.stroke();
    path();
    g.strokeStyle = '#ff5a5a';
    g.lineWidth = lw;
    g.stroke();
    return (this.crossImg = c);
  }

  /** stroke a path twice: a dark halo, then the colour on top, so lines read on every felt */
  private haloStroke(color: string, widthPx: number, haloPx: number, haloAlpha = 0.5): void {
    const ctx = this.ctx;
    if (this.clarity) {
      // Table Clarity: wider line and a darker, wider halo
      widthPx *= 1.3;
      haloPx += 0.9;
      haloAlpha = Math.min(0.92, haloAlpha + 0.3);
    }
    const px = 1 / this.view.s;
    const keep = ctx.strokeStyle;
    ctx.strokeStyle = `rgba(8,6,14,${haloAlpha})`;
    ctx.lineWidth = (widthPx + haloPx * 2) * px;
    ctx.stroke();
    ctx.strokeStyle = color || keep;
    ctx.lineWidth = widthPx * px;
    ctx.stroke();
  }

  private drawGuide(st: DrawState): void {
    const ctx = this.ctx;
    const { g, mode, legal } = st.guide!;
    const c = { x: st.px[0], y: st.py[0] };
    const hit = g.hit;
    const lens = GUIDE_LENS[mode];
    const objLen = lens?.obj ?? 0;
    const cueLen = lens?.cue ?? 0;
    const rebLen = lens?.reb ?? 0;
    // static: an idle aim frame costs nothing to redraw (see frameSig)
    const pulse = 0.5;
    // widths are in screen pixels so the guide stays readable on small phones and dark cloths
    const px = (this.clarity ? 1.3 : 1) / this.view.s;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // aim line to the first contact: a dashed cream line with a dark halo
    const end = hit.kind === 'none' ? { x: c.x + Math.cos(st.cue?.ang ?? 0) * 900, y: c.y + Math.sin(st.cue?.ang ?? 0) * 900 } : { x: hit.x, y: hit.y };
    const ad = Math.hypot(end.x - c.x, end.y - c.y) || 1;
    const sx = c.x + ((end.x - c.x) / ad) * (R + 1);
    const sy = c.y + ((end.y - c.y) / ad) * (R + 1);
    const ex = end.x - ((end.x - c.x) / ad) * (hit.kind === 'ball' ? R : 0);
    const ey = end.y - ((end.y - c.y) / ad) * (hit.kind === 'ball' ? R : 0);
    // V26: Pro shows only the red cross for an illegal first contact (no faded line)
    if (legal || mode !== 'pro' || hit.kind !== 'ball') {
      ctx.setLineDash([9 * px, 6 * px]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      this.haloStroke(legal ? 'rgba(255,250,238,0.97)' : 'rgba(255,250,238,0.45)', 2.5, 1.2, legal ? 0.55 : 0.3);
      ctx.setLineDash([]);
    }
    if (hit.kind === 'ball') {
      const ob = st.balls[hit.ball];
      // not your ball (groups are set, or a drill names another target): V26: a red cross ring where the ghost ball would sit
      if (!legal) {
        const xs = this.crossSprite();
        const d = R * 2.5;
        ctx.drawImage(xs, hit.x - d / 2, hit.y - d / 2, d, d);
        return;
      }
      // ghost ball: crisp ring with a soft fill (fainter in Pro, which stops here)
      ctx.fillStyle = `rgba(255,248,232,${mode === 'pro' ? 0.06 : 0.12 + 0.05 * pulse})`;
      ctx.beginPath();
      ctx.arc(hit.x, hit.y, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(hit.x, hit.y, R, 0, Math.PI * 2);
      this.haloStroke(`rgba(110,240,226,${mode === 'pro' ? 0.65 : 0.9 + 0.1 * pulse})`, 2, 1.1, 0.5);
      if (mode === 'pro') return;
      // object ball heading: one steady line, bright for most of its length, easing out at the end.
      // Its length follows where the ball would really travel, kept long enough to read and never past the guide's reach.
      // V26 (PC-14): in the Full guide a straight pot runs the line all the way to the pocket mouth
      const ol = objLineLen(mode, ob.x, ob.y, g.ox, g.oy, g.oLen, objLen);
      const L = ol.len;
      const toPocket = ol.pocket >= 0;
      const x0 = ob.x + g.ox * (R + 1);
      const y0 = ob.y + g.oy * (R + 1);
      const x1 = ob.x + g.ox * L;
      const y1 = ob.y + g.oy * L;
      const halo = ctx.createLinearGradient(x0, y0, x1, y1);
      halo.addColorStop(0, 'rgba(8,6,14,0.55)');
      halo.addColorStop(0.8, 'rgba(8,6,14,0.4)');
      halo.addColorStop(1, toPocket ? 'rgba(8,6,14,0.25)' : 'rgba(8,6,14,0)');
      const grad = ctx.createLinearGradient(x0, y0, x1, y1);
      grad.addColorStop(0, 'rgba(255,250,238,0.98)');
      grad.addColorStop(0.8, 'rgba(255,250,238,0.9)');
      grad.addColorStop(1, toPocket ? 'rgba(255,250,238,0.55)' : 'rgba(255,250,238,0)');
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.strokeStyle = halo;
      ctx.lineWidth = 5 * px;
      ctx.stroke();
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.6 * px;
      ctx.stroke();
      if (toPocket) {
        // a soft tick across the mouth where the ball drops
        const tx = -g.oy * R * 1.1;
        const ty = g.ox * R * 1.1;
        ctx.beginPath();
        ctx.moveTo(x1 - tx, y1 - ty);
        ctx.lineTo(x1 + tx, y1 + ty);
        this.haloStroke('rgba(255,250,238,0.8)', 2.2, 1.1, 0.4);
      }
      // cue ball after contact: only for a real cut (on a near-full hit the tangent line points at nothing),
      // and as long as the cut sends it (the tangent speed grows with the cut angle)
      const adx = (hit.x - c.x) / ad;
      const ady = (hit.y - c.y) / ad;
      const sinCut = Math.abs(adx * g.oy - ady * g.ox);
      if ((g.cx || g.cy) && sinCut > 0.14) {
        const cl = cueLen * Math.min(1, 0.35 + sinCut * 1.1);
        const cx1 = hit.x + g.cx * cl;
        const cy1 = hit.y + g.cy * cl;
        const h2 = ctx.createLinearGradient(hit.x, hit.y, cx1, cy1);
        h2.addColorStop(0, 'rgba(8,6,14,0.42)');
        h2.addColorStop(1, 'rgba(8,6,14,0)');
        const g2 = ctx.createLinearGradient(hit.x, hit.y, cx1, cy1);
        g2.addColorStop(0, 'rgba(255,250,238,0.85)');
        g2.addColorStop(1, 'rgba(255,250,238,0)');
        ctx.beginPath();
        ctx.moveTo(hit.x + g.cx * (R * 0.6), hit.y + g.cy * (R * 0.6));
        ctx.lineTo(cx1, cy1);
        ctx.strokeStyle = h2;
        ctx.lineWidth = 4.6 * px;
        ctx.stroke();
        ctx.strokeStyle = g2;
        ctx.lineWidth = 2 * px;
        ctx.stroke();
      }
    } else if (hit.kind === 'rail' && mode !== 'pro') {
      const rx1 = hit.x + g.rx * rebLen;
      const ry1 = hit.y + g.ry * rebLen;
      const h3 = ctx.createLinearGradient(hit.x, hit.y, rx1, ry1);
      h3.addColorStop(0, 'rgba(8,6,14,0.42)');
      h3.addColorStop(1, 'rgba(8,6,14,0)');
      const g3 = ctx.createLinearGradient(hit.x, hit.y, rx1, ry1);
      g3.addColorStop(0, 'rgba(255,248,232,0.85)');
      g3.addColorStop(1, 'rgba(255,248,232,0)');
      ctx.beginPath();
      ctx.moveTo(hit.x, hit.y);
      ctx.lineTo(rx1, ry1);
      ctx.strokeStyle = h3;
      ctx.lineWidth = 4.6 * px;
      ctx.stroke();
      ctx.strokeStyle = g3;
      ctx.lineWidth = 2 * px;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hit.x, hit.y, R, 0, Math.PI * 2);
      this.haloStroke('rgba(255,248,232,0.85)', 1.8, 1.2, 0.4);
    }
  }

  /** Inlay marks on the forearm, matching the Cue Locker artwork. */
  private cuePattern(look: CueLook, x0: number, x1: number, width: (x: number) => number): void {
    const ctx = this.ctx;
    const a = look.accent;
    const b = look.accent2 ?? look.accent;
    const n = 5;
    ctx.save();
    ctx.lineWidth = 1.2;
    for (let i = 0; i < n; i++) {
      const x = x0 + ((i + 0.5) / n) * (x1 - x0);
      const w = width(x) * 0.8;
      ctx.fillStyle = i % 2 ? b : a;
      ctx.strokeStyle = i % 2 ? b : a;
      switch (look.pattern) {
        case 'bands':
        case 'rings':
          ctx.fillRect(x - 1.2, -w, 2.4, w * 2);
          break;
        case 'stripe':
          if (i === 0) ctx.fillRect(x0, -w * 0.25, x1 - x0, w * 0.5);
          break;
        case 'diamond':
        case 'mosaic':
        case 'crown':
          ctx.beginPath();
          ctx.moveTo(x - 4, 0);
          ctx.lineTo(x, -w);
          ctx.lineTo(x + 4, 0);
          ctx.lineTo(x, w);
          ctx.fill();
          break;
        case 'chevron':
          ctx.beginPath();
          ctx.moveTo(x - 2, -w);
          ctx.lineTo(x + 2.5, 0);
          ctx.lineTo(x - 2, w);
          ctx.stroke();
          break;
        case 'dots':
        case 'circuit':
          ctx.beginPath();
          ctx.arc(x, i % 2 ? -w * 0.4 : w * 0.4, 1.3, 0, Math.PI * 2);
          ctx.fill();
          break;
        case 'leaf':
        case 'wave':
          ctx.beginPath();
          ctx.ellipse(x, 0, 3.5, w * 0.6, 0.6, 0, Math.PI * 2);
          ctx.fill();
          break;
      }
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- V10 cue strike FX (no per-frame allocation)

  private updateCueFx(dt: number): void {
    if (this.flash.t < FLASH_T) this.flash.t += dt;
    if (this.kick.t < KICK_T) this.kick.t += dt;
    if (this.chalkLive) {
      const c = this.chalk;
      let live = false;
      const drag = Math.exp(-dt * 7);
      for (let i = 0; i < CHALK_N; i++) {
        const o = i * 6;
        if (c[o + 4] >= CHALK_T) continue;
        c[o] += c[o + 2] * dt;
        c[o + 1] += c[o + 3] * dt;
        c[o + 2] *= drag;
        c[o + 3] *= drag;
        c[o + 4] += dt;
        if (c[o + 4] < CHALK_T) live = true;
      }
      this.chalkLive = live;
    }
    if (this.cushLive) {
      const c = this.cush;
      let live = false;
      for (let i = 0; i < CUSH_N; i++) {
        if (c[i * 5 + 3] < CUSH_T) {
          c[i * 5 + 3] += dt;
          live = true;
        }
      }
      this.cushLive = live;
    }
  }

  /** start the strike FX at the contact point (cue ball centre minus the shot direction times R) */
  private startStrikeFx(ang: number, x: number, y: number, look: CueLook, pow: number): void {
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const cx = x - dx * R;
    const cy = y - dy * R;
    this.flash.t = 0;
    this.flash.x = cx;
    this.flash.y = cy;
    this.flash.k = 0.45 + 0.55 * pow;
    if (!this.lite) {
      // chalk dust kicks back off the tip and fans out sideways
      this.chalkCol = chalkDust(look.tip);
      const c = this.chalk;
      for (let i = 0; i < CHALK_N; i++) {
        const o = i * 6;
        const side = (i % 2 ? 1 : -1) * (0.8 + 0.5 * Math.random());
        const back = -0.15 + 0.55 * Math.random();
        const sp = (55 + 70 * Math.random()) * (0.55 + 0.7 * pow);
        c[o] = cx - dx * 2;
        c[o + 1] = cy - dy * 2;
        c[o + 2] = (-dx * back - dy * side) * sp;
        c[o + 3] = (-dy * back + dx * side) * sp;
        c[o + 4] = Math.random() * 0.06;
        c[o + 5] = 0.9 + Math.random() * 1.3;
      }
      this.chalkLive = true;
    }
    // V23: a shock ring opens from the tip; a firm stroke also throws hot sparks forward and gives the table a
    // short shake scaled by power (the fx layer and the shake both stay off in reduced motion)
    if (pow > 0.3) this.fx.ring(cx, cy, R * 0.35, R * (1.2 + 1.6 * pow), 0.18 + 0.1 * pow, pow > 0.8 ? C_WHITE : C_WARM, 1.2 + 1.6 * pow);
    if (pow > 0.7) {
      this.fx.sparks(cx, cy, dx, dy, Math.round(3 + 6 * (pow - 0.7) / 0.3), 1.1, 300 + 420 * pow, C_EMBER, 0.2, 1.5);
      if (!this.rm) this.addShake(0.12 + 0.5 * ((pow - 0.7) / 0.3));
    }
    if (pow > 0.55) {
      // a hard stroke punches the camera a touch along the shot
      const sd = this.view.dirToScreen(dx, dy);
      this.kick.t = 0;
      this.kick.k = (pow - 0.55) / 0.45;
      this.kick.dx = sd.x;
      this.kick.dy = sd.y;
    }
  }

  /** tip flash, in table space (call with the table transform applied); drawn over the cue */
  private drawStrikeFx(): void {
    const ctx = this.ctx;
    if (this.flash.t < FLASH_T) {
      const u = this.flash.t / FLASH_T;
      const img = this.flashSprite();
      const sz = R * (1.9 + 1.6 * this.flash.k) * (0.7 + 0.6 * u);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = this.flash.k * (1 - u) * (1 - u);
      ctx.drawImage(img, this.flash.x - sz / 2, this.flash.y - sz / 2, sz, sz);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
  }

  /** chalk puff, in table space; drawn under the cue so the follow-through passes over the dust */
  private drawChalk(): void {
    const ctx = this.ctx;
    if (this.chalkLive) {
      const c = this.chalk;
      ctx.fillStyle = this.chalkCol;
      for (let i = 0; i < CHALK_N; i++) {
        const o = i * 6;
        const a = c[o + 4];
        if (a >= CHALK_T) continue;
        const u = a / CHALK_T;
        ctx.globalAlpha = 0.6 * (1 - u) * (1 - u);
        const r = c[o + 5] * (1 + 1.6 * u);
        ctx.beginPath();
        ctx.arc(c[o], c[o + 1], r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  /** cushion ripples: a light pulse running both ways along the nose, and a brief dark dent (table space) */
  private drawCushionHits(): void {
    if (!this.cushLive) return;
    const ctx = this.ctx;
    const c = this.cush;
    const img = this.streakSprite();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < CUSH_N; i++) {
      const o = i * 5;
      const a = c[o + 3];
      if (a >= CUSH_T) continue;
      const w = c[o];
      const x = c[o + 1];
      const y = c[o + 2];
      const k = c[o + 4];
      const u = a / CUSH_T;
      const horiz = w < 2;
      // inward normal: the ripple sits on the nose, a hair over the cloth side
      const nx = w === 2 ? 1 : w === 3 ? -1 : 0;
      const ny = w === 0 ? 1 : w === 1 ? -1 : 0;
      const run = easeOut(u) * R * 2.4;
      const len = R * (1.4 + 0.6 * k) * (1 - 0.4 * u);
      const th = 3.2;
      ctx.globalAlpha = k * (1 - u) * 0.9;
      for (let sgn = -1; sgn <= 1; sgn += 2) {
        const px = x + (horiz ? sgn * run : 0) - nx * 1.5;
        const py = y + (horiz ? 0 : sgn * run) - ny * 1.5;
        if (horiz) ctx.drawImage(img, px - len / 2, py - th / 2, len, th);
        else {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(Math.PI / 2);
          ctx.drawImage(img, -len / 2, -th / 2, len, th);
          ctx.restore();
        }
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    // the dent: the cushion gives for an instant at the contact point
    ctx.fillStyle = '#000';
    for (let i = 0; i < CUSH_N; i++) {
      const o = i * 5;
      const a = c[o + 3];
      if (a >= CUSH_T * 0.45) continue;
      const w = c[o];
      const u = a / (CUSH_T * 0.45);
      const d = (0.8 + 1.4 * c[o + 4]) * Math.sin(Math.PI * u);
      const half = R * 0.9;
      ctx.globalAlpha = 0.35 * c[o + 4] * (1 - u);
      if (w < 2) ctx.fillRect(c[o + 1] - half, w === 0 ? -d : H, half * 2, d);
      else ctx.fillRect(w === 2 ? -d : W, c[o + 2] - half, d, half * 2);
    }
    ctx.globalAlpha = 1;
  }

  private flashSprite(): HTMLCanvasElement {
    if (this.flashImg) return this.flashImg;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.18, 'rgba(255,250,235,0.85)');
    gr.addColorStop(0.45, 'rgba(255,236,200,0.28)');
    gr.addColorStop(1, 'rgba(255,230,190,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return (this.flashImg = c);
  }

  private streakSprite(): HTMLCanvasElement {
    if (this.streakImg) return this.streakImg;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 8;
    const g = c.getContext('2d')!;
    const gx = g.createLinearGradient(0, 0, 64, 0);
    gx.addColorStop(0, 'rgba(255,255,255,0)');
    gx.addColorStop(0.5, 'rgba(235,255,245,0.9)');
    gx.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gx;
    g.fillRect(0, 2, 64, 4);
    g.globalAlpha = 0.5;
    g.fillRect(0, 1, 64, 6);
    return (this.streakImg = c);
  }

  /**
   * Aiming idle: once the aim has rested for a moment the cue feathers a little (about 1 px), then settles
   * again after a few seconds so an idle table stops redrawing. Off in reduced motion and low quality.
   */
  private breathe(st: DrawState): number {
    const b = this.breath;
    const c = st.cue;
    if (!c || !c.show || c.stroke || c.pull !== 0 || st.reducedMotion || this.lite) {
      b.ang = NaN;
      return (b.v = 0);
    }
    if (c.ang !== b.ang) {
      b.ang = c.ang;
      b.t0 = st.time;
    }
    const idle = st.time - b.t0;
    // V26: a ~4 s window (it was 11 s), so the match loop can sleep soon after the aim settles
    if (idle < 0.7 || idle > BREATH_END) return (b.v = 0);
    const env = Math.min(1, (idle - 0.7) / 0.9) * Math.min(1, (BREATH_END - idle) / 1.1);
    // quantised so the frame signature only changes when the cue visibly moves
    return (b.v = Math.round(env * 2.2 * (0.5 - 0.5 * Math.cos((idle - 0.7) * 2.3)) * 12) / 12);
  }

  /** rasterised cue sprites (from the shared cue model) and their soft shadows, per look and scale */
  private cueCache = new Map<string, { img: HTMLCanvasElement | null; shadow: HTMLCanvasElement; loading: boolean }>();
  private static readonly CUE_L = 470;
  /** V10: a slightly fuller butt (7.2, was 6.2) so the cue's identity reads at match scale */
  private static readonly CUE_TIP = 2.6;
  private static readonly CUE_BUTT = 7.2;
  /** shadow sprite padding (table units) around the silhouette, room for the blur */
  private static readonly SH_PAD = 5;
  /** the last sprite lookup: the match passes an equal look every frame, so skip the key string */
  private cueMemo: { look: CueLook | null; scale: number; e: { img: HTMLCanvasElement | null; shadow: HTMLCanvasElement; loading: boolean } | null } = { look: null, scale: 0, e: null };

  private cueSprite(look: CueLook): { img: HTMLCanvasElement | null; shadow: HTMLCanvasElement } {
    const scale = Math.max(0.5, Math.round(this.view.s * this.dpr * 1.5 * 8) / 8);
    const m = this.cueMemo;
    if (m.e && m.look && m.scale === scale && sameLook(m.look, look) && !m.e.loading) return m.e;
    const tier = tierOfLook(look);
    const build = buildOfLook(look);
    const key = `${look.butt}|${look.wrap}|${look.shaft}|${look.accent}|${look.accent2 ?? ''}|${look.ferrule}|${look.tip}|${look.pattern ?? ''}|${tier}|${build.mat ?? ''}|${build.grip ?? ''}|${build.shaft ?? ''}|${build.points ?? 0}|${build.joint ?? ''}|${build.sleeve ?? ''}|${scale}`;
    let e = this.cueCache.get(key);
    if (e) {
      m.look = look;
      m.scale = scale;
      m.e = e;
      return e;
    }
    const L = Scene.CUE_L;
    const pad = 1;
    const { svg, h } = cueSvgString(
      { butt: look.butt, wrap: look.wrap, shaft: look.shaft, accent: look.accent, accent2: look.accent2, ferrule: look.ferrule, tip: look.tip },
      look.pattern,
      { len: L, tipHalf: Scene.CUE_TIP, buttHalf: Scene.CUE_BUTT, pad },
      'm',
      tier,
      build,
    );
    const shadow = Scene.bakeCueShadow(scale);
    e = { img: null, shadow, loading: true };
    this.cueCache.set(key, e);
    if (this.cueCache.size > 12) this.cueCache.delete(this.cueCache.keys().next().value as string);
    const im = new Image();
    const entry = e;
    im.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.ceil(L * scale);
      c.height = Math.ceil(h * scale);
      const g = c.getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(im, 0, 0, c.width, c.height);
      entry.img = c;
      entry.loading = false;
      this.lastSig = NaN;
    };
    im.onerror = () => (entry.loading = false);
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    return e;
  }

  /**
   * The cue's cast shadow, baked once per scale: a tapered silhouette with a rounded tip, 1 unit wider than
   * the cue on each side, blurred (canvas filter where supported, else a two-step downsample). Tip at x = 0.
   */
  private static shadowMemo = new Map<number, HTMLCanvasElement>();
  private static bakeCueShadow(scale: number): HTMLCanvasElement {
    const hit = Scene.shadowMemo.get(scale);
    if (hit) return hit;
    const L = Scene.CUE_L;
    const P = Scene.SH_PAD;
    const k = scale * 0.5;
    const w = Math.ceil((L + 2 * P) * k);
    const hh = Math.ceil(2 * (Scene.CUE_BUTT + 1 + P) * k);
    const out = document.createElement('canvas');
    out.width = w;
    out.height = hh;
    const g = out.getContext('2d')!;
    const sil = (gg: CanvasRenderingContext2D, kk: number) => {
      const cy = (Scene.CUE_BUTT + 1 + P) * kk;
      const t0 = Scene.CUE_TIP + 1;
      const t1 = Scene.CUE_BUTT + 1;
      gg.fillStyle = '#000';
      gg.beginPath();
      gg.moveTo((P + t0) * kk, cy - t0 * kk);
      gg.lineTo((P + L) * kk, cy - t1 * kk);
      gg.lineTo((P + L) * kk, cy + t1 * kk);
      gg.lineTo((P + t0) * kk, cy + t0 * kk);
      gg.arc((P + t0) * kk, cy, t0 * kk, Math.PI / 2, (Math.PI * 3) / 2);
      gg.fill();
    };
    const blur = 2 * k;
    if ('filter' in g && typeof g.filter === 'string') {
      g.filter = `blur(${blur.toFixed(2)}px)`;
      sil(g, k);
      g.filter = 'none';
    }
    // no canvas filter (older Safari): a quarter-size silhouette scaled up twice is a passable blur
    const probe = g.getImageData(Math.floor(w / 2), Math.floor(hh / 2), 1, 1).data[3];
    if (!probe) {
      const q = document.createElement('canvas');
      q.width = Math.ceil(w / 4);
      q.height = Math.ceil(hh / 4);
      sil(q.getContext('2d')!, k / 4);
      const hf = document.createElement('canvas');
      hf.width = Math.ceil(w / 2);
      hf.height = Math.ceil(hh / 2);
      const hg = hf.getContext('2d')!;
      hg.imageSmoothingQuality = 'high';
      hg.drawImage(q, 0, 0, hf.width, hf.height);
      g.imageSmoothingQuality = 'high';
      g.drawImage(hf, 0, 0, w, hh);
    }
    Scene.shadowMemo.set(scale, out);
    return out;
  }

  /**
   * One cue, tip `pull` units behind the cue ball's edge (+4 gap). The shadow is sheared, not just moved:
   * the tip nearly touches the cloth (3 units of offset) and the raised butt casts further (14 units).
   */
  private drawCue(ang: number, pull: number, look: CueLook, alpha: number, cx: number, cy: number, shadow = true): void {
    const sp = this.cueSprite(look);
    if (!sp.img) return this.drawCueFallback(ang, pull, look, alpha, cx, cy);
    const ctx = this.ctx;
    const L = Scene.CUE_L;
    const tip = R + 4 + pull;
    const h = (sp.img.height / sp.img.width) * L;
    const th = ang + Math.PI;
    const cs = Math.cos(th);
    const sn = Math.sin(th);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(th);
    if (shadow) {
      // light from the upper left of the screen: the shadow falls down-right whatever the table orientation
      const ox = this.view.portrait ? -0.868 : 0.496;
      const oy = this.view.portrait ? 0.496 : 0.868;
      const lx = ox * cs + oy * sn;
      const ly = -ox * sn + oy * cs;
      const c1 = 11 / L;
      const c0 = 3 - c1 * tip;
      ctx.save();
      ctx.transform(1 + lx * c1, ly * c1, 0, 1, lx * c0, ly * c0);
      ctx.globalAlpha = alpha * 0.55;
      const P = Scene.SH_PAD;
      const sh = Scene.CUE_BUTT + 1 + P;
      ctx.drawImage(sp.shadow, tip - P, -sh, L + 2 * P, sh * 2);
      ctx.restore();
    }
    ctx.globalAlpha = alpha;
    // the sprite has the butt at x = 0; flip it so the tip faces the cue ball
    ctx.translate(tip + L, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(sp.img, 0, -h / 2, L, h);
    ctx.restore();
  }

  private drawCueFallback(ang: number, pull: number, look: CueLook, alpha: number, cx: number, cy: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.rotate(ang + Math.PI);
    const tip = R + 4 + pull;
    const L = 470;
    const w0 = 2.6;
    const w1 = 5.6;
    const width = (x: number) => w0 + ((w1 - w0) * (x - tip)) / L;
    // shadow
    ctx.save();
    ctx.translate(4, 7);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.moveTo(tip, -w0);
    ctx.lineTo(tip + L, -w1);
    ctx.lineTo(tip + L, w1);
    ctx.lineTo(tip, w0);
    ctx.fill();
    ctx.restore();
    const seg = (a: number, b: number, color: string) => {
      const wa = width(a);
      const wb = width(b);
      const gr = ctx.createLinearGradient(0, -wb, 0, wb);
      gr.addColorStop(0, shadeHex(color, 0.65));
      gr.addColorStop(0.35, shadeHex(color, 1.25));
      gr.addColorStop(0.6, color);
      gr.addColorStop(1, shadeHex(color, 0.55));
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.moveTo(a, -wa);
      ctx.lineTo(b, -wb);
      ctx.lineTo(b, wb);
      ctx.lineTo(a, wa);
      ctx.closePath();
      ctx.fill();
    };
    // tip (chalk blue), ferrule, shaft, joint, forearm, wrap, butt
    seg(tip, tip + 2.5, look.tip);
    seg(tip + 2.5, tip + 10, look.ferrule);
    seg(tip + 10, tip + L * 0.55, look.shaft);
    seg(tip + L * 0.55, tip + L * 0.565, look.accent);
    seg(tip + L * 0.565, tip + L * 0.72, look.butt);
    seg(tip + L * 0.72, tip + L * 0.735, look.accent);
    seg(tip + L * 0.735, tip + L * 0.88, look.wrap);
    seg(tip + L * 0.88, tip + L * 0.895, look.accent);
    seg(tip + L * 0.895, tip + L, look.butt);
    if (look.pattern && look.pattern !== 'plain') this.cuePattern(look, tip + L * 0.575, tip + L * 0.715, width);
    ctx.restore();
  }
}


function roundRectPath(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function shadeHex(hex: string, k: number): string {
  const v = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, Math.round(((v >> 16) & 255) * k)));
  const g = Math.max(0, Math.min(255, Math.round(((v >> 8) & 255) * k)));
  const b = Math.max(0, Math.min(255, Math.round((v & 255) * k)));
  return `rgb(${r},${g},${b})`;
}

export { BALL_COLORS };

/** chalk dust: the chalk colour lifted toward white (memoised per colour) */
const dustMemo = new Map<string, string>();
function chalkDust(hex: string): string {
  let d = dustMemo.get(hex);
  if (d) return d;
  const v = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const m = (c: number) => Math.round(c + (255 - c) * 0.35);
  d = `rgb(${m((v >> 16) & 255)},${m((v >> 8) & 255)},${m(v & 255)})`;
  dustMemo.set(hex, d);
  return d;
}

/** field-by-field look equality (no string building), for the per-frame sprite memo */
function sameLook(a: CueLook, b: CueLook): boolean {
  return (
    a === b ||
    (a.butt === b.butt && a.wrap === b.wrap && a.shaft === b.shaft && a.accent === b.accent && a.accent2 === b.accent2 && a.ferrule === b.ferrule && a.tip === b.tip && a.pattern === b.pattern && a.tier === b.tier && a.mat === b.mat && a.grip === b.grip && a.shaftKind === b.shaftKind && a.points === b.points && a.joint === b.joint && a.sleeve === b.sleeve)
  );
}

function strHash(t: string): number {
  let h = 0;
  for (let i = 0; i < t.length; i++) h = (Math.imul(h, 31) + t.charCodeAt(i)) | 0;
  return h;
}
