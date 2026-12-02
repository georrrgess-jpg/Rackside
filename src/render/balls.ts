/**
 * Rolling-ball painter. Each ball keeps an orientation matrix; the light is fixed on the
 * screen so the highlight stays put while stripes and numbers roll underneath it.
 * Repaints are budgeted per frame and only balls that turned are repainted.
 */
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

const smooth = (e0: number, e1: number, x: number): number => {
  const t = x <= e0 ? 0 : x >= e1 ? 1 : (x - e0) / (e1 - e0);
  return t * t * (3 - 2 * t);
};

/**
 * Each ball is painted per pixel from a cached normal map:
 * - wrapped diffuse light from the upper left with a soft terminator
 * - a crisp hot specular plus a broad satin sheen (both screen fixed)
 * - a cool fresnel rim and felt-coloured bounce light at the lower edge
 * - ambient occlusion where the ball meets the cloth
 * Stripe bands, number discs, numerals and cue-ball spots are antialiased by blending across
 * a one-pixel band measured in the ball's own frame, so edges stay smooth while rolling.
 */
export class BallPainter {
  size = 0;
  private sprites: Sprite[] = [];
  private nx!: Float32Array;
  private ny!: Float32Array;
  private nz!: Float32Array;
  private diffuse!: Float32Array;
  private spec!: Float32Array;
  private rim!: Float32Array;
  private bounce!: Float32Array;
  /** clear-coat reflection of a soft window above the table (screen fixed) */
  private env!: Float32Array;
  private alpha!: Float32Array;
  /** blend half-width in ball-frame units for one screen pixel at this point */
  private edge!: Float32Array;
  private numerals: Map<number, { data: Float32Array; w: number }> = new Map();
  private felt: [number, number, number] = [19, 125, 115];
  private rr = 0;
  budgetMs = 2.2;
  shadow: HTMLCanvasElement | null = null;
  private rgb: Float32Array = new Float32Array(16 * 3);

  constructor() {
    for (let n = 0; n <= 15; n++) {
      const m = ident();
      // solids start with the number toward the viewer, slightly tilted for depth; stripes start with the
      // pole tipped well over so the band crosses the face (pole-on, a stripe reads as a white ball at match size)
      rotate(m, 1, 0, 0, n >= 9 ? Math.PI + 0.72 + (n % 3) * 0.1 : Math.PI + 0.3 + (n % 4) * 0.1);
      rotate(m, 0, 0, 1, n * 0.9);
      const canvas = document.createElement('canvas');
      this.sprites.push({ n, m, canvas, ctx: canvas.getContext('2d')!, img: null as unknown as ImageData, dirty: true, updates: 0 });
      const c = hexRgb(BALL_COLORS[n]);
      this.rgb[n * 3] = c[0];
      this.rgb[n * 3 + 1] = c[1];
      this.rgb[n * 3 + 2] = c[2];
    }
  }

  setFelt(hex: string): void {
    this.felt = hexRgb(hex);
    this.sprites.forEach((s) => (s.dirty = true));
  }

