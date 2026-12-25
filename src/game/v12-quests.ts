/**
 * V12 Quests: the weekly challenge and the streak ladder, layered on the Daily Table (game/daily.ts).
 *
 * All state lives in s.ext['v12-quests'] (no save version change).
 * - Weekly: three goals per UTC week (Monday 00:00 UTC), picked deterministically from the week number
 *   (one volume, one skill, one habit goal), progress counted from the same settled events the daily quests
 *   use (daily.trackDaily forwards them). Each goal pays once per week, plus a bonus for all three.
 * - Every payout is guarded by a claim key kept in `paid` (`w<week>:<slot>`, `w<week>:all`, `m<days>`), so a
 *   reload, a re-roll or a clock change can never pay the same thing twice.
 * - Clock reversal: a clock that moves back to an earlier week never rewinds a week that already paid; it
 *   freezes the weekly goals (no progress, no claims) until real time catches up.
 * - No retroactive pay: a fresh state starts every goal at zero, and streak rungs a player had already
 *   passed when the state was created (`base`) are shown as done but never pay.
 * V13 adds, in the same `paid` list: daily claim keys (`q:<day>:<slot>` per quest, `cc:<day>` per chest) so a
 * replayed or reversed day can never pay twice, and the chest's cosmetic roll (`cx:<day>`, one per day, never a
 * duplicate of something owned, guaranteed after `CHEST_PITY` dry chests).
 */
import type { SaveData } from './save';
import type { DailyEvent } from './daily';
import { CHEST_POOL, CHEST_WEIGHT, CHEST_TIER } from './chapters-v13';
import { settleClaimLevels, type LevelUp } from './economy';

export const QKEY = 'v12-quests';
const DAY = 86_400_000;

export type WeeklyKind = 'pots' | 'racks' | 'wins' | 'drills' | 'banks' | 'combos' | 'eight' | 'run' | 'stars' | 'days' | 'chests';
export interface WeeklyDef {
  kind: WeeklyKind;
  group: 'volume' | 'skill' | 'habit';
  /** needs by career tier: early, mid, late */
  need: [number, number, number];
  text: (n: number) => string;
  act: string;
}
export const WEEKLY: WeeklyDef[] = [
  { kind: 'pots', group: 'volume', need: [30, 45, 60], text: (n) => `Pot ${n} balls this week`, act: 'continue' },
  { kind: 'racks', group: 'volume', need: [6, 9, 12], text: (n) => `Finish ${n} racks this week`, act: 'quick' },
  { kind: 'wins', group: 'volume', need: [3, 5, 6], text: (n) => `Win ${n} racks this week`, act: 'continue' },
  { kind: 'drills', group: 'skill', need: [3, 5, 6], text: (n) => `Clear ${n} Academy drills`, act: 'nav:academy' },
  { kind: 'banks', group: 'skill', need: [2, 4, 6], text: (n) => `Pot ${n} bank shots`, act: 'continue' },
  { kind: 'combos', group: 'skill', need: [2, 3, 4], text: (n) => `Pot ${n} combinations`, act: 'continue' },
  { kind: 'eight', group: 'skill', need: [1, 2, 3], text: (n) => (n === 1 ? 'Win a rack on the 8' : `Win ${n} racks on the 8`), act: 'continue' },
  { kind: 'run', group: 'skill', need: [4, 5, 6], text: (n) => `Pot ${n} in a row in one visit`, act: 'continue' },
  { kind: 'stars', group: 'skill', need: [6, 9, 12], text: (n) => `Earn ${n} Club Night stars`, act: 'nav:nights' },
  { kind: 'days', group: 'habit', need: [3, 4, 5], text: (n) => `Claim a daily quest on ${n} different days`, act: 'nav:quests' },
  { kind: 'chests', group: 'habit', need: [2, 3, 4], text: (n) => `Open the daily chest ${n} times`, act: 'nav:quests' },
];
const wdef = (k: WeeklyKind) => WEEKLY.find((w) => w.kind === k)!;
export const weeklyText = (g: WGoal): string => wdef(g.kind).text(g.need);
export const weeklyAct = (g: WGoal): string => wdef(g.kind).act;

