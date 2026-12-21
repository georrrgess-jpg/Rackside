/**
 * Rolling-ball painter (V10 "Pro Finish").
 *
 * Every ball keeps an orientation matrix (ball frame -> screen frame). The light is fixed on the screen, so
 * the shading of a ball never changes while it rolls: it is baked once per sprite size, ball set and cloth
 * into a compact per-pixel lighting table (a coloured diffuse multiplier and an additive reflection term,
 * supersampled so the softbox window has a crisp, antialiased edge). Each frame only the albedo is evaluated
 * per pixel (stripe band, number discs, numeral, cue-ball marks, finish pattern from a cached cube map),
 * multiplied into the lighting table and written as packed 32-bit pixels. No allocation happens per frame.
 *
 * Ball design follows regulation balls: solids carry two number discs on their poles; stripes carry a
 * coloured band with the two number discs centred on the band and white caps at the poles. Numerals are
 * printed on the sphere in the disc's own frame, so they roll and foreshorten with the ball.
 *
 * Material: soft key light, true-white specular, a crisp softbox window plus a faint fill window, Fresnel
 * clear coat that reflects the lit cloth at the limb (instead of an outline), felt-coloured bounce light,
 * and limb occlusion. Contact shadows, neighbour occlusion and the contact flash sprites live here too so
 * they always match the sprite size.
 */
import type { Item } from '../game/data';

export const BALL_COLORS: Record<number, string> = {
  0: '#fbfbf8',
  1: '#ffc21a',
  2: '#1d4fe0',
  3: '#e8242a',
  4: '#7d36d0',
  5: '#ff6512',
  6: '#0d9e52',
  7: '#7a1230',
  8: '#141218',
  9: '#ffc21a',
  10: '#1d4fe0',
  11: '#e8242a',
  12: '#7d36d0',
  13: '#ff6512',
  14: '#0d9e52',
  15: '#7a1230',
};

/** What the renderer needs from a ball-set item: the finish, its colours and the V10 marking options. */
export interface BallSetSpec {
  finish: string;
  band?: string;
  edge?: string;
  pin?: string;
  /** cue-ball mark colour (default #d62834) */
  spot?: string;
  cueBall?: 'measle' | 'dot' | 'ring';
  numerals?: 'sans' | 'condensed';
}

export const CLASSIC_SET: BallSetSpec = { finish: 'classic' };

/** Ball-set item (slot `balls`) to a render spec. Missing or unknown items fall back to Classic. */
export function ballSpec(it?: Item | BallSetSpec | null): BallSetSpec {
  if (!it) return CLASSIC_SET;
  if ('finish' in it) return it;
  if (it.slot !== 'balls') return CLASSIC_SET;
  const c = it.colors ?? {};
  const x = it as Item & { cueBall?: BallSetSpec['cueBall']; numerals?: BallSetSpec['numerals'] };
  return {
    finish: it.pattern && FINISHES[it.pattern] ? it.pattern : 'classic',
    band: c.band,
    edge: c.edge,
    pin: c.pin,
    spot: c.spot,
    cueBall: x.cueBall,
    numerals: x.numerals,
  };
}

const specKey = (s: BallSetSpec) => `${s.finish}|${s.band ?? ''}|${s.edge ?? ''}|${s.pin ?? ''}|${s.spot ?? ''}|${s.cueBall ?? ''}|${s.numerals ?? ''}`;

type Tex = '' | 'pearl' | 'marble' | 'crackle' | 'agate' | 'opal' | 'resin' | 'glass' | 'sunset' | 'tortoise' | 'ice' | 'speckle' | 'nebula' | 'abalone' | 'granite' | 'goldleaf' | 'etch' | 'galaxy' | 'hex' | 'pinline' | 'split' | 'glow' | 'checker' | 'carrara' | 'swirl' | 'weave' | 'camo' | 'halftone' | 'plaid' | 'stained' | 'magma' | 'zigzag' | 'tessera' | 'terrazzo' | 'topo' | 'vinyl' | 'lattice' | 'aurora' | 'kintsugi' | 'nacre' | 'smoke' | 'chrome' | 'geode' | 'scale';

/** Material description for one finish. Lighting terms are screen fixed; `tex` rolls with the ball. */
interface Finish {
  /** specular strength (hot core and softbox window) and tightness of the core */
  spec: number;
  pow: number;
  /** broad sheen (satin lobe) */
  sheen: number;
  sheenPow: number;
  /** faint fill window on the lower right */
  fill: number;
  /** clear-coat strength: window brightness and the Fresnel reflection at the limb */
  env: number;
  /** window softness: 0 crisp, 1 soft */
  soft: number;
  /** diffuse wrap (higher = flatter, enamel-like) and ambient floor */
  wrap: number;
  amb: number;
  /** colour value and saturation multipliers */
  depth: number;
  sat: number;
  /** tint of the room reflected near the limb, and its strength */
  rim: [number, number, number];
  rimK: number;
  /** felt bounce strength */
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
  enamel: fin({ spec: 0.75, pow: 64, sheen: 0.2, sheenPow: 9, fill: 0.08, env: 0.42, soft: 0.8, wrap: 0.6, amb: 0.27, sat: 0.96, specTint: [1, 0.97, 0.9] }),
  lacquer: fin({ spec: 1.45, pow: 300, sheen: 0.1, sheenPow: 30, fill: 0.22, env: 1.25, soft: 0.2, wrap: 0.28, depth: 0.86, sat: 1.12, rim: [120, 90, 160], rimK: 0.6 }),
  pearl: fin({ spec: 1.1, pow: 150, sheen: 0.22, sheenPow: 12, env: 0.9, tex: 'pearl', texK: 1, rim: [235, 170, 220], rimK: 0.8 }),
  porcelain: fin({ spec: 0.5, pow: 34, sheen: 0.3, sheenPow: 6, fill: 0.06, env: 0.3, soft: 1, wrap: 0.5, amb: 0.25, sat: 0.92, depth: 1.03 }),
  marbled: fin({ spec: 0.95, pow: 110, sheen: 0.16, env: 0.75, tex: 'marble', texK: 1 }),
  sunset: fin({ spec: 1.25, pow: 180, env: 0.95, soft: 0.35, rim: [255, 158, 92], rimK: 1.05, bounce: 0.35, tex: 'sunset', texK: 1, specTint: [1, 0.93, 0.82] }),
  ceramic: fin({ spec: 1, pow: 95, sheen: 0.22, sheenPow: 11, env: 0.8, soft: 0.6, tex: 'crackle', texK: 1 }),
  satin: fin({ spec: 0.26, pow: 22, sheen: 0.3, sheenPow: 5, fill: 0.05, env: 0.1, soft: 1, wrap: 0.45 }),
  resin: fin({ spec: 1.15, pow: 170, env: 0.85, depth: 0.93, tex: 'resin', texK: 1, rim: [255, 150, 80], rimK: 0.7 }),
  agate: fin({ spec: 1.1, pow: 140, env: 0.8, tex: 'agate', texK: 1 }),
  glass: fin({ spec: 1.5, pow: 280, sheen: 0.06, env: 1.1, soft: 0.25, wrap: 0.3, amb: 0.2, tex: 'glass', texK: 1, rim: [170, 240, 235], rimK: 0.9 }),
  deco: fin({ spec: 0.5, pow: 42, sheen: 0.26, sheenPow: 8, env: 0.3, soft: 0.9, wrap: 0.42, specTint: [1, 0.92, 0.78], rim: [230, 190, 120], rimK: 0.7 }),
  opal: fin({ spec: 1.3, pow: 230, env: 1.1, soft: 0.3, depth: 0.95, tex: 'opal', texK: 1 }),
  // ---- V10 (audit-content 3.6)
  vellum: fin({ spec: 0.4, pow: 28, sheen: 0.34, sheenPow: 5, env: 0.2, soft: 1, wrap: 0.55, specTint: [1, 0.95, 0.86], rim: [240, 215, 170], rimK: 0.5 }),
  tortoise: fin({ spec: 1.2, pow: 200, env: 1.0, soft: 0.3, depth: 0.92, tex: 'tortoise', texK: 1, rim: [230, 160, 80], rimK: 0.6 }),
  frost: fin({ spec: 0.6, pow: 50, env: 0.25, soft: 0.9, rim: [200, 230, 255], rimK: 0.9, sat: 0.9, depth: 1.04, tex: 'etch', texK: 1 }),
  crystal: fin({ spec: 1.45, pow: 260, env: 1.2, soft: 0.15, tex: 'ice', texK: 1, rim: [190, 235, 255], rimK: 0.9 }),
  patina: fin({ spec: 0.8, pow: 80, sheen: 0.24, specTint: [1, 0.88, 0.66], rim: [220, 170, 90], rimK: 0.8 }),
  speckle: fin({ spec: 0.9, pow: 90, sheen: 0.18, env: 0.6, soft: 0.55, tex: 'speckle', texK: 1 }),
  nightglass: fin({ spec: 1.5, pow: 320, depth: 0.8, sat: 1.1, env: 1.2, soft: 0.15, rim: COOL, rimK: 0.8 }),
  nebula: fin({ spec: 1.2, pow: 210, env: 1.0, soft: 0.3, tex: 'nebula', texK: 1, rim: [170, 150, 255], rimK: 0.85 }),
  abalone: fin({ spec: 1.25, pow: 190, env: 1.0, soft: 0.3, tex: 'abalone', texK: 1, rim: [150, 230, 210], rimK: 0.9 }),
  seastone: fin({ spec: 0.7, pow: 60, sheen: 0.22, env: 0.45, soft: 0.75, wrap: 0.45, tex: 'granite', texK: 1, rim: [170, 200, 195], rimK: 0.5 }),
  broadcast: fin({ spec: 1.6, pow: 340, env: 1.5, soft: 0.08, fill: 0.28 }),
  goldleaf: fin({ spec: 1.3, pow: 220, env: 1.05, soft: 0.25, tex: 'goldleaf', texK: 1, specTint: [1, 0.95, 0.85], rim: [240, 200, 110], rimK: 0.7 }),
  // ---- V12 (all baked into the finish cube map: no per-frame work)
  galaxy: fin({ spec: 1.4, pow: 300, env: 1.15, soft: 0.2, depth: 0.92, sat: 1.1, tex: 'galaxy', texK: 1, rim: [130, 120, 255], rimK: 0.9 }),
  hex: fin({ spec: 1.2, pow: 190, env: 0.95, soft: 0.3, tex: 'hex', texK: 1 }),
  pinline: fin({ spec: 1.35, pow: 250, env: 1.3, soft: 0.15, tex: 'pinline', texK: 1 }),
  split: fin({ spec: 1.2, pow: 200, env: 1, soft: 0.3, sat: 1.05, tex: 'split', texK: 1 }),
  glow: fin({ spec: 1.45, pow: 300, env: 1.2, soft: 0.15, depth: 0.9, tex: 'glow', texK: 1, rim: [120, 255, 235], rimK: 0.7 }),
  checker: fin({ spec: 0.9, pow: 120, sheen: 0.2, env: 0.6, soft: 0.5, wrap: 0.5, tex: 'checker', texK: 1 }),
  carrara: fin({ spec: 1.3, pow: 240, env: 1.1, soft: 0.25, tex: 'carrara', texK: 1, rim: [200, 205, 215], rimK: 0.5 }),
  swirl: fin({ spec: 1.25, pow: 210, env: 1, soft: 0.3, tex: 'swirl', texK: 1, rim: [255, 170, 210], rimK: 0.7 }),
  weave: fin({ spec: 0.9, pow: 90, sheen: 0.3, sheenPow: 6, env: 0.5, soft: 0.6, depth: 0.95, tex: 'weave', texK: 1 }),
  camo: fin({ spec: 0.35, pow: 30, sheen: 0.3, sheenPow: 5, env: 0.15, soft: 1, wrap: 0.5, tex: 'camo', texK: 1 }),
  halftone: fin({ spec: 1, pow: 150, env: 0.8, soft: 0.4, wrap: 0.45, tex: 'halftone', texK: 1 }),
  plaid: fin({ spec: 0.8, pow: 70, sheen: 0.25, env: 0.45, soft: 0.7, wrap: 0.48, tex: 'plaid', texK: 1 }),
  // ---- V13 (cube-map finishes, same rules: baked once per size, never per frame)
  stained: fin({ spec: 1.45, pow: 290, env: 1.2, soft: 0.2, depth: 0.96, sat: 1.12, tex: 'stained', texK: 1, rim: [200, 220, 255], rimK: 0.7 }),
  magma: fin({ spec: 1.05, pow: 150, sheen: 0.18, env: 0.7, soft: 0.45, depth: 0.95, tex: 'magma', texK: 1, rim: [255, 120, 60], rimK: 0.85, specTint: [1, 0.95, 0.88] }),
  zigzag: fin({ spec: 1.3, pow: 220, env: 1, soft: 0.28, tex: 'zigzag', texK: 1, rim: [255, 210, 150], rimK: 0.5 }),
  tessera: fin({ spec: 0.7, pow: 70, sheen: 0.24, sheenPow: 8, env: 0.4, soft: 0.8, wrap: 0.46, tex: 'tessera', texK: 1 }),
  // ---- V17 (cube-map finishes, same rules)
  terrazzo: fin({ spec: 0.95, pow: 120, sheen: 0.2, sheenPow: 9, env: 0.6, soft: 0.5, wrap: 0.48, tex: 'terrazzo', texK: 1 }),
  topo: fin({ spec: 0.5, pow: 40, sheen: 0.28, sheenPow: 6, env: 0.25, soft: 0.9, wrap: 0.5, tex: 'topo', texK: 1 }),
  vinyl: fin({ spec: 1.5, pow: 330, sheen: 0.08, sheenPow: 24, fill: 0.26, env: 1.35, soft: 0.12, wrap: 0.3, depth: 0.92, tex: 'vinyl', texK: 1, rim: [190, 175, 230], rimK: 0.7 }),
  lattice: fin({ spec: 1.2, pow: 200, sheen: 0.16, env: 0.95, soft: 0.3, tex: 'lattice', texK: 1, specTint: [1, 0.97, 0.9], rim: [240, 210, 140], rimK: 0.55 }),
  aurora: fin({ spec: 1.4, pow: 280, env: 1.15, soft: 0.2, depth: 0.94, sat: 1.05, tex: 'aurora', texK: 1, rim: [130, 255, 220], rimK: 0.85 }),
  // ---- V20 (cube-map finishes, same rules: baked once per size, never per frame)
  kintsugi: fin({ spec: 0.9, pow: 110, sheen: 0.22, sheenPow: 9, env: 0.55, soft: 0.55, wrap: 0.44, tex: 'kintsugi', texK: 1, specTint: [1, 0.96, 0.88], rim: [240, 200, 120], rimK: 0.5 }),
  nacre: fin({ spec: 1.3, pow: 220, sheen: 0.2, sheenPow: 10, env: 1.05, soft: 0.28, tex: 'nacre', texK: 1, rim: [230, 190, 255], rimK: 0.9 }),
  smoke: fin({ spec: 1.35, pow: 260, env: 1.1, soft: 0.22, depth: 0.95, tex: 'smoke', texK: 1, rim: [200, 205, 230], rimK: 0.7 }),
  chrome: fin({ spec: 1.65, pow: 380, sheen: 0.06, sheenPow: 28, fill: 0.3, env: 1.55, soft: 0.08, wrap: 0.28, depth: 0.93, sat: 1.08, tex: 'chrome', texK: 1, rim: [205, 220, 245], rimK: 1 }),
  geode: fin({ spec: 1.3, pow: 230, env: 1.05, soft: 0.25, tex: 'geode', texK: 1, rim: [220, 200, 255], rimK: 0.7 }),
  scale: fin({ spec: 1.25, pow: 210, sheen: 0.16, env: 1, soft: 0.3, tex: 'scale', texK: 1, rim: [255, 200, 150], rimK: 0.6 }),
};
/** the V20 finish patterns: gold-mended seams, mother-of-pearl flakes, drifting smoke, turned chrome rings, geode bands, koi scales */
export const V20_FINISHES = ['kintsugi', 'nacre', 'smoke', 'chrome', 'geode', 'scale'] as const;
/** the V17 finish patterns (same 8-ball and white-cap rules as V12 and V13) */
export const V17_FINISHES = ['terrazzo', 'topo', 'vinyl', 'lattice', 'aurora'] as const;
/** the V13 finish patterns (held to the same 8-ball and white-cap rules as V12) */
export const V13_FINISHES = ['stained', 'magma', 'zigzag', 'tessera'] as const;
/** the V12 finish patterns; on these the 8 ball is held near black (see buildTex) */
export const V12_FINISHES = ['galaxy', 'hex', 'pinline', 'split', 'glow', 'checker', 'carrara', 'swirl', 'weave', 'camo', 'halftone', 'plaid'] as const;
const V12_TEX = new Set<string>([...V12_FINISHES, ...V13_FINISHES, ...V17_FINISHES, ...V20_FINISHES]);

