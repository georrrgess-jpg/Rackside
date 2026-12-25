/**
 * V26 praise popups: each label is baked once to an offscreen canvas (gradient fill, a bevel, an inner highlight and a
 * soft glow), tiers 2-3 get a baked additive burst with rays, multi-pots carry small icons of the potted balls and a
 * bank shot a rebound glyph. Per frame a popup costs two or three drawImage calls; the shine sweep is a few slices of
 * a pre-baked white copy. Positions are clamped inside the felt and the label is scaled down to fit its width.
 */
export interface PRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type PraiseGlyph = 'bank' | 'combo';
export interface PraiseSprite {
  /** the label (device px) */
  c: HTMLCanvasElement;
  /** the same glyphs filled white, for the shine sweep */
  shine: HTMLCanvasElement;
  /** CSS px size */
  w: number;
  h: number;
  /** the text box inside the sprite (CSS px, from the sprite's left), where the shine runs */
  tx: number;
  tw: number;
}
export interface Praise {
  sp: PraiseSprite;
  tier: 1 | 2 | 3;
  /** table-unit anchor (the pocket mouth) */
  ax: number;
  ay: number;
  t: number;
  life: number;
  /** fading out early (clearFloats): the time it started and how long it takes (s); -1: not fading */
  fadeAt: number;
  fadeDur: number;
  rot: number;
}

/** punch-in (s): 0.6 -> 1.15 -> 1 */
export const PRAISE_PUNCH = 0.22;
/** the shine sweep runs once, after the punch (s) */
export const SHINE_T0 = 0.26;
export const SHINE_T = 0.34;

/** pure: the punch scale at time t (s) */
export function praiseScale(t: number, still: boolean): number {
  if (still || t >= PRAISE_PUNCH) return 1;
  const u = Math.max(0, t) / PRAISE_PUNCH;
  // 0.6 -> 1.15 over the first 55%, then settle to 1
  if (u < 0.55) {
    const e = u / 0.55;
    return 0.6 + 0.55 * (1 - (1 - e) * (1 - e));
  }
  const e = (u - 0.55) / 0.45;
  return 1.15 - 0.15 * (e * e * (3 - 2 * e));
}

/** pure: the popup's opacity at time t of a life (s), with an optional early fade */
export function praiseAlpha(t: number, life: number, fadeAt = -1, fadeDur = 0): number {
  let a = t < 0.06 ? t / 0.06 : t > life - 0.3 ? Math.max(0, (life - t) / 0.3) : 1;
  if (fadeAt >= 0) a *= fadeDur > 0 ? Math.max(0, 1 - (t - fadeAt) / fadeDur) : 0;
  return Math.max(0, Math.min(1, a));
}

/**
 * pure: where a w x h popup goes: centred on (ax, ay) but kept `m` px inside the felt, scaled down (never up) so it
 * fits the felt's width and height. Returns the centre and the scale.
 */
export function clampPraise(ax: number, ay: number, w: number, h: number, felt: PRect, m = 8): { x: number; y: number; k: number } {
  const k = Math.max(0.2, Math.min(1, (felt.w - 2 * m) / Math.max(1, w), (felt.h - 2 * m) / Math.max(1, h)));
  const hw = (w * k) / 2;
  const hh = (h * k) / 2;
  const lo = (a: number, b: number, v: number) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)));
  return { x: lo(felt.x + m + hw, felt.x + felt.w - m - hw, ax), y: lo(felt.y + m + hh, felt.y + felt.h - m - hh, ay), k };
}

/**
 * pure: the popup's anchor in screen px: from the pocket mouth (px, py) in toward the felt centre (cx, cy), far enough
 * that the label clears the pocket (about half its height plus a gap), never past the centre.
 */
export function praiseAnchor(px: number, py: number, cx: number, cy: number, h: number): { x: number; y: number } {
  const dx = cx - px;
  const dy = cy - py;
  const d = Math.hypot(dx, dy) || 1;
  const go = Math.min(d * 0.6, h * 0.7 + 34);
  return { x: px + (dx / d) * go, y: py + (dy / d) * go };
}

