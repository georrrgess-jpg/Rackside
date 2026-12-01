import { PHY, POCKETS, HEAD_STRING } from '../core/table';
import type { Ball } from '../core/physics';
import type { GuideGeom } from '../core/geometry';
import { View, RAIL, Rect } from './view';
import { BallPainter, BALL_COLORS } from './balls';
import { bakeTable, TableLook } from './table';

const { R, W, H } = PHY;

export interface CueLook {
  butt: string;
  wrap: string;
  shaft: string;
  accent: string;
  ferrule: string;
  tip: string;
  pattern?: string;
  accent2?: string;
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
  guide: { g: GuideGeom; mode: 'full' | 'short' | 'pro'; legal: boolean } | null;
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
}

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
  private shake = 0;
  private hidden = new Set<number>();
  /** static table canvas behind the dynamic one; redrawn only on layout or look changes */
  private bg: HTMLCanvasElement | null = null;
  private bgKey = '';
  private lastTr = '';

  setBackground(c: HTMLCanvasElement): void {
    this.bg = c;
    this.bgKey = '';
  }

  private paintBg(): void {
    const bg = this.bg!;
    const key = `${this.layerKey}|${this.canvas.width}x${this.canvas.height}|${this.view.e},${this.view.f}`;
    if (key === this.bgKey) return;
    this.bgKey = key;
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
  }

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true })!;
  }

  setLook(look: TableLook): void {
    this.look = look;
    this.painter.setFelt(look.felt);
    this.layerKey = '';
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
    this.view.fit(slot, portrait);
    this.painter.resize(2 * R * this.view.s * dpr);
    this.layerKey = '';
  }

  private ensureLayer(): void {
    const scale = this.view.s * this.dpr;
    const key = `${scale.toFixed(4)}|${this.look.felt}|${this.look.brass}`;
    if (key === this.layerKey && this.layer) return;
    this.layer = bakeTable(scale, this.look);
    this.layerKey = key;
  }

  hideBall(n: number, on: boolean): void {
    if (on) this.hidden.add(n);
    else this.hidden.delete(n);
  }

  addSpark(x: number, y: number, s: number): void {
    if (this.sparks.length > 24) this.sparks.shift();
    this.sparks.push({ x, y, t: 0, s: Math.min(1, s / 1500) });
  }
  addPocket(n: number, x: number, y: number, p: number): void {
    this.rings.push({ p, t: 0 });
    this.drops.push({ n, x, y, p, t: 0 });
  }
  addFloat(text: string, x: number, y: number, color = '#ffc45f'): void {
    const stack = this.floats.filter((f) => f.t < 0.9).length;
    this.floats.push({ text, x, y: y - stack * 26, t: 0, color });
  }
  addShake(k: number): void {
    this.shake = Math.max(this.shake, k);
  }
  clearFx(): void {
    this.sparks = [];
    this.rings = [];
    this.drops = [];
    this.floats = [];
  }

  update(dt: number): void {
    for (const s of this.sparks) s.t += dt;
    for (const r of this.rings) r.t += dt;
    for (const d of this.drops) d.t += dt;
    for (const f of this.floats) f.t += dt;
    this.sparks = this.sparks.filter((s) => s.t < 0.25);
    this.rings = this.rings.filter((r) => r.t < 0.6);
    this.drops = this.drops.filter((d) => d.t < 0.2);
    this.floats = this.floats.filter((f) => f.t < 1.4);
    this.shake = Math.max(0, this.shake - dt * 3);
  }

  draw(st: DrawState): void {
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
    if (st.targetPocket >= 0) this.pocketRing(st.targetPocket, '#ffc45f', st.time, 1);
    if (st.callPocket >= 0 && st.callKind) this.pocketRing(st.callPocket, st.callKind === '8' ? '#ffc45f' : '#b68cff', st.time, 1.25, st.callKind === '8' ? '8' : 'B');

    // own-group rings while aiming
    if (st.ownBalls.length) {
      const pulse = st.reducedMotion ? 0.5 : 0.35 + 0.25 * Math.sin(st.time * 4);
      ctx.strokeStyle = `rgba(255,196,95,${pulse})`;
      ctx.lineWidth = 2.2;
      for (const n of st.ownBalls) {
        const b = st.balls[n];
        if (!b.on) continue;
        ctx.beginPath();
        ctx.arc(st.px[n], st.py[n], R + 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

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
      if (sh) ctx.drawImage(sh, X - sh.width / 2 + S * 0.1, Y - sh.height / 2 + S * 0.16);
    }
    for (const b of st.balls) {
      if (!b.on || this.hidden.has(b.n)) continue;
      const p = v.toScreen(st.px[b.n], st.py[b.n]);
      ctx.drawImage(this.painter.sprite(b.n), (p.x + ox) * dpr - S / 2, (p.y + oy) * dpr - S / 2);
    }
    // pocket drops: quick shrink toward the pocket centre
    for (const d of this.drops) {
      const k = Math.min(1, d.t / 0.18);
      const P = POCKETS[d.p];
      const x = d.x + (P.x - d.x) * k;
      const y = d.y + (P.y - d.y) * k;
      const p = v.toScreen(x, y);
      const sz = S * (1 - 0.55 * k);
      ctx.globalAlpha = 1 - k * 0.8;
      ctx.drawImage(this.painter.sprite(d.n), (p.x + ox) * dpr - sz / 2, (p.y + oy) * dpr - sz / 2, sz, sz);
      ctx.globalAlpha = 1;
    }

    // cue stick
    T(ctx);
    if (st.cue && st.cue.show && st.balls[0].on) this.drawCue(st.cue.ang, st.cue.pull, st.cue.look, st.cue.alpha, st.px[0], st.py[0]);

    // effects
    for (const s of this.sparks) {
      const k = s.t / 0.25;
      ctx.strokeStyle = `rgba(255,242,216,${(1 - k) * 0.8 * (0.3 + s.s)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 4 + k * 18 * (0.4 + s.s), 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const r of this.rings) {
      const P = POCKETS[r.p];
      const k = r.t / 0.6;
      ctx.strokeStyle = `rgba(73,228,210,${1 - k})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(P.x, P.y, 20 + k * 30, 0, Math.PI * 2);
      ctx.stroke();
    }
    // floats: upright text in screen space
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of this.floats) {
      const p = v.toScreen(f.x, f.y);
      const k = f.t / 1.4;
      const a = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1;
      ctx.globalAlpha = Math.max(0, a);
      ctx.font = `italic 800 ${Math.round(22 + 6 * Math.min(1, v.s))}px "Barlow Condensed", "Arial Narrow", sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(23,17,39,0.85)';
      const yy = p.y - 18 - (st.reducedMotion ? 0 : k * 26);
      ctx.strokeText(f.text, p.x, yy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, p.x, yy);
      ctx.globalAlpha = 1;
    }
  }

  private pocketRing(p: number, color: string, time: number, scale: number, label?: string): void {
    const ctx = this.ctx;
    const P = POCKETS[p];
    const pulse = 0.65 + 0.35 * Math.sin(time * 5);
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

  private drawGuide(st: DrawState): void {
    const ctx = this.ctx;
    const { g, mode, legal } = st.guide!;
    const c = { x: st.px[0], y: st.py[0] };
    const hit = g.hit;
    const objLen = mode === 'full' ? 230 : 80;
    const cueLen = mode === 'full' ? 80 : 36;
    const rebLen = mode === 'full' ? 90 : 45;
    ctx.lineCap = 'round';
    // aim line to the first contact
    const end = hit.kind === 'none' ? { x: c.x + Math.cos(st.cue?.ang ?? 0) * 900, y: c.y + Math.sin(st.cue?.ang ?? 0) * 900 } : { x: hit.x, y: hit.y };
    ctx.strokeStyle = legal ? 'rgba(255,242,216,0.85)' : 'rgba(255,242,216,0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    ctx.setLineDash([]);
    if (hit.kind === 'ball') {
      const ob = st.balls[hit.ball];
      if (!legal) {
        ctx.strokeStyle = 'rgba(255,90,90,0.95)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ob.x, ob.y, R + 5, 0, Math.PI * 2);
        ctx.moveTo(ob.x - R, ob.y + R);
        ctx.lineTo(ob.x + R, ob.y - R);
        ctx.stroke();
        return;
      }
      if (mode === 'pro') return;
      // ghost ball
      ctx.strokeStyle = 'rgba(255,242,216,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hit.x, hit.y, R, 0, Math.PI * 2);
      ctx.stroke();
      // object ball heading, fading
      const L = Math.min(objLen, Math.max(20, g.oLen + R));
      const grad = ctx.createLinearGradient(ob.x, ob.y, ob.x + g.ox * L, ob.y + g.oy * L);
      grad.addColorStop(0, 'rgba(73,228,210,0.95)');
      grad.addColorStop(1, 'rgba(73,228,210,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ob.x + g.ox * R, ob.y + g.oy * R);
      ctx.lineTo(ob.x + g.ox * L, ob.y + g.oy * L);
      ctx.stroke();
      // cue ball after contact
      if (g.cx || g.cy) {
        const g2 = ctx.createLinearGradient(hit.x, hit.y, hit.x + g.cx * cueLen, hit.y + g.cy * cueLen);
        g2.addColorStop(0, 'rgba(255,242,216,0.7)');
        g2.addColorStop(1, 'rgba(255,242,216,0)');
        ctx.strokeStyle = g2;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(hit.x, hit.y);
        ctx.lineTo(hit.x + g.cx * cueLen, hit.y + g.cy * cueLen);
        ctx.stroke();
      }
    } else if (hit.kind === 'rail' && mode !== 'pro') {
      const g3 = ctx.createLinearGradient(hit.x, hit.y, hit.x + g.rx * rebLen, hit.y + g.ry * rebLen);
      g3.addColorStop(0, 'rgba(255,242,216,0.7)');
      g3.addColorStop(1, 'rgba(255,242,216,0)');
      ctx.strokeStyle = g3;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hit.x, hit.y);
      ctx.lineTo(hit.x + g.rx * rebLen, hit.y + g.ry * rebLen);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,242,216,0.8)';
      ctx.beginPath();
      ctx.arc(hit.x, hit.y, R, 0, Math.PI * 2);
      ctx.stroke();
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

  private drawCue(ang: number, pull: number, look: CueLook, alpha: number, cx: number, cy: number): void {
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
