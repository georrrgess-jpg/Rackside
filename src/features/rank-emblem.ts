/**
 * Ranked emblems: procedural layered SVG, no image files. Five rank crests (Chalk, Hustler, Shark,
 * Phantom, Legend) and a mystery crest ('?') for hidden placement.
 *
 * Layers, back to front: per-rank extras behind the body (rails, fins, halo), the metallic body, an
 * inset bevel, the dark plate with a per-rank texture, the pool motif, a gloss, a glint band (static
 * until `shine` is set; it then moves by transform and opacity only) and, when `pips` is given, a
 * division cartouche with three gems. Gradient ids are letters only and unique per call, so many
 * emblems can share a page (and no id can read as a rating in a text-based leak check).
 */
import { rankById, RANKS, type Rank } from '../game/rating';
import { esc } from '../ui/screens';

let uid = 0;

/** blend two #rrggbb colours (t = share of b) */
function mix(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a);
  const y = p(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

/** outer silhouettes in a 64x64 box */
const SHAPE: Record<string, string> = {
  chalk: 'M17 5h30a12 12 0 0 1 12 12v30a12 12 0 0 1-12 12H17A12 12 0 0 1 5 47V17A12 12 0 0 1 17 5Z',
  hustler: 'M32 3 57 17.5v29L32 61 7 46.5v-29Z',
  shark: 'M9 7h46v27c0 13-10 21-23 27C19 55 9 47 9 34Z',
  phantom: 'M32 2 61 32 32 62 3 32Z',
  legend: 'M32 1l5 6.6 8-2.2 2.8 7.8 8.2 1.5-.7 8.2 6.7 5-4.3 7 4.3 7-6.7 5 .7 8.2-8.2 1.5-2.8 7.8-8-2.2L32 63l-5-6.6-8 2.2-2.8-7.8-8.2-1.5.7-8.2-6.7-5 4.3-7-4.3-7 6.7-5-.7-8.2 8.2-1.5L19 8.8l8 2.2Z',
  mystery: 'M32 3 57 17.5v29L32 61 7 46.5v-29Z',
};

/** shapes that sit behind the body: rails, fins, a halo (c = colour, a = accent) */
function extras(id: string, c: string, a: string): string {
  switch (id) {
    case 'chalk':
      return '';
    case 'hustler':
      return `<rect x="0.8" y="21" width="5" height="22" rx="2.5" fill="${c}"/><rect x="58.2" y="21" width="5" height="22" rx="2.5" fill="${c}"/><path d="M3.3 28l1.6 1.8-1.6 1.8-1.6-1.8ZM60.7 28l1.6 1.8-1.6 1.8-1.6-1.8Z" fill="${a}"/><path d="M3.3 34.4l1.6 1.8-1.6 1.8-1.6-1.8ZM60.7 34.4l1.6 1.8-1.6 1.8-1.6-1.8Z" fill="${a}" opacity=".6"/>`;
    case 'shark':
      return `<path d="M10.5 17 1.2 31.5l9.3 2.5Z" fill="${c}"/><path d="M53.5 17l9.3 14.5-9.3 2.5Z" fill="${c}"/><path d="M10.5 17 1.2 31.5l5-.6 4.3-9Z" fill="${a}" opacity=".5"/><path d="M53.5 17l9.3 14.5-5-.6-4.3-9Z" fill="${a}" opacity=".5"/>`;
    case 'phantom':
      return `<circle cx="32" cy="32" r="31" fill="none" stroke="${a}" stroke-width=".9" stroke-dasharray="1.6 3.4" opacity=".7"/><path d="M50 9.5l4.5-2-1.5 4.8ZM14 9.5 9.5 7.5l1.5 4.8ZM50 54.5l4.5 2-1.5-4.8ZM14 54.5l-4.5 2 1.5-4.8Z" fill="${c}" opacity=".85"/>`;
    default:
      return '';
  }
}

/** a subtle texture on the plate, clipped to it */
function texture(id: string, a: string): string {
  switch (id) {
    case 'chalk':
      return `<g fill="${a}" opacity=".3"><circle cx="13" cy="19" r="1.1"/><circle cx="50.5" cy="14" r=".9"/><circle cx="51" cy="49" r="1.2"/><circle cx="16" cy="46" r=".8"/><circle cx="24" cy="12" r=".7"/><circle cx="43" cy="53" r=".7"/></g>`;
    case 'hustler':
      return `<path d="M32 14v36M14 32h36" stroke="${a}" stroke-width=".7" opacity=".22"/><circle cx="32" cy="32" r="19" fill="none" stroke="${a}" stroke-width=".7" opacity=".22"/>`;
    case 'shark':
      return `<path d="M13 40q4.6-3 9.2 0t9.2 0 9.2 0 9.2 0" fill="none" stroke="${a}" stroke-width=".8" opacity=".25"/><path d="M13 45q4.6-3 9.2 0t9.2 0 9.2 0 9.2 0" fill="none" stroke="${a}" stroke-width=".8" opacity=".18"/>`;
    case 'phantom':
      return `<g fill="${a}" opacity=".5"><path d="M20 20l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7ZM45 25l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6ZM42 44l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5Z"/></g>`;
    case 'legend':
      return '';
    default:
      return '';
  }
}

/** the motif on the plate, drawn in rank colours (c = colour, a = accent, d = deep) */
function motif(id: string, c: string, a: string, d: string, g: string): string {
  switch (id) {
    case 'chalk':
      return `<path d="M32 14.5 46.5 22.2 32 30 17.5 22.2Z" fill="${a}"/><path d="M17.5 22.2 32 30v18.5L17.5 40.7Z" fill="${c}"/><path d="M46.5 22.2 32 30v18.5l14.5-7.8Z" fill="${d}"/><ellipse cx="32" cy="22.3" rx="4.4" ry="2.2" fill="${d}" opacity=".55"/><path d="M17.5 22.2 32 30M32 30l14.5-7.8" stroke="#fff" stroke-width=".6" opacity=".35"/><path d="M22 36l5 2.6M22 40l5 2.6" stroke="${a}" stroke-width=".9" stroke-linecap="round" opacity=".5"/>`;
    case 'hustler':
      return `<path d="M15 49 49 15M49 49 15 15" stroke="${d}" stroke-width="4.6" stroke-linecap="round"/><path d="M15 49 49 15M49 49 15 15" stroke="${c}" stroke-width="3.2" stroke-linecap="round"/><path d="M15 49 49 15M49 49 15 15" stroke="${a}" stroke-width=".9" stroke-linecap="round" opacity=".75"/><circle cx="32" cy="32" r="13" fill="#0f0a1c" stroke="${a}" stroke-width="1.6"/><circle cx="32" cy="32" r="13" fill="url(#${g}s)"/><circle cx="32" cy="32" r="6.6" fill="#fff6e6"/><circle cx="32" cy="29.4" r="2" fill="none" stroke="#0f0a1c" stroke-width="1.5"/><circle cx="32" cy="34.7" r="2.6" fill="none" stroke="#0f0a1c" stroke-width="1.5"/><path d="M26 25.5a8.5 8.5 0 0 1 5-3" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".6"/>`;
    case 'shark':
      return `<path d="M19.5 45C27 42 31 31 33.5 14 39.5 26 44.5 36 48.5 45Z" fill="${c}"/><path d="M33.5 14C31 31 27 42 19.5 45c6.5-2 10.5-6 13-12.5Z" fill="${a}" opacity=".5"/><path d="M33.5 14c1.4 7 4 13 7 18.5" stroke="${a}" stroke-width=".8" fill="none" opacity=".6"/><path d="M13.5 47.5q4.8-3.6 9.6 0t9.6 0 9.6 0 9.6 0" stroke="${a}" stroke-width="2.4" stroke-linecap="round" fill="none"/><path d="M16 52.6q4-2.8 8 0t8 0 8 0 8 0" stroke="${c}" stroke-width="1.5" stroke-linecap="round" fill="none" opacity=".6"/>`;
    case 'phantom':
      return `<ellipse cx="32" cy="32" rx="21" ry="8.5" transform="rotate(-24 32 32)" stroke="${c}" stroke-width="1.6" fill="none" opacity=".75"/><path d="M19.5 37C19.5 25 25 18.5 32 18.5S44.5 25 44.5 37v11l-4.2-3.8-4.1 3.8-4.2-3.8-4.1 3.8-4.2-3.8Z" fill="#f3ecff"/><path d="M19.5 37C19.5 25 25 18.5 32 18.5c-4.5 4-6 11-5.6 19.5l.6 8-3.2-2.8-4.3 3.8Z" fill="${a}" opacity=".5"/><ellipse cx="27.3" cy="31" rx="2.6" ry="3.6" fill="#1a1030"/><ellipse cx="36.7" cy="31" rx="2.6" ry="3.6" fill="#1a1030"/><circle cx="27.9" cy="30" r=".9" fill="${a}"/><circle cx="37.3" cy="30" r=".9" fill="${a}"/><path d="M29.2 38.2q2.8 2 5.6 0" stroke="#1a1030" stroke-width="1.5" stroke-linecap="round" fill="none"/>`;
    case 'legend':
      return `<g id="${g}w"><path d="M16 46C11 40 9.4 31 12.4 22.4" fill="none" stroke="${c}" stroke-width="1.2" stroke-linecap="round"/><path d="M15.4 43.2q-4-1.4-4.6-5.6 3.8.2 4.6 5.6ZM12.6 36.4q-3.6-2-3.4-6.2 3.4 1.2 3.4 6.2ZM12.2 29.2q-2.4-3-1-6.8 2.8 2.4 1 6.8ZM14.4 22.6q-.4-3.6 2.4-6 .8 3.6-2.4 6Z" fill="${a}" opacity=".85"/></g><use href="#${g}w" transform="translate(64 0) scale(-1 1)"/><path d="M17 41 15 22.5l9.5 7.8L32 16.5l7.5 13.8 9.5-7.8L47 41Z" fill="${a}"/><path d="M17 41 15 22.5l9.5 7.8L32 16.5V41Z" fill="${c}" opacity=".5"/><rect x="17" y="43.2" width="30" height="5.2" rx="1.6" fill="${c}"/><circle cx="32" cy="33.5" r="2.8" fill="${d}"/><circle cx="23.6" cy="36" r="1.9" fill="${d}"/><circle cx="40.4" cy="36" r="1.9" fill="${d}"/><circle cx="15" cy="21.5" r="2.2" fill="${a}"/><circle cx="49" cy="21.5" r="2.2" fill="${a}"/><circle cx="32" cy="15" r="2.4" fill="${a}"/>`;
    default:
      return `<path d="M25.2 24.5C25.2 17.2 39 17.2 39 25.5c0 5-6.4 6.2-6.4 11.6" stroke="${a}" stroke-width="4.6" stroke-linecap="round" fill="none"/><circle cx="32.6" cy="45.6" r="2.9" fill="${a}"/>`;
  }
}

export interface EmblemOpts {
  /** dim and grey the crest (a rank not reached yet) */
  locked?: boolean;
  /** accessible name; '' makes the svg decorative */
  label?: string;
  /** let the glint band sweep across (use on the player's current rank only) */
  shine?: boolean;
  /** division cartouche: how many of the three gems are lit (omit for none) */
  pips?: number;
}

/**
 * Emblem markup for a rank id (legacy ids work) or '?' for the mystery crest. The svg is decorative
 * unless a label is given.
 */
export function rankEmblem(id: string, size = 64, opts: EmblemOpts = {}): string {
  const mystery = id === '?' || id === 'mystery';
  const r: Rank | null = mystery ? null : rankById(id);
  const key = r ? r.id : 'mystery';
  const col = r ? r.color : '#9d8cc4';
  const acc = r ? r.accent : '#e6dcff';
  const deep = mix(col, '#0d0818', 0.62);
  const lite = mix(col, '#ffffff', 0.45);
  const n = ++uid;
  // letters only: a bare counter such as "rk937p" would read as a rating in text-based leak checks
  const g = `rk${String(n).replace(/\d/g, (d) => 'abcdefghij'[+d])}`;
  const shape = SHAPE[key];
  const plateTint = mix(col, '#140c26', 0.84);
  const label = opts.label ?? (r ? `${r.name} rank emblem` : 'Rank hidden');
  const a11y = label === '' ? 'aria-hidden="true"' : `role="img" aria-label="${esc(label)}"`;
  const dashed = mystery ? ' stroke-dasharray="3.2 3.4"' : '';
  const sunburst = key === 'legend' ? `<circle cx="32" cy="32" r="21" fill="url(#${g}s)"/><path d="M32 11v42M11 32h42M17 17l30 30M47 17 17 47" stroke="${acc}" stroke-width=".7" opacity=".25"/>` : '';
  const pips = typeof opts.pips === 'number' && key !== 'legend' && !mystery ? opts.pips : -1;
  const cart =
    pips < 0
      ? ''
      : `<g><rect x="19.5" y="50" width="25" height="9" rx="4.5" fill="#0f0a1c" stroke="${acc}" stroke-width=".9"/>${[0, 1, 2].map((i) => `<path d="M${26 + i * 6} 52.2l2.3 2.3-2.3 2.3-2.3-2.3Z" fill="${i < pips ? acc : '#ffffff'}"${i < pips ? '' : ' opacity=".2"'}/>`).join('')}</g>`;
  return `<svg class="rk-svg${opts.locked ? ' locked' : ''}${opts.shine ? ' shine' : ''}" viewBox="0 0 64 64" width="${size}" height="${size}" ${a11y} focusable="false">
<defs>
<linearGradient id="${g}b" x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stop-color="${lite}"/><stop offset=".3" stop-color="${acc}"/><stop offset=".55" stop-color="${col}"/><stop offset="1" stop-color="${deep}"/></linearGradient>
<linearGradient id="${g}p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(plateTint, col, 0.22)}"/><stop offset="1" stop-color="${mix(plateTint, '#000000', 0.4)}"/></linearGradient>
<linearGradient id="${g}h" x1="0" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset=".38" stop-color="#fff" stop-opacity=".08"/><stop offset=".39" stop-color="#fff" stop-opacity="0"/></linearGradient>
<radialGradient id="${g}s" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${acc}" stop-opacity=".5"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>
<linearGradient id="${g}g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".78"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<clipPath id="${g}c"><path d="${shape}"/></clipPath>
</defs>
<g>${extras(key, col, acc)}</g>
<path d="${shape}" fill="url(#${g}b)"${mystery ? ' opacity=".55"' : ''}/>
<path d="${shape}" fill="none" stroke="${mystery ? col : acc}" stroke-opacity="${mystery ? 0.9 : 0.85}" stroke-width="1.4" stroke-linejoin="round"${dashed}/>
<g transform="translate(32 32) scale(.9) translate(-32 -32)"><path d="${shape}" fill="none" stroke="${lite}" stroke-opacity=".4" stroke-width=".7" stroke-linejoin="round"/></g>
<g transform="translate(32 32) scale(.8) translate(-32 -32)"><path d="${shape}" fill="url(#${g}p)" stroke="${deep}" stroke-width="1" stroke-linejoin="round"/></g>
${texture(key, acc)}${sunburst}
<g>${motif(key, col, acc, deep, g)}</g>
<path d="${shape}" fill="url(#${g}h)"/>
<g clip-path="url(#${g}c)"><g class="rk-shine"><rect x="-26" y="-8" width="13" height="80" transform="skewX(-18)" fill="url(#${g}g)"/></g></g>
${cart}</svg>`;
}

export { RANKS };
