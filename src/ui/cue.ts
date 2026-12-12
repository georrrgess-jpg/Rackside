import type { Item } from '../game/data';
import { cueMarkup, cueTier, cueBuildOf, CUE_SECTIONS } from '../render/cuemodel';
import { menuBusy } from './fx';

const DEFAULT_COLORS = { butt: '#5a3420', wrap: '#2a1810', shaft: '#e9c98f', accent: '#c48a4a' };
const GEOM = { len: 400, tipHalf: 3.6, buttHalf: 11, pad: 3 };

function markup(it: Item, uid: string): { body: string; h: number } {
  const c: Record<string, string | undefined> = it.colors ?? DEFAULT_COLORS;
  return cueMarkup(
    { butt: c.butt ?? DEFAULT_COLORS.butt, wrap: c.wrap ?? DEFAULT_COLORS.wrap, shaft: c.shaft ?? DEFAULT_COLORS.shaft, accent: c.accent ?? DEFAULT_COLORS.accent, accent2: c.accent2 },
    it.pattern,
    GEOM,
    uid,
    cueTier(it),
    cueBuildOf(it),
  );
}

/**
 * Finished cue artwork for the Cue Locker, from the same model the match renders:
 * bumper, butt cap, sleeve, rings, wrap (by grip), forearm inlays, joint collar, maple shaft, ferrule and tip.
 * The material follows the item's `mat` (or its price tier for older cues).
 * Butt at the left, tip at the right; the cue is drawn a little thicker than life so inlays read at thumbnail size.
 */
export function cueSvg(it: Item, cls = 'cue-art'): string {
  const url = cueImageUrl(it);
  if (url) return `<img class="${cls}" src="${url}" width="400" height="40" alt="" aria-hidden="true" decoding="async" draggable="false">`;
  const uid = `q${it.id.replace(/[^a-z0-9]/gi, '')}`;
  return `<svg class="${cls}" viewBox="0 0 400 40" aria-hidden="true" preserveAspectRatio="xMidYMid meet">${frame(it, uid)}</svg>`;
}

/** the cue body centred in the 400 x 40 frame the locker layout expects */
function frame(it: Item, uid: string): string {
  const { body, h } = markup(it, uid);
  return `<g transform="translate(0 ${(40 - h) / 2})">${body}</g>`;
}

/**
 * Each cue's artwork as a cached image URL. Inline, every card carried ~14 KB of SVG, so the Club's 112
 * cues were 1.5 MB of markup re-parsed and re-laid-out on every visit; as an image it is built once,
 * rasterised once by the browser, and each card holds a short URL.
 */
