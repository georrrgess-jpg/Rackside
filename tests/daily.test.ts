import { describe, it, expect } from 'vitest';
import { newSave, repair, LiveMatch, SaveData } from '../src/game/save';
import { settleRack, settleLesson, settleNight } from '../src/game/economy';
import { ensureDaily, rollQuests, claimQuest, openChest, chestReady, dayKey, DAILY, trackDaily } from '../src/game/daily';
import { newRack } from '../src/core/match';

const T0 = new Date(2026, 11, 2, 10).getTime();
const DAY = 86400000;
let seq = 0;
function rack(s: SaveData, win: boolean, now: number, stats: Record<string, unknown> = {}) {
  const core = newRack('d' + seq++, 5, 0, 0);
  core.result = { reason: '8-win', selfInflicted: false, breakAndRun: false, winner: win ? 0 : 1 };
  Object.assign(core.stats, { playerTurnsCompleted: 3, playerLegalStrokes: 6, playerPots: 4, bestRun: 2 }, stats);
  const live: LiveMatch = { mode: 'quick', rivalId: 'mia', venueId: 'neighborhood', cupId: null, pinAtStart: null, core, startedAt: 0 };
  return settleRack(s, live, now).save;
}
const finishAll = (s: SaveData, now: number) => {
  for (const q of ensureDaily(s, now).quests) q.progress = q.need;
};

describe('daily table', () => {
  it('rolls the same three distinct quests for a day and changes the next day', () => {
    const a = rollQuests('2026-12-02', 0);
    expect(a).toEqual(rollQuests('2026-12-02', 0));
    expect(new Set(a.map((q) => q.kind)).size).toBe(3);
    expect(a.some((q) => q.kind === 'pots' || q.kind === 'racks')).toBe(true);
    expect(a.some((q) => q.kind === 'stars')).toBe(false);
    const days = new Set(Array.from({ length: 10 }, (_, i) => JSON.stringify(rollQuests(dayKey(T0 + i * DAY), 5000))));
    expect(days.size).toBeGreaterThan(3);
  });
  it('eligible racks move quests; claiming pays once; the chest pays after all three', () => {
    let s = newSave();
    s = rack(s, true, T0);
    const d = s.daily;
    expect(d.day).toBe(dayKey(T0));
    expect(d.quests.some((q) => q.progress > 0)).toBe(true);
    finishAll(s, T0);
    const c0 = s.coins;
    expect(claimQuest(s, 0, T0).ok).toBe(true);
    expect(claimQuest(s, 0, T0).ok).toBe(false);
    expect(s.coins).toBe(c0 + DAILY.quest.coins);
    expect(openChest(s, T0).ok).toBe(false);
    claimQuest(s, 1, T0);
    claimQuest(s, 2, T0);
    expect(chestReady(s.daily)).toBe(true);
    const r = openChest(s, T0);
    expect(r.ok && r.coins).toBe(DAILY.chest.coins + DAILY.streakCoins);
    expect(openChest(s, T0).ok).toBe(false);
  });
  it('conceded racks do not count', () => {
    const s = newSave();
    const core = newRack('dc', 5, 0, 0);
    core.result = { reason: 'conceded', selfInflicted: true, breakAndRun: false, winner: 1 };
    const out = settleRack(s, { mode: 'quick', rivalId: 'mia', venueId: 'neighborhood', cupId: null, pinAtStart: null, core, startedAt: 0 }, T0).save;
    expect(out.daily.quests.every((q) => q.progress === 0)).toBe(true);
  });
  it('drills and Night stars count', () => {
    let s = newSave();
    s.xp = 300;
    s.daily.day = dayKey(T0);
    s.daily.quests = [{ kind: 'drills', need: 1, progress: 0, claimed: false }, { kind: 'stars', need: 2, progress: 0, claimed: false }, { kind: 'pots', need: 8, progress: 0, claimed: false }];
    s = settleLesson(s, 'straight-in', true, 'x', T0).save;
    s = settleNight(s, 'early-table', [1, 1, 0], 'y', T0).save;
    expect(s.daily.quests.map((q) => q.progress)).toEqual([1, 2, 0]);
  });
  it('a streak grows on consecutive days, resets after a gap, and day seven grants the cue', () => {
    const s = newSave();
    for (let i = 0; i < 7; i++) {
      finishAll(s, T0 + i * DAY);
      claimQuest(s, 0, T0 + i * DAY);
    }
    expect(s.daily.streak).toBe(7);
    expect(s.owned).toContain(DAILY.streakCue);
    ensureDaily(s, T0 + 9 * DAY);
    expect(s.daily.streak).toBe(0);
    expect(s.daily.bestStreak).toBe(7);
  });
  it('run quests take the best visit, not a sum', () => {
    const s = newSave();
    s.daily.day = dayKey(T0);
    s.daily.quests = [{ kind: 'run', need: 3, progress: 0, claimed: false }, { kind: 'pots', need: 8, progress: 0, claimed: false }, { kind: 'wins', need: 1, progress: 0, claimed: false }];
    trackDaily(s, { run: 2 }, T0);
    trackDaily(s, { run: 2 }, T0);
    expect(s.daily.quests[0].progress).toBe(2);
  });
  it('v5 repair keeps valid daily state, drops junk, and marks existing players as onboarded', () => {
    const s = newSave();
    finishAll(s, T0);
    const r = repair(JSON.parse(JSON.stringify(s))).save;
    expect(r.daily.quests.length).toBe(3);
    expect(repair({ ...JSON.parse(JSON.stringify(s)), daily: { quests: [{ kind: 'bogus' }] } }).save.daily.quests).toEqual([]);
    const old = repair({ v: 4, xp: 500, coins: 10 }).save;
    expect(old.onboarding.tutorial).toBe('done');
    expect(old.onboarding.welcomed).toBe(true);
    const fresh = repair({ v: 4 }).save;
    expect(fresh.onboarding.tutorial).toBe('pending');
    expect(repair({ v: 5, onboarding: { name: '<b>Ace</b>' } }).save.onboarding.name).toBe('bAce/b');
  });
});