export const QREWARD = {
  goal: { coins: 120, xp: 40 },
  /** all three weekly goals claimed */
  bonus: { coins: 240, xp: 80 },
};

export interface Milestone {
  days: number;
  coins: number;
  xp: number;
  /** a cosmetic that pays at this rung (V13: with the coins, once) */
  item?: string;
  /** the item is granted by daily.claimQuest the moment the streak gets here (the day-7 Hot Streak cue), not claimed */
  auto?: boolean;
}
export const MILESTONES: Milestone[] = [
  { days: 7, coins: 0, xp: 0, item: 'cue-hot-streak', auto: true },
  { days: 14, coins: 350, xp: 70, item: 'v13-felt-fortnight-ember' },
  { days: 30, coins: 1000, xp: 200, item: 'v13-cue-thirty-strong' },
];

export interface WGoal {
  kind: WeeklyKind;
  need: number;
  progress: number;
}
export interface QState {
  week: number;
  goals: WGoal[];
  paid: string[];
  /** streak the player already had when this state was created: rungs at or under it never pay */
  base: number;
  /** longest streak seen since then */
  reached: number;
  /** the last UTC day counted for a "different days" goal */
  dayMark: number;
  /** chests opened since the last cosmetic drop (the pity counter) */
  dry: number;
  /** the latest cosmetic a chest dropped, as `<day>|<item id>` (so an opened chest can still show it) */
  drop: string;
}

// ---------------------------------------------------------------- weeks
/** whole weeks since the first Monday of 1970 (UTC) */
export function weekIndex(now: number): number {
  return Math.floor((Math.floor(now / DAY) + 3) / 7);
}
export const weekStart = (idx: number): number => (idx * 7 - 3) * DAY;
export function weekLabel(idx: number): string {
  const f = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `${f(weekStart(idx))} to ${f(weekStart(idx) + 6 * DAY)}`;
}
/** ms until the next Monday 00:00 UTC */
export const weekLeft = (now: number): number => weekStart(weekIndex(now) + 1) - now;
const utcDay = (now: number) => Math.floor(now / DAY);

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** the week's three goals: one volume, one skill, one habit goal, the same for a given week and tier */
export function rollWeekly(week: number, xp: number): WGoal[] {
  const tier = xp < 420 ? 0 : xp < 1890 ? 1 : 2;
  let h = hash(`rackside-weekly-${week}`);
  const pick = (g: WeeklyDef['group']): WeeklyDef => {
    const pool = WEEKLY.filter((w) => w.group === g && (w.kind !== 'stars' || xp >= 280));
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    return pool[h % pool.length];
  };
  return (['volume', 'skill', 'habit'] as const).map((g) => {
    const d = pick(g);
    return { kind: d.kind, need: d.need[tier], progress: 0 };
  });
}

// ---------------------------------------------------------------- state
function sane(v: unknown): QState | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (!Number.isFinite(o.week) || !Array.isArray(o.goals) || !Array.isArray(o.paid)) return null;
  const goals: WGoal[] = [];
  for (const g of o.goals as Record<string, unknown>[]) {
    if (!g || !WEEKLY.some((w) => w.kind === g.kind) || !Number.isFinite(g.need) || !Number.isFinite(g.progress)) return null;
    goals.push({ kind: g.kind as WeeklyKind, need: Math.max(1, Math.floor(g.need as number)), progress: Math.max(0, Math.floor(g.progress as number)) });
  }
  if (goals.length !== 3) return null;
  const n = (x: unknown) => (Number.isFinite(x) ? Math.max(0, Math.floor(x as number)) : 0);
  return { week: Math.floor(o.week as number), goals, paid: (o.paid as unknown[]).filter((p): p is string => typeof p === 'string').slice(-600), base: n(o.base), reached: n(o.reached), dayMark: n(o.dayMark), dry: n(o.dry), drop: typeof o.drop === 'string' ? o.drop.slice(0, 80) : '' };
}