const CUE_IMG = new Map<string, string>();
/** V20: a Cue Studio design (cs-N) changes under the same id, so its art is cached by its look (the stale URL is freed) */
const CUSTOM_ART = new Map<string, string>();
function artKey(it: Item): string {
  if (!/^cs-\d$/.test(it.id)) return it.id;
  const k = `${it.id}|${JSON.stringify([it.colors, it.pattern, it.mat, it.grip, it.shaft, it.points, it.joint, it.sleeve, it.earn?.kind])}`;
  const prev = CUSTOM_ART.get(it.id);
  if (prev !== k) {
    if (prev) {
      const old = CUE_IMG.get(prev);
      if (old) URL.revokeObjectURL?.(old);
      CUE_IMG.delete(prev);
    }
    CUSTOM_ART.set(it.id, k);
  }
  return k;
}
function cueImageUrl(it: Item): string {
  const key = artKey(it);
  let u = CUE_IMG.get(key);
  if (u !== undefined) return u;
  u = '';
  try {
    if (typeof Blob !== 'undefined' && typeof URL?.createObjectURL === 'function') {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="80" viewBox="0 0 400 40" preserveAspectRatio="xMidYMid meet">${frame(it, `qi${it.id.replace(/[^a-z0-9]/gi, '')}`)}</svg>`;
      u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    }
  } catch {
    u = '';
  }
  CUE_IMG.set(key, u);
  return u;
}

export type CueRegion = 'grip' | 'inlay' | 'tip';

/** viewBox crop (x, width) of a close-up region in the 400-unit cue frame */
function regionBox(region?: CueRegion): { x: number; w: number } {
  const L = GEOM.len;
  const F = CUE_SECTIONS;
  if (region === 'grip') return { x: (F.sleeve - 0.012) * L, w: (F.ring2 - F.sleeve + 0.024) * L };
  if (region === 'inlay') return { x: (F.ring2 - 0.008) * L, w: (F.joint - F.ring2 + 0.016) * L };
  if (region === 'tip') return { x: 0.955 * L, w: 0.045 * L + 1 };
  return { x: 0, w: L };
}

/**
 * Inspect view for the Collection Studio: the whole cue, or a close-up of the grip, the forearm inlay or the tip.
 * Returns standalone inline SVG; size it with CSS (preserveAspectRatio keeps it undistorted).
 */
export function cueInspectSvg(it: Item, region?: CueRegion, cls = 'cue-inspect'): string {
  const uid = `qi${region ?? 'all'}${it.id.replace(/[^a-z0-9]/gi, '')}`;
  const { body, h } = markup(it, uid);
  const b = regionBox(region);
  const pad = region ? 1 : 0;
  return `<svg class="${cls}" xmlns="http://www.w3.org/2000/svg" viewBox="${b.x} ${-pad} ${b.w} ${h + pad * 2}" aria-hidden="true" preserveAspectRatio="xMidYMid meet">${body}</svg>`;
}

/**
 * Draw a cue (or a close-up region) into a canvas box (x, y, w, h in the context's current units),
 * centred and fitted without distortion. Resolves once the artwork is drawn.
 */
export function drawCueInspect(ctx: CanvasRenderingContext2D, it: Item, x: number, y: number, w: number, h: number, region?: CueRegion): Promise<void> {
  const svg = cueInspectSvg(it, region, '');
  const vb = /viewBox="([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)"/.exec(svg);
  const vw = vb ? Number(vb[3]) : 400;
  const vh = vb ? Number(vb[4]) : 30;
  const k = Math.min(w / vw, h / vh);
  const dw = vw * k;
  const dh = vh * k;
  const t = ctx.getTransform();
  const scale = Math.hypot(t.a, t.b) || 1;
  const sized = svg.replace('<svg ', `<svg width="${Math.ceil(dw * scale)}" height="${Math.ceil(dh * scale)}" `);
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => {
      ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
      resolve();
    };
    im.onerror = () => resolve();
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sized);
  });
}

/**
 * Build every cue's artwork in idle time, a few at a time, so the first Club visit does not stall on
 * generating 112 SVGs at once. Safe to call more than once.
 */
export function prewarmCueArt(items: readonly Item[]): void {
  const todo = items.filter((it) => it.slot === 'cue' && !BITMAP.has(it.id));
  if (!todo.length) return;
  type Idle = { didTimeout: boolean; timeRemaining(): number };
  const idle: (cb: (d?: Idle) => void) => void =
    typeof requestIdleCallback === 'function' ? (cb) => requestIdleCallback(cb, { timeout: 4000 }) : (cb) => setTimeout(cb, 60);
  // SVG images rasterise on the main thread wherever they are shown; a bitmap copy decodes off-thread
  const step = (d?: Idle): void => {
    // never during a match or the title: those frames belong to the table
    if (document.querySelector('.match, .title-screen')) {
      setTimeout(() => idle(step), 2000);
      return;
    }
    if (menuBusy()) {
      setTimeout(() => idle(step), 900);
      return;
    }
    // one cue costs a few ms of main thread: only start it when the browser says the frame has room
    // (a tab switch or scroll in progress leaves none), and fall back to the deadline after a few retries
    if (d && !d.didTimeout && d.timeRemaining() < 6) {
      idle(step);
      return;
    }
    const it = todo.shift();
    if (!it) return;
    void toBitmap(it).finally(() => todo.length && idle(step));
  };
  idle(step);
}

/** swap one cue's SVG image for a PNG/WebP drawn from it (2x the 400 x 40 frame) */
async function toBitmap(it: Item): Promise<void> {
  const svgUrl = cueImageUrl(it);
  if (!svgUrl || BITMAP.has(it.id) || typeof document === 'undefined') return;
  BITMAP.add(it.id);
  try {
    const im = new Image();
    im.src = svgUrl;
    await im.decode();
    const c = document.createElement('canvas');
    c.width = 800;
    c.height = 80;
    c.getContext('2d')?.drawImage(im, 0, 0, 800, 80);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', 0.92));
    if (blob) CUE_IMG.set(it.id, URL.createObjectURL(blob));
  } catch {
    /* keep the SVG */
  }
}
const BITMAP = new Set<string>();