  /** Allocate sprites for a ball diameter in device pixels. */
  resize(diameterPx: number): void {
    const S = Math.max(8, Math.min(112, Math.round(diameterPx)));
    if (S === this.size) return;
    this.size = S;
    const N = S * S;
    this.nx = new Float32Array(N);
    this.ny = new Float32Array(N);
    this.nz = new Float32Array(N);
    this.diffuse = new Float32Array(N);
    this.spec = new Float32Array(N);
    this.rim = new Float32Array(N);
    this.bounce = new Float32Array(N);
    this.env = new Float32Array(N);
    this.alpha = new Float32Array(N);
    this.edge = new Float32Array(N);
    const r = S / 2;
    // key light from the upper left toward the viewer; a soft fill from the upper right
    const L = norm(-0.42, -0.58, -0.7);
    const F = norm(0.55, -0.35, -0.76);
    // half vector between light and the viewer (view = 0,0,-1)
    const H = norm(L[0], L[1], L[2] - 1);
    const H2 = norm(F[0], F[1], F[2] - 1);
    for (let j = 0; j < S; j++)
      for (let i = 0; i < S; i++) {
        const k = j * S + i;
        // 4x4 supersampled coverage for a clean silhouette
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
        const nl = x * L[0] + y * L[1] + z * L[2];
        const nf = x * F[0] + y * F[1] + z * F[2];
        // wrapped diffuse: the shadow side never goes fully black, so colours stay rich
        const wrap = Math.max(0, (nl + 0.35) / 1.35);
        const fill = Math.max(0, (nf + 0.2) / 1.2) * 0.16;
        // ambient occlusion toward the cloth contact (lower right, away from the light)
        const ao = 1 - 0.32 * smooth(0.2, 1, (y * 0.8 + x * 0.35)) * smooth(0.35, 1, d2);
        this.diffuse[k] = (0.2 + 0.92 * wrap * wrap + fill) * ao;
        const nh = Math.max(0, x * H[0] + y * H[1] + z * H[2]);
        const nh2 = Math.max(0, x * H2[0] + y * H2[1] + z * H2[2]);
        this.spec[k] = Math.pow(nh, 140) * 1.25 + Math.pow(nh, 18) * 0.16 + Math.pow(nh2, 60) * 0.18;
        const fres = Math.pow(1 - Math.abs(z), 3);
        // cool rim from the room on the upper half, warm felt bounce on the lower half
        this.rim[k] = fres * 0.42 * smooth(-1, 0.3, -y);
        this.bounce[k] = fres * 0.55 * smooth(0, 1, y);
        // clear coat: a soft rounded-rectangle window reflected on the upper half, stronger toward the limb
        const wx = (x + 0.12) / 0.62;
        const wy = (y + 0.5) / 0.2;
        const win = (1 - smooth(0.55, 1, Math.abs(wx))) * (1 - smooth(0.4, 1, Math.abs(wy)));
        this.env[k] = win * (0.1 + 0.22 * Math.pow(1 - Math.abs(z), 1.5));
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
    this.makeShadow();
  }

  private makeShadow(): void {
    // soft contact shadow: a tight dark core under the ball plus a wide penumbra away from the light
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
    pen.addColorStop(0, 'rgba(0,0,0,0.42)');
    pen.addColorStop(0.55, 'rgba(0,0,0,0.2)');
    pen.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = pen;
    g.beginPath();
    g.arc(0, 0, S * 0.72, 0, Math.PI * 2);
    g.fill();
    g.restore();
    const core = g.createRadialGradient(cx - S * 0.06, cy - S * 0.08, 0, cx - S * 0.06, cy - S * 0.08, S * 0.46);
    core.addColorStop(0, 'rgba(0,0,0,0.5)');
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

  private paint(s: Sprite): void {
    const S = this.size;
    const data = s.img.data;
    const n = s.n;
    const br = this.rgb[n * 3];
    const bg = this.rgb[n * 3 + 1];
    const bb = this.rgb[n * 3 + 2];
    // ivory for the white parts
    const wr = 251;
    const wg = 248;
    const wb = 239;
    const stripe = n >= 9;
    const capT = 0.44; // stripe band edge: a slightly narrower band keeps stripes distinct from solids
    const cue = n === 0;
    const eight = n === 8;
    const m = s.m;
    const num = cue ? null : this.numeral(n);
    const nw = num ? num.w : 0;
    const nd = num ? num.data : null;
    const disc = 0.8;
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
    const rimK = eight ? 1.9 : 1;
    const specK = eight ? 1.15 : 1;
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
      const qz = m[2] * x + m[5] * y + m[8] * z;
      const az = qz < 0 ? -qz : qz;
      let r: number, g: number, b: number;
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
        r = br + (wr - br) * wht;
        g = bg + (wg - bg) * wht;
        b = bb + (wb - bb) * wht;
        // a fine printed ring around the number disc (solids only: on a stripe the disc sits in the white cap)
        if (!stripe) {
          const ring = 1 - smooth(0, 0.014 + e, Math.abs(az - (disc + 0.004)));
          if (ring > 0) {
            const k2 = ring * 0.35;
            r *= 1 - k2;
            g *= 1 - k2;
            b *= 1 - k2;
          }
        }
        if (dk > 0 && nd) {
          // bilinear numeral lookup on the disc
          const f = qz > 0 ? fP : fN;
          const u = (((x * f[0] + y * f[1] + z * f[2]) / discR) * 0.5 + 0.5) * nw - 0.5;
          const v = (((x * f[3] + y * f[4] + z * f[5]) / discR) * 0.5 + 0.5) * nw - 0.5;
          const ix = Math.floor(u);
          const iy = Math.floor(v);
          if (ix >= 0 && iy >= 0 && ix < nw - 1 && iy < nw - 1) {
            const fx = u - ix;
            const fy = v - iy;
            const p0 = iy * nw + ix;
            const ink = (nd[p0] * (1 - fx) + nd[p0 + 1] * fx) * (1 - fy) + (nd[p0 + nw] * (1 - fx) + nd[p0 + nw + 1] * fx) * fy;
            if (ink > 0) {
              const ik = ink * dk;
              r += (20 - r) * ik;
              g += (16 - g) * ik;
              b += (28 - b) * ik;
            }
          }
        }
      }
      const d = this.diffuse[k];
      const sp = this.spec[k] * 255 * specK;
      const rim = this.rim[k] * rimK;
      const bo = this.bounce[k];
      const env = this.env[k] * 255;
      // cool room rim, warm felt bounce, then the specular on top
      let R = r * d + rim * 150 + fr * bo + sp + env * 0.92;
      let G = g * d + rim * 175 + fg * bo + sp + env * 0.96;
      let B = b * d + rim * 225 + fb * bo + sp + env;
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