/** truncated-icosahedron panel centres: 12 pentagons then 20 hexagons (unit vectors), built once on first use */
let HEX_C: Float32Array | null = null;
function hexCentres(): Float32Array {
  if (HEX_C) return HEX_C;
  const P = (1 + Math.sqrt(5)) / 2;
  const v: number[][] = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) v.push([0, a, b * P], [a, b * P, 0], [b * P, 0, a]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) v.push([a, b, c]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) v.push([0, a / P, b * P], [a / P, b * P, 0], [b * P, 0, a / P]);
  HEX_C = new Float32Array(v.length * 3);
  v.forEach((p, i) => {
    const l = Math.hypot(p[0], p[1], p[2]);
    HEX_C![i * 3] = p[0] / l;
    HEX_C![i * 3 + 1] = p[1] / l;
    HEX_C![i * 3 + 2] = p[2] / l;
  });
  return HEX_C;
}

/** V24: per-frame roll angle (rad) shown exactly, and the ceiling it eases toward beyond that (anti-strobe) */
export const ROLL_SOFT = 0.7;
export const ROLL_MAX = 1;
/** the roll angle actually shown for one frame's true turn `ang` (rad) */
export function shownRoll(ang: number): number {
  return ang > ROLL_SOFT ? Math.min(ROLL_MAX, ROLL_SOFT + (ang - ROLL_SOFT) * 0.2) : ang;
}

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
  m[0] = x0;
  m[3] = x1;
  m[6] = x2;
  m[1] = y0;
  m[4] = y1;
  m[7] = y2;
  m[2] = x1 * y2 - x2 * y1;
  m[5] = x2 * y0 - x0 * y2;
  m[8] = x0 * y1 - x1 * y0;
}

function hexRgb(h: string): [number, number, number] {
  const v = parseInt(h.slice(1, 7), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/**
 * The resting pose. Solids show a number disc (ball -Z) facing the camera; stripes turn the band
 * horizontal with one disc (ball +X) facing the camera and the white caps above and below. Every ball is
 * tilted a little down and right (away from the key light, so the highlight never sits on the numeral)
 * with a small per-ball variation, so the rack reads as real spheres rather than identical stickers.
 */
function basePose(n: number, m: M3): void {
  m.set([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  const j1 = (((n * 37) % 11) / 11 - 0.5) * 2;
  const j2 = (((n * 53) % 13) / 13 - 0.5) * 2;
  const j3 = (((n * 29) % 7) / 7 - 0.5) * 2;
  if (n >= 9) {
    rotate(m, 0, 1, 0, Math.PI / 2);
    rotate(m, 0, 0, 1, Math.PI / 2);
  } else if (n === 0) {
    rotate(m, 1, 0, 0, 0.5);
    rotate(m, 0, 1, 0, 0.62);
  }
  rotate(m, 0, 0, 1, 0.16 * j3);
  rotate(m, 1, 0, 0, 0.34 + 0.1 * j1);
  rotate(m, 0, 1, 0, -0.2 + 0.1 * j2);
}

interface Sprite {
  n: number;
  m: M3;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  img: ImageData | null;
  px: Uint32Array | null;
  dirty: boolean;
  updates: number;
  /** finish pattern cube map: per texel the colour-region RGB then the white-region RGB (lazy) */
  tex: Uint8Array | null;
}

const smooth = (e0: number, e1: number, x: number): number => {
  const t = x <= e0 ? 0 : x >= e1 ? 1 : (x - e0) / (e1 - e0);
  return t * t * (3 - 2 * t);
};

// ---------------------------------------------------------------- numerals

interface GlyphLevel {
  w: number;
  a: Float32Array;
}
const glyphs = new Map<string, GlyphLevel[]>();
/** bumps when the web fonts finish loading, so numerals drawn with a fallback font are redrawn */
let fontGen = 0;
let fontWatch = false;
function watchFonts(): void {
  if (fontWatch || typeof document === 'undefined' || !document.fonts) return;
  fontWatch = true;
  Promise.all([document.fonts.load('700 96px "DM Sans"'), document.fonts.load('600 96px "Barlow Condensed"')])
    .then(() => {
      glyphs.clear();
      fontGen++;
    })
    .catch(() => {});
}

/**
 * Numeral atlas for ball n (128 px across the disc diameter) with box-filtered mip levels at 64, 32 and 16,
 * so small sprites sample a level close to their size and never shimmer. A clean grotesk at weight 700
 * (or Barlow Condensed for the condensed sets), fitted to the disc; 6 and 9 get a thin underline.
 */
function glyph(n: number, font: 'sans' | 'condensed'): GlyphLevel[] {
  const key = `${font}|${n}`;
  let g = glyphs.get(key);
  if (g) return g;
  watchFonts();
  const w = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = w;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  const two = n >= 10;
  const fam = font === 'condensed' ? '600 100px "Barlow Condensed", "Arial Narrow", sans-serif' : '700 100px "DM Sans", "Helvetica Neue", Arial, sans-serif';
  x.font = fam;
  x.textAlign = 'center';
  x.textBaseline = 'alphabetic';
  const txt = String(n);
  const mt = x.measureText(txt);
  const asc = mt.actualBoundingBoxAscent || 72;
  const desc = mt.actualBoundingBoxDescent || 0;
  const gh = asc + desc;
  const gw = mt.width;
  // glyph height ~62% of the disc (two digits ~56%), never wider than 80%
  const targetH = w * (two ? 0.56 : 0.62);
  let sy = targetH / gh;
  let sx = sy * (two && font === 'sans' ? 0.86 : 1);
  const maxW = w * 0.8;
  if (gw * sx > maxW) sx = maxW / gw;
  const under = n === 6 || n === 9;
  const ulH = Math.max(2, w * 0.055);
  const ulGap = w * 0.045;
  const totalH = gh * sy + (under ? ulGap + ulH : 0);
  const top = (w - totalH) / 2;
  x.fillStyle = '#000';
  x.save();
  x.translate(w / 2, top + asc * sy);
  x.scale(sx, sy);
  x.fillText(txt, 0, 0);
  x.restore();
  if (under) {
    const uw = gw * sx * 0.62;
    const y0 = top + gh * sy + ulGap;
    x.beginPath();
    const r = ulH / 2;
    x.moveTo(w / 2 - uw / 2 + r, y0);
    x.lineTo(w / 2 + uw / 2 - r, y0);
    x.arc(w / 2 + uw / 2 - r, y0 + r, r, -Math.PI / 2, Math.PI / 2);
    x.lineTo(w / 2 - uw / 2 + r, y0 + ulH);
    x.arc(w / 2 - uw / 2 + r, y0 + r, r, Math.PI / 2, (Math.PI * 3) / 2);
    x.fill();
  }
  const raw = x.getImageData(0, 0, w, w).data;
  const a0 = new Float32Array(w * w);
  for (let i = 0; i < w * w; i++) a0[i] = raw[i * 4 + 3] / 255;
  g = [{ w, a: a0 }];
  let cur = g[0];
  while (cur.w > 16) {
    const h = cur.w >> 1;
    const a = new Float32Array(h * h);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < h; i++) {
        const o = 2 * j * cur.w + 2 * i;
        a[j * h + i] = (cur.a[o] + cur.a[o + 1] + cur.a[o + cur.w] + cur.a[o + cur.w + 1]) * 0.25;
      }
    cur = { w: h, a };
    g.push(cur);
  }
  glyphs.set(key, g);
  return g;
}

// ---------------------------------------------------------------- procedural noise (cube-map build only)

function hash3(i: number, j: number, k: number): number {
  const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise3(x: number, y: number, z: number): number {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z);
  const fx = x - i,
    fy = y - j,
    fz = z - k;
  const ux = fx * fx * (3 - 2 * fx),
    uy = fy * fy * (3 - 2 * fy),
    uz = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(l(hash3(i, j, k), hash3(i + 1, j, k), ux), l(hash3(i, j + 1, k), hash3(i + 1, j + 1, k), ux), uy),
    l(l(hash3(i, j, k + 1), hash3(i + 1, j, k + 1), ux), l(hash3(i, j + 1, k + 1), hash3(i + 1, j + 1, k + 1), ux), uy),
    uz,
  );
}
function fbm(x: number, y: number, z: number): number {
  return 0.55 * noise3(x, y, z) + 0.3 * noise3(x * 2.03, y * 2.03, z * 2.03) + 0.15 * noise3(x * 4.1, y * 4.1, z * 4.1);
}
/**
 * Feature points of the 3D cell lattice, computed once per lattice cell (the cube maps sample the same few hundred
 * cells many thousands of times, and every ball number re-samples them), as x, y, z and a colour hash.
 */
const CP_N = 32;
const CP_OFF = 8;
const CP = new Float64Array(CP_N * CP_N * CP_N * 4);
const CP_SEEN = new Uint8Array(CP_N * CP_N * CP_N);
function cellPoint(i: number, j: number, k: number, out: Float64Array, o: number): void {
  out[o] = i + 0.5 + 0.7 * (hash3(i + 17, j, k) - 0.5);
  out[o + 1] = j + 0.5 + 0.7 * (hash3(i, j + 31, k) - 0.5);
  out[o + 2] = k + 0.5 + 0.7 * (hash3(i, j, k) - 0.5);
  out[o + 3] = hash3(i + 7, j + 3, k + 11);
}
const SCRATCH = new Float64Array(4);

/** distance to the nearest of a set of random points in a jittered 3D grid (0 at a point) */
function cell(x: number, y: number, z: number): { d: number; h: number } {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z);
  let best = 99,
    bh = 0;
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++)
      for (let c = -1; c <= 1; c++) {
        const ci = i + a,
          cj = j + b,
          ck = k + c;
        let o: number;
        let src = CP;
        const ii = ci + CP_OFF,
          jj = cj + CP_OFF,
          kk = ck + CP_OFF;
        if (ii >= 0 && ii < CP_N && jj >= 0 && jj < CP_N && kk >= 0 && kk < CP_N) {
          const key = (ii * CP_N + jj) * CP_N + kk;
          if (!CP_SEEN[key]) {
            cellPoint(ci, cj, ck, CP, key * 4);
            CP_SEEN[key] = 1;
          }
          o = key * 4;
        } else {
          cellPoint(ci, cj, ck, SCRATCH, 0);
          src = SCRATCH;
          o = 0;
        }
        const dx = x - src[o],
          dy = y - src[o + 1],
          dz = z - src[o + 2];
        const d = dx * dx + dy * dy + dz * dz;
        if (d < best) {
          best = d;
          bh = src[o + 3];
        }
      }
  return { d: Math.sqrt(best), h: bh };
}

