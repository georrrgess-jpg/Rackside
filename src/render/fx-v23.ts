/**
 * V23 match effects layer: contact sparks, impact rings, cushion dust, pocket pops and the winning-ball bloom.
 * Everything lives in fixed Float32Array pools (no allocation per frame or per effect) and has a finite
 * lifetime, so the scene's idle-frame skip and the controller's restful sleep keep working. The scene owns
 * the transforms: drawUnder / drawOver run in table space, drawScreen in device pixels.
 */
import { PHY } from '../core/table';

const { R } = PHY;

/** palette (index -> colour); constant strings, so drawing never builds a colour string */
export const FX_COL = ['#fff4dc', '#ffd56a', '#6ef0e2', '#ff7aa8', '#c8a2ff', '#ffb45c', '#ffffff', '#ff4a4a'] as const;
export const C_WARM = 0;
export const C_GOLD = 1;
export const C_TEAL = 2;
export const C_PINK = 3;
export const C_VIOLET = 4;
export const C_EMBER = 5;
export const C_WHITE = 6;
/** V26: the foul flash on a pocket rim */
export const C_RED = 7;

/** pool sizes: the hard caps on what can be live at once */
const SP_N = 48;
const SP_F = 8; // x, y, vx, vy, age, life, width, colour
const RG_N = 16;
const RG_F = 8; // x, y, age, life, r0, r1, width, colour
const DU_N = 20;
const DU_F = 7; // x, y, vx, vy, age, life, size
const GL_N = 8;
const GL_F = 5; // x, y, age, life, size

const easeOut = (t: number) => 1 - (1 - t) * (1 - t) * (1 - t);

/** the colour of the n-th pot of one shot (or of a hot run): cream, teal, gold, pink, violet */
export function heatColor(level: number): number {
  return level <= 0 ? C_WARM : level === 1 ? C_TEAL : level === 2 ? C_GOLD : level === 3 ? C_PINK : C_VIOLET;
}

/** escalating popup for several balls in one shot */
export function comboLabel(n: number): { text: string; color: string; size: number } | null {
  if (n < 2) return null;
  const text = n === 2 ? 'DOUBLE!' : n === 3 ? 'TRIPLE!' : n === 4 ? 'QUAD!' : `${n} DOWN!`;
  const color = n === 2 ? '#6ef0e2' : n === 3 ? '#ffd56a' : n === 4 ? '#ff7aa8' : '#c8a2ff';
  return { text, color, size: Math.min(1.9, 1.2 + 0.18 * n) };
}

/** finds a free slot, or the one closest to the end of its life */
function slot(a: Float32Array, n: number, f: number, age: number, life: number): number {
  let best = 0;
  let most = -1;
  for (let i = 0; i < n; i++) {
    const o = i * f;
    const u = a[o + age] / a[o + life];
    if (!(u < 1)) return i;
    if (u > most) {
      most = u;
      best = i;
    }
  }
  return best;
}

export class FxLayer {
  private sp = new Float32Array(SP_N * SP_F);
  private rg = new Float32Array(RG_N * RG_F);
  private du = new Float32Array(DU_N * DU_F);
  private spLive = false;
  private rgLive = false;
  private duLive = false;
  private gl = new Float32Array(GL_N * GL_F);
  private glLive = false;
  /** winning-ball bloom (table point) and the screen-edge flash */
  private bl = { t: 1, life: 1, x: 0, y: 0, k: 0 };
  private vg = { t: 1, life: 1, k: 0, c: C_GOLD };
  private bloomImg: HTMLCanvasElement | null = null;
  private vigImg: HTMLCanvasElement | null = null;
  private vigCol = -1;
  /** a deterministic jitter source: effects never touch gameplay randomness, and stay cheap */
  private seed = 0x9e3779b9;
  /** reduced motion and low quality, set by the scene each drawn frame */
  rm = false;
  lite = false;

  private rnd(): number {
    let s = this.seed;
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    this.seed = s >>> 0;
    return (this.seed & 0xffff) / 0x10000;
  }

  /** the bloom or the edge light is showing (the only screen-space parts) */
  get screenBusy(): boolean {
    return this.bl.t < this.bl.life || this.vg.t < this.vg.life;
  }
  get bloomX(): number {
    return this.bl.x;
  }
  get bloomY(): number {
    return this.bl.y;
  }
  get busy(): boolean {
    return this.spLive || this.rgLive || this.duLive || this.glLive || this.bl.t < this.bl.life || this.vg.t < this.vg.life;
  }

