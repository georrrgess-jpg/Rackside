/**
 * V12 Ranked progression: the Season Track, ladder steps (divisions and rank-ups), streak and Clutch
 * bonuses, and the promotion shield. Save namespace `s.v12` (save version 9). Same shape as v11.ts:
 * every payout is a claim key paid once, commits are clone-then-assign, repair never throws.
 *
 * Claim keys
 *   dv:<rank>:<div>   a division reached (II or I), paid from the saved peak rating
 *   rk:<rank>         a rank-up, paid from the saved peak rating
 *   tr:<YYYY-MM>:<n>  Season Track tier n of that season (kept as `claimed` on the season record)
 *
 * Seasons are UTC calendar months. The clock only moves forward here: `clock` is the highest time ever
 * seen, the season never goes back to an older id, and a closed season keeps its claimed tiers (any
 * tier it earned but did not claim stays claimable while it is among the last twelve seasons).
 *
 * Migration (v8 -> v9) pays nothing retroactively, with one stated exception for looks only: ladder
 * steps already inside the saved peak are marked claimed without coins or XP, and the cosmetic items
 * those steps hold are added to the collection once (no coins, no XP, nothing the ladder paid before).
 */
import type { SaveData, RankedState } from './save';
import { item } from './data';
import { clone, grantEarned, settleLevels, venuesOpenedBetween, type LevelUp } from './economy';
import { RATING, rankInfo, rankOrder } from './rating';
import { STEPS, TRACK, THEMES, DUP_COINS, BONUS_COIN_CAP, poolItem, V12_EARN, type StepDef, type TrackTier, type SeasonTheme } from './chapters-v12-ranked';
import { CACHE, CACHE_DUP, CACHE_MIN_RACKS, V20_EARN, seasonEmblemId, seasonFrameId, type CacheTier } from './chapters-v20-ranked';
import type { RankId } from './rating';

// ---------------------------------------------------------------- state
export interface SeasonRec {
  /** YYYY-MM (UTC) */
  id: string;
  pts: number;
  racks: number;
  wins: number;
  /** tiers claimed (1-20) */
  claimed: number[];
  /** streak and Clutch coins paid this season (capped) */
  bonus: number;
  /** best win streak reached this season */
  best: number;
  /** V20: highest rating held this season once placed (0 = none yet); sizes the Season Cache */
  peak: number;
  /** V20: 1 once this season's cache was opened */
  cache: number;
}
export interface RackLog {
  id: string;
  pts: number;
  tags: string[];
}
export interface V12State {
  /** highest time ever seen (ms): the season never goes back before it */
  clock: number;
  season: SeasonRec;
  /** closed seasons with points or claims, oldest first (max 12) */
  archive: SeasonRec[];
  /** ladder step claim keys already paid */
  claims: string[];
  /** 1 while a promotion shield is held */
  shield: number;
  /** best rated win streak ever */
  best: number;
  /** points per recent rated rack (max 12), newest last */
  log: RackLog[];
  /** rack ids already counted for the season (max 40): a replayed result adds nothing */
  counted: string[];
}

export const MAX_ARCHIVE = 12;
const MS_DAY = 86_400_000;

const pad = (n: number) => String(n).padStart(2, '0');
export const validSeasonId = (x: unknown): x is string => typeof x === 'string' && /^2\d{3}-(0[1-9]|1[0-2])$/.test(x);
export function seasonId(ms: number): string {
  const d = new Date(Number.isFinite(ms) ? ms : 0);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}
export function seasonSpan(id: string): { start: number; end: number } {
  const [y, m] = id.split('-').map(Number);
  return { start: Date.UTC(y, m - 1, 1), end: Date.UTC(y, m, 1) };
}
export function seasonIndex(id: string): number {
  const [y, m] = id.split('-').map(Number);
  return y * 12 + (m - 1);
}
export const themeOf = (id: string): SeasonTheme => THEMES[(Number(id.slice(5, 7)) || 1) - 1];
const newSeason = (id: string): SeasonRec => ({ id, pts: 0, racks: 0, wins: 0, claimed: [], bonus: 0, best: 0, peak: 0, cache: 0 });

export function newV12(now = Date.now()): V12State {
  const t = Number.isFinite(now) && now > 0 ? now : 0;
  return { clock: t, season: newSeason(seasonId(t)), archive: [], claims: [], shield: 0, best: 0, log: [], counted: [] };
}