const TIER_FILL: Record<1 | 2 | 3, [string, string, string]> = {
  1: ['#fff8e4', '#ffd98a', '#e7a947'],
  2: ['#fffbea', '#ffcf5c', '#f2902c'],
  3: ['#ffffff', '#ffe28e', '#ff9a2e'],
};
const TIER_GLOW: Record<1 | 2 | 3, string> = { 1: 'rgba(255,190,90,0.55)', 2: 'rgba(255,170,60,0.8)', 3: 'rgba(255,200,90,0.95)' };
const TIER_PX: Record<1 | 2 | 3, number> = { 1: 30, 2: 36, 3: 42 };
const FONT = (px: number) => `italic 800 ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`;

const cache = new Map<string, PraiseSprite>();
const bursts = new Map<string, HTMLCanvasElement>();

function mk(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

function fontsReady(): boolean {
  try {
    return !!document.fonts?.check?.(FONT(30));
  } catch {
    return true;
  }
}

/** the rebound glyph: a rail line and a path bouncing off it (CSS px box s x s, top-left at x, y) */
function drawBank(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(23,12,30,0.95)';
  g.lineWidth = s * 0.26;
  const path = () => {
    g.beginPath();
    g.moveTo(x + s * 0.1, y + s * 0.82);
    g.lineTo(x + s * 0.5, y + s * 0.22);
    g.lineTo(x + s * 0.9, y + s * 0.82);
    g.moveTo(x + s * 0.9, y + s * 0.82);
    g.lineTo(x + s * 0.64, y + s * 0.78);
    g.moveTo(x + s * 0.9, y + s * 0.82);
    g.lineTo(x + s * 0.88, y + s * 0.56);
  };
  g.beginPath();
  g.moveTo(x, y + s * 0.12);
  g.lineTo(x + s, y + s * 0.12);
  g.stroke();
  path();
  g.stroke();
  g.strokeStyle = '#ffd98a';
  g.lineWidth = s * 0.11;
  g.beginPath();
  g.moveTo(x + s * 0.04, y + s * 0.12);
  g.lineTo(x + s * 0.96, y + s * 0.12);
  g.stroke();
  g.strokeStyle = '#fff4dc';
  path();
  g.stroke();
  g.restore();
}
/** the combo glyph: two touching balls and an arrow on (CSS px box s x s) */
function drawCombo(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.save();
  const r = s * 0.2;
  for (const [cx, col] of [
    [x + s * 0.22, '#fff4dc'],
    [x + s * 0.62, '#ffd98a'],
  ] as const) {
    g.beginPath();
    g.arc(cx, y + s * 0.55, r + s * 0.08, 0, Math.PI * 2);
    g.fillStyle = 'rgba(23,12,30,0.95)';
    g.fill();
    g.beginPath();
    g.arc(cx, y + s * 0.55, r, 0, Math.PI * 2);
    g.fillStyle = col;
    g.fill();
  }
  g.strokeStyle = '#fff4dc';
  g.lineWidth = s * 0.1;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x + s * 0.86, y + s * 0.55);
  g.lineTo(x + s * 1.0, y + s * 0.55);
  g.moveTo(x + s * 0.92, y + s * 0.44);
  g.lineTo(x + s * 1.0, y + s * 0.55);
  g.lineTo(x + s * 0.92, y + s * 0.66);
  g.stroke();
  g.restore();
}

/**
 * Bake (or reuse) a label. `ball(n)` returns a ball sprite for the potted-ball icons. Cached by everything that shapes
 * it (at most 12 kept).
 */
