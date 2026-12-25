/**
 * Ranked art helpers: code-drawn season banner art, the rating sparkline and real reward thumbnails
 * (cue, balls, felt, card emblem or frame). Nothing here names a rank or a rating; the callers decide
 * what may be shown while placement is hidden.
 */
import type { Item } from '../game/data';
import { item } from '../game/data';
import { drawBallPreview } from '../render/balls';
import { esc, swatch } from '../ui/screens';
import { icon } from '../ui/icons';

let n = 0;
/** a unique letters-only id stem (a digit run could read as a rating in a text-based leak check) */
export function lid(prefix = 'rk'): string {
  return prefix + String(++n).replace(/\d/g, (d) => 'abcdefghij'[+d]);
}

// ---------------------------------------------------------------- season banner art
/** one 24 x 24 stroke glyph per season (January first) */
const GLYPH = [
  'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5',
  'M12 20S4 14.5 4 9a4.2 4.2 0 0 1 8-1.8A4.2 4.2 0 0 1 20 9c0 5.5-8 11-8 11Z',
  'M12 21v-8M12 13c0-4-3-6-7-6 0 4 3 6 7 6ZM12 15c0-3 2-5 6-5 0 3-2 5-6 5Z',
  'M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM12 3.5a2.5 2.5 0 0 1 0 6M12 14.5a2.5 2.5 0 0 1 0 6M3.5 12a2.5 2.5 0 0 1 6 0M14.5 12a2.5 2.5 0 0 1 6 0',
  'M3 19 9 7l6 10 6-12M2 21.5h20',
  'M4 17h16M6.5 17a5.5 5.5 0 0 1 11 0M12 5v3M5 9l2 2M19 9l-2 2',
  'M12 2.5c.6 3.2 4.8 5 4.8 10a4.8 4.8 0 0 1-9.6 0c0-2.3 1.3-3.6 2.2-4.6.2 1.6 1 2.6 2 3 .1-3.3-.6-5.8.6-8.4Z',
  'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  'M3 8l9-4 9 4-9 4-9-4ZM7 10.5v4.5c0 1.5 2.5 3 5 3s5-1.5 5-3v-4.5M21 8v6',
  'M5 19C5 9 11 4 20 4c0 9-5 15-15 15ZM5 19l9-9',
  'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z',
  'M12 3l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8Z',
];
/** the season glyph alone (used by the results card) */
export function seasonGlyph(month: number, size = 24): string {
  return `<svg class="rk-glyph" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${GLYPH[Math.max(0, Math.min(11, month))]}"/></svg>`;
}
/** banner illustration: a glyph medallion over a rail with diamond sights and a racked triangle (colour comes from --sc) */
export function seasonArt(month: number): string {
  const g = lid('rks');
  return `<svg class="rk-s-art" viewBox="0 0 150 96" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">
<defs><radialGradient id="${g}a" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="currentColor" stop-opacity=".5"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient></defs>
<circle cx="98" cy="44" r="46" fill="url(#${g}a)"/>
<g class="rk-s-spin" fill="none" stroke="currentColor" stroke-opacity=".5" stroke-width="1"><circle cx="98" cy="44" r="35" stroke-dasharray="2 5.5"/><circle cx="98" cy="44" r="28" stroke-opacity=".3"/></g>
<g transform="translate(98 44) scale(2.1) translate(-12 -12)" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${GLYPH[Math.max(0, Math.min(11, month))]}"/></g>
<path d="M0 90h150" stroke="currentColor" stroke-opacity=".35" stroke-width="3"/>
<g fill="currentColor" opacity=".55"><path d="M14 90l3-3 3 3-3 3ZM50 90l3-3 3 3-3 3ZM86 90l3-3 3 3-3 3ZM122 90l3-3 3 3-3 3Z"/></g>
</svg>`;
}

