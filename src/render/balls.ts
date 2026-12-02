/**
 * Rolling-ball painter. Each ball keeps an orientation matrix; the light is fixed on the
 * screen so the highlight stays put while stripes, numbers and surface patterns roll underneath it.
 * Repaints are budgeted per frame and only balls that turned are repainted; a still ball is never repainted.
 *
 * Ball sets (V8): every set shares the standard colour per number, the white cue ball, the black 8 and
 * the number-disc convention. A set changes only the material: highlight shape, sheen, band edge and a
 * subtle surface pattern that rolls with the ball. Material layers are rebuilt only on a size or set change.
 */
import type { Item } from '../game/data';

export const BALL_COLORS: Record<number, string> = {
  0: '#fbf8ef',
  1: '#ffc61a',
  2: '#1f5cff',
  3: '#f2252b',
  4: '#8b3ce0',
  5: '#ff6a12',
  6: '#0fae58',
  7: '#7a1230',
  8: '#16141c',
  9: '#ffc61a',
  10: '#1f5cff',
  11: '#f2252b',
  12: '#8b3ce0',
  13: '#ff6a12',
  14: '#0fae58',
  15: '#7a1230',
};

/** What the renderer needs from a ball-set item: the finish and its optional band / edge / pin colours. */
export interface BallSetSpec {
  finish: string;
  band?: string;
  edge?: string;
  pin?: string;
}

export const CLASSIC_SET: BallSetSpec = { finish: 'classic' };

/** Ball-set item (slot `balls`) to a render spec. Missing or unknown items fall back to Classic. */
export function ballSpec(it?: Item | BallSetSpec | null): BallSetSpec {
  if (!it) return CLASSIC_SET;
  if ('finish' in it) return it;
  if (it.slot !== 'balls') return CLASSIC_SET;
  const c = it.colors ?? {};
  return { finish: it.pattern && FINISHES[it.pattern] ? it.pattern : 'classic', band: c.band, edge: c.edge, pin: c.pin };
}

const specKey = (s: BallSetSpec) => `${s.finish}|${s.band ?? ''}|${s.edge ?? ''}|${s.pin ?? ''}`;

type Tex = '' | 'pearl' | 'marble' | 'crackle' | 'agate' | 'opal' | 'resin' | 'glass' | 'sunset';

/** Material description for one finish. Lighting terms are screen fixed; `tex` rolls with the ball. */
interface Finish {
  /** hot specular strength and tightness */
  spec: number;
  pow: number;
  /** broad sheen (satin lobe) */
  sheen: number;
  sheenPow: number;
  /** soft fill-light highlight on the upper right */
  fill: number;
  /** clear-coat window reflection */
  env: number;
  /** window softness: 0 crisp, 1 soft */
  soft: number;
  /** diffuse wrap (higher = flatter, enamel-like) and ambient floor */
  wrap: number;
  amb: number;
  /** colour value and saturation multipliers */
  depth: number;
  sat: number;
  rim: [number, number, number];
  rimK: number;
  bounce: number;
  tex: Tex;
  texK: number;
  /** tint of the specular (1,1,1 = white) */
  specTint?: [number, number, number];
}

const COOL: [number, number, number] = [150, 175, 225];
const base: Finish = { spec: 1, pow: 130, sheen: 0.14, sheenPow: 16, fill: 0.16, env: 0.85, soft: 0.5, wrap: 0.35, amb: 0.2, depth: 1, sat: 1, rim: COOL, rimK: 0.42, bounce: 0.5, tex: '', texK: 0 };
const fin = (o: Partial<Finish>): Finish => ({ ...base, ...o });

/** one treatment per finish name used in the catalog */
export const FINISHES: Record<string, Finish> = {
  classic: base,
  gloss: fin({ spec: 1.4, pow: 260, sheen: 0.08, sheenPow: 26, fill: 0.24, env: 1.45, soft: 0.12, wrap: 0.3 }),
  enamel: fin({ spec: 0.75, pow: 64, sheen: 0.2, sheenPow: 9, fill: 0.08, env: 0.42, soft: 0.8, wrap: 0.6, amb: 0.27, sat: 0.96 }),
  lacquer: fin({ spec: 1.45, pow: 300, sheen: 0.1, sheenPow: 30, fill: 0.22, env: 1.25, soft: 0.2, wrap: 0.28, depth: 0.86, sat: 1.12 }),
  pearl: fin({ spec: 1.1, pow: 150, sheen: 0.22, sheenPow: 12, env: 0.9, tex: 'pearl', texK: 1 }),
  porcelain: fin({ spec: 0.5, pow: 34, sheen: 0.3, sheenPow: 6, fill: 0.06, env: 0.3, soft: 1, wrap: 0.5, amb: 0.25, sat: 0.92, depth: 1.03 }),
  marbled: fin({ spec: 0.95, pow: 110, sheen: 0.16, env: 0.75, tex: 'marble', texK: 1 }),
  sunset: fin({ spec: 1.25, pow: 180, env: 0.95, soft: 0.35, rim: [255, 158, 92], rimK: 1.05, bounce: 0.35, tex: 'sunset', texK: 1, specTint: [1, 0.93, 0.82] }),
  ceramic: fin({ spec: 1, pow: 95, sheen: 0.22, sheenPow: 11, env: 0.8, soft: 0.6, tex: 'crackle', texK: 1 }),
  satin: fin({ spec: 0.26, pow: 22, sheen: 0.3, sheenPow: 5, fill: 0.05, env: 0.1, soft: 1, wrap: 0.45 }),
  resin: fin({ spec: 1.15, pow: 170, env: 0.85, depth: 0.93, tex: 'resin', texK: 1 }),
  agate: fin({ spec: 1.1, pow: 140, env: 0.8, tex: 'agate', texK: 1 }),
  glass: fin({ spec: 1.5, pow: 280, sheen: 0.06, env: 1.1, soft: 0.25, wrap: 0.3, amb: 0.2, tex: 'glass', texK: 1 }),
  deco: fin({ spec: 0.5, pow: 42, sheen: 0.26, sheenPow: 8, env: 0.3, soft: 0.9, wrap: 0.42 }),
  opal: fin({ spec: 1.3, pow: 230, env: 1.1, soft: 0.3, depth: 0.95, tex: 'opal', texK: 1 }),
};