const paidAny = (st: QState, week: number) => st.paid.some((k) => k.startsWith(`w${week}:`));

/** the state for `now`: created, rolled to a new week, or (clock moved back) left frozen; `behind` says so */
export function ensureQuests(s: SaveData, now: number): { st: QState; behind: boolean } {
  const wk = weekIndex(now);
  let st = sane(s.ext[QKEY]);
  if (!st) {
    st = { week: wk, goals: rollWeekly(wk, s.xp), paid: [], base: s.daily.streak, reached: s.daily.streak, dayMark: 0, dry: 0, drop: '' };
  } else if (wk > st.week) {
    st.week = wk;
    st.goals = rollWeekly(wk, s.xp);
  } else if (wk < st.week && !paidAny(st, st.week)) {
    // the clock jumped forward and back: nothing was paid in the later week, so settle on the real one
    st.week = wk;
    st.goals = rollWeekly(wk, s.xp);
  }
  s.ext[QKEY] = st;
  return { st, behind: wk < st.week };
}

/** daily.trackDaily forwards every settled event here: weekly progress, never retroactive, frozen while the clock is behind */
export function trackWeekly(s: SaveData, ev: DailyEvent, now: number): void {
  const { st, behind } = ensureQuests(s, now);
  if (behind) return;
  for (const g of st.goals) {
    const v = (ev as Record<string, number | undefined>)[g.kind] ?? 0;
    if (!v || g.progress >= g.need || g.kind === 'days' || g.kind === 'chests') continue;
    g.progress = g.kind === 'run' ? Math.max(g.progress, Math.min(g.need, v)) : Math.min(g.need, g.progress + v);
  }
}
/** the first daily quest claimed on a day */
export function noteDayClaim(s: SaveData, now: number): void {
  const { st, behind } = ensureQuests(s, now);
  st.reached = Math.max(st.reached, s.daily.streak);
  const d = utcDay(now);
  if (behind || d <= st.dayMark) return;
  st.dayMark = d;
  for (const g of st.goals) if (g.kind === 'days') g.progress = Math.min(g.need, g.progress + 1);
}
export function noteChest(s: SaveData, now: number): void {
  const { st, behind } = ensureQuests(s, now);
  if (behind) return;
  for (const g of st.goals) if (g.kind === 'chests') g.progress = Math.min(g.need, g.progress + 1);
}

// ---------------------------------------------------------------- claims
/** V26: `levelUp` is set when the claim's XP crossed a level (settled inside the claim) */
export type QClaim = { ok: true; coins: number; xp: number; item: string | null; levelUp?: LevelUp } | { ok: false; reason: string };
const withLevels = (s: SaveData, xb: number, r: { ok: true; coins: number; xp: number; item: string | null }): QClaim => {
  const levelUp = settleClaimLevels(s, xb);
  return levelUp ? { ...r, levelUp } : r;
};
const goalKey = (st: QState, i: number) => `w${st.week}:${i}`;
const bonusKey = (st: QState) => `w${st.week}:all`;
const BEHIND = 'Your clock is behind the last weekly reset. Weekly goals resume when it catches up.';

export function weeklyClaimed(st: QState, i: number): boolean {
  return st.paid.includes(goalKey(st, i));
}
export function weeklyDone(g: WGoal): boolean {
  return g.progress >= g.need;
}

