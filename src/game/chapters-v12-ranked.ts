/**
 * V12 ranked reward cosmetics and reward tables (owner: Ranked worker).
 *
 * Fourteen earned-only items (price -1, earn kind 'rank'; their route is the gate table V12_EARN):
 *   six pay from the rank ladder (a division or a rank-up, once, from the saved peak),
 *   eight pay from the Season Track (tiers 4, 8, 12, 16 and 20; the item a tier holds rotates by month).
 *
 * Economy (per the V12 runbook: keep payouts modest). Ranked racks themselves pay exactly what every
 * rack pays (125/60 win, 75/40 loss). On top of that, V12 adds:
 *   - one-time ladder steps (divisions and rank-ups): 555 coins and 335 XP over the whole ladder (V20: 1,680 / 890);
 *   - a Season Track (20 tiers): 905 coins and 525 XP per season, plus a duplicate fallback of
 *     50/80/120 coins when a cosmetic tier holds an item the player already owns (380 coins at most);
 *   - streak and Clutch coin bonuses: a hard cap of 300 coins per season.
 *   => at most 1,585 coins and 525 XP per season (one player-month of about 120 rated racks, which
 *      themselves pay roughly 12,000 coins), and 555 coins / 335 XP once for the ladder.
 * Only looks that already exist in the renderers are used (cue patterns and materials, ball finishes,
 * felt weaves, card colours); nothing here needs a new render path.
 */
import type { Item } from './data';
import { RANKS, divisionMin, type RankId } from './rating';
import { V20_STEP_ITEMS } from './chapters-v20-ranked';

// ---------------------------------------------------------------- items
type C = Record<string, string>;
const base = (id: string, name: string, slot: Item['slot'], tier: NonNullable<Item['tier']>, desc: string, text: string, route: string, x: Partial<Item>): Item => ({
  id,
  name,
  slot,
  price: -1,
  venue: 'neighborhood',
  desc,
  tier,
  earn: { kind: 'rank', id: route, text },
  ...x,
});
const col = (butt: string, wrap: string, shaft: string, accent: string, accent2: string): C => ({ butt, wrap, shaft, accent, accent2 });