// ---------------------------------------------------------------- repair
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const int = (v: unknown, min: number, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : min);
const stepKeys = new Set(STEPS.map((s) => s.key));
export const tierAt = (pts: number): number => TRACK.filter((t) => pts >= t.at).length;

function repairSeason(x: unknown): SeasonRec | null {
  const o = rec(x);
  if (!validSeasonId(o.id)) return null;
  const pts = int(o.pts, 0, 1e6);
  const reached = tierAt(pts);
  const claimed = [...new Set(Array.isArray(o.claimed) ? o.claimed.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= TRACK.length && n <= reached) : [])].sort((a, b) => a - b);
  return { id: o.id, pts, racks: int(o.racks, 0, 1e6), wins: int(o.wins, 0, 1e6), claimed, bonus: int(o.bonus, 0, BONUS_COIN_CAP), best: int(o.best, 0, 1e4), peak: o.peak === 0 || o.peak === undefined ? 0 : int(o.peak, RATING.floor, 4000), cache: o.cache === 1 ? 1 : 0 };
}

/** never throws: any garbage becomes a valid (possibly empty) namespace */
export function repairV12(v: unknown, now = Date.now()): V12State {
  try {
    const o = rec(v);
    const r = newV12(now);
    r.clock = typeof o.clock === 'number' && Number.isFinite(o.clock) && o.clock > 0 && o.clock < 4.1e12 ? o.clock : r.clock;
    const cur = repairSeason(o.season);
    r.season = cur ?? newSeason(seasonId(Math.max(now, r.clock)));
    // the clock is never behind the season it is in
    r.clock = Math.max(r.clock, seasonSpan(r.season.id).start);
    const seen = new Set<string>([r.season.id]);
    const arch: SeasonRec[] = [];
    for (const a of Array.isArray(o.archive) ? o.archive : []) {
      const s = repairSeason(a);
      if (s && !seen.has(s.id) && s.id < r.season.id) {
        seen.add(s.id);
        arch.push(s);
      }
    }
    r.archive = arch.sort((a, b) => (a.id < b.id ? -1 : 1)).slice(-MAX_ARCHIVE);
    r.claims = [...new Set(Array.isArray(o.claims) ? o.claims.filter((k): k is string => typeof k === 'string' && stepKeys.has(k)) : [])];
    r.shield = o.shield === 1 ? 1 : 0;
    r.best = int(o.best, 0, 1e4);
    r.log = (Array.isArray(o.log) ? o.log : [])
      .map((x) => rec(x))
      .filter((x) => typeof x.id === 'string' && (x.id as string).length <= 40)
      .map((x) => ({ id: x.id as string, pts: int(x.pts, 0, 99), tags: (Array.isArray(x.tags) ? x.tags : []).filter((t): t is string => typeof t === 'string' && /^[a-z0-9]{1,12}$/.test(t)).slice(0, 6) }))
      .slice(-12);
    r.counted = [...new Set(Array.isArray(o.counted) ? o.counted.filter((k): k is string => typeof k === 'string' && k.length <= 40) : [])].slice(-40);
    return r;
  } catch {
    return newV12(now);
  }
}

/**
 * Migration seed: every ladder step already inside the saved peak is marked claimed (no coins, no XP)
 * and its cosmetic items join the collection once. Nothing is seeded before placement is complete.
 */
export function seedFromPeak(v: V12State, rk: RankedState, owned: string[]): void {
  if (rk.placement < RATING.placementRacks) return;
  for (const st of STEPS) {
    if (st.rating > rk.peak || v.claims.includes(st.key)) continue;
    v.claims.push(st.key);
    for (const id of st.items) if (item(id) && !owned.includes(id)) owned.push(id);
  }
}

// ---------------------------------------------------------------- the season clock
/**
 * Move the state to the season of `now`, never backwards: the effective time is the later of `now` and
 * the highest time seen. A rollover archives the old season (when it holds points or claims).
 */
export function syncSeason(v: V12State, now: number): boolean {
  const t = Math.max(Number.isFinite(now) ? now : 0, v.clock);
  v.clock = t;
  const id = seasonId(t);
  if (id <= v.season.id) return false;
  if (v.season.pts > 0 || v.season.claimed.length) v.archive = [...v.archive, v.season].slice(-MAX_ARCHIVE);
  v.season = newSeason(id);
  return true;
}
const st = (s: SaveData): V12State => s.v12 ?? newV12(0);

