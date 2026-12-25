import { RATING, RANKS, MILESTONES, expected, rate, rankFloor, tierOf, type Rank } from './rating';
import { profile } from './ranked';
import { ECONOMY, VENUES, GOALS, LESSONS, RIVALS, TRACKS, DECOR_SETS, LEVELS, ITEMS, NIGHTS, NIGHT_TIERS, TOURS, TOUR_PATCH_TIERS, night, goal, item, lesson, cup, rival, venue, tour, BRASS_RAIL_RACKS, DEFAULT_EQUIPPED, Venue, Slot, Track, type Tour, type TourBonus } from './data';
import type { MatchCore } from '../core/match';
import { LOADOUT_SLOTS, LOADOUT_OPTIONAL, type SaveData, type LiveMatch, type ResultSummary, type RankedSummary, type Loadout, type LoadoutSlot } from './save';
import { trackDaily } from './daily';
import { v11BuyBlock } from './v11';
import { settleV12, shieldClamp, winStreak, v12BuyBlock } from './v12';
import { LEVEL_COINS, FIRST_PAID_LEVEL, MASTERY_XP, MASTERY_COINS } from './chapters10';
import type { Judgement } from '../core/rules';

export function clone<T>(x: T): T {
  return JSON.parse(JSON.stringify(x));
}

// ---------------------------------------------------------------- levels and venues
export function openVenues(xp: number): Venue[] {
  return VENUES.filter((v) => xp >= v.xp);
}
export function isVenueOpen(s: SaveData, id: string): boolean {
  const v = VENUES.find((x) => x.id === id);
  return !!v && s.xp >= v.xp;
}
/** every venue opened by moving from xpBefore to xpAfter (shared gates can open several) */
export function venuesOpenedBetween(xpBefore: number, xpAfter: number): string[] {
  return VENUES.filter((v) => v.xp > xpBefore && v.xp <= xpAfter).map((v) => v.id);
}
export function nextVenue(xp: number): Venue | null {
  return VENUES.find((v) => v.xp > xp) ?? null;
}

export interface LevelInfo {
  level: number;
  start: number;
  next: number | null;
  /** named unlock at the next venue gate */
  nextVenue: Venue | null;
}
export function levelOf(xp: number): number {
  let lv = 1;
  for (let i = 0; i < LEVELS.length; i++) if (xp >= LEVELS[i]) lv = i + 1;
  return lv;
}
export function levelInfo(xp: number): LevelInfo {
  const level = levelOf(xp);
  return { level, start: LEVELS[level - 1], next: level < LEVELS.length ? LEVELS[level] : null, nextVenue: nextVenue(xp) };
}

// ---------------------------------------------------------------- level rewards (V10)
export const MAX_LEVEL = LEVELS.length;
/**
 * V26: levels 2-17 pay a little too (coins, and an existing chalk, emblem or frame every few levels).
 * Paid only for levels first reached after V26: the level a save held at its first V26 settlement is
 * recorded in s.ext[LOW_KEY] and nothing at or below it is ever paid (no retro pay).
 */
export const LOW_LEVEL_COINS: Record<number, number> = { 2: 50, 3: 60, 4: 70, 5: 75, 6: 80, 7: 90, 8: 100, 9: 100, 10: 110, 11: 110, 12: 120, 13: 125, 14: 130, 15: 140, 16: 150, 17: 150 };
export const LOW_LEVEL_ITEMS: Record<number, string> = { 5: 'chalk-tour-green', 9: 'v17-emblem-rack', 13: 'chalk-graphite', 16: 'v17-frame-neonline' };
const LOW_KEY = 'v26lv';
/** what reaching `level` gives (pure, for the UI): V26 coins for 2-17, one-time coins from level 18 on, plus any level items */
export function levelRewards(level: number): { coins: number; items: string[] } {
  const low = LOW_LEVEL_ITEMS[level];
  return {
    coins: level >= FIRST_PAID_LEVEL && level <= MAX_LEVEL ? LEVEL_COINS : LOW_LEVEL_COINS[level] ?? 0,
    items: [...(low ? [low] : []), ...ITEMS.filter((i) => i.earn?.kind === 'level' && Number(i.earn.id) === level).map((i) => i.id)],
  };
}
/** V26 contract (D's Results bar, E's Home chip): the reward for reaching `level`, or null when it pays nothing */
export function nextLevelReward(level: number): { coins: number; item?: string } | null {
  if (!Number.isFinite(level) || level < 2 || level > MAX_LEVEL) return null;
  const r = levelRewards(Math.floor(level));
  if (!r.coins && !r.items.length) return null;
  return r.items.length ? { coins: r.coins, item: r.items[0] } : { coins: r.coins };
}
/** record the level a save held when V26 first saw it (idempotent); levels 2-17 at or below it never pay */
export function markV26Levels(s: SaveData, xpBefore = s.xp): void {
  const v = s.ext[LOW_KEY];
  if (typeof v !== 'number' || !Number.isFinite(v)) s.ext[LOW_KEY] = Math.min(FIRST_PAID_LEVEL - 1, levelOf(xpBefore));
}
function lowPaid(s: SaveData): number {
  const v = s.ext[LOW_KEY];
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(1, Math.min(FIRST_PAID_LEVEL - 1, Math.floor(v))) : FIRST_PAID_LEVEL - 1;
}
/** grant the level items the saved XP has reached (the 'level' earn kind), as a claim settles; returns the new ids */
export function grantLevelItems(s: SaveData): string[] {
  const lv = levelOf(s.xp);
  const out: string[] = [];
  for (const it of ITEMS) if (it.earn?.kind === 'level' && Number(it.earn.id) <= lv && !s.owned.includes(it.id)) (s.owned.push(it.id), out.push(it.id));
  return out;
}
/**
 * V26 (META-03): XP from a quest, chest, weekly or streak claim settles levels at once, exactly as a rack
 * does, so the next rack never carries deferred level coins. `xpBefore` is the XP before the claim.
 */