export function bakePraise(text: string, tier: 1 | 2 | 3, dpr: number, o: { balls?: number[]; glyph?: PraiseGlyph } = {}, ball?: (n: number) => CanvasImageSource | null): PraiseSprite {
  const balls = o.balls && o.balls.length >= 2 ? o.balls.slice(0, 6) : [];
  const ready = fontsReady();
  const key = `${text}|${tier}|${dpr}|${balls.join(',')}|${o.glyph ?? ''}|${ready ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const px = TIER_PX[tier];
  const meas = mk(1, 1).getContext('2d')!;
  meas.font = FONT(px);
  const tw = Math.ceil(meas.measureText(text).width + px * 0.18);
  const gs = o.glyph ? Math.round(px * 0.78) : 0;
  const gap = gs ? Math.round(px * 0.2) : 0;
  const pad = Math.round(px * 0.42);
  const iconS = balls.length ? Math.round(px * 0.5) : 0;
  const w = pad * 2 + gs + gap + tw;
  const h = pad * 2 + Math.round(px * 1.02) + (iconS ? iconS + 4 : 0);
  const c = mk(w * dpr, h * dpr);
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  g.font = FONT(px);
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const tx = pad + gs + gap;
  const ty = pad + px * 0.53;
  // soft outer glow (one blurred pass, under everything)
  g.save();
  g.shadowColor = TIER_GLOW[tier];
  g.shadowBlur = px * (tier === 1 ? 0.35 : 0.5);
  g.fillStyle = 'rgba(40,18,8,0.9)';
  g.fillText(text, tx, ty);
  g.restore();
  // drop shadow and outline
  g.strokeStyle = 'rgba(14,7,20,0.55)';
  g.lineWidth = px * 0.2;
  g.strokeText(text, tx + 1, ty + px * 0.07);
  g.strokeStyle = 'rgba(23,12,30,0.96)';
  g.lineWidth = px * 0.17;
  g.strokeText(text, tx, ty);
  // bevel: a darker copy just below the face
  g.fillStyle = tier === 3 ? '#a24c12' : '#8a4a16';
  g.fillText(text, tx, ty + px * 0.05);
  // face: vertical gradient
  const [a, b, d] = TIER_FILL[tier];
  const fg = g.createLinearGradient(0, ty - px * 0.5, 0, ty + px * 0.45);
  fg.addColorStop(0, a);
  fg.addColorStop(0.5, b);
  fg.addColorStop(1, d);
  g.fillStyle = fg;
  g.fillText(text, tx, ty);
  // inner highlight on the upper half of the glyphs
  const hg = g.createLinearGradient(0, ty - px * 0.5, 0, ty);
  hg.addColorStop(0, 'rgba(255,255,255,0.75)');
  hg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hg;
  g.fillText(text, tx, ty - px * 0.02);
  if (o.glyph === 'bank') drawBank(g, pad, ty - gs / 2, gs);
  else if (o.glyph === 'combo') drawCombo(g, pad, ty - gs / 2, gs);
  // the potted balls, in a row under the word
  if (iconS && ball) {
    const rowW = balls.length * iconS + (balls.length - 1) * 4;
    let x = tx + (tw - rowW) / 2;
    const y = ty + px * 0.5 + 2;
    for (const n of balls) {
      const im = ball(n);
      g.beginPath();
      g.arc(x + iconS / 2, y + iconS / 2, iconS / 2 + 1.6, 0, Math.PI * 2);
      g.fillStyle = 'rgba(23,12,30,0.9)';
      g.fill();
      if (im) g.drawImage(im, x, y, iconS, iconS);
      x += iconS + 4;
    }
  }
  // the shine layer: the glyphs alone, white
  const sh = mk(w * dpr, h * dpr);
  const s2 = sh.getContext('2d')!;
  s2.scale(dpr, dpr);
  s2.font = FONT(px);
  s2.textAlign = 'left';
  s2.textBaseline = 'middle';
  s2.fillStyle = '#fff';
  s2.fillText(text, tx, ty);
  const sp: PraiseSprite = { c, shine: sh, w, h, tx, tw };
  cache.set(key, sp);
  if (cache.size > 12) cache.delete(cache.keys().next().value as string);
  return sp;
}

/** the additive burst behind a tier 2-3 popup: a warm radial glow and `rays` tapered rays (baked once per tier and dpr) */
export function praiseBurst(tier: 2 | 3, dpr: number): HTMLCanvasElement {
  const key = `${tier}|${dpr}`;
  const hit = bursts.get(key);
  if (hit) return hit;
  const S = tier === 3 ? 230 : 190;
  const c = mk(S * dpr, S * dpr);
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  const r = S / 2;
  g.translate(r, r);
  const gl = g.createRadialGradient(0, 0, 0, 0, 0, r * 0.62);
  gl.addColorStop(0, 'rgba(255,226,150,0.55)');
  gl.addColorStop(0.45, 'rgba(255,170,70,0.22)');
  gl.addColorStop(1, 'rgba(255,150,60,0)');
  g.fillStyle = gl;
  g.fillRect(-r, -r, S, S);
  const rays = tier === 3 ? 10 : 7;
  for (let i = 0; i < rays; i++) {
    const an = (i / rays) * Math.PI * 2 + (i % 2 ? 0.12 : 0);
    const len = r * (i % 2 ? 0.78 : 0.98);
    const wd = r * (tier === 3 ? 0.075 : 0.06);
    g.save();
    g.rotate(an);
    const rg = g.createLinearGradient(r * 0.16, 0, len, 0);
    rg.addColorStop(0, 'rgba(255,236,180,0.7)');
    rg.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = rg;
    g.beginPath();
    g.moveTo(r * 0.16, -wd);
    g.lineTo(len, 0);
    g.lineTo(r * 0.16, wd);
    g.closePath();
    g.fill();
    g.restore();
  }
  bursts.set(key, c);
  return c;
}

/** a popup's life (s) by tier */
export function praiseLife(tier: 1 | 2 | 3): number {
  return tier === 3 ? 1.8 : tier === 2 ? 1.6 : 1.4;
}

/**
 * Draw one popup in CSS px (the context's transform is dpr scale). (x, y) is its clamped centre, k the fit scale.
 * Under reduced motion it is static (no punch, no sweep, no drift, the burst still).
 */
export function drawPraise(ctx: CanvasRenderingContext2D, p: Praise, x: number, y: number, k: number, dpr: number, still: boolean): void {
  const a = praiseAlpha(p.t, p.life, p.fadeAt, p.fadeDur);
  if (a <= 0) return;
  const sp = p.sp;
  const sc = praiseScale(p.t, still) * k;
  const lift = still ? 0 : 10 * (1 - Math.pow(1 - Math.min(1, p.t / p.life), 3));
  const cy = y - lift;
  if (p.tier >= 2) {
    const b = praiseBurst(p.tier as 2 | 3, dpr);
    const bs = (b.width / dpr) * k * (still ? 1 : 0.7 + 0.3 * Math.min(1, p.t / 0.25));
    const ba = still ? 0.65 : p.t < 0.12 ? p.t / 0.12 : Math.max(0, 1 - (p.t - 0.12) / (p.life * 0.75));
    if (ba > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = ba * a * 0.9;
      ctx.translate(x, cy);
      ctx.rotate(still ? 0 : p.rot + p.t * 0.35);
      ctx.drawImage(b, -bs / 2, -bs / 2, bs, bs);
      ctx.restore();
    }
  }
  const w = sp.w * sc;
  const h = sp.h * sc;
  const x0 = x - w / 2;
  const y0 = cy - h / 2;
  ctx.globalAlpha = a;
  ctx.drawImage(sp.c, x0, y0, w, h);
  // one shine sweep across the word after the punch: a bright slice with softer flanks, from the pre-baked white copy
  const u = (p.t - SHINE_T0) / SHINE_T;
  if (!still && u > 0 && u < 1) {
    ctx.globalCompositeOperation = 'lighter';
    const bw = Math.max(6, sp.tw * 0.12);
    const cx = sp.tx - bw + (sp.tw + 2 * bw) * u;
    for (const [off, wd, al] of [
      [0, bw * 0.5, 0.75],
      [-bw * 0.5, bw * 0.5, 0.3],
      [bw * 0.5, bw * 0.5, 0.3],
    ] as const) {
      const sx = Math.max(0, cx + off - wd / 2);
      const ex = Math.min(sp.w, cx + off + wd / 2);
      if (ex <= sx) continue;
      ctx.globalAlpha = a * al * Math.sin(u * Math.PI);
      ctx.drawImage(sp.shine, sx * dpr, 0, (ex - sx) * dpr, sp.shine.height, x0 + sx * sc, y0, (ex - sx) * sc, h);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;
}