// ---------------------------------------------------------------- scoring: season points, streak and Clutch
/** season points per rated rack; the bonus table is shown in the rules sheet */
export const POINTS = {
  win: 12,
  loss: 5,
  /** by win streak 0..5+ (the rack that makes the streak counts) */
  streak: [0, 0, 2, 4, 6, 8],
  comeback: 6,
  runout: 5,
  upset: 4,
  quality: 2,
  /** at most this many quality bonuses per rack */
  qualityMax: 2,
} as const;
/** a rack is a Comeback win when the player once had at least this many more balls to clear than the rival */
export const COMEBACK_DEFICIT = 3;
/** a win against an opponent the odds gave the player this chance or less is an Upset (never during placement) */
export const UPSET_ODDS = 0.4;
/** direct coin bonuses for a win streak of 3, 4, 5+ and for Clutch wins (capped per season) */
export const BONUS_COINS = { streak: [0, 0, 0, 5, 8, 12], comeback: 10, runout: 8 } as const;

export interface RackFacts {
  win: boolean;
  /** rated, eligible and not a concession: the only racks that score */
  scored: boolean;
  /** one of the five placement racks (no odds-based bonus while ranks are hidden) */
  placement: boolean;
  /** rated win streak including this rack (0 after a loss) */
  streak: number;
  fouls: number;
  bestRun: number;
  calledBanks: number;
  deficit: number;
  breakAndRun: boolean;
  /** the player's expected score against this opponent */
  expected: number;
}
export interface ScorePart {
  k: string;
  label: string;
  pts: number;
}
export function scoreRack(f: RackFacts): { pts: number; parts: ScorePart[]; coins: number; tags: string[] } {
  const parts: ScorePart[] = [];
  const tags: string[] = [];
  let coins = 0;
  if (!f.scored) return { pts: 0, parts, coins, tags };
  parts.push(f.win ? { k: 'win', label: 'Rack won', pts: POINTS.win } : { k: 'loss', label: 'Rack played', pts: POINTS.loss });
  if (f.win && f.streak >= 2) {
    parts.push({ k: 'streak', label: `${f.streak} wins in a row`, pts: POINTS.streak[Math.min(5, f.streak)] });
    tags.push('streak');
    coins += BONUS_COINS.streak[Math.min(5, f.streak)];
  }
  if (f.win && f.breakAndRun) {
    parts.push({ k: 'runout', label: 'Run out from the break', pts: POINTS.runout });
    tags.push('runout');
    coins += BONUS_COINS.runout;
  } else if (f.win && f.deficit >= COMEBACK_DEFICIT) {
    parts.push({ k: 'comeback', label: `Comeback: ${f.deficit} balls down`, pts: POINTS.comeback });
    tags.push('comeback');
    coins += BONUS_COINS.comeback;
  }
  if (f.win && !f.placement && f.expected <= UPSET_ODDS) {
    parts.push({ k: 'upset', label: 'Upset: beat a stronger rival', pts: POINTS.upset });
    tags.push('upset');
  }
  const q: ScorePart[] = [];
  if (f.win && f.fouls === 0) q.push({ k: 'clean', label: 'Clean rack: no fouls', pts: POINTS.quality });
  if (f.bestRun >= 4) q.push({ k: 'run', label: `Run of ${f.bestRun}`, pts: POINTS.quality });
  if (f.calledBanks >= 1) q.push({ k: 'bank', label: 'Called bank', pts: POINTS.quality });
  for (const p of q.slice(0, POINTS.qualityMax)) parts.push(p);
  return { pts: parts.reduce((a, p) => a + p.pts, 0), parts, coins, tags };
}
/** consecutive wins at the end of a result history */
export function winStreak(history: readonly { r: string }[]): number {
  let n = 0;
  for (let i = history.length - 1; i >= 0 && history[i].r === 'W'; i--) n++;
  return n;
}

// ---------------------------------------------------------------- the promotion shield
/**
 * A promotion earns a one-time shield: the next loss that would drop you below the floor of your
 * current division stops at that floor. Never during placement, never for a concession.
 */