export function settleClaimLevels(s: SaveData, xpBefore: number): LevelUp | undefined {
  markV26Levels(s, xpBefore);
  grantLevelItems(s);
  return settleLevels(s, xpBefore) ?? undefined;
}
/** levels newly reached by moving from xpBefore to xpAfter, in order */
export function levelsReached(xpBefore: number, xpAfter: number): number[] {
  const out: number[] = [];
  for (let l = levelOf(xpBefore) + 1; l <= levelOf(xpAfter); l++) out.push(l);
  return out;
}
/** Club Mastery stars earned at this XP: one per MASTERY_XP past the last level */
export function masteryStars(xp: number): number {
  return Math.max(0, Math.floor((xp - LEVELS[LEVELS.length - 1]) / MASTERY_XP));
}
/** progress toward the next Club Mastery star (only meaningful at the max level) */
export function masteryInfo(xp: number): { stars: number; into: number; need: number } {
  const past = Math.max(0, xp - LEVELS[LEVELS.length - 1]);
  return { stars: masteryStars(xp), into: past % MASTERY_XP, need: MASTERY_XP };
}
/** save keys: s.ext.levels = highest level whose coins are paid; s.ext.mastery = stars paid */
const LEVELS_KEY = 'levels';
const MASTERY_KEY = 'mastery';
export function paidLevel(s: SaveData): number {
  const v = s.ext[LEVELS_KEY];
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(FIRST_PAID_LEVEL - 1, Math.min(MAX_LEVEL, Math.floor(v))) : FIRST_PAID_LEVEL - 1;
}
export function paidStars(s: SaveData): number {
  const v = s.ext[MASTERY_KEY];
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
}
export interface LevelUp {
  /** each newly paid level with its coins and items (items are granted by grantEarned from saved XP) */
  levels: { level: number; coins: number; items: string[] }[];
  /** Club Mastery stars paid now, the coins they paid and the running total */
  stars: number;
  starCoins: number;
  starsTotal: number;
  coins: number;
}
/**
 * Pay level coins and Club Mastery stars owed by the saved XP, exactly once each (idempotent: the
 * paid marks live in s.ext). Level items arrive through grantEarned ('level' earn kind), so they are
 * owned before this runs when called after grantLedgers. A migrated save above level 17 is paid for
 * the levels it already holds on its first settlement.
 */
export function settleLevels(s: SaveData, xpBefore?: number): LevelUp | null {
  const lv = levelOf(s.xp);
  const paid = paidLevel(s);
  const levels: LevelUp['levels'] = [];
  // V26: levels 2-17 reached since the save's V26 baseline (marked from the pre-gain XP when first seen)
  markV26Levels(s, xpBefore ?? s.xp);
  const low = lowPaid(s);
  const lowTop = Math.min(lv, FIRST_PAID_LEVEL - 1);
  for (let l = low + 1; l <= lowTop; l++) {
    const coins = LOW_LEVEL_COINS[l] ?? 0;
    const it = LOW_LEVEL_ITEMS[l];
    const items: string[] = [];
    if (it && item(it) && !s.owned.includes(it)) (s.owned.push(it), items.push(it));
    levels.push({ level: l, coins, items });
  }
  if (lowTop > low) s.ext[LOW_KEY] = lowTop;
  for (let l = paid + 1; l <= lv; l++) {
    const r = levelRewards(l);
    levels.push({ level: l, coins: r.coins, items: r.items });
  }
  const starsNow = masteryStars(s.xp);
  const starsPaid = paidStars(s);
  const stars = Math.max(0, starsNow - starsPaid);
  if (!levels.length && !stars) return null;
  const coins = levels.reduce((a, x) => a + x.coins, 0) + stars * MASTERY_COINS;
  s.coins += coins;
  if (levels.length) s.ext[LEVELS_KEY] = lv;
  if (stars) s.ext[MASTERY_KEY] = starsNow;
  return { levels, stars, starCoins: stars * MASTERY_COINS, starsTotal: starsNow, coins };
}

// ---------------------------------------------------------------- techniques
export function trackValue(s: SaveData, t: Track): number {
  return t.id === 'banks' ? Math.max(s.calledBanks, s.mastery.banks ?? 0) : s.mastery[t.id] ?? 0;
}
export function trackTier(t: Track, v: number): number {
  return t.tiers.filter((x) => v >= x).length;
}
export const TIER_NAMES = ['', 'Bronze', 'Silver', 'Gold'];

// ---------------------------------------------------------------- venue ledgers
export interface LedgerItem {
  label: string;
  done: boolean;
  act: string;
}
export interface Ledger {
  venue: Venue;
  items: LedgerItem[];
  done: number;
  total: number;
  complete: boolean;
}
export function venueLedger(s: SaveData, venueId: string): Ledger {
  const v = venue(venueId);
  const items: LedgerItem[] = [];
  for (const rid of v.rivals) items.push({ label: `Beat ${rival(rid).name}`, done: (s.rivalWins[rid] ?? 0) > 0, act: `rival:${rid}` });
  if (v.cup) {
    const c = cup(v.cup)!;
    items.push({ label: `Win the ${c.name}`, done: s.cupsWon.includes(c.id) || s.trophies.includes(c.trophy), act: `cup:${c.id}` });
  }
  for (const l of LESSONS.filter((x) => x.venue === v.id)) items.push({ label: `Clear ${l.name}`, done: !!s.lessons[l.id]?.cleared, act: `lesson:${l.id}` });
  const done = items.filter((i) => i.done).length;
  return { venue: v, items, done, total: items.length, complete: done === items.length };
}

/** Grant any decor set whose venue ledger is complete. Returns granted item ids. */
function grantLedgers(s: SaveData): { earned: string[]; set: string | null } {
  const earned: string[] = [];
  let set: string | null = null;
  for (const d of DECOR_SETS) {
    if (s.owned.includes(d.felt) && s.owned.includes(d.prop)) continue;
    if (!venueLedger(s, d.venue).complete) continue;
    for (const id of [d.felt, d.prop]) if (!s.owned.includes(id)) {
      s.owned.push(id);
      earned.push(id);
    }
    set = d.id;
  }
  earned.push(...grantEarned(s));
  return { earned, set };
}

/** Is an earned item's saved-fact requirement met? (rival signatures and track golds are granted by their own events) */
export function earnMet(s: SaveData, it: { slot: string; earn?: { kind: string; id: string } }): boolean {
  const e = it.earn;
  if (!e) return false;
  switch (e.kind) {
    case 'cup':
      return s.cupsWon.includes(e.id);
    case 'rivals':
      return venue(e.id).rivals.every((r) => (s.rivalWins[r] ?? 0) > 0);
    case 'drills':
      return LESSONS.filter((l) => l.venue === e.id).every((l) => !!s.lessons[l.id]?.cleared);
    case 'night':
      return (s.nights[e.id]?.paid ?? 0) >= 3;
    case 'ledger':
      return it.slot === 'trim' && venueLedger(s, e.id).complete;
    case 'tour':
      return tourAwardMet(s, e.id);
    case 'level':
      return levelOf(s.xp) >= Number(e.id);
    case 'v11':
      return !!s.v11?.claims.includes(e.id);
  }
  return false;
}

