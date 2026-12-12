/**
 * Rating service: pure Elo maths, ranks and divisions with no storage or UI, so it can move behind a
 * server for multiplayer later without touching the game.
 *
 * The step size is dynamic: it decays smoothly with games played (a new player's rating moves
 * fast, a settled one's slowly) and gets a bounded boost while a win streak runs, so a misplaced
 * player converges quickly. V18 adds rank floors (a held rank is never lost), a comeback cushion that shrinks
 * the loss as a losing run grows, and a climb bonus on wins; all three fade toward the top of the ladder.
 * Everything derives from the game count, the recent results and the ranks held in the save, so settlement
 * stays deterministic.
 */
export const RATING = {
  start: 800,
  floor: 450,
  placementRacks: 5,
  /** step size of a settled player (V13.1: 20 → 24, so every rack moves the bar a little further) */
  kBase: 24,
  /** extra step size for a brand-new player; decays with games played */
  kBoost: 70,
  /** games over which the extra step size fades (e-folding; V13.1: 8 → 10, settling in lasts a little longer) */
  kTau: 10,
  /** per-streak-step momentum, and its cap (win streaks) */
  streakStep: 0.2,
  streakCap: 0.6,
  /** V18.1: rank floors are off. A rating that falls below a rank's first rating loses that rank (the cushion and the division shield still soften the fall) */
  rankFloors: false,
  /** V18: climb bonus on rated wins after placement; placement stays an honest measurement */
  climb: 1.2,
  /**
   * V18 top of the ladder: between these two ratings the climb bonus fades out and the step size shrinks to `topK`,
   * so the best ranks stay slow, steady and hard to reach by a lucky run (the best rivals are the best).
   */
  top: [1050, 1200],
  topK: 0.5,
  /** share of the comeback cushion that is still in force at the very top (it fades with the same band) */
  topCushion: 0.2,
  /** V18 matchmaking: win-chance points added per consecutive loss beyond the first (from the 2nd), its cap in losses, and the nudge back after a win streak of 3+ */
  easeStep: 0.04,
  easeMax: 3,
  winNudge: 0.02,
  /**
   * V18 comeback cushion: after placement, the 1st, 2nd, 3rd and 4th-or-later loss in a run costs this share of the
   * normal loss. A win resets the run. A concession never gets it. Losing runs no longer add momentum.
   */
  cushion: [0.85, 0.7, 0.5, 0.3],
} as const;

/** expected score of the player against an opponent */
export function expected(player: number, opponent: number): number {
  return 1 / (1 + Math.pow(10, (opponent - player) / 400));
}

/** settled update: K × (actual − expected), rounded to the nearest point, never below the floor */
export function updateRating(player: number, opponent: number, actual: 0 | 1, k: number): { rating: number; delta: number; expected: number } {
  const e = expected(player, opponent);
  const raw = player + k * (actual - e);
  const rating = Math.max(RATING.floor, Math.round(raw));
  return { rating, delta: rating - player, expected: e };
}

/** opponent rating that gives the player a target expected win probability */
export function ratingForOdds(player: number, p: number): number {
  return player - 400 * Math.log10(p / (1 - p));
}

/** recent rated results, oldest first: W, L, or C (conceded loss) */
export type Form = readonly string[];

/** how many results at the end of `form` match this result (a concession counts as a loss) */
export function streakOf(form: Form, win: boolean): number {
  let n = 0;
  for (let i = form.length - 1; i >= 0; i--) {
    if ((form[i] === 'W') !== win) break;
    n++;
  }
  return n;
}

/**
 * Dynamic step size for the next rated rack: `base` decays smoothly with games played; two or more
 * wins in a row add a momentum boost (+20% per extra win, capped at +60%), so a hot run carries you up.
 * A losing run adds nothing (V18): it earns a cushion instead (see `cushionOf`).
 */
export function kFactor(games: number, form: Form, win: boolean): { k: number; base: number; boost: number; streak: number } {
  const g = Math.max(0, games);
  const base = RATING.kBase + RATING.kBoost * Math.exp(-g / RATING.kTau);
  const streak = streakOf(form, win);
  const boost = win && streak >= 2 ? 1 + Math.min(RATING.streakCap, RATING.streakStep * (streak - 1)) : 1;
  return { k: base * boost, base, boost, streak };
}

/** how far into the top band a rating is: 0 below it, 1 above it */
export function topEase(player: number): number {
  const [a, b] = RATING.top;
  return Math.max(0, Math.min(1, (player - a) / (b - a)));
}
/** the climb bonus for a win at this rating: full below the top band, none above it */
export function climbAt(player: number): number {
  return 1 + (RATING.climb - 1) * (1 - topEase(player));
}

/**
 * The comeback cushion for the next loss: which loss of the run it would be (placement racks never count) and the
 * share of the normal loss it costs. 1 (no cushion) during placement and for a concession.
 */
