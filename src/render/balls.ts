/**
 * Rolling-ball painter. Each ball keeps an orientation matrix; the light is fixed on the
 * screen so the highlight stays put while stripes and numbers roll underneath it.
 * Repaints are budgeted per frame and only balls that turned are repainted.
 */
export const BALL_COLORS: Record<number, string> = {
  0: '#f7f3e8',
  1: '#f5c400',
  2: '#1f4fc8',
  3: '#e0302a',
  4: '#7a2fb5',
  5: '#f26a1b',
  6: '#13914b',
  7: '#8a2a1c',
  8: '#151319',
  9: '#f5c400',
  10: '#1f4fc8',
  11: '#e0302a',
  12: '#7a2fb5',
  13: '#f26a1b',
  14: '#13914b',
  15: '#8a2a1c',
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
  const v = parseInt(h.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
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

export class BallPainter {
  size = 0;
  private sprites: Sprite[] = [];
  private nx!: Float32Array;
  private ny!: Float32Array;
  private nz!: Float32Array;
  private shade!: Float32Array;
  private spec!: Float32Array;
  private alpha!: Float32Array;
  private bounce!: Float32Array;
  private numerals: Map<number, { data: Uint8ClampedArray; w: number }> = new Map();
  private felt: [number, number, number] = [19, 125, 115];
  private rr = 0;
  budgetMs = 2.2;
  shadow: HTMLCanvasElement | null = null;

  constructor() {
    for (let n = 0; n <= 15; n++) {
      const m = ident();
      // start with the number facing the viewer, slightly tilted for depth
      rotate(m, 1, 0, 0, Math.PI + 0.35 + n * 0.21);
      rotate(m, 0, 0, 1, n * 0.9);
      const canvas = document.createElement('canvas');
      this.sprites.push({ n, m, canvas, ctx: canvas.getContext('2d')!, img: null as unknown as ImageData, dirty: true, updates: 0 });
    }
  }

  setFelt(hex: string): void {
    this.felt = hexRgb(hex);
    this.sprites.forEach((s) => (s.dirty = true));
  }

  /** Allocate sprites for a ball diameter in device pixels. */
  resize(diameterPx: number): void {
    const S = Math.max(8, Math.min(96, Math.round(diameterPx)));
    if (S === this.size) return;
    this.size = S;
    const N = S * S;
    this.nx = new Float32Array(N);
    this.ny = new Float32Array(N);
    this.nz = new Float32Array(N);
    this.shade = new Float32Array(N);
    this.spec = new Float32Array(N);
    this.alpha = new Float32Array(N);
    this.bounce = new Float32Array(N);
    const r = S / 2;
    // light from the upper left, toward the viewer
    const L = norm(-0.45, -0.6, -0.66);
    const W2 = norm(0.35, -0.55, -0.76);
    for (let j = 0; j < S; j++)
      for (let i = 0; i < S; i++) {
        const k = j * S + i;
        const x = (i + 0.5 - r) / r;
        const y = (j + 0.5 - r) / r;
        const d2 = x * x + y * y;
        const dist = Math.sqrt(d2) * r;
        this.alpha[k] = Math.max(0, Math.min(1, r - dist + 0.5));
        if (d2 >= 1) continue;
        const z = -Math.sqrt(1 - d2);
        this.nx[k] = x;
        this.ny[k] = y;
        this.nz[k] = z;
        const diff = Math.max(0, -(x * L[0] + y * L[1] + z * L[2]) * -1);
        const dl = x * L[0] + y * L[1] + z * L[2];
        const lam = Math.max(0, dl);
        // reflect view vector (0,0,-1) for highlight
        const hx = L[0];
        const hy = L[1];
        const hz = L[2] - 1;
        const hl = Math.hypot(hx, hy, hz);
        const ndh = (x * hx + y * hy + z * hz) / hl;
        const sp = Math.pow(Math.max(0, ndh), 60) * 0.95 + Math.pow(Math.max(0, x * W2[0] + y * W2[1] + z * W2[2]), 28) * 0.18;
        this.shade[k] = 0.38 + 0.72 * lam - 0.12 * d2 + diff * 0;
        this.spec[k] = sp;
        this.bounce[k] = Math.max(0, y) * Math.max(0, y) * 0.22 * (1 - Math.abs(x));
      }
    for (const s of this.sprites) {
      s.canvas.width = S;
      s.canvas.height = S;
      s.img = s.ctx.createImageData(S, S);
      s.dirty = true;
    }
    this.numerals.clear();
    this.makeShadow();
  }

  private makeShadow(): void {
    const S = this.size;
    const c = document.createElement('canvas');
    c.width = Math.ceil(S * 1.6);
    c.height = Math.ceil(S * 1.6);
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(c.width / 2, c.height / 2, S * 0.1, c.width / 2, c.height / 2, S * 0.75);
    grd.addColorStop(0, 'rgba(0,0,0,0.42)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, c.width, c.height);
    this.shadow = c;
  }

  private numeral(n: number): { data: Uint8ClampedArray; w: number } {
    let m = this.numerals.get(n);
    if (m) return m;
    const w = 48;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = w;
    const g = c.getContext('2d')!;
    g.fillStyle = '#000';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${n >= 10 ? 27 : 32}px "DM Sans", system-ui, sans-serif`;
    g.fillText(String(n), w / 2, w / 2 + 2);
    if (n === 6 || n === 9) g.fillRect(w / 2 - 8, w / 2 + 15, 16, 3);
    m = { data: g.getImageData(0, 0, w, w).data, w };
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

  private paint(s: Sprite): void {
    const S = this.size;
    const data = s.img.data;
    const n = s.n;
    const base = hexRgb(BALL_COLORS[n]);
    const white: [number, number, number] = [247, 243, 232];
    const stripe = n >= 9;
    const cue = n === 0;
    const m = s.m;
    const num = cue ? null : this.numeral(n);
    const disc = stripe ? 0.8 : 0.83;
    const discR = Math.sqrt(1 - disc * disc);
    const [fr, fg, fb] = this.felt;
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
      // screen -> ball frame: q = M^T p
      const qx = m[0] * x + m[3] * y + m[6] * z;
      const qy = m[1] * x + m[4] * y + m[7] * z;
      const qz = m[2] * x + m[5] * y + m[8] * z;
      let r: number, g: number, b: number;
      if (cue) {
        r = white[0];
        g = white[1];
        b = white[2];
        const az = Math.abs(qz);
        if (az > 0.965 || Math.abs(qx) > 0.965) {
          r = 214;
          g = 52;
          b = 60;
        }
      } else {
        const az = Math.abs(qz);
        let col: [number, number, number] = base;
        if (stripe) col = az < 0.5 ? base : white;
        if (az > disc) {
          col = white;
          if (num) {
            const sgn = qz > 0 ? 1 : -1;
            const u = ((qx * sgn) / discR) * 0.5 + 0.5;
            const v = (qy / discR) * 0.5 + 0.5;
            const ix = Math.floor(u * num.w);
            const iy = Math.floor(v * num.w);
            if (ix >= 0 && iy >= 0 && ix < num.w && iy < num.w) {
              const ink = num.data[(iy * num.w + ix) * 4 + 3] / 255;
              if (ink > 0) {
                r = col[0] * (1 - ink) + 22 * ink;
                g = col[1] * (1 - ink) + 18 * ink;
                b = col[2] * (1 - ink) + 30 * ink;
                col = [r, g, b];
              }
            }
          }
        }
        r = col[0];
        g = col[1];
        b = col[2];
      }
      const sh = this.shade[k];
      const sp = this.spec[k] * 255;
      const bo = this.bounce[k];
      data[o] = r * sh + sp + fr * bo;
      data[o + 1] = g * sh + sp + fg * bo;
      data[o + 2] = b * sh + sp + fb * bo;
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