// ---------------------------------------------------------------- sparkline
/** a rating sparkline: area, line and a dot on the latest value. `vals` oldest first. */
export function spark(vals: number[], w = 132, h = 38): string {
  if (vals.length < 2) return '';
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = Math.max(8, hi - lo);
  const pad = 4;
  const pts = vals.map((v, i) => [pad + (i * (w - pad * 2)) / (vals.length - 1), h - pad - ((v - lo) / span) * (h - pad * 2)] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  const last = pts[pts.length - 1];
  const g = lid('rkp');
  const up = vals[vals.length - 1] >= vals[0];
  return `<svg class="rk-line ${up ? 'up' : 'down'}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none" aria-hidden="true" focusable="false">
<defs><linearGradient id="${g}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".32"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
<path d="${line}L${last[0].toFixed(1)} ${h}L${pts[0][0].toFixed(1)} ${h}Z" fill="url(#${g}a)"/>
<path d="${line}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
<path d="M${last[0].toFixed(1)} ${last[1].toFixed(1)}h.01" fill="none" stroke="#1a1030" stroke-width="9" stroke-linecap="round" vector-effect="non-scaling-stroke"/><path d="M${last[0].toFixed(1)} ${last[1].toFixed(1)}h.01" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
</svg>`;
}

// ---------------------------------------------------------------- reward thumbnails
const coinIcon = '<i class="coin" aria-hidden="true"></i>';
export type PvSize = 'mini' | 'rail' | 'hero';
/**
 * A real preview of a reward: the cue render, the ball set (three balls, painted by paintRankBalls),
 * the felt weave, the card emblem or frame. A null item is a coin token.
 */
export function rewardThumb(itemId: string | null, size: PvSize = 'rail', coins = 0): string {
  const it: Item | undefined = itemId ? item(itemId) : undefined;
  if (!itemId || (!it && !itemId.startsWith('trophy-'))) return `<span class="rk-pv coin s-${size}"><span class="rk-pv-coin">${coinIcon}${coins ? `<b class="tnum">${coins}</b>` : ''}</span></span>`;
  if (!it) return `<span class="rk-pv trophy s-${size}">${icon('trophy')}</span>`;
  if (it.slot === 'balls') return `<span class="rk-pv balls s-${size}"><canvas class="rk-bcv" data-set="${esc(it.id)}" data-sz="${size}" aria-hidden="true"></canvas></span>`;
  return `<span class="rk-pv ${esc(it.slot)} s-${size}">${swatch(it)}</span>`;
}

// ---------------------------------------------------------------- ball-set painter (real renderer, one ball per frame)
const BOX: Record<PvSize, [number, number]> = { mini: [34, 24], rail: [84, 56], hero: [112, 84] };
/** the balls shown per set: a stripe, the cue ball (its mark) and a solid, tilted so the pattern reads */
const SHOW = [
  { n: 10, x: 0.3, y: 0.62, rot: { x: 0.55, z: 0.35 } },
  { n: 0, x: 0.5, y: 0.4, rot: { x: 0.4, z: 0.2 } },
  { n: 1, x: 0.72, y: 0.62, rot: { x: 0.6, z: -0.3 } },
];
const done = new WeakMap<HTMLCanvasElement, string>();
let queue: { cv: HTMLCanvasElement; k: number; off?: HTMLCanvasElement }[] = [];
let raf = 0;
/**
 * V26 (PERF-4): each (set, size, dpr) is painted once into an offscreen canvas and then copied with one drawImage, so a
 * second visit to Ranked (or the same set twice on one screen) costs no ball paints at all
 */
const baked = new Map<string, HTMLCanvasElement>();
const sizeOf = (cv: HTMLCanvasElement): PvSize => ((cv.dataset.sz as PvSize) in BOX ? (cv.dataset.sz as PvSize) : 'rail');
const dprNow = (): number => Math.min(3, window.devicePixelRatio || 1);
const keyOf = (cv: HTMLCanvasElement): string => `${cv.dataset.set ?? ''}|${sizeOf(cv)}|${dprNow()}`;
function blit(cv: HTMLCanvasElement, src: HTMLCanvasElement): void {
  const g = cv.getContext('2d');
  if (!g) return;
  if (cv.width !== src.width || cv.height !== src.height) {
    cv.width = src.width;
    cv.height = src.height;
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, cv.width, cv.height);
  g.drawImage(src, 0, 0);
  done.set(cv, cv.dataset.set ?? '');
}
function step(job: { cv: HTMLCanvasElement; k: number; off?: HTMLCanvasElement }): boolean {
  const { cv } = job;
  const key = keyOf(cv);
  const hit = baked.get(key);
  if (hit) {
    blit(cv, hit);
    return true;
  }
  const size = sizeOf(cv);
  const [w, h] = BOX[size];
  const dpr = dprNow();
  if (!job.off) {
    job.off = document.createElement('canvas');
    job.off.width = Math.round(w * dpr);
    job.off.height = Math.round(h * dpr);
  }
  const g = job.off.getContext('2d');
  if (!g) return true;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const r = h * (size === 'mini' ? 0.29 : size === 'hero' ? 0.26 : 0.27);
  const order = [0, 2, 1]; // back ball last so it overlaps the two in front
  const b = SHOW[order[job.k]];
  drawBallPreview(g, item(cv.dataset.set ?? '') ?? null, b.n, w * b.x, h * b.y, r, b.rot, { shadow: true });
  job.k++;
  if (job.k < SHOW.length) return false;
  baked.set(key, job.off);
  blit(cv, job.off);
  return true;
}
function pump(): void {
  raf = 0;
  while (queue.length) {
    const job = queue[0];
    if (!job.cv.isConnected || done.get(job.cv) === (job.cv.dataset.set ?? '')) {
      queue.shift();
      continue;
    }
    // a set another canvas just finished is copied at once; only a new set spends this frame's paint
    const hit = baked.get(keyOf(job.cv));
    if (hit) {
      blit(job.cv, hit);
      queue.shift();
      continue;
    }
    if (step(job)) queue.shift();
    break;
  }
  if (queue.length) raf = requestAnimationFrame(pump);
}
/** paint every ranked ball-set thumbnail under `root` (call after inserting a sheet; screens are painted by a hook) */
export function paintRankBalls(root: ParentNode): void {
  const cvs = root.querySelectorAll<HTMLCanvasElement>('canvas.rk-bcv[data-set]');
  for (const cv of cvs) {
    if (done.get(cv) === cv.dataset.set || queue.some((j) => j.cv === cv)) continue;
    const hit = baked.get(keyOf(cv));
    if (hit) blit(cv, hit);
    else queue.push({ cv, k: 0 });
  }
  if (queue.length && !raf && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(pump);
}
