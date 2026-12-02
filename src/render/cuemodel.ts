/**
 * One cue model for the whole game. The Cue Locker shows it as inline SVG and the match rasterises the
 * same markup once into a sprite, so the cue you buy is the cue you play with.
 *
 * Built like a real two-piece cue, butt end at x = 0 and tip at x = len:
 * bumper, butt cap, sleeve, trim ring, linen wrap, trim ring, forearm (inlays), joint collar,
 * maple shaft, ivory ferrule, leather tip with a chalked crown.
 */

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
 *   basic     price under 300 (house cue, starter shelf)
 *   standard  300-599
 *   premium   600-999, or earned from a rival, technique track, ledger, drills, streak or milestone
 *   legendary 1000 and up, or a cup / Club Night / Ranked title cue
 */
export type CueTier = 'basic' | 'standard' | 'premium' | 'legendary';

export function cueTier(it: { price: number; earn?: { kind: string } }): CueTier {
  if (it.earn) {
    if (['cup', 'night', 'rank', 'rivals'].includes(it.earn.kind)) return 'legendary';
    return 'premium';
  }
  if (it.price >= 1000) return 'legendary';
  if (it.price >= 600) return 'premium';
  if (it.price >= 300) return 'standard';
  return 'basic';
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
const F = {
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
export function cueMarkup(c: CueColors, pattern: string | undefined, g: CueGeom, uid: string, tier: CueTier = 'standard'): { body: string; h: number } {
  const T = tier === 'basic' ? 0 : tier === 'standard' ? 1 : tier === 'premium' ? 2 : 3;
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
    default: {
      // a plain cue gets classic four-point inlays: veneered spears from the wrap ring toward the joint
      for (const s of [-1, 1]) {
        const h0 = half(fa0) * 0.95;
        const tipX = at(0.78);
        deco += `<path d="M${r2(fa0)} ${r2(y + s * h0)}L${r2(tipX)} ${r2(y + s * 0.2)}L${r2(fa0)} ${r2(y + s * 0.1)}Z" fill="${shadeHex(c.accent, 0.6)}"/><path d="M${r2(fa0)} ${r2(y + s * h0 * 0.82)}L${r2(tipX - 3)} ${r2(y + s * 0.35)}L${r2(fa0)} ${r2(y + s * 0.4)}Z" fill="${c.accent}"/>`;
      }
    }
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
</defs>`;

  // wood grain: straight maple grain on the shaft (long, slightly wandering lines of varying length)
  let grain = '';
  for (let i = 0; i < 6; i++) {
    const yy = y + ((i - 2.5) / 2.8) * tipHalf * 0.75;
    const x0 = X(F.joint) + 6 + ((i * 37) % 23);
    const x1 = X(F.shaft) - 4 - ((i * 53) % 40);
    grain += `<path d="M${r2(x0)} ${r2(yy)} Q${r2(X(0.68 + (i % 3) * 0.04))} ${r2(yy + (i % 2 ? 0.3 : -0.3))} ${r2(x1)} ${r2(y + (yy - y) * 0.82)}" stroke="${shadeHex(c.shaft, 0.7)}" stroke-width="${i % 3 ? 0.3 : 0.42}" fill="none" opacity=".42"/>`;
  }
  // butt grain: plain maple shows long light lines; better woods get figure (premium) or ebony streaks (legendary)
  const buttGrain = (f0: number, f1: number) => {
    if (T >= 3) return seg(f0, f1, `url(#${id('eb')})`);
    if (T === 2) return seg(f0, f1, `url(#${id('fig')})`);
    let gl = '';
    for (let i = 0; i < 4; i++) {
      const yy = y + ((i - 1.5) / 2) * buttHalf * 0.6;
      gl += `<path d="M${r2(X(f0))} ${r2(yy)} Q${r2(X((f0 + f1) / 2))} ${r2(yy + (i % 2 ? 0.6 : -0.6))} ${r2(X(f1))} ${r2(yy * 0.98 + y * 0.02)}" stroke="${shadeHex(c.butt, 1.4)}" stroke-width=".4" fill="none" opacity="${T === 0 ? 0.3 : 0.22}"/>`;
    }
    return gl;
  };
  grain += buttGrain(F.ring2, F.forearm) + buttGrain(F.cap, F.sleeve);

  // inlay finish: basic cues have painted decals (flat, a little muted); premium inlays are pearl with a sheen;
  // legendary inlays are pearl framed in gold wire
  let inlay = deco;
  if (T === 0) inlay = `<g opacity=".82">${deco}</g>`;
  else if (T >= 2 && deco) {
    const sheen = deco.replace(/fill="(?!none)[^"]*"/g, `fill="url(#${id('pearl')})"`).replace(/stroke="[^"]*"/g, `stroke="url(#${id('pearl')})"`);
    inlay = `${deco}<g opacity="${T >= 3 ? 0.2 : 0.3}">${sheen}</g>`;
    if (T >= 3) inlay += `<g opacity=".9">${deco.replace(/fill="(?!none)[^"]*"/g, 'fill="none"').replace(/stroke(-width|-linejoin)?="[^"]*"/g, '').replace(/\/>/g, ` stroke="url(#${id('gold')})" stroke-width=".45"/>`)}</g>`;
  }

  // sleeve points: premium and legendary butts carry a set of pearl / gold diamonds in the sleeve
  let sleeve = '';
  if (T >= 2) {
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
  const wrapFill = T === 0 ? `url(#${id('nyl')})` : T >= 3 ? `url(#${id('lea')})` : `url(#${id('lin')})`;
  let stitch = '';
  if (T >= 3) {
    for (const s of [-1, 1]) {
      const x0 = X(F.ring1) + 1.5;
      const x1 = X(F.wrap) - 1.5;
      const y0 = y + s * (half(x0) - 1.1);
      const y1 = y + s * (half(x1) - 1.1);
      stitch += `<path d="M${r2(x0)} ${r2(y0)}L${r2(x1)} ${r2(y1)}" stroke="${c.accent}" stroke-width=".5" stroke-dasharray="1.6 1.1" opacity=".85"/>`;
    }
  }
  // joint collar: plain on basic, steel on the rest; premium and legendary get accent-trimmed steel / gold edges
  const collar =
    T === 0
      ? seg(F.forearm, F.joint, '#1d1b20') + seg(F.forearm + 0.005, F.forearm + 0.008, c.accent, 'opacity=".7"')
      : seg(F.forearm, F.joint, `url(#${id('met')})`) +
        seg(F.forearm + 0.004, F.forearm + 0.008, T >= 3 ? `url(#${id('gold')})` : c.accent) +
        seg(F.joint - 0.006, F.joint - 0.003, T >= 3 ? `url(#${id('gold')})` : c.accent) +
        (T >= 2 ? seg(F.forearm + 0.01, F.forearm + 0.012, '#000', 'opacity=".35"') : '');
  // the hairline gap where the shaft meets the collar
  const gap = seg(F.joint, F.joint + 0.0015, '#000', 'opacity=".45"');
  // tip: layered leather on premium and legendary (laminations read as fine dark lines)
  let layers = '';
  if (T >= 2) for (const k of [0.25, 0.45]) layers += seg(F.ferrule + (1 - F.ferrule) * k, F.ferrule + (1 - F.ferrule) * k + 0.0008, '#000', 'opacity=".35"');
  // gloss: lacquered butts read glossier the better the cue (a second, butt-only highlight)
  const gloss2 =
    T >= 2
      ? `<path d="M${r2(X(F.cap))} ${r2(y - half(X(F.cap)) * 0.3)}L${r2(X(F.forearm))} ${r2(y - half(X(F.forearm)) * 0.3)}" stroke="#fff" stroke-width="${r2(buttHalf * (T >= 3 ? 0.16 : 0.1))}" stroke-linecap="round" opacity="${T >= 3 ? 0.32 : 0.2}"/>`
      : '';
  const bumper = T >= 3 ? seg(0, F.bumper, '#121014') + seg(F.bumper - 0.002, F.bumper, `url(#${id('gold')})`) : seg(0, F.bumper, T === 0 ? '#2a2628' : '#121014');
  const body = `${defs}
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
${inlay}
${collar}
${seg(F.joint, F.shaft, `url(#${id('sh')})`)}
${gap}
${seg(F.shaft, F.ferrule, `url(#${id('fer')})`)}
${seg(F.ferrule, 1, `url(#${id('tip')})`)}
${layers}
<path d="${sil}" fill="url(#${id('cyl')})"/>
<path d="M${r2(X(F.cap))} ${r2(y - half(X(F.cap)) * 0.55)}L${r2(len - 2)} ${r2(y - half(len - 2) * 0.55)}" stroke="#fff" stroke-width="${r2(Math.max(0.45, tipHalf * 0.22))}" stroke-linecap="round" opacity="${T === 0 ? 0.4 : 0.55}"/>
${gloss2}
</g>
<path d="${sil}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width=".45"/>`;
  return { body, h: H };
}

/** full standalone SVG (for rasterising into the match sprite) */
export function cueSvgString(c: CueColors, pattern: string | undefined, g: CueGeom, uid: string, tier: CueTier = 'standard'): { svg: string; w: number; h: number } {
  const { body, h } = cueMarkup(c, pattern, g, uid, tier);
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g.len} ${r2(h)}" width="${g.len}" height="${r2(h)}">${body}</svg>`, w: g.len, h };
}