  clear(): void {
    this.sp.fill(0);
    this.rg.fill(0);
    this.du.fill(0);
    this.gl.fill(0);
    this.spLive = this.rgLive = this.duLive = this.glLive = false;
    this.bl.t = this.bl.life;
    this.vg.t = this.vg.life;
  }

  /** a spray of `n` sparks from (x, y) along direction (dx, dy) with angular spread (rad) and speed (table u/s) */
  sparks(x: number, y: number, dx: number, dy: number, n: number, spread: number, speed: number, col: number, life = 0.24, width = 1.6): void {
    if (this.rm) return;
    if (this.lite) n = Math.ceil(n / 2);
    const a = this.sp;
    const base = Math.atan2(dy, dx);
    for (let i = 0; i < n; i++) {
      const s = slot(a, SP_N, SP_F, 4, 5);
      const o = s * SP_F;
      const ang = base + (this.rnd() - 0.5) * 2 * spread;
      const v = speed * (0.55 + 0.6 * this.rnd());
      a[o] = x;
      a[o + 1] = y;
      a[o + 2] = Math.cos(ang) * v;
      a[o + 3] = Math.sin(ang) * v;
      a[o + 4] = 0;
      a[o + 5] = life * (0.7 + 0.5 * this.rnd());
      a[o + 6] = width * (0.75 + 0.5 * this.rnd());
      a[o + 7] = col;
    }
    this.spLive = true;
  }

  /** an expanding ring (table units), fading as it grows */
  ring(x: number, y: number, r0: number, r1: number, life: number, col: number, width = 2): void {
    if (this.rm) return;
    const a = this.rg;
    const o = slot(a, RG_N, RG_F, 2, 3) * RG_F;
    a[o] = x;
    a[o + 1] = y;
    a[o + 2] = 0;
    a[o + 3] = life;
    a[o + 4] = r0;
    a[o + 5] = r1;
    a[o + 6] = width;
    a[o + 7] = col;
    this.rgLive = true;
  }

  /** chalk-and-lint dust kicked off a cushion: soft puffs drifting onto the cloth along the inward normal (nx, ny) */
  dust(x: number, y: number, nx: number, ny: number, k: number): void {
    if (this.rm || this.lite) return;
    const a = this.du;
    const n = 2 + Math.round(3 * k);
    for (let i = 0; i < n; i++) {
      const o = slot(a, DU_N, DU_F, 4, 5) * DU_F;
      const side = (this.rnd() - 0.5) * 2;
      const v = (30 + 60 * k) * (0.6 + 0.6 * this.rnd());
      a[o] = x + nx * 2 + -ny * side * R * 0.6;
      a[o + 1] = y + ny * 2 + nx * side * R * 0.6;
      a[o + 2] = nx * v + -ny * side * v * 0.9;
      a[o + 3] = ny * v + nx * side * v * 0.9;
      a[o + 4] = 0;
      a[o + 5] = 0.38 + 0.25 * this.rnd();
      a[o + 6] = 1.6 + 2.2 * this.rnd() * (0.5 + k);
    }
    this.duLive = true;
  }

  /** a short additive glow at a table point (a pocket lighting up as a ball drops), `size` = diameter in table units */
  glow(x: number, y: number, size: number, life = 0.35): void {
    if (this.rm) return;
    const a = this.gl;
    const o = slot(a, GL_N, GL_F, 2, 3) * GL_F;
    a[o] = x;
    a[o + 1] = y;
    a[o + 2] = 0;
    a[o + 3] = life;
    a[o + 4] = size;
    this.glLive = true;
  }

  /** a soft light bloom centred on a table point (the winning ball's pocket) */
  bloom(x: number, y: number, k = 1, life = 0.9): void {
    if (this.rm) return;
    this.bl.x = x;
    this.bl.y = y;
    this.bl.k = k;
    this.bl.t = 0;
    this.bl.life = life;
  }

  /** a brief warm light at the screen edges (rack won, a big run) */
  vignette(k = 1, col = C_GOLD, life = 0.8): void {
    if (this.rm) return;
    this.vg.k = k;
    this.vg.c = col;
    this.vg.t = 0;
    this.vg.life = life;
  }