export function shieldClamp(s: SaveData, before: number, after: number, o: { win: boolean; conceded: boolean; placement: boolean }): { after: number; held: boolean } {
  const v = s.v12;
  if (!v || !v.shield || o.placement || o.win || o.conceded || after >= before) return { after, held: false };
  const floor = Math.max(RATING.floor, rankInfo(before).from);
  if (after >= floor) return { after, held: false };
  v.shield = 0;
  return { after: floor, held: true };
}
/** the loss shown on the stakes card: what a loss would really cost with the shield counted */
export function shieldedLoss(s: SaveData, rating: number, lose: number): number {
  if (!s.v12?.shield || lose >= 0) return lose;
  return Math.max(lose, Math.max(RATING.floor, rankInfo(rating).from) - rating);
}

// ---------------------------------------------------------------- ladder steps
export interface PaidStep {
  key: string;
  label: string;
  coins: number;
  xp: number;
  items: string[];
}
/** steps the saved peak has earned that are not paid yet (what the placement reveal shows) */
export function stepsDue(s: SaveData): StepDef[] {
  const rk = s.ranked;
  if (rk.placement < RATING.placementRacks) return [];
  const v = st(s);
  return STEPS.filter((x) => x.rating <= rk.peak && !v.claims.includes(x.key));
}
/** pay every step the peak has earned and not paid (inside a commit); never before placement is done */
export function paySteps(s: SaveData): { steps: PaidStep[]; coins: number; xp: number; items: string[] } {
  const out = { steps: [] as PaidStep[], coins: 0, xp: 0, items: [] as string[] };
  const v = (s.v12 ??= newV12(0));
  for (const x of stepsDue(s)) {
    v.claims.push(x.key);
    s.coins += x.coins;
    s.xp += x.xp;
    const got: string[] = [];
    for (const id of x.items) if (item(id) && !s.owned.includes(id)) (s.owned.push(id), got.push(id));
    out.steps.push({ key: x.key, label: x.label, coins: x.coins, xp: x.xp, items: got });
    out.coins += x.coins;
    out.xp += x.xp;
    out.items.push(...got);
  }
  return out;
}

// ---------------------------------------------------------------- settlement (inside settleRack, same result id)
export interface V12Summary {
  season: string;
  ptsBefore: number;
  ptsAfter: number;
  gained: number;
  parts: ScorePart[];
  tierBefore: number;
  tierAfter: number;
  streak: number;
  tags: string[];
  /** streak and Clutch coins paid by this rack */
  bonusCoins: number;
  steps: PaidStep[];
  /** all coins and XP this settlement added (bonus + steps) */
  coins: number;
  xp: number;
  items: string[];
  shield: '' | 'gained' | 'held';
  /** a replayed rack counted once already */
  dup?: boolean;
}
export function settleV12(
  s: SaveData,
  o: { matchId: string; now: number; facts: RackFacts; rated: boolean; /** pay ladder steps now (placement complete before this rack) */ paySteps: boolean; before: number; after: number; shieldHeld: boolean; placement: boolean },
): V12Summary {
  const v = (s.v12 = s.v12 ? repairV12(s.v12, o.now) : newV12(o.now));
  syncSeason(v, o.now);
  const rec0 = v.season;
  const sum: V12Summary = { season: rec0.id, ptsBefore: rec0.pts, ptsAfter: rec0.pts, gained: 0, parts: [], tierBefore: tierAt(rec0.pts), tierAfter: tierAt(rec0.pts), streak: o.facts.streak, tags: [], bonusCoins: 0, steps: [], coins: 0, xp: 0, items: [], shield: o.shieldHeld ? 'held' : '' };
  if (!o.rated) return sum;
  if (v.counted.includes(o.matchId)) return { ...sum, dup: true, shield: '' };
  v.counted = [...v.counted, o.matchId].slice(-40);
  const sc = scoreRack(o.facts);
  if (o.facts.scored) {
    rec0.racks++;
    if (o.facts.win) rec0.wins++;
    rec0.best = Math.max(rec0.best, o.facts.win ? o.facts.streak : 0);
    v.best = Math.max(v.best, o.facts.win ? o.facts.streak : 0);
    rec0.pts += sc.pts;
    const bonus = Math.max(0, Math.min(sc.coins, BONUS_COIN_CAP - rec0.bonus));
    rec0.bonus += bonus;
    s.coins += bonus;
    sum.bonusCoins = bonus;
    sum.coins += bonus;
    v.log = [...v.log, { id: o.matchId, pts: sc.pts, tags: sc.tags }].slice(-12);
  }
  // V20: the season's peak (sizes the Season Cache): only once placed; the rating held going into the rack counts too
  if (s.ranked.placement >= RATING.placementRacks) rec0.peak = Math.max(rec0.peak, o.after, o.placement ? 0 : o.before);
  sum.gained = sc.pts;
  sum.parts = sc.parts;
  sum.tags = sc.tags;
  sum.ptsAfter = rec0.pts;
  sum.tierAfter = tierAt(rec0.pts);
  if (o.paySteps) {
    const p = paySteps(s);
    sum.steps = p.steps;
    sum.coins += p.coins;
    sum.xp += p.xp;
    sum.items = p.items;
  }
  if (o.facts.win && !o.placement && rankOrder(o.after) > rankOrder(o.before)) {
    v.shield = 1;
    sum.shield = 'gained';
  }
  return sum;
}