export function claimWeekly(s: SaveData, i: number, now: number): QClaim {
  const { st, behind } = ensureQuests(s, now);
  if (behind) return { ok: false, reason: BEHIND };
  const g = st.goals[i];
  if (!g) return { ok: false, reason: 'No such goal.' };
  if (weeklyClaimed(st, i)) return { ok: false, reason: 'Already claimed this week.' };
  if (!weeklyDone(g)) return { ok: false, reason: 'Not finished yet.' };
  st.paid.push(goalKey(st, i));
  const xb = s.xp;
  s.coins += QREWARD.goal.coins;
  s.xp += QREWARD.goal.xp;
  return withLevels(s, xb, { ok: true, coins: QREWARD.goal.coins, xp: QREWARD.goal.xp, item: null });
}
export function bonusReady(st: QState): boolean {
  return !st.paid.includes(bonusKey(st)) && st.goals.every((_, i) => weeklyClaimed(st, i));
}
export function claimWeeklyBonus(s: SaveData, now: number): QClaim {
  const { st, behind } = ensureQuests(s, now);
  if (behind) return { ok: false, reason: BEHIND };
  if (st.paid.includes(bonusKey(st))) return { ok: false, reason: 'Already claimed this week.' };
  if (!bonusReady(st)) return { ok: false, reason: 'Claim all three weekly goals first.' };
  st.paid.push(bonusKey(st));
  const xb = s.xp;
  s.coins += QREWARD.bonus.coins;
  s.xp += QREWARD.bonus.xp;
  return withLevels(s, xb, { ok: true, coins: QREWARD.bonus.coins, xp: QREWARD.bonus.xp, item: null });
}

export type RungState = 'done' | 'ready' | 'locked';
export function rungState(s: SaveData, st: QState, m: Milestone): RungState {
  if (m.auto) {
    // paid by daily.claimQuest the moment the streak gets there
    return m.item && s.owned.includes(m.item) ? 'done' : 'locked';
  }
  if (st.paid.includes(`m${m.days}`) || m.days <= st.base) return 'done';
  return st.reached >= m.days ? 'ready' : 'locked';
}
export function claimMilestone(s: SaveData, days: number, now: number): QClaim {
  const { st } = ensureQuests(s, now);
  const m = MILESTONES.find((x) => x.days === days);
  if (!m || m.auto) return { ok: false, reason: 'No such reward.' };
  const state = rungState(s, st, m);
  if (state === 'done') return { ok: false, reason: 'Already claimed.' };
  if (state !== 'ready') return { ok: false, reason: `Reach a ${days}-day streak first.` };
  st.paid.push(`m${days}`);
  const xb = s.xp;
  s.coins += m.coins;
  s.xp += m.xp;
  let item: string | null = null;
  if (m.item && !s.owned.includes(m.item)) {
    s.owned.push(m.item);
    item = m.item;
  }
  return withLevels(s, xb, { ok: true, coins: m.coins, xp: m.xp, item });
}

// ---------------------------------------------------------------- daily claim keys (clock-reversal safety)
const DAYKEY = /^\d{4}-\d{2}-\d{2}$/;
const qKey = (day: string, i: number) => `q:${day}:${i}`;
const cKey = (day: string) => `cc:${day}`;
const xKey = (day: string) => `cx:${day}`;
const paidList = (s: SaveData): string[] => {
  const p = (s.ext[QKEY] as { paid?: unknown } | undefined)?.paid;
  return Array.isArray(p) ? (p as unknown[]).filter((k): k is string => typeof k === 'string') : [];
};
/** has this daily quest already paid on that local day (kept across rerolls and clock changes)? */
export const questPaid = (s: SaveData, day: string, i: number): boolean => paidList(s).includes(qKey(day, i));
export const chestPaid = (s: SaveData, day: string): boolean => paidList(s).includes(cKey(day));
export function markQuestPaid(s: SaveData, day: string, i: number, now: number): void {
  const { st } = ensureQuests(s, now);
  if (!st.paid.includes(qKey(day, i))) st.paid.push(qKey(day, i));
}
export function markChestPaid(s: SaveData, day: string, now: number): void {
  const { st } = ensureQuests(s, now);
  if (!st.paid.includes(cKey(day))) st.paid.push(cKey(day));
}
/** what a day already paid: used when a day is rolled again (the clock went back) so it shows as done, not claimable */
export function paidOn(s: SaveData, day: string): { quests: boolean[]; chest: boolean } {
  const p = paidList(s);
  return { quests: [0, 1, 2].map((i) => p.includes(qKey(day, i))), chest: p.includes(cKey(day)) };
}