/** like `cell`, plus the distance to the second-nearest point: d2 - d1 is small along cell borders */
function cell2(x: number, y: number, z: number): { d1: number; d2: number; h: number } {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z);
  let d1 = 99,
    d2 = 99,
    bh = 0;
  for (let a = -1; a <= 1; a++)
    for (let b = -1; b <= 1; b++)
      for (let c = -1; c <= 1; c++) {
        const ci = i + a,
          cj = j + b,
          ck = k + c;
        let px: number, py: number, pz: number, h: number;
        const ii = ci + CP_OFF,
          jj = cj + CP_OFF,
          kk = ck + CP_OFF;
        if (ii >= 0 && ii < CP_N && jj >= 0 && jj < CP_N && kk >= 0 && kk < CP_N) {
          const key = (ii * CP_N + jj) * CP_N + kk;
          if (!CP_SEEN[key]) {
            cellPoint(ci, cj, ck, CP, key * 4);
            CP_SEEN[key] = 1;
          }
          px = CP[key * 4];
          py = CP[key * 4 + 1];
          pz = CP[key * 4 + 2];
          h = CP[key * 4 + 3];
        } else {
          cellPoint(ci, cj, ck, SCRATCH, 0);
          px = SCRATCH[0];
          py = SCRATCH[1];
          pz = SCRATCH[2];
          h = SCRATCH[3];
        }
        const dx = x - px,
          dy = y - py,
          dz = z - pz;
        const d = dx * dx + dy * dy + dz * dz;
        if (d < d1) {
          d2 = d1;
          d1 = d;
          bh = h;
        } else if (d < d2) d2 = d;
      }
  return { d1: Math.sqrt(d1), d2: Math.sqrt(d2), h: bh };
}

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** tone curve: linear to 226, then a soft shoulder that reaches true white */
const TONE = new Uint8ClampedArray(1024);
for (let v = 0; v < 1024; v++) TONE[v] = v <= 226 ? v : 255 - 29 * Math.exp(-(v - 226) / 29);

/**
 * One painter per sprite size (match, title, each preview size). Public API is unchanged from V9:
 * setFelt, setSet, resize, roll, pose, pending, markAll, update, sprite, fresh, shadow.
 */
export class BallPainter {
  size = 0;
  private sprites: Sprite[] = [];
  // geometry for the current size: only pixels with coverage are listed
  private count = 0;
  private pix!: Int32Array;
  private nx!: Float32Array;
  private ny!: Float32Array;
  private nz!: Float32Array;
  /** -x/z and -y/z (limited at the limb): slopes for the analytic antialiasing width */
  private tx!: Float32Array;
  private ty!: Float32Array;
  private cov!: Uint32Array;
  /** per listed pixel: diffuse multiplier RGB, then additive reflection RGB (0..1+) */
  private lit!: Float32Array;
  /** finish-specific screen-fixed term (glass caustic, resin ember) */
  private aux!: Float32Array;
  private felt: [number, number, number] = [19, 125, 115];
  private rr = 0;
  budgetMs = 4;
  /** soft cast shadow with a contact core; draw centred on the ball centre + shadowOff */
  shadow: HTMLCanvasElement | null = null;
  shadowOff = { x: 0, y: 0 };
  /** occlusion blob for two touching balls (centred on the contact point) */
  aoSprite: HTMLCanvasElement | null = null;
  /** additive contact flash */
  flash: HTMLCanvasElement | null = null;
  private rgb: Float32Array = new Float32Array(16 * 3);
  private set: BallSetSpec = CLASSIC_SET;
  private fin: Finish = base;
  private clarity = false;
  private white: [number, number, number] = [252, 251, 246];
  private edgeC: [number, number, number] | null = null;
  private pinC: [number, number, number] | null = null;
  private spotC: [number, number, number] = [214, 40, 52];
  /** 0 at match size, 1 at large preview size: pattern amplitude and frequency follow it */
  private detail = 0;
  private texRes = 32;
  private fontGen = -1;
  private glyphLv = 0;
  /** maximum sprite size (match sprites stay small; previews may go larger) */
  maxSize = 112;
  /** cube-map resolution ceiling (the previews use a lower one: the bake is the cost of showing a new set) */
  maxTex = 128;

  constructor() {
    for (let n = 0; n <= 15; n++) {
      const m = ident();
      basePose(n, m);
      const canvas = document.createElement('canvas');
      this.sprites.push({ n, m, canvas, ctx: canvas.getContext('2d')!, img: null, px: null, dirty: true, updates: 0, tex: null });
    }
    this.applyColors();
  }

  setFelt(hex: string): void {
    const f = hexRgb(hex);
    if (f[0] === this.felt[0] && f[1] === this.felt[1] && f[2] === this.felt[2]) return;
    this.felt = f;
    if (this.size) this.buildLight();
    this.markAll();
  }

  /** Equip a ball set and the Table Clarity option. Only a real change rebuilds layers and repaints. */
  setSet(spec: BallSetSpec | null | undefined, clarity = false): void {
    const sp = spec ?? CLASSIC_SET;
    if (specKey(sp) === specKey(this.set) && clarity === this.clarity) return;
    this.set = sp;
    this.clarity = clarity;
    this.fin = FINISHES[sp.finish] ?? base;
    this.white = sp.band ? hexRgb(sp.band) : [252, 251, 246];
    // the cue ball and the white parts stay clearly white whatever the band tint
    const wl = this.white[0] * 0.3 + this.white[1] * 0.59 + this.white[2] * 0.11;
    if (wl < 236) this.white = this.white.map((c) => c + (255 - c) * 0.5) as [number, number, number];
    this.edgeC = sp.edge ? hexRgb(sp.edge) : null;
    this.pinC = sp.pin ? hexRgb(sp.pin) : null;
    this.spotC = sp.spot ? hexRgb(sp.spot) : [214, 40, 52];
    this.applyColors();
    for (const s of this.sprites) s.tex = null;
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
    if (!this.resizeAlloc(diameterPx)) return;
    this.buildLight();
    this.makeSprites();
    this.warmStage = 2;
  }

  /** the geometry half of resize (false if the size is unchanged); the lighting and sprites follow via buildLight/makeSprites */
  private resizeAlloc(diameterPx: number): boolean {
    const S = Math.max(8, Math.min(this.maxSize, Math.round(diameterPx)));
    if (S === this.size) return false;
    this.size = S;
    const r = S / 2;
    const covAll = new Float32Array(S * S);
    let count = 0;
    for (let j = 0; j < S; j++)
      for (let i = 0; i < S; i++) {
        // 4x4 supersampled coverage for a clean, round silhouette
        let cov = 0;
        for (let sj = 0; sj < 4; sj++)
          for (let si = 0; si < 4; si++) {
            const sx = (i + (si + 0.5) / 4 - r) / r;
            const sy = (j + (sj + 0.5) / 4 - r) / r;
            if (sx * sx + sy * sy < 1) cov++;
          }
        covAll[j * S + i] = cov / 16;
        if (cov) count++;
      }
    this.count = count;
    this.pix = new Int32Array(count);
    this.nx = new Float32Array(count);
    this.ny = new Float32Array(count);
    this.nz = new Float32Array(count);
    this.tx = new Float32Array(count);
    this.ty = new Float32Array(count);
    this.cov = new Uint32Array(count);
    let p = 0;
    for (let k = 0; k < S * S; k++) {
      const a = covAll[k];
      if (a <= 0) continue;
      const i = k % S;
      const j = (k - i) / S;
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
      const zz = Math.min(z, -0.14);
      this.pix[p] = k;
      this.nx[p] = x;
      this.ny[p] = y;
      this.nz[p] = z;
      this.tx[p] = -x / zz;
      this.ty[p] = -y / zz;
      this.cov[p] = Math.round(a * 255);
      p++;
    }
    this.detail = smooth(26, 72, S);
    this.texRes = Math.max(16, Math.min(this.maxTex, Math.round(S * 0.9)));
    // numeral mip: the smallest level at least 1.5x the disc's on-screen diameter
    const discPx = S * 0.44;
    const lv = [128, 64, 32, 16];
    this.glyphLv = 0;
    for (let i = 0; i < lv.length; i++) if (lv[i] >= discPx * 1.5) this.glyphLv = i;
    for (const s of this.sprites) {
      s.canvas.width = S;
      s.canvas.height = S;
      s.img = s.ctx.createImageData(S, S);
      s.px = new Uint32Array(s.img.data.buffer);
      s.dirty = true;
      s.tex = null;
    }
    return true;
  }

  /**
   * Time-sliced preview build (shop sheets): geometry, then the lighting a slice at a time, then the sprites and the
   * cube map of ball n a face at a time. Each call does at least one unit of work and stops once `budgetMs` is spent;
   * returns true when ball n can be painted without any further bake. The result is identical to resize() + fresh().
   */
  warmStep(diameterPx: number, n: number, budgetMs: number): boolean {
    const t0 = performance.now();
    const more = (): boolean => performance.now() - t0 < budgetMs;
    if (this.warmStage === 0) {
      if (this.resizeAlloc(diameterPx)) {
        this.warmP = 0;
        this.warmStage = 1;
        if (!more()) return false;
      } else this.warmStage = 2;
    }
    if (this.warmStage === 1) {
      while (this.warmP < this.count) {
        const to = Math.min(this.count, this.warmP + 400);
        this.buildLight(this.warmP, to);
        this.warmP = to;
        if (!more()) return false;
      }
      this.makeSprites();
      this.warmStage = 2;
      this.warmFace = 0;
      if (!more()) return false;
    }
    const sp = this.sprites[n];
    if (sp.tex || n === 0 || this.fin.tex === '' || this.fin.tex === 'sunset') return true;
    const res = this.texRes;
    this.warmTex ??= new Uint8Array(6 * res * res * 6);
    while (this.warmFace < 6) {
      this.buildTex(sp, this.warmTex, this.warmFace, this.warmFace + 1);
      this.warmFace++;
      if (this.warmFace < 6 && !more()) return false;
    }
    sp.tex = this.warmTex;
    this.warmTex = null;
    this.warmFace = 0;
    return true;
  }
  private warmStage = 0;
  private warmP = 0;
  private warmFace = 0;
  private warmTex: Uint8Array | null = null;