// ---------------------------------------------------------------- Season Track views and claims
export function trackReward(s: Pick<SaveData, 'owned'>, id: string, n: number): { tier: TrackTier; coins: number; xp: number; item: string | null; dup: boolean; dupCoins: number } {
  const tier = TRACK[Math.max(1, Math.min(TRACK.length, n)) - 1];
  const it = tier.cosmetic ? poolItem(seasonIndex(id), tier) : null;
  const owned = !!it && s.owned.includes(it);
  const dupCoins = owned && tier.cosmetic ? DUP_COINS[tier.cosmetic] : 0;
  return { tier, coins: tier.coins + dupCoins, xp: tier.xp, item: owned ? null : it, dup: owned, dupCoins };
}
export interface SeasonView {
  id: string;
  theme: SeasonTheme;
  start: number;
  end: number;
  msLeft: number;
  daysLeft: number;
  rec: SeasonRec;
  tier: number;
  next: TrackTier | null;
  toNext: number;
  /** progress inside the tier being filled, 0-100 */
  pct: number;
  claimable: number[];
  /** unclaimed earned tiers of closed seasons, newest first */
  past: { id: string; claimable: number[] }[];
  streak: number;
  best: number;
}
export function seasonView(s: SaveData, now = Date.now()): SeasonView {
  const v = repairV12(JSON.parse(JSON.stringify(st(s))), now);
  syncSeason(v, now);
  const rec0 = v.season;
  const { start, end } = seasonSpan(rec0.id);
  const tier = tierAt(rec0.pts);
  const next = TRACK[tier] ?? null;
  const prev = tier ? TRACK[tier - 1].at : 0;
  const msLeft = Math.max(0, end - v.clock);
  const open = (r: SeasonRec) => TRACK.filter((t) => t.at <= r.pts && !r.claimed.includes(t.n)).map((t) => t.n);
  return {
    id: rec0.id,
    theme: themeOf(rec0.id),
    start,
    end,
    msLeft,
    daysLeft: Math.ceil(msLeft / MS_DAY),
    rec: rec0,
    tier,
    next,
    toNext: next ? next.at - rec0.pts : 0,
    pct: next ? Math.max(0, Math.min(100, ((rec0.pts - prev) / (next.at - prev)) * 100)) : 100,
    claimable: open(rec0),
    past: [...v.archive].reverse().map((r) => ({ id: r.id, claimable: open(r) })).filter((r) => r.claimable.length),
    streak: winStreak(s.ranked.history),
    best: v.best,
  };
}
/** how many tiers wait (current and past seasons) */
export const claimableCount = (s: SaveData, now = Date.now()): number => {
  const v = seasonView(s, now);
  return v.claimable.length + v.past.reduce((a, p) => a + p.claimable.length, 0) + cachesDue(s, now).length;
};

export interface V12Claim {
  coins: number;
  xp: number;
  /** cosmetics granted by this claim */
  items: string[];
  /** cosmetic tiers paid as duplicate coins */
  dups: number;
  /** keys claimed: tr:<season>:<tier> */
  claimed: string[];
  steps: PaidStep[];
  levelUp?: LevelUp | null;
  venues?: string[];
}
export const v12Hooks: { mid?: () => void } = {};