// ---------------------------------------------------------------- District Tours
/** a Tour opens once both of its new venues are open */
export function tourOpen(s: SaveData, t: Tour): boolean {
  return t.opensWith.every((v) => isVenueOpen(s, v)) && t.stops.every((st) => isVenueOpen(s, st.venue));
}
export function tourBests(s: SaveData, id: string): number[] {
  return s.tours[id] ?? [0, 0, 0];
}
export function tourTotal(s: SaveData, id: string): number {
  return tourBests(s, id).reduce((a, b) => a + b, 0);
}
/** did this rack meet the published bonus? Reads the authoritative rack stats (same events as technique tracks). */
export function tourBonusMet(b: TourBonus, core: MatchCore): boolean {
  const st = core.stats;
  switch (b.kind) {
    case 'run':
      return (st.bestRun ?? 0) >= b.n;
    case 'bank':
      return st.calledBanks >= 1;
    case 'eight':
      return !!st.eightWin && core.result?.reason === '8-win';
    case 'escape':
      return (st.escapes ?? 0) >= 1;
    case 'safety':
      return (st.safeties ?? 0) >= 1;
    case 'combo':
      return (st.comboPots ?? 0) >= 1;
  }
}
/** 0 concession or ineligible; 1 eligible loss; 2 win; 3 win with the bonus */
export function tourPoints(live: LiveMatch): { points: number; bonus: boolean } {
  const t = live.tour ? tour(live.tour.tourId) : undefined;
  if (!t) return { points: 0, bonus: false };
  const el = rackEligibility(live);
  if (!el.eligible) return { points: 0, bonus: false };
  if (!el.win) return { points: 1, bonus: false };
  const bonus = tourBonusMet(t.stops[live.tour!.stop].bonus, live.core);
  return { points: bonus ? 3 : 2, bonus };
}
/** award ids: "<tour>:<stop>" (stop Tour cue, new venues only), "<tour>:patch|silver|gold" */
export function tourAwardMet(s: SaveData, id: string): boolean {
  const [tid, k] = id.split(':');
  const t = tour(tid);
  if (!t) return false;
  const b = tourBests(s, tid);
  if (k === 'patch' || k === 'silver' || k === 'gold') {
    if (!b.every((x) => x > 0)) return false;
    const tot = b.reduce((a, c) => a + c, 0);
    return k === 'patch' || (k === 'silver' ? tot >= TOUR_PATCH_TIERS.silver : tot >= TOUR_PATCH_TIERS.gold);
  }
  const i = Number(k);
  // a familiar-room stop never unlocks a new venue reward
  return Number.isInteger(i) && i >= 0 && i < 3 && !t.stops[i].guest && b[i] >= 2;
}
export { TOURS };

/** Idempotent grants of v3 earned items from saved facts (cup titles, venue rivals, drills, Night Gold, ledgers). */
export function grantEarned(s: SaveData): string[] {
  const out: string[] = [];
  for (const it of ITEMS) {
    if (!it.earn || s.owned.includes(it.id)) continue;
    if (!['cup', 'rivals', 'drills', 'night', 'tour', 'level', 'v11'].includes(it.earn.kind) && !(it.earn.kind === 'ledger' && it.slot === 'trim')) continue;
    if (earnMet(s, it)) {
      s.owned.push(it.id);
      out.push(it.id);
    }
  }
  return out;
}

// ---------------------------------------------------------------- Club Nights
export function nightOpen(s: SaveData, id: string): boolean {
  const n = night(id);
  return !!n && s.xp >= n.xp;
}
export function nightTier(stars: number): string {
  return ['No stars', 'Bronze', 'Silver', 'Gold'][Math.max(0, Math.min(3, stars))];
}

/**
 * Settle a finished Club Night attempt. Each tier (Bronze, Silver, Gold) pays once per Night, keyed by Night and tier,
 * so a first three-star run pays 35+60+90 coins and 10+15+25 XP. Nights never touch tracks, cups or rival wins.
 */
export function settleNight(s0: SaveData, nightId: string, stars: number[], attemptId: string, now = Date.now()): { save: SaveData; summary: ResultSummary; duplicate: boolean } {
  const n = night(nightId)!;
  const id = `night:${nightId}:${attemptId}`;
  if (s0.processed.includes(id) && s0.lastResult?.id === id) return { save: s0, summary: s0.lastResult, duplicate: true };
  const s = clone(s0);
  const total = stars.reduce((a, b) => a + b, 0);
  const rec = s.nights[nightId] ?? { best: 0, paid: 0, plays: 0, last: null };
  const bestBefore = rec.best;
  const paidBefore = rec.paid;
  let coins = 0;
  let xp = 0;
  const keys: string[] = [];
  for (let t = 1; t <= total; t++) {
    const key = `night-tier:${nightId}:${t}`;
    if (t <= rec.paid || s.processed.includes(key)) continue;
    coins += NIGHT_TIERS[t - 1].coins;
    xp += NIGHT_TIERS[t - 1].xp;
    keys.push(key);
  }
  rec.paid = Math.max(rec.paid, total);
  rec.best = Math.max(rec.best, total);
  rec.plays++;
  rec.last = stars.slice(0, 3);
  s.nights[nightId] = rec;
  const dailyDone = trackDaily(s, { stars: total }, now);
  const xpBefore = s.xp;
  s.coins += coins;
  s.xp += xp;
  const led = grantLedgers(s);
  const lu = settleLevels(s, xpBefore);
  const before = nextVenue(xpBefore);
  const records = total > bestBefore && paidBefore > 0 ? [`New best: ${total} star${total === 1 ? '' : 's'}`] : [];
  const summary: ResultSummary = {
    id,
    kind: 'night',
    mode: 'night',
    outcome: total > 0 ? 'cleared' : 'missed',
    title: `${n.name}: ${nightTier(total)}`,
    detail: coins ? 'New tier reached. Each tier pays once.' : total > 0 ? 'Tiers already paid. Play again for a better run any time.' : 'No stars this time. Nights are free to replay.',
    eligible: coins > 0,
    coins: coins + (lu?.coins ?? 0),
    xp,
    xpBefore,
    xpAfter: s.xp,
    venueOpened: before && s.xp >= before.xp ? before.id : null,
    venuesOpened: venuesOpenedBetween(xpBefore, s.xp),
    goalId: s.pin,
    goalBefore: 0,
    goalAfter: 0,
    goalNeed: 0,
    goalDone: false,
    earned: led.earned,
    badge: null,
    trophy: null,
    cupBonus: 0,
    cup: null,
    tip: n.theme,
    rivalId: null,
    lessonId: null,
    levelBefore: levelOf(xpBefore),
    levelAfter: levelOf(s.xp),
    records,
    decor: led.set,
    daily: dailyDone,
    levelUp: lu ?? undefined,
    night: { id: nightId, stars: stars.slice(0, 3), paidBefore, paidAfter: rec.paid, bestBefore },
  };
  s.processed.push(id, ...keys);
  if (s.processed.length > 300) s.processed = s.processed.slice(-300);
  s.lastResult = summary;
  s.nightRun = null;
  return { save: s, summary, duplicate: false };
}
export { NIGHTS };

