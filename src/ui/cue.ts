import type { Item } from '../game/data';
import { cueMarkup, cueTier, CUE_SECTIONS } from '../render/cuemodel';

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
    { mat: it.mat, grip: it.grip },
  );
}

/**
 * Finished cue artwork for the Cue Locker, from the same model the match renders:
 * bumper, butt cap, sleeve, rings, wrap (by grip), forearm inlays, joint collar, maple shaft, ferrule and tip.
 * The material follows the item's `mat` (or its price tier for older cues).
 * Butt at the left, tip at the right; the cue is drawn a little thicker than life so inlays read at thumbnail size.
 */
export function cueSvg(it: Item, cls = 'cue-art'): string {
  const uid = `q${it.id.replace(/[^a-z0-9]/gi, '')}`;
  const { body, h } = markup(it, uid);
  // keep the 400 x 40 frame the locker layout expects
  const dy = (40 - h) / 2;
  return `<svg class="${cls}" viewBox="0 0 400 40" aria-hidden="true" preserveAspectRatio="xMidYMid meet"><g transform="translate(0 ${dy})">${body}</g></svg>`;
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
