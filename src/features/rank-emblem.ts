/**
 * Ranked emblems: procedural SVG, no image files. Five rank crests (Chalk, Hustler, Shark, Phantom,
 * Legend) and a mystery crest ('?') for hidden placement. Each is a distinct silhouette with a
 * pool motif (chalk cube, 8-ball over crossed cues, shark fin over water, ghost cue ball, crown on a
 * sunburst), a metallic rim in the rank colour and a dark plate so it reads on any card.
 * Gradient ids are unique per call, so many emblems can share a page.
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

/** the motif on the plate, drawn in rank colours (c = colour, a = accent, d = deep) */
function motif(id: string, c: string, a: string, d: string): string {
  switch (id) {
    case 'chalk':
      return `<path d="M32 15 46 22.5 32 30 18 22.5Z" fill="${a}"/><path d="M18 22.5 32 30V49L18 41.5Z" fill="${c}"/><path d="M46 22.5 32 30V49L46 41.5Z" fill="${d}"/><ellipse cx="32" cy="22.6" rx="4.2" ry="2.1" fill="${d}" opacity=".55"/><circle cx="13" cy="19" r="1.6" fill="${a}" opacity=".8"/><circle cx="50.5" cy="14" r="1.2" fill="${a}" opacity=".7"/><circle cx="51" cy="49" r="1.7" fill="${a}" opacity=".6"/>`;
    case 'hustler':
      return `<path d="M15 49 49 15M49 49 15 15" stroke="${c}" stroke-width="3.4" stroke-linecap="round" opacity=".95"/><path d="M15 49 49 15M49 49 15 15" stroke="${a}" stroke-width="1" stroke-linecap="round" opacity=".7"/><circle cx="32" cy="32" r="12.5" fill="#0f0a1c" stroke="${a}" stroke-width="1.6"/><circle cx="32" cy="32" r="6.4" fill="#fff6e6"/><circle cx="32" cy="29.4" r="2" fill="none" stroke="#0f0a1c" stroke-width="1.5"/><circle cx="32" cy="34.6" r="2.5" fill="none" stroke="#0f0a1c" stroke-width="1.5"/><path d="M26 25.5a8.5 8.5 0 0 1 5-3" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".6"/>`;
    case 'shark':
      return `<path d="M20 45C27 42 31 31 33.5 15 39 26 44 36 48 45Z" fill="${c}"/><path d="M33.5 15C31 31 27 42 20 45c6-2 10-6 12.4-12Z" fill="${a}" opacity=".55"/><path d="M14 49q4.7-3.6 9.4 0t9.4 0 9.4 0 9.4 0" stroke="${a}" stroke-width="2.4" stroke-linecap="round" fill="none"/><path d="M16 54.4q4-2.8 8 0t8 0 8 0 8 0" stroke="${c}" stroke-width="1.6" stroke-linecap="round" fill="none" opacity=".6"/>`;
    case 'phantom':
      return `<ellipse cx="32" cy="32" rx="21" ry="8.5" transform="rotate(-24 32 32)" stroke="${c}" stroke-width="1.6" fill="none" opacity=".75"/><path d="M19.5 37C19.5 25 25 18.5 32 18.5S44.5 25 44.5 37v11l-4.2-3.8-4.1 3.8-4.2-3.8-4.1 3.8-4.2-3.8Z" fill="#f3ecff"/><path d="M19.5 37C19.5 25 25 18.5 32 18.5c-4.5 4-6 11-5.6 19.5l.6 8-3.2-2.8-4.3 3.8Z" fill="${a}" opacity=".5"/><ellipse cx="27.3" cy="31" rx="2.6" ry="3.6" fill="#1a1030"/><ellipse cx="36.7" cy="31" rx="2.6" ry="3.6" fill="#1a1030"/><circle cx="27.9" cy="30" r=".9" fill="${a}"/><circle cx="37.3" cy="30" r=".9" fill="${a}"/><path d="M29.2 38.2q2.8 2 5.6 0" stroke="#1a1030" stroke-width="1.5" stroke-linecap="round" fill="none"/>`;
    case 'legend':
      return `<path d="M17 41 15 22.5l9.5 7.8L32 16.5l7.5 13.8 9.5-7.8L47 41Z" fill="${a}"/><path d="M17 41 15 22.5l9.5 7.8L32 16.5V41Z" fill="${c}" opacity=".5"/><rect x="17" y="43.2" width="30" height="5.2" rx="1.6" fill="${c}"/><circle cx="32" cy="33.5" r="2.8" fill="${d}"/><circle cx="23.6" cy="36" r="1.9" fill="${d}"/><circle cx="40.4" cy="36" r="1.9" fill="${d}"/><circle cx="15" cy="21.5" r="2.2" fill="${a}"/><circle cx="49" cy="21.5" r="2.2" fill="${a}"/><circle cx="32" cy="15" r="2.4" fill="${a}"/>`;
    default:
      return `<path d="M25.2 24.5C25.2 17.2 39 17.2 39 25.5c0 5-6.4 6.2-6.4 11.6" stroke="${a}" stroke-width="4.6" stroke-linecap="round" fill="none"/><circle cx="32.6" cy="45.6" r="2.9" fill="${a}"/>`;
  }
}

/**
 * Emblem markup for a rank id (legacy ids work) or '?' for the mystery crest. `locked` dims it for
 * ranks not reached yet. The svg is decorative unless a label is given.
 */
export function rankEmblem(id: string, size = 64, opts: { locked?: boolean; label?: string } = {}): string {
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
  const sunburst = key === 'legend' ? `<circle cx="32" cy="32" r="21" fill="url(#${g}s)"/>` : '';
  return `<svg class="rk-svg${opts.locked ? ' locked' : ''}" viewBox="0 0 64 64" width="${size}" height="${size}" ${a11y} focusable="false">
<defs>
<linearGradient id="${g}b" x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stop-color="${lite}"/><stop offset=".42" stop-color="${col}"/><stop offset="1" stop-color="${deep}"/></linearGradient>
<linearGradient id="${g}p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(plateTint, col, 0.18)}"/><stop offset="1" stop-color="${mix(plateTint, '#000000', 0.35)}"/></linearGradient>
<linearGradient id="${g}h" x1="0" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset=".38" stop-color="#fff" stop-opacity=".08"/><stop offset=".39" stop-color="#fff" stop-opacity="0"/></linearGradient>
<radialGradient id="${g}s" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${acc}" stop-opacity=".5"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>
</defs>
<path d="${shape}" fill="url(#${g}b)"${mystery ? ' opacity=".55"' : ''}/>
<path d="${shape}" fill="none" stroke="${mystery ? col : acc}" stroke-opacity="${mystery ? 0.9 : 0.85}" stroke-width="1.4" stroke-linejoin="round"${dashed}/>
<g transform="translate(32 32) scale(.8) translate(-32 -32)"><path d="${shape}" fill="url(#${g}p)" stroke="${deep}" stroke-width="1" stroke-linejoin="round"/></g>
${sunburst}
<g>${motif(key, col, acc, deep)}</g>
<path d="${shape}" fill="url(#${g}h)"/>
</svg>`;
}

export { RANKS };