// ---------------------------------------------------------------- goals
export interface GoalView {
  id: string;
  name: string;
  value: number;
  need: number;
  done: boolean;
  label: string;
  desc: string;
  available: boolean;
}

export function goalView(s: SaveData, id: string): GoalView | null {
  const g = goal(id);
  if (!g) return null;
  const available = isVenueOpen(s, g.venue);
  let value = 0;
  let need = g.need;
  let done = false;
  let label = '';
  switch (g.kind) {
    case 'racks':
      done = s.owned.includes(g.reward);
      value = done ? need : Math.min(need, s.projects[id] ?? 0);
      label = done ? 'Earned' : `${value} / ${need} racks`;
      break;
    case 'coins':
      done = s.owned.includes(g.reward);
      value = done ? need : Math.min(need, s.coins);
      label = done ? 'Owned' : `${value} / ${need} coins`;
      break;
    case 'set': {
      const parts = ['brass-ferrule', 'brass-chalk', 'brass-rail'];
      value = parts.filter((p) => s.owned.includes(p)).length;
      done = value >= 3;
      const racks = Math.min(BRASS_RAIL_RACKS, s.projects[id] ?? 0);
      label = done ? 'Set complete' : `${value} / 3 parts · rail ${racks}/${BRASS_RAIL_RACKS} racks`;
      break;
    }
    case 'badge':
    case 'track': {
      const t = TRACKS.find((x) => (g.kind === 'badge' ? x.id === 'banks' : `track-${x.id}` === id))!;
      const v = trackValue(s, t);
      const tier = trackTier(t, v);
      done = tier >= 3;
      need = done ? t.tiers[2] : t.tiers[tier];
      value = Math.min(need, v);
      label = done ? 'Gold earned' : `${TIER_NAMES[tier + 1]}: ${value} / ${need}`;
      break;
    }
    case 'ledger': {
      const L = venueLedger(s, g.venue);
      value = L.done;
      need = L.total;
      done = L.complete;
      label = done ? 'Venue complete' : `${L.done} / ${L.total} complete`;
      break;
    }
    case 'tour': {
      const t = tour(id.slice(5))!;
      value = Math.min(need, tourTotal(s, t.id));
      done = s.owned.includes(g.reward);
      label = done ? 'Gold patch earned' : `${value} / ${need} points`;
      return { id, name: g.name, value, need, done, label, desc: g.desc, available: tourOpen(s, t) };
    }
  }
  return { id, name: g.name, value, need, done, label, desc: g.desc, available };
}

export function canPin(s: SaveData, id: string): boolean {
  const v = goalView(s, id);
  return !!v && v.available && !v.done;
}

export function pin(s: SaveData, id: string | null): SaveData {
  const n = clone(s);
  if (id === null || canPin(n, id)) n.pin = id;
  return n;
}

// ---------------------------------------------------------------- racks
export interface Eligibility {
  eligible: boolean;
  win: boolean;
  reason: string;
}

/** Eligibility is separate from who won. Evaluated at final resolution. */
export function rackEligibility(live: LiveMatch): Eligibility {
  const r = live.core.result;
  if (!r) return { eligible: false, win: false, reason: 'The rack did not finish.' };
  if (r.reason === 'conceded') return { eligible: false, win: false, reason: 'Conceded racks do not pay.' };
  if (r.reason === 'restart') return { eligible: false, win: false, reason: 'Restarted racks do not pay.' };
  if (r.winner === 0) return { eligible: true, win: true, reason: 'Completed win.' };
  if (!r.selfInflicted) return { eligible: true, win: false, reason: 'Completed rack.' };
  const st = live.core.stats;
  if (st.playerTurnsCompleted >= ECONOMY.cutoffTurns || st.playerLegalStrokes >= ECONOMY.cutoffStrokes) return { eligible: true, win: false, reason: 'Completed rack.' };
  return {
    eligible: false,
    win: false,
    reason: `An early 8 pays once you have finished ${ECONOMY.cutoffTurns} turns or ${ECONOMY.cutoffStrokes} legal shots in the rack.`,
  };
}

function tipFor(j: Judgement | null, live: LiveMatch, win: boolean): string {
  const r = live.core.result;
  if (r?.reason === 'golden-break') return win ? 'Golden break: the 8 dropped on a clean break.' : 'The 8 dropped on their break. Nothing you could do.';
  if (r?.reason === 'early-8') return win ? 'Your rival pocketed the 8 early.' : 'The 8 went down before your group was cleared. Check the guide for the 8 before stroking.';
  if (r?.reason === 'wrong-pocket') return win ? 'Your rival sank the 8 in the wrong pocket.' : 'The 8 must drop in the called pocket. Tap a pocket to change the call.';
  if (r?.reason === '8-on-foul') return win ? 'Your rival fouled on the 8.' : 'A foul on the 8 loses the rack. Soften the stroke to keep the cue ball up.';
  if (win) return live.core.stats.fouls === 0 ? 'Clean rack: no fouls.' : 'Nice finish. Fewer fouls means fewer ball-in-hand chances for your rival.';
  if (j && j.banks.length) return 'Banks counted this rack. Call them for Called Banks progress.';
  return 'Losses still pay and still move your career. The Academy can sharpen the shot that cost you.';
}

/**
 * Settle a finished rack exactly once: result, coins, XP, pin progress, technique tracks,
 * rival wins, signature cues, ledgers, cup state and clearing the live match all happen in one
 * new save object.
 */
