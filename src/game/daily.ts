/**
 * Daily Table: three quests a day, a chest for clearing all three and a streak for coming back.
 * Quests are rolled deterministically from the local date, so a day's set never changes on reload
 * and needs no network. Progress comes only from settled, eligible events (racks, drills, Nights),
 * and every reward is claimed once per quest per day.
 */
import type { SaveData } from './save';
import { trackWeekly, noteDayClaim, noteChest, questPaid, chestPaid, markQuestPaid, markChestPaid, paidOn, settleChest } from './v12-quests';
import { settleClaimLevels, type LevelUp } from './economy';

export type QuestKind = 'pots' | 'wins' | 'racks' | 'drills' | 'banks' | 'stars' | 'run' | 'combos' | 'eight';
export interface QuestDef {
  kind: QuestKind;
  /** needs by tier: early, mid, late career */
  need: [number, number, number];
  text: (n: number) => string;
  act: string;
}
export const QUESTS: QuestDef[] = [
  { kind: 'pots', need: [8, 12, 16], text: (n) => `Pot ${n} balls in racks`, act: 'continue' },
  { kind: 'wins', need: [1, 2, 2], text: (n) => (n === 1 ? 'Win a rack' : `Win ${n} racks`), act: 'continue' },
  { kind: 'racks', need: [2, 3, 3], text: (n) => `Finish ${n} racks`, act: 'quick' },
  { kind: 'drills', need: [1, 2, 2], text: (n) => (n === 1 ? 'Clear an Academy drill' : `Clear ${n} Academy drills`), act: 'nav:academy' },
  { kind: 'banks', need: [1, 1, 2], text: (n) => (n === 1 ? 'Pot a bank shot' : `Pot ${n} bank shots`), act: 'continue' },
  { kind: 'stars', need: [2, 3, 4], text: (n) => `Earn ${n} Club Night stars`, act: 'nav:nights' },
  { kind: 'run', need: [2, 3, 4], text: (n) => `Pot ${n} in a row in one visit`, act: 'continue' },
  { kind: 'combos', need: [1, 1, 1], text: () => 'Pot a combination', act: 'continue' },
  { kind: 'eight', need: [1, 1, 1], text: () => 'Win a rack on the 8', act: 'continue' },
];

export const DAILY = {
  quest: { coins: 40, xp: 15 },
  chest: { coins: 120, xp: 30 },
  /** extra chest coins per streak day, capped at 7 days */
  streakCoins: 15,
  /** exclusive cue for a seven-day streak */
  streakCue: 'cue-hot-streak',
  streakCueDays: 7,
};

export interface Quest {
  kind: QuestKind;
  need: number;
  progress: number;
  claimed: boolean;
}
export interface DailyState {
  day: string;
  quests: Quest[];
  chest: boolean;
  /** consecutive days with at least one quest claimed */
  streak: number;
  /** the last day a quest was claimed */
  lastClaimDay: string;
  bestStreak: number;
}

export function dayKey(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function prevDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d - 1, 12).getTime());
}
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function newDaily(): DailyState {
  return { day: '', quests: [], chest: false, streak: 0, lastClaimDay: '', bestStreak: 0 };
}

/** the day's three quests: deterministic per date, scaled to career progress, Club Nights only once open */
export function rollQuests(day: string, xp: number): Quest[] {
  const tier = xp < 420 ? 0 : xp < 1890 ? 1 : 2;
  const pool = QUESTS.filter((q) => q.kind !== 'stars' || xp >= 280);
  let h = hash(`rackside-daily-${day}`);
  const picks: QuestDef[] = [];
  // always one easy volume quest so every day is finishable in a couple of racks
  const easy = pool.filter((q) => q.kind === 'pots' || q.kind === 'racks');
  picks.push(easy[h % easy.length]);
  while (picks.length < 3) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const q = pool[h % pool.length];
    if (!picks.includes(q) && !(picks[0].kind === 'pots' && q.kind === 'racks') && !(picks[0].kind === 'racks' && q.kind === 'pots')) picks.push(q);
  }
  return picks.map((q) => ({ kind: q.kind, need: q.need[tier], progress: 0, claimed: false }));
}