/** run `fn` on a copy and publish it in one assignment: an exception leaves `s` untouched */
function tx(s: SaveData, now: number, fn: (c: SaveData, v: V12State, rw: V12Claim) => void): V12Claim {
  const { live, lastResult, ...rest } = s;
  const c = { ...clone(rest), live, lastResult } as SaveData;
  c.v12 = repairV12(c.v12, now);
  const rw: V12Claim = { coins: 0, xp: 0, items: [], dups: 0, claimed: [], steps: [] };
  syncSeason(c.v12, now);
  fn(c, c.v12, rw);
  if (rw.claimed.length || rw.steps.length) {
    const xb = s.xp;
    c.coins += rw.coins;
    c.xp += rw.xp;
    grantEarned(c);
    rw.levelUp = settleLevels(c, xb);
    rw.venues = venuesOpenedBetween(xb, c.xp);
  }
  v12Hooks.mid?.();
  Object.assign(s, c);
  return rw;
}
function claimIn(c: SaveData, v: V12State, rw: V12Claim, id: string, n: number): boolean {
  const r = v.season.id === id ? v.season : v.archive.find((x) => x.id === id);
  if (!r || !Number.isInteger(n) || n < 1 || n > TRACK.length || tierAt(r.pts) < n || r.claimed.includes(n)) return false;
  const rwd = trackReward(c, id, n);
  r.claimed = [...r.claimed, n].sort((a, b) => a - b);
  rw.claimed.push(`tr:${id}:${n}`);
  rw.coins += rwd.coins;
  rw.xp += rwd.xp;
  if (rwd.dup) rw.dups++;
  if (rwd.item && item(rwd.item) && !c.owned.includes(rwd.item)) {
    c.owned.push(rwd.item);
    rw.items.push(rwd.item);
  }
  return true;
}
/** claim one tier of the current or a closed season, in any order */
export function claimTier(s: SaveData, id: string, n: number, now = Date.now()): V12Claim {
  return tx(s, now, (c, v, rw) => void claimIn(c, v, rw, id, n));
}
/** claim every tier that is waiting (current season first) */
export function claimAll(s: SaveData, now = Date.now()): V12Claim {
  return tx(s, now, (c, v, rw) => {
    for (const r of [v.season, ...[...v.archive].reverse()]) for (const t of TRACK) claimIn(c, v, rw, r.id, t.n);
  });
}
/** pay the ladder steps the saved peak has earned (the placement reveal, or healing after an interrupted settlement) */
export function collectSteps(s: SaveData, now = Date.now()): V12Claim {
  return tx(s, now, (c, _v, rw) => {
    const p = paySteps(c);
    // paySteps already moved coins and XP on the copy; report them without paying twice
    c.coins -= p.coins;
    c.xp -= p.xp;
    rw.steps = p.steps;
    rw.coins += p.coins;
    rw.xp += p.xp;
    rw.items.push(...p.items);
  });
}

// ---------------------------------------------------------------- ladder view
export interface LadderRow {
  step: StepDef;
  /** paid */
  got: boolean;
  /** within the saved peak but not paid yet (placement reveal pending) */
  due: boolean;
  /** the next step above the current rating */
  next: boolean;
}
export function ladderRows(s: SaveData): LadderRow[] {
  const v = st(s);
  const peak = s.ranked.peak;
  const firstOpen = STEPS.find((x) => !v.claims.includes(x.key) && x.rating > peak);
  return STEPS.map((step) => {
    const got = v.claims.includes(step.key);
    return { step, got, due: !got && step.rating <= peak, next: !!firstOpen && firstOpen.key === step.key };
  });
}

// ---------------------------------------------------------------- shop gate (earned-only items)
/** a refusal for a V12 item that can only be earned; null for every other item */
export function v12BuyBlock(itemId: string): string | null {
  if (!(itemId in V12_EARN) && !(itemId in V20_EARN)) return null;
  const it = item(itemId);
  return `Earned in Ranked: ${it?.earn?.text ?? 'Ranked rewards'}.`;
}

