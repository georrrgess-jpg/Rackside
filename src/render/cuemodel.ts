/**
 * One cue model for the whole game. The Cue Locker shows it as inline SVG and the match rasterises the
 * same markup once into a sprite, so the cue you buy is the cue you play with.
 *
 * Built like a real two-piece cue, butt end at x = 0 and tip at x = len:
 * bumper, butt cap, sleeve, trim ring, wrap, trim ring, forearm (inlays), joint collar,
 * maple shaft, ivory ferrule, leather tip with a chalked crown.
 *
 * V8: the butt takes a material treatment from the item's `mat` (maple, ash, birch, cedar, teak, walnut,
 * ebony, lacquer, metal, stone, glass) and the wrap a texture from its `grip` (nylon, linen, leather,
 * woven, rope, velvet). Items without them fall back to the material tier. Geometry never changes.
 *
 * V10 (audit-content 3.4): `shaft` (maple, carbon, stained), spliced `points` (4 or 6), `joint` collar
 * (steel, brass, ivory, black), butt `sleeve` (plain, checker, stack), grips `wrapless` and `stacked`, and
 * materials `burl`, `zebra`, `koa` and `carbon`. Absent = the V9 render.
 *
 * V12: inlay patterns harlequin, lightning, scales, ladder, orbit, barcode, pixel and helix (CUE_PATTERNS),
 * butt materials `flame` and `rosewood`, wraps `cork` and `braid`.
 */

import { CUE_EDGE } from '../game/prices';

/** every forearm inlay pattern `cueMarkup` draws (anything else falls back to the classic four-point inlay) */
export const CUE_PATTERNS = ['bands', 'rings', 'stripe', 'diamond', 'mosaic', 'circuit', 'leaf', 'chevron', 'dots', 'wave', 'crown', 'shield', 'grain', 'score', 'relay', 'pennant', 'pin', 'marquee', 'frames', 'kiln', 'rivet', 'tile', 'key', 'postcard', 'slash', 'slate', 'growth', 'crest', 'vein', 'sequence', 'deck', 'flags', 'route', 'velvet', 'deco', 'eight', 'bubbles', 'harlequin', 'lightning', 'scales', 'ladder', 'orbit', 'barcode', 'pixel', 'helix', 'rose', 'chain', 'piano', 'compass', 'sunburst', 'knot', 'feather', 'constellation', 'filigree', 'ripple', 'koi', 'fan', 'kintsugi', 'bargello', 'nova', 'mesa', 'nautilus', 'skyline'] as const;
export const V12_CUE_PATTERNS = ['harlequin', 'lightning', 'scales', 'ladder', 'orbit', 'barcode', 'pixel', 'helix'] as const;
export const V12_CUE_MATS = ['flame', 'rosewood'] as const;
export const V12_CUE_GRIPS = ['cork', 'braid'] as const;
/** V13: inlays rose, chain, piano and compass; butt material `opal`; wrap `gator` */
export const V13_CUE_PATTERNS = ['rose', 'chain', 'piano', 'compass'] as const;
export const V13_CUE_MATS = ['opal'] as const;
export const V13_CUE_GRIPS = ['gator'] as const;
/** V17: inlays sunburst, knot, feather, constellation, filigree and ripple; butt materials amber, lapis, snakewood and obsidian; wraps python and ribbed */
export const V17_CUE_PATTERNS = ['sunburst', 'knot', 'feather', 'constellation', 'filigree', 'ripple'] as const;
export const V17_CUE_MATS = ['amber', 'lapis', 'snakewood', 'obsidian'] as const;
export const V17_CUE_GRIPS = ['python', 'ribbed'] as const;
/**
 * V20: inlays koi, fan, kintsugi, bargello, nova, mesa, nautilus and skyline; butt materials malachite, damascus, birdseye
 * and meteorite; wraps shagreen, rattan and quilted. Every part is built from the cue's own colours (butt, wrap, accent,
 * accent2) and shades of them, so it reads on any colour combination (the Cue Studio offers them freely).
 */
export const V20_CUE_PATTERNS = ['koi', 'fan', 'kintsugi', 'bargello', 'nova', 'mesa', 'nautilus', 'skyline'] as const;
export const V20_CUE_MATS = ['malachite', 'damascus', 'birdseye', 'meteorite'] as const;
export const V20_CUE_GRIPS = ['shagreen', 'rattan', 'quilted'] as const;
/** inlays that get an ink underlay and bolder strokes (the V12 and V13 motifs are fine line work that vanishes at match scale) */
const INK_PATTERNS = new Set<string>([...V12_CUE_PATTERNS, ...V13_CUE_PATTERNS, ...V17_CUE_PATTERNS, ...V20_CUE_PATTERNS]);
const INK = '#07050a';
/**
 * A dark outline copy of an inlay: every shape redrawn in ink with a wider stroke, to sit under the real inlay.
 * Light-on-dark and dark-on-light inlays both gain an edge, which is what keeps them readable on a 6 px forearm.
 */
function inkUnder(deco: string): string {
  return deco.replace(/<(path|rect|circle|ellipse)\b([^>]*?)\/>/g, (_m, tag: string, attrs: string) => {
    const none = /fill="none"/.test(attrs);
    const sw = /stroke-width="([\d.]+)"/.exec(attrs);
    const w = none ? (sw ? Number(sw[1]) : 1) + 1.3 : 1;
    const keep = attrs.replace(/\s(fill|stroke|stroke-width|opacity|fill-opacity|stroke-opacity|stroke-linejoin|stroke-dasharray)="[^"]*"/g, '');
    return `<${tag}${keep} fill="${none ? 'none' : INK}" stroke="${INK}" stroke-width="${w.toFixed(2)}" stroke-opacity="${none ? '.6' : '.75'}" stroke-linejoin="round"/>`;
  });
}

export interface CueColors {
  butt: string;
  wrap: string;
  shaft: string;
  accent: string;
  accent2?: string;
  ferrule?: string;
  tip?: string;
}

/**
 * Material tier. Cheap cues are plain maple and plastic; the expensive and earned ones get figured
 * woods, pearl inlays, metal collars and, at the top, ebony gloss, gold rings and a stitched leather wrap.
 *   basic     below CUE_EDGE.standard (house cue, starter shelf)
 *   standard  from CUE_EDGE.standard
 *   premium   from CUE_EDGE.premium, or earned from a rival, technique track, ledger, drills, streak or milestone
 *   legendary from CUE_EDGE.legendary, or a cup / Club Night / Ranked title cue
 */
export type CueTier = 'basic' | 'standard' | 'premium' | 'legendary';

export function cueTier(it: { price: number; earn?: { kind: string } }): CueTier {
  if (it.earn) {
    if (['cup', 'night', 'rank', 'rivals'].includes(it.earn.kind)) return 'legendary';
    return 'premium';
  }
  if (it.price >= CUE_EDGE.legendary) return 'legendary';
  if (it.price >= CUE_EDGE.premium) return 'premium';
  if (it.price >= CUE_EDGE.standard) return 'standard';
  return 'basic';
}

/** optional material and grip (V8 cues); omitted = derived from the tier. V10 adds the generator params. */
export interface CueBuild {
  mat?: string;
  grip?: string;
  /** shaft: maple (default), carbon (dark weave + accent band at the joint), stained (colors.shaft as given) */
  shaft?: 'maple' | 'carbon' | 'stained';
  /** spliced points in the forearm: 0 (default), 4 or 6 */
  points?: number;
  /** joint collar: steel (default), brass, ivory, black */
  joint?: 'steel' | 'brass' | 'ivory' | 'black';
  /** butt sleeve: plain (default), checker, stack */
  sleeve?: 'plain' | 'checker' | 'stack';
}

/** the build fields of a catalog cue (optional V10 fields read defensively) */
export function cueBuildOf(it: { mat?: string; grip?: string; shaft?: string; points?: number; joint?: string; sleeve?: string }): CueBuild {
  const shaft = it.shaft === 'carbon' || it.shaft === 'stained' || it.shaft === 'maple' ? it.shaft : undefined;
  const joint = it.joint === 'brass' || it.joint === 'ivory' || it.joint === 'black' || it.joint === 'steel' ? it.joint : undefined;
  const sleeve = it.sleeve === 'checker' || it.sleeve === 'stack' || it.sleeve === 'plain' ? it.sleeve : undefined;
  const points = it.points === 4 || it.points === 6 ? it.points : undefined;
  return { mat: it.mat, grip: it.grip, shaft, points, joint, sleeve };
}

/** relative luminance 0..1 of a #rrggbb colour */
function lum(hex: string): number {
  const v = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return (0.2126 * ((v >> 16) & 255) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255)) / 255;
}

export interface CueGeom {
  len: number;
  /** half-thickness at the tip and at the butt end */
  tipHalf: number;
  buttHalf: number;
  /** extra vertical room around the cue (for the shadow-free viewBox) */
  pad: number;
}

/** section boundaries as fractions from the butt end (0) to the tip (1) */
export const CUE_SECTIONS = {
  bumper: 0.006,
  cap: 0.018,
  sleeve: 0.1,
  ring1: 0.108,
  wrap: 0.262,
  ring2: 0.27,
  forearm: 0.468,
  joint: 0.486,
  shaft: 0.974,
  ferrule: 0.989,
};
const F = CUE_SECTIONS;