export const V12_RANKED_ITEMS: Item[] = [
  // ---- ladder: divisions and rank-ups
  base('v12-emblem-dust-mark', 'Dust Mark', 'emblem', 'rare', 'A powder-blue chalk thumbprint on a navy card: the Chalk I card emblem.', 'Reach Chalk I in Ranked', 'dv:chalk:1', { pattern: 'chalk', colors: { a: '#a9bdff', b: '#1c2650', c: '#e4ebff' } }),
  base('v12-felt-pewter-baize', 'Pewter Baize', 'felt', 'rare', 'A cool pewter-green baize for the Hustler rank-up. Every ball keeps its edge.', 'Rank up to Hustler in Ranked', 'rk:hustler', { pattern: 'baize', colors: { felt: '#2f4b41', dark: '#1f342c' } }),
  base('v12-balls-shark-fin', 'Shark Fin', 'balls', 'epic', 'Satin balls with a teal edge and a ring-marked cue ball: the Shark rank-up set.', 'Rank up to Shark in Ranked', 'rk:shark', { pattern: 'satin', numerals: 'condensed', cueBall: 'ring', colors: { band: '#f4fbf9', edge: '#49e4d2', spot: '#1fb8a6' } }),
  base('v12-cue-phantom-lace', 'Phantom Lace', 'cue', 'epic', 'Violet glass with black-fill points and a carbon shaft: the Phantom rank-up cue.', 'Rank up to Phantom in Ranked', 'rk:phantom', {
    pattern: 'vein', mat: 'glass', grip: 'velvet', points: 4, joint: 'black', shaft: 'carbon', colors: col('#2a1a52', '#0b0716', '#18181c', '#b388ff', '#e6d6ff'),
  }),
  base('v12-emblem-peak-seal', 'Peak Seal', 'emblem', 'epic', 'A violet wax seal on a midnight card: the Phantom I card emblem.', 'Reach Phantom I in Ranked', 'dv:phantom:1', { pattern: 'crest', colors: { a: '#b388ff', b: '#150c30', c: '#efe4ff' } }),
  base('v12-frame-legend-gilt', 'Legend Gilt', 'frame', 'legend', 'A gilt card frame over deep rose: the Legend rank-up reward.', 'Rank up to Legend in Ranked', 'rk:legend', { pattern: 'brushed', colors: { a: '#ffd36b', b: '#5a1a3a', c: '#ff7eb6' } }),
  // ---- Season Track, rare tiers (4 and 8)
  base('v12-cue-ledger-line', 'Ledger Line', 'cue', 'rare', 'Slate-green ash with a gold tally band and a rope grip.', 'Season Track tier 4 or 8', 'tr', { pattern: 'score', mat: 'ash', grip: 'rope', colors: col('#2f4f4a', '#10201e', '#f1deb0', '#e8c46a', '#f6efd8') }),
  base('v12-felt-garnet-night', 'Garnet Night', 'felt', 'rare', 'A deep garnet tweed with a dark pocket shadow.', 'Season Track tier 4 or 8', 'tr', { pattern: 'tweed', colors: { felt: '#4e2a3e', dark: '#361a2b' } }),
  base('v12-balls-violet-league', 'Violet League', 'balls', 'rare', 'Lacquered balls with a violet edge and a dot-marked cue ball.', 'Season Track tier 4 or 8', 'tr', { pattern: 'lacquer', cueBall: 'dot', colors: { band: '#f7f2ff', edge: '#8f6bd8', spot: '#7a4fd0' } }),
  base('v12-emblem-season-star', 'Season Star', 'emblem', 'rare', 'A gold star on an indigo card.', 'Season Track tier 4 or 8', 'tr', { pattern: 'patch', colors: { a: '#ffc45f', b: '#2a1a52', c: '#fff3d0' } }),
  // ---- Season Track, epic tiers (12 and 16)
  base('v12-cue-hot-table', 'Hot Table', 'cue', 'epic', 'Warm koa with four brass-jointed points and a woven ember grip.', 'Season Track tier 12 or 16', 'tr', {
    pattern: 'relay', mat: 'koa', grip: 'woven', points: 4, joint: 'brass', colors: col('#6b2410', '#1c0a06', '#f4dfb0', '#ff6a3a', '#ffd27a'),
  }),
  base('v12-balls-ember-run', 'Ember Run', 'balls', 'epic', 'Resin balls with an ember edge, condensed numbers and a ring-marked cue ball.', 'Season Track tier 12 or 16', 'tr', { pattern: 'resin', numerals: 'condensed', cueBall: 'ring', colors: { band: '#fff1de', edge: '#ff7a3a', spot: '#e0501a' } }),
  // ---- Season Track, legendary tier (20)
  base('v12-cue-closer', 'The Closer', 'cue', 'legend', 'Zebrawood run through the grip with six points, an ivory collar and a checker sleeve.', 'Season Track tier 20', 'tr', {
    pattern: 'crest', mat: 'zebra', grip: 'wrapless', points: 6, joint: 'ivory', sleeve: 'checker', colors: col('#2a2630', '#0c0a10', '#f2e6c8', '#e8edf5', '#d62834'),
  }),
  base('v12-emblem-season-cup', 'Season Cup', 'emblem', 'legend', 'A gold cup on a bronze-black card: the full-track trophy emblem.', 'Season Track tier 20', 'tr', { pattern: 'crest', colors: { a: '#ffd36b', b: '#3a2308', c: '#fff6d6' } }),
];

/** item id -> route that pays it: 'dv:<rank>:<div>' and 'rk:<rank>' are ladder steps, 'tr' is the Season Track */
export const V12_EARN: Record<string, string> = Object.fromEntries(V12_RANKED_ITEMS.map((i) => [i.id, i.earn!.id]));