  update(dt: number): void {
    if (this.spLive) {
      const a = this.sp;
      const drag = Math.exp(-dt * 9);
      let live = false;
      for (let i = 0; i < SP_N; i++) {
        const o = i * SP_F;
        if (!(a[o + 4] < a[o + 5])) continue;
        a[o] += a[o + 2] * dt;
        a[o + 1] += a[o + 3] * dt;
        a[o + 2] *= drag;
        a[o + 3] *= drag;
        a[o + 4] += dt;
        if (a[o + 4] < a[o + 5]) live = true;
      }
      this.spLive = live;
    }
    if (this.rgLive) {
      const a = this.rg;
      let live = false;
      for (let i = 0; i < RG_N; i++) {
        const o = i * RG_F;
        if (!(a[o + 2] < a[o + 3])) continue;
        a[o + 2] += dt;
        if (a[o + 2] < a[o + 3]) live = true;
      }
      this.rgLive = live;
    }
    if (this.duLive) {
      const a = this.du;
      const drag = Math.exp(-dt * 5);
      let live = false;
      for (let i = 0; i < DU_N; i++) {
        const o = i * DU_F;
        if (!(a[o + 4] < a[o + 5])) continue;
        a[o] += a[o + 2] * dt;
        a[o + 1] += a[o + 3] * dt;
        a[o + 2] *= drag;
        a[o + 3] *= drag;
        a[o + 4] += dt;
        if (a[o + 4] < a[o + 5]) live = true;
      }
      this.duLive = live;
    }
    if (this.glLive) {
      const a = this.gl;
      let live = false;
      for (let i = 0; i < GL_N; i++) {
        const o = i * GL_F;
        if (!(a[o + 2] < a[o + 3])) continue;
        a[o + 2] += dt;
        if (a[o + 2] < a[o + 3]) live = true;
      }
      this.glLive = live;
    }
    if (this.bl.t < this.bl.life) this.bl.t += dt;
    if (this.vg.t < this.vg.life) this.vg.t += dt;
  }

