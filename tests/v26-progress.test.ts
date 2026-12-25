import { describe, it, expect } from 'vitest';
import { newSave, type SaveData, type LiveMatch } from '../src/game/save';
import { settleRack, levelOf, nextLevelReward, settleLevels, markV26Levels, LOW_LEVEL_COINS, LOW_LEVEL_ITEMS, levelRewards } from '../src/game/economy';
import { claimQuest, openChest, ensureDaily, DAILY } from '../src/game/daily';
import { claimWeekly, claimWeeklyBonus, claimMilestone, ensureQuests, MILESTONES } from '../src/game/v12-quests';
import { ECONOMY, LEVELS, item } from '../src/game/data';
import { newRack, type RackResult } from '../src/core/match';

const NOW = Date.UTC(2026, 11, 7, 12); // a Monday
let seq = 0;
function live(winner: 0 | 1): LiveMatch {
  const core = newRack('v26p' + seq++, 5, 0, 0);
  core.result = { reason: '8-win', selfInflicted: false, breakAndRun: false, winner } as RackResult;
  Object.assign(core.stats, { playerTurnsCompleted: 3, playerLegalStrokes: 6 });
  return { mode: 'quick', rivalId: 'mia', venueId: 'neighborhood', cupId: null, pinAtStart: null, core, startedAt: 0 };
}
const fresh = (xp = 0): SaveData => {
  const s = newSave(NOW);
  s.onboarding.tutorial = 'done';
  s.xp = xp;
  return s;
};
const finishQuests = (s: SaveData) => ensureDaily(s, NOW).quests.forEach((q) => (q.progress = q.need));

describe('V26 levels 2-17 pay, once, with no retro pay', () => {
  it('nextLevelReward previews every level from 2, and nothing for level 1 or past the cap', () => {
    expect(nextLevelReward(1)).toBeNull();
    expect(nextLevelReward(0)).toBeNull();
    expect(nextLevelReward(99)).toBeNull();
    expect(nextLevelReward(2)).toEqual({ coins: LOW_LEVEL_COINS[2] });
    for (let l = 2; l <= 17; l++) {
      const r = nextLevelReward(l)!;
      expect(r.coins, `level ${l}`).toBeGreaterThanOrEqual(50);
      expect(r.coins, `level ${l}`).toBeLessThanOrEqual(150);
    }
    for (const [l, id] of Object.entries(LOW_LEVEL_ITEMS)) {
      expect(item(id), id).toBeTruthy();
      expect(['chalk', 'emblem', 'frame']).toContain(item(id)!.slot);
      expect(nextLevelReward(Number(l))!.item).toBe(id);
    }
    // the V10 levels keep their 200 coins and items
    expect(nextLevelReward(19)).toEqual({ coins: 200, item: 'frame-level-19' });
    expect(levelRewards(18).coins).toBe(200);
  });

  it('a new save reaching level 2 is paid its coins in the rack summary', () => {
    const s = fresh();
    const r = settleRack(s, live(0));
    expect(levelOf(r.save.xp)).toBe(1);
    const r2 = settleRack(r.save, live(0));
    expect(levelOf(r2.save.xp)).toBe(2);
    expect(r2.summary.levelUp?.levels.map((l) => l.level)).toEqual([2]);
    expect(r2.summary.levelUp?.coins).toBe(LOW_LEVEL_COINS[2]);
    expect(r2.summary.coins).toBe(ECONOMY.win.coins + LOW_LEVEL_COINS[2]);
    expect(r2.save.coins).toBe(2 * ECONOMY.win.coins + LOW_LEVEL_COINS[2]);
  });

  it('an existing level-12 save gains nothing retroactively, and is paid at level 13', () => {
    const s = fresh(LEVELS[11]);
    expect(levelOf(s.xp)).toBe(12);
    const a = settleRack(s, live(1));
    expect(a.summary.levelUp).toBeUndefined();
    expect(a.save.coins).toBe(ECONOMY.loss.coins);
    // walk up to just below level 13, then cross it
    a.save.xp = LEVELS[12] - 1;
    const b = settleRack(a.save, live(1));
    expect(levelOf(b.save.xp)).toBe(13);
    expect(b.summary.levelUp?.levels.map((l) => l.level)).toEqual([13]);
    expect(b.summary.levelUp?.levels[0].items).toEqual([LOW_LEVEL_ITEMS[13]]);
    expect(b.save.owned).toContain(LOW_LEVEL_ITEMS[13]);
    expect(b.summary.coins).toBe(ECONOMY.loss.coins + LOW_LEVEL_COINS[13]);
    // and never again
    const c = settleRack(b.save, live(1));
    expect(c.summary.levelUp).toBeUndefined();
  });

  it('an existing save above 17 is never paid for levels 2-17', () => {
    const s = fresh(LEVELS[19]);
    s.ext['levels'] = 20;
    const lu = settleLevels(s, s.xp);
    expect(lu).toBeNull();
    expect(s.coins).toBe(0);
  });

  it('an item the player already bought is not granted twice, the coins still pay', () => {
    const s = fresh(LEVELS[4] - 1);
    s.owned.push(LOW_LEVEL_ITEMS[5]);
    const r = settleRack(s, live(1));
    expect(r.summary.levelUp?.levels[0]).toEqual({ level: 5, coins: LOW_LEVEL_COINS[5], items: [] });
    expect(r.save.owned.filter((i) => i === LOW_LEVEL_ITEMS[5])).toHaveLength(1);
  });

  it('markV26Levels records the first level seen and never moves it', () => {
    const s = fresh(LEVELS[6]);
    markV26Levels(s);
    expect(s.ext['v26lv']).toBe(7);
    s.xp = LEVELS[9];
    markV26Levels(s);
    expect(s.ext['v26lv']).toBe(7);
  });
});