type M3 = Float64Array; // row-major 3x3, ball frame -> screen frame

function ident(): M3 {
  return new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
}

function rotate(m: M3, kx: number, ky: number, kz: number, ang: number): void {
  // R = rotation about unit axis k by ang; m = R * m
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const t = 1 - c;
  const r00 = t * kx * kx + c,
    r01 = t * kx * ky - s * kz,
    r02 = t * kx * kz + s * ky;
  const r10 = t * kx * ky + s * kz,
    r11 = t * ky * ky + c,
    r12 = t * ky * kz - s * kx;
  const r20 = t * kx * kz - s * ky,
    r21 = t * ky * kz + s * kx,
    r22 = t * kz * kz + c;
  for (let col = 0; col < 3; col++) {
    const a = m[col],
      b = m[3 + col],
      d = m[6 + col];
    m[col] = r00 * a + r01 * b + r02 * d;
    m[3 + col] = r10 * a + r11 * b + r12 * d;
    m[6 + col] = r20 * a + r21 * b + r22 * d;
  }
}

function orthonormalize(m: M3): void {
  // Gram-Schmidt on columns
  let x0 = m[0],
    x1 = m[3],
    x2 = m[6];
  let l = Math.hypot(x0, x1, x2);
  x0 /= l;
  x1 /= l;
  x2 /= l;
  let y0 = m[1],
    y1 = m[4],
    y2 = m[7];
  const dp = x0 * y0 + x1 * y1 + x2 * y2;
  y0 -= dp * x0;
  y1 -= dp * x1;
  y2 -= dp * x2;
  l = Math.hypot(y0, y1, y2);
  y0 /= l;
  y1 /= l;
  y2 /= l;
  const z0 = x1 * y2 - x2 * y1;
  const z1 = x2 * y0 - x0 * y2;
  const z2 = x0 * y1 - x1 * y0;
  m[0] = x0;
  m[3] = x1;
  m[6] = x2;
  m[1] = y0;
  m[4] = y1;
  m[7] = y2;
  m[2] = z0;
  m[5] = z1;
  m[8] = z2;
}