function shadeHex(hex: string, k: number): string {
  const v = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const r = Math.max(0, Math.min(255, Math.round(((v >> 16) & 255) * k)));
  const g = Math.max(0, Math.min(255, Math.round(((v >> 8) & 255) * k)));
  const b = Math.max(0, Math.min(255, Math.round((v & 255) * k)));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Inner SVG for a cue (defs + shapes) in a box of len x (2 * (buttHalf + pad)).
 * Returns the markup and the box height.
 */
export function cueMarkup(c: CueColors, pattern: string | undefined, g: CueGeom, uid: string, tier: CueTier = 'standard', build: CueBuild = {}): { body: string; h: number; unlit: string; light: string } {
  const T = tier === 'basic' ? 0 : tier === 'standard' ? 1 : tier === 'premium' ? 2 : 3;
  const mat = build.mat ?? (T >= 3 ? 'ebony' : T === 2 ? 'walnut' : 'maple');
  const grip = build.grip ?? (T === 0 ? 'nylon' : T >= 3 ? 'leather' : 'linen');
  // V10 generator params (all optional; absent = the V9 render)
  const shaftK = build.shaft ?? 'maple';
  const pts = build.points === 4 || build.points === 6 ? build.points : 0;
  const jointK = build.joint;
  const sleeveK = build.sleeve ?? 'plain';
  const { len, tipHalf, buttHalf, pad } = g;
  const H = 2 * (buttHalf + pad);
  const y = H / 2;
  // gentle taper: fast through the shaft, slower through the butt (like a real cue)
  const half = (x: number) => {
    const t = x / len; // 0 butt .. 1 tip
    const k = t < F.joint ? (t / F.joint) * 0.35 : 0.35 + ((t - F.joint) / (1 - F.joint)) * 0.65;
    return buttHalf + (tipHalf - buttHalf) * k;
  };
  const X = (f: number) => f * len;
  const a2 = c.accent2 ?? c.accent;
  const ferr = c.ferrule ?? '#f4efe2';
  const tipC = c.tip ?? '#3f78c8';
  const id = (s: string) => `${uid}${s}`;
  // a segment between two fractions, tapered, filled with a colour or a gradient id
  const seg = (f0: number, f1: number, fill: string, extra = '') => {
    const x0 = X(f0);
    const x1 = X(f1);
    const h0 = half(x0);
    const h1 = half(x1);
    return `<path d="M${r2(x0)} ${r2(y - h0)}L${r2(x1)} ${r2(y - h1)}L${r2(x1)} ${r2(y + h1)}L${r2(x0)} ${r2(y + h0)}Z" fill="${fill}" ${extra}/>`;
  };
  const outline = () => {
    const pts: string[] = [];
    const N = 24;
    for (let i = 0; i <= N; i++) {
      const x = (i / N) * len;
      pts.push(`${r2(x)} ${r2(y - half(x))}`);
    }
    for (let i = N; i >= 0; i--) {
      const x = (i / N) * len;
      pts.push(`${r2(x)} ${r2(y + half(x))}`);
    }
    return `M${pts.join('L')}Z`;
  };
  const sil = outline();

  // ---------- forearm decoration (between ring2 and the joint)
  const fa0 = X(F.ring2) + 2;
  const fa1 = X(F.forearm) - 2;
  const fl = fa1 - fa0;
  let deco = '';
  const at = (k: number) => fa0 + k * fl;
  /** a full-height band (ring inlay) at x */
  const vband = (x: number, w: number, fill: string, op = 1) => {
    const h = half(x);
    return `<rect x="${r2(x - w / 2)}" y="${r2(y - h)}" width="${r2(w)}" height="${r2(h * 2)}" fill="${fill}"${op < 1 ? ` opacity="${op}"` : ''}/>`;
  };
  switch (pattern) {
    case 'bands':
      for (let i = 0; i < 5; i++) {
        const x = at((i + 0.5) / 5);
        const h = half(x);
        deco += `<rect x="${r2(x - 1.6)}" y="${r2(y - h)}" width="3.2" height="${r2(h * 2)}" fill="${i % 2 ? a2 : c.accent}"/><rect x="${r2(x - 2.4)}" y="${r2(y - h)}" width=".8" height="${r2(h * 2)}" fill="#000" opacity=".35"/>`;
      }
      break;
    case 'rings':
      for (const k of [0.18, 0.24, 0.76, 0.82]) {
        const x = at(k);
        const h = half(x);
        deco += `<rect x="${r2(x - 1.2)}" y="${r2(y - h)}" width="2.4" height="${r2(h * 2)}" fill="${k > 0.5 ? a2 : c.accent}"/>`;
      }
      deco += `<rect x="${r2(at(0.32))}" y="${r2(y - 0.6)}" width="${r2(fl * 0.36)}" height="1.2" fill="${c.accent}" opacity=".7"/>`;
      break;
    case 'stripe':
      deco = `<path d="M${r2(fa0)} ${r2(y - 1.1)}L${r2(fa1)} ${r2(y - 0.8)}L${r2(fa1)} ${r2(y + 0.8)}L${r2(fa0)} ${r2(y + 1.1)}Z" fill="${c.accent}"/><path d="M${r2(fa0)} ${r2(y - half(fa0) * 0.62)}L${r2(fa1)} ${r2(y - half(fa1) * 0.62)}" stroke="${a2}" stroke-width=".7" opacity=".7"/>`;
      break;
    case 'diamond':
      for (let i = 0; i < 4; i++) {
        const x = at((i + 0.5) / 4);
        const h = half(x) * 0.78;
        const w = fl / 9;
        deco += `<path d="M${r2(x - w)} ${r2(y)}L${r2(x)} ${r2(y - h)}L${r2(x + w)} ${r2(y)}L${r2(x)} ${r2(y + h)}Z" fill="${c.accent}" stroke="${shadeHex(c.accent, 0.55)}" stroke-width=".6"/><circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(h * 0.28)}" fill="${a2}"/>`;
      }
      break;
    case 'mosaic': {
      const n = 12;
      for (let i = 0; i < n; i++) {
        const x = at(i / n);
        const w = fl / n - 0.6;
        const h = half(x);
        for (const s of [-1, 1]) deco += `<rect x="${r2(x)}" y="${r2(s < 0 ? y - h + 0.6 : y + 0.3)}" width="${r2(w)}" height="${r2(h - 0.9)}" fill="${(i + (s > 0 ? 1 : 0)) % 2 ? a2 : c.accent}" opacity=".92"/>`;
      }
      break;
    }
    case 'circuit': {
      const p = [0, 0.22, 0.3, 0.55, 0.63, 0.86, 1].map((k, i) => `${r2(at(k))} ${r2(y + (i % 4 < 2 ? -1.6 : 1.6))}`);
      deco = `<path d="M${p.join('L')}" stroke="${c.accent}" stroke-width="1" fill="none"/>` + [0.3, 0.63, 0.86].map((k, i) => `<circle cx="${r2(at(k))}" cy="${r2(y + (i % 2 ? -1.6 : 1.6))}" r="1.3" fill="${a2}"/>`).join('');
      break;
    }
    case 'leaf':
      for (let i = 0; i < 4; i++) {
        const x = at((i + 0.4) / 4);
        const h = half(x);
        deco += `<ellipse cx="${r2(x)}" cy="${r2(y - h * 0.32)}" rx="${r2(fl / 14)}" ry="${r2(h * 0.3)}" transform="rotate(-22 ${r2(x)} ${r2(y - h * 0.32)})" fill="${c.accent}"/><ellipse cx="${r2(x + fl / 16)}" cy="${r2(y + h * 0.32)}" rx="${r2(fl / 15)}" ry="${r2(h * 0.27)}" transform="rotate(22 ${r2(x + fl / 16)} ${r2(y + h * 0.32)})" fill="${a2}"/>`;
      }
      deco += `<path d="M${r2(fa0)} ${r2(y)}L${r2(fa1)} ${r2(y)}" stroke="${shadeHex(c.accent, 0.7)}" stroke-width=".6"/>`;
      break;
    case 'chevron':
      for (let i = 0; i < 5; i++) {
        const x = at((i + 0.3) / 5);
        const h = half(x) * 0.85;
        deco += `<path d="M${r2(x)} ${r2(y - h)}L${r2(x + fl / 12)} ${r2(y)}L${r2(x)} ${r2(y + h)}" stroke="${i % 2 ? a2 : c.accent}" stroke-width="1.6" fill="none" stroke-linejoin="round"/>`;
      }
      break;
    case 'dots':
      for (let i = 0; i < 9; i++) {
        const x = at((i + 0.5) / 9);
        const h = half(x);
        deco += `<circle cx="${r2(x)}" cy="${r2(y + (i % 2 ? -h * 0.42 : h * 0.42))}" r="${r2(Math.max(0.9, h * 0.22))}" fill="${i % 3 ? c.accent : a2}"/>`;
      }
      break;
    case 'wave': {
      let d = `M${r2(fa0)} ${r2(y)}`;
      const n = 5;
      for (let i = 0; i < n; i++) {
        const x0 = at(i / n);
        const x1 = at((i + 1) / n);
        const h = half(x0) * 0.55 * (i % 2 ? -1 : 1);
        d += ` Q${r2((x0 + x1) / 2)} ${r2(y - h * 2)} ${r2(x1)} ${r2(y)}`;
      }
      deco = `<path d="${d}" stroke="${c.accent}" stroke-width="1.5" fill="none"/><path d="${d}" stroke="${a2}" stroke-width=".6" fill="none" transform="translate(0 1.4)" opacity=".8"/>`;
      break;
    }
    case 'crown':
      for (let i = 0; i < 3; i++) {
        const x = at((i + 0.18) / 3);
        const w = fl / 5;
        const h = half(x) * 0.7;
        deco += `<path d="M${r2(x)} ${r2(y + h)}L${r2(x + w * 0.1)} ${r2(y - h)}L${r2(x + w * 0.3)} ${r2(y + h * 0.1)}L${r2(x + w * 0.5)} ${r2(y - h)}L${r2(x + w * 0.7)} ${r2(y + h * 0.1)}L${r2(x + w * 0.9)} ${r2(y - h)}L${r2(x + w)} ${r2(y + h)}Z" fill="${c.accent}" stroke="${shadeHex(c.accent, 0.6)}" stroke-width=".5"/><circle cx="${r2(x + w * 0.5)}" cy="${r2(y + h * 0.45)}" r=".9" fill="${a2}"/>`;
      }
      break;
    case 'shield':
      for (const k of [0.3, 0.7]) {
        const cx = at(k);
        const w = fl * 0.1;
        const h0 = half(cx) * 0.78;
        deco += `<path d="M${r2(cx - w)} ${r2(y - h0)}L${r2(cx + w)} ${r2(y - h0)}L${r2(cx + w)} ${r2(y)}Q${r2(cx + w)} ${r2(y + h0 * 0.7)} ${r2(cx)} ${r2(y + h0)}Q${r2(cx - w)} ${r2(y + h0 * 0.7)} ${r2(cx - w)} ${r2(y)}Z" fill="${c.accent}" stroke="${shadeHex(c.accent, 0.55)}" stroke-width=".5"/><path d="M${r2(cx)} ${r2(y - h0)}L${r2(cx)} ${r2(y + h0)}" stroke="${a2}" stroke-width="1.2"/>`;
      }
      deco += vband(at(0.06), 0.9, c.accent) + vband(at(0.94), 0.9, c.accent);
      break;
    case 'grain': {
      // plain showcase wood: a bold figure line or two, one accent ring pair near the joint
      for (let i = 0; i < 3; i++) {
        const yy = y + (i - 1) * half(fa0) * 0.42;
        deco += `<path d="M${r2(fa0)} ${r2(yy)}Q${r2(at(0.45))} ${r2(yy + (i % 2 ? 1 : -1))} ${r2(at(0.8))} ${r2(yy * 0.96 + y * 0.04)}" stroke="${shadeHex(c.butt, 0.5)}" stroke-width=".6" fill="none" opacity=".55"/>`;
      }
      deco += vband(at(0.86), 1.6, c.accent) + vband(at(0.93), 0.8, c.accent, 0.85);
      break;
    }
    case 'score': {
      // a league scorecard: two rules along the cue, column ticks, an X and a slash in the boxes
      for (const s of [-1, 1]) deco += `<path d="M${r2(fa0)} ${r2(y + s * half(fa0) * 0.55)}L${r2(fa1)} ${r2(y + s * half(fa1) * 0.55)}" stroke="${a2}" stroke-width=".55"/>`;
      for (let i = 0; i <= 8; i++) {
        const x = at(i / 8);
        const h = half(x) * 0.55;
        deco += `<path d="M${r2(x)} ${r2(y - h)}L${r2(x)} ${r2(y + h)}" stroke="${a2}" stroke-width=".45"/>`;
      }
      for (const i of [1, 4, 6]) {
        const x0 = at(i / 8) + 1.2;
        const x1 = at((i + 1) / 8) - 1.2;
        const h = half(x0) * 0.38;
        deco += i === 4 ? `<path d="M${r2(x0)} ${r2(y + h)}L${r2(x1)} ${r2(y - h)}" stroke="${c.accent}" stroke-width="1.1"/>` : `<path d="M${r2(x0)} ${r2(y - h)}L${r2(x1)} ${r2(y + h)}M${r2(x0)} ${r2(y + h)}L${r2(x1)} ${r2(y - h)}" stroke="${c.accent}" stroke-width="1.1"/>`;
      }
      break;
    }
    case 'relay': {
      // relay baton: broad colour blocks with dark seams
      const cols = [c.accent, a2, c.accent, a2];
      for (let i = 0; i < 4; i++) {
        const x0 = at(i / 4 + 0.03);
        const x1 = at((i + 1) / 4 - 0.03);
        deco += `<path d="M${r2(x0)} ${r2(y - half(x0))}L${r2(x1)} ${r2(y - half(x1))}L${r2(x1)} ${r2(y + half(x1))}L${r2(x0)} ${r2(y + half(x0))}Z" fill="${cols[i]}"/>` + vband(x1 + 0.6, 0.7, '#000', 0.35);
      }
      break;
    }
    case 'pennant':
      for (let i = 0; i < 3; i++) {
        const x0 = at(0.06 + i * 0.32);
        const w = fl * 0.27;
        const h = half(x0) * 0.86;
        deco += `<path d="M${r2(x0)} ${r2(y - h)}L${r2(x0 + w)} ${r2(y)}L${r2(x0)} ${r2(y + h)}Z" fill="${i % 2 ? a2 : c.accent}"/><path d="M${r2(x0)} ${r2(y - h * 0.34)}L${r2(x0 + w * 0.55)} ${r2(y)}L${r2(x0)} ${r2(y + h * 0.34)}Z" fill="${i % 2 ? c.accent : a2}"/>`;
      }
      break;
    case 'pin': {
      // a bowling-pin silhouette with twin neck stripes near the joint
      const cx = at(0.36);
      const h = half(cx);
      deco += `<path d="M${r2(at(0.08))} ${r2(y)}Q${r2(at(0.08))} ${r2(y - h * 0.62)} ${r2(cx)} ${r2(y - h * 0.62)}Q${r2(at(0.56))} ${r2(y - h * 0.62)} ${r2(at(0.62))} ${r2(y - h * 0.22)}L${r2(at(0.9))} ${r2(y - h * 0.28)}Q${r2(at(0.97))} ${r2(y)} ${r2(at(0.9))} ${r2(y + h * 0.28)}L${r2(at(0.62))} ${r2(y + h * 0.22)}Q${r2(at(0.56))} ${r2(y + h * 0.62)} ${r2(cx)} ${r2(y + h * 0.62)}Q${r2(at(0.08))} ${r2(y + h * 0.62)} ${r2(at(0.08))} ${r2(y)}Z" fill="none" stroke="${a2}" stroke-width=".6"/>`;
      deco += vband(at(0.7), 1.8, c.accent) + vband(at(0.77), 1.8, c.accent);
      break;
    }
    case 'marquee':
      for (const s of [-1, 1]) deco += `<path d="M${r2(fa0)} ${r2(y + s * half(fa0) * 0.66)}L${r2(fa1)} ${r2(y + s * half(fa1) * 0.66)}" stroke="${c.accent}" stroke-width=".6"/>`;
      for (let i = 0; i < 9; i++) {
        const x = at((i + 0.5) / 9);
        const r = Math.max(0.9, half(x) * 0.22);
        deco += `<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(r * 1.9)}" fill="${c.accent}" opacity=".3"/><circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(r)}" fill="${a2}"/>`;
      }
      break;
    case 'frames':
      for (let i = 0; i < 4; i++) {
        const x0 = at(i / 4) + 1.4;
        const w = fl / 4 - 2.8;
        const h = half(x0) * 0.66;
        deco += `<rect x="${r2(x0)}" y="${r2(y - h)}" width="${r2(w)}" height="${r2(h * 2)}" fill="none" stroke="${c.accent}" stroke-width=".7"/><rect x="${r2(x0 + 1.3)}" y="${r2(y - h + 1.1)}" width="${r2(w - 2.6)}" height="${r2(h * 2 - 2.2)}" fill="none" stroke="${a2}" stroke-width=".35" opacity=".8"/>`;
        if (a2 !== c.accent) deco += `<path d="M${r2(x0 + w - h * 0.9)} ${r2(y - h)}L${r2(x0 + w)} ${r2(y - h)}L${r2(x0 + w)} ${r2(y - h * 0.1)}Z" fill="${a2}"/>`;
      }
      break;
    case 'kiln':
      for (let i = 0; i < 3; i++) {
        const x0 = at(0.08 + i * 0.31);
        const w = fl * 0.17;
        const h = half(x0);
        let d = `M${r2(x0)} ${r2(y - h)}L${r2(x0 + w)} ${r2(y - h)}`;
        for (let j = 0; j < 4; j++) d += `Q${r2(x0 + w + (j % 2 ? 2.4 : -0.6))} ${r2(y - h + ((j + 0.5) / 4) * 2 * h)} ${r2(x0 + w + (j % 2 ? 0 : 1.6))} ${r2(y - h + ((j + 1) / 4) * 2 * h)}`;
        d += `L${r2(x0)} ${r2(y + h)}Z`;
        deco += `<path d="${d}" fill="${c.accent}" opacity=".92"/>` + vband(x0, 0.8, a2);
      }
      break;
    case 'rivet':
      deco += `<path d="M${r2(fa0)} ${r2(y)}L${r2(fa1)} ${r2(y)}" stroke="${a2}" stroke-width=".7"/>`;
      for (let i = 0; i < 8; i++) {
        const x = at((i + 0.5) / 8);
        const h = half(x);
        const r = Math.max(0.75, h * 0.17);
        for (const s of [-1, 1]) deco += `<circle cx="${r2(x)}" cy="${r2(y + s * h * 0.56)}" r="${r2(r)}" fill="${c.accent}" stroke="${shadeHex(c.accent, 0.5)}" stroke-width=".3"/><circle cx="${r2(x - r * 0.3)}" cy="${r2(y + s * h * 0.56 - r * 0.3)}" r="${r2(r * 0.4)}" fill="#fff" opacity=".6"/>`;
      }
      break;
    case 'tile': {
      const cols = 10;
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < 3; j++) {
          const x0 = at(i / cols) + 0.35;
          const w = fl / cols - 0.7;
          const h = half(x0);
          const th = (h * 1.5) / 3;
          deco += `<rect x="${r2(x0)}" y="${r2(y - h * 0.75 + j * th + 0.3)}" width="${r2(w)}" height="${r2(th - 0.6)}" fill="${(i + j) % 2 ? c.accent : a2}" opacity="${(i + j) % 2 ? 0.95 : 0.55}"/>`;
        }
      break;
    }
    case 'key': {
      // a motel key tag with a key beside it
      const t0 = at(0.06);
      const t1 = at(0.42);
      const h = half(t0) * 0.66;
      deco += `<rect x="${r2(t0)}" y="${r2(y - h)}" width="${r2(t1 - t0)}" height="${r2(h * 2)}" rx="${r2(h * 0.6)}" fill="${c.accent}"/><circle cx="${r2(t0 + h * 0.7)}" cy="${r2(y)}" r="${r2(h * 0.3)}" fill="${c.butt}"/><path d="M${r2(t0 + h * 1.6)} ${r2(y)}L${r2(t1 - h * 0.5)} ${r2(y)}" stroke="${a2}" stroke-width=".7"/>`;
      const bx = at(0.56);
      const br = half(bx) * 0.42;
      deco += `<circle cx="${r2(bx)}" cy="${r2(y)}" r="${r2(br)}" fill="none" stroke="${a2}" stroke-width="1.1"/><path d="M${r2(bx + br)} ${r2(y)}L${r2(at(0.93))} ${r2(y)}M${r2(at(0.82))} ${r2(y)}L${r2(at(0.82))} ${r2(y + br * 0.8)}M${r2(at(0.88))} ${r2(y)}L${r2(at(0.88))} ${r2(y + br * 0.6)}" stroke="${a2}" stroke-width="1.1"/>`;
      break;
    }
    case 'postcard': {
      // airmail edging along both sides and a sunset stamp
      for (let i = 0; i < 14; i++) {
        const x = at(i / 14);
        const w = fl / 14;
        const h = half(x);
        for (const s of [-1, 1]) {
          const ya = y + s * h;
          const yb = y + s * h * 0.68;
          deco += `<path d="M${r2(x)} ${r2(ya)}L${r2(x + w * 0.5)} ${r2(ya)}L${r2(x + w)} ${r2(yb)}L${r2(x + w * 0.5)} ${r2(yb)}Z" fill="${i % 2 ? a2 : c.accent}"/>`;
        }
      }
      const s0 = at(0.38);
      const s1 = at(0.66);
      const h = half(s0) * 0.5;
      deco += `<rect x="${r2(s0)}" y="${r2(y - h)}" width="${r2(s1 - s0)}" height="${r2(h * 2)}" fill="${c.accent}" stroke="#fff" stroke-width=".5" stroke-dasharray=".8 .6"/><path d="M${r2(s0 + 1.5)} ${r2(y + h * 0.4)}A${r2((s1 - s0) * 0.28)} ${r2(h * 0.9)} 0 0 1 ${r2(s1 - 1.5)} ${r2(y + h * 0.4)}Z" fill="${a2}"/><path d="M${r2(s0 + 1)} ${r2(y + h * 0.45)}L${r2(s1 - 1)} ${r2(y + h * 0.45)}" stroke="${shadeHex(a2, 0.6)}" stroke-width=".4"/>`;
      break;
    }
    case 'slash':
      for (let i = 0; i < 4; i++) {
        const x = at(0.1 + i * 0.22);
        const h = half(x);
        const w = fl * (i === 1 ? 0.07 : 0.045);
        const sk = fl * 0.1;
        deco += `<path d="M${r2(x)} ${r2(y + h)}L${r2(x + w)} ${r2(y + h)}L${r2(x + w + sk)} ${r2(y - h)}L${r2(x + sk)} ${r2(y - h)}Z" fill="${i === 1 ? a2 : c.accent}"/>`;
      }
      break;
    case 'slate':
      for (let j = 0; j < 3; j++) {
        const n = 6;
        for (let i = 0; i < n + 1; i++) {
          const x0 = fa0 + ((i - (j % 2) * 0.5) / n) * fl;
          const h = half(fa0);
          const th = (2 * h) / 3;
          deco += `<rect x="${r2(x0 + 0.4)}" y="${r2(y - h + j * th + 0.35)}" width="${r2(fl / n - 0.8)}" height="${r2(th - 0.7)}" rx=".4" fill="${(i + j) % 3 === 0 ? a2 : c.accent}" opacity="${(i + j) % 3 === 0 ? 0.35 : 0.22}" stroke="${shadeHex(c.accent, 0.6)}" stroke-width=".35"/>`;
        }
      }
      break;
    case 'growth': {
      // growth rings: arcs sweeping across the forearm from a heart below it
      const cx = at(0.18);
      const cy = y + half(cx) * 2.2;
      for (let i = 0; i < 9; i++) deco += `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(half(cx) * 1.5 + i * fl * 0.085)}" fill="none" stroke="${i % 3 === 2 ? a2 : c.accent}" stroke-width="${i % 3 === 2 ? 1 : 0.55}" opacity=".85"/>`;
      break;
    }
    case 'crest': {
      const cx = at(0.5);
      const w = fl * 0.11;
      const h0 = half(cx) * 0.84;
      deco += `<path d="M${r2(cx - w)} ${r2(y - h0)}L${r2(cx + w)} ${r2(y - h0)}L${r2(cx + w)} ${r2(y)}Q${r2(cx + w)} ${r2(y + h0 * 0.7)} ${r2(cx)} ${r2(y + h0)}Q${r2(cx - w)} ${r2(y + h0 * 0.7)} ${r2(cx - w)} ${r2(y)}Z" fill="${a2}" stroke="${c.accent}" stroke-width=".8"/><path d="M${r2(cx - w * 0.7)} ${r2(y + h0 * 0.25)}L${r2(cx)} ${r2(y - h0 * 0.35)}L${r2(cx + w * 0.7)} ${r2(y + h0 * 0.25)}" stroke="${c.accent}" stroke-width="1.1" fill="none"/>`;
      for (const s of [-1, 1])
        for (let i = 0; i < 4; i++) {
          const lx = cx + s * (w * 1.5 + i * fl * 0.07);
          const ly = y + (i % 2 ? -1 : 1) * half(lx) * 0.3;
          deco += `<ellipse cx="${r2(lx)}" cy="${r2(ly)}" rx="${r2(fl * 0.03)}" ry="${r2(half(lx) * 0.22)}" transform="rotate(${s * (i % 2 ? -30 : 30)} ${r2(lx)} ${r2(ly)})" fill="${c.accent}"/>`;
        }
      break;
    }
    case 'vein': {
      const vs: [number, number, string, number][] = [
        [-0.4, 0.5, a2, 0.7],
        [0.3, -0.6, c.accent, 0.5],
        [0.05, 0.25, a2, 0.35],
      ];
      for (const [o0, o1, col, w] of vs) {
        const h = half(fa0);
        deco += `<path d="M${r2(fa0)} ${r2(y + o0 * h)}C${r2(at(0.25))} ${r2(y + o1 * h)} ${r2(at(0.45))} ${r2(y - o0 * h)} ${r2(at(0.62))} ${r2(y + o1 * 0.6 * h)}S${r2(at(0.9))} ${r2(y + o0 * h)} ${r2(fa1)} ${r2(y - o1 * 0.5 * h)}" stroke="${col}" stroke-width="${w}" fill="none"/>`;
        deco += `<path d="M${r2(at(0.45))} ${r2(y - o0 * h * 0.6)}L${r2(at(0.55))} ${r2(y - o0 * h * 1.3)}" stroke="${col}" stroke-width="${w * 0.6}" fill="none"/>`;
      }
      break;
    }
    case 'sequence':
      // one, two, three: bar groups that count up toward the joint
      for (let g0 = 0; g0 < 3; g0++) {
        const cx = at(0.18 + g0 * 0.32);
        const h = half(cx) * 0.66;
        for (let b = 0; b <= g0; b++) {
          const x = cx + (b - g0 / 2) * 2.6;
          deco += `<rect x="${r2(x - 0.65)}" y="${r2(y - h)}" width="1.3" height="${r2(h * 2)}" fill="${c.accent}"/>`;
        }
        if (g0 < 2) deco += `<circle cx="${r2(at(0.34 + g0 * 0.32))}" cy="${r2(y)}" r="${r2(Math.max(0.8, half(cx) * 0.16))}" fill="${a2}"/>`;
      }
      break;
    case 'deck': {
      // deck planks: caulked seams along the cue and staggered butt joints
      const h = half(fa0);
      for (const k of [-0.5, 0, 0.5]) deco += `<path d="M${r2(fa0)} ${r2(y + k * h)}L${r2(fa1)} ${r2(y + k * half(fa1))}" stroke="${a2}" stroke-width=".55"/>`;
      for (let row = 0; row < 4; row++)
        for (let i = 0; i < 3; i++) {
          const x = at(((i + (row % 2) * 0.5 + 0.25) / 3) % 1);
          const y0 = y - h + row * h * 0.5;
          deco += `<path d="M${r2(x)} ${r2(y0)}L${r2(x)} ${r2(y0 + h * 0.5)}" stroke="${a2}" stroke-width=".45"/><circle cx="${r2(x + 1.2)}" cy="${r2(y0 + h * 0.25)}" r=".35" fill="${c.accent}"/>`;
        }
      deco += vband(at(0.97), 1.2, c.accent);
      break;
    }
    case 'flags':
      deco += `<path d="M${r2(fa0)} ${r2(y - half(fa0) * 0.78)}L${r2(fa1)} ${r2(y - half(fa1) * 0.78)}" stroke="${a2}" stroke-width=".4"/>`;
      for (let i = 0; i < 4; i++) {
        const x0 = at(0.05 + i * 0.245);
        const sz = half(x0) * 1.2;
        const y0 = y - sz / 2 + 0.6;
        const f0 = i % 2 ? a2 : c.accent;
        deco += `<rect x="${r2(x0)}" y="${r2(y0)}" width="${r2(sz)}" height="${r2(sz)}" fill="${f0}"/>`;
        if (i === 0) deco += `<path d="M${r2(x0)} ${r2(y0)}L${r2(x0 + sz)} ${r2(y0 + sz)}L${r2(x0)} ${r2(y0 + sz)}Z" fill="#fff"/>`;
        else if (i === 1) deco += `<rect x="${r2(x0 + sz * 0.3)}" y="${r2(y0 + sz * 0.3)}" width="${r2(sz * 0.4)}" height="${r2(sz * 0.4)}" fill="${c.accent}"/>`;
        else if (i === 2) deco += `<rect x="${r2(x0)}" y="${r2(y0 + sz * 0.34)}" width="${r2(sz)}" height="${r2(sz * 0.32)}" fill="#fff"/>`;
        else deco += `<path d="M${r2(x0 + sz / 2)} ${r2(y0)}L${r2(x0 + sz / 2)} ${r2(y0 + sz)}M${r2(x0)} ${r2(y0 + sz / 2)}L${r2(x0 + sz)} ${r2(y0 + sz / 2)}" stroke="#fff" stroke-width="${r2(sz * 0.18)}"/>`;
      }
      break;
    case 'route': {
      const h = half(fa0);
      deco += `<path d="M${r2(fa0)} ${r2(y + h * 0.45)}C${r2(at(0.3))} ${r2(y - h * 1.1)} ${r2(at(0.62))} ${r2(y + h * 1.1)} ${r2(at(0.9))} ${r2(y - h * 0.3)}" stroke="${a2}" stroke-width=".8" fill="none" stroke-dasharray="2 1.4"/>`;
      for (const k of [0.3, 0.58]) {
        const x = at(k);
        const yy = y + (k < 0.4 ? -0.3 : 0.25) * h;
        const w = half(x) * 0.3;
        deco += `<path d="M${r2(x - w)} ${r2(yy)}L${r2(x)} ${r2(yy - w)}L${r2(x + w)} ${r2(yy)}L${r2(x)} ${r2(yy + w)}Z" fill="${c.accent}"/>`;
      }
      deco += `<circle cx="${r2(at(0.9))}" cy="${r2(y - h * 0.3)}" r="${r2(h * 0.3)}" fill="${c.accent}" stroke="${a2}" stroke-width=".6"/>`;
      break;
    }
    case 'velvet': {
      const x0 = at(0.04);
      const x1 = at(0.96);
      deco += `<path d="M${r2(x0)} ${r2(y - half(x0))}L${r2(x1)} ${r2(y - half(x1))}L${r2(x1)} ${r2(y + half(x1))}L${r2(x0)} ${r2(y + half(x0))}Z" fill="url(#${id('vel')})"/>` + vband(x0, 1.6, c.accent) + vband(x1, 1.6, c.accent) + vband(x0 + 2.4, 0.5, c.accent, 0.8) + vband(x1 - 2.4, 0.5, c.accent, 0.8);
      break;
    }
    case 'deco': {
      // art deco sunburst fans
      const fan = (cx: number, up: boolean, len: number) => {
        const cy = up ? y + half(cx) : y - half(cx);
        let o = '';
        for (let j = 0; j < 9; j++) {
          const a0 = (Math.PI * (j + 0.5)) / 9.6 + 0.08;
          const a1 = a0 + 0.12;
          const sy = up ? -1 : 1;
          o += `<path d="M${r2(cx)} ${r2(cy)}L${r2(cx - Math.cos(a0) * len)} ${r2(cy + sy * Math.sin(a0) * len)}L${r2(cx - Math.cos(a1) * len)} ${r2(cy + sy * Math.sin(a1) * len)}Z" fill="${j % 2 ? a2 : c.accent}"/>`;
        }
        return o;
      };
      deco += fan(at(0.5), true, fl * 0.3) + fan(at(0.14), false, fl * 0.16) + fan(at(0.86), false, fl * 0.16);
      deco += vband(at(0.02), 0.8, c.accent) + vband(at(0.98), 0.8, c.accent);
      break;
    }
    case 'eight': {
      const cx = at(0.5);
      const r = half(cx) * 0.84;
      deco += `<circle cx="${r2(cx)}" cy="${r2(y)}" r="${r2(r)}" fill="#0c0a08" stroke="${c.accent}" stroke-width=".7"/><circle cx="${r2(cx)}" cy="${r2(y)}" r="${r2(r * 0.52)}" fill="${a2}"/><text x="${r2(cx)}" y="${r2(y + r * 0.27)}" font-size="${r2(r * 0.8)}" font-weight="900" font-family="Arial, sans-serif" text-anchor="middle" fill="#0c0a08">8</text>`;
      for (const k of [0.12, 0.22, 0.78, 0.88]) deco += vband(at(k), k === 0.22 || k === 0.78 ? 0.6 : 1.4, c.accent);
      break;
    }
    case 'harlequin': {
      // a run of full-height diamonds in two colours, half-diamonds closing both ends
      const n = 7;
      for (let i = 0; i <= n; i++) {
        const x = at(i / n);
        const h = half(x) * 0.96;
        const w = fl / n / 2;
        deco += `<path d="M${r2(x - w)} ${r2(y)}L${r2(x)} ${r2(y - h)}L${r2(x + w)} ${r2(y)}L${r2(x)} ${r2(y + h)}Z" fill="${i % 2 ? a2 : c.accent}" stroke="${shadeHex(c.accent, 0.5)}" stroke-width=".4"/>`;
      }
      break;
    }
    case 'lightning': {
      // a forked bolt across the forearm with a soft arc beside it
      const pts = [0, 0.18, 0.3, 0.5, 0.62, 0.82, 1].map((k, i) => `${r2(at(k))} ${r2(y + (i % 2 ? 1 : -1) * half(at(k)) * (i === 0 || i === 6 ? 0.1 : 0.62))}`);
      deco = `<path d="M${pts.join('L')}" stroke="${a2}" stroke-width="3" fill="none" opacity=".35" stroke-linejoin="round"/><path d="M${pts.join('L')}" stroke="${c.accent}" stroke-width="1.5" fill="none" stroke-linejoin="miter"/>` + `<path d="M${r2(at(0.5))} ${r2(y + half(at(0.5)) * 0.62)}L${r2(at(0.58))} ${r2(y + half(at(0.58)) * 0.95)}" stroke="${a2}" stroke-width=".9" fill="none"/>`;
      break;
    }
    case 'scales': {
      // overlapping fish scales: three offset rows of arcs
      for (let j = 0; j < 3; j++) {
        const n = 9;
        const h = half(fa0) * 0.7;
        const yy = y - h + j * h * 0.8;
        for (let i = 0; i < n; i++) {
          const x = at((i + (j % 2 ? 0.5 : 0)) / (n - 0.5));
          const rr = fl / (n - 0.5) / 2;
          if (x + rr > fa1 + 1) continue;
          deco += `<path d="M${r2(x - rr)} ${r2(yy)}A${r2(rr)} ${r2(rr * 0.9)} 0 0 0 ${r2(x + rr)} ${r2(yy)}" fill="${(i + j) % 2 ? a2 : c.accent}" fill-opacity=".55" stroke="${c.accent}" stroke-width=".6"/>`;
        }
      }
      break;
    }
    case 'ladder': {
      // two rails and evenly spaced rungs
      const h = half(fa0) * 0.62;
      for (const sg of [-1, 1]) deco += `<path d="M${r2(fa0)} ${r2(y + sg * h)}L${r2(fa1)} ${r2(y + sg * half(fa1) * 0.62)}" stroke="${c.accent}" stroke-width="1.1"/>`;
      for (let i = 0; i < 11; i++) {
        const x = at((i + 0.5) / 11);
        const hh = half(x) * 0.62;
        deco += `<path d="M${r2(x)} ${r2(y - hh)}L${r2(x)} ${r2(y + hh)}" stroke="${i % 3 === 1 ? a2 : c.accent}" stroke-width="${i % 3 === 1 ? 1.1 : 0.7}"/>`;
      }
      break;
    }
    case 'orbit': {
      // three crossing orbits around a bright core with a satellite on each
      const cx = at(0.5);
      const h = half(cx);
      for (const [ang, rx, col2] of [[0, 0.3, c.accent], [28, 0.27, a2], [-28, 0.27, c.accent]] as [number, number, string][])
        deco += `<ellipse cx="${r2(cx)}" cy="${r2(y)}" rx="${r2(fl * rx)}" ry="${r2(h * 0.62)}" transform="rotate(${ang} ${r2(cx)} ${r2(y)})" fill="none" stroke="${col2}" stroke-width=".8"/>`;
      deco += `<circle cx="${r2(cx)}" cy="${r2(y)}" r="${r2(h * 0.3)}" fill="${a2}" stroke="${c.accent}" stroke-width=".6"/>`;
      for (const k of [0.2, 0.8]) deco += `<circle cx="${r2(at(k))}" cy="${r2(y + (k < 0.5 ? -1 : 1) * h * 0.22)}" r="${r2(h * 0.14)}" fill="${c.accent}"/>`;
      break;
    }
    case 'barcode': {
      // a scanned code: bars of three widths with a guard bar at each end
      const W = [1, 1, 2, 1, 1, 3, 1, 1, 2, 2, 1, 1, 1, 3, 2, 1, 1, 1, 2, 1, 3, 1, 1, 2, 1, 1, 2, 1, 1, 3];
      const tot = W.reduce((a, b) => a + b * 2, 0);
      let k = 0;
      const h = half(fa0) * 0.7;
      W.forEach((w, i) => {
        const x = at(k / tot);
        const ww = ((w * 2) / tot) * fl;
        k += w * 2;
        if (i % 2 === 0) deco += `<rect x="${r2(x)}" y="${r2(y - h)}" width="${r2(ww * 0.85)}" height="${r2(h * 2)}" fill="${i === 0 || i === W.length - 2 ? a2 : c.accent}"/>`;
      });
      break;
    }
    case 'pixel': {
      // an eight-bit sprite row: three rows of square pixels, drawn from a bitmap
      const bmp = ['011100110011100011', '111010111101110111', '010101101010101010'];
      const cols = bmp[0].length;
      const h = half(fa0);
      const px = Math.min(fl / cols, (h * 1.6) / 3);
      const x0 = at(0.5) - (cols * px) / 2;
      bmp.forEach((row, j) => {
        for (let i = 0; i < cols; i++) if (row[i] === '1') deco += `<rect x="${r2(x0 + i * px)}" y="${r2(y - px * 1.5 + j * px)}" width="${r2(px - 0.25)}" height="${r2(px - 0.25)}" fill="${(i + j) % 3 === 0 ? a2 : c.accent}"/>`;
      });
      break;
    }
    case 'helix': {
      // two sine strands crossing every half turn, with rungs at the crossings
      const n = 120;
      const h = half(fa0) * 0.7;
      let d1 = '';
      let d2 = '';
      for (let i = 0; i <= n; i++) {
        const x = at(i / n);
        const sv = Math.sin((i / n) * Math.PI * 6) * h;
        d1 += `${i ? 'L' : 'M'}${r2(x)} ${r2(y + sv)}`;
        d2 += `${i ? 'L' : 'M'}${r2(x)} ${r2(y - sv)}`;
      }
      deco = `<path d="${d1}" stroke="${c.accent}" stroke-width="1.2" fill="none"/><path d="${d2}" stroke="${a2}" stroke-width="1.2" fill="none"/>`;
      for (let i = 0; i < 12; i++) {
        const x = at((i + 0.25) / 12);
        const sv = Math.sin(((i + 0.25) / 12) * Math.PI * 6) * h;
        deco += `<path d="M${r2(x)} ${r2(y + sv)}L${r2(x)} ${r2(y - sv)}" stroke="${c.accent}" stroke-width=".4" opacity=".6"/>`;
      }
      break;
    }
    case 'rose': {
      // rose window: a spoked wheel at the centre with petal beads, a clover roundel at each end, joined by beaded rails
      const cx = at(0.5);
      const h = half(cx);
      const R = h * 0.86;
      deco += `<circle cx="${r2(cx)}" cy="${r2(y)}" r="${r2(R)}" fill="none" stroke="${c.accent}" stroke-width="1"/><circle cx="${r2(cx)}" cy="${r2(y)}" r="${r2(R * 0.4)}" fill="${a2}" stroke="${c.accent}" stroke-width=".6"/>`;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        deco += `<path d="M${r2(cx + Math.cos(a) * R * 0.4)} ${r2(y + Math.sin(a) * R * 0.4)}L${r2(cx + Math.cos(a) * R)} ${r2(y + Math.sin(a) * R)}" stroke="${c.accent}" stroke-width=".8" fill="none"/>`;
        const b = a + Math.PI / 8;
        deco += `<circle cx="${r2(cx + Math.cos(b) * R * 0.7)}" cy="${r2(y + Math.sin(b) * R * 0.7)}" r="${r2(R * 0.13)}" fill="${i % 2 ? a2 : c.accent}"/>`;
      }
      for (const k of [0.13, 0.87]) {
        const x = at(k);
        const hh = half(x) * 0.5;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) deco += `<circle cx="${r2(x + dx * hh * 0.5)}" cy="${r2(y + dy * hh * 0.5)}" r="${r2(hh * 0.42)}" fill="${dx ? c.accent : a2}"/>`;
      }
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
        const k = i < 3 ? 0.22 + i * 0.07 : 0.64 + (i - 3) * 0.07;
        const x = at(k);
        deco += `<circle cx="${r2(x)}" cy="${r2(y + s * half(x) * 0.62)}" r=".8" fill="${i % 2 ? a2 : c.accent}"/>`;
      }
      break;
    }
    case 'chain': {
      // interlocked links: open rings and edge-on links alternate along the forearm
      const n = 7;
      const h = half(fa0);
      const step = fl / (n + 0.4);
      for (let i = 0; i < n; i++) {
        const x = at((i + 0.7) / (n + 0.4));
        const hh = half(x) * 0.78;
        if (i % 2 === 0) deco += `<ellipse cx="${r2(x)}" cy="${r2(y)}" rx="${r2(step * 0.82)}" ry="${r2(hh)}" fill="none" stroke="${c.accent}" stroke-width="1.7"/>`;
      }
      for (let i = 0; i < n; i++) {
        const x = at((i + 0.7) / (n + 0.4));
        const hh = half(x) * 0.78;
        if (i % 2 === 1) deco += `<rect x="${r2(x - step * 0.3)}" y="${r2(y - hh * 0.92)}" width="${r2(step * 0.6)}" height="${r2(hh * 1.84)}" rx="${r2(step * 0.3)}" fill="${a2}" stroke="${shadeHex(c.accent, 0.55)}" stroke-width=".7"/><path d="M${r2(x)} ${r2(y - hh * 0.6)}L${r2(x)} ${r2(y + hh * 0.6)}" stroke="${shadeHex(a2, 0.5)}" stroke-width=".6"/>`;
      }
      deco += `<path d="M${r2(fa0)} ${r2(y)}L${r2(at(0.04))} ${r2(y)}M${r2(at(0.96))} ${r2(y)}L${r2(fa1)} ${r2(y)}" stroke="${c.accent}" stroke-width="1.2" fill="none"/>`;
      void h;
      break;
    }
    case 'piano': {
      // a run of ivory keys with the black keys in their groups of two and three
      const nk = 14;
      const kw = fl / nk;
      const ky = (x: number) => half(x) * 0.9;
      for (let i = 0; i < nk; i++) {
        const x = at(i / nk);
        deco += `<rect x="${r2(x + 0.15)}" y="${r2(y - ky(x))}" width="${r2(kw - 0.3)}" height="${r2(ky(x) * 2)}" fill="${c.accent}" stroke="${shadeHex(c.accent, 0.5)}" stroke-width=".4"/>`;
      }
      // black keys sit on the joins after keys 0,1 | 3,4,5 | 7,8 | 10,11,12 (a C-major octave pattern, repeated)
      for (const i of [0, 1, 3, 4, 5, 7, 8, 10, 11, 12]) {
        const x = at((i + 1) / nk);
        deco += `<rect x="${r2(x - kw * 0.3)}" y="${r2(y - ky(x))}" width="${r2(kw * 0.6)}" height="${r2(ky(x) * 1.15)}" rx=".5" fill="${a2}"/>`;
      }
      break;
    }
    case 'compass': {
      // a compass rose: an eight-point star in a ring at the centre, a graduated scale running out to a pointer on each side
      const cx = at(0.5);
      const h = half(cx);
      const R = h * 0.88;
      deco += `<circle cx="${r2(cx)}" cy="${r2(y)}" r="${r2(R)}" fill="none" stroke="${c.accent}" stroke-width=".9"/>`;
      const star = (len: number, w: number, a: number, fill: string) => `<path d="M${r2(cx + Math.cos(a) * len)} ${r2(y + Math.sin(a) * len)}L${r2(cx + Math.cos(a + Math.PI / 2) * w)} ${r2(y + Math.sin(a + Math.PI / 2) * w)}L${r2(cx - Math.cos(a) * len)} ${r2(y - Math.sin(a) * len)}L${r2(cx + Math.cos(a - Math.PI / 2) * w)} ${r2(y + Math.sin(a - Math.PI / 2) * w)}Z" fill="${fill}"/>`;
      deco += star(R * 1.0, R * 0.2, Math.PI / 4, a2) + star(R * 1.0, R * 0.2, -Math.PI / 4, a2) + star(R * 1.05, R * 0.24, 0, c.accent) + star(R * 1.05, R * 0.24, Math.PI / 2, c.accent);
      deco += `<circle cx="${r2(cx)}" cy="${r2(y)}" r="${r2(R * 0.14)}" fill="${a2}"/>`;
      for (const s of [-1, 1]) {
        const x0 = cx + s * R * 1.25;
        const x1 = s < 0 ? fa0 + 3 : fa1 - 3;
        deco += `<path d="M${r2(x0)} ${r2(y)}L${r2(x1)} ${r2(y)}" stroke="${c.accent}" stroke-width=".7"/>`;
        const nt = 8;
        for (let i = 1; i <= nt; i++) {
          const x = x0 + ((x1 - x0) * i) / nt;
          const tl = (i % 4 === 0 ? 0.62 : i % 2 === 0 ? 0.42 : 0.26) * half(x);
          deco += `<path d="M${r2(x)} ${r2(y - tl)}L${r2(x)} ${r2(y + tl)}" stroke="${i % 4 === 0 ? a2 : c.accent}" stroke-width="${i % 4 === 0 ? 1 : 0.6}"/>`;
        }
        deco += `<path d="M${r2(x1)} ${r2(y - half(x1) * 0.5)}L${r2(x1 + s * 3)} ${r2(y)}L${r2(x1)} ${r2(y + half(x1) * 0.5)}Z" fill="${a2}"/>`;
      }
      break;
    }
    case 'sunburst': {
      // a rising sun: alternating gold rays fan out from a disc at the centre, framed by a thin band at each end
      const cx = at(0.5);
      const R = fl * 0.5;
      const n = 14;
      for (let i = 0; i < n; i += 2) {
        const t0 = -Math.PI / 2 + (i * Math.PI) / n;
        const t1 = t0 + Math.PI / n;
        for (const f of [1, -1]) deco += `<path d="M${r2(cx)} ${r2(y)}L${r2(cx + f * Math.cos(t0) * R)} ${r2(y + Math.sin(t0) * R)}L${r2(cx + f * Math.cos(t1) * R)} ${r2(y + Math.sin(t1) * R)}Z" fill="${i % 4 ? a2 : c.accent}"/>`;
      }
      deco += `<circle cx="${r2(cx)}" cy="${r2(y)}" r="${r2(half(cx) * 0.62)}" fill="${a2}" stroke="${c.accent}" stroke-width=".9"/><circle cx="${r2(cx)}" cy="${r2(y)}" r="${r2(half(cx) * 0.3)}" fill="${c.accent}"/>` + vband(at(0.03), 1.4, c.accent) + vband(at(0.97), 1.4, c.accent);
      break;
    }
    case 'knot': {
      // an interlace: two strands weave over and under each other down the forearm, with a bead at every crossing
      const n = 90;
      const A = (i: number, ph: number) => ({ x: at(0.04 + (0.92 * i) / n), v: Math.sin((i / n) * Math.PI * 7 + ph) });
      const strand = (ph: number, from = 0, to = n) => {
        let d = '';
        for (let i = from; i <= to; i++) {
          const p = A(i, ph);
          d += `${i === from ? 'M' : 'L'}${r2(p.x)} ${r2(y + p.v * half(p.x) * 0.58)}`;
        }
        return d;
      };
      deco += `<path d="${strand(0)}" stroke="${c.accent}" stroke-width="2" fill="none"/><path d="${strand(Math.PI)}" stroke="${a2}" stroke-width="2" fill="none"/>`;
      for (let m = 1; m < 7; m++) {
        // crossings sit where both sines are zero; alternate which strand lies on top
        const ic = Math.round((m * n) / 7);
        const top = m % 2 ? 0 : Math.PI;
        const seg = strand(top, ic - 4, ic + 4);
        deco += `<path d="${seg}" stroke="${INK}" stroke-width="3.4" fill="none"/><path d="${seg}" stroke="${top ? a2 : c.accent}" stroke-width="2" fill="none"/>`;
      }
      break;
    }
    case 'feather': {
      // a single plume: a spine down the middle, slanted barbs on both sides, a notched vane outline
      const x0 = at(0.03);
      const x1 = at(0.97);
      deco += `<path d="M${r2(x0)} ${r2(y)}L${r2(x1)} ${r2(y)}" stroke="${a2}" stroke-width="1.1" fill="none"/>`;
      const nb = 17;
      for (let i = 0; i < nb; i++) {
        const t = (i + 0.5) / nb;
        const x = at(0.05 + 0.88 * t);
        const hh = half(x) * (0.95 - 0.5 * Math.abs(t - 0.45));
        const gap = i % 6 === 3 ? 0.5 : 1;
        for (const s of [-1, 1]) deco += `<path d="M${r2(x)} ${r2(y)}L${r2(x + 4.6)} ${r2(y + s * hh * gap)}" stroke="${i % 2 ? c.accent : a2}" stroke-width=".95" fill="none"/>`;
      }
      deco += `<path d="M${r2(x1)} ${r2(y)}L${r2(x1 + 3)} ${r2(y)}" stroke="${a2}" stroke-width="1.6" fill="none"/>`;
      break;
    }
    case 'constellation': {
      // a star chart: hair lines join a handful of four-point stars and dust dots
      const P: [number, number, number][] = [[0.06, -0.4, 1.3], [0.2, 0.45, 1], [0.34, -0.2, 1.6], [0.5, 0.5, 1.1], [0.62, -0.5, 1.4], [0.76, 0.1, 1.7], [0.9, -0.35, 1.2]];
      let ln = '';
      P.forEach(([k, v], i) => {
        const x = at(k);
        ln += `${i ? 'L' : 'M'}${r2(x)} ${r2(y + v * half(x))}`;
      });
      deco += `<path d="${ln}" stroke="${c.accent}" stroke-width=".5" fill="none" stroke-dasharray="1.6 1"/>`;
      for (const [k, v, sz] of P) {
        const x = at(k);
        const yy = y + v * half(x);
        const s = sz * 2.3;
        deco += `<path d="M${r2(x)} ${r2(yy - s)}L${r2(x + s * 0.28)} ${r2(yy - s * 0.28)}L${r2(x + s)} ${r2(yy)}L${r2(x + s * 0.28)} ${r2(yy + s * 0.28)}L${r2(x)} ${r2(yy + s)}L${r2(x - s * 0.28)} ${r2(yy + s * 0.28)}L${r2(x - s)} ${r2(yy)}L${r2(x - s * 0.28)} ${r2(yy - s * 0.28)}Z" fill="${sz > 1.3 ? a2 : c.accent}"/>`;
      }
      for (const [k, v] of [[0.13, 0.1], [0.27, -0.6], [0.42, 0.2], [0.56, -0.1], [0.69, 0.55], [0.84, 0.5], [0.97, 0.05]]) deco += `<circle cx="${r2(at(k))}" cy="${r2(y + v * half(at(k)))}" r=".6" fill="${a2}"/>`;
      break;
    }
    case 'filigree': {
      // a scrolling vine: curls spiral off a centre stem, alternating sides, with leaf buds between them
      const n = 6;
      deco += `<path d="M${r2(fa0 + 2)} ${r2(y)}L${r2(fa1 - 2)} ${r2(y)}" stroke="${c.accent}" stroke-width=".8" fill="none"/>`;
      for (let i = 0; i < n; i++) {
        const x = at((i + 0.5) / n);
        const s = i % 2 ? 1 : -1;
        const h = half(x);
        const r = h * 0.3;
        const cy = y + s * h * 0.5;
        deco += `<path d="M${r2(x - 5)} ${r2(y)}Q${r2(x)} ${r2(y)} ${r2(x)} ${r2(cy - s * r)}" stroke="${c.accent}" stroke-width=".9" fill="none"/>`;
        deco += `<circle cx="${r2(x)}" cy="${r2(cy)}" r="${r2(r)}" stroke="${a2}" stroke-width="1" fill="none"/><circle cx="${r2(x)}" cy="${r2(cy)}" r="${r2(r * 0.4)}" fill="${c.accent}"/>`;
        deco += `<path d="M${r2(x + 5)} ${r2(y - s * 0.2)}Q${r2(x + 8)} ${r2(y - s * h * 0.4)} ${r2(x + 11)} ${r2(y - s * 0.3)}Q${r2(x + 8)} ${r2(y - s * h * 0.12)} ${r2(x + 5)} ${r2(y - s * 0.2)}Z" fill="${a2}"/>`;
      }
      break;
    }
    case 'ripple': {
      // water rings spreading from a drop at the centre, clipped by the cue's edges; alternating colours, fading outward
      const cx = at(0.5);
      for (let i = 0; i < 6; i++) deco += `<circle cx="${r2(cx)}" cy="${r2(y)}" r="${r2(3 + i * (fl * 0.085))}" fill="none" stroke="${i % 2 ? a2 : c.accent}" stroke-width="${r2(1.5 - i * 0.12)}" opacity="${r2(1 - i * 0.1)}"/>`;
      deco += `<circle cx="${r2(cx)}" cy="${r2(y)}" r="1.6" fill="${a2}"/>` + vband(at(0.02), 1, c.accent) + vband(at(0.98), 1, c.accent);
      break;
    }
    // ---- V20 inlays (all in INK_PATTERNS: an ink underlay keeps every edge on any butt colour)
    case 'koi': {
      // two koi circling: one swims toward the tip above the centre line, one back toward the wrap below it,
      // each a tapered body in the accent with accent2 patches, a forked tail, pectoral fins and a dark eye
      const fish = (cx: number, yc: number, d: number, L: number) => {
        const hh = Math.min(half(cx) * 0.42, L * 0.24);
        const nx = cx + (d * L) / 2;
        const tb = cx - d * L * 0.3;
        const te = cx - (d * L) / 2;
        let o = `<path d="M${r2(tb)} ${r2(yc)}L${r2(te)} ${r2(yc - hh * 1.05)}Q${r2(te + d * L * 0.08)} ${r2(yc)} ${r2(te)} ${r2(yc + hh * 1.05)}Z" fill="${a2}"/>`;
        o += `<path d="M${r2(nx)} ${r2(yc)}Q${r2(cx + d * L * 0.2)} ${r2(yc - hh * 1.25)} ${r2(cx - d * L * 0.12)} ${r2(yc - hh * 0.55)}Q${r2(tb + d * L * 0.04)} ${r2(yc - hh * 0.2)} ${r2(tb)} ${r2(yc)}Q${r2(tb + d * L * 0.04)} ${r2(yc + hh * 0.2)} ${r2(cx - d * L * 0.12)} ${r2(yc + hh * 0.55)}Q${r2(cx + d * L * 0.2)} ${r2(yc + hh * 1.25)} ${r2(nx)} ${r2(yc)}Z" fill="${c.accent}"/>`;
        for (const s of [-1, 1]) o += `<path d="M${r2(cx + d * L * 0.16)} ${r2(yc + s * hh * 0.6)}L${r2(cx - d * L * 0.04)} ${r2(yc + s * hh * 1.35)}L${r2(cx + d * L * 0.02)} ${r2(yc + s * hh * 0.55)}Z" fill="${a2}"/>`;
        o += `<ellipse cx="${r2(cx + d * L * 0.05)}" cy="${r2(yc - hh * 0.18)}" rx="${r2(L * 0.11)}" ry="${r2(hh * 0.42)}" fill="${a2}"/><ellipse cx="${r2(cx - d * L * 0.17)}" cy="${r2(yc + hh * 0.12)}" rx="${r2(L * 0.07)}" ry="${r2(hh * 0.3)}" fill="${a2}"/>`;
        return o + `<circle cx="${r2(nx - d * L * 0.1)}" cy="${r2(yc - hh * 0.3)}" r="${r2(Math.max(0.45, hh * 0.16))}" fill="${INK}"/>`;
      };
      const L = Math.min(fl * 0.4, half(at(0.5)) * 3.6);
      deco += `<path d="M${r2(at(0.08))} ${r2(y)}Q${r2(at(0.5))} ${r2(y - half(at(0.5)) * 0.9)} ${r2(at(0.92))} ${r2(y)}" stroke="${a2}" stroke-width=".6" fill="none"/>`;
      deco += fish(at(0.32), y - half(at(0.32)) * 0.34, 1, L) + fish(at(0.7), y + half(at(0.7)) * 0.34, -1, L);
      deco += vband(at(0.02), 1, c.accent) + vband(at(0.98), 1, c.accent);
      break;
    }
    case 'fan': {
      // an art-deco frieze: scallop fans opening toward the tip, each overlapping the last, with alternating ribs and a rim
      const n = 5;
      const R = Math.min(fl / (n + 0.6), half(at(0.5)) * 1.05);
      for (let i = 0; i < n; i++) {
        const cx = at(0.04) + i * ((fl * 0.92 - R) / (n - 1));
        const ribs = 7;
        const A = 1.25;
        for (let k = 0; k < ribs; k++) {
          const t0 = -A + (2 * A * k) / ribs;
          const t1 = t0 + (2 * A) / ribs;
          deco += `<path d="M${r2(cx)} ${r2(y)}L${r2(cx + Math.cos(t0) * R)} ${r2(y + Math.sin(t0) * R)}L${r2(cx + Math.cos(t1) * R)} ${r2(y + Math.sin(t1) * R)}Z" fill="${k % 2 ? a2 : c.accent}"/>`;
        }
        deco += `<path d="M${r2(cx + Math.cos(-A) * R)} ${r2(y + Math.sin(-A) * R)}A${r2(R)} ${r2(R)} 0 0 1 ${r2(cx + Math.cos(A) * R)} ${r2(y + Math.sin(A) * R)}" stroke="${c.accent}" stroke-width="1" fill="none"/>`;
        deco += `<circle cx="${r2(cx)}" cy="${r2(y)}" r="${r2(R * 0.18)}" fill="${c.accent}"/>`;
      }
      deco += vband(at(0.995), 1.2, c.accent);
      break;
    }
    case 'kintsugi': {
      // golden repair: one jagged seam wanders down the forearm, with short branching cracks, picked out in gold
      // (the accent) with an accent2 glint along the main seam
      const P: [number, number][] = [[0, 0.1], [0.04, 0.02], [0.07, -0.25], [0.1, -0.2], [0.15, 0.05], [0.18, 0.1], [0.22, 0.42], [0.26, 0.36], [0.31, 0.2], [0.35, -0.05], [0.4, -0.3], [0.43, -0.22], [0.47, -0.12], [0.5, 0.08], [0.55, 0.35], [0.59, 0.28], [0.63, 0.1], [0.67, -0.12], [0.72, -0.45], [0.76, -0.36], [0.8, -0.2], [0.84, 0.12], [0.88, 0.3], [0.94, 0.22], [1, 0.05]].map(([k, v], i) => [k, v + (i % 3 === 1 ? 0.07 : i % 3 === 2 ? -0.05 : 0)]);
      let d = '';
      P.forEach(([k, v], i) => {
        const x = at(k);
        d += `${i ? 'L' : 'M'}${r2(x)} ${r2(y + v * half(x))}`;
      });
      deco += `<path d="${d}" stroke="${c.accent}" stroke-width="1.5" fill="none" stroke-linejoin="round"/>`;
      for (const [i, s, l] of [[2, -1, 0.5], [6, 1, 0.45], [10, -1, 0.55], [14, 1, 0.4], [18, -1, 0.42], [22, 1, 0.5]] as [number, number, number][]) {
        const [k, v] = P[i];
        const x = at(k);
        const y0 = y + v * half(x);
        const y1 = y + s * half(x) * 0.98;
        const mx = x + 2.4 * (i % 4 ? 1 : -1);
        deco += `<path d="M${r2(x)} ${r2(y0)}L${r2(mx)} ${r2(y0 + (y1 - y0) * l)}L${r2(mx + 1.6)} ${r2(y1)}" stroke="${c.accent}" stroke-width=".8" fill="none" stroke-linejoin="round"/>`;
      }
      deco += `<path d="${d}" stroke="${a2}" stroke-width=".4" fill="none" stroke-linejoin="round"/>`;
      break;
    }
    case 'bargello': {
      // flame stitch: stepped zigzag bands stacked across the forearm, cycling accent, accent2 and two shades of them
      const cols = [c.accent, a2, shadeHex(c.accent, 0.55), shadeHex(a2, 0.6)];
      const x0 = at(0.03);
      const x1 = at(0.97);
      const hm = half(x0);
      const P = 9;
      const st = P / 6;
      const zz = (off: number) => {
        let d = '';
        for (let x = x0, k = 0; x <= x1 + 0.01; x += st, k++) {
          const ph = k % 6;
          const v = ph <= 3 ? ph : 6 - ph;
          d += `${k ? 'L' : 'M'}${r2(x)} ${r2(y + off - v * hm * 0.16)}`;
        }
        return d;
      };
      const bw = hm * 0.5;
      for (let b = -3; b <= 2; b++) {
        const top = zz(b * bw);
        const bot = zz((b + 1) * bw);
        const back = bot.replace(/^M/, 'L').split('L').filter(Boolean).reverse().map((p) => `L${p}`).join('');
        deco += `<path d="${top}${back}Z" fill="${cols[(b + 3) % 4]}"/>`;
      }
      deco += vband(x0, 1, INK) + vband(x1, 1, INK);
      break;
    }
    case 'nova': {
      // a star going nova: a long four-point flare along the cue, a shorter diagonal one in accent2, a bright core,
      // and a scatter of small sparkles
      const cx = at(0.5);
      const h = half(cx);
      const star = (x: number, yy: number, rx: number, ry: number, w: number, fill: string) =>
        `<path d="M${r2(x - rx)} ${r2(yy)}L${r2(x - w)} ${r2(yy - w)}L${r2(x)} ${r2(yy - ry)}L${r2(x + w)} ${r2(yy - w)}L${r2(x + rx)} ${r2(yy)}L${r2(x + w)} ${r2(yy + w)}L${r2(x)} ${r2(yy + ry)}L${r2(x - w)} ${r2(yy + w)}Z" fill="${fill}"/>`;
      const dg = h * 0.62;
      deco += `<path d="M${r2(cx - dg)} ${r2(y - dg)}L${r2(cx + h * 0.12)} ${r2(y - h * 0.04)}L${r2(cx + dg)} ${r2(y + dg)}L${r2(cx - h * 0.12)} ${r2(y + h * 0.04)}Z" fill="${a2}"/><path d="M${r2(cx + dg)} ${r2(y - dg)}L${r2(cx + h * 0.04)} ${r2(y + h * 0.12)}L${r2(cx - dg)} ${r2(y + dg)}L${r2(cx - h * 0.04)} ${r2(y - h * 0.12)}Z" fill="${a2}"/>`;
      deco += star(cx, y, fl * 0.47, h * 0.98, h * 0.16, c.accent);
      deco += `<circle cx="${r2(cx)}" cy="${r2(y)}" r="${r2(h * 0.3)}" fill="${a2}" stroke="${c.accent}" stroke-width=".8"/>`;
      for (const [k, v, s] of [[0.14, -0.55, 0.3], [0.24, 0.6, 0.22], [0.36, -0.7, 0.18], [0.66, 0.66, 0.2], [0.77, -0.5, 0.28], [0.88, 0.45, 0.22]] as [number, number, number][]) {
        const x = at(k);
        const hh = half(x);
        deco += star(x, y + v * hh, hh * s * 1.6, hh * s * 1.6, hh * s * 0.3, k < 0.3 || k > 0.7 ? a2 : c.accent);
      }
      break;
    }
    case 'mesa': {
      // desert mesas on the horizon: a sun setting behind two flat-topped plateaus with strata, mirrored in still water below
      const cx = at(0.5);
      const h = half(cx);
      const land = (s: number, col: string, top: number, from: number, to: number, slope: number) => {
        const x0 = at(from);
        const x1 = at(to);
        return `<path d="M${r2(x0 - slope)} ${r2(y)}L${r2(x0)} ${r2(y + s * top * h)}L${r2(x1)} ${r2(y + s * top * h)}L${r2(x1 + slope)} ${r2(y)}Z" fill="${col}"/>`;
      };
      const back = shadeHex(c.accent, 0.62);
      deco += `<path d="M${r2(cx - h * 0.6)} ${r2(y)}A${r2(h * 0.6)} ${r2(h * 0.6)} 0 0 1 ${r2(cx + h * 0.6)} ${r2(y)}Z" fill="${a2}"/>`;
      for (const s of [-1, 1]) {
        const g0 = land(s, back, 0.56, 0.1, 0.34, 5) + land(s, back, 0.42, 0.66, 0.86, 4);
        const g1 = land(s, c.accent, 0.78, 0.26, 0.44, 3.5) + land(s, c.accent, 0.66, 0.56, 0.7, 3) + land(s, c.accent, 0.3, 0.02, 0.12, 2) + land(s, c.accent, 0.34, 0.88, 0.98, 2);
        let strata = '';
        for (const [f0, f1, top] of [[0.26, 0.44, 0.78], [0.56, 0.7, 0.66]] as [number, number, number][])
          for (const k of [0.3, 0.55]) strata += `<path d="M${r2(at(f0) + 0.6)} ${r2(y + s * top * h * k)}L${r2(at(f1) - 0.6)} ${r2(y + s * top * h * k)}" stroke="${shadeHex(c.accent, 1.45)}" stroke-width=".55" fill="none"/>`;
        deco += s < 0 ? g0 + g1 + strata : `<g opacity=".42" transform="translate(0 ${r2(y * 0.45)}) scale(1 .55)">${g0}${g1}</g>`;
      }
      deco += `<path d="M${r2(fa0)} ${r2(y)}L${r2(fa1)} ${r2(y)}" stroke="${a2}" stroke-width=".7" fill="none"/>`;
      for (const [k, w] of [[0.2, 0.08], [0.5, 0.14], [0.78, 0.06]] as [number, number][]) deco += `<path d="M${r2(at(k - w / 2))} ${r2(y + h * 0.42)}L${r2(at(k + w / 2))} ${r2(y + h * 0.42)}" stroke="${a2}" stroke-width=".5" fill="none"/>`;
      break;
    }
    case 'nautilus': {
      // a nautilus shell: a logarithmic spiral in the accent, chamber walls in accent2, wave lines running off each side
      const cx = at(0.5);
      const h = half(cx);
      const R = h * 0.94;
      const b = 0.2;
      const tMax = Math.PI * 5;
      const rad = (t: number) => R * Math.exp(b * (t - tMax));
      const pt = (t: number) => [cx + Math.cos(t) * rad(t), y + Math.sin(t) * rad(t) * 0.96] as const;
      // the outer whorl, filled, then the inner ones on top
      for (let w = 0; w < 2; w++) {
        const ta = tMax - 2 * Math.PI * (w + 1);
        const tb = tMax - 2 * Math.PI * w;
        let d = '';
        for (let i = 0; i <= 32; i++) {
          const [px, py] = pt(ta + ((tb - ta) * i) / 32);
          d += `${i ? 'L' : 'M'}${r2(px)} ${r2(py)}`;
        }
        for (let i = 32; i >= 0; i--) {
          const [px, py] = pt(ta - 2 * Math.PI + ((tb - ta) * i) / 32);
          d += `L${r2(px)} ${r2(py)}`;
        }
        deco += `<path d="${d}Z" fill="${w ? shadeHex(c.accent, 0.72) : c.accent}"/>`;
      }
      for (let i = 0; i < 14; i++) {
        const t = tMax - 0.45 - i * 0.62;
        const [ax, ay] = pt(t);
        const [bx, by] = pt(t - 2 * Math.PI);
        deco += `<path d="M${r2(ax)} ${r2(ay)}Q${r2((ax + bx) / 2 + Math.cos(t + 1.2) * rad(t) * 0.12)} ${r2((ay + by) / 2 + Math.sin(t + 1.2) * rad(t) * 0.12)} ${r2(bx)} ${r2(by)}" stroke="${a2}" stroke-width=".7" fill="none"/>`;
      }
      let sp = '';
      for (let i = 0; i <= 60; i++) {
        const [px, py] = pt(tMax - 3 * Math.PI + (3 * Math.PI * i) / 60);
        sp += `${i ? 'L' : 'M'}${r2(px)} ${r2(py)}`;
      }
      deco += `<path d="${sp}" stroke="${a2}" stroke-width=".8" fill="none"/>`;
      for (const s of [-1, 1])
        for (const v of [-0.5, 0, 0.5]) {
          const xa = s < 0 ? at(0.04) : cx + R * 1.15;
          const xb = s < 0 ? cx - R * 1.15 : at(0.96);
          const yy = y + v * h;
          const n = Math.max(2, Math.round((xb - xa) / 5));
          let d = `M${r2(xa)} ${r2(yy)}`;
          for (let i = 0; i < n; i++) d += `Q${r2(xa + ((i + 0.5) * (xb - xa)) / n)} ${r2(yy + (i % 2 ? 1 : -1) * h * 0.14)} ${r2(xa + ((i + 1) * (xb - xa)) / n)} ${r2(yy)}`;
          deco += `<path d="${d}" stroke="${v ? a2 : c.accent}" stroke-width="${v ? 0.55 : 0.75}" fill="none"/>`;
        }
      break;
    }
    case 'skyline': {
      // a night skyline: towers in the accent rising from the lower edge, lit windows in accent2, a spire and a moon
      const T: [number, number, number][] = [[0.02, 0.09, 0.2], [0.11, 0.07, 0.45], [0.18, 0.1, 0.05], [0.29, 0.06, 0.6], [0.35, 0.11, -0.15], [0.47, 0.08, -0.62], [0.555, 0.07, -0.1], [0.625, 0.1, 0.25], [0.725, 0.06, -0.3], [0.785, 0.09, 0.4], [0.875, 0.1, 0.0]];
      for (const [k, w, top] of T) {
        const x0 = at(k);
        const x1 = at(k + w) - 0.5;
        const hh = half(x0);
        const yt = y + top * hh;
        deco += `<path d="M${r2(x0)} ${r2(y + hh + 1)}L${r2(x0)} ${r2(yt)}L${r2(x1)} ${r2(yt)}L${r2(x1)} ${r2(y + hh + 1)}Z" fill="${top < -0.4 ? c.accent : top < 0.1 ? shadeHex(c.accent, 0.82) : shadeHex(c.accent, 0.66)}"/>`;
        const cw = (x1 - x0) / 3;
        for (let r = 0; yt + 1.3 + r * 2.1 < y + hh - 1; r++)
          for (let q = 0; q < 2; q++) if ((r * 3 + q + Math.round(k * 40)) % 3) deco += `<rect x="${r2(x0 + cw * (q * 1.25 + 0.45))}" y="${r2(yt + 1.2 + r * 2.1)}" width="${r2(cw * 0.7)}" height=".9" fill="${a2}"/>`;
        if (top < -0.5) deco += `<path d="M${r2((x0 + x1) / 2 - 0.9)} ${r2(yt)}L${r2((x0 + x1) / 2)} ${r2(yt - hh * 0.32)}L${r2((x0 + x1) / 2 + 0.9)} ${r2(yt)}Z" fill="${c.accent}"/>`;
      }
      const mx = at(0.2);
      deco += `<circle cx="${r2(mx)}" cy="${r2(y - half(mx) * 0.55)}" r="${r2(half(mx) * 0.26)}" fill="${a2}"/>`;
      for (const [k, v] of [[0.42, -0.75], [0.66, -0.7], [0.92, -0.6], [0.08, -0.4]]) deco += `<circle cx="${r2(at(k))}" cy="${r2(y + v * half(at(k)))}" r=".45" fill="${a2}"/>`;
      break;
    }
    case 'bubbles':
      for (let i = 0; i < 16; i++) {
        const x = at(((i * 0.618) % 1) * 0.94 + 0.03);
        const h = half(x);
        const yy = y + (((i * 0.377) % 1) - 0.5) * h * 1.4;
        const r = 0.55 + (i % 4) * 0.4;
        deco += `<circle cx="${r2(x)}" cy="${r2(yy)}" r="${r2(r)}" fill="${c.accent}" fill-opacity=".28" stroke="${c.accent}" stroke-width=".55"/><circle cx="${r2(x - r * 0.35)}" cy="${r2(yy - r * 0.35)}" r="${r2(r * 0.28)}" fill="${a2}"/>`;
      }
      deco += vband(at(0.97), 1, c.accent);
      break;
    default: {
      // a plain cue gets classic four-point inlays: veneered spears from the wrap ring toward the joint
      for (const s of [-1, 1]) {
        const h0 = half(fa0) * 0.95;
        const tipX = at(0.78);
        deco += `<path d="M${r2(fa0)} ${r2(y + s * h0)}L${r2(tipX)} ${r2(y + s * 0.2)}L${r2(fa0)} ${r2(y + s * 0.1)}Z" fill="${shadeHex(c.accent, 0.6)}"/><path d="M${r2(fa0)} ${r2(y + s * h0 * 0.82)}L${r2(tipX - 3)} ${r2(y + s * 0.35)}L${r2(fa0)} ${r2(y + s * 0.4)}Z" fill="${c.accent}"/>`;
      }
    }
  }

  // V12/V13 inlays: bolder strokes on the slim match cue, an ink underlay at every size, and a clear-coat glint over the run
  let ink = '';
  let inlayGlint = '';
  if (pattern && INK_PATTERNS.has(pattern) && deco) {
    const sk = buttHalf < 9 ? 1.55 : 1.15;
    deco = deco.replace(/stroke-width="([\d.]+)"/g, (_m, w: string) => `stroke-width="${(Number(w) * sk).toFixed(2)}"`);
    ink = inkUnder(deco);
    inlayGlint = `<path d="M${r2(fa0)} ${r2(y - half(fa0) * 0.5)}L${r2(fa1)} ${r2(y - half(fa1) * 0.5)}" stroke="#fff" stroke-width="${r2(Math.max(0.7, half(fa0) * 0.16))}" stroke-linecap="round" opacity=".3"/>`;
  }

  // ---------- defs: cylinder shading, gloss, wood grain, linen wrap, metal
  const defs = `<defs>
<clipPath id="${id('c')}"><path d="${sil}"/></clipPath>
<linearGradient id="${id('cyl')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset=".18" stop-color="#fff" stop-opacity=".12"/><stop offset=".32" stop-color="#fff" stop-opacity=".42"/><stop offset=".44" stop-color="#fff" stop-opacity=".08"/><stop offset=".72" stop-color="#000" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></linearGradient>
<linearGradient id="${id('met')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5d6068"/><stop offset=".3" stop-color="#f4f6fa"/><stop offset=".55" stop-color="#a9adb6"/><stop offset="1" stop-color="#3b3d44"/></linearGradient>
<linearGradient id="${id('tip')}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6b4226"/><stop offset=".45" stop-color="#4a2c18"/><stop offset=".62" stop-color="${tipC}"/><stop offset="1" stop-color="${shadeHex(tipC, 1.25)}"/></linearGradient>
<linearGradient id="${id('fer')}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${shadeHex(ferr, 0.92)}"/><stop offset="1" stop-color="${ferr}"/></linearGradient>
<linearGradient id="${id('sh')}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${shadeHex(c.shaft, 0.86)}"/><stop offset=".55" stop-color="${c.shaft}"/><stop offset="1" stop-color="${shadeHex(c.shaft, 1.06)}"/></linearGradient>
<linearGradient id="${id('gold')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4a12"/><stop offset=".28" stop-color="#fff1b8"/><stop offset=".5" stop-color="#e0b04a"/><stop offset=".78" stop-color="#a8761e"/><stop offset="1" stop-color="#4a3008"/></linearGradient>
<linearGradient id="${id('pl')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a5650"/><stop offset=".35" stop-color="#ece6da"/><stop offset=".6" stop-color="#bdb6a8"/><stop offset="1" stop-color="#3d3a36"/></linearGradient>
<linearGradient id="${id('pearl')}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".3" stop-color="#ffd6ec"/><stop offset=".55" stop-color="#d4fff4"/><stop offset=".8" stop-color="#e2dcff"/><stop offset="1" stop-color="#ffffff"/></linearGradient>
<pattern id="${id('fig')}" width="5" height="${r2(H)}" patternUnits="userSpaceOnUse"><path d="M1.2 0Q2.6 ${r2(H * 0.25)} 1.4 ${r2(H * 0.5)}T1.2 ${r2(H)}" stroke="#fff" stroke-width="1.1" fill="none" opacity=".16"/><path d="M3.6 0Q2.3 ${r2(H * 0.3)} 3.8 ${r2(H * 0.55)}T3.6 ${r2(H)}" stroke="#000" stroke-width=".8" fill="none" opacity=".22"/></pattern>
<pattern id="${id('eb')}" width="40" height="3.2" patternUnits="userSpaceOnUse"><path d="M0 .8Q10 .5 20 .9T40 .8" stroke="#000" stroke-width=".55" fill="none" opacity=".4"/><path d="M0 2.3Q12 2.6 24 2.2T40 2.4" stroke="#fff" stroke-width=".3" fill="none" opacity=".1"/></pattern>
<pattern id="${id('nyl')}" width="1.6" height="4" patternUnits="userSpaceOnUse"><rect width="1.6" height="4" fill="${c.wrap}"/><rect width=".55" height="4" fill="#000" opacity=".28"/><rect x=".8" width=".3" height="4" fill="#fff" opacity=".08"/></pattern>
<pattern id="${id('lea')}" width="2.4" height="2.4" patternUnits="userSpaceOnUse"><rect width="2.4" height="2.4" fill="${c.wrap}"/><circle cx=".7" cy=".8" r=".45" fill="#000" opacity=".18"/><circle cx="1.8" cy="1.7" r=".4" fill="#fff" opacity=".06"/></pattern>
<pattern id="${id('lin')}" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="3" height="3" fill="${c.wrap}"/><rect width="3" height="1.1" fill="${shadeHex(c.wrap, 1.55)}" opacity=".55"/><rect y="1.6" width="3" height=".5" fill="#000" opacity=".3"/></pattern>
<pattern id="${id('wov')}" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="${c.wrap}"/><rect x=".2" y=".3" width="1.6" height="1.4" rx=".3" fill="${shadeHex(c.wrap, 1.6)}" opacity=".55"/><rect x="2.3" y="2.2" width="1.4" height="1.6" rx=".3" fill="${shadeHex(c.wrap, 1.6)}" opacity=".55"/><rect x="2.2" y=".2" width="1.6" height="1.6" fill="#000" opacity=".22"/><rect x=".2" y="2.2" width="1.6" height="1.6" fill="#000" opacity=".22"/></pattern>
<pattern id="${id('rop')}" width="3.2" height="3.2" patternUnits="userSpaceOnUse" patternTransform="rotate(-58)"><rect width="3.2" height="3.2" fill="${c.wrap}"/><rect width="3.2" height="1.3" fill="${shadeHex(c.wrap, 1.35)}" opacity=".7"/><rect y=".2" width="3.2" height=".35" fill="#fff" opacity=".25"/><rect y="1.5" width="3.2" height=".7" fill="#000" opacity=".4"/></pattern>
<linearGradient id="${id('vel')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shadeHex(a2, 1.25)}"/><stop offset=".22" stop-color="${c.wrap}"/><stop offset=".5" stop-color="${shadeHex(c.wrap, 0.62)}"/><stop offset=".78" stop-color="${c.wrap}"/><stop offset="1" stop-color="${shadeHex(a2, 1.1)}"/></linearGradient>
<linearGradient id="${id('mtl')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset=".26" stop-color="#fff" stop-opacity=".6"/><stop offset=".42" stop-color="#fff" stop-opacity=".1"/><stop offset=".6" stop-color="#000" stop-opacity=".2"/><stop offset=".78" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></linearGradient>
<pattern id="${id('brs')}" width="30" height="1.1" patternUnits="userSpaceOnUse"><rect width="30" height=".35" fill="#fff" opacity=".18"/><rect y=".6" width="19" height=".25" fill="#000" opacity=".16"/></pattern>
<linearGradient id="${id('gls')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".16" stop-color="#fff" stop-opacity=".06"/><stop offset=".5" stop-color="#000" stop-opacity=".18"/><stop offset=".72" stop-color="#fff" stop-opacity=".2"/><stop offset=".86" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#fff" stop-opacity=".4"/></linearGradient>
<clipPath id="${id('fa')}"><rect x="${r2(fa0 - 2)}" y="0" width="${r2(fl + 4)}" height="${r2(H)}"/></clipPath>
<pattern id="${id('cw')}" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.4" height="2.4" fill="#18181c"/><rect width="1.2" height="1.2" fill="#3a3a44" opacity=".55"/><rect x="1.2" y="1.2" width="1.2" height="1.2" fill="#2a2a32" opacity=".55"/></pattern>
<linearGradient id="${id('brz')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a3c10"/><stop offset=".3" stop-color="#f6d98a"/><stop offset=".55" stop-color="#c89436"/><stop offset="1" stop-color="#4a300a"/></linearGradient>
<linearGradient id="${id('ivy')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a806c"/><stop offset=".3" stop-color="#fbf5e6"/><stop offset=".6" stop-color="#e6dcc4"/><stop offset="1" stop-color="#7a705c"/></linearGradient>
<linearGradient id="${id('blk')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050506"/><stop offset=".3" stop-color="#4a4a52"/><stop offset=".5" stop-color="#16161a"/><stop offset="1" stop-color="#030304"/></linearGradient>
<pattern id="${id('burl')}" width="9" height="7" patternUnits="userSpaceOnUse"><path d="M1 3.5c0-2 3-2.6 3.6-.6S2.2 6 1.4 4.6M5.4 1.2c1.6-.6 3.2.4 2.6 1.8S5.6 3.6 6.2 2.4" stroke="${shadeHex(c.butt, 0.45)}" stroke-width=".55" fill="none" opacity=".75"/><path d="M6 5.6c1-.8 2.4-.2 2.2.9M2.6 .6c.8.4.6 1.2-.2 1.3" stroke="${shadeHex(c.butt, 1.45)}" stroke-width=".4" fill="none" opacity=".5"/><circle cx="4.4" cy="5.2" r=".45" fill="${shadeHex(c.butt, 0.4)}" opacity=".7"/></pattern>
<pattern id="${id('zeb')}" width="5.2" height="${r2(H)}" patternUnits="userSpaceOnUse"><path d="M1.3 0Q2.9 ${r2(H * 0.3)} 1.1 ${r2(H * 0.55)}T1.5 ${r2(H)}" stroke="${shadeHex(c.butt, 0.32)}" stroke-width="1.7" fill="none" opacity=".9"/><path d="M3.9 0Q3 ${r2(H * 0.4)} 4.2 ${r2(H * 0.7)}T3.8 ${r2(H)}" stroke="${shadeHex(c.butt, 0.45)}" stroke-width=".6" fill="none" opacity=".6"/></pattern>
<pattern id="${id('koa')}" width="3.6" height="${r2(H)}" patternUnits="userSpaceOnUse" patternTransform="skewX(-14)"><rect width="1.3" height="${r2(H)}" fill="#ffe2a0" opacity=".26"/><rect x="2.1" width=".9" height="${r2(H)}" fill="#2a1404" opacity=".22"/></pattern>
<pattern id="${id('cbm')}" width="2" height="2" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="${c.butt}"/><rect width="1" height="1" fill="#fff" opacity=".09"/><rect x="1" y="1" width="1" height="1" fill="#fff" opacity=".05"/><rect x="1" width="1" height="1" fill="#000" opacity=".22"/></pattern>
<pattern id="${id('flm')}" width="7" height="${r2(H)}" patternUnits="userSpaceOnUse" patternTransform="skewX(-22)"><rect width="2.6" height="${r2(H)}" fill="#2a1204" opacity=".34"/><rect x="3.4" width="1.3" height="${r2(H)}" fill="#fff0c0" opacity=".3"/></pattern>
<pattern id="${id('cor')}" width="3.4" height="3.4" patternUnits="userSpaceOnUse"><rect width="3.4" height="3.4" fill="${c.wrap}"/><circle cx=".8" cy=".9" r=".5" fill="#000" opacity=".3"/><circle cx="2.4" cy="2.5" r=".45" fill="${shadeHex(c.wrap, 1.7)}" opacity=".75"/><circle cx="2.5" cy=".7" r=".3" fill="${shadeHex(c.wrap, 1.5)}" opacity=".55"/><circle cx=".9" cy="2.6" r=".28" fill="#000" opacity=".22"/></pattern>
<linearGradient id="${id('opl')}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7affd8" stop-opacity=".22"/><stop offset=".3" stop-color="#ff8ad8" stop-opacity=".2"/><stop offset=".6" stop-color="#8ab4ff" stop-opacity=".24"/><stop offset="1" stop-color="#ffe08a" stop-opacity=".2"/></linearGradient>
<pattern id="${id('gat')}" width="3.6" height="3.6" patternUnits="userSpaceOnUse"><rect width="3.6" height="3.6" fill="${shadeHex(c.wrap, 0.55)}"/><rect x=".25" y=".25" width="3.1" height="3.1" rx="1" fill="${c.wrap}"/><path d="M.7 1.2Q1.8 .5 2.9 1.2" stroke="${shadeHex(c.wrap, 1.8)}" stroke-width=".35" fill="none" opacity=".7"/><circle cx="1.8" cy="2.3" r=".32" fill="#000" opacity=".3"/></pattern>
<pattern id="${id('brd')}" width="4.4" height="3" patternUnits="userSpaceOnUse"><rect width="4.4" height="3" fill="${c.wrap}"/><path d="M0 0L2.2 3L4.4 0" stroke="${shadeHex(c.wrap, 1.7)}" stroke-width=".9" fill="none" opacity=".75"/><path d="M0 1.5L2.2 4.5L4.4 1.5M0 -1.5L2.2 1.5L4.4 -1.5" stroke="#000" stroke-width=".6" fill="none" opacity=".34"/></pattern>
<linearGradient id="${id('amb')}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shadeHex(c.butt, 1.55)}"/><stop offset=".35" stop-color="${shadeHex(c.butt, 1.15)}"/><stop offset=".7" stop-color="${shadeHex(c.butt, 0.78)}"/><stop offset="1" stop-color="${shadeHex(c.butt, 0.5)}"/></linearGradient>
<pattern id="${id('lap')}" width="11" height="9" patternUnits="userSpaceOnUse"><rect width="11" height="9" fill="${c.butt}"/><circle cx="2.2" cy="2" r=".42" fill="#f1d27a"/><circle cx="7.4" cy="5.6" r=".5" fill="#f6dc8c"/><circle cx="9.4" cy="1.2" r=".28" fill="#f1d27a"/><circle cx="4.4" cy="7.4" r=".3" fill="#f1d27a"/><circle cx="6.2" cy="2.6" r=".22" fill="#fff"/><path d="M0 6.6Q3 5.4 5.4 7T11 6" stroke="${shadeHex(c.butt, 1.6)}" stroke-width=".35" fill="none" opacity=".55"/></pattern>
<pattern id="${id('snk')}" width="6" height="4.6" patternUnits="userSpaceOnUse"><rect width="6" height="4.6" fill="${c.butt}"/><ellipse cx="1.6" cy="1.4" rx="1.1" ry=".7" fill="${shadeHex(c.butt, 0.38)}" opacity=".85"/><ellipse cx="4.6" cy="3.5" rx="1.2" ry=".72" fill="${shadeHex(c.butt, 0.38)}" opacity=".85"/><circle cx="4.5" cy="1" r=".28" fill="${shadeHex(c.butt, 1.45)}" opacity=".6"/><circle cx="1.4" cy="3.6" r=".25" fill="${shadeHex(c.butt, 1.45)}" opacity=".6"/></pattern>
<linearGradient id="${id('obs')}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shadeHex(c.butt, 0.7)}"/><stop offset=".3" stop-color="${shadeHex(c.accent, 0.42)}"/><stop offset=".55" stop-color="${shadeHex(c.butt, 0.55)}"/><stop offset=".8" stop-color="${shadeHex(c.accent, 0.32)}"/><stop offset="1" stop-color="${shadeHex(c.butt, 0.6)}"/></linearGradient>
<pattern id="${id('pyt')}" width="3.4" height="4.8" patternUnits="userSpaceOnUse"><rect width="3.4" height="4.8" fill="${shadeHex(c.wrap, 0.45)}"/><path d="M1.7 .2L3.2 2.4L1.7 4.6L.2 2.4Z" fill="${shadeHex(c.wrap, 1.25)}" stroke="#000" stroke-width=".28" stroke-opacity=".5"/><path d="M1.7 .9L2.5 2.4L1.7 3.1L.9 2.4Z" fill="${shadeHex(c.wrap, 1.8)}" opacity=".4"/></pattern>
<pattern id="${id('rib')}" width="2.2" height="${r2(H)}" patternUnits="userSpaceOnUse"><rect width="2.2" height="${r2(H)}" fill="${c.wrap}"/><rect width=".7" height="${r2(H)}" fill="${shadeHex(c.wrap, 1.7)}" opacity=".6"/><rect x="1.2" width=".9" height="${r2(H)}" fill="#000" opacity=".45"/></pattern>
<pattern id="${id('mal')}" width="26" height="${r2(H)}" patternUnits="userSpaceOnUse"><rect width="26" height="${r2(H)}" fill="${shadeHex(c.butt, 0.86)}"/>${([[4, 0.28, 8, 1.15], [14, 0.78, 9, 0.95], [22, 0.18, 6, 1.05], [24, 0.95, 5, 0.9]] as const).map(([cx, fy, n, sq]) => { let o = ''; for (let i = n; i >= 1; i--) { const rx = i * 1.3 + (i % 3) * 0.25; o += `<path d="M${r2(cx - rx)} ${r2(H * fy)}Q${r2(cx - rx * 0.7)} ${r2(H * fy - rx * sq * 1.05)} ${r2(cx + rx * 0.15)} ${r2(H * fy - rx * sq * 0.92)}Q${r2(cx + rx * 1.05)} ${r2(H * fy - rx * sq * 0.6)} ${r2(cx + rx)} ${r2(H * fy + rx * 0.1)}Q${r2(cx + rx * 0.8)} ${r2(H * fy + rx * sq)} ${r2(cx - rx * 0.1)} ${r2(H * fy + rx * sq * 0.95)}Q${r2(cx - rx * 1.1)} ${r2(H * fy + rx * sq * 0.7)} ${r2(cx - rx)} ${r2(H * fy)}Z" fill="${shadeHex(c.butt, i % 2 ? 1.12 : 0.7)}"/>`; } return o; }).join('')}</pattern>
<pattern id="${id('dm1')}" width="22" height="3.6" patternUnits="userSpaceOnUse"><path d="M0 .9Q5.5 -.5 11 .9T22 .9" stroke="#fff" stroke-width=".55" fill="none" opacity=".34"/><path d="M0 2.1Q5.5 .7 11 2.1T22 2.1" stroke="#000" stroke-width=".75" fill="none" opacity=".38"/><path d="M0 3.1Q5.5 1.7 11 3.1T22 3.1" stroke="#fff" stroke-width=".3" fill="none" opacity=".22"/></pattern>
<pattern id="${id('dm2')}" width="15" height="${r2(H)}" patternUnits="userSpaceOnUse"><path d="M0 ${r2(H * 0.3)}C5 ${r2(H * 0.1)} 9 ${r2(H * 0.55)} 15 ${r2(H * 0.3)}" stroke="#fff" stroke-width=".7" fill="none" opacity=".2"/><path d="M0 ${r2(H * 0.72)}C4 ${r2(H * 0.9)} 10 ${r2(H * 0.5)} 15 ${r2(H * 0.72)}" stroke="#000" stroke-width=".9" fill="none" opacity=".25"/></pattern>
<pattern id="${id('bey')}" width="11" height="6.6" patternUnits="userSpaceOnUse"><path d="M0 1.2Q5.5 .7 11 1.2M0 4.6Q5.5 5.1 11 4.6" stroke="${shadeHex(c.butt, 0.75)}" stroke-width=".3" fill="none" opacity=".5"/>${([[1.6, 1.9, 0.5], [6.3, 4.4, 0.42], [9.1, 1.4, 0.34], [3.8, 5.6, 0.3]] as const).map(([x, yy, r]) => `<ellipse cx="${x}" cy="${yy}" rx="${r2(r * 1.3)}" ry="${r}" fill="none" stroke="${shadeHex(c.butt, 0.6)}" stroke-width=".28" opacity=".8"/><circle cx="${x}" cy="${yy}" r="${r2(r * 0.35)}" fill="${shadeHex(c.butt, 0.7)}" opacity=".7"/>`).join('')}</pattern>
${[0, 60, 120].map((a, k) => `<pattern id="${id(`mt${k}`)}" width="${[4.2, 5.4, 3.6][k]}" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(${a + 15})"><rect width="${[1.1, 1.5, 0.9][k]}" height="4" fill="#fff" opacity=".2"/><rect x="${[1.8, 2.4, 1.6][k]}" width=".7" height="4" fill="#000" opacity=".3"/></pattern>`).join('')}
<pattern id="${id('shg')}" width="2.4" height="2.1" patternUnits="userSpaceOnUse"><rect width="2.4" height="2.1" fill="${shadeHex(c.wrap, 0.55)}"/>${[[0.6, 0.52], [1.8, 1.57], [-0.6, 1.57], [3, 0.52]].map(([x, yy]) => `<circle cx="${x}" cy="${yy}" r=".56" fill="${shadeHex(c.wrap, 1.45)}"/><circle cx="${r2(x - 0.17)}" cy="${r2(yy - 0.18)}" r=".2" fill="#fff" opacity=".45"/>`).join('')}</pattern>
<pattern id="${id('rtn')}" width="4.8" height="4.8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4.8" height="4.8" fill="${shadeHex(c.wrap, 0.4)}"/><rect y=".5" width="4.8" height="1.5" fill="${shadeHex(c.wrap, 1.3)}"/><rect x="2.9" width="1.5" height="4.8" fill="${shadeHex(c.wrap, 1.1)}"/><rect x="2.9" y=".5" width="1.5" height="1.5" fill="${shadeHex(c.wrap, 1.3)}"/><rect y=".6" width="4.8" height=".35" fill="#fff" opacity=".25"/><rect x="0" y="2.9" width="4.8" height="1.5" fill="${shadeHex(c.wrap, 1.05)}" opacity=".55"/><rect x="2.9" y="2.9" width="1.5" height="1.5" fill="${shadeHex(c.wrap, 1.1)}"/></pattern>
<pattern id="${id('qlt')}" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" fill="${shadeHex(c.wrap, 0.6)}"/><rect x=".35" y=".35" width="3.3" height="3.3" rx="1.1" fill="${c.wrap}"/><rect x=".8" y=".7" width="1.8" height="1.2" rx=".6" fill="${shadeHex(c.wrap, 1.5)}" opacity=".55"/><path d="M0 .12H4M.12 0V4" stroke="${a2}" stroke-width=".22" stroke-dasharray=".5 .4" opacity=".85"/></pattern>
</defs>`;

  // wood grain: straight maple grain on the shaft (long, slightly wandering lines of varying length)
  let grain = '';
  const darkShaft = lum(c.shaft) < 0.35;
  for (let i = 0; i < (shaftK === 'carbon' ? 0 : 6); i++) {
    const yy = y + ((i - 2.5) / 2.8) * tipHalf * 0.75;
    const x0 = X(F.joint) + 6 + ((i * 37) % 23);
    const x1 = X(F.shaft) - 4 - ((i * 53) % 40);
    grain += `<path d="M${r2(x0)} ${r2(yy)} Q${r2(X(0.68 + (i % 3) * 0.04))} ${r2(yy + (i % 2 ? 0.3 : -0.3))} ${r2(x1)} ${r2(y + (yy - y) * 0.82)}" stroke="${darkShaft ? shadeHex(c.shaft, 1.9) : shadeHex(c.shaft, 0.7)}" stroke-width="${i % 3 ? 0.3 : 0.42}" fill="none" opacity="${darkShaft ? 0.3 : 0.42}"/>`;
  }
  // butt material: grain, figure, polish or body by `mat` (straight lines are cheap and read at match scale)
  const lines = (f0: number, f1: number, n: number, col: string, w: number, op: number, wob: number, spread = 0.62) => {
    let o = '';
    for (let i = 0; i < n; i++) {
      const yy = y + ((i - (n - 1) / 2) / Math.max(1, (n - 1) / 2)) * buttHalf * spread * 0.5 * 1.6;
      const wv = (i % 2 ? 1 : -1) * wob;
      o += `<path d="M${r2(X(f0))} ${r2(yy)}Q${r2(X(f0 + (f1 - f0) * (0.3 + (i % 3) * 0.15)))} ${r2(yy + wv)} ${r2(X(f1))} ${r2(yy * 0.98 + y * 0.02)}" stroke="${col}" stroke-width="${w}" fill="none" opacity="${op}"/>`;
    }
    return o;
  };
  const buttGrain = (f0: number, f1: number) => {
    switch (mat) {
      case 'ebony':
        return seg(f0, f1, `url(#${id('eb')})`);
      case 'walnut':
        return seg(f0, f1, `url(#${id('fig')})`) + lines(f0, f1, 3, shadeHex(c.butt, 0.55), 0.5, 0.35, 0.8);
      case 'ash':
        // bold straight cathedral grain
        return lines(f0, f1, 5, shadeHex(c.butt, 0.55), 0.55, 0.45, 0.35) + lines(f0 + (f1 - f0) * 0.2, f1, 2, shadeHex(c.butt, 0.6), 0.4, 0.4, 1.6, 0.3);
      case 'birch': {
        let o = lines(f0, f1, 3, shadeHex(c.butt, 0.82), 0.3, 0.3, 0.2);
        for (let i = 0; i < 9; i++) {
          const x = X(f0 + (f1 - f0) * ((i * 0.618) % 1));
          const yy = y + (((i * 0.37) % 1) - 0.5) * buttHalf * 1.1;
          o += `<path d="M${r2(x)} ${r2(yy)}h1.6" stroke="${shadeHex(c.butt, 0.6)}" stroke-width=".45" opacity=".45"/>`;
        }
        return o;
      }
      case 'cedar':
        // open, reddish grain: wide soft bands and dark lines
        return lines(f0, f1, 3, shadeHex(c.butt, 1.25), 1.6, 0.25, 1.2) + lines(f0, f1, 4, shadeHex(c.butt, 0.5), 0.5, 0.5, 1.4);
      case 'teak':
        return lines(f0, f1, 5, shadeHex(c.butt, 0.45), 0.45, 0.5, 0.6) + lines(f0, f1, 2, shadeHex(c.butt, 1.3), 0.9, 0.22, 0.4, 0.3);
      case 'lacquer':
        return '';
      case 'burl':
        // swirled figure: tight curls and eyes
        return seg(f0, f1, `url(#${id('burl')})`) + lines(f0, f1, 2, shadeHex(c.butt, 0.5), 0.5, 0.3, 1.8);
      case 'zebra':
        // bold dark stripes across the butt
        return seg(f0, f1, `url(#${id('zeb')})`);
      case 'koa':
        // golden curl: shimmering fiddleback bands plus a little dark grain
        return seg(f0, f1, `url(#${id('koa')})`) + lines(f0, f1, 3, shadeHex(c.butt, 0.5), 0.45, 0.4, 0.9);
      case 'carbon':
        // matte weave
        return seg(f0, f1, `url(#${id('cbm')})`);
      case 'metal':
        return seg(f0, f1, `url(#${id('brs')})`) + seg(f0, f1, `url(#${id('mtl')})`);
      case 'stone': {
        const h = buttHalf;
        const x0 = X(f0);
        const x1 = X(f1);
        const L0 = x1 - x0;
        return `<path d="M${r2(x0)} ${r2(y - h * 0.3)}C${r2(x0 + L0 * 0.3)} ${r2(y + h * 0.5)} ${r2(x0 + L0 * 0.55)} ${r2(y - h * 0.6)} ${r2(x1)} ${r2(y + h * 0.2)}" stroke="${shadeHex(c.butt, 0.55)}" stroke-width=".6" fill="none" opacity=".55"/><path d="M${r2(x0 + L0 * 0.2)} ${r2(y + h * 0.5)}C${r2(x0 + L0 * 0.4)} ${r2(y - h * 0.1)} ${r2(x0 + L0 * 0.7)} ${r2(y + h * 0.7)} ${r2(x1)} ${r2(y - h * 0.4)}" stroke="#fff" stroke-width=".5" fill="none" opacity=".45"/>`;
      }
      case 'flame':
        // tiger-striped flame figure: bold slanted bands in dark and light, plus fine grain
        return seg(f0, f1, `url(#${id('flm')})`) + lines(f0, f1, 3, shadeHex(c.butt, 0.5), 0.4, 0.35, 0.8);
      case 'opal':
        // mother-of-pearl: a shifting rainbow sheen over the body colour, with a few bright growth lines
        return seg(f0, f1, `url(#${id('pearl')})`, 'opacity=".55"') + seg(f0, f1, `url(#${id('opl')})`) + lines(f0, f1, 3, '#ffffff', 0.5, 0.35, 1.2);
      case 'rosewood':
        // dense dark-red grain lines with violet streaks
        return lines(f0, f1, 7, shadeHex(c.butt, 0.45), 0.5, 0.55, 0.5, 0.7) + lines(f0, f1, 2, '#6a2a58', 0.9, 0.3, 1.1, 0.4);
      case 'glass':
        return seg(f0, f1, `url(#${id('gls')})`) + `<path d="M${r2(X(f0))} ${r2(y)}L${r2(X(f1))} ${r2(y)}" stroke="${shadeHex(c.butt, 0.6)}" stroke-width="${r2(buttHalf * 0.22)}" opacity=".35"/>`;
      case 'amber': {
        // honey amber: a lit, translucent body with trapped bubbles, a dark fly and a long fracture line
        let o = seg(f0, f1, `url(#${id('amb')})`);
        for (let i = 0; i < 11; i++) {
          const x = X(f0 + (f1 - f0) * (((i * 0.618) % 1) * 0.92 + 0.04));
          const yy = y + (((i * 0.43) % 1) - 0.5) * buttHalf * 1.15;
          const r = 0.4 + (i % 3) * 0.28;
          o += `<circle cx="${r2(x)}" cy="${r2(yy)}" r="${r2(r)}" fill="${i % 4 ? '#fff4c8' : shadeHex(c.butt, 0.35)}" opacity="${i % 4 ? 0.55 : 0.7}"/>`;
        }
        return o + `<path d="M${r2(X(f0 + (f1 - f0) * 0.1))} ${r2(y - buttHalf * 0.3)}L${r2(X(f0 + (f1 - f0) * 0.45))} ${r2(y + buttHalf * 0.15)}L${r2(X(f0 + (f1 - f0) * 0.7))} ${r2(y - buttHalf * 0.05)}L${r2(X(f1))} ${r2(y + buttHalf * 0.4)}" stroke="#fff4c8" stroke-width=".4" fill="none" opacity=".5"/>`;
      }
      case 'lapis':
        // lapis lazuli: deep blue stone with scattered gold pyrite flecks and a few white calcite veins
        return seg(f0, f1, `url(#${id('lap')})`) + lines(f0, f1, 2, '#e8eefc', 0.4, 0.4, 2.2, 0.5);
      case 'snakewood':
        // snakewood: red-brown with dark rosette speckle, like a coiled hide
        return seg(f0, f1, `url(#${id('snk')})`) + lines(f0, f1, 3, shadeHex(c.butt, 0.4), 0.5, 0.35, 0.6);
      case 'obsidian':
        // volcanic glass: near-black with a violet sheen band and conchoidal fracture arcs
        return seg(f0, f1, `url(#${id('obs')})`) + `<path d="M${r2(X(f0 + (f1 - f0) * 0.12))} ${r2(y + buttHalf * 0.45)}Q${r2(X(f0 + (f1 - f0) * 0.3))} ${r2(y - buttHalf * 0.4)} ${r2(X(f0 + (f1 - f0) * 0.5))} ${r2(y + buttHalf * 0.2)}M${r2(X(f0 + (f1 - f0) * 0.5))} ${r2(y - buttHalf * 0.5)}Q${r2(X(f0 + (f1 - f0) * 0.7))} ${r2(y + buttHalf * 0.4)} ${r2(X(f0 + (f1 - f0) * 0.9))} ${r2(y - buttHalf * 0.2)}" stroke="${shadeHex(c.accent, 1.2)}" stroke-width=".45" fill="none" opacity=".5"/>`;
      // ---- V20 materials (built from shades of the butt colour, so any colour works)
      case 'malachite':
        // banded stone: bull's-eye rings in light and deep shades of the butt colour, with botryoidal seams between them
        return seg(f0, f1, `url(#${id('mal')})`) + lines(f0, f1, 2, shadeHex(c.butt, 0.4), 0.5, 0.45, 1.6, 0.9);
      case 'damascus':
        // folded steel: fine rippled laminations over broad swirled layers, with a satin metal sheen
        return seg(f0, f1, `url(#${id('dm2')})`) + seg(f0, f1, `url(#${id('dm1')})`) + seg(f0, f1, `url(#${id('mtl')})`, 'opacity=".45"');
      case 'birdseye':
        // birdseye maple: tiny dark-ringed eyes scattered through soft, light grain
        return lines(f0, f1, 3, shadeHex(c.butt, 1.3), 0.5, 0.3, 0.5) + seg(f0, f1, `url(#${id('bey')})`);
      case 'meteorite':
        // iron meteorite: Widmanstatten crosshatch (three lamella sets at 60 degrees) under a hard metal sheen
        return seg(f0, f1, `url(#${id('mt0')})`) + seg(f0, f1, `url(#${id('mt1')})`) + seg(f0, f1, `url(#${id('mt2')})`) + seg(f0, f1, `url(#${id('mtl')})`, 'opacity=".55"');
      default:
        // maple: long, light, slightly wandering lines
        return lines(f0, f1, 4, shadeHex(c.butt, 1.4), 0.4, T === 0 ? 0.3 : 0.22, 0.6);
    }
  };
  grain += buttGrain(F.ring2, F.forearm) + buttGrain(F.cap, F.sleeve);

  // V10 spliced points: long veneered spears from the wrap ring toward the joint (the strongest silhouette cue
  // at match scale). Side view: 4 points show one full point and two edge halves, 6 points two full and two edges.
  let points = '';
  if (pts) {
    const xb = X(F.ring2);
    const xa = at(0.86);
    const hb = half(xb);
    const ha = half(xa);
    const spear = (yc: number, hw: number) => {
      const ya = y + ((yc - y) * ha) / hb;
      const v = 0.8;
      return (
        `<path d="M${r2(xb)} ${r2(yc - hw - v)}L${r2(xa + 2.2)} ${r2(ya)}L${r2(xb)} ${r2(yc + hw + v)}Z" fill="${a2}"/>` +
        `<path d="M${r2(xb)} ${r2(yc - hw)}L${r2(xa)} ${r2(ya)}L${r2(xb)} ${r2(yc + hw)}Z" fill="${c.accent}"/>`
      );
    };
    if (pts === 4) points = spear(y, hb * 0.6) + spear(y - hb, hb * 0.4) + spear(y + hb, hb * 0.4);
    else points = spear(y - hb * 0.5, hb * 0.38) + spear(y + hb * 0.5, hb * 0.38) + spear(y - hb, hb * 0.16) + spear(y + hb, hb * 0.16);
  }

  // inlay finish: basic cues have painted decals (flat, a little muted); premium inlays are pearl with a sheen;
  // legendary inlays are pearl framed in gold wire
  let inlay = deco;
  const broad = ['velvet', 'relay', 'tile', 'slate', 'kiln', 'growth', 'deck', 'postcard', 'grain', 'eight', 'deco', 'sunburst', 'bargello', 'mesa', 'skyline'].includes(pattern ?? '');
  if (T === 0) inlay = `<g opacity=".82">${deco}</g>`;
  else if (T >= 2 && deco && !broad) {
    const sheen = deco.replace(/fill="(?!none)[^"]*"/g, `fill="url(#${id('pearl')})"`).replace(/stroke="[^"]*"/g, `stroke="url(#${id('pearl')})"`);
    inlay = `${deco}<g opacity="${T >= 3 ? 0.2 : 0.3}">${sheen}</g>`;
    if (T >= 3) inlay += `<g opacity=".9">${deco.replace(/fill="(?!none)[^"]*"/g, 'fill="none"').replace(/stroke(-width|-linejoin)?="[^"]*"/g, '').replace(/\/>/g, ` stroke="url(#${id('gold')})" stroke-width=".45"/>`)}</g>`;
  }

  // sleeve points: premium and legendary butts carry a set of pearl / gold diamonds in the sleeve
  let sleeve = '';
  if (sleeveK === 'checker') {
    // a two-row checker of accent and butt colour, framed by thin accent rings
    const x0 = X(F.cap) + 1.2;
    const x1 = X(F.sleeve) - 1.2;
    const n = 9;
    const w = (x1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const x = x0 + i * w;
      const h = half(x);
      for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) sleeve += `<rect x="${r2(x)}" y="${r2(j ? y : y - h)}" width="${r2(w)}" height="${r2(h)}" fill="${c.accent}"/>`;
    }
    sleeve += seg(F.cap + 0.002, F.cap + 0.004, c.accent) + seg(F.sleeve - 0.004, F.sleeve - 0.002, c.accent);
  } else if (sleeveK === 'stack') {
    // stacked leather rings with dark seams
    const x0 = X(F.cap);
    const x1 = X(F.sleeve);
    const n = 16;
    for (let i = 0; i < n; i++) {
      const xa = x0 + ((x1 - x0) * i) / n;
      const xb = x0 + ((x1 - x0) * (i + 1)) / n;
      sleeve += seg(xa / len, xb / len, shadeHex(c.butt, i % 2 ? 0.78 : 1.12)) + seg(xb / len - 0.0008, xb / len, '#000', 'opacity=".4"');
    }
  } else if (T >= 2) {
    for (let i = 0; i < 3; i++) {
      const x = X(F.cap) + (X(F.sleeve) - X(F.cap)) * ((i + 0.5) / 3);
      const h = half(x) * 0.5;
      const w = (X(F.sleeve) - X(F.cap)) / 9;
      sleeve += `<path d="M${r2(x - w)} ${r2(y)}L${r2(x)} ${r2(y - h)}L${r2(x + w)} ${r2(y)}L${r2(x)} ${r2(y + h)}Z" fill="url(#${id(T >= 3 ? 'gold' : 'pearl')})" opacity=".9"/>`;
    }
  }

  // trim rings: plastic on basic cues, nickel silver on standard and premium, gold on legendary
  const metal = T === 0 ? `url(#${id('pl')})` : T >= 3 ? `url(#${id('gold')})` : `url(#${id('met')})`;
  const ring = (f0: number, f1: number) => {
    const m = f0 + (f1 - f0) * 0.5;
    if (T === 0) return seg(f0, f1, metal) + seg(f0 + (f1 - f0) * 0.35, f0 + (f1 - f0) * 0.65, c.accent, 'opacity=".75"');
    if (T >= 2) return seg(f0, f1, metal) + seg(m - (f1 - f0) * 0.18, m + (f1 - f0) * 0.18, '#0c0a10', 'opacity=".75"') + seg(m - (f1 - f0) * 0.08, m + (f1 - f0) * 0.08, c.accent);
    return seg(f0, f1, metal) + seg(f0 + (f1 - f0) * 0.4, f0 + (f1 - f0) * 0.6, c.accent, 'opacity=".9"');
  };
  // wrap: nylon on basic, Irish linen on standard and premium, stitched leather on legendary
  const GRIP: Record<string, string> = { nylon: 'nyl', linen: 'lin', leather: 'lea', woven: 'wov', rope: 'rop', velvet: 'vel', cork: 'cor', braid: 'brd', gator: 'gat', python: 'pyt', ribbed: 'rib', shagreen: 'shg', rattan: 'rtn', quilted: 'qlt' };
  let wrapFill = `url(#${id(GRIP[grip] ?? 'lin')})`;
  let stitch = '';
  if (grip === 'wrapless') {
    // no wrap: the butt material runs straight through
    wrapFill = c.butt;
    stitch = buttGrain(F.ring1, F.wrap);
  } else if (grip === 'stacked') {
    // stacked leather washers in two tones with fine dark seams and an occasional accent washer
    wrapFill = c.wrap;
    const n = 27;
    for (let i = 0; i < n; i++) {
      const fa = F.ring1 + ((F.wrap - F.ring1) * i) / n;
      const fb = F.ring1 + ((F.wrap - F.ring1) * (i + 1)) / n;
      stitch += seg(fa, fb, i % 9 === 4 ? c.accent : shadeHex(c.wrap, i % 2 ? 0.86 : 1.22)) + seg(fb - 0.0005, fb, '#000', 'opacity=".35"');
    }
  }
  if (grip === 'rope') {
    // twisted strands: soft dark grooves between the turns
    for (let i = 0; i < 14; i++) {
      const x = X(F.ring1) + ((X(F.wrap) - X(F.ring1)) * (i + 0.5)) / 14;
      const h = half(x);
      stitch += `<path d="M${r2(x - h * 0.5)} ${r2(y + h)}L${r2(x + h * 0.5)} ${r2(y - h)}" stroke="#000" stroke-width=".35" opacity=".35"/>`;
    }
  }
  if (grip === 'leather') {
    for (const s of [-1, 1]) {
      const x0 = X(F.ring1) + 1.5;
      const x1 = X(F.wrap) - 1.5;
      const y0 = y + s * (half(x0) - 1.1);
      const y1 = y + s * (half(x1) - 1.1);
      stitch += `<path d="M${r2(x0)} ${r2(y0)}L${r2(x1)} ${r2(y1)}" stroke="${c.accent}" stroke-width=".5" stroke-dasharray="1.6 1.1" opacity=".85"/>`;
    }
  }
  // joint collar: plain on basic, steel on the rest; premium and legendary get accent-trimmed steel / gold edges
  const JOINT: Record<string, string> = { steel: `url(#${id('met')})`, brass: `url(#${id('brz')})`, ivory: `url(#${id('ivy')})`, black: `url(#${id('blk')})` };
  const collar = jointK
    ? seg(F.forearm, F.joint, JOINT[jointK]) + seg(F.forearm + 0.004, F.forearm + 0.007, c.accent) + seg(F.joint - 0.006, F.joint - 0.003, c.accent)
    : T === 0
      ? seg(F.forearm, F.joint, '#1d1b20') + seg(F.forearm + 0.005, F.forearm + 0.008, c.accent, 'opacity=".7"')
      : seg(F.forearm, F.joint, `url(#${id('met')})`) +
        seg(F.forearm + 0.004, F.forearm + 0.008, T >= 3 ? `url(#${id('gold')})` : c.accent) +
        seg(F.joint - 0.006, F.joint - 0.003, T >= 3 ? `url(#${id('gold')})` : c.accent) +
        (T >= 2 ? seg(F.forearm + 0.01, F.forearm + 0.012, '#000', 'opacity=".35"') : '');
  // the hairline gap where the shaft meets the collar
  const gap = seg(F.joint, F.joint + 0.0015, '#000', 'opacity=".45"');
  // tip: layered leather on premium and legendary (laminations read as fine dark lines)
  // chalk: a dusty crown on the tip face and a few grains just behind it
  let chalk = '';
  {
    const x1 = len;
    const h = tipHalf;
    chalk += `<path d="M${r2(x1 - 0.9)} ${r2(y - h)}L${r2(x1)} ${r2(y - h)}L${r2(x1)} ${r2(y + h)}L${r2(x1 - 0.9)} ${r2(y + h)}Z" fill="${shadeHex(tipC, 1.3)}" opacity=".75"/>`;
    for (let i = 0; i < 4; i++) chalk += `<circle cx="${r2(x1 - 1.6 - i * 0.9)}" cy="${r2(y + (((i * 0.61) % 1) - 0.5) * h * 1.3)}" r=".3" fill="${shadeHex(tipC, 1.4)}" opacity=".6"/>`;
  }
  let layers = '';
  if (T >= 2) for (const k of [0.25, 0.45]) layers += seg(F.ferrule + (1 - F.ferrule) * k, F.ferrule + (1 - F.ferrule) * k + 0.0008, '#000', 'opacity=".35"');
  // gloss: lacquered butts read glossier the better the cue (a second, butt-only highlight)
  const glossy = ['lacquer', 'ebony', 'glass', 'metal', 'stone', 'amber', 'obsidian', 'lapis', 'malachite', 'meteorite'].includes(mat);
  const gloss2 =
    T >= 2 || glossy
      ? `<path d="M${r2(X(F.cap))} ${r2(y - half(X(F.cap)) * 0.3)}L${r2(X(F.forearm))} ${r2(y - half(X(F.forearm)) * 0.3)}" stroke="#fff" stroke-width="${r2(buttHalf * (glossy ? 0.13 : T >= 3 ? 0.16 : 0.1))}" stroke-linecap="round" opacity="${glossy ? 0.5 : T >= 3 ? 0.32 : 0.2}"/>`
      : '';
  const bumper = T >= 3 ? seg(0, F.bumper, '#121014') + seg(F.bumper - 0.002, F.bumper, `url(#${id('gold')})`) : seg(0, F.bumper, T === 0 ? '#2a2628' : '#121014');
  const unlit = `${defs}
<g clip-path="url(#${id('c')})">
${bumper}
${seg(F.bumper, F.cap, T === 0 ? shadeHex(c.butt, 0.7) : shadeHex(c.butt, 0.55))}
${seg(F.cap, F.sleeve, c.butt)}
${T === 0 ? '' : seg(F.cap + 0.004, F.cap + 0.007, T >= 3 ? `url(#${id('gold')})` : c.accent)}
${ring(F.sleeve, F.ring1)}
${seg(F.ring1, F.wrap, wrapFill)}
${stitch}
${ring(F.wrap, F.ring2)}
${seg(F.ring2, F.forearm, c.butt)}
${grain}
${sleeve}
<g clip-path="url(#${id('fa')})">${points}${ink}${inlay}${inlayGlint}</g>
${collar}
${seg(F.joint, F.shaft, shaftK === 'carbon' ? `url(#${id('cw')})` : `url(#${id('sh')})`)}
${shaftK === 'carbon' ? seg(F.joint + 0.0015, F.joint + 0.0075, c.accent) + seg(F.joint + 0.009, F.joint + 0.0105, c.accent, 'opacity=".7"') : ''}
${gap}
${seg(F.shaft, F.ferrule, `url(#${id('fer')})`)}
${seg(F.ferrule, 1, `url(#${id('tip')})`)}
${seg(F.shaft, F.shaft + 0.0022, '#2a1a0a', 'opacity=".6"')}
${seg(F.ferrule - 0.0018, F.ferrule, '#2a1a0a', 'opacity=".55"')}
${seg(F.shaft + 0.0034, F.ferrule - 0.0036, '#fff', 'opacity=".22"')}
${seg(1 - 0.0042, 1, shadeHex(tipC, 1.55), 'opacity=".6"')}
${T === 0 ? seg(F.cap + 0.004, F.cap + 0.0075, c.accent, 'opacity=".8"') : ''}
${seg(F.cap + 0.0095, F.cap + 0.0112, shadeHex(c.accent, 0.55), 'opacity=".7"')}
${layers}
${chalk}
`;
  const lightIn = `<path d="${sil}" fill="url(#${id('cyl')})"/>
<path d="M${r2(X(F.cap))} ${r2(y - half(X(F.cap)) * 0.55)}L${r2(len - 2)} ${r2(y - half(len - 2) * 0.55)}" stroke="#fff" stroke-width="${r2(Math.max(0.45, tipHalf * 0.22))}" stroke-linecap="round" opacity="${T === 0 ? 0.4 : 0.55}"/>
${gloss2}
`;
  const edge = `<path d="${sil}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width=".45"/>`;
  const body = `${unlit}${lightIn}</g>
${edge}`;
  // V21: the Cue Studio rolls the unlit body under a fixed light (the shading, highlights and outline stay put)
  return { body, h: H, unlit: `${unlit}</g>`, light: `<g clip-path="url(#${id('c')})">${lightIn}</g>${edge}` };
}

/** full standalone SVG (for rasterising into the match sprite) */
export function cueSvgString(c: CueColors, pattern: string | undefined, g: CueGeom, uid: string, tier: CueTier = 'standard', build: CueBuild = {}): { svg: string; w: number; h: number } {
  const { body, h } = cueMarkup(c, pattern, g, uid, tier, build);
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g.len} ${r2(h)}" width="${g.len}" height="${r2(h)}">${body}</svg>`, w: g.len, h };
}