/** credit a rank's first-promotion rewards; anything already owned is left alone (so this also heals older saves) */
function grantRankRewards(s: SaveData, rank: Rank, earned: string[]): void {
  for (const it of rank.rewards) {
    if (it.startsWith('trophy-')) {
      if (!s.trophies.includes(it)) s.trophies.push(it);
    } else if (!s.owned.includes(it)) {
      s.owned.push(it);
      earned.push(it);
    }
  }
}

/**
 * Ranked: rating, placement, rank rewards and Milestones for a finished ranked rack. Runs inside
 * settleRack under the same result id, so a replayed or duplicated settlement credits nothing twice.
 * A confirmed concession is a rated loss with no Milestone step; a restart is not rated.
 */
function settleRanked(s: SaveData, live: LiveMatch, eligible: boolean, now: number, earned: string[]): RankedSummary | undefined {
  const rk = s.ranked;
  const core = live.core;
  const info = live.ranked;
  if (!info || !core.result) return undefined;
  const reason = core.result.reason;
  const rated = reason !== 'restart';
  const win = core.result.winner === 0 && reason !== 'conceded';
  const before = rk.rating;
  const tierBefore = tierOf(before).id;
  const placement = rk.placement < RATING.placementRacks;
  const stepsBefore = rk.steps;
  let after = before;
  let exp = expected(before, info.oppRating);
  let kUsed: number | undefined;
  let shieldHeld = false;
  let cushion: ReturnType<typeof rate> | undefined;
  if (rated) {
    // dynamic step: decays with games played, small bounded boost on a win streak (history = recent form).
    // V18: after placement a loss is cushioned by the run and never takes the rating below the highest rank held.
    const u = rate(before, info.oppRating, win, rk.games, rk.history.map((h) => h.r), { conceded: reason === 'conceded', floor: placement ? 0 : rankFloor(rk.tiers) });
    kUsed = Math.round(u.k * 10) / 10;
    cushion = u;
    // V12: a promotion shield stops one loss at the division floor (never in placement, never for a concession)
    const sh = shieldClamp(s, before, u.rating, { win, conceded: reason === 'conceded', placement });
    after = sh.after;
    shieldHeld = sh.held;
    exp = u.expected;
    rk.rating = after;
    rk.games++;
    if (placement) rk.placement++;
    rk.lossStreak = win ? 0 : rk.lossStreak + 1;
    const opp = profile(info.profileId);
    if (opp) rk.recent = [...rk.recent, opp.rival].slice(-6);
    rk.history = [...rk.history, { id: info.matchId, opp: info.profileId, oppRating: info.oppRating, before, after, r: (win ? 'W' : reason === 'conceded' ? 'C' : 'L') as 'W' | 'L' | 'C', at: now }].slice(-20);
  }
  const placed = placement && rk.placement >= RATING.placementRacks;
  // rank rewards: only once placement is done; first promotion into a rank credits it once
  const promoted: string[] = [];
  if (rk.placement >= RATING.placementRacks) {
    rk.peak = placed ? after : Math.max(rk.peak, after);
    // ranks carried over from an older ladder: pay anything of theirs still missing (never twice)
    for (const t of RANKS) if (rk.tiers.includes(t.id)) grantRankRewards(s, t, earned);
    for (const t of RANKS) {
      if (after < t.min || rk.tiers.includes(t.id)) continue;
      rk.tiers.push(t.id);
      promoted.push(t.id);
      grantRankRewards(s, t, earned);
    }
    if (placed) rk.placedId = info.matchId;
  }
  // Milestones: eligible racks only (forfeits and aborted racks never count)
  const milestones: string[] = [];
  if (rated && eligible && reason !== 'conceded') {
    rk.steps += win ? 2 : 1;
    for (const m of MILESTONES) {
      if (rk.steps < m.steps || rk.stepRewards.includes(m.steps)) continue;
      rk.stepRewards.push(m.steps);
      if (!s.owned.includes(m.item)) {
        s.owned.push(m.item);
        earned.push(m.item);
      }
      milestones.push(m.item);
    }
  }
  if (rk.pending?.matchId === info.matchId) rk.pending = null;
  // V12: season points, streak and Clutch bonuses, and any ladder step the new peak has earned.
  // The placing rack pays no step: those are paid with the reveal, when the rank becomes visible.
  const st = core.stats;
  const v12 = settleV12(s, {
    matchId: info.matchId,
    now,
    rated,
    paySteps: rated && !placement,
    before,
    after,
    shieldHeld,
    placement,
    facts: {
      win,
      scored: rated && eligible && reason !== 'conceded',
      placement,
      streak: win ? winStreak(rk.history) : 0,
      fouls: st.fouls,
      bestRun: st.bestRun ?? 0,
      calledBanks: st.calledBanks,
      deficit: st.deficit ?? 0,
      breakAndRun: !!core.result.breakAndRun && core.result.winner === 0,
      expected: exp,
    },
  });
  earned.push(...v12.items);
  return {
    matchId: info.matchId,
    profileId: info.profileId,
    oppRating: info.oppRating,
    before,
    after,
    delta: after - before,
    expected: exp,
    placement,
    placementDone: rk.placement,
    placed,
    tierBefore,
    tierAfter: tierOf(after).id,
    promoted,
    k: kUsed,
    peak: rk.peak,
    stepsBefore,
    stepsAfter: rk.steps,
    milestones,
    rated,
    lossStreak: rk.lossStreak,
    v12,
    ...(!placement && cushion && !win
      ? { floor: rankFloor(rk.tiers), ...(cushion.cushion < 1 ? { cushion: cushion.cushion, rawLoss: cushion.raw } : {}), ...(cushion.floorHeld ? { floorHeld: true } : {}) }
      : {}),
  };
}

