/**
 * V20 ranked rewards (owner: Ranked worker): the rank sets, the season-exclusive cosmetics and the Season Cache table.
 *
 * Rank sets: every rank has an exclusive four-piece set (cue, ball set, cloth, card frame) in the rank's own colours.
 * Pieces that already existed (V12 Pewter Baize, Shark Fin, Phantom Lace, Legend Gilt) are reused; sixteen are new.
 * The new pieces ride on the V12 ladder steps (chapters-v12-ranked STEP_TABLE), so each is paid once, from the saved
 * peak, exactly like a step's coins; a derank never takes one away.
 *
 * Season Cache: when a season closes, a player who played at least CACHE_MIN_RACKS rated racks in it opens one cache
 * sized by the highest rank reached that season (SeasonRec.peak). Hustler and up adds that month's laurel emblem,
 * Phantom and up also that month's gilt frame (a duplicate pays coins). Claimed once per season (SeasonRec.cache).
 * Only render params that already exist are used: cue patterns, materials and grips, ball finishes, felt weaves and
 * the V17 card-art emblem and frame patterns.
 */
import type { Item } from './data';
import type { RankId } from './rating';

type C = Record<string, string>;
const col = (butt: string, wrap: string, shaft: string, accent: string, accent2: string): C => ({ butt, wrap, shaft, accent, accent2 });
const piece = (id: string, name: string, slot: Item['slot'], tier: NonNullable<Item['tier']>, desc: string, text: string, route: string, x: Partial<Item>): Item => ({
  id,
  name,
  slot,
  price: -1,
  venue: 'neighborhood',
  desc,
  tier,
  set: 'v20-rank',
  earn: { kind: 'rank', id: route, text },
  ...x,
});