export function cushionOf(games: number, form: Form, conceded = false): { n: number; mult: number } {
  if (games < RATING.placementRacks) return { n: 0, mult: 1 };
  const n = Math.min(streakOf(form, false), games - RATING.placementRacks) + 1;
  return { n, mult: conceded ? 1 : RATING.cushion[Math.min(n, RATING.cushion.length) - 1] };
}

export interface RateOpts {
  /** a conceded rack: a rated loss with no cushion */
  conceded?: boolean;
  /** the rank floor: a loss never takes the rating below it (0 = none, and always 0 during placement) */
  floor?: number;
}
export interface Rated {
  rating: number;
  delta: number;
  expected: number;
  k: number;
  /** loss multiplier applied (1 when none) */
  cushion: number;
  /** the loss the cushion saved you from: what an uncushioned loss would have been (floor still counted), negative */
  raw: number;
  /** the rank floor stopped some or all of a loss */
  floorHeld: boolean;
}

/**
 * The settled rating change for one result (what settlement applies). Rated wins after placement get the climb
 * bonus; losses after placement are cushioned by the run and stopped at the rank floor.
 */
export function rate(player: number, opponent: number, win: boolean, games: number, form: Form, o: RateOpts = {}): Rated {
  const e = expected(player, opponent);
  const post = games >= RATING.placementRacks;
  const k = kFactor(games, form, win).k * (win && post ? climbAt(player) : 1) * (post ? 1 - (1 - RATING.topK) * topEase(player) : 1);
  const lowest = Math.max(RATING.floor, Math.min(o.floor ?? 0, player));
  if (win) {
    const rating = Math.max(RATING.floor, Math.round(player + k * (1 - e)));
    return { rating, delta: rating - player, expected: e, k, cushion: 1, raw: 0, floorHeld: false };
  }
  const c = cushionOf(games, form, o.conceded);
  // the cushion fades toward the top of the ladder, together with the climb bonus and step size
  const mult = Math.round((1 - (1 - c.mult) * (1 - (1 - RATING.topCushion) * topEase(player))) * 1e4) / 1e4;
  const at = (m: number) => Math.round(player - k * e * m);
  const rating = Math.max(lowest, at(mult));
  const raw = Math.max(lowest, at(1)) - player;
  return { rating, delta: rating - player, expected: e, k, cushion: mult, raw, floorHeld: at(mult) < lowest };
}

/** what a win or a loss would move the rating right now, cushion and rank floor counted (shown once the rank is known) */
export function stakes(player: number, opponent: number, games: number, form: Form, o: RateOpts = {}): { win: number; lose: number; cushion: number; raw: number; floorHeld: boolean } {
  const l = rate(player, opponent, false, games, form, o);
  return { win: rate(player, opponent, true, games, form, o).delta, lose: l.delta, cushion: l.cushion, raw: l.raw, floorHeld: l.floorHeld };
}

/** the rating a held rank guarantees: the highest rank in `tiers` sets it (0 when none is held, and always 0 while RATING.rankFloors is off) */
export function rankFloor(tiers: readonly string[]): number {
  if (!RATING.rankFloors) return 0;
  let f = 0;
  for (const r of RANKS) if (tiers.includes(r.id)) f = Math.max(f, r.min);
  return f;
}

// ---------------------------------------------------------------- ranks

export type RankId = 'chalk' | 'hustler' | 'shark' | 'phantom' | 'legend';

export interface Rank {
  id: RankId;
  name: string;
  /** lowest rating in the rank */
  min: number;
  /** first rating of the next rank (null for the top rank) */
  max: number | null;
  /** first-promotion reward item ids */
  rewards: string[];
  /** rank colour (text, rim) and a second colour for the emblem */
  color: string;
  accent: string;
  /** one-line character */
  tag: string;
}

/**
 * Five ranks over the calibrated opponent spread (553 to 1155):
 *   Chalk    450-649  Jay, Leo, Mia (the three softest rivals)
 *   Hustler  650-849  Noor, Dani, Mara, Robin, Dex, Ines  (a new player starts at 800 here)
 *   Shark    850-1049 Jae, Vale, Kit, June, Jules
 *   Phantom  1050-1199 Sena … Cass, the eight strongest rivals
 *   Legend   1200+    above every rival: needs better-than-even results against the best
 * Each rank except Legend has three divisions (III, II, I), so progress is finer than a rank.
 */
export const RANKS: Rank[] = [
  { id: 'chalk', name: 'Chalk', min: 450, max: 650, rewards: ['emblem-bronze'], color: '#a9bdff', accent: '#e4ebff', tag: 'Learning the table' },
  { id: 'hustler', name: 'Hustler', min: 650, max: 850, rewards: ['frame-brushed-silver'], color: '#ffb347', accent: '#ffe2a8', tag: 'Every rack is a bet' },
  { id: 'shark', name: 'Shark', min: 850, max: 1050, rewards: ['cue-gold-standard'], color: '#49e4d2', accent: '#c5fff6', tag: 'Smells a loose leave' },
  { id: 'phantom', name: 'Phantom', min: 1050, max: 1200, rewards: ['trim-midnight-alloy', 'cue-diamond-inlay'], color: '#b388ff', accent: '#e6d6ff', tag: 'Leaves you nothing' },
  { id: 'legend', name: 'Legend', min: 1200, max: null, rewards: ['emblem-master-crest', 'trophy-ranked-master'], color: '#ff7eb6', accent: '#ffd36b', tag: 'The room goes quiet' },
];
/** kept for older callers: the rank list under its previous name */
export type Tier = Rank;
export const TIERS: Rank[] = RANKS;