export function settleRack(s0: SaveData, live: LiveMatch, now = Date.now()): { save: SaveData; summary: ResultSummary; duplicate: boolean } {
  const core = live.core;
  const id = `${core.id}:${core.rackNo}`;
  if (s0.processed.includes(id) && s0.lastResult?.id === id) return { save: s0, summary: s0.lastResult, duplicate: true };
  if (s0.processed.includes(id)) {
    // paid earlier and a later result has replaced it (an old live rack from a backup or a second tab): pay nothing again
    const again = settleRack({ ...clone(s0), processed: [] }, live, now).summary;
    const s = clone(s0);
    if (s.live?.core.id === core.id) s.live = null;
    const summary: ResultSummary = { ...again, coins: 0, xp: 0, xpBefore: s0.xp, xpAfter: s0.xp, earned: [], cupBonus: 0, trophy: null, badge: null, venueOpened: null, venuesOpened: [], eligible: false, ranked: undefined, daily: [], records: [], rivalFirstWin: false, decor: null, detail: 'This rack was already settled. Nothing is paid twice.', levelUp: undefined };
    return { save: s, summary, duplicate: true };
  }
  const s = clone(s0);
  const el = rackEligibility(live);
  const xpBefore = s.xp;
  const coins = el.eligible ? (el.win ? ECONOMY.win.coins : ECONOMY.loss.coins) : 0;
  const xp = el.eligible ? (el.win ? ECONOMY.win.xp : ECONOMY.loss.xp) : 0;
  s.coins += coins;
  s.xp += xp;
  const earned: string[] = [];
  const records: string[] = [];

  // pinned project, using the pin recorded at rack start
  const pinId = live.pinAtStart;
  const pv0 = pinId ? goalView(s0, pinId) : null;
  if (el.eligible && pinId) {
    const g = goal(pinId);
    if (g?.kind === 'racks' && !s.owned.includes(g.reward)) {
      s.projects[pinId] = (s.projects[pinId] ?? 0) + 1;
      if (s.projects[pinId] >= g.need) {
        s.owned.push(g.reward);
        earned.push(g.reward);
      }
    }
    if (g?.kind === 'set' && !s.owned.includes('brass-rail')) {
      s.projects[pinId] = (s.projects[pinId] ?? 0) + 1;
      if (s.projects[pinId] >= BRASS_RAIL_RACKS) {
        s.owned.push('brass-rail');
        earned.push('brass-rail');
      }
    }
  }

  // Daily Table progress: eligible racks only, never conceded ones
  let dailyDone: string[] = [];
  if (el.eligible) {
    const st = core.stats;
    dailyDone = trackDaily(
      s,
      { pots: core.stats.playerPots, racks: 1, wins: el.win ? 1 : 0, banks: st.calledBanks, run: st.bestRun ?? 0, combos: st.comboPots ?? 0, eight: el.win && core.result?.reason === '8-win' ? 1 : 0 },
      now,
    );
  }

  // technique tracks: confirmed only when an eligible rack finishes
  let badge: string | null = null;
  const tracks: NonNullable<ResultSummary['tracks']> = [];
  if (el.eligible) {
    const st = core.stats;
    const add: Record<string, number> = {
      banks: st.calledBanks,
      safety: st.safeties ?? 0,
      escape: st.escapes ?? 0,
      combo: st.comboPots ?? 0,
      closeout: el.win && st.eightWin && core.result?.reason === '8-win' ? 1 : 0,
    };
    for (const t of TRACKS) {
      const before = trackValue(s, t);
      let after = before;
      if (t.id === 'clean-run') after = Math.max(before, st.bestRun ?? 0);
      else after = before + (add[t.id] ?? 0);
      if (after === before) continue;
      if (t.id === 'banks') s.calledBanks = after;
      s.mastery[t.id] = after;
      const tb = trackTier(t, before);
      const ta = trackTier(t, after);
      let tierName: string | undefined;
      for (let k = tb; k < ta; k++) {
        const b = t.badges[k];
        if (!s.badges.includes(b)) {
          s.badges.push(b);
          badge = b;
        }
        tierName = TIER_NAMES[k + 1];
      }
      if (ta >= 3 && !s.owned.includes(t.cue)) {
        s.owned.push(t.cue);
        earned.push(t.cue);
      }
      tracks.push({ id: t.id, before, after, tier: tierName });
    }
    if ((st.bestRun ?? 0) > s.records.bestRun) {
      s.records.bestRun = st.bestRun;
      records.push(`Best run: ${st.bestRun} in a row`);
    }
    if (el.win && core.result?.reason === '8-win') {
      const shots = st.playerStrokes;
      if (!s.records.fastestWin || shots < s.records.fastestWin) {
        if (s.records.fastestWin) records.push(`Fastest win: ${shots} shots`);
        s.records.fastestWin = shots;
      }
    }
  }

  // rival wins and signature cues
  let rivalFirstWin = false;
  // Ranked wins never count toward Career rival progress or signature cues
  if (el.eligible && el.win && live.mode !== 'ranked') {
    const prev = s.rivalWins[live.rivalId] ?? 0;
    s.rivalWins[live.rivalId] = prev + 1;
    rivalFirstWin = prev === 0;
    const sig = rival(live.rivalId).reward;
    if (sig && !s.owned.includes(sig)) {
      s.owned.push(sig);
      earned.push(sig);
    }
  }

  // Rival Files: per-rival results recorded from v7 on (Ranked is its own ladder)
  if (el.eligible && live.mode !== 'ranked') {
    const r = (s.rivalLog[live.rivalId] ??= { w: 0, l: 0, first: 0, recent: [], last: 0 });
    if (el.win) {
      r.w++;
      if (!r.first) r.first = now;
    } else r.l++;
    r.recent = [...r.recent, el.win ? 'W' : 'L'].slice(-10) as ('W' | 'L')[];
    r.last = now;
  }

  // District Tours: best points per stop; awards are granted from these facts by grantEarned
  let tourInfo: ResultSummary['tour'];
  if (live.mode === 'tour' && live.tour) {
    const t = tour(live.tour.tourId);
    if (t) {
      const { points, bonus } = tourPoints(live);
      const b = [...tourBests(s, t.id)];
      const bestBefore = b[live.tour.stop];
      b[live.tour.stop] = Math.max(bestBefore, points);
      s.tours[t.id] = b;
      const next = [0, 1, 2].find((i) => i !== live.tour!.stop && b[i] === 0) ?? null;
      tourInfo = { id: t.id, stop: live.tour.stop, points, bonus, bestBefore, bestAfter: b[live.tour.stop], total: b.reduce((x, y) => x + y, 0), next };
    }
  }

  // stats
  if (el.eligible) {
    s.stats.racks++;
    if (el.win) s.stats.wins++;
    else s.stats.losses++;
    s.stats.pots += core.stats.playerPots;
    s.stats.banks += core.stats.banks;
    s.stats.combos += core.stats.combos;
    s.stats.fouls += core.stats.fouls;
    if (core.result?.breakAndRun && core.result.winner === 0) s.stats.breakAndRuns++;
    if (core.result?.reason === 'golden-break' && core.result.winner === 0) s.stats.goldenBreaks++;
  }

  // cups: ordinary awards per rack plus a one-time first-title bonus
  let cupInfo: ResultSummary['cup'] = null;
  let trophy: string | null = null;
  let cupBonus = 0;
  if (live.mode === 'cup' && live.cupId && s.cupRun && s.cupRun.cupId === live.cupId) {
    const c = cup(live.cupId)!;
    const run = s.cupRun;
    const conceded = core.result?.reason === 'conceded';
    const won = core.result?.winner === 0 && !conceded;
    if (conceded) {
      cupInfo = { id: c.id, wins: run.wins, losses: run.losses, over: true, won: false, stage: run.stage };
      s.cupRun = null;
    } else {
      if (won) run.wins++;
      else run.losses++;
      run.rackNo++;
      const need = c.stages[run.stage].wins;
      let over = false;
      let cupWon = false;
      let advanced = false;
      const stageAt = run.stage;
      const w = run.wins;
      const l = run.losses;
      if (run.losses >= need) over = true;
      else if (run.wins >= need) {
        if (run.stage + 1 < c.stages.length) {
          run.stage++;
          run.wins = 0;
          run.losses = 0;
          advanced = true;
        } else {
          over = true;
          cupWon = true;
        }
      }
      cupInfo = { id: c.id, wins: w, losses: l, over, won: cupWon, stage: stageAt, advanced };
      if (cupWon) {
        if (!s.trophies.includes(c.trophy)) {
          s.trophies.push(c.trophy);
          trophy = c.trophy;
        }
        if (!s.cupsWon.includes(c.id)) {
          s.cupsWon.push(c.id);
          cupBonus = ECONOMY.cupFirstBonus;
          s.coins += cupBonus;
        }
      }
      if (over) s.cupRun = null;
    }
  } else if (live.mode !== 'cup' && live.mode !== 'ranked') {
    s.nextBreaker = core.breaker === 0 ? 1 : 0;
  }

  const rankedInfo = live.mode === 'ranked' ? settleRanked(s, live, el.eligible, now, earned) : undefined;

  const led = grantLedgers(s);
  earned.push(...led.earned);
  const lu = settleLevels(s, xpBefore);

  const before = nextVenue(xpBefore);
  const venueOpened = before && s.xp >= before.xp ? before.id : null;
  const pv1 = pinId ? goalView(s, pinId) : null;
  const win = core.result?.winner === 0;
  const rv = rival(live.rivalId);
  const reasonConceded = core.result?.reason === 'conceded';
  const summary: ResultSummary = {
    id,
    kind: 'rack',
    mode: live.mode,
    outcome: reasonConceded ? 'conceded' : win ? 'win' : 'loss',
    title: reasonConceded ? 'Rack conceded' : win ? 'Rack won' : 'Rack complete',
    detail: reasonConceded ? 'No award for a conceded rack.' : el.eligible ? (win ? `You beat ${rv.name}.` : `${rv.name} took this one. Your career still moves.`) : el.reason,
    eligible: el.eligible,
    coins: coins + cupBonus + (lu?.coins ?? 0),
    xp,
    xpBefore,
    xpAfter: s.xp,
    venueOpened,
    venuesOpened: venuesOpenedBetween(xpBefore, s.xp),
    goalId: pinId,
    goalBefore: pv0?.value ?? 0,
    goalAfter: pv1?.value ?? 0,
    goalNeed: pv1?.need ?? 0,
    goalDone: !!pv1?.done && !pv0?.done,
    earned,
    badge,
    trophy,
    cupBonus,
    cup: cupInfo,
    tip: tipFor(core.lastJudgement, live, win),
    rivalId: live.rivalId,
    lessonId: null,
    levelBefore: levelOf(xpBefore),
    levelAfter: levelOf(s.xp),
    tracks,
    records,
    rivalFirstWin,
    decor: led.set,
    daily: dailyDone,
    ranked: rankedInfo,
    tour: tourInfo,
    levelUp: lu ?? undefined,
  };
  if (rankedInfo?.v12) {
    // streak and Clutch coins and ladder steps are part of what this rack paid
    summary.coins += rankedInfo.v12.coins;
    summary.xp += rankedInfo.v12.xp;
  }
  if (rankedInfo) {
    summary.title = reasonConceded ? 'Conceded: rated loss' : win ? 'Ranked win' : 'Ranked loss';
    if (reasonConceded) summary.detail = 'A confirmed concession counts as a rated loss, with no Milestone progress.';
  }
  if (pinId && pv1?.done) s.pin = null;
  s.processed.push(id);
  if (s.processed.length > 300) s.processed = s.processed.slice(-300);
  s.lastResult = summary;
  if (live.mode !== 'ranked') s.lastRival = live.rivalId;
  s.live = null;
  s.log.push(`${new Date(now).toISOString()} ${id} ${summary.outcome} +${summary.coins}c +${xp}xp`);
  if (s.log.length > 30) s.log = s.log.slice(-30);
  return { save: s, summary, duplicate: false };
}