// ---------------------------------------------------------------- calendar
const pad = (n: number) => String(n).padStart(2, '0');
const noon = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
const keyOf = (t: Date) => `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
export const shiftDay = (k: string, n: number): string => keyOf(new Date(noon(k).getTime() + n * DAY));

export interface Dot {
  day: string;
  /** weekday letter */
  letter: string;
  state: 'done' | 'today' | 'missed';
  /** this is today */
  now: boolean;
}
/** the last seven local days: a day counts when a quest paid on it or it sits inside the current streak run */
export function streakDots(s: SaveData, today: string): Dot[] {
  const d = s.daily;
  const p = paidList(s);
  const lastKey = DAYKEY.test(d.lastClaimDay) ? d.lastClaimDay : '';
  const first = lastKey && d.streak > 0 ? shiftDay(lastKey, -(d.streak - 1)) : '';
  return Array.from({ length: 7 }, (_, k) => {
    const day = shiftDay(today, k - 6);
    const done = (!!first && day >= first && day <= lastKey) || p.some((x) => x.startsWith(`q:${day}:`));
    const isNow = day === today;
    return { day, letter: 'SMTWTFS'[noon(day).getDay()], state: done ? 'done' : isNow ? 'today' : 'missed', now: isNow };
  });
}

// ---------------------------------------------------------------- chest cosmetic
/** the share of chests that carry a cosmetic, and how many dry chests guarantee the next one */
export const CHEST_RATE = 30;
export const CHEST_PITY = 4;
/** the cosmetic today's chest holds, or null: pure (same answer all day), never an item the player owns */
export function chestDrop(s: SaveData, day: string): string | null {
  const pool = CHEST_POOL.filter((id) => !s.owned.includes(id));
  if (!pool.length) return null;
  const dry = sane(s.ext[QKEY])?.dry ?? 0;
  if (dry < CHEST_PITY && hash(`rackside-chest-${day}`) % 100 >= CHEST_RATE) return null;
  const w = pool.map((id) => CHEST_WEIGHT[CHEST_TIER[id]]);
  let r = hash(`rackside-chest-pick-${day}`) % w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) {
    if (r < w[i]) return pool[i];
    r -= w[i];
  }
  return pool[0];
}
/** the cosmetic a chest dropped on that day (still shown after the chest is open), or null */
export function droppedOn(s: SaveData, day: string): string | null {
  const d = sane(s.ext[QKEY])?.drop ?? '';
  return d.startsWith(`${day}|`) ? d.slice(day.length + 1) : null;
}
/** pay the day's cosmetic once (called as the chest opens); a second call for the same day pays nothing */
export function settleChest(s: SaveData, day: string, now: number): string | null {
  const { st } = ensureQuests(s, now);
  if (st.paid.includes(xKey(day))) return null;
  const id = chestDrop(s, day);
  st.paid.push(xKey(day));
  if (id && !s.owned.includes(id)) {
    s.owned.push(id);
    st.dry = 0;
    st.drop = `${day}|${id}`;
    return id;
  }
  st.dry += 1;
  return null;
}

// ---------------------------------------------------------------- views
export interface WeeklyView {
  st: QState;
  behind: boolean;
  label: string;
  goals: { g: WGoal; i: number; claimed: boolean; ready: boolean }[];
  claimedN: number;
  bonusReady: boolean;
  bonusClaimed: boolean;
}
export function weeklyView(s: SaveData, now: number): WeeklyView {
  const { st, behind } = ensureQuests(s, now);
  const goals = st.goals.map((g, i) => ({ g, i, claimed: weeklyClaimed(st, i), ready: !behind && weeklyDone(g) && !weeklyClaimed(st, i) }));
  return { st, behind, label: weekLabel(st.week), goals, claimedN: goals.filter((x) => x.claimed).length, bonusReady: !behind && bonusReady(st), bonusClaimed: st.paid.includes(bonusKey(st)) };
}