  /**
   * Screen-fixed lighting for the current size, finish and cloth, supersampled 3x3 per pixel.
   * D (multiplies albedo): wrapped key light, sky ambient, felt bounce, limb occlusion, less what the clear
   * coat reflects. A (added): Fresnel reflection of a simple room (a softbox window and a fill window above,
   * the lit cloth below the horizon, a dim room between), a tight hot core and a broad sheen.
   */
  private buildLight(from = 0, to = this.count): void {
    const S = this.size;
    const P = to;
    const f = this.fin;
    if (from === 0) {
      this.lit = new Float32Array(this.count * 6);
      this.aux = new Float32Array(this.count);
    }
    const L = norm(-0.36, -0.5, -0.79);
    const H = norm(L[0], L[1], L[2] - 1);
    const fr = this.felt[0] / 255,
      fg = this.felt[1] / 255,
      fb = this.felt[2] / 255;
    // lamp-lit cloth seen in the reflection is a little brighter than the cloth average
    const cr = Math.min(1, fr * 1.25 + 0.03),
      cg = Math.min(1, fg * 1.25 + 0.03),
      cb = Math.min(1, fb * 1.25 + 0.03);
    const rimR = f.rim[0] / 255,
      rimG = f.rim[1] / 255,
      rimB = f.rim[2] / 255;
    const room = 0.05 + 0.1 * f.rimK;
    const st = f.specTint ?? [1, 1, 1];
    const coat = 0.3 + 0.7 * Math.min(1.5, f.env) / 1.5;
    const F0 = 0.045;
    // softbox: reflection-plane centre, half sizes, corner radius, edge softness
    const bx = L[0] / -L[2],
      by = L[1] / -L[2];
    const hx = 0.44 + 0.18 * f.soft,
      hy = 0.25 + 0.1 * f.soft;
    const rc = 0.08 + 0.08 * f.soft;
    const edge = 0.025 + 0.32 * f.soft * f.soft + 0.04 * f.soft;
    const box = (20 + 12 * Math.min(1.6, f.spec)) * (0.55 + 0.45 * Math.min(1.5, f.env));
    const fillK = box * 0.22 * (f.fill / 0.16);
    const coreK = 0.55 * f.spec;
    const corePow = f.pow * 2.2;
    const w = f.wrap;
    const r = S / 2;
    const SS = 3;
    const inv = 1 / (SS * SS);
    for (let p = from; p < P; p++) {
      const k = this.pix[p];
      const i = k % S;
      const j = (k - i) / S;
      let Dr = 0,
        Dg = 0,
        Db = 0,
        Ar = 0,
        Ag = 0,
        Ab = 0,
        AX = 0,
        cnt = 0;
      for (let sj = 0; sj < SS; sj++)
        for (let si = 0; si < SS; si++) {
          let x = (i + (si + 0.5) / SS - r) / r;
          let y = (j + (sj + 0.5) / SS - r) / r;
          let d2 = x * x + y * y;
          if (d2 > 1) {
            if (cnt > 0 || si + sj * SS < SS * SS - 1) continue;
            const l = Math.sqrt(d2) / 0.999;
            x /= l;
            y /= l;
            d2 = x * x + y * y;
          }
          cnt++;
          const z = -Math.sqrt(Math.max(0, 1 - d2));
          const ndl = x * L[0] + y * L[1] + z * L[2];
          let dif = Math.max(0, (ndl + w) / (1 + w));
          dif = Math.pow(dif, 1.45);
          const sky = f.amb * (0.55 + 0.45 * -z);
          const lim = 1 + z; // 0 at the centre, 1 at the limb
          const ao = 1 - 0.32 * Math.pow(lim, 2.6);
          const F = (F0 + (1 - F0) * Math.pow(lim, 5)) * coat;
          const Fk = Math.min(0.62, F);
          const kd = (0.96 * dif + sky) * ao * (1 - Fk * 0.85);
          const bo = f.bounce * 0.3 * lim * lim;
          Dr += kd + fr * bo;
          Dg += kd + fg * bo;
          Db += kd + fb * bo;
          // reflected direction (viewer looks along +z)
          const rx = -2 * z * x,
            ry = -2 * z * y,
            rz = 1 - 2 * z * z;
          let er: number, eg: number, eb: number;
          if (rz > 0) {
            // below the horizon: the lit cloth around the ball
            const t = smooth(0, 0.45, rz);
            er = room * rimR * (1 - t) + cr * t;
            eg = room * rimG * (1 - t) + cg * t;
            eb = room * rimB * (1 - t) + cb * t;
          } else {
            const px = rx / -rz,
              py = ry / -rz;
            // rounded-rectangle softbox
            const qx = Math.abs(px - bx) - hx + rc,
              qy = Math.abs(py - by) - hy + rc;
            const sd = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rc;
            const win = 1 - smooth(-edge, edge, sd);
            // slightly brighter toward the top of the window
            const wv = win * (0.88 + 0.12 * smooth(by + hy, by - hy, py));
            // fill window, lower right
            const qx2 = Math.abs(px - 0.95) - 0.16,
              qy2 = Math.abs(py - 0.72) - 0.08;
            const sd2 = Math.hypot(Math.max(qx2, 0), Math.max(qy2, 0)) + Math.min(Math.max(qx2, qy2), 0);
            const win2 = 1 - smooth(-edge * 0.8, edge * 0.8, sd2);
            const up = smooth(0, 0.6, -rz);
            const amb = room * (0.7 + 0.6 * up);
            const lamp = box * wv + fillK * win2;
            er = amb * rimR + lamp * st[0];
            eg = amb * rimG + lamp * st[1];
            eb = amb * rimB + lamp * st[2];
          }
          const nh = Math.max(0, x * H[0] + y * H[1] + z * H[2]);
          const core = Math.pow(nh, corePow) * coreK + Math.pow(nh, f.sheenPow) * f.sheen * 0.55;
          Ar += F * er + core * st[0];
          Ag += F * eg + core * st[1];
          Ab += F * eb + core * st[2];
          if (f.tex === 'glass') {
            // light focused through the body: a caustic glow opposite the key light
            const gx = x - 0.34,
              gy = y - 0.4;
            AX += Math.exp(-(gx * gx + gy * gy) / 0.045) * 0.75 + 0.2 * Math.pow(lim, 3);
          } else if (f.tex === 'resin') {
            AX += (1 - dif) * smooth(0.1, 0.9, Math.sqrt(d2)) * (1 - 0.5 * Math.pow(lim, 3));
          } else if (f.tex === 'sunset') {
            // apricot rim light from the lower right (a low sun through a window)
            const fres = Math.pow(lim, 3);
            const s1 = fres * smooth(-0.4, 0.9, x * 0.75 + y * 0.45) * 0.9;
            Ar += s1 * 1.0;
            Ag += s1 * 0.6;
            Ab += s1 * 0.33;
          }
        }
      const ic = cnt ? 1 / cnt : inv;
      const o = p * 6;
      this.lit[o] = Dr * ic;
      this.lit[o + 1] = Dg * ic;
      this.lit[o + 2] = Db * ic;
      this.lit[o + 3] = Ar * ic * 255;
      this.lit[o + 4] = Ag * ic * 255;
      this.lit[o + 5] = Ab * ic * 255;
      this.aux[p] = AX * ic;
    }
  }

  /** shadow, neighbour occlusion and contact flash sprites for this size */
  private makeSprites(): void {
    const S = this.size;
    // cast shadow: soft penumbra away from the key light plus a tight contact core under the ball
    const c = document.createElement('canvas');
    const W = Math.ceil(S * 1.7);
    c.width = W;
    c.height = W;
    const g = c.getContext('2d')!;
    const h = W / 2;
    g.save();
    g.translate(h, h);
    g.scale(1.08, 1);
    const pen = g.createRadialGradient(0, 0, S * 0.1, 0, 0, S * 0.74);
    pen.addColorStop(0, 'rgba(0,0,0,0.36)');
    pen.addColorStop(0.45, 'rgba(0,0,0,0.26)');
    pen.addColorStop(0.75, 'rgba(0,0,0,0.09)');
    pen.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = pen;
    g.fillRect(-h, -h, W, W);
    g.restore();
    // contact core: sits under the ball centre (the sprite centre is offset toward the lower right)
    const ox = -S * 0.09,
      oy = -S * 0.12;
    const core = g.createRadialGradient(h + ox, h + oy, S * 0.3, h + ox, h + oy, S * 0.56);
    core.addColorStop(0, 'rgba(0,0,0,0.55)');
    core.addColorStop(0.6, 'rgba(0,0,0,0.42)');
    core.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = core;
    g.fillRect(0, 0, W, W);
    this.shadow = c;
    this.shadowOff = { x: S * 0.09, y: S * 0.12 };
    // occlusion between touching balls
    const a = document.createElement('canvas');
    const AW = Math.max(4, Math.ceil(S * 0.7));
    a.width = AW;
    a.height = AW;
    const ag = a.getContext('2d')!;
    const ar = ag.createRadialGradient(AW / 2, AW / 2, 0, AW / 2, AW / 2, AW / 2);
    ar.addColorStop(0, 'rgba(0,0,0,0.5)');
    ar.addColorStop(0.5, 'rgba(0,0,0,0.22)');
    ar.addColorStop(1, 'rgba(0,0,0,0)');
    ag.fillStyle = ar;
    ag.fillRect(0, 0, AW, AW);
    this.aoSprite = a;
    // contact flash (drawn additively)
    const fl = document.createElement('canvas');
    const FW = Math.max(4, Math.ceil(S * 0.9));
    fl.width = FW;
    fl.height = FW;
    const fg = fl.getContext('2d')!;
    const frd = fg.createRadialGradient(FW / 2, FW / 2, 0, FW / 2, FW / 2, FW / 2);
    frd.addColorStop(0, 'rgba(255,255,255,1)');
    frd.addColorStop(0.18, 'rgba(255,250,236,0.75)');
    frd.addColorStop(0.5, 'rgba(255,240,210,0.18)');
    frd.addColorStop(1, 'rgba(255,240,210,0)');
    fg.fillStyle = frd;
    fg.fillRect(0, 0, FW, FW);
    this.flash = fl;
  }

