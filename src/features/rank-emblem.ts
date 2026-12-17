/**
 * V23 ranked emblems: procedural metallic SVG crests, no image files.
 *
 * Five rank crests (Chalk, Hustler, Shark, Phantom, Legend) and a mystery crest ('?'), each with its own
 * silhouette so they read apart at 24 px: an octagon (Chalk), a hexagon on crossed cues (Hustler), a finned
 * heater shield (Shark), a winged diamond (Phantom) and a sunburst medallion with a crown (Legend).
 *
 * Layers, back to front: per-rank pieces behind the body, a metal rim (four-stop metallic gradient), an inner
 * bevel, the enamel plate, the motif, a faceted gem core, a rim light, a gloss, the glint band (moves by
 * transform and opacity only while `shine` is set; its clip is the one per-emblem id) and, when `pips` is given, three division gems under the crest.
 *
 * Gradients and clip paths are shared: one hidden defs sprite is added to the document on first use, and every
 * emblem points at it (ids are letters and dashes only, so no id can read as a rating in a text-based leak check).
 * Each emblem still carries its own tiny fallback fills, so it reads if the sprite is missing (tests, a detached
 * copy).
 */
import { rankById, RANKS, type Rank } from '../game/rating';
import { esc } from '../ui/screens';

/** blend two #rrggbb colours (t = share of b) */
export function mix(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a);
  const y = p(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

type Key = 'chalk' | 'hustler' | 'shark' | 'phantom' | 'legend' | 'mystery';

/** metal (highlight, light, mid, deep) and gem colour per crest */
const METAL: Record<Key, [string, string, string, string, string]> = {
  chalk: ['#f6f9ff', '#cdd9f5', '#8b9fd4', '#323d68', '#a9bdff'],
  hustler: ['#fff3d2', '#ffc46b', '#c97a22', '#55300e', '#ffb347'],
  shark: ['#ecfffc', '#8ff3e6', '#26ad9e', '#0b4442', '#49e4d2'],
  phantom: ['#f7f0ff', '#cfb4ff', '#8456dc', '#2a1758', '#c39bff'],
  legend: ['#fff7d8', '#ffd36b', '#d98d22', '#5e330c', '#ff7eb6'],
  mystery: ['#ebe3ff', '#b3a3d9', '#76669f', '#2b2244', '#b3a3d9'],
};

/** outer silhouettes in a 64x64 box */
const SHAPE: Record<Key, string> = {
  chalk: 'M21 4h22l17 17v22L43 60H21L4 43V21Z',
  hustler: 'M32 3 57 17.5v29L32 61 7 46.5v-29Z',
  shark: 'M9 7h46v26c0 14-10 22-23 28C19 55 9 47 9 33Z',
  phantom: 'M32 2 59 32 32 62 5 32Z',
  legend: 'M32 2l4.6 6.8 8-2.6 1.9 8.2 8.3 1-1 8.4 7 4.6-4.3 7.1 4.3 7.1-7 4.6 1 8.4-8.3 1-1.9 8.2-8-2.6L32 62l-4.6-6.8-8 2.6-1.9-8.2-8.3-1 1-8.4-7-4.6 4.3-7.1-4.3-7.1 7-4.6-1-8.4 8.3-1 1.9-8.2 8 2.6Z',
  mystery: 'M32 3 57 17.5v29L32 61 7 46.5v-29Z',
};

/** pieces behind the body, drawn in the rank metal (m = metal fill, d = deep edge, a = gem colour) */
function back(k: Key, m: string, d: string, a: string): string {
  switch (k) {
    case 'hustler':
      // two cues crossing behind the hexagon, tips out
      return `<path d="M3 59 61 5M61 59 3 5" stroke="${d}" stroke-width="5.4" stroke-linecap="round"/><path d="M3 59 61 5M61 59 3 5" stroke="${m}" stroke-width="3.4" stroke-linecap="round"/><path d="M58.4 7.4 61 5M5.6 7.4 3 5" stroke="#f4ead8" stroke-width="3.4" stroke-linecap="round"/>`;
    case 'shark':
      return `<path d="M10 15 .8 31.5 10 35Z" fill="${m}" stroke="${d}" stroke-width=".9"/><path d="M54 15l9.2 16.5L54 35Z" fill="${m}" stroke="${d}" stroke-width=".9"/>`;
    case 'phantom':
      // swept wings and a faint orbit
      return `<path d="M16 24C9 21 4 15 1.5 8 9 11 15 14 21 20ZM48 24c7-3 12-9 14.5-16C55 11 49 14 43 20Z" fill="${m}" stroke="${d}" stroke-width=".8"/><path d="M14 30C8 29 3.6 26 1 22c5 .6 10 2.2 15 4.8ZM50 30c6-1 10.4-4 13-8-5 .6-10 2.2-15 4.8Z" fill="${m}" opacity=".8"/>`;
    case 'chalk':
      return '';
    case 'legend':
      return `<circle cx="32" cy="32" r="31.5" fill="none" stroke="${a}" stroke-width=".7" stroke-dasharray="1.2 2.4" opacity=".7"/>`;
    default:
      return '';
  }
}

/** a faceted gem centred on (x, y), radius r, filled from the shared gem gradient */
function gem(x: number, y: number, r: number, g: string, fb: string): string {
  const pt = (n: number, rr: number, off = 0) =>
    Array.from({ length: n }, (_, i) => {
      const t = ((i + off) / n) * Math.PI * 2 - Math.PI / 2;
      return `${(x + Math.cos(t) * rr).toFixed(1)} ${(y + Math.sin(t) * rr).toFixed(1)}`;
    });
  const o = pt(8, r, 0.5);
  const t = pt(8, r * 0.52, 0.5);
  const facets = o.map((p, i) => `M${p}L${t[i]}`).join('');
  return `<path d="M${o.join('L')}Z" fill="${fb}" style="fill:url(#${g}-g)" stroke="#120a20" stroke-width=".7"/><path d="${facets}" stroke="#fff" stroke-width=".35" opacity=".45"/><path d="M${t.join('L')}Z" fill="#fff" opacity=".22"/><path d="M${(x - r * 0.34).toFixed(1)} ${(y - r * 0.62).toFixed(1)}l${(r * 0.12).toFixed(2)} ${(r * 0.28).toFixed(2)} ${(r * 0.28).toFixed(2)} ${(r * 0.12).toFixed(2)}-${(r * 0.28).toFixed(2)} ${(r * 0.12).toFixed(2)}-${(r * 0.12).toFixed(2)} ${(r * 0.28).toFixed(2)}-${(r * 0.12).toFixed(2)}-${(r * 0.28).toFixed(2)}-${(r * 0.28).toFixed(2)}-${(r * 0.12).toFixed(2)} ${(r * 0.28).toFixed(2)}-${(r * 0.12).toFixed(2)}Z" fill="#fff"/>`;
}

/** the motif on the plate (m = metal fill, l = light metal, d = deep, a = gem colour) */
function motif(k: Key, g: string, m: string, l: string, d: string, a: string): string {
  switch (k) {
    case 'chalk':
      // a chalk cube, gem set in its top face
      return `<path d="M32 15 46 22.6 32 30.2 18 22.6Z" fill="${l}"/><path d="M18 22.6 32 30.2V47L18 39.4Z" fill="${m}"/><path d="M46 22.6 32 30.2V47l14-7.6Z" fill="${d}"/><path d="M18 22.6 32 30.2 46 22.6M32 30.2V47" stroke="#fff" stroke-width=".6" opacity=".4" fill="none"/>${gem(32, 22.6, 4.4, g, a)}<g fill="${l}" stroke="${d}" stroke-width=".5"><circle cx="22.5" cy="8.3" r="1.3"/><circle cx="41.5" cy="8.3" r="1.3"/><circle cx="22.5" cy="55.7" r="1.3"/><circle cx="41.5" cy="55.7" r="1.3"/></g>`;
    case 'hustler':
      // a coin rim with the amber gem in the middle and a cue-tip chevron above
      return `<circle cx="32" cy="32" r="14.5" fill="none" stroke="${m}" stroke-width="3"/><circle cx="32" cy="32" r="14.5" fill="none" stroke="${l}" stroke-width=".8" opacity=".8"/><path d="M24 18.5 32 13l8 5.5" fill="none" stroke="${l}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M22.5 46 32 51l9.5-5" fill="none" stroke="${m}" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>${gem(32, 32, 9.2, g, a)}`;
    case 'shark':
      // a dorsal fin cutting the waterline
      return `<path d="M18.5 42.5C26 39.5 30 29 32.5 13.5 38.5 25 43.5 34.5 47 42.5Z" fill="${m}"/><path d="M32.5 13.5C30 29 26 39.5 18.5 42.5c6.6-1.8 10.6-6 13.3-12.5Z" fill="${l}" opacity=".75"/><path d="M13 45.5q4.75-3.4 9.5 0t9.5 0 9.5 0 9.5 0" stroke="${l}" stroke-width="2.4" stroke-linecap="round" fill="none"/><path d="M16 50.6q4-2.8 8 0t8 0 8 0 8 0" stroke="${a}" stroke-width="1.4" stroke-linecap="round" fill="none" opacity=".7"/>${gem(34.5, 32, 4.2, g, a)}`;
    case 'phantom':
      // an eye of light: a marquise gem between two crescent lids
      return `<path d="M14.5 32C19 23 25 19.5 32 19.5S45 23 49.5 32C45 41 39 44.5 32 44.5S19 41 14.5 32Z" fill="#0b0618" stroke="${m}" stroke-width="2"/><path d="M14.5 32C19 23 25 19.5 32 19.5S45 23 49.5 32" fill="none" stroke="${l}" stroke-width=".8"/>${gem(32, 32, 8.4, g, a)}<path d="M32 12v4M32 48v4M20 15.5l2 3.4M44 15.5l-2 3.4" stroke="${l}" stroke-width="1.4" stroke-linecap="round" opacity=".75"/>`;
    case 'legend':
      // a crown over the brilliant, laurel sprigs either side
      return `<path d="M32 32 22 9h20ZM32 32l23 2-6 13ZM32 32 9 34l6 13Z" fill="${a}" opacity=".12"/><path d="M17.5 38 15.5 20.5l9 7.8L32 15.5l7.5 12.8 9-7.8-2 17.5Z" fill="${m}" stroke="${d}" stroke-width=".8" stroke-linejoin="round"/><path d="M17.5 38 15.5 20.5l9 7.8L32 15.5V38Z" fill="${l}" opacity=".55"/><rect x="17.5" y="39.5" width="29" height="4.6" rx="1.4" fill="${m}" stroke="${d}" stroke-width=".7"/><circle cx="15.5" cy="20" r="2" fill="${l}"/><circle cx="48.5" cy="20" r="2" fill="${l}"/><circle cx="32" cy="14.5" r="2.2" fill="${l}"/><path d="M13 47c-2-5-2.2-10 0-15M51 47c2-5 2.2-10 0-15" stroke="${l}" stroke-width="1.1" fill="none" stroke-linecap="round"/><path d="M12.6 43q-3-1-3.4-4.4 3 .6 3.4 4.4ZM12.2 37.4q-2.6-1.8-2.2-5 2.6 1.4 2.2 5ZM51.4 43q3-1 3.4-4.4-3 .6-3.4 4.4ZM51.8 37.4q2.6-1.8 2.2-5-2.6 1.4-2.2 5Z" fill="${m}"/>${gem(32, 31, 5.6, g, a)}`;
    default:
      return `<path d="M25.2 24.5C25.2 17.2 39 17.2 39 25.5c0 5-6.4 6.2-6.4 11.6" stroke="${l}" stroke-width="4.6" stroke-linecap="round" fill="none"/><circle cx="32.6" cy="45.6" r="2.9" fill="${l}"/>`;
  }
}

/** the shared defs: per-crest metal, bevel, enamel and gem gradients and a clip path; shared gloss, rim and band */
export function emblemDefs(): string {
  const keys = Object.keys(METAL) as Key[];
  const per = keys
    .map((k) => {
      const [h, l, m, d, a] = METAL[k];
      const g = `rkg-${k}`;
      return `<linearGradient id="${g}-m" x1=".1" y1="0" x2=".75" y2="1"><stop offset="0" stop-color="${h}"/><stop offset=".22" stop-color="${l}"/><stop offset=".5" stop-color="${m}"/><stop offset=".78" stop-color="${d}"/><stop offset="1" stop-color="${m}"/></linearGradient>
<linearGradient id="${g}-v" x1="0" y1="1" x2=".4" y2="0"><stop offset="0" stop-color="${l}"/><stop offset=".5" stop-color="${m}"/><stop offset="1" stop-color="${d}"/></linearGradient>
<radialGradient id="${g}-p" cx=".5" cy=".3" r=".8"><stop offset="0" stop-color="${mix(a, '#120a22', 0.62)}"/><stop offset=".7" stop-color="${mix(a, '#0a0614', 0.86)}"/><stop offset="1" stop-color="#06030c"/></radialGradient>
<radialGradient id="${g}-g" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".25" stop-color="${mix(a, '#ffffff', 0.35)}"/><stop offset=".65" stop-color="${a}"/><stop offset="1" stop-color="${mix(a, '#05020a', 0.6)}"/></radialGradient>`;
    })
    .join('');
  return `<svg class="rk-defs" width="0" height="0" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden"><defs>${per}
<linearGradient id="rkg-gloss" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".62"/><stop offset=".36" stop-color="#fff" stop-opacity=".08"/><stop offset=".37" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="rkg-rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".35" stop-color="#fff" stop-opacity=".15"/><stop offset=".8" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".35"/></linearGradient>
<linearGradient id="rkg-band" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
</defs></svg>`;
}

let defsOn = false;
let uid = 0;
/** add the defs sprite to the page once (no-op outside a browser) */
function ensureDefs(): void {
  if (defsOn || typeof document === 'undefined' || !document.body) return;
  defsOn = !!document.querySelector('svg.rk-defs');
  if (defsOn) return;
  document.body.insertAdjacentHTML('afterbegin', emblemDefs());
  defsOn = true;
}

export interface EmblemOpts {
  /** dim and grey the crest (a rank not reached yet) */
  locked?: boolean;
  /** accessible name; '' makes the svg decorative */
  label?: string;
  /** let the glint band sweep across (use on the player's current rank only) */
  shine?: boolean;
  /** division gems under the crest: how many of the three are lit (omit for none) */
  pips?: number;
}

/** the three division gems under a crest: III, II, I lit from the left */
function divGems(n: number, g: string, m: string, a: string): string {
  const one = (i: number) => {
    const x = 23 + i * 9;
    const on = i < n;
    return `<path d="M${x} 56.4l3.4 3.4-3.4 3.4-3.4-3.4Z" fill="${on ? a : '#1a1228'}"${on ? ` style="fill:url(#${g}-g)"` : ''} stroke="${on ? '#fff' : m}" stroke-width="${on ? 0.6 : 0.8}"${on ? '' : ' stroke-opacity=".7"'}/>`;
  };
  return `<g class="rk-divg"><rect x="16.5" y="54.2" width="31" height="10" rx="5" fill="#0d0818" stroke="${m}" stroke-width="1"/>${[0, 1, 2].map(one).join('')}</g>`;
}

/**
 * Emblem markup for a rank id (legacy ids work) or '?' for the mystery crest. The svg is decorative
 * unless a label is given.
 */
export function rankEmblem(id: string, size = 64, opts: EmblemOpts = {}): string {
  ensureDefs();
  const mystery = id === '?' || id === 'mystery';
  const r: Rank | null = mystery ? null : rankById(id);
  const k: Key = r ? r.id : 'mystery';
  const [, l, m, d, a] = METAL[k];
  const g = `rkg-${k}`;
  const shape = SHAPE[k];
  // the glint's clip is per emblem (letters only: a bare counter could read as a rating in leak checks)
  const cid = `rkc${String(++uid).replace(/\d/g, (x) => 'abcdefghij'[+x])}`;
  const label = opts.label ?? (r ? `${r.name} rank emblem` : 'Rank hidden');
  const a11y = label === '' ? 'aria-hidden="true"' : `role="img" aria-label="${esc(label)}"`;
  const pips = typeof opts.pips === 'number' && k !== 'legend' && !mystery ? Math.max(0, Math.min(3, opts.pips)) : -1;
  // inner rings: the bevel at 88%, the enamel plate at 76%
  const sc = (s: number) => `translate(32 32) scale(${s}) translate(-32 -32)`;
  return `<svg class="rk-svg rk-${k}${opts.locked ? ' locked' : ''}${opts.shine ? ' shine' : ''}" viewBox="0 0 64 ${pips < 0 ? 64 : 66}" width="${size}" height="${size}" ${a11y} focusable="false">
<g>${back(k, m, d, a)}</g>
<path d="${shape}" fill="${m}" style="fill:url(#${g}-m)" stroke="${d}" stroke-width="1.2" stroke-linejoin="round"${mystery ? ' stroke-dasharray="3.2 3.4" opacity=".7"' : ''}/>
<path d="${shape}" transform="${sc(0.88)}" fill="${d}" style="fill:url(#${g}-v)"/>
<path d="${shape}" transform="${sc(0.78)}" fill="#0d0818" style="fill:url(#${g}-p)" stroke="${d}" stroke-width="1.1" stroke-linejoin="round"/>
<g>${motif(k, g, m, l, d, a)}</g>
<path d="${shape}" fill="none" stroke="#fff" style="stroke:url(#rkg-rim)" stroke-opacity=".8" stroke-width="1" stroke-linejoin="round"/>
<path d="${shape}" fill="url(#rkg-gloss)" opacity=".7"/>
<clipPath id="${cid}"><path d="${shape}"/></clipPath><g clip-path="url(#${cid})"><g class="rk-shine"><rect x="-26" y="-8" width="13" height="80" transform="skewX(-18)" fill="url(#rkg-band)"/></g></g>
${pips < 0 ? '' : divGems(pips, g, m, a)}</svg>`;
}

export { RANKS };