// ---------------------------------------------------------------- rank sets
export const V20_SET_ITEMS: Item[] = [
  // Chalk: powder blue on navy
  piece('v20-cue-chalk-line', 'Chalk Line', 'cue', 'rare', 'Pale birch with a powder-blue ladder inlay and a linen grip: the Chalk set cue.', 'Reach Chalk II in Ranked', 'dv:chalk:2', { pattern: 'ladder', mat: 'birch', grip: 'linen', colors: col('#3a4a8a', '#141a38', '#eef1ff', '#a9bdff', '#e4ebff') }),
  piece('v20-felt-chalk-dust', 'Chalk Dust', 'felt', 'rare', 'A fine navy cloth with a powder-blue cast: the Chalk set cloth.', 'Reach Chalk II in Ranked', 'dv:chalk:2', { pattern: 'fine', colors: { felt: '#2c3a72', dark: '#1d2850' } }),
  piece('v20-balls-chalk-powder', 'Powder Room', 'balls', 'rare', 'Frosted balls with a powder-blue edge and a dot-marked cue ball: the Chalk set balls.', 'Reach Chalk I in Ranked', 'dv:chalk:1', { pattern: 'frost', cueBall: 'dot', colors: { band: '#f3f6ff', edge: '#a9bdff', spot: '#5b74d6' } }),
  piece('v20-frame-chalk-ticket', 'Chalk Ticket', 'frame', 'rare', 'A powder-blue ticket frame: the Chalk set card frame.', 'Reach Chalk I in Ranked', 'dv:chalk:1', { pattern: 'ticket', colors: { a: '#a9bdff', b: '#1c2650', c: '#e4ebff' } }),
  // Hustler: amber and brass
  piece('v20-cue-hustler-bankroll', 'Bankroll', 'cue', 'epic', 'Walnut with amber marquee lights, four brass-jointed points and a leather grip: the Hustler set cue.', 'Rank up to Hustler in Ranked', 'rk:hustler', { pattern: 'marquee', mat: 'walnut', grip: 'leather', points: 4, joint: 'brass', colors: col('#5a2f0e', '#1e1006', '#f4dfb0', '#ffb347', '#ffe2a8') }),
  piece('v20-frame-hustler-neon', 'Back Room Neon', 'frame', 'epic', 'An amber neon frame: the Hustler set card frame.', 'Reach Hustler II in Ranked', 'dv:hustler:2', { pattern: 'neonline', colors: { a: '#ffb347', b: '#3a1f08', c: '#ffe2a8' } }),
  piece('v20-balls-hustler-deco', 'High Stakes', 'balls', 'epic', 'Deco balls with an amber edge and condensed numbers: the Hustler set balls.', 'Reach Hustler I in Ranked', 'dv:hustler:1', { pattern: 'deco', numerals: 'condensed', colors: { band: '#fff4e0', edge: '#ffb347', spot: '#d9782a' } }),
  // Shark: teal and black
  piece('v20-cue-shark-reef', 'Reef Cutter', 'cue', 'epic', 'Teal scales over carbon with four black-fill points and a wrapless grip: the Shark set cue.', 'Rank up to Shark in Ranked', 'rk:shark', { pattern: 'scales', mat: 'carbon', grip: 'wrapless', points: 4, joint: 'black', shaft: 'carbon', colors: col('#0d3b3a', '#05191a', '#18181c', '#49e4d2', '#c5fff6') }),
  piece('v20-frame-shark-rope', 'Shark Line', 'frame', 'epic', 'A teal rope frame with steel rivets: the Shark set card frame.', 'Reach Shark I in Ranked', 'dv:shark:1', { pattern: 'rope', colors: { a: '#49e4d2', b: '#08302e', c: '#c5fff6' } }),
  piece('v20-felt-shark-deep', 'Deep Water', 'felt', 'epic', 'A dark teal speed cloth: the Shark set cloth.', 'Reach Shark II in Ranked', 'dv:shark:2', { pattern: 'speed', colors: { felt: '#0f4a52', dark: '#0a343a' } }),
  // Phantom: violet glass
  piece('v20-frame-phantom-filigree', 'Phantom Filigree', 'frame', 'legend', 'Violet filigree over midnight: the Phantom set card frame.', 'Rank up to Phantom in Ranked', 'rk:phantom', { pattern: 'filigree', colors: { a: '#b388ff', b: '#1a0f36', c: '#e6d6ff' } }),
  piece('v20-felt-phantom-veil', 'Midnight Veil', 'felt', 'legend', 'A violet twill as dark as a closed room: the Phantom set cloth.', 'Reach Phantom II in Ranked', 'dv:phantom:2', { pattern: 'twill', colors: { felt: '#3a2a66', dark: '#271c46' } }),
  piece('v20-balls-phantom-glass', 'Phantom Glass', 'balls', 'legend', 'Night-glass balls with a violet edge and a ring-marked cue ball: the Phantom set balls.', 'Reach Phantom I in Ranked', 'dv:phantom:1', { pattern: 'nightglass', cueBall: 'ring', colors: { band: '#f4eeff', edge: '#b388ff', spot: '#8a5cf0' } }),
  // Legend: rose and gold
  piece('v20-cue-legend-crown', 'Crown of the Room', 'cue', 'legend', 'Ebony with gold filigree, six rose-veneer points, an ivory collar and stacked leather: the Legend set cue.', 'Rank up to Legend in Ranked', 'rk:legend', { pattern: 'filigree', mat: 'ebony', grip: 'stacked', points: 6, joint: 'ivory', sleeve: 'checker', colors: col('#2a0a1c', '#0e0409', '#f6e6c4', '#ffd36b', '#ff7eb6') }),
  piece('v20-balls-legend-gold', 'Legend Gold', 'balls', 'legend', 'Gold-leaf balls with a gold edge, condensed numbers and a rose ring on the cue ball: the Legend set balls.', 'Rank up to Legend in Ranked', 'rk:legend', { pattern: 'goldleaf', numerals: 'condensed', cueBall: 'ring', colors: { band: '#fff3d6', edge: '#ffd36b', spot: '#ff7eb6' } }),
  piece('v20-felt-legend-rose', 'Rose Velvet', 'felt', 'legend', 'A deep rose baize: the Legend set cloth.', 'Rank up to Legend in Ranked', 'rk:legend', { pattern: 'baize', colors: { felt: '#6a2448', dark: '#4a1832' } }),
];