// ---------------------------------------------------------------- ladder steps (divisions and rank-ups)
export interface StepDef {
  /** claim key: dv:<rank>:<div> or rk:<rank> */
  key: string;
  rank: RankId;
  /** 3, 2, 1 (the division entered) or 0 for a rank-up (entering the rank's lowest division) */
  div: 0 | 1 | 2 | 3;
  /** the saved peak rating that earns it */
  rating: number;
  label: string;
  coins: number;
  xp: number;
  items: string[];
}
/**
 * [rank, rank-up coins, xp, items] and [division II coins, xp, items], [division I ...]; chalk has no rank-up (it is the start).
 * V20: every step pays more (555 coins / 335 XP over the ladder -> 1,680 / 890) and carries a piece of the rank's
 * exclusive set (chapters-v20-ranked RANK_SETS), so every division and rank-up pays coins, XP and a cosmetic.
 */
const STEP_TABLE: Record<RankId, { up?: [number, number, string[]]; d2: [number, number, string[]]; d1: [number, number, string[]] }> = {
  chalk: { d2: [40, 25, []], d1: [40, 25, ['v12-emblem-dust-mark']] },
  hustler: { up: [150, 80, ['v12-felt-pewter-baize']], d2: [60, 35, []], d1: [60, 35, []] },
  shark: { up: [220, 110, ['v12-balls-shark-fin']], d2: [80, 45, []], d1: [80, 45, []] },
  phantom: { up: [300, 150, ['v12-cue-phantom-lace']], d2: [100, 60, []], d1: [100, 60, ['v12-emblem-peak-seal']] },
  legend: { up: [450, 220, ['v12-frame-legend-gilt']], d2: [0, 0, []], d1: [0, 0, []] },
};
/** a step's items: the V12 piece(s) then the V20 set pieces it pays */
const withSet = (key: string, items: string[]): string[] => [...items, ...(V20_STEP_ITEMS[key] ?? [])];
export const STEPS: StepDef[] = RANKS.flatMap((r) => {
  const t = STEP_TABLE[r.id];
  const out: StepDef[] = [];
  if (t.up) out.push({ key: `rk:${r.id}`, rank: r.id, div: 0, rating: r.min, label: `${r.name}`, coins: t.up[0], xp: t.up[1], items: withSet(`rk:${r.id}`, t.up[2]) });
  if (r.max !== null) {
    out.push({ key: `dv:${r.id}:2`, rank: r.id, div: 2, rating: divisionMin(r, 2), label: `${r.name} II`, coins: t.d2[0], xp: t.d2[1], items: withSet(`dv:${r.id}:2`, t.d2[2]) });
    out.push({ key: `dv:${r.id}:1`, rank: r.id, div: 1, rating: divisionMin(r, 1), label: `${r.name} I`, coins: t.d1[0], xp: t.d1[1], items: withSet(`dv:${r.id}:1`, t.d1[2]) });
  }
  return out;
});
export const STEP_TOTAL = { coins: STEPS.reduce((a, s) => a + s.coins, 0), xp: STEPS.reduce((a, s) => a + s.xp, 0) };