/** Academy attempt. First clear pays once; repeats only improve records. */
export function settleLesson(s0: SaveData, lessonId: string, success: boolean, attemptId: string, now = Date.now()): { save: SaveData; summary: ResultSummary } {
  const s = clone(s0);
  const l = lesson(lessonId)!;
  const rec = s.lessons[lessonId] ?? { cleared: false, tries: 0, clears: 0 };
  rec.tries++;
  let coins = 0;
  let xp = 0;
  const earned: string[] = [];
  const first = success && !rec.cleared;
  const id = `lesson:${lessonId}:${attemptId}`;
  if (success && !s.processed.includes(id)) {
    rec.clears++;
    if (first) {
      rec.cleared = true;
      coins = ECONOMY.academyFirst.coins;
      xp = ECONOMY.academyFirst.xp;
      if (l.grantsPart && !s.owned.includes(l.grantsPart)) {
        s.owned.push(l.grantsPart);
        earned.push(l.grantsPart);
      }
    }
    s.processed.push(id);
  }
  s.lessons[lessonId] = rec;
  const dailyDone = success && s.processed.includes(id) ? trackDaily(s, { drills: 1 }, now) : [];
  const xpBefore = s.xp;
  s.coins += coins;
  s.xp += xp;
  const led = grantLedgers(s);
  earned.push(...led.earned);
  const lu = settleLevels(s, xpBefore);
  coins += lu?.coins ?? 0;
  const before = nextVenue(xpBefore);
  const summary: ResultSummary = {
    id,
    kind: 'lesson',
    mode: 'academy',
    outcome: success ? 'cleared' : 'missed',
    title: success ? (first ? 'Drill cleared' : 'Cleared again') : 'Not yet',
    detail: success ? (first ? 'First clear pays once. Retries are always free.' : 'Repeat clears improve your record. No coins for repeats.') : 'Try again. Retries are free.',
    eligible: first,
    coins,
    xp,
    xpBefore,
    xpAfter: s.xp,
    venueOpened: before && s.xp >= before.xp ? before.id : null,
    venuesOpened: venuesOpenedBetween(xpBefore, s.xp),
    goalId: s.pin,
    goalBefore: 0,
    goalAfter: 0,
    goalNeed: 0,
    goalDone: false,
    earned,
    badge: null,
    trophy: null,
    cupBonus: 0,
    cup: null,
    tip: l.hint,
    rivalId: null,
    lessonId,
    levelBefore: levelOf(xpBefore),
    levelAfter: levelOf(s.xp),
    decor: led.set,
    daily: dailyDone,
    levelUp: lu ?? undefined,
  };
  return { save: s, summary };
}