/** the four pieces of each rank's set, in display order (cue, balls, cloth, frame); existing pieces are reused */
export const RANK_SETS: Record<RankId, { name: string; items: string[] }> = {
  chalk: { name: 'Chalk set', items: ['v20-cue-chalk-line', 'v20-balls-chalk-powder', 'v20-felt-chalk-dust', 'v20-frame-chalk-ticket'] },
  hustler: { name: 'Hustler set', items: ['v20-cue-hustler-bankroll', 'v20-balls-hustler-deco', 'v12-felt-pewter-baize', 'v20-frame-hustler-neon'] },
  shark: { name: 'Shark set', items: ['v20-cue-shark-reef', 'v12-balls-shark-fin', 'v20-felt-shark-deep', 'v20-frame-shark-rope'] },
  phantom: { name: 'Phantom set', items: ['v12-cue-phantom-lace', 'v20-balls-phantom-glass', 'v20-felt-phantom-veil', 'v20-frame-phantom-filigree'] },
  legend: { name: 'Legend set', items: ['v20-cue-legend-crown', 'v20-balls-legend-gold', 'v20-felt-legend-rose', 'v12-frame-legend-gilt'] },
};

/** the step key that pays each new set piece (read by STEP_TABLE) */
export const V20_STEP_ITEMS: Record<string, string[]> = V20_SET_ITEMS.reduce<Record<string, string[]>>((a, it) => ((a[it.earn!.id] ??= []).push(it.id), a), {});

// ---------------------------------------------------------------- season-exclusive cosmetics
/** blend two #rrggbb colours (t = share of b) */
function mix(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a);
  const y = p(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
/** the twelve season names and colours (kept in step with chapters-v12-ranked THEMES; a test pins them) */
const SEASONS: [string, string][] = [
  ['Cold Open', '#9fd0ff'], ['Short Rail', '#ff8ac2'], ['Thaw', '#7ef0b0'], ['Spring Break', '#ffe27a'], ['Bank Season', '#49e4d2'], ['Long Light', '#ffb347'],
  ['Hot Table', '#ff6a3a'], ['Dog Days', '#ffc45f'], ['Back to School', '#6aa8ff'], ['Harvest Run', '#e8925a'], ['Shadow League', '#b388ff'], ['Year End', '#ffd36b'],
];
const mm = (i: number) => String(i + 1).padStart(2, '0');
export const seasonEmblemId = (month: number): string => `v20-emblem-season-${mm(month)}`;
export const seasonFrameId = (month: number): string => `v20-frame-season-${mm(month)}`;
export const V20_SEASON_ITEMS: Item[] = SEASONS.flatMap(([name, c], i) => [
  piece(seasonEmblemId(i), `${name} Laurel`, 'emblem', 'epic', `A laurel in the ${name} season colours. Only from a ${name} Season Cache.`, `Season Cache: peak Hustler or higher in a ${name} season`, 'cache', { set: 'v20-season', pattern: 'laurel', colors: { a: c, b: mix(c, '#0d0818', 0.78), c: mix(c, '#ffffff', 0.6) } }),
  piece(seasonFrameId(i), `${name} Gilt`, 'frame', 'legend', `A filigree frame in the ${name} season colours. Only from a ${name} Season Cache.`, `Season Cache: peak Phantom or higher in a ${name} season`, 'cache', { set: 'v20-season', pattern: 'filigree', colors: { a: c, b: mix(c, '#0d0818', 0.8), c: mix(c, '#ffffff', 0.55) } }),
]);

export const V20_RANKED_ITEMS: Item[] = [...V20_SET_ITEMS, ...V20_SEASON_ITEMS];
/** earned-only gate: item id -> route ('dv:..', 'rk:..' or 'cache') */
export const V20_EARN: Record<string, string> = Object.fromEntries(V20_RANKED_ITEMS.map((i) => [i.id, i.earn!.id]));

// ---------------------------------------------------------------- Season Cache
/** rated racks a season needs before it pays a cache */
export const CACHE_MIN_RACKS = 5;
export interface CacheTier {
  rank: RankId;
  coins: number;
  xp: number;
  /** the season's laurel emblem */
  emblem: boolean;
  /** the season's gilt frame */
  frame: boolean;
}
/** by the highest rank reached in the season */
export const CACHE: Record<RankId, CacheTier> = {
  chalk: { rank: 'chalk', coins: 150, xp: 60, emblem: false, frame: false },
  hustler: { rank: 'hustler', coins: 250, xp: 100, emblem: true, frame: false },
  shark: { rank: 'shark', coins: 400, xp: 150, emblem: true, frame: false },
  phantom: { rank: 'phantom', coins: 600, xp: 220, emblem: true, frame: true },
  legend: { rank: 'legend', coins: 900, xp: 320, emblem: true, frame: true },
};
/** coins paid instead of a season cosmetic already owned (the same month a year later) */
export const CACHE_DUP = { emblem: 80, frame: 120 } as const;
