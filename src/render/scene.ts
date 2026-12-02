import { PHY, POCKETS, HEAD_STRING } from '../core/table';
import type { Ball } from '../core/physics';
import type { GuideGeom } from '../core/geometry';
import { View, RAIL, Rect } from './view';
import { BallPainter, BALL_COLORS } from './balls';
import { bakeTable, TableLook } from './table';
import { cueSvgString, cueTier, type CueTier } from './cuemodel';
import { ITEMS } from '../game/data';

const { R, W, H } = PHY;
const SPARK_T = 0.32;
const RING_T = 0.6;
const DROP_T = 0.3;
const FLOAT_T = 1.4;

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
const TRAIL = 9;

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
}

const tierMemo = new Map<string, { tier: CueTier; mat?: string; grip?: string }>();
function lookInfo(l: CueLook): { tier: CueTier; mat?: string; grip?: string } {
  const key = `${l.butt}|${l.wrap}|${l.accent}|${l.pattern ?? ''}`;
  let t = tierMemo.get(key);
  if (t) return t;
  const it = ITEMS.find((i) => i.slot === 'cue' && i.colors && i.colors.butt === l.butt && i.colors.wrap === l.wrap && i.colors.accent === l.accent && (i.pattern ?? '') === (l.pattern ?? ''));
  t = { tier: it ? cueTier(it) : 'standard', mat: it?.mat, grip: it?.grip };
  tierMemo.set(key, t);
  return t;
}
/** the equipped cue's tier, found by matching its look against the catalog (memoised) */
export function tierOfLook(l: CueLook): CueTier {
  return l.tier ?? lookInfo(l).tier;
}
/** the equipped cue's material and grip (the match look carries colours only) */
export function buildOfLook(l: CueLook): { mat?: string; grip?: string } {
  if (l.mat || l.grip) return { mat: l.mat, grip: l.grip };
  const i = lookInfo(l);
  return { mat: i.mat, grip: i.grip };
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
  cue: { show: boolean; ang: number; pull: number; alpha: number; look: CueLook } | null;
  guide: { g: GuideGeom; mode: 'full' | 'short' | 'pro'; legal: boolean; pot?: number } | null;
  ownBalls: number[];
  callPocket: number;
  callKind: '8' | 'bank' | null;
  bih: 'none' | 'kitchen' | 'anywhere';
  bihActive: boolean;
  /** requested but illegal ball-in-hand spot */
  bihGhost?: { x: number; y: number } | null;
  zones: Zone[];
  targetPocket: number;
  time: number;
  reducedMotion: boolean;
}

interface Spark {
  x: number;
  y: number;
  t: number;
  s: number;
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
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  drops: Drop[] = [];
  private floats: Float[] = [];
  private confetti: Confetti[] = [];
  private shake = 0;
  /** cue-ball trail: ring buffer of recent positions (table units) */
  private trailX = new Float32Array(TRAIL);
  private trailY = new Float32Array(TRAIL);
  private trailA = new Float32Array(TRAIL);
  private trailHead = 0;
  private trailN = 0;
  private trailT = 0;
  /** last visible cue, kept for the follow-through after contact */
  private lastCue: { ang: number; pull: number; drop: number; look: CueLook; alpha: number; x: number; y: number } | null = null;
  private follow: { ang: number; look: CueLook; x: number; y: number; t: number; alpha: number; pow: number } | null = null;
  /**
   * Stroke presentation (never changes timing): the controller's pull is authoritative. The scene only
   * eases the pull-back while aiming and the return after a cancelled pull; a forward stroke is drawn
   * exactly, so the tip meets the cue ball on the contact frame.
   */
  private cueAnim = { shown: 0, prev: 0, stroke: false, peak: 0, easing: false, t: -1 };
  /** Table Clarity: stronger guide contrast (balls are handled by the painter) */
  private clarity = false;
  private glow: HTMLCanvasElement | null = null;
  private glowGold: HTMLCanvasElement | null = null;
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