function hexRgb(h: string): [number, number, number] {
  const v = parseInt(h.slice(1, 7), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** the resting pose: solids show the number, stripes show the band across the face */
function basePose(n: number, m: M3): void {
  m.set([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  rotate(m, 1, 0, 0, n >= 9 ? Math.PI + 0.72 + (n % 3) * 0.1 : Math.PI + 0.3 + (n % 4) * 0.1);
  rotate(m, 0, 0, 1, n * 0.9);
}

interface Sprite {
  n: number;
  m: M3;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  img: ImageData;
  dirty: boolean;
  updates: number;
}

const smooth = (e0: number, e1: number, x: number): number => {
  const t = x <= e0 ? 0 : x >= e1 ? 1 : (x - e0) / (e1 - e0);
  return t * t * (3 - 2 * t);
};

/**
 * Each ball is painted per pixel from a cached normal map:
 * - wrapped diffuse light from the upper left with a soft terminator
 * - a hot specular, a broad sheen and a clear-coat window, all screen fixed and shaped by the finish
 * - a fresnel rim and felt-coloured bounce light at the lower edge, plus a thin limb line against the cloth
 * - ambient occlusion where the ball meets the cloth
 * Stripe bands, number discs, numerals, cue-ball spots and finish patterns are evaluated in the ball's own
 * frame and antialiased across a one-pixel band, so edges stay smooth while rolling and never crawl.
 */
export class BallPainter {
  size = 0;
  private sprites: Sprite[] = [];
  private nx!: Float32Array;
  private ny!: Float32Array;
  private nz!: Float32Array;
  private alpha!: Float32Array;
  /** blend half-width in ball-frame units for one screen pixel at this point */
  private edge!: Float32Array;
  /** 0 inside, 1 on the outermost pixel ring (outline against the cloth) */
  private limb!: Float32Array;
  // material layers for the current finish (rebuilt on size or set change only)
  private diffuse!: Float32Array;
  private spec!: Float32Array;
  private rim!: Float32Array;
  private bounce!: Float32Array;
  private env!: Float32Array;
  /** finish-specific screen-fixed term: glass caustic, resin ember, sunset warm side */
  private aux!: Float32Array;
  private numerals: Map<number, { data: Float32Array; w: number }> = new Map();
  private felt: [number, number, number] = [19, 125, 115];
  private rr = 0;
  budgetMs = 2.2;
  shadow: HTMLCanvasElement | null = null;
  private rgb: Float32Array = new Float32Array(16 * 3);
  private set: BallSetSpec = CLASSIC_SET;
  private fin: Finish = base;
  private clarity = false;
  private white: [number, number, number] = [251, 248, 239];
  private edgeC: [number, number, number] | null = null;
  private pinC: [number, number, number] | null = null;
  /** 0 at match size, 1 at large preview size: pattern amplitude and frequency follow it */
  private detail = 0;
  /** maximum sprite size (match sprites stay small; previews may go larger) */
  maxSize = 112;

  constructor() {
    for (let n = 0; n <= 15; n++) {
      const m = ident();
      basePose(n, m);
      const canvas = document.createElement('canvas');
      this.sprites.push({ n, m, canvas, ctx: canvas.getContext('2d')!, img: null as unknown as ImageData, dirty: true, updates: 0 });
    }
    this.applyColors();
  }

  setFelt(hex: string): void {
    this.felt = hexRgb(hex);
    this.sprites.forEach((s) => (s.dirty = true));
  }

  /** Equip a ball set and the Table Clarity option. Only a real change rebuilds layers and repaints. */
  setSet(spec: BallSetSpec | null | undefined, clarity = false): void {
    const sp = spec ?? CLASSIC_SET;
    if (specKey(sp) === specKey(this.set) && clarity === this.clarity) return;
    this.set = sp;
    this.clarity = clarity;
    this.fin = FINISHES[sp.finish] ?? base;
    this.white = sp.band ? hexRgb(sp.band) : [251, 248, 239];
    // the cue ball and the white parts stay clearly white whatever the band tint
    const wl = this.white[0] * 0.3 + this.white[1] * 0.59 + this.white[2] * 0.11;
    if (wl < 236) this.white = this.white.map((c) => c + (255 - c) * 0.5) as [number, number, number];
    this.edgeC = sp.edge ? hexRgb(sp.edge) : null;
    this.pinC = sp.pin ? hexRgb(sp.pin) : null;
    this.applyColors();
    if (this.size) this.buildLight();
    this.markAll();
  }

  private applyColors(): void {
    const f = this.fin;
    for (let n = 0; n <= 15; n++) {
      const c = hexRgb(BALL_COLORS[n]);
      const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
      for (let i = 0; i < 3; i++) this.rgb[n * 3 + i] = Math.max(0, Math.min(255, (l + (c[i] - l) * f.sat) * f.depth));
    }
  }

  /** Allocate sprites for a ball diameter in device pixels. */
  resize(diameterPx: number): void {
    const S = Math.max(8, Math.min(this.maxSize, Math.round(diameterPx)));
    if (S === this.size) return;
    this.size = S;
    const N = S * S;
    this.nx = new Float32Array(N);
    this.ny = new Float32Array(N);
    this.nz = new Float32Array(N);
    this.alpha = new Float32Array(N);
    this.edge = new Float32Array(N);
    this.limb = new Float32Array(N);
    const r = S / 2;
    this.detail = smooth(26, 72, S);
    for (let j = 0; j < S; j++)
      for (let i = 0; i < S; i++) {
        const k = j * S + i;
        // 4x4 supersampled coverage for a clean, round silhouette
        let cov = 0;
        for (let sj = 0; sj < 4; sj++)
          for (let si = 0; si < 4; si++) {
            const sx = (i + (si + 0.5) / 4 - r) / r;
            const sy = (j + (sj + 0.5) / 4 - r) / r;
            if (sx * sx + sy * sy < 1) cov++;
          }
        this.alpha[k] = cov / 16;
        if (!cov) continue;
        let x = (i + 0.5 - r) / r;
        let y = (j + 0.5 - r) / r;
        const dc = Math.sqrt(x * x + y * y);
        this.limb[k] = smooth(1 - 2.1 / r, 1 - 0.2 / r, dc);
        let d2 = x * x + y * y;
        if (d2 >= 0.995) {
          // edge pixel centred outside the disc: shade it as the limb
          const l = Math.sqrt(d2) / 0.997;
          x /= l;
          y /= l;
          d2 = x * x + y * y;
        }
        const z = -Math.sqrt(Math.max(0, 1 - d2));
        this.nx[k] = x;
        this.ny[k] = y;
        this.nz[k] = z;
        // one screen pixel spans 1/r in normal space; on the ball surface that stretches toward the limb
        this.edge[k] = Math.min(0.35, (0.9 / r) / Math.max(0.22, Math.abs(z)));
      }
    for (const s of this.sprites) {
      s.canvas.width = S;
      s.canvas.height = S;
      s.img = s.ctx.createImageData(S, S);
      s.dirty = true;
    }
    this.numerals.clear();
    this.buildLight();
    this.makeShadow();
  }

  /** Screen-fixed material layers for the current finish and size. */
  private buildLight(): void {
    const S = this.size;
    const N = S * S;
    const f = this.fin;
    this.diffuse = new Float32Array(N);
    this.spec = new Float32Array(N);
    this.rim = new Float32Array(N);
    this.bounce = new Float32Array(N);
    this.env = new Float32Array(N);
    this.aux = new Float32Array(N);
    // key light from the upper left toward the viewer; a soft fill from the upper right
    const L = norm(-0.42, -0.58, -0.7);
    const Fl = norm(0.55, -0.35, -0.76);
    const H = norm(L[0], L[1], L[2] - 1);
    const H2 = norm(Fl[0], Fl[1], Fl[2] - 1);
    const soft = 0.25 + 0.6 * f.soft;
    for (let k = 0; k < N; k++) {
      if (this.alpha[k] <= 0) continue;
      const x = this.nx[k];
      const y = this.ny[k];
      const z = this.nz[k];
      const nl = x * L[0] + y * L[1] + z * L[2];
      const nf = x * Fl[0] + y * Fl[1] + z * Fl[2];
      const wrap = Math.max(0, (nl + f.wrap) / (1 + f.wrap));
      const fill = Math.max(0, (nf + 0.2) / 1.2) * 0.16;
      // ambient occlusion toward the cloth contact (lower right, away from the light)
      const d2 = x * x + y * y;
      const ao = 1 - 0.34 * smooth(0.2, 1, y * 0.8 + x * 0.35) * smooth(0.35, 1, d2);
      this.diffuse[k] = (f.amb + (0.92 + 0.2 - f.amb) * wrap * wrap + fill) * ao;
      const nh = Math.max(0, x * H[0] + y * H[1] + z * H[2]);
      const nh2 = Math.max(0, x * H2[0] + y * H2[1] + z * H2[2]);
      this.spec[k] = Math.pow(nh, f.pow) * 1.25 * f.spec + Math.pow(nh, f.sheenPow) * f.sheen + Math.pow(nh2, 60) * f.fill;
      const fres = Math.pow(1 - Math.abs(z), 3);
      if (f.tex === 'sunset') {
        // apricot rim light from the lower right (a low sun through a window), cool room above
        this.rim[k] = fres * smooth(-0.4, 0.9, x * 0.75 + y * 0.45);
        this.aux[k] = fres * 0.3 * smooth(-1, 0.3, -y);
      } else this.rim[k] = fres * smooth(-1, 0.3, -y);
      this.bounce[k] = fres * f.bounce * smooth(0, 1, y);
      // clear coat: a rounded-rectangle window reflected on the upper half, stronger toward the limb
      const wx = (x + 0.12) / 0.62;
      const wy = (y + 0.5) / 0.2;
      const win = (1 - smooth(1 - soft, 1, Math.abs(wx))) * (1 - smooth(1 - soft * 1.1, 1, Math.abs(wy)));
      this.env[k] = win * (0.1 + 0.22 * Math.pow(1 - Math.abs(z), 1.5)) * f.env;
      if (f.tex === 'glass') {
        // light focused through the body: a caustic glow opposite the key light, and a darker core
        const cx = x - 0.34;
        const cy = y - 0.4;
        this.aux[k] = Math.exp(-(cx * cx + cy * cy) / 0.045) * 0.75 + 0.2 * fres;
        this.diffuse[k] *= 0.9 + 0.2 * fres;
      } else if (f.tex === 'resin') {
        // ember glow: light scattered inside the resin shows on the shadow side
        this.aux[k] = (1 - wrap) * smooth(0.1, 0.9, Math.sqrt(d2)) * (1 - 0.5 * fres);
      }
    }
  }

  private makeShadow(): void {
    // grounded contact shadow: a tight dark core right under the ball plus a soft penumbra away from the light
    const S = this.size;
    const c = document.createElement('canvas');
    c.width = Math.ceil(S * 1.6);
    c.height = Math.ceil(S * 1.6);
    const g = c.getContext('2d')!;
    const cx = c.width / 2;
    const cy = c.height / 2;
    g.save();
    g.translate(cx, cy);
    g.scale(1.08, 0.94);
    const pen = g.createRadialGradient(0, 0, S * 0.15, 0, 0, S * 0.72);
    pen.addColorStop(0, 'rgba(0,0,0,0.4)');
    pen.addColorStop(0.55, 'rgba(0,0,0,0.18)');
    pen.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = pen;
    g.beginPath();
    g.arc(0, 0, S * 0.72, 0, Math.PI * 2);
    g.fill();
    g.restore();
    const core = g.createRadialGradient(cx - S * 0.08, cy - S * 0.11, 0, cx - S * 0.08, cy - S * 0.11, S * 0.42);
    core.addColorStop(0, 'rgba(0,0,0,0.62)');
    core.addColorStop(0.6, 'rgba(0,0,0,0.3)');
    core.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = core;
    g.fillRect(0, 0, c.width, c.height);
    this.shadow = c;
  }

  private numeral(n: number): { data: Float32Array; w: number } {
    let m = this.numerals.get(n);
    if (m) return m;
    const w = 96;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = w;
    const g = c.getContext('2d')!;
    g.fillStyle = '#000';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // big, heavy glyphs: at match size the disc is only 12-16 device px across
    g.font = `900 ${n >= 10 ? 62 : 72}px "DM Sans", "Helvetica Neue", Arial, sans-serif`;
    g.save();
    g.translate(w / 2, w / 2 + 4);
    if (n >= 10) g.scale(0.8, 1); // condensed two-digit numbers keep their height
    g.fillText(String(n), 0, 0);
    g.restore();
    if (n === 6 || n === 9) g.fillRect(w / 2 - 15, w / 2 + 34, 30, 6);
    const raw = g.getImageData(0, 0, w, w).data;
    const data = new Float32Array(w * w);
    for (let i = 0; i < w * w; i++) data[i] = raw[i * 4 + 3] / 255;
    m = { data, w };
    this.numerals.set(n, m);
    return m;
  }

  /** Roll a ball by its roll velocity (screen-space direction, px/s in table units scaled). */
  roll(n: number, sux: number, suy: number, es: number, dt: number, radius: number): void {
    const sp = this.sprites[n];
    const u = Math.hypot(sux, suy);
    if (u > 0.5) {
      const ang = (u * dt) / radius;
      rotate(sp.m, suy / u, -sux / u, 0, ang);
      sp.dirty = true;
    }
    if (Math.abs(es) > 1) {
      const ang = Math.max(-0.25, Math.min(0.25, ((es * dt) / radius) * 0.45));
      rotate(sp.m, 0, 0, 1, ang);
      sp.dirty = true;
    }
    if (sp.dirty && ++sp.updates % 48 === 0) orthonormalize(sp.m);
  }

  /** Put a ball in an explicit pose: its resting pose, then turns about the screen x, y and z axes. */
  pose(n: number, rx = 0, ry = 0, rz = 0): void {
    const sp = this.sprites[n];
    basePose(n, sp.m);
    if (rx) rotate(sp.m, 1, 0, 0, rx);
    if (ry) rotate(sp.m, 0, 1, 0, ry);
    if (rz) rotate(sp.m, 0, 0, 1, rz);
    sp.dirty = true;
  }

  /** true if any on-table sprite still needs a repaint (the scene must keep drawing) */
  pending(onTable: (n: number) => boolean): boolean {
    for (const s of this.sprites) if (s.dirty && onTable(s.n)) return true;
    return false;
  }

  markAll(): void {
    this.sprites.forEach((s) => (s.dirty = true));
  }

  /** Repaint dirty sprites inside the frame budget (at least four per frame). */
  update(onTable: (n: number) => boolean): void {
    const t0 = performance.now();
    let painted = 0;
    for (let k = 0; k < 16; k++) {
      const s = this.sprites[(this.rr + k) % 16];
      if (!s.dirty || !onTable(s.n)) continue;
      if (painted >= 4 && performance.now() - t0 > this.budgetMs) {
        this.rr = (this.rr + k) % 16;
        return;
      }
      this.paint(s);
      painted++;
    }
    this.rr = (this.rr + 5) % 16;
  }

  sprite(n: number): HTMLCanvasElement {
    const s = this.sprites[n];
    if (!s.img) this.resize(this.size || 24);
    if (s.dirty && s.updates === 0) this.paint(s);
    return s.canvas;
  }

  /** paint now if dirty (previews) */
  fresh(n: number): HTMLCanvasElement {
    const s = this.sprites[n];
    if (!s.img) this.resize(this.size || 24);
    if (s.dirty) this.paint(s);
    return s.canvas;
  }

  private paint(s: Sprite): void {
    const S = this.size;
    const data = s.img.data;
    const n = s.n;
    const f = this.fin;
    const clar = this.clarity;
    const det = this.detail;
    const br = this.rgb[n * 3];
    const bg = this.rgb[n * 3 + 1];
    const bb = this.rgb[n * 3 + 2];
    const [wr, wg, wb] = this.white;
    const stripe = n >= 9;
    // stripe band edge: a slightly narrower band keeps stripes distinct from solids (clarity widens the white)
    const capT = clar ? 0.48 : 0.44;
    const cue = n === 0;
    const eight = n === 8;
    const m = s.m;
    const num = cue ? null : this.numeral(n);
    const nw = num ? num.w : 0;
    const nd = num ? num.data : null;
    const disc = clar ? 0.77 : 0.8;
    const discR = Math.sqrt(1 - disc * disc);
    // keep numerals upright on screen: each disc gets a reading frame (U right, V down) projected
    // onto its plane, so the glyph never reads sideways or upside down however the ball has rolled
    const D0 = m[2], D1 = m[5], D2 = m[8];
    const frame = (s: number) => {
      const dx = D0 * s, dy = D1 * s, dz = D2 * s;
      let ux = 1 - dx * dx, uy = -dx * dy, uz = -dx * dz;
      let ul = Math.hypot(ux, uy, uz);
      if (ul < 0.2) {
        // the pole points sideways: build U from the screen's vertical instead
        const vx0 = -dy * dx, vy0 = 1 - dy * dy, vz0 = -dy * dz;
        const vl0 = Math.hypot(vx0, vy0, vz0);
        const Vx = vx0 / vl0, Vy = vy0 / vl0, Vz = vz0 / vl0;
        // U = V x D (right-handed with screen x right, y down)
        ux = Vy * dz - Vz * dy;
        uy = Vz * dx - Vx * dz;
        uz = Vx * dy - Vy * dx;
        ul = Math.hypot(ux, uy, uz);
        return [ux / ul, uy / ul, uz / ul, Vx, Vy, Vz];
      }
      ux /= ul;
      uy /= ul;
      uz /= ul;
      let vx = -dy * dx,
        vy = 1 - dy * dy,
        vz = -dy * dz;
      const du = vx * ux + vy * uy + vz * uz;
      vx -= du * ux;
      vy -= du * uy;
      vz -= du * uz;
      const vl = Math.hypot(vx, vy, vz) || 1;
      return [ux, uy, uz, vx / vl, vy / vl, vz / vl];
    };
    const fP = frame(1);
    const fN = frame(-1);
    const fr = this.felt[0];
    const fg = this.felt[1];
    const fb = this.felt[2];
    // a black ball needs a stronger, cooler rim to read against dark cloth
    const rimK = f.rimK * (eight ? 1.9 : 1);
    const [rr0, rg0, rb0] = f.rim;
    const specK = (eight ? 1.15 : 1) * 255;
    const st = f.specTint ?? [1, 1, 1];
    const tex = cue ? '' : f.tex;
    const texK = f.texK * (0.45 + 0.55 * det);
    // pattern frequency: simpler (lower frequency) at match size, finer in large previews
    const fq = 0.75 + 0.5 * det;
    // Table Clarity always inks the band edge (a light set edge would not read without hue)
    const edgeC = clar ? ([18, 14, 24] as [number, number, number]) : this.edgeC;
    const pinC = this.pinC;
    const ink = clar ? 8 : 20;
    for (let k = 0; k < S * S; k++) {
      const a = this.alpha[k];
      const o = k * 4;
      if (a <= 0) {
        data[o + 3] = 0;
        continue;
      }
      const x = this.nx[k];
      const y = this.ny[k];
      const z = this.nz[k];
      const e = this.edge[k];
      // screen -> ball frame: q = M^T p
      const qx = m[0] * x + m[3] * y + m[6] * z;
      const qy = m[1] * x + m[4] * y + m[7] * z;
      const qz = m[2] * x + m[5] * y + m[8] * z;
      const az = qz < 0 ? -qz : qz;
      let r: number, g: number, b: number;
      /** how much of this pixel is ball colour (not white): finish glows act on colour only */
      let colAmt = 0;
      if (cue) {
        // red measle spots on two axes, edges blended
        const ax = qx < 0 ? -qx : qx;
        const spot = Math.max(smooth(0.962 - e, 0.962 + e, az), smooth(0.962 - e, 0.962 + e, ax));
        r = wr + (214 - wr) * spot;
        g = wg + (40 - wg) * spot;
        b = wb + (52 - wb) * spot;
      } else {
        // white amount: stripe caps, then the number disc
        let wht = stripe ? smooth(capT - e, capT + e, az) : 0;
        const dk = smooth(disc - e, disc + e, az);
        if (dk > wht) wht = dk;
        let cr = br,
          cg = bg,
          cb = bb;
        let hr = wr,
          hg = wg,
          hb = wb;
        // finish pattern in the ball's own frame (rolls with the ball, never on the number disc)
        if (tex && dk < 1) {
          const tk = texK * (1 - dk);
          switch (tex) {
            case 'pearl': {
              const s1 = Math.sin(6.5 * fq * qx + 3.2 * Math.sin(4.3 * qy + 1.7) + 2.1 * qz);
              const s2 = Math.sin(5.1 * fq * qy - 2.7 * Math.sin(3.9 * qz) + 1.3 * qx);
              cr += (18 * s1 + 10) * tk;
              cg += (12 * s2 + 8) * tk;
              cb += (-14 * s1 + 16) * tk;
              hr += -6 * s2 * tk;
              hg += 4 * s1 * tk;
              hb += 8 * s2 * tk;
              break;
            }
            case 'marble': {
              const v = Math.sin(4.2 * fq * qx + 2.6 * Math.sin(3.1 * qy + 0.7) + 1.9 * Math.sin(5.3 * fq * qz));
              const w = 0.3 - 0.12 * det;
              const vein = Math.exp(-(v * v) / (w * w));
              const mot = Math.sin(9 * fq * qy + 3 * Math.sin(7 * qx)) * 0.5;
              const lk = (0.42 * vein + 0.06 * mot) * tk;
              cr += (Math.min(255, cr * 1.3 + 40) - cr) * lk;
              cg += (Math.min(255, cg * 1.3 + 40) - cg) * lk;
              cb += (Math.min(255, cb * 1.3 + 40) - cb) * lk;
              const dkv = 0.1 * vein * tk;
              hr -= hr * dkv;
              hg -= hg * dkv * 0.9;
              hb -= hb * dkv * 0.8;
              break;
            }
            case 'crackle': {
              const f1 = Math.abs(Math.sin(14 * fq * qx + 2.5 * Math.sin(9 * qy)));
              const f2 = Math.abs(Math.sin(13 * fq * qy + 2.5 * Math.sin(8 * qz) + 1));
              const f3 = Math.abs(Math.sin(12 * fq * qz + 2.5 * Math.sin(10 * qx) + 2));
              const mm = Math.min(f1, f2, f3);
              const lw = 14 * fq * e;
              const line = 1 - smooth(0.03, 0.06 + lw, mm);
              const dl = line * (0.1 + 0.2 * det) * tk;
              cr -= cr * dl;
              cg -= cg * dl;
              cb -= cb * dl;
              hr -= hr * dl * 0.6;
              hg -= hg * dl * 0.6;
              hb -= hb * dl * 0.55;
              break;
            }
            case 'agate': {
              const bnd = Math.sin((10 + 12 * det) * (qx * 0.8 + qy * 0.6) + 2.4 * Math.sin(3.3 * qz + 2 * qx));
              const kk = 1 + 0.12 * bnd * tk;
              cr = Math.min(255, cr * kk + 6 * bnd * tk);
              cg = Math.min(255, cg * kk + 6 * bnd * tk);
              cb = Math.min(255, cb * kk + 8 * bnd * tk);
              hr -= 5 * (1 - bnd) * tk;
              hg -= 3 * (1 - bnd) * tk;
              break;
            }
            case 'opal': {
              const ph = 7 * qx + 5 * Math.sin(6 * qy) + 4 * qz;
              // soft patches of play-of-colour (low frequency so it never reads as confetti)
              const fire = smooth(0.15, 0.85, Math.sin(4.2 * fq * qx + 2 * Math.sin(3.4 * qz)) * Math.sin(3.8 * fq * qy + 2 * Math.sin(2.6 * qx)));
              const fk = 0.36 * fire * tk;
              const ra = 128 + 127 * Math.sin(ph);
              const ga = 128 + 127 * Math.sin(ph + 2.1);
              const ba = 128 + 127 * Math.sin(ph + 4.2);
              cr += (ra - cr) * fk;
              cg += (ga - cg) * fk;
              cb += (ba - cb) * fk;
              hr += (ra - hr) * fk * 0.45;
              hg += (ga - hg) * fk * 0.45;
              hb += (ba - hb) * fk * 0.45;
              break;
            }
            case 'resin': {
              const cl = Math.sin(3 * qx + 2 * Math.sin(4 * qy)) * Math.sin(3.5 * qz + 1);
              const kk = 1 + 0.1 * cl * tk;
              cr *= kk;
              cg *= kk;
              cb *= kk;
              break;
            }
            case 'glass': {
              const fr2 = Math.sin(5 * fq * qy + 2 * Math.sin(4 * qx));
              cr += 8 * fr2 * tk;
              cg += 10 * fr2 * tk;
              cb += 12 * fr2 * tk;
              hr -= 4 * tk;
              hb += (255 - hb) * 0.3 * tk;
              break;
            }
          }
        }
        r = cr + (hr - cr) * wht;
        g = cg + (hg - cg) * wht;
        b = cb + (hb - cb) * wht;
        colAmt = 1 - wht;
        if (stripe) {
          // band edge line (set edge colour, or ink in Table Clarity), then an inner pinstripe
          if (edgeC) {
            const ew = 0.012 + (clar ? 0.012 : 0);
            const ln = 1 - smooth(ew, ew + e * 1.1, Math.abs(az - capT));
            if (ln > 0) {
              const lk = ln * (clar ? 0.95 : 0.85);
              r += (edgeC[0] - r) * lk;
              g += (edgeC[1] - g) * lk;
              b += (edgeC[2] - b) * lk;
            }
          }
          if (pinC) {
            const ln = 1 - smooth(0.007, 0.007 + e * 1.1, Math.abs(az - (capT - 0.075)));
            if (ln > 0) {
              const lk = ln * 0.8;
              r += (pinC[0] - r) * lk;
              g += (pinC[1] - g) * lk;
              b += (pinC[2] - b) * lk;
            }
          }
          if (clar) {
            // stripes carry a ring around the number: they read as stripes without hue
            const ring = 1 - smooth(0.012, 0.012 + e * 1.1, Math.abs(az - (disc - 0.035)));
            if (ring > 0) {
              const lk = ring * 0.9;
              r += (br * 0.5 - r) * lk;
              g += (bg * 0.5 - g) * lk;
              b += (bb * 0.5 - b) * lk;
            }
          }
        } else {
          // a fine printed ring around the number disc (solids; heavier in Table Clarity)
          const ring = 1 - smooth(0, (clar ? 0.024 : 0.014) + e, Math.abs(az - (disc + 0.004)));
          if (ring > 0) {
            const k2 = ring * (clar ? 0.6 : 0.35);
            r *= 1 - k2;
            g *= 1 - k2;
            b *= 1 - k2;
          }
        }
        if (dk > 0 && nd) {
          // bilinear numeral lookup on the disc
          const fr0 = qz > 0 ? fP : fN;
          const u = (((x * fr0[0] + y * fr0[1] + z * fr0[2]) / discR) * 0.5 + 0.5) * nw - 0.5;
          const v = (((x * fr0[3] + y * fr0[4] + z * fr0[5]) / discR) * 0.5 + 0.5) * nw - 0.5;
          const ix = Math.floor(u);
          const iy = Math.floor(v);
          if (ix >= 0 && iy >= 0 && ix < nw - 1 && iy < nw - 1) {
            const fx = u - ix;
            const fy = v - iy;
            const p0 = iy * nw + ix;
            const inkA = (nd[p0] * (1 - fx) + nd[p0 + 1] * fx) * (1 - fy) + (nd[p0 + nw] * (1 - fx) + nd[p0 + nw + 1] * fx) * fy;
            if (inkA > 0) {
              const ik = Math.min(1, inkA * dk * (clar ? 1.15 : 1));
              r += (ink - r) * ik;
              g += (ink * 0.8 - g) * ik;
              b += (ink * 1.4 - b) * ik;
            }
          }
        }
      }
      const d = this.diffuse[k];
      const sp = this.spec[k] * specK;
      const rim = this.rim[k] * rimK;
      const bo = this.bounce[k];
      const env = this.env[k] * 255;
      // room rim, felt bounce, then the specular on top
      let R = r * d + rim * rr0 + fr * bo + sp * st[0] + env * 0.92;
      let G = g * d + rim * rg0 + fg * bo + sp * st[1] + env * 0.96;
      let B = b * d + rim * rb0 + fb * bo + sp * st[2] + env;
      if (tex === 'glass') {
        const ax = this.aux[k] * colAmt;
        R += r * ax * 0.7;
        G += g * ax * 0.7;
        B += b * ax * 0.7;
      } else if (tex === 'resin') {
        const ax = this.aux[k] * 0.42 * (0.25 + 0.75 * colAmt);
        R += (r * 0.55 + 70) * ax;
        G += (g * 0.35 + 22) * ax;
        B += b * 0.12 * ax;
      } else if (tex === 'sunset') {
        const ax = this.aux[k];
        R += 120 * ax;
        G += 150 * ax;
        B += 210 * ax;
      }
      // outline: a thin dark line holds the silhouette against the cloth; the 8 gets a light one
      const lb = this.limb[k];
      if (lb > 0) {
        if (eight) {
          const lk = lb * (clar ? 0.55 : 0.25);
          R += (190 - R) * lk;
          G += (200 - G) * lk;
          B += (222 - B) * lk;
        } else {
          const lk = lb * (clar ? 0.62 : 0.24);
          R *= 1 - lk;
          G *= 1 - lk;
          B *= 1 - lk;
        }
      }
      // soft shoulder instead of a hard clip keeps highlights smooth
      if (R > 235) R = 235 + (R - 235) * 0.3;
      if (G > 235) G = 235 + (G - 235) * 0.3;
      if (B > 235) B = 235 + (B - 235) * 0.3;
      data[o] = R;
      data[o + 1] = G;
      data[o + 2] = B;
      data[o + 3] = a * 255;
    }
    s.ctx.putImageData(s.img, 0, 0);
    s.dirty = false;
    s.updates++;
  }
}

function norm(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

// ---------------------------------------------------------------- previews

const previewPainters = new Map<string, { p: BallPainter; poses: string[] }>();

export interface BallPreviewOpts {
  /** Table Clarity treatment */
  clarity?: boolean;
  /** cloth colour for the bounce light (default Classic Teal) */
  felt?: string;
  /** draw the contact shadow under the ball (default true) */
  shadow?: boolean;
}

/**
 * Draw one ball of any set at any size (Collection Studio, Locker, previews).
 *   ctx  target canvas context; its current transform scale picks the sprite resolution
 *   set  a ball-set Item (slot `balls`), a BallSetSpec, or null for Classic
 *   n    ball number 0..15 (0 = cue ball)
 *   x,y  centre and r radius, in the context's current units
 *   rot  optional pose: a number turns the ball about the vertical screen axis (turntable);
 *        {x, y, z} turns it about the screen axes in that order (radians), starting from the resting pose
 * Sprites are cached per set, size and pose, so redrawing an unchanged preview costs one drawImage.
 */
export function drawBallPreview(
  ctx: CanvasRenderingContext2D,
  set: Item | BallSetSpec | null | undefined,
  n: number,
  x: number,
  y: number,
  r: number,
  rot?: number | { x?: number; y?: number; z?: number },
  opts: BallPreviewOpts = {},
): void {
  const spec = ballSpec(set);
  const t = ctx.getTransform();
  const scale = Math.hypot(t.a, t.b) || 1;
  const S = Math.max(8, Math.min(256, Math.round(2 * r * scale)));
  const key = `${specKey(spec)}|${S}|${opts.clarity ? 1 : 0}|${opts.felt ?? ''}`;
  let e = previewPainters.get(key);
  if (!e) {
    const p = new BallPainter();
    p.maxSize = 256;
    p.setSet(spec, !!opts.clarity);
    if (opts.felt) p.setFelt(opts.felt);
    p.resize(S);
    e = { p, poses: new Array(16).fill('') };
    previewPainters.set(key, e);
    if (previewPainters.size > 8) previewPainters.delete(previewPainters.keys().next().value as string);
  }
  const nn = Math.max(0, Math.min(15, n | 0));
  const rx = typeof rot === 'object' ? rot.x ?? 0 : 0;
  const ry = typeof rot === 'number' ? rot : typeof rot === 'object' ? rot.y ?? 0 : 0;
  const rz = typeof rot === 'object' ? rot.z ?? 0 : 0;
  const pk = `${rx.toFixed(4)},${ry.toFixed(4)},${rz.toFixed(4)}`;
  if (e.poses[nn] !== pk) {
    e.p.pose(nn, rx, ry, rz);
    e.poses[nn] = pk;
  }
  const img = e.p.fresh(nn);
  const d = 2 * r;
  if (opts.shadow !== false && e.p.shadow) {
    const sh = e.p.shadow;
    const k = d / S;
    ctx.drawImage(sh, x - (sh.width * k) / 2 + d * 0.12, y - (sh.height * k) / 2 + d * 0.17, sh.width * k, sh.height * k);
  }
  ctx.drawImage(img, x - r, y - r, d, d);
}