  /** table space, under the balls: cushion dust */
  drawUnder(ctx: CanvasRenderingContext2D): void {
    if (!this.duLive) return;
    const a = this.du;
    const img = this.puffSprite();
    for (let i = 0; i < DU_N; i++) {
      const o = i * DU_F;
      const t = a[o + 4];
      const life = a[o + 5];
      if (!(t < life)) continue;
      const u = t / life;
      ctx.globalAlpha = 0.42 * (u < 0.15 ? u / 0.15 : (1 - u) * (1 - u) * 1.38);
      const r = a[o + 6] * (1.6 + 2 * u);
      ctx.drawImage(img, a[o] - r, a[o + 1] - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  /** table space, over the balls: rings, then additive sparks with short motion streaks */
  drawOver(ctx: CanvasRenderingContext2D, px: number): void {
    if (this.glLive) {
      const a = this.gl;
      const img = this.bloomSprite();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < GL_N; i++) {
        const o = i * GL_F;
        const t = a[o + 2];
        const life = a[o + 3];
        if (!(t < life)) continue;
        const u = t / life;
        const sz = a[o + 4] * (0.75 + 0.4 * easeOut(u));
        ctx.globalAlpha = 0.7 * (u < 0.15 ? u / 0.15 : (1 - u) * (1 - u) * 1.38);
        ctx.drawImage(img, a[o] - sz / 2, a[o + 1] - sz / 2, sz, sz);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (this.rgLive) {
      const a = this.rg;
      for (let i = 0; i < RG_N; i++) {
        const o = i * RG_F;
        const t = a[o + 2];
        const life = a[o + 3];
        if (!(t < life)) continue;
        const u = t / life;
        const r = a[o + 4] + (a[o + 5] - a[o + 4]) * easeOut(u);
        const lw = Math.max(px, a[o + 6] * (1 - 0.6 * u));
        const al = (1 - u) * (1 - u);
        ctx.strokeStyle = FX_COL[a[o + 7]];
        ctx.beginPath();
        ctx.arc(a[o], a[o + 1], r, 0, Math.PI * 2);
        // a soft halo under a bright core, so a ring reads as light rather than a drawn outline
        ctx.globalAlpha = 0.22 * al;
        ctx.lineWidth = lw * 3.4;
        ctx.stroke();
        ctx.globalAlpha = 0.8 * al;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    }
    if (this.spLive) {
      const a = this.sp;
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = 0; i < SP_N; i++) {
        const o = i * SP_F;
        const t = a[o + 4];
        const life = a[o + 5];
        if (!(t < life)) continue;
        const u = t / life;
        const x = a[o];
        const y = a[o + 1];
        // the streak is the last ~18 ms of travel, so fast sparks read as lines and slow ones as dots
        const tx = x - a[o + 2] * 0.018;
        const ty = y - a[o + 3] * 0.018;
        ctx.globalAlpha = 1 - u * u;
        ctx.strokeStyle = FX_COL[a[o + 7]];
        ctx.lineWidth = Math.max(px, a[o + 6] * (1 - 0.5 * u));
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Device-pixel space (identity transform): the bloom at (bx, by) (its table point mapped by the scene), and the screen-edge
   * light over the whole canvas. Both are cached sprites drawn scaled: no gradients are built per frame.
   */
  drawScreen(ctx: CanvasRenderingContext2D, w: number, h: number, bx: number, by: number, unit: number): void {
    const bl = this.bl;
    if (bl.t < bl.life) {
      const u = bl.t / bl.life;
      const img = this.bloomSprite();
      const env = u < 0.12 ? u / 0.12 : (1 - u) * (1 - u) * 1.3;
      const sz = unit * (6 + 14 * easeOut(Math.min(1, u * 1.6))) * (0.7 + 0.3 * bl.k);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, 0.75 * bl.k * env);
      ctx.drawImage(img, bx - sz / 2, by - sz / 2, sz, sz);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    const vg = this.vg;
    if (vg.t < vg.life) {
      const u = vg.t / vg.life;
      const img = this.vigSprite(vg.c);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, vg.k * (u < 0.1 ? u / 0.1 : (1 - u) * (1 - u) * 1.23));
      ctx.drawImage(img, 0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
  }

  private puffImg: HTMLCanvasElement | null = null;
  /** a soft chalk-dust dot */
  private puffSprite(): HTMLCanvasElement {
    if (this.puffImg) return this.puffImg;
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(242,236,224,0.9)');
    gr.addColorStop(0.5, 'rgba(236,230,216,0.35)');
    gr.addColorStop(1, 'rgba(230,224,210,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    return (this.puffImg = c);
  }

  private bloomSprite(): HTMLCanvasElement {
    if (this.bloomImg) return this.bloomImg;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,252,236,0.95)');
    gr.addColorStop(0.12, 'rgba(255,232,170,0.7)');
    gr.addColorStop(0.4, 'rgba(255,196,95,0.22)');
    gr.addColorStop(1, 'rgba(255,170,80,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    return (this.bloomImg = c);
  }

  /** the edge light: clear in the middle, the colour along the edges (redrawn only when the colour changes) */
  private vigSprite(col: number): HTMLCanvasElement {
    if (this.vigImg && this.vigCol === col) return this.vigImg;
    const c = this.vigImg ?? document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, 128, 128);
    const gr = g.createRadialGradient(64, 64, 34, 64, 64, 92);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(0.55, FX_COL[col] + '40');
    gr.addColorStop(1, FX_COL[col] + 'b0');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    this.vigCol = col;
    return (this.vigImg = c);
  }
}

// ---------------------------------------------------------------- V24 ball in hand and aim line

/** one step of the spring the ball-in-hand lift follows (value, velocity -> value, velocity); it settles at the target */
export function liftStep(v: number, vel: number, target: number, dt: number): [number, number] {
  // a light, slightly under-damped spring: the drop settles with one small dip under the cloth line
  const k = 260;
  const c = 20;
  const steps = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const a = k * (target - v) - c * vel;
    vel += a * h;
    v += vel * h;
  }
  if (Math.abs(target - v) < 0.004 && Math.abs(vel) < 0.02) return [target, 0];
  return [v, vel];
}

/** the aim line fades in over this long when a turn begins (s) */
export const GUIDE_IN_T = 0.24;
/** ease-out for the aim line fade */
export function guideAlpha(t: number): number {
  const u = Math.max(0, Math.min(1, t / GUIDE_IN_T));
  return 1 - (1 - u) * (1 - u) * (1 - u);
}

/**
 * The cue ball held in hand (table units, the table transform applied): a cast shadow that drifts away from the ball
 * and softens as it lifts (`v` 0..1, a dip below 0 on the drop squeezes it in), and a lit ring that opens around it.
 */
export function drawLift(ctx: CanvasRenderingContext2D, x: number, y: number, v: number, r: number): void {
  const k = Math.max(-0.2, Math.min(1.2, v));
  if (Math.abs(k) < 0.01) return;
  const off = 2 + 13 * Math.max(0, k);
  const rad = r * (1.05 + 0.35 * k);
  ctx.save();
  const g = ctx.createRadialGradient(x + off * 0.6, y + off, 0, x + off * 0.6, y + off, rad * 1.25);
  const a = Math.max(0, 0.5 - 0.18 * k);
  g.addColorStop(0, `rgba(0,0,0,${a.toFixed(3)})`);
  g.addColorStop(0.6, `rgba(0,0,0,${(a * 0.5).toFixed(3)})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x + off * 0.6, y + off, rad * 1.25, 0, Math.PI * 2);
  ctx.fill();
  if (k > 0) {
    ctx.strokeStyle = `rgba(255,236,190,${(0.7 * Math.min(1, k)).toFixed(3)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(x, y, r + 6 + 7 * Math.min(1, k), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