  private bgUrl = '';
  private paintBg(): void {
    const bg = this.bg!;
    const key = `${this.layerKey}|${this.canvas.width}x${this.canvas.height}|${this.view.e},${this.view.f}`;
    if (key === this.bgKey) return;
    this.bgKey = key;
    bg.style.backgroundImage = '';
    bg.width = this.canvas.width;
    bg.height = this.canvas.height;
    const g = bg.getContext('2d')!;
    const dpr = this.dpr;
    const o = this.view.outer();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, bg.width, bg.height);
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
  private freezeBg(key: string): void {
    const bg = this.bg!;
    if (typeof bg.toBlob !== 'function' || typeof URL === 'undefined' || !URL.createObjectURL) return;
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
        if (this.bgUrl) URL.revokeObjectURL(this.bgUrl);
        this.bgUrl = url;
      };
      im.onerror = () => URL.revokeObjectURL(url);
      im.src = url;
    });
  }

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true })!;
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
    this.layerKey = '';
    this.lastSig = NaN;
  }

  private ensureLayer(): void {
    const scale = this.view.s * this.dpr;
    const tr = this.look.trim;
    const key = `${scale.toFixed(4)}|${this.look.felt}|${this.look.feltDark}|${this.look.brass}|${this.look.weave ?? ''}|${tr ? tr.wood + tr.wood2 + tr.metal + tr.dia : ''}`;
    if (key === this.layerKey && this.layer) return;
    this.layer = bakeTable(scale, this.look);
    this.layerKey = key;
  }

  hideBall(n: number, on: boolean): void {
    if (on) this.hidden.add(n);
    else this.hidden.delete(n);
    this.lastSig = NaN;
  }

  addSpark(x: number, y: number, s: number): void {
    const k = Math.min(1, s / 1500);
    if (k < 0.08 || this.rm) return; // feather touches stay quiet; no flashes in reduced motion
    // a cluster of contacts (the break) reads as one flash, not a pile of rings
    for (const o of this.sparks) {
      if (o.t < 0.1 && Math.abs(o.x - x) < 26 && Math.abs(o.y - y) < 26) {
        o.s = Math.max(o.s, k);
        return;
      }
    }
    if (this.sparks.length >= 8) this.sparks.shift();
    this.sparks.push({ x, y, t: 0, s: k });
  }
  addPocket(n: number, x: number, y: number, p: number): void {
    this.rings.push({ p, t: 0, gold: n === 8 });
    // reduced motion: the ball simply leaves the table, with a still glow on the pocket
    if (!this.rm) this.drops.push({ n, x, y, p, t: 0 });
  }
  /** celebratory burst from the top of the table (screen space, cheap rectangles) */
  addConfetti(n = 90): void {
    if (this.rm) return;
    if (this.lite) n = Math.min(n, 48);
    const o = this.view.outer();
    for (let i = 0; i < n; i++) {
      const fromLeft = i % 2 === 0;
      this.confetti.push({
        x: fromLeft ? o.x + o.w * 0.1 : o.x + o.w * 0.9,
        y: o.y + o.h * 0.35,
        vx: (fromLeft ? 1 : -1) * (60 + Math.random() * 260),
        vy: -(260 + Math.random() * 420),
        r: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 14,
        w: 5 + Math.random() * 5,
        h: 8 + Math.random() * 8,
        c: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        t: 0,
      });
    }
  }
  addFloat(text: string, x: number, y: number, color = '#ffc45f', size = 1): void {
    const stack = this.floats.filter((f) => f.t < 0.9).length;
    this.floats.push({ text, x, y: y - stack * 40 * size, t: 0, color, size });
  }
  addShake(k: number): void {
    this.shake = Math.max(this.shake, k);
  }
  clearFx(): void {
    this.sparks = [];
    this.rings = [];
    this.drops = [];
    this.floats = [];
    this.trailN = 0;
    this.resetCue();
    this.lastSig = NaN;
  }

  /** drop the follow-through and any eased pull (reset, replay, resume, orientation change) */
  resetCue(): void {
    this.follow = null;
    this.lastCue = null;
    this.cueAnim = { shown: 0, prev: 0, stroke: false, peak: 0, easing: false, t: -1 };
    this.lastSig = NaN;
  }

  update(dt: number): void {
    for (const s of this.sparks) s.t += dt;
    for (const r of this.rings) r.t += dt;
    for (const d of this.drops) d.t += dt;
    for (const f of this.floats) f.t += dt;
    if (this.confetti.length) {
      for (const c of this.confetti) {
        c.t += dt;
        c.vy += 900 * dt;
        c.vx *= 1 - 1.2 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.r += c.vr * dt;
      }
      this.confetti = this.confetti.filter((c) => c.t < 2.6 && c.y < this.cssH + 40);
    }
    if (this.follow) this.follow.t += dt;
    if (this.follow && this.follow.t > Scene.followDur(this.follow.pow)) this.follow = null;
    this.trailT += dt;
    for (let i = 0; i < TRAIL; i++) this.trailA[i] = Math.max(0, this.trailA[i] - dt * 3.2);
    if (this.sparks.length && this.sparks[0].t >= SPARK_T) this.sparks = this.sparks.filter((s) => s.t < SPARK_T);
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
    if (this.sparks.length || this.rings.length || this.drops.length || this.floats.length || this.confetti.length || this.follow || this.shake > 0 || this.cueAnim.easing) return NaN;
    if (this.trailN > 1 && this.trailA[(this.trailHead - 1 + TRAIL) % TRAIL] > 0.04) return NaN;
    if (this.painter.pending((n) => st.balls[n].on && !this.hidden.has(n))) return NaN;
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
    // the only idle animation left: a slow pulse on a called / target pocket, at 15 fps
    if (!st.reducedMotion && (st.targetPocket >= 0 || (st.callPocket >= 0 && st.callKind))) mix(Math.floor(st.time * 15));
    return h;
  }

  draw(st: DrawState): void {
    const sig = this.frameSig(st);
    if (sig === this.lastSig) {
      this.stats.skipped++;
      this.idleFrames++;
      return;
    }
    this.idleFrames = 0;
    this.lastSig = sig;
    this.stats.drawn++;
    this.rm = st.reducedMotion;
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
    if (this.bg) {
      // the table is static: shake moves both canvases with a compositor transform
      this.paintBg();
      const tr = ox || oy ? `translate(${ox.toFixed(1)}px,${oy.toFixed(1)}px)` : '';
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

    // cue-ball motion trail on fast shots
    const cb = st.balls[0];
    if (!st.reducedMotion && !this.lite && cb.on) {
      const sp = Math.hypot(cb.vx, cb.vy);
      if (this.trailT >= 1 / 60) {
        this.trailT = 0;
        if (sp > 260) {
          this.trailX[this.trailHead] = st.px[0];
          this.trailY[this.trailHead] = st.py[0];
          this.trailA[this.trailHead] = Math.min(1, (sp - 260) / 900);
          this.trailHead = (this.trailHead + 1) % TRAIL;
          if (this.trailN < TRAIL) this.trailN++;
        }
      }
      if (this.trailN > 1) {
        // one soft, short streak behind the cue ball (a single path, so no overlapping round caps)
        const n = Math.min(this.trailN, 5);
        const i1 = (this.trailHead - n + TRAIL) % TRAIL;
        const a = this.trailA[(this.trailHead - 1 + TRAIL) % TRAIL];
        const tx = this.trailX[i1];
        const ty = this.trailY[i1];
        if (a > 0.04 && Math.hypot(st.px[0] - tx, st.py[0] - ty) < 220) {
          const gr = ctx.createLinearGradient(st.px[0], st.py[0], tx, ty);
          gr.addColorStop(0, `rgba(255,248,230,${(a * 0.22).toFixed(3)})`);
          gr.addColorStop(1, 'rgba(255,248,230,0)');
          ctx.strokeStyle = gr;
          ctx.lineCap = 'round';
          ctx.lineWidth = R * 1.3;
          ctx.beginPath();
          ctx.moveTo(st.px[0], st.py[0]);
          for (let i = 1; i <= n; i++) {
            const idx = (this.trailHead - i + TRAIL) % TRAIL;
            ctx.lineTo(this.trailX[idx], this.trailY[idx]);
          }
          ctx.stroke();
        }
      }
    } else this.trailN = 0;

    if (st.guide) this.drawGuide(st);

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

    // balls in screen space so the light stays fixed
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const S = this.painter.size;
    const sh = this.painter.shadow;
    this.painter.update((n) => st.balls[n].on && !this.hidden.has(n));
    for (const b of st.balls) {
      if (!b.on || this.hidden.has(b.n)) continue;
      const p = v.toScreen(st.px[b.n], st.py[b.n]);
      const X = (p.x + ox) * dpr;
      const Y = (p.y + oy) * dpr;
      if (sh) ctx.drawImage(sh, X - sh.width / 2 + S * 0.12, Y - sh.height / 2 + S * 0.17);
    }
    for (const b of st.balls) {
      if (!b.on || this.hidden.has(b.n)) continue;
      const p = v.toScreen(st.px[b.n], st.py[b.n]);
      ctx.drawImage(this.painter.sprite(b.n), (p.x + ox) * dpr - S / 2, (p.y + oy) * dpr - S / 2);
    }
    // pocket glow under the drops, then the drops: ease into the pocket, shrink and darken as they sink
    for (const r of this.rings) {
      const k = r.t / RING_T;
      const P = POCKETS[r.p];
      const p = v.toScreen(P.mx, P.my);
      const gl = this.glowSprite(r.gold);
      const a = this.rm ? 1 - k : k < 0.12 ? k / 0.12 : 1 - easeOut((k - 0.12) / 0.88);
      const gz = this.rm ? S * 3.2 : S * 3.2 * (0.8 + 0.35 * easeOut(Math.min(1, k * 1.5)));
      ctx.globalAlpha = a * (r.gold ? 0.85 : 0.6);
      ctx.drawImage(gl, (p.x + ox) * dpr - gz / 2, (p.y + oy) * dpr - gz / 2, gz, gz);
      ctx.globalAlpha = 1;
    }
    for (const d of this.drops) {
      const k = Math.min(1, d.t / DROP_T);
      // rolls over the lip, then falls: slow start, accelerating finish
      const e = k * k * (2 - k * 0.6) / 1.4;
      const P = POCKETS[d.p];
      const x = d.x + (P.x - d.x) * e;
      const y = d.y + (P.y - d.y) * e;
      const p = v.toScreen(x, y);
      const sz = S * (1 - 0.62 * e);
      const X = (p.x + ox) * dpr;
      const Y = (p.y + oy) * dpr;
      ctx.globalAlpha = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
      ctx.drawImage(this.painter.sprite(d.n), X - sz / 2, Y - sz / 2, sz, sz);
      ctx.fillStyle = `rgba(6,3,12,${(0.82 * e).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(X, Y, sz / 2 + 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // cue stick
    T(ctx);
    if (st.cue && st.cue.show && st.balls[0].on) {
      const shown = this.strokePull(st.cue.pull, st.time, st.reducedMotion || this.lite);
      this.drawCue(st.cue.ang, shown, st.cue.look, st.cue.alpha, st.px[0], st.py[0]);
      const lc = this.lastCue;
      if (lc) {
        lc.ang = st.cue.ang;
        lc.drop = lc.pull - st.cue.pull;
        lc.pull = st.cue.pull;
        lc.look = st.cue.look;
        lc.alpha = st.cue.alpha;
        lc.x = st.px[0];
        lc.y = st.py[0];
      } else this.lastCue = { ang: st.cue.ang, pull: st.cue.pull, drop: 0, look: st.cue.look, alpha: st.cue.alpha, x: st.px[0], y: st.py[0] };
    } else if (this.lastCue) {
      // the cue just struck: push through the contact point, then recover and fade. Only after a stroke
      // (the cue was moving forward), never when it is simply hidden; never in reduced motion or low quality.
      const a = this.cueAnim;
      const struck = (a.stroke || this.lastCue.drop > 0.5) && this.lastCue.pull < 14;
      if (struck && !st.reducedMotion && !this.lite) {
        const pow = Math.max(0, Math.min(1, (a.peak - 20) / 70));
        this.follow = { ang: this.lastCue.ang, look: this.lastCue.look, x: this.lastCue.x, y: this.lastCue.y, t: 0, alpha: this.lastCue.alpha, pow };
      }
      this.lastCue = null;
      this.cueAnim = { shown: 0, prev: 0, stroke: false, peak: 0, easing: false, t: -1 };
    }
    if (this.follow) {
      // contact (tip on the ball, pull -4), a short power-scaled push through, then ease back and fade
      const f = this.follow;
      const k = Math.min(1, f.t / Scene.followDur(f.pow));
      const reach = 6 + 16 * f.pow;
      const push = k < 0.32 ? easeOut(k / 0.32) : 1 - easeInOut((k - 0.32) / 0.68) * 0.65;
      const fade = k < 0.45 ? 1 : 1 - easeInOut((k - 0.45) / 0.55);
      this.drawCue(f.ang, -4 - reach * push, f.look, f.alpha * fade, f.x, f.y);
    }

    // effects
    // contact sparks: a quick flash ring plus short streaks, both scaled by impact
    ctx.lineCap = 'round';
    for (const s of this.sparks) {
      const k = s.t / SPARK_T;
      const e = easeOut(k);
      const a = (1 - k) * (0.35 + 0.65 * s.s);
      ctx.strokeStyle = `rgba(255,246,224,${(a * 0.85).toFixed(3)})`;
      ctx.lineWidth = 1.2 + 1.6 * s.s * (1 - k);
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3 + e * (8 + 16 * s.s), 0, Math.PI * 2);
      ctx.stroke();
      if (s.s > 0.45 && !this.lite) {
        const n = s.s > 0.75 ? 6 : 4;
        const r0 = 4 + e * 10 * s.s;
        const r1 = r0 + 3 + 9 * s.s * (1 - k);
        const rot = s.x * 0.37 + s.y * 0.11;
        ctx.strokeStyle = `rgba(255,214,140,${(a * 0.9).toFixed(3)})`;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const ang = rot + (i / n) * Math.PI * 2;
          const cx = Math.cos(ang);
          const cy = Math.sin(ang);
          ctx.moveTo(s.x + cx * r0, s.y + cy * r0);
          ctx.lineTo(s.x + cx * r1, s.y + cy * r1);
        }
        ctx.stroke();
      }
    }
    for (const r of this.rings) {
      if (this.rm) continue; // reduced motion: the glow alone marks the pot
      const P = POCKETS[r.p];
      const k = r.t / RING_T;
      const e = easeOut(k);
      const col = r.gold ? '255,214,106' : '73,228,210';
      ctx.strokeStyle = `rgba(${col},${((1 - k) * 0.95).toFixed(3)})`;
      ctx.lineWidth = 3.2 * (1 - k) + 0.8;
      ctx.beginPath();
      ctx.arc(P.mx, P.my, 16 + e * 34, 0, Math.PI * 2);
      ctx.stroke();
      if (r.gold && k > 0.12) {
        const k2 = (k - 0.12) / 0.88;
        ctx.strokeStyle = `rgba(${col},${((1 - k2) * 0.5).toFixed(3)})`;
        ctx.lineWidth = 2 * (1 - k2) + 0.5;
        ctx.beginPath();
        ctx.arc(P.mx, P.my, 14 + easeOut(k2) * 26, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // floats: upright text in screen space
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of this.floats) {
      const p = v.toScreen(f.x, f.y);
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
    if (this.confetti.length && !st.reducedMotion) {
      for (const c of this.confetti) {
        ctx.globalAlpha = c.t > 2 ? Math.max(0, (2.6 - c.t) / 0.6) : 1;
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.r);
        ctx.scale(1, Math.cos(c.r * 1.7));
        ctx.fillStyle = c.c;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
  }

  static followDur(pow: number): number {
    return 0.22 + 0.1 * pow;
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
    // stroke start: a jump back (Power + Shoot, or the release of a held pull), or a fast forward move from a
    // held pull that does not land exactly on 0 (0 from a held pull is a cancel)
    if (!a.stroke && ((raw - prev > 10 && dt > 0) || (prev >= 6 && raw < prev - 6 && raw !== 0))) {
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

  /** soft pocket glow, baked once per ball size */
  private glowSprite(gold: boolean): HTMLCanvasElement {
    const key = gold ? 'glowGold' : 'glow';
    const S = Math.max(8, this.painter.size);
    let c = this[key];
    if (c && c.width === Math.ceil(S * 3.2)) return c;
    c = document.createElement('canvas');
    c.width = c.height = Math.ceil(S * 3.2);
    const g = c.getContext('2d')!;
    const h = c.width / 2;
    const gr = g.createRadialGradient(h, h, 0, h, h, h);
    const col = gold ? '255,214,106' : '73,228,210';
    gr.addColorStop(0, `rgba(${col},0.55)`);
    gr.addColorStop(0.35, `rgba(${col},0.22)`);
    gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, c.width, c.height);
    this[key] = c;
    return c;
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
      // small upright badge just outside the rail
      const out = { x: P.x + Math.sign(P.x - W / 2) * 4, y: P.y + Math.sign(P.y - H / 2) * 30 };
      const sp = this.view.toScreen(out.x, out.y);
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
    ctx.setLineDash([9 * px, 6 * px]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    this.haloStroke(legal ? 'rgba(255,250,238,0.97)' : 'rgba(255,250,238,0.45)', 2.5, 1.2, legal ? 0.55 : 0.3);
    ctx.setLineDash([]);
    if (hit.kind === 'ball') {
      const ob = st.balls[hit.ball];
      if (!legal) {
        ctx.beginPath();
        ctx.arc(ob.x, ob.y, R + 5, 0, Math.PI * 2);
        ctx.moveTo(ob.x - R, ob.y + R);
        ctx.lineTo(ob.x + R, ob.y - R);
        this.haloStroke('rgba(255,96,96,0.98)', 3, 1.4, 0.5);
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
      // object ball heading: a solid line that fades out; a soft tint when it is lined up on a pocket
      const pot = st.guide!.pot ?? -1;
      const L = Math.min(objLen, Math.max(20, g.oLen + R));
      const x0 = ob.x + g.ox * (R + 1);
      const y0 = ob.y + g.oy * (R + 1);
      const x1 = ob.x + g.ox * L;
      const y1 = ob.y + g.oy * L;
      const col = pot >= 0 ? '176,255,196' : '255,250,238';
      const halo = ctx.createLinearGradient(x0, y0, x1, y1);
      halo.addColorStop(0, 'rgba(8,6,14,0.6)');
      halo.addColorStop(0.75, 'rgba(8,6,14,0.35)');
      halo.addColorStop(1, 'rgba(8,6,14,0)');
      const grad = ctx.createLinearGradient(x0, y0, x1, y1);
      grad.addColorStop(0, `rgba(${col},1)`);
      grad.addColorStop(0.75, `rgba(${col},0.85)`);
      grad.addColorStop(1, `rgba(${col},0)`);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.strokeStyle = halo;
      ctx.lineWidth = 5 * px;
      ctx.stroke();
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.6 * px;
      ctx.stroke();
      if (pot >= 0) {
        // subtle: a soft rim of light on the pocket lip, no neon ring
        const P = POCKETS[pot];
        const rr = (P.corner ? 22 : 20) + 2;
        ctx.beginPath();
        ctx.arc(P.x, P.y, rr, 0, Math.PI * 2);
        this.haloStroke(`rgba(170,255,190,${0.55 + 0.2 * pulse})`, 2, 1, 0.35);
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

  /** rasterised cue sprites (from the shared cue model) and their soft shadows, per look and scale */
  private cueCache = new Map<string, { img: HTMLCanvasElement | null; shadow: HTMLCanvasElement; loading: boolean }>();
  private static readonly CUE_L = 470;
  private static readonly CUE_TIP = 2.5;
  private static readonly CUE_BUTT = 6.2;

  private cueSprite(look: CueLook): { img: HTMLCanvasElement | null; shadow: HTMLCanvasElement } {
    const scale = Math.max(0.5, Math.round(this.view.s * this.dpr * 1.5 * 8) / 8);
    const tier = tierOfLook(look);
    const build = buildOfLook(look);
    const key = `${look.butt}|${look.wrap}|${look.shaft}|${look.accent}|${look.accent2 ?? ''}|${look.ferrule}|${look.tip}|${look.pattern ?? ''}|${tier}|${build.mat ?? ''}|${build.grip ?? ''}|${scale}`;
    let e = this.cueCache.get(key);
    if (e) return e;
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
    // soft shadow: a tapered silhouette drawn small, then scaled up (a cheap blur), baked once
    const sw = Math.ceil(L * scale * 0.25);
    const shh = Math.ceil(h * scale * 0.25) + 6;
    const small = document.createElement('canvas');
    small.width = sw;
    small.height = shh;
    const sg = small.getContext('2d')!;
    sg.fillStyle = 'rgba(0,0,0,0.5)';
    sg.beginPath();
    const k = scale * 0.25;
    const cy = shh / 2;
    sg.moveTo(0, cy - Scene.CUE_BUTT * k);
    sg.lineTo(sw, cy - Scene.CUE_TIP * k);
    sg.lineTo(sw, cy + Scene.CUE_TIP * k);
    sg.lineTo(0, cy + Scene.CUE_BUTT * k);
    sg.fill();
    const shadow = document.createElement('canvas');
    shadow.width = Math.ceil(L * scale);
    shadow.height = Math.ceil((h + 12) * scale);
    shadow.getContext('2d')!.drawImage(small, 0, 0, shadow.width, shadow.height);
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

  private drawCue(ang: number, pull: number, look: CueLook, alpha: number, cx: number, cy: number): void {
    const sp = this.cueSprite(look);
    if (!sp.img) return this.drawCueFallback(ang, pull, look, alpha, cx, cy);
    const ctx = this.ctx;
    const L = Scene.CUE_L;
    const tip = R + 4 + pull;
    const h = (sp.img.height / sp.img.width) * L;
    ctx.save();
    ctx.globalAlpha = alpha;
    // shadow falls down-right of the cue in screen space, whatever the table orientation
    const off = this.view.portrait ? { x: -7, y: 4 } : { x: 4, y: 7 };
    ctx.save();
    ctx.translate(cx + off.x, cy + off.y);
    ctx.rotate(ang + Math.PI);
    ctx.globalAlpha = alpha * 0.85;
    ctx.drawImage(sp.shadow, tip, -(sp.shadow.height / sp.shadow.width) * L / 2, L, (sp.shadow.height / sp.shadow.width) * L);
    ctx.restore();
    ctx.translate(cx, cy);
    ctx.rotate(ang + Math.PI);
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

function strHash(t: string): number {
  let h = 0;
  for (let i = 0; i < t.length; i++) h = (Math.imul(h, 31) + t.charCodeAt(i)) | 0;
  return h;
}