/** ids used before the five-rank ladder, mapped onto the rank that now carries their reward */
export const LEGACY_RANK: Record<string, RankId> = { bronze: 'chalk', silver: 'hustler', gold: 'shark', platinum: 'phantom', diamond: 'phantom', master: 'legend' };

/** a rank by id, accepting the pre-ladder ids; unknown ids fall back to the first rank */
export function rankById(id: string): Rank {
  const m = LEGACY_RANK[id] ?? id;
  return RANKS.find((r) => r.id === m) ?? RANKS[0];
}

export function tierOf(rating: number): Rank {
  let t = RANKS[0];
  for (const x of RANKS) if (rating >= x.min) t = x;
  return t;
}
export function nextTier(rating: number): Rank | null {
  return RANKS.find((x) => x.min > rating) ?? null;
}

const DIV_NAMES = ['', 'I', 'II', 'III'] as const;

/** first rating of a division: 3 = III (lowest), 2 = II, 1 = I (highest) */
export function divisionMin(rank: Rank, div: 1 | 2 | 3): number {
  if (rank.max === null) return rank.min;
  const w = rank.max - rank.min;
  return Math.round(rank.min + (w * (3 - div)) / 3);
}

export interface RankInfo {
  rank: Rank;
  /** 3, 2, 1 inside a divided rank; 0 for the top rank */
  div: 0 | 1 | 2 | 3;
  divName: string;
  /** "Shark II", or "Legend" */
  label: string;
  /** first rating of the division and of whatever comes next (null at the top) */
  from: number;
  to: number | null;
  /** progress through the division, 0 to 100 */
  pct: number;
  /** points still needed for the next division or rank (null at the top) */
  toNext: number | null;
  /** what the next step is called, e.g. "Shark I" or "Phantom III" */
  next: { label: string; isRank: boolean } | null;
  index: number;
}

export function rankInfo(rating: number): RankInfo {
  const rank = tierOf(rating);
  const index = RANKS.indexOf(rank);
  if (rank.max === null) {
    return { rank, div: 0, divName: '', label: rank.name, from: rank.min, to: null, pct: 100, toNext: null, next: null, index };
  }
  const div: 1 | 2 | 3 = rating >= divisionMin(rank, 1) ? 1 : rating >= divisionMin(rank, 2) ? 2 : 3;
  const from = divisionMin(rank, div);
  const to = div === 1 ? rank.max : divisionMin(rank, (div - 1) as 1 | 2);
  const nr = RANKS[index + 1];
  const next = div === 1 ? { label: nr.max === null ? nr.name : `${nr.name} ${DIV_NAMES[3]}`, isRank: true } : { label: `${rank.name} ${DIV_NAMES[div - 1]}`, isRank: false };
  return {
    rank,
    div,
    divName: DIV_NAMES[div],
    label: `${rank.name} ${DIV_NAMES[div]}`,
    from,
    to,
    pct: Math.max(0, Math.min(100, ((rating - from) / Math.max(1, to - from)) * 100)),
    toNext: to - rating,
    next,
    index,
  };
}

/** position on the ladder (rank and division) so two ratings can be compared as steps */
export function rankOrder(r: number): number {
  const i = rankInfo(r);
  return i.index * 4 + (i.div === 0 ? 3 : 3 - i.div);
}

/** a short, stable difficulty cue for a matchup */
export function difficultyLabel(p: number): { label: string; cls: string } {
  if (p >= 0.7) return { label: 'Favourable', cls: 'fav' };
  if (p >= 0.58) return { label: 'Slight edge', cls: 'edge' };
  if (p >= 0.45) return { label: 'Even match', cls: 'even' };
  if (p >= 0.32) return { label: 'Tough match', cls: 'tough' };
  return { label: 'Very tough', cls: 'hard' };
}

/**
 * What the player may be told about a pairing. While placing (or before the reveal) the cue is
 * only a qualitative difficulty: no opponent rating and no percentage.
 */
export function pairingCue(player: number, opponent: number, hidden: boolean): { label: string; cls: string; sub: string } {
  const d = difficultyLabel(expected(player, opponent));
  return { label: d.label, cls: d.cls, sub: hidden ? 'Ranked · placement' : `Ranked · rated ${opponent}` };
}

/** Ranked Milestones: permanent, independent of rating */
export const MILESTONES: { steps: number; item: string }[] = [
  { steps: 5, item: 'emblem-chalkline' },
  { steps: 15, item: 'frame-dusk-circuit' },
  { steps: 35, item: 'cue-night-shift' },
  { steps: 65, item: 'trim-copper-crown' },
];