  /** Roll a ball by its roll velocity (screen-space direction, px/s in table units scaled). */
  roll(n: number, sux: number, suy: number, es: number, dt: number, radius: number): void {
    const sp = this.sprites[n];
    const u = Math.hypot(sux, suy);
    if (u > 0.5) {
      let ang = (u * dt) / radius;
      // V24: per-frame turns past ~0.7 rad strobe (the numeral jumps about, or reads as turning backwards, like a
      // wagon wheel). Above that the shown turn grows slowly to a 1 rad ceiling; the motion smear carries the speed.
      // Only per-frame calls (dt < 0.1); explicit pose steps are left exact.
      if (dt < 0.1) ang = shownRoll(ang);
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
    this.checkFonts();
    for (const s of this.sprites) if (s.dirty && onTable(s.n)) return true;
    return false;
  }

  markAll(): void {
    for (const s of this.sprites) s.dirty = true;
  }

  private checkFonts(): void {
    if (this.fontGen !== fontGen) {
      this.fontGen = fontGen;
      this.markAll();
    }
  }

  /**
   * Repaint dirty sprites. A sprite costs well under 0.1 ms at match size, so every moving ball is
   * repainted every frame; the budget only guards pathological cases (at least eight per frame).
   */
  update(onTable: (n: number) => boolean): void {
    this.checkFonts();
    const t0 = performance.now();
    let painted = 0;
    for (let k = 0; k < 16; k++) {
      const s = this.sprites[(this.rr + k) % 16];
      if (!s.dirty || !onTable(s.n)) continue;
      if (painted >= 8 && performance.now() - t0 > this.budgetMs) {
        this.rr = (this.rr + k) % 16;
        return;
      }
      this.paint(s);
      painted++;
    }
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
    this.checkFonts();
    if (s.dirty) this.paint(s);
    return s.canvas;
  }

  /** Finish-pattern cube map for ball n: colour-region RGB and white-region RGB per texel. */
  private buildTex(s: Sprite, out: Uint8Array = new Uint8Array(6 * this.texRes * this.texRes * 6), face0 = 0, face1 = 6): Uint8Array {
    const res = this.texRes;
    const f = this.fin;
    const tex = f.tex;
    const n = s.n;
    const det = this.detail;
    const fq = 0.75 + 0.5 * det;
    // V12/V13 patterns are tuned for the in-match ball (about 30 to 50 device px): stronger at small sizes,
    // and `small` switches to coarser cell counts so the motif survives the cube map's few texels
    const pat = V12_TEX.has(tex);
    const small = det < 0.5;
    const tk = f.texK * (pat ? 0.88 + 0.12 * det : 0.55 + 0.45 * det);
    const br = this.rgb[n * 3],
      bg = this.rgb[n * 3 + 1],
      bb = this.rgb[n * 3 + 2];
    const [wr, wg, wb] = this.white;
    let o = face0 * res * res * 6;
    for (let face = face0; face < face1; face++)
      for (let j = 0; j < res; j++)
        for (let i = 0; i < res; i++) {
          const u = ((i + 0.5) / res) * 2 - 1;
          const v = ((j + 0.5) / res) * 2 - 1;
          let qx: number, qy: number, qz: number;
          if (face < 2) {
            qx = face === 0 ? 1 : -1;
            qy = u;
            qz = v;
          } else if (face < 4) {
            qx = u;
            qy = face === 2 ? 1 : -1;
            qz = v;
          } else {
            qx = u;
            qy = v;
            qz = face === 4 ? 1 : -1;
          }
          const l = Math.hypot(qx, qy, qz);
          qx /= l;
          qy /= l;
          qz /= l;
          let cr = br,
            cg = bg,
            cb = bb,
            hr = wr,
            hg = wg,
            hb = wb;
          switch (tex) {
            case 'pearl': {
              const s1 = Math.sin(6.5 * fq * qx + 3.2 * Math.sin(4.3 * qy + 1.7) + 2.1 * qz);
              const s2 = Math.sin(5.1 * fq * qy - 2.7 * Math.sin(3.9 * qz) + 1.3 * qx);
              cr += (22 * s1 + 12) * tk;
              cg += (14 * s2 + 9) * tk;
              cb += (-16 * s1 + 20) * tk;
              hr += -8 * s2 * tk;
              hg += 5 * s1 * tk;
              hb += 10 * s2 * tk;
              break;
            }
            case 'marble': {
              const vv = Math.sin(4.2 * fq * qx + 2.6 * Math.sin(3.1 * qy + 0.7) + 1.9 * Math.sin(5.3 * fq * qz));
              const ww = 0.3 - 0.12 * det;
              const vein = Math.exp(-(vv * vv) / (ww * ww));
              const mot = Math.sin(9 * fq * qy + 3 * Math.sin(7 * qx)) * 0.5;
              const lk = (0.48 * vein + 0.07 * mot) * tk;
              cr += (Math.min(255, cr * 1.3 + 46) - cr) * lk;
              cg += (Math.min(255, cg * 1.3 + 46) - cg) * lk;
              cb += (Math.min(255, cb * 1.3 + 46) - cb) * lk;
              const dkv = 0.12 * vein * tk;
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
              const line = 1 - smooth(0.03, 0.09 + 0.05 * (1 - det), mm);
              const dl = line * (0.14 + 0.2 * det) * tk;
              cr -= cr * dl;
              cg -= cg * dl;
              cb -= cb * dl;
              hr -= hr * dl * 0.7;
              hg -= hg * dl * 0.7;
              hb -= hb * dl * 0.6;
              break;
            }
            case 'agate': {
              const bnd = Math.sin((10 + 12 * det) * (qx * 0.8 + qy * 0.6) + 2.4 * Math.sin(3.3 * qz + 2 * qx));
              const kk = 1 + 0.15 * bnd * tk;
              cr = cr * kk + 8 * bnd * tk;
              cg = cg * kk + 8 * bnd * tk;
              cb = cb * kk + 10 * bnd * tk;
              hr -= 6 * (1 - bnd) * tk;
              hg -= 4 * (1 - bnd) * tk;
              break;
            }
            case 'opal': {
              const ph = 7 * qx + 5 * Math.sin(6 * qy) + 4 * qz;
              const fire = smooth(0.15, 0.85, Math.sin(4.2 * fq * qx + 2 * Math.sin(3.4 * qz)) * Math.sin(3.8 * fq * qy + 2 * Math.sin(2.6 * qx)));
              const fk = 0.4 * fire * tk;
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
              const kk = 1 + 0.12 * cl * tk;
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
            case 'tortoise': {
              // dark mottled amber: the ball colour sinks into brown, with warm flecks
              const m1 = fbm(qx * 2.6 + 3, qy * 2.6, qz * 2.6);
              const m2 = fbm(qx * 6 * fq, qy * 6 * fq + 9, qz * 6 * fq);
              const dark = smooth(0.38, 0.7, m1) * 0.62 * tk;
              cr += (cr * 0.42 + 22 - cr) * dark;
              cg += (cg * 0.3 + 10 - cg) * dark;
              cb += (cb * 0.18 + 4 - cb) * dark;
              const fl = smooth(0.6, 0.72, m2) * 0.5 * tk;
              cr += (226 - cr) * fl;
              cg += (148 - cg) * fl;
              cb += (52 - cb) * fl;
              hr -= 4 * tk;
              hg -= 10 * tk * m1;
              hb -= 22 * tk * m1;
              break;
            }
            case 'ice': {
              // fine facets: each cell a flat tone, with a few glinting cells
              const c0 = cell(qx * 7 * fq, qy * 7 * fq, qz * 7 * fq);
              const t = (c0.h - 0.5) * 2;
              cr += 22 * t * tk;
              cg += 26 * t * tk;
              cb += 34 * t * tk;
              const glint = c0.h > 0.93 ? 0.55 * tk : 0;
              cr += (255 - cr) * glint;
              cg += (255 - cg) * glint;
              cb += (255 - cb) * glint;
              hr += (6 * t - 6) * tk;
              hg += (6 * t - 2) * tk;
              hb += 6 * tk;
              break;
            }
            case 'speckle': {
              // terrazzo: coloured chips on colour and white alike
              const c0 = cell(qx * 8 * fq, qy * 8 * fq, qz * 8 * fq);
              const chip = 1 - smooth(0.2, 0.28, c0.d);
              if (chip > 0 && c0.h > 0.45) {
                const k2 = chip * tk;
                const pick = c0.h;
                const [sr, sg, sb] = pick > 0.85 ? [30, 28, 34] : pick > 0.7 ? [248, 240, 222] : pick > 0.58 ? [196, 120, 70] : [120, 150, 160];
                cr += (sr - cr) * k2 * 0.85;
                cg += (sg - cg) * k2 * 0.85;
                cb += (sb - cb) * k2 * 0.85;
                hr += (sr - hr) * k2 * 0.6;
                hg += (sg - hg) * k2 * 0.6;
                hb += (sb - hb) * k2 * 0.6;
              }
              break;
            }
            case 'nebula': {
              const cl = fbm(qx * 2.2 + qy * 0.8, qy * 2.2, qz * 2.2 + 5);
              const bandv = Math.sin(5 * qx + 3 * qz + 4 * (cl - 0.5));
              const k2 = smooth(-0.2, 0.9, bandv) * 0.45 * tk;
              cr += (cr * 0.55 + 120 * cl - cr) * k2;
              cg += (cg * 0.45 + 60 * cl - cg) * k2;
              cb += (cb * 0.6 + 170 * cl - cb) * k2;
              const star = hash3(Math.floor(qx * 40), Math.floor(qy * 40), Math.floor(qz * 40));
              if (star > 0.985) {
                cr = 255;
                cg = 250;
                cb = 240;
              }
              break;
            }
            case 'abalone': {
              const sw = 9 * fq * (qx * 0.6 + qy * 0.8) + 3 * Math.sin(4 * qz + 2 * qx) + 2 * fbm(qx * 3, qy * 3, qz * 3);
              const band = 0.5 + 0.5 * Math.sin(sw);
              const ph = sw * 0.7;
              const ra = 128 + 127 * Math.sin(ph);
              const ga = 128 + 127 * Math.sin(ph + 2.1);
              const ba = 128 + 127 * Math.sin(ph + 4.2);
              const k2 = (0.25 + 0.35 * band) * tk;
              cr += (ra - cr) * k2;
              cg += (ga - cg) * k2;
              cb += (ba - cb) * k2;
              hr += (ra - hr) * k2 * 0.3;
              hg += (ga - hg) * k2 * 0.3;
              hb += (ba - hb) * k2 * 0.3;
              break;
            }
            case 'granite': {
              const g1 = fbm(qx * 9 * fq, qy * 9 * fq, qz * 9 * fq) - 0.5;
              const g2 = hash3(Math.floor(qx * 60), Math.floor(qy * 60), Math.floor(qz * 60)) - 0.5;
              const k2 = 1 + (0.22 * g1 + 0.1 * g2) * tk;
              cr *= k2;
              cg *= k2;
              cb *= k2;
              hr += (-10 + 26 * g1 + 14 * g2) * tk;
              hg += (-8 + 26 * g1 + 14 * g2) * tk;
              hb += (-10 + 26 * g1 + 14 * g2) * tk;
              break;
            }
            case 'etch': {
              // etched frost: a fine, pale, cool grain over colour and white
              const g1 = hash3(Math.floor(qx * 70), Math.floor(qy * 70), Math.floor(qz * 70));
              const g2 = fbm(qx * 5, qy * 5, qz * 5);
              const k2 = (0.1 + 0.1 * g1 + 0.08 * g2) * tk;
              cr += (236 - cr) * k2;
              cg += (244 - cg) * k2;
              cb += (255 - cb) * k2;
              hr -= 10 * g1 * tk;
              hg -= 6 * g1 * tk;
              break;
            }
            case 'goldleaf': {
              const c0 = cell(qx * 6 * fq, qy * 6 * fq, qz * 6 * fq);
              const flake = (1 - smooth(0.16, 0.3, c0.d + 0.08 * Math.sin(c0.h * 40 + qx * 9))) * (c0.h > 0.35 ? 1 : 0);
              const k2 = flake * 0.9 * tk;
              const gl = 0.8 + 0.4 * c0.h;
              hr += (226 * gl - hr) * k2;
              hg += (176 * gl - hg) * k2;
              hb += (78 * gl - hb) * k2;
              break;
            }
            case 'galaxy': {
              // deep space: the body sinks toward ink, spiral arms in its own hue, and star dust
              const cl = fbm(qx * 2.4 + qy * 0.7, qy * 2.4, qz * 2.4 + 3);
              const arm = smooth(-0.3, 0.9, Math.sin(3 * Math.atan2(qz, qx) + 6 * qy + 7 * (cl - 0.5)));
              const dkn = 0.3 * tk;
              cr -= cr * dkn;
              cg -= cg * dkn;
              cb -= cb * dkn;
              const k2 = arm * 0.8 * tk;
              cr += (cr * 0.6 + 70 * cl + 20 - cr) * k2;
              cg += (cg * 0.5 + 40 * cl + 10 - cg) * k2;
              cb += (cb * 0.7 + 150 * cl + 20 - cb) * k2;
              const gs = small ? 22 : 44;
              const gt = small ? 0.93 : 0.972;
              const star = hash3(Math.floor(qx * gs), Math.floor(qy * gs), Math.floor(qz * gs));
              if (star > gt) {
                const st = (0.6 + 0.4 * ((star - gt) / (1 - gt))) * Math.min(1, tk * 1.4);
                cr += (255 - cr) * st;
                cg += (250 - cg) * st;
                cb += (240 - cb) * st;
              }
              hr -= 7 * cl * tk;
              hg -= 9 * cl * tk;
              hb += 2 * tk;
              break;
            }
            case 'hex': {
              // football panels: 12 pentagons and 20 hexagons, seams between them
              const C = hexCentres();
              let d1 = -2,
                d2 = -2,
                b1 = 0;
              for (let k = 0; k < 32; k++) {
                const d = C[k * 3] * qx + C[k * 3 + 1] * qy + C[k * 3 + 2] * qz;
                if (d > d1) {
                  d2 = d1;
                  d1 = d;
                  b1 = k;
                } else if (d > d2) d2 = d;
              }
              const seam = 1 - smooth(0.006, 0.03 + 0.02 * (1 - det), d1 - d2);
              if (b1 < 12) {
                cr -= cr * 0.3 * tk;
                cg -= cg * 0.3 * tk;
                cb -= cb * 0.3 * tk;
                hr -= 24 * tk;
                hg -= 24 * tk;
                hb -= 20 * tk;
              } else {
                cr += (255 - cr) * 0.07 * tk;
                cg += (255 - cg) * 0.07 * tk;
                cb += (255 - cb) * 0.07 * tk;
              }
              const sk = seam * (small ? 0.78 : 0.62) * tk;
              cr -= cr * sk;
              cg -= cg * sk;
              cb -= cb * sk;
              hr -= (hr - 120) * seam * 0.5 * tk;
              hg -= (hg - 120) * seam * 0.5 * tk;
              hb -= (hb - 124) * seam * 0.5 * tk;
              break;
            }
            case 'pinline': {
              // fine meridian pinstripes: 24 hair lines running pole to pole
              // (12 lines at match size, 24 up close: hair lines would be sub-pixel on a 30 px ball)
              const ln = 1 - smooth(0.03, small ? 0.34 : 0.12 + 0.08 * (1 - det), Math.abs(Math.sin((small ? 6 : 12) * Math.atan2(qz, qx))));
              const dark = cr * 0.3 + cg * 0.59 + cb * 0.11 > 110;
              const tr = dark ? 14 : 255;
              const lk = ln * (small ? 0.66 : 0.5) * tk;
              cr += (tr - cr) * lk;
              cg += (tr - cg) * lk;
              cb += (tr - cb) * lk;
              hr -= 30 * ln * tk;
              hg -= 28 * ln * tk;
              hb -= 22 * ln * tk;
              break;
            }
            case 'split': {
              // two-tone: a tilted plane splits a lit half from a deep half, with a bright seam
              const d = qy * 0.9 + qx * 0.35 + qz * 0.2;
              const sd = smooth(-0.02, 0.02, d) * 2 - 1;
              const up = Math.max(0, sd) * (small ? 0.4 : 0.34) * tk;
              const dn = Math.max(0, -sd) * (small ? 0.5 : 0.4) * tk;
              cr += (255 - cr) * up - cr * dn;
              cg += (255 - cg) * up - cg * dn;
              cb += (255 - cb) * up - cb * dn;
              const seam = (1 - smooth(0.012, 0.05, Math.abs(d))) * 0.55 * tk;
              cr += (255 - cr) * seam;
              cg += (250 - cg) * seam;
              cb += (240 - cb) * seam;
              hr -= Math.max(0, -sd) * 20 * tk;
              hg -= Math.max(0, -sd) * 18 * tk;
              hb -= Math.max(0, -sd) * 14 * tk;
              break;
            }
            case 'glow': {
              // neon: a halo ring around each number disc, in the set's edge colour
              const ac = n >= 9 ? qx : qz;
              const a = ac < 0 ? -ac : ac;
              const ring = smooth(0.62, 0.88, a) * (1 - smooth(0.89, 0.94, a));
              const g0 = this.edgeC ?? [90, 255, 230];
              const gk = ring * 0.85 * tk;
              cr += (g0[0] - cr) * gk;
              cg += (g0[1] - cg) * gk;
              cb += (g0[2] - cb) * gk;
              const gl = Math.max(0, 1 - Math.abs(a - 0.9) / 0.05) * 0.5 * tk;
              cr += (255 - cr) * gl;
              cg += (255 - cg) * gl;
              cb += (255 - cb) * gl;
              break;
            }
            case 'checker': {
              // checkerboard cells: 12 around, 6 pole to pole
              const th = Math.atan2(qz, qx);
              // (8 x 4 cells at match size so each one is a few pixels wide, 12 x 6 up close)
              const nA = small ? 8 : 12;
              const nP = small ? 4 : 6;
              const par = (Math.floor((th / (2 * Math.PI)) * nA + nA / 2) + Math.floor((Math.asin(qy) / Math.PI) * nP + nP / 2)) & 1;
              if (par) {
                const dk = (small ? 0.36 : 0.26) * tk;
                cr -= cr * dk;
                cg -= cg * dk;
                cb -= cb * dk;
                hr -= 16 * tk;
                hg -= 16 * tk;
                hb -= 14 * tk;
              } else {
                const lt = (small ? 0.2 : 0.14) * tk;
                cr += (255 - cr) * lt;
                cg += (255 - cg) * lt;
                cb += (255 - cb) * lt;
              }
              break;
            }
            case 'carrara': {
              // polished stone: soft cloud, then a broad and a hair vein
              const w1 = fbm(qx * 1.9, qy * 1.9 + 4, qz * 1.9);
              const v1 = Math.sin(5.2 * fq * qx + 6 * w1 + 2 * qz);
              const v2 = Math.sin(11 * fq * qy + 9 * w1 - 3 * qx);
              // (veins are widened at match size: a 0.1 unit hair vein is under a pixel on a 30 px ball)
              const vein = Math.min(1, Math.exp(-(v1 * v1) / (small ? 0.035 : 0.012)) + 0.55 * Math.exp(-(v2 * v2) / (small ? 0.016 : 0.006)));
              const cloud = smooth(0.4, 0.75, w1) * 0.22 * tk;
              cr += (255 - cr) * (cloud + vein * 0.5 * tk);
              cg += (255 - cg) * (cloud + vein * 0.5 * tk);
              cb += (255 - cb) * (cloud + vein * 0.5 * tk);
              hr -= (hr - 96) * vein * 0.5 * tk;
              hg -= (hg - 100) * vein * 0.5 * tk;
              hb -= (hb - 108) * vein * 0.5 * tk;
              break;
            }
            case 'swirl': {
              // twisted ribbons spiralling around the ball
              const rb = smooth(0.1, 0.5, Math.sin(3 * Math.atan2(qz, qx) + 5 * Math.asin(qy)));
              const sw = small ? 0.52 : 0.4;
              cr += (255 - cr) * sw * rb * tk - cr * 0.12 * (1 - rb) * tk;
              cg += (255 - cg) * sw * rb * tk - cg * 0.12 * (1 - rb) * tk;
              cb += (255 - cb) * sw * rb * tk - cb * 0.12 * (1 - rb) * tk;
              hr += (br - hr) * 0.16 * rb * tk;
              hg += (bg - hg) * 0.16 * rb * tk;
              hb += (bb - hb) * 0.16 * rb * tk;
              break;
            }
            case 'weave': {
              // carbon twill: a diagonal over-under of small cells
              // (16 x 8 cells at match size, 32 x 16 up close)
              const nW = small ? 16 : 32;
              const i = Math.floor((Math.atan2(qz, qx) / (2 * Math.PI)) * nW + nW / 2);
              const j = Math.floor((Math.asin(qy) / Math.PI) * (nW / 2) + nW / 4);
              const t = (i + j) & 3;
              const v = t < 2 ? 1 : -1;
              const rr = ((i * 3 + j * 5) & 1 ? 0.04 : 0) + (small ? 0.2 : 0.12);
              cr += v > 0 ? (255 - cr) * rr * tk : -cr * rr * 1.4 * tk;
              cg += v > 0 ? (255 - cg) * rr * tk : -cg * rr * 1.4 * tk;
              cb += v > 0 ? (255 - cb) * rr * tk : -cb * rr * 1.4 * tk;
              hr -= (v > 0 ? 3 : 15) * tk;
              hg -= (v > 0 ? 3 : 15) * tk;
              hb -= (v > 0 ? 2 : 12) * tk;
              break;
            }
            case 'camo': {
              // tonal camouflage: three big blotches of the ball's own colour
              const m1 = fbm(qx * 2.3, qy * 2.3, qz * 2.3);
              const m2 = fbm(qx * 2.3 + 9, qy * 2.3 + 4, qz * 2.3 + 1);
              const dk = smooth(0.52, 0.6, m1) * (small ? 0.56 : 0.42) * tk;
              const lt = smooth(0.56, 0.64, m2) * (1 - dk) * (small ? 0.4 : 0.3) * tk;
              cr += (cr * 0.45 + 130 - cr) * lt - cr * dk;
              cg += (cg * 0.45 + 125 - cg) * lt - cg * dk;
              cb += (cb * 0.35 + 90 - cb) * lt - cb * dk;
              hr -= 52 * dk;
              hg -= 48 * dk;
              hb -= 66 * dk;
              break;
            }
            case 'halftone': {
              // halftone dot grid, evenly spaced around the ball
              // (7 rings of fatter dots at match size, 10 rings up close)
              const rows = small ? 7 : 10;
              const ph = (Math.asin(qy) / Math.PI) * rows + rows / 2;
              const j = Math.floor(ph);
              const cols = Math.max(4, Math.round((small ? 13 : 22) * Math.cos(((j + 0.5 - rows / 2) / rows) * Math.PI)));
              const u = ((Math.atan2(qz, qx) / (2 * Math.PI) + 0.5) * cols + (j & 1) * 0.5) % 1;
              const dd = Math.hypot(u - 0.5, (ph - j - 0.5) * 0.9);
              const dot = 1 - smooth(small ? 0.3 : 0.22, small ? 0.4 : 0.32, dd);
              const hk = small ? 0.44 : 0.32;
              cr += (255 - cr) * hk * dot * tk;
              cg += (255 - cg) * hk * dot * tk;
              cb += (255 - cb) * hk * dot * tk;
              hr -= 15 * dot * tk;
              hg -= 14 * dot * tk;
              hb -= 8 * dot * tk;
              break;
            }
            case 'plaid': {
              // tartan: soft wide ribbons both ways, crossing darker, with a hair line down each
              const th = Math.atan2(qz, qx);
              const ph = Math.asin(qy);
              // (3 x 4 ribbons at match size, 5 x 7 up close)
              const sa = Math.sin((small ? 3 : 5) * th);
              const sb = Math.sin((small ? 4 : 7) * ph);
              const ra = smooth(0.35, 0.8, sa);
              const rb2 = smooth(0.35, 0.8, sb);
              const dk = (ra * 0.2 + rb2 * 0.2 + ra * rb2 * 0.2) * (small ? 2.4 : 1) * tk;
              cr -= cr * dk;
              cg -= cg * dk;
              cb -= cb * dk;
              const hl = Math.max(1 - smooth(0.02, 0.08, Math.abs(sa)), 1 - smooth(0.02, 0.08, Math.abs(sb))) * (small ? 0.55 : 0.4) * tk;
              cr += (255 - cr) * hl;
              cg += (255 - cg) * hl;
              cb += (255 - cb) * hl;
              hr -= 28 * (ra * 0.5 + rb2 * 0.5) * tk;
              hg -= 26 * (ra * 0.5 + rb2 * 0.5) * tk;
              hb -= 20 * (ra * 0.5 + rb2 * 0.5) * tk;
              break;
            }
            case 'stained': {
              // leadlight: jewel-tone panes (each its own brightness and a touch of hue) between dark lead lines
              const cs = small ? 2.1 : 2.8;
              const c2 = cell2(qx * cs + 3, qy * cs + 1, qz * cs + 7);
              const lead = 1 - smooth(small ? 0.07 : 0.05, small ? 0.2 : 0.14, c2.d2 - c2.d1);
              const pane = 0.84 + 0.4 * c2.h;
              const hue = (c2.h - 0.5) * 36 * tk;
              cr = cr * (1 + (pane - 1) * tk) + hue;
              cg = cg * (1 + (pane - 1) * tk) - hue * 0.4;
              cb = cb * (1 + (pane - 1) * tk) - hue;
              const lk = lead * 0.88 * tk;
              cr += (28 - cr) * lk;
              cg += (26 - cg) * lk;
              cb += (36 - cb) * lk;
              // white caps keep their pane tint faint, but the lead runs straight through them
              hr += (c2.h - 0.5) * 10 * tk;
              hb += (0.5 - c2.h) * 10 * tk;
              const hl = lead * 0.5 * tk;
              hr += (70 - hr) * hl;
              hg += (68 - hg) * hl;
              hb += (82 - hb) * hl;
              break;
            }
            case 'magma': {
              // cooled basalt crust split by glowing cracks (hot orange with a yellow core)
              const cs = small ? 1.9 : 2.5;
              const c2 = cell2(qx * cs + 5, qy * cs + 2, qz * cs + 9);
              const e = c2.d2 - c2.d1;
              const crack = 1 - smooth(small ? 0.035 : 0.03, small ? 0.12 : 0.07, e);
              const core = 1 - smooth(0, small ? 0.08 : 0.05, e);
              const crust = 0.56 + 0.1 * c2.h;
              const dk = (1 - crust) * tk * (small ? 0.8 : 1);
              cr -= cr * dk;
              cg -= cg * dk;
              cb -= cb * dk;
              const gl = crack * (small ? 0.76 : 0.84) * tk;
              cr += (255 - cr) * gl;
              cg += (112 + 110 * core - cg) * gl;
              cb += (28 + 60 * core - cb) * gl;
              const hk = crack * 0.7 * tk;
              hr += (255 - hr) * hk;
              hg += (150 + 70 * core - hg) * hk;
              hb += (60 + 40 * core - hb) * hk;
              break;
            }
            case 'zigzag': {
              // bold chevron bands wrapped around the ball: light and plain, with a dark edge line
              const th = Math.atan2(qz, qx);
              const ph = Math.asin(qy);
              const nz = small ? 5 : 6;
              const tri = Math.abs(((th / (2 * Math.PI)) * nz + nz) % 1 - 0.5) * 2; // 0..1 triangle wave
              const w = ph * (small ? 2.2 : 3.2) + tri * (small ? 0.7 : 0.9);
              const fr2 = w - Math.floor(w);
              const lightBand = fr2 < 0.5 ? 1 : 0;
              const edge = Math.max(1 - smooth(0.02, small ? 0.1 : 0.07, fr2), 1 - smooth(0.02, small ? 0.1 : 0.07, Math.abs(fr2 - 0.5)));
              const lk = lightBand * (small ? 0.46 : 0.4) * tk;
              cr += (255 - cr) * lk;
              cg += (255 - cg) * lk;
              cb += (255 - cb) * lk;
              const ek = edge * 0.34 * tk;
              cr -= cr * ek;
              cg -= cg * ek;
              cb -= cb * ek;
              hr -= lightBand ? 0 : 18 * tk;
              hg -= lightBand ? 0 : 16 * tk;
              hb -= lightBand ? 0 : 12 * tk;
              break;
            }
            case 'tessera': {
              // mosaic tiles in a ring-and-row grid: each tile its own brightness, light grout between
              const nU = small ? 12 : 18;
              const nV = small ? 6 : 9;
              const uu = (Math.atan2(qz, qx) / (2 * Math.PI) + 0.5) * nU;
              const vv = (Math.asin(qy) / Math.PI + 0.5) * nV;
              const iu = Math.floor(uu);
              const iv = Math.floor(vv);
              const fu = uu - iu;
              const fv = vv - iv;
              const gx = Math.min(fu, 1 - fu);
              const gy = Math.min(fv, 1 - fv);
              const grout = 1 - smooth(small ? 0.05 : 0.04, small ? 0.16 : 0.11, Math.min(gx, gy * 1.5));
              const tile = hash3(iu, iv, 5);
              const tv = 1 + (tile - 0.5) * 0.5 * tk;
              cr *= tv;
              cg *= tv;
              cb *= tv;
              const gk = grout * 0.82 * tk;
              cr += (236 - cr) * gk;
              cg += (232 - cg) * gk;
              cb += (222 - cb) * gk;
              hr -= (hr - 206) * grout * 0.5 * tk;
              hg -= (hg - 202) * grout * 0.5 * tk;
              hb -= (hb - 192) * grout * 0.5 * tk;
              break;
            }
            case 'terrazzo': {
              // poured stone: chips of cream, deep and bright aggregate scattered through the body
              const cs = small ? 3.1 : 4.2;
              const c1 = cell(qx * cs + 4, qy * cs + 9, qz * cs + 1);
              const rad = (0.2 + 0.15 * c1.h) * (small ? 1.15 : 1);
              const chip = 1 - smooth(rad - 0.05, rad, c1.d);
              const ck = chip * (small ? 0.8 : 0.9) * tk;
              if (c1.h < 0.4) {
                cr += (255 - cr) * ck * 0.7;
                cg += (246 - cg) * ck * 0.7;
                cb += (228 - cb) * ck * 0.7;
              } else if (c1.h < 0.75) {
                cr -= cr * ck * 0.55;
                cg -= cg * ck * 0.55;
                cb -= cb * ck * 0.5;
              } else {
                cr += (cr * 0.5 + 150 - cr) * ck;
                cg += (cg * 0.5 + 120 - cg) * ck;
                cb += (cb * 0.5 + 80 - cb) * ck;
              }
              hr -= 34 * chip * tk;
              hg -= 34 * chip * tk;
              hb -= 30 * chip * tk;
              break;
            }
            case 'topo': {
              // contour map: closed height lines wander across the ball, every fifth one heavier
              const e = fbm(qx * 1.7 + 3, qy * 1.7 + 1, qz * 1.7 + 6) * (small ? 9 : 14);
              const fr = Math.abs(e - Math.round(e));
              const heavy = Math.round(e) % 5 === 0 ? 1.5 : 1;
              const ln = (1 - smooth(0.05 * heavy, (small ? 0.24 : 0.15) * heavy, fr)) * tk;
              cr -= cr * 0.5 * ln;
              cg -= cg * 0.5 * ln;
              cb -= cb * 0.45 * ln;
              hr -= 52 * ln;
              hg -= 46 * ln;
              hb -= 40 * ln;
              break;
            }
            case 'vinyl': {
              // pressed record: fine concentric grooves around each number disc, a bright ring at the label edge
              const ac = n >= 9 ? qx : qz;
              const a = ac < 0 ? -ac : ac;
              const ph = Math.acos(Math.min(1, a));
              const g = 0.5 + 0.5 * Math.sin(ph * (small ? 26 : 46));
              const outside = smooth(0.1, 0.4, ph);
              const gk = (small ? 0.34 : 0.26) * outside * tk;
              cr -= cr * gk * g;
              cg -= cg * gk * g;
              cb -= cb * gk * g;
              cr += (255 - cr) * 0.1 * (1 - g) * outside * tk;
              cg += (255 - cg) * 0.1 * (1 - g) * outside * tk;
              cb += (255 - cb) * 0.1 * (1 - g) * outside * tk;
              const lab = Math.max(0, 1 - Math.abs(a - 0.93) / 0.035) * tk;
              const e0 = this.edgeC ?? [255, 214, 120];
              cr += (e0[0] - cr) * lab * 0.9;
              cg += (e0[1] - cg) * lab * 0.9;
              cb += (e0[2] - cb) * lab * 0.9;
              hr -= 10 * g * outside * tk;
              hg -= 10 * g * outside * tk;
              hb -= 9 * g * outside * tk;
              break;
            }
            case 'lattice': {
              // quilted diamonds: gold lines on the bias, a stud at every crossing, a soft puff in each diamond
              const nU = small ? 8 : 12;
              const uu = (Math.atan2(qz, qx) / (2 * Math.PI) + 0.5) * nU;
              const vv = (Math.asin(qy) / Math.PI + 0.5) * (nU / 2);
              const f1 = ((uu + vv) % 1 + 1) % 1;
              const f2 = ((uu - vv) % 1 + 1) % 1;
              const d1 = Math.min(f1, 1 - f1);
              const d2 = Math.min(f2, 1 - f2);
              const lw = small ? 0.13 : 0.075;
              const line = 1 - smooth(lw * 0.45, lw, Math.min(d1, d2));
              const stud = 1 - smooth(small ? 0.1 : 0.07, small ? 0.17 : 0.12, Math.hypot(d1, d2));
              const puff = 0.88 + 0.24 * Math.min(d1, d2) * 2;
              const g0 = this.edgeC ?? [230, 190, 90];
              const lk = Math.min(1, line + stud * 0.6) * 0.85 * tk;
              cr = cr * (1 + (puff - 1) * tk) + (g0[0] - cr) * lk;
              cg = cg * (1 + (puff - 1) * tk) + (g0[1] - cg) * lk;
              cb = cb * (1 + (puff - 1) * tk) + (g0[2] - cb) * lk;
              hr += (Math.min(255, g0[0] + 18) - hr) * line * 0.5 * tk;
              hg += (Math.min(255, g0[1] + 40) - hg) * line * 0.5 * tk;
              hb += (g0[2] + 80 - hb) * line * 0.5 * tk;
              break;
            }
            case 'aurora': {
              // northern lights: wavy curtains of teal, violet and rose glow drifting over the body colour
              const th = Math.atan2(qz, qx);
              const w = qy * 2.4 + 0.4 * Math.sin(3 * th + 2 * qz) + 0.25 * Math.sin(5 * qx - 2 * qy);
              const band = smooth(0.15, 0.95, Math.sin(w * (small ? 4 : 5.5)));
              const t = 0.5 + 0.5 * Math.sin(w * 2.2 + 1);
              const tr = 60 + 140 * t;
              const tg = 255 - 140 * t;
              const tb = 205 + 50 * t;
              const ak = band * (small ? 0.46 : 0.38) * tk;
              cr += (tr - cr) * ak;
              cg += (tg - cg) * ak;
              cb += (tb - cb) * ak;
              hr += (tr - hr) * band * 0.1 * tk;
              hg += (tg - hg) * band * 0.1 * tk;
              hb += (tb - hb) * band * 0.1 * tk;
              break;
            }
            case 'kintsugi': {
              // gold-mended porcelain: a few cracks (cell edges, masked by noise so only some run) filled with gold
              const cs = small ? 1.8 : 2.3;
              const c2 = cell2(qx * cs + 2, qy * cs + 5, qz * cs + 8);
              const lw = small ? 0.13 : 0.085;
              const mask = smooth(0.5, 0.6, noise3(qx * 2.1 + 7, qy * 2.1 + 3, qz * 2.1 + 1));
              const ln = (1 - smooth(lw * 0.45, lw, c2.d2 - c2.d1)) * mask * tk;
              const core = (1 - smooth(0, lw * 0.4, c2.d2 - c2.d1)) * mask * tk;
              const g0 = this.edgeC ?? [236, 190, 84];
              const dk = Math.max(0, (1 - smooth(lw, lw * 2, c2.d2 - c2.d1)) * mask * tk - ln) * 0.45;
              cr -= cr * dk;
              cg -= cg * dk;
              cb -= cb * dk;
              cr += (g0[0] - cr) * ln * 0.95 + (255 - g0[0]) * core * 0.35;
              cg += (g0[1] - cg) * ln * 0.95 + (245 - g0[1]) * core * 0.35;
              cb += (g0[2] - cb) * ln * 0.95 + (200 - g0[2]) * core * 0.35;
              hr += (g0[0] - hr) * ln * 0.75;
              hg += (g0[1] - hg) * ln * 0.75;
              hb += (g0[2] - hb) * ln * 0.75;
              break;
            }
            case 'nacre': {
              // mother of pearl: overlapping platelets, each catching a different pastel hue that drifts over the ball
              const c0 = cell(qx * (small ? 6 : 9) + 1, qy * (small ? 6 : 9) + 4, qz * (small ? 6 : 9) + 2);
              const ph = c0.h * 6.283 + 4 * qy + 3 * qx;
              const ra = 165 + 90 * Math.sin(ph);
              const ga = 165 + 90 * Math.sin(ph + 2.1);
              const ba = 170 + 85 * Math.sin(ph + 4.2);
              const k2 = (0.2 + 0.12 * c0.h) * tk;
              cr += (ra - cr) * k2;
              cg += (ga - cg) * k2;
              cb += (ba - cb) * k2;
              hr += (ra - hr) * k2 * 0.7;
              hg += (ga - hg) * k2 * 0.7;
              hb += (ba - hb) * k2 * 0.7;
              const glint = c0.h > 0.82 && c0.d < 0.14 ? 0.35 * tk : 0;
              cr += (255 - cr) * glint;
              cg += (255 - cg) * glint;
              cb += (255 - cb) * glint;
              break;
            }
            case 'smoke': {
              // drifting smoke: thin bright wisps (ridges of a warped noise field) over a body deepened between them
              const wx = fbm(qx * 2.1 + 3, qy * 2.1, qz * 2.1 + 1);
              const rv = fbm(qx * 2.4 + wx * 2.4, qy * 2.4 + 5, qz * 2.4 - wx * 1.6);
              const ridge = 1 - Math.abs(2 * rv - 1);
              const wisp = ridge ** (small ? 5 : 7) * tk;
              cr = cr * (1 - 0.2 * (1 - ridge) * tk);
              cg = cg * (1 - 0.2 * (1 - ridge) * tk);
              cb = cb * (1 - 0.2 * (1 - ridge) * tk);
              cr += (cr * 0.5 + 125 - cr) * wisp * 0.6;
              cg += (cg * 0.5 + 125 - cg) * wisp * 0.6;
              cb += (cb * 0.5 + 130 - cb) * wisp * 0.6;
              hr -= 34 * wisp;
              hg -= 32 * wisp;
              hb -= 26 * wisp;
              break;
            }
            case 'chrome': {
              // turned metal: fine lathe lines around the number axis, a richer anodised colour, and two polished chrome rings
              const ac = n >= 9 ? qx : qz;
              const ph = Math.acos(Math.min(1, ac < 0 ? -ac : ac));
              const lth = Math.sin(ph * (small ? 38 : 70));
              const l0 = cr * 0.3 + cg * 0.59 + cb * 0.11;
              cr = (l0 + (cr - l0) * 1.12) * (1 + 0.06 * lth * tk);
              cg = (l0 + (cg - l0) * 1.12) * (1 + 0.06 * lth * tk);
              cb = (l0 + (cb - l0) * 1.12) * (1 + 0.06 * lth * tk);
              const w = small ? 0.075 : 0.05;
              const ring = Math.max(1 - smooth(w * 0.5, w, Math.abs(ph - 0.72)), 1 - smooth(w * 0.5, w, Math.abs(ph - 1.2))) * tk;
              const g0 = this.edgeC ?? [214, 222, 234];
              const sh = 0.75 + 0.35 * Math.sin(ph * 40);
              cr += (g0[0] * sh - cr) * ring;
              cg += (g0[1] * sh - cg) * ring;
              cb += (g0[2] * sh - cb) * ring;
              hr += (g0[0] - hr) * ring * 0.8;
              hg += (g0[1] - hg) * ring * 0.8;
              hb += (g0[2] - hb) * ring * 0.8;
              break;
            }
            case 'geode': {
              // cut geode: agate bands ringing a few centres, a dark rind where the cells meet, sparkling crystal at each heart
              const cs = small ? 0.95 : 1.15;
              const c2 = cell2(qx * cs + 6, qy * cs + 2, qz * cs + 4);
              const band = Math.sin(c2.d1 * (small ? 17 : 24) + c2.h * 6);
              const core = 1 - smooth(0.18, 0.3, c2.d1);
              const rind = (1 - smooth(0.02, small ? 0.08 : 0.05, c2.d2 - c2.d1)) * tk;
              const kk = 1 + 0.2 * band * tk * (1 - core);
              cr *= kk;
              cg *= kk;
              cb *= kk;
              const sp = cell(qx * 22, qy * 22, qz * 22);
              const cry = core * tk * (0.45 + (sp.h > 0.75 ? 0.4 : 0));
              cr += (cr * 0.35 + 165 - cr) * cry;
              cg += (cg * 0.35 + 160 - cg) * cry;
              cb += (cb * 0.35 + 170 - cb) * cry;
              cr -= cr * rind * 0.55;
              cg -= cg * rind * 0.55;
              cb -= cb * rind * 0.5;
              hr -= 9 * (band + 1) * tk + 40 * rind;
              hg -= 9 * (band + 1) * tk + 40 * rind;
              hb -= 7 * (band + 1) * tk + 34 * rind;
              break;
            }
            case 'scale': {
              // koi scales: offset rows of rounded scales, lit toward the root and edged with a dark rim and a bright line
              const nU = small ? 11 : 17;
              const uu = (Math.atan2(qz, qx) / (2 * Math.PI) + 0.5) * nU;
              const vv = (Math.asin(qy) / Math.PI + 0.5) * nU * 0.62;
              const row = Math.floor(vv);
              const fu = ((uu + (row & 1) * 0.5) % 1 + 1) % 1 - 0.5;
              const fv = vv - row;
              const d = Math.hypot(fu, fv * 0.95);
              const d2 = Math.hypot(fu - (fu < 0 ? -0.5 : 0.5), (fv - 1) * 0.95);
              const dd = d2 < 0.62 ? d2 : d;
              const lit = 0.84 + 0.3 * Math.max(0, 1 - dd / 0.6);
              const rim = Math.max(0, 1 - Math.abs(dd - 0.56) / (small ? 0.09 : 0.06)) * tk;
              const g0 = this.edgeC;
              cr = cr * (1 + (lit - 1) * tk) * (1 - 0.45 * rim);
              cg = cg * (1 + (lit - 1) * tk) * (1 - 0.45 * rim);
              cb = cb * (1 + (lit - 1) * tk) * (1 - 0.45 * rim);
              if (g0) {
                const gl = Math.max(0, 1 - Math.abs(dd - 0.47) / 0.04) * tk * 0.6;
                cr += (g0[0] - cr) * gl;
                cg += (g0[1] - cg) * gl;
                cb += (g0[2] - cb) * gl;
              }
              hr -= 30 * rim;
              hg -= 28 * rim;
              hb -= 24 * rim;
              break;
            }
            default:
              break;
          }
          if (n === 8 && (V12_TEX.has(tex) || tex === 'tortoise' || tex === 'abalone')) {
            // the 8 ball stays clearly black under every V12 finish (and under tortoiseshell and abalone, whose flecks run bright)
            const cap = tex === 'smoke' || tex === 'nacre' ? 46 : tex === 'tortoise' || tex === 'abalone' ? 50 : 62;
            cr = Math.min(cr, cap);
            cg = Math.min(cg, cap);
            cb = Math.min(cb, cap + 4);
          }
          out[o] = clamp255(cr);
          out[o + 1] = clamp255(cg);
          out[o + 2] = clamp255(cb);
          out[o + 3] = clamp255(hr);
          out[o + 4] = clamp255(hg);
          out[o + 5] = clamp255(hb);
          o += 6;
        }
    return out;
  }

  private paint(s: Sprite): void {
    const S = this.size;
    const P = this.count;
    const px = s.px!;
    const n = s.n;
    const f = this.fin;
    const clar = this.clarity;
    const stripe = n >= 9;
    const cue = n === 0;
    const m = s.m;
    const m0 = m[0],
      m1 = m[1],
      m2 = m[2],
      m3 = m[3],
      m4 = m[4],
      m5 = m[5],
      m6 = m[6],
      m7 = m[7],
      m8 = m[8];
    const br = this.rgb[n * 3],
      bg = this.rgb[n * 3 + 1],
      bb = this.rgb[n * 3 + 2];
    const wr = this.white[0],
      wg = this.white[1],
      wb = this.white[2];
    const tex = cue || f.tex === '' || f.tex === 'sunset' ? null : (s.tex ??= this.buildTex(s));
    const res = this.texRes;
    const rh = res * 0.5;
    const glv = cue ? null : glyph(n, this.set.numerals === 'condensed' ? 'condensed' : 'sans')[this.glyphLv];
    const gw = glv ? glv.w : 0;
    const ga = glv ? glv.a : null;
    // disc edge (cos of the half-angle) and band half-width; Table Clarity widens the disc and the caps
    // at match size (detail 0) the disc is a touch wider and the numeral a touch bolder, so the number reads on a 30 px ball
    const small = this.detail < 0.5;
    const disc = clar ? 0.87 : small ? 0.885 : 0.9;
    const discR = Math.sqrt(1 - disc * disc);
    const gk = (0.5 * gw) / discR;
    const gc = 0.5 * gw - 0.5;
    const capT = clar ? 0.46 : 0.5;
    const einv = 0.62 / (S / 2);
    const edgeC = clar ? ([18, 14, 24] as const) : this.edgeC;
    const pinC = this.pinC;
    const ink = clar ? 6 : 16;
    const inkR = ink,
      inkG = ink * 0.85,
      inkB = ink * 1.35;
    const inkK = (clar ? 1.12 : 1) * (small ? 1.28 : 1);
    const cueMode = this.set.cueBall ?? 'measle';
    const spR = this.spotC[0],
      spG = this.spotC[1],
      spB = this.spotC[2];
    const glass = f.tex === 'glass';
    const resin = f.tex === 'resin';
    const lit = this.lit;
    const aux = this.aux;
    const nxA = this.nx,
      nyA = this.ny,
      nzA = this.nz,
      txA = this.tx,
      tyA = this.ty,
      pix = this.pix,
      cov = this.cov;
    for (let p = 0; p < P; p++) {
      const x = nxA[p],
        y = nyA[p],
        z = nzA[p];
      // screen -> ball frame: q = M^T n
      const qx = m0 * x + m3 * y + m6 * z;
      const qy = m1 * x + m4 * y + m7 * z;
      const qz = m2 * x + m5 * y + m8 * z;
      const tx = txA[p],
        ty = tyA[p];
      let r: number, g: number, b: number;
      let colAmt = 0;
      if (cue) {
        r = wr;
        g = wg;
        b = wb;
        let spot = 0;
        if (cueMode === 'ring') {
          const gx = m2 + m8 * tx,
            gy = m5 + m8 * ty;
          const e = einv * Math.sqrt(gx * gx + gy * gy);
          const az = qz < 0 ? -qz : qz;
          spot = 1 - smooth(0.045 - e, 0.045 + e, az);
        } else {
          // spots on the axes (measle: all six, dot: the two poles), edges antialiased
          const ax = qx < 0 ? -qx : qx,
            ay = qy < 0 ? -qy : qy,
            az = qz < 0 ? -qz : qz;
          let a: number, gx: number, gy: number;
          const th = cueMode === 'dot' ? 0.94 : 0.972;
          if (cueMode === 'dot' || (az >= ax && az >= ay)) {
            a = az;
            gx = m2 + m8 * tx;
            gy = m5 + m8 * ty;
          } else if (ax >= ay) {
            a = ax;
            gx = m0 + m6 * tx;
            gy = m3 + m6 * ty;
          } else {
            a = ay;
            gx = m1 + m7 * tx;
            gy = m4 + m7 * ty;
          }
          const e = einv * Math.sqrt(gx * gx + gy * gy);
          spot = smooth(th - e, th + e, a);
        }
        if (spot > 0) {
          r += (spR - r) * spot;
          g += (spG - g) * spot;
          b += (spB - b) * spot;
        }
      } else {
        // colour and white of this point (finish pattern from the cube map)
        let cr = br,
          cg = bg,
          cb = bb,
          hr = wr,
          hg = wg,
          hb = wb;
        if (tex) {
          const ax = qx < 0 ? -qx : qx,
            ay = qy < 0 ? -qy : qy,
            az = qz < 0 ? -qz : qz;
          let face: number, u: number, v: number;
          if (ax >= ay && ax >= az) {
            face = qx > 0 ? 0 : 1;
            u = qy / ax;
            v = qz / ax;
          } else if (ay >= az) {
            face = qy > 0 ? 2 : 3;
            u = qx / ay;
            v = qz / ay;
          } else {
            face = qz > 0 ? 4 : 5;
            u = qx / az;
            v = qy / az;
          }
          let iu = ((u + 1) * rh) | 0;
          let iv = ((v + 1) * rh) | 0;
          if (iu >= res) iu = res - 1;
          if (iv >= res) iv = res - 1;
          const o = ((face * res + iv) * res + iu) * 6;
          cr = tex[o];
          cg = tex[o + 1];
          cb = tex[o + 2];
          hr = tex[o + 3];
          hg = tex[o + 4];
          hb = tex[o + 5];
        }
        // number disc axis: ±Z on solids, ±X (on the band) on stripes
        let dq: number, gdx: number, gdy: number;
        if (stripe) {
          dq = qx;
          gdx = m0 + m6 * tx;
          gdy = m3 + m6 * ty;
        } else {
          dq = qz;
          gdx = m2 + m8 * tx;
          gdy = m5 + m8 * ty;
        }
        const adq = dq < 0 ? -dq : dq;
        const ed = einv * Math.sqrt(gdx * gdx + gdy * gdy);
        const dk = adq > disc - ed ? smooth(disc - ed, disc + ed, adq) : 0;
        r = cr;
        g = cg;
        b = cb;
        let cap = 0;
        if (stripe) {
          const az = qz < 0 ? -qz : qz;
          const gzx = m2 + m8 * tx,
            gzy = m5 + m8 * ty;
          const ez = einv * Math.sqrt(gzx * gzx + gzy * gzy);
          cap = smooth(capT - ez, capT + ez, az);
          if (cap > 0) {
            r += (hr - r) * cap;
            g += (hg - g) * cap;
            b += (hb - b) * cap;
          }
          // band edge line (set edge colour, or ink in Table Clarity), then an inner pinstripe
          if (edgeC) {
            const ew = 0.014 + (clar ? 0.012 : 0);
            const ln = 1 - smooth(ew, ew + 2 * ez, Math.abs(az - capT));
            if (ln > 0) {
              const lk = ln * (clar ? 0.95 : 0.85);
              r += (edgeC[0] - r) * lk;
              g += (edgeC[1] - g) * lk;
              b += (edgeC[2] - b) * lk;
            }
          }
          if (pinC) {
            const ln = 1 - smooth(0.008, 0.008 + 2 * ez, Math.abs(az - (capT - 0.08)));
            if (ln > 0) {
              const lk = ln * 0.8;
              r += (pinC[0] - r) * lk;
              g += (pinC[1] - g) * lk;
              b += (pinC[2] - b) * lk;
            }
          }
        }
        colAmt = 1 - cap;
        if (dk > 0) {
          // the disc is plain white whatever the finish
          r += (wr - r) * dk;
          g += (wg - g) * dk;
          b += (wb - b) * dk;
          colAmt *= 1 - dk;
          if (clar && stripe) {
            // Table Clarity: stripes carry a coloured ring around the number
            const ring = 1 - smooth(0.012, 0.012 + 2 * ed, Math.abs(adq - (disc + 0.03)));
            if (ring > 0) {
              const lk = ring * 0.9;
              r += (br * 0.55 - r) * lk;
              g += (bg * 0.55 - g) * lk;
              b += (bb * 0.55 - b) * lk;
            }
          }
          if (ga) {
            // numeral in the disc's own tangent frame (rolls and foreshortens with the ball)
            let u: number, v: number;
            if (stripe) {
              u = dq > 0 ? -qy : qy;
              v = qz;
            } else {
              u = dq > 0 ? -qx : qx;
              v = qy;
            }
            const fu = u * gk + gc;
            const fv = v * gk + gc;
            const ix = Math.floor(fu);
            const iy = Math.floor(fv);
            if (ix >= 0 && iy >= 0 && ix < gw - 1 && iy < gw - 1) {
              const fx = fu - ix;
              const fy = fv - iy;
              const o = iy * gw + ix;
              const a0 = ga[o] + (ga[o + 1] - ga[o]) * fx;
              const a1 = ga[o + gw] + (ga[o + gw + 1] - ga[o + gw]) * fx;
              let ik = (a0 + (a1 - a0) * fy) * dk * inkK;
              if (ik > 0) {
                if (ik > 1) ik = 1;
                r += (inkR - r) * ik;
                g += (inkG - g) * ik;
                b += (inkB - b) * ik;
              }
            }
          }
        } else if (clar && stripe) {
          const ring = 1 - smooth(0.012, 0.012 + 2 * ed, Math.abs(adq - (disc + 0.03)));
          if (ring > 0) {
            const lk = ring * 0.9;
            r += (br * 0.55 - r) * lk;
            g += (bg * 0.55 - g) * lk;
            b += (bb * 0.55 - b) * lk;
          }
        }
      }
      const o = p * 6;
      let Dr = lit[o],
        Dg = lit[o + 1],
        Db = lit[o + 2];
      if (glass) {
        const ax = aux[p] * colAmt * 1.15;
        Dr += ax;
        Dg += ax;
        Db += ax;
      }
      let R = r * Dr + lit[o + 3];
      let G = g * Dg + lit[o + 4];
      let B = b * Db + lit[o + 5];
      if (resin) {
        const ax = aux[p] * 0.42 * (0.25 + 0.75 * colAmt);
        R += (r * 0.55 + 70) * ax;
        G += (g * 0.35 + 22) * ax;
        B += b * 0.12 * ax;
      }
      const ri = R > 1023 ? 1023 : R | 0;
      const gi = G > 1023 ? 1023 : G | 0;
      const bi = B > 1023 ? 1023 : B | 0;
      px[pix[p]] = (cov[p] << 24) | (TONE[bi] << 16) | (TONE[gi] << 8) | TONE[ri];
    }
    s.ctx.putImageData(s.img!, 0, 0);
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

const warming = new Map<string, BallPainter>();

function newPreviewPainter(spec: BallSetSpec, opts: BallPreviewOpts): BallPainter {
  const p = new BallPainter();
  p.maxSize = 256;
  p.maxTex = 96;
  p.setSet(spec, !!opts.clarity);
  if (opts.felt) p.setFelt(opts.felt);
  return p;
}

function keepPreview(key: string, p: BallPainter): { p: BallPainter; poses: string[] } {
  const e = { p, poses: new Array<string>(16).fill('') };
  previewPainters.set(key, e);
  if (previewPainters.size > 16) previewPainters.delete(previewPainters.keys().next().value as string);
  return e;
}

/**
 * Bake what drawBallPreview(ctx, set, n, ..., r, ...) needs (painter, lighting, cube map) in time slices, so a big
 * preview never freezes a frame. Call once per frame until it returns true; the matching draw is then one paint.
 * `scale` is the canvas transform scale (device pixels per CSS pixel).
 */
export function warmBallPreview(set: Item | BallSetSpec | null | undefined, n: number, r: number, scale: number, opts: BallPreviewOpts = {}, budgetMs = 6): boolean {
  const spec = ballSpec(set);
  const S = Math.max(8, Math.min(256, Math.round(2 * r * scale)));
  const key = `${specKey(spec)}|${S}|${opts.clarity ? 1 : 0}|${opts.felt ?? ''}`;
  const hit = previewPainters.get(key);
  if (hit) return hit.p.warmStep(S, Math.max(0, Math.min(15, n | 0)), budgetMs);
  let p = warming.get(key);
  if (!p) {
    p = newPreviewPainter(spec, opts);
    warming.set(key, p);
  }
  if (!p.warmStep(S, Math.max(0, Math.min(15, n | 0)), budgetMs)) return false;
  warming.delete(key);
  keepPreview(key, p);
  return true;
}

export interface BallPreviewOpts {
  /** Table Clarity treatment */
  clarity?: boolean;
  /** cloth colour for the bounce light and the limb reflection (default Classic Teal) */
  felt?: string;
  /** draw the contact shadow under the ball (default true) */
  shadow?: boolean;
}

/**
 * Draw one ball of any set at any size (Collection Studio, Locker, Shop cards, previews) with the same
 * renderer the match uses.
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
    const p = warming.get(key) ?? newPreviewPainter(spec, opts);
    warming.delete(key);
    p.resize(S);
    e = keepPreview(key, p);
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
    const sw = sh.width * k;
    ctx.drawImage(sh, x + e.p.shadowOff.x * k - sw / 2, y + e.p.shadowOff.y * k - sw / 2, sw, sw);
  }
  ctx.drawImage(img, x - r, y - r, d, d);
}