// ---------------------------------------------------------------- Season Track
export type Rarity = 'rare' | 'epic' | 'legend';
export interface TrackTier {
  n: number;
  /** cumulative season points that unlock the tier */
  at: number;
  coins: number;
  xp: number;
  /** cosmetic tiers hold a rotating item of this rarity */
  cosmetic: Rarity | null;
}
/** cumulative points, coins and XP of the 20 tiers (cosmetics at 4, 8, 12, 16, 20) */
const AT = [25, 55, 90, 130, 180, 235, 295, 360, 430, 510, 600, 700, 810, 930, 1060, 1200, 1350, 1510, 1660, 1800];
const COINS = [20, 20, 25, 30, 30, 35, 35, 40, 40, 45, 45, 50, 50, 55, 55, 60, 60, 65, 65, 80];
const XPS = [10, 10, 15, 15, 15, 20, 20, 20, 25, 25, 25, 30, 30, 30, 35, 35, 35, 40, 40, 50];
const COSMETIC: Record<number, Rarity> = { 4: 'rare', 8: 'rare', 12: 'epic', 16: 'epic', 20: 'legend' };
export const TRACK: TrackTier[] = AT.map((at, i) => ({ n: i + 1, at, coins: COINS[i], xp: XPS[i], cosmetic: COSMETIC[i + 1] ?? null }));
/** coins paid instead of a cosmetic the player already owns */
export const DUP_COINS: Record<Rarity, number> = { rare: 50, epic: 80, legend: 120 };
/** item pools by rarity, in rotation order; tier slot k of a season takes pool[(seasonIndex + k) % pool.length] */
export const POOLS: Record<Rarity, string[]> = {
  rare: ['v12-cue-ledger-line', 'v12-felt-garnet-night', 'v12-balls-violet-league', 'v12-emblem-season-star'],
  epic: ['v12-cue-hot-table', 'v12-balls-ember-run'],
  legend: ['v12-cue-closer', 'v12-emblem-season-cup'],
};
const SLOT_OF: Record<number, number> = { 4: 0, 8: 1, 12: 0, 16: 1, 20: 0 };
/** which pool item a cosmetic tier holds in a season (seasonIndex = year * 12 + month 0-11) */
export function poolItem(seasonIndex: number, tier: TrackTier): string | null {
  if (!tier.cosmetic) return null;
  const pool = POOLS[tier.cosmetic];
  return pool[(seasonIndex + (SLOT_OF[tier.n] ?? 0)) % pool.length];
}

/** the most a player can be paid by one season: track coins and XP, every cosmetic as its duplicate fallback, and the streak/Clutch cap */
export const BONUS_COIN_CAP = 300;
export const SEASON_MAX = (() => {
  const dup = TRACK.reduce((a, t) => a + (t.cosmetic ? DUP_COINS[t.cosmetic] : 0), 0);
  const coins = TRACK.reduce((a, t) => a + t.coins, 0);
  return { trackCoins: coins, dupCoins: dup, bonusCoins: BONUS_COIN_CAP, coins: coins + dup + BONUS_COIN_CAP, xp: TRACK.reduce((a, t) => a + t.xp, 0) };
})();

// ---------------------------------------------------------------- seasons
export interface SeasonTheme {
  name: string;
  tag: string;
  color: string;
}
/** twelve named seasons, one per UTC calendar month (index 0 = January) */
export const THEMES: SeasonTheme[] = [
  { name: 'Cold Open', tag: 'Fresh chalk, fresh year', color: '#9fd0ff' },
  { name: 'Short Rail', tag: 'Tight angles, short months', color: '#ff8ac2' },
  { name: 'Thaw', tag: 'The room warms up', color: '#7ef0b0' },
  { name: 'Spring Break', tag: 'Open tables everywhere', color: '#ffe27a' },
  { name: 'Bank Season', tag: 'Rails pay out', color: '#49e4d2' },
  { name: 'Long Light', tag: 'Late sun on the felt', color: '#ffb347' },
  { name: 'Hot Table', tag: 'Streaks run hot', color: '#ff6a3a' },
  { name: 'Dog Days', tag: 'Slow roll, sharp eyes', color: '#ffc45f' },
  { name: 'Back to School', tag: 'Fundamentals first', color: '#6aa8ff' },
  { name: 'Harvest Run', tag: 'Reap what you rack', color: '#e8925a' },
  { name: 'Shadow League', tag: 'Dark rooms, clean cuts', color: '#b388ff' },
  { name: 'Year End', tag: 'Close the book', color: '#ffd36b' },
];