/** roll over to today if needed; a missed day resets the streak */
export function ensureDaily(s: SaveData, now: number): DailyState {
  const day = dayKey(now);
  const d = s.daily;
  if (d.day !== day) {
    d.day = day;
    d.quests = rollQuests(day, s.xp);
    d.chest = false;
    // a missed day resets the streak; a clock that moved back (day before the last claim) never does
    if (d.lastClaimDay && d.lastClaimDay !== day && d.lastClaimDay !== prevDay(day) && d.lastClaimDay < day) d.streak = 0;
    // V13: a day that already paid (the clock went back to it) comes back done, never claimable twice
    const paid = paidOn(s, day);
    d.quests.forEach((q, i) => {
      if (paid.quests[i]) {
        q.progress = q.need;
        q.claimed = true;
      }
    });
    if (paid.chest) d.chest = true;
  }
  return d;
}

export interface DailyEvent {
  pots?: number;
  wins?: number;
  racks?: number;
  drills?: number;
  banks?: number;
  stars?: number;
  run?: number;
  combos?: number;
  eight?: number;
}
/** add settled progress to today's quests; returns quests that just became complete */
export function trackDaily(s: SaveData, ev: DailyEvent, now: number): QuestKind[] {
  const d = ensureDaily(s, now);
  const done: QuestKind[] = [];
  for (const q of d.quests) {
    const v = ev[q.kind] ?? 0;
    if (!v || q.progress >= q.need) continue;
    // "in a row" is a best-of, everything else accumulates
    q.progress = q.kind === 'run' ? Math.max(q.progress, Math.min(q.need, v)) : Math.min(q.need, q.progress + v);
    if (q.progress >= q.need) done.push(q.kind);
  }
  // V12: the weekly challenge counts the same settled events
  trackWeekly(s, ev, now);
  return done;
}

/** V26: `levelUp` is set when the claim's XP crossed a level (settled inside the claim; its coins are already paid) */
export type ClaimResult = { ok: true; coins: number; xp: number; item: string | null; levelUp?: LevelUp } | { ok: false; reason: string };

export function claimQuest(s: SaveData, index: number, now: number): ClaimResult {
  const d = ensureDaily(s, now);
  const q = d.quests[index];
  if (!q) return { ok: false, reason: 'No such quest.' };
  if (q.claimed) return { ok: false, reason: 'Already claimed.' };
  if (q.progress < q.need) return { ok: false, reason: 'Not finished yet.' };
  if (questPaid(s, d.day, index)) return { ok: false, reason: 'Already claimed.' };
  q.claimed = true;
  markQuestPaid(s, d.day, index, now);
  const xb = s.xp;
  s.coins += DAILY.quest.coins;
  s.xp += DAILY.quest.xp;
  let item: string | null = null;
  // the streak only moves forward: a claim on a day before the last claim (clock set back) pays but changes nothing
  if (d.lastClaimDay !== d.day && !(d.lastClaimDay && d.day < d.lastClaimDay)) {
    d.streak = d.lastClaimDay === prevDay(d.day) ? d.streak + 1 : 1;
    d.lastClaimDay = d.day;
    d.bestStreak = Math.max(d.bestStreak, d.streak);
    if (d.streak >= DAILY.streakCueDays && !s.owned.includes(DAILY.streakCue)) {
      s.owned.push(DAILY.streakCue);
      item = DAILY.streakCue;
    }
    noteDayClaim(s, now);
  }
  const levelUp = settleClaimLevels(s, xb);
  return { ok: true, coins: DAILY.quest.coins, xp: DAILY.quest.xp, item, ...(levelUp ? { levelUp } : {}) };
}

export function chestReady(d: DailyState): boolean {
  return !d.chest && d.quests.length === 3 && d.quests.every((q) => q.claimed);
}
export function chestCoins(d: DailyState): number {
  return DAILY.chest.coins + DAILY.streakCoins * Math.min(7, d.streak);
}
export function openChest(s: SaveData, now: number): ClaimResult {
  const d = ensureDaily(s, now);
  if (!chestReady(d)) return { ok: false, reason: d.chest ? 'Already opened today.' : 'Claim all three quests first.' };
  if (chestPaid(s, d.day)) return { ok: false, reason: 'Already opened today.' };
  d.chest = true;
  markChestPaid(s, d.day, now);
  const coins = chestCoins(d);
  const xb = s.xp;
  s.coins += coins;
  s.xp += DAILY.chest.xp;
  noteChest(s, now);
  // V13: the chest can also hold a cosmetic (one roll per day, never a duplicate)
  const item = settleChest(s, d.day, now);
  const levelUp = settleClaimLevels(s, xb);
  return { ok: true, coins, xp: DAILY.chest.xp, item, ...(levelUp ? { levelUp } : {}) };
}

export function questText(q: Quest): string {
  return QUESTS.find((x) => x.kind === q.kind)!.text(q.need);
}
export function questAct(q: Quest): string {
  return QUESTS.find((x) => x.kind === q.kind)!.act;
}
