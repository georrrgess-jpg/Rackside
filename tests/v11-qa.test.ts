/** V11 QA additions: real manifest content end to end (no fixtures): payout totals through real physics, archive Board cards across clock moves, migration of an established save. */
import { describe, it, expect } from 'vitest';
import { LEAVE_LAYOUTS, BOARD_CARDS, ENCOUNTERS, V11_ITEMS } from '../src/game/chapters-v11';
import { playLeave, boardSpotlight, nextObjective } from '../src/game/afterHours';
import { commitLeave, commitEncounterWin, cardProgress, newV11, v11BuyBlock } from '../src/game/v11';
import { newSave, repair, type SaveData } from '../src/game/save';
import { levelOf, LOW_LEVEL_COINS } from '../src/game/economy';

const call = (l: (typeof LEAVE_LAYOUTS)[number]) => (l.kind === 'eight' ? (l.call ?? -1) : -1);
const fresh = (): SaveData => {
  const s = newSave(1);
  s.onboarding.tutorial = 'done';
  return s;
};
const wallet = (s: SaveData) => [s.coins, s.xp];
const MON = Date.UTC(2026, 0, 5);
const WK = 7 * 864e5;

describe('V11 QA: real content, real physics', () => {
  it('every shipped Gold witness judges Gold through the real simulator and pays its lifetime total once on a first shot', () => {
    for (const l of LEAVE_LAYOUTS) {
      const v = playLeave(l, l.gold[0], call(l)).verdict;
      expect(v.medal, l.id).toBe(3);
      const s = fresh();
      const a = commitLeave(s, l.id, v.medal, {});
      expect([a.firstBronze, a.firstSilver]).toEqual([true, true]);
      expect(wallet(s), l.id).toEqual([l.coins, l.xp]);
      commitLeave(s, l.id, v.medal, {});
      expect(wallet(s), `${l.id} duplicate`).toEqual([l.coins, l.xp]);
    }
  });

  it('Stop Line: Bronze then Gold pays 15/10 then the remaining 15/10, 30/20 in all', () => {
    const l = LEAVE_LAYOUTS[0];
    const s = fresh();
    commitLeave(s, l.id, 1, {});
    expect(wallet(s)).toEqual([15, 10]);
    commitLeave(s, l.id, 3, {});
    commitLeave(s, l.id, 3, {});
    expect(wallet(s)).toEqual([30, 20]);
  });

  it('a full playthrough of the real manifest pays 860 coins, 570 XP and exactly the four earned cosmetics', () => {
    const s = fresh();
    for (const l of LEAVE_LAYOUTS) commitLeave(s, l.id, playLeave(l, l.gold[0], call(l)).verdict.medal, {});
    for (const c of BOARD_CARDS) c.layouts.forEach((id, slot) => commitLeave(s, id, 3, { card: c.id, slot }));
    for (const e of ENCOUNTERS) commitEncounterWin(s, e.id);
    for (const e of ENCOUNTERS) commitEncounterWin(s, e.id);
    expect(levelOf(s.xp)).toBeLessThan(18);
    // V26: levels 2-17 reached on the way pay their coins once
    let lv = 0;
    for (let l = 2; l <= levelOf(s.xp); l++) lv += LOW_LEVEL_COINS[l];
    expect(wallet(s)).toEqual([860 + lv, 570]);
    const earned = V11_ITEMS.filter((i) => i.price < 0).map((i) => i.id);
    expect(earned).toHaveLength(4);
    for (const id of earned) expect(s.owned).toContain(id);
    // every earned item stays unbuyable, the other four sell once their gate opens
    for (const id of earned) expect(v11BuyBlock(s, id)).not.toBeNull();
    for (const i of V11_ITEMS.filter((x) => x.price > 0)) expect(v11BuyBlock(s, i.id), i.id).toBeNull();
    expect(s.v11.claims.length).toBe(6 * 2 + 4 + 3); // 12 line milestones, 4 cards, 3 wins
  });
});

describe('V11 QA: archive Board cards across clock moves', () => {
  it('a card finished after the spotlight moved pays once; a backwards clock changes nothing', () => {
    const s = fresh();
    const c = BOARD_CARDS[0];
    commitLeave(s, c.layouts[0], 3, { card: c.id, slot: 0 });
    // week 0 spotlights card 0; two weeks later card 2 is in the light and card 0 is archive
    expect(boardSpotlight(MON)).toBe(0);
    expect(boardSpotlight(MON + 2 * WK)).toBe(2);
    const before = JSON.stringify(s.v11);
    expect(cardProgress(s, c.id).cleared).toBe(1);
    commitLeave(s, c.layouts[1], 2, { card: c.id, slot: 1 });
    commitLeave(s, c.layouts[2], 1, { card: c.id, slot: 2 });
    expect(wallet(s)).toEqual([c.coins, c.xp]);
    for (const t of [MON + 3 * WK, MON - 5 * WK, MON, 0]) {
      nextObjective(s, t);
      expect(cardProgress(s, c.id)).toMatchObject({ slots: [3, 2, 1], done: true, gold: false });
    }
    commitLeave(s, c.layouts[2], 3, { card: c.id, slot: 2 });
    expect(wallet(s)).toEqual([c.coins, c.xp]);
    expect(JSON.stringify(s.v11)).not.toBe(before);
  });

  it('the objective follows the spotlight but an archive card with open slots is never lost', () => {
    const s = fresh();
    s.xp = 10;
    s.v11 = newV11();
    ENCOUNTERS.forEach((e) => s.v11.wins.push(e.id));
    for (const l of LEAVE_LAYOUTS) s.v11.lines[l.id] = { best: 1, tries: 1 };
    s.v11.board[BOARD_CARDS[0].id] = [1, 0, 0];
    for (const t of [MON, MON + WK, MON + 2 * WK, MON + 3 * WK, MON - WK]) {
      const o = nextObjective(s, t);
      expect(o?.kind).toBe('board');
    }
    // every card spotlit in turn still resolves; finishing all four ends the nudge on any date
    for (const c of BOARD_CARDS) s.v11.board[c.id] = [1, 1, 1];
    for (const t of [MON, MON + WK, MON - 9 * WK]) expect(nextObjective(s, t)).toBeNull();
  });
});

describe('V11 QA: migration of an established save', () => {
  it('a v7 save with history keeps everything, pays nothing retroactively and still pays the first Bronze later', () => {
    const base = JSON.parse(JSON.stringify(newSave(5))) as Record<string, unknown>;
    delete base.v11;
    Object.assign(base, {
      v: 7, coins: 1234, xp: 2400, owned: ['cue-house', 'cue-brass-angle', 'felt-teal'], pin: null,
      stats: { racks: 40, wins: 25, losses: 15, pots: 400, banks: 6, combos: 2, breakAndRuns: 1, goldenBreaks: 0, fouls: 9 },
      lessons: { 'drill-a': { cleared: true, tries: 3, clears: 2 } },
    });
    (base.onboarding as Record<string, unknown>).tutorial = 'done';
    const r = repair(base);
    const s = r.save;
    expect(s.v).toBe(9);
    expect(s.v11).toEqual(newV11());
    expect(wallet(s)).toEqual([1234, 2400]);
    expect(s.owned).toEqual(expect.arrayContaining(['cue-house', 'cue-brass-angle', 'felt-teal']));
    expect(s.stats.racks).toBe(40);
    expect(s.v11.claims).toEqual([]);
    expect(commitLeave(s, LEAVE_LAYOUTS[0].id, 1, {}).firstBronze).toBe(true);
    expect(wallet(s)).toEqual([1249, 2410]);
  });
});