// ---------------------------------------------------------------- V20 Season Cache (closed seasons only, once each)
export interface CacheView {
  id: string;
  rank: RankId;
  tier: CacheTier;
  coins: number;
  xp: number;
  /** cosmetics the cache holds that are not owned yet */
  items: string[];
  /** cosmetics already owned, paid as coins (included in coins) */
  dups: number;
}
/** what a season's cache holds for this player (null when the season never reached a placed rank) */
export function cacheFor(s: Pick<SaveData, 'owned'>, rec: Pick<SeasonRec, 'id' | 'peak'>): CacheView | null {
  if (!rec.peak) return null;
  const rank = rankInfo(rec.peak).rank.id;
  const tier = CACHE[rank];
  const month = (Number(rec.id.slice(5, 7)) || 1) - 1;
  const out: CacheView = { id: rec.id, rank, tier, coins: tier.coins, xp: tier.xp, items: [], dups: 0 };
  const add = (on: boolean, id: string, dup: number) => {
    if (!on || !item(id)) return;
    if (s.owned.includes(id)) {
      out.coins += dup;
      out.dups++;
    } else out.items.push(id);
  };
  add(tier.emblem, seasonEmblemId(month), CACHE_DUP.emblem);
  add(tier.frame, seasonFrameId(month), CACHE_DUP.frame);
  return out;
}
/** closed seasons whose cache can be opened now, newest first: enough rated racks, a placed peak, not opened */
export function cachesDue(s: SaveData, now = Date.now()): CacheView[] {
  const v = repairV12(JSON.parse(JSON.stringify(st(s))), now);
  syncSeason(v, now);
  return [...v.archive]
    .reverse()
    .filter((r) => !r.cache && r.racks >= CACHE_MIN_RACKS && r.peak > 0)
    .map((r) => cacheFor(s, r)!)
    .filter(Boolean);
}
export interface CacheClaim extends V12Claim {
  cache: CacheView | null;
}
/** open one closed season's cache (inside a commit). A second call, an open season or a season without a cache pays nothing. */
export function claimCache(s: SaveData, id: string, now = Date.now()): CacheClaim {
  let view: CacheView | null = null;
  const rw = tx(s, now, (c, v, r) => {
    const rec = v.archive.find((x) => x.id === id);
    // the current season never pays: it has to close first (the clock only moves forward, see syncSeason)
    if (!rec || rec.id >= v.season.id || rec.cache || rec.racks < CACHE_MIN_RACKS || !rec.peak) return;
    const cv = cacheFor(c, rec);
    if (!cv) return;
    rec.cache = 1;
    r.claimed.push(`cache:${rec.id}`);
    r.coins += cv.coins;
    r.xp += cv.xp;
    r.dups += cv.dups;
    for (const it of cv.items) if (!c.owned.includes(it)) (c.owned.push(it), r.items.push(it));
    view = cv;
  });
  return { ...rw, cache: view };
}
/** the current season's cache as it stands now (what closing the season would pay), and how many racks it still needs */
export function cachePreview(s: SaveData, now = Date.now()): { view: CacheView | null; racks: number; need: number; peakLabel: string | null } {
  const v = repairV12(JSON.parse(JSON.stringify(st(s))), now);
  syncSeason(v, now);
  const r = v.season;
  // a placed player who has not played this season yet: the cache starts from the rating they hold
  const peak = r.peak || (s.ranked.placement >= RATING.placementRacks ? s.ranked.rating : 0);
  const view = peak ? cacheFor(s, { id: r.id, peak }) : null;
  return { view, racks: r.racks, need: Math.max(0, CACHE_MIN_RACKS - r.racks), peakLabel: peak ? rankInfo(peak).label : null };
}
/** past seasons whose cache was opened, newest first: the season honours ("Shark · Year End 2026") */
export function seasonHonours(s: SaveData): { id: string; rank: RankId; label: string }[] {
  return [...st(s).archive]
    .reverse()
    .filter((r) => r.cache && r.peak)
    .map((r) => {
      const rank = rankInfo(r.peak).rank;
      return { id: r.id, rank: rank.id, label: `${rank.name} · ${themeOf(r.id).name} ${r.id.slice(0, 4)}` };
    });
}

// ---------------------------------------------------------------- V20 set pieces for steps paid before V20
/** steps paid before V20 added the rank-set pieces: add the missing pieces once (cosmetics only, no coins or XP) */
export function healSetItems(s: Pick<SaveData, 'owned'> & { v12?: V12State }): string[] {
  const v = s.v12;
  if (!v) return [];
  const got: string[] = [];
  for (const x of STEPS) if (v.claims.includes(x.key)) for (const id of x.items) if (item(id) && !s.owned.includes(id)) (s.owned.push(id), got.push(id));
  return got;
}