// ---------------------------------------------------------------- club
export type BuyResult = { ok: true; save: SaveData } | { ok: false; reason: string };

export function buy(s0: SaveData, itemId: string): BuyResult {
  const it = item(itemId);
  if (!it) return { ok: false, reason: 'Unknown item.' };
  if (s0.owned.includes(itemId)) return { ok: false, reason: 'Already owned.' };
  const blocked = v11BuyBlock(s0, itemId) ?? v12BuyBlock(itemId);
  if (blocked) return { ok: false, reason: blocked };
  if (it.price <= 0) return { ok: false, reason: it.earn ? it.earn.text + '.' : 'This one is earned, not bought.' };
  if (!isVenueOpen(s0, it.venue)) return { ok: false, reason: `Opens with ${venue(it.venue).name}.` };
  if (s0.coins < it.price) return { ok: false, reason: `Needs ${it.price - s0.coins} more coins.` };
  const s = clone(s0);
  s.coins -= it.price;
  s.owned.push(itemId);
  return { ok: true, save: s };
}

export function equip(s0: SaveData, itemId: string): SaveData {
  const it = item(itemId);
  if (!it || !s0.owned.includes(itemId)) return s0;
  const s = clone(s0);
  s.equipped[it.slot] = itemId;
  return s;
}

/** instant recovery: the approved default ball set and felt (owned by every save) */
export function restoreDefaultLook(s0: SaveData): SaveData {
  const s = clone(s0);
  s.equipped.balls = DEFAULT_EQUIPPED.balls;
  s.equipped.felt = DEFAULT_EQUIPPED.felt;
  return s;
}

/** save the current cue/balls/felt/trim as loadout `index` (0-2) */
export function saveLoadout(s0: SaveData, index: number, name: string): SaveData {
  if (index < 0 || index > 2) return s0;
  const s = clone(s0);
  const eq: Loadout['eq'] = {};
  for (const sl of LOADOUT_SLOTS) {
    const id = s.equipped[sl];
    if (id) eq[sl] = id;
  }
  const clean = name.replace(/[<>&"']/g, '').trim().slice(0, 18) || `Loadout ${index + 1}`;
  while (s.loadouts.length < index) s.loadouts.push({ name: `Loadout ${s.loadouts.length + 1}`, eq: { ...eq } });
  s.loadouts[index] = { name: clean, eq };
  return s;
}

/** equip a saved loadout: owned picks apply, anything missing falls back to that slot's default */
export function applyLoadout(s0: SaveData, index: number): { save: SaveData; fellBack: LoadoutSlot[] } {
  const lo = s0.loadouts[index];
  if (!lo) return { save: s0, fellBack: [] };
  const s = clone(s0);
  const fellBack: LoadoutSlot[] = [];
  for (const sl of LOADOUT_SLOTS) {
    const id = lo.eq[sl];
    // a pre-V10 loadout has no chalk or ferrule: keep what is equipped
    if (id === undefined && LOADOUT_OPTIONAL.includes(sl)) continue;
    if (id && s.owned.includes(id) && item(id)?.slot === sl) s.equipped[sl] = id;
    else {
      if (id) fellBack.push(sl);
      s.equipped[sl] = DEFAULT_EQUIPPED[sl];
    }
  }
  return { save: s, fellBack };
}

export function unequip(s0: SaveData, slot: Slot): SaveData {
  if (slot === 'cue' || slot === 'felt' || slot === 'balls') return s0;
  const s = clone(s0);
  s.equipped[slot] = null;
  return s;
}

// ---------------------------------------------------------------- guidance
export function currentTarget(s: SaveData): GoalView | null {
  if (s.pin) {
    const v = goalView(s, s.pin);
    if (v && !v.done) return v;
  }
  return null;
}

export function suggestedGoal(s: SaveData): string | null {
  for (const g of GOALS) if (canPin(s, g.id) && g.kind !== 'ledger' && g.kind !== 'track') return g.id;
  const open = openVenues(s.xp);
  for (const v of [...open].reverse()) if (canPin(s, `ledger-${v.id}`)) return `ledger-${v.id}`;
  return null;
}

export function nextUnlockText(s: SaveData): string {
  const v = nextVenue(s.xp);
  if (!v) return 'Every venue is open.';
  return `${v.name} opens at ${v.xp} XP · ${v.xp - s.xp} to go`;
}

/** The highest-value next action, without forcing it. */
export interface Recommendation {
  title: string;
  detail: string;
  act: string;
}
export function recommendation(s: SaveData): Recommendation | null {
  // an untried open rival in the newest open venue
  const open = openVenues(s.xp);
  for (const v of [...open].reverse()) {
    const fresh = v.rivals.find((r) => !(s.rivalWins[r] ?? 0));
    if (fresh && v.id !== 'neighborhood') return { title: `Take on ${rival(fresh).name}`, detail: `${v.name} · ${rival(fresh).traits?.[0] ?? rival(fresh).tag}`, act: `career-rival:${fresh}` };
  }
  // an affordable cue
  const clubPrice = item('cue-club-colors')?.price ?? 200;
  const cueBuy = s.coins >= clubPrice && !s.owned.includes('cue-club-colors');
  if (cueBuy) return { title: 'Club Colors is affordable', detail: `${clubPrice} coins in the Club`, act: 'nav:club' };
  // an uncleared open drill
  const drill = LESSONS.find((l) => isVenueOpen(s, l.venue) && !s.lessons[l.id]?.cleared);
  if (drill) return { title: `Drill: ${drill.name}`, detail: `+${ECONOMY.academyFirst.coins} coins on first clear`, act: `lesson:${drill.id}` };
  return null;
}

export { RIVALS };