describe('V26 claims settle levels at once (META-03)', () => {
  it('a quest claim that crosses a level pays its coins and items exactly once', () => {
    const s = fresh(LEVELS[4] - 5); // 5 XP short of level 5 (which carries an item)
    finishQuests(s);
    const c0 = s.coins;
    const r = claimQuest(s, 0, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.levelUp?.levels.map((l) => l.level)).toEqual([5]);
    expect(r.levelUp?.coins).toBe(LOW_LEVEL_COINS[5]);
    expect(r.levelUp?.levels[0].items).toEqual([LOW_LEVEL_ITEMS[5]]);
    expect(s.owned).toContain(LOW_LEVEL_ITEMS[5]);
    expect(s.coins - c0).toBe(DAILY.quest.coins + LOW_LEVEL_COINS[5]);
    // the second claim crosses nothing
    const r2 = claimQuest(s, 1, NOW);
    expect(r2.ok && r2.levelUp).toBeFalsy();
    // the next rack's summary carries no level-up, and a loss shows no deferred level coins
    const loss = settleRack(s, live(1));
    expect(loss.summary.levelUp).toBeUndefined();
    expect(loss.summary.coins).toBe(ECONOMY.loss.coins);
    expect(loss.save.owned.filter((i) => i === LOW_LEVEL_ITEMS[5])).toHaveLength(1);
  });

  it('the chest settles the level its XP reaches', () => {
    const s = fresh(LEVELS[2] - 2 * DAILY.quest.xp - DAILY.quest.xp - 1);
    finishQuests(s);
    for (let i = 0; i < 3; i++) expect(claimQuest(s, i, NOW).ok).toBe(true);
    expect(levelOf(s.xp)).toBe(2);
    s.xp = LEVELS[2] - 1;
    const c0 = s.coins;
    const r = openChest(s, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.levelUp?.levels.map((l) => l.level)).toEqual([3]);
    expect(s.coins - c0).toBe(r.coins + LOW_LEVEL_COINS[3]);
    expect(settleRack(s, live(1)).summary.levelUp).toBeUndefined();
  });

  it('weekly goals, the weekly bonus and streak rungs settle levels too', () => {
    const s = fresh(LEVELS[8] - 1);
    markV26Levels(s);
    const { st } = ensureQuests(s, NOW);
    st.goals.forEach((g) => (g.progress = g.need));
    const w = claimWeekly(s, 0, NOW);
    expect(w.ok && w.levelUp?.levels.map((l) => l.level)).toEqual([9]);
    s.xp = LEVELS[9] - 1;
    claimWeekly(s, 1, NOW);
    claimWeekly(s, 2, NOW);
    s.xp = LEVELS[10] - 1;
    const b = claimWeeklyBonus(s, NOW);
    expect(b.ok && b.levelUp?.levels.at(-1)?.level).toBe(11);
    const m = MILESTONES.find((x) => !x.auto && x.xp > 0)!;
    ensureQuests(s, NOW).st.reached = m.days;
    s.xp = LEVELS[11] - 1;
    const r = claimMilestone(s, m.days, NOW);
    expect(r.ok && r.levelUp?.levels.at(-1)?.level).toBe(12);
    expect(settleRack(s, live(1)).summary.levelUp).toBeUndefined();
  });
});
