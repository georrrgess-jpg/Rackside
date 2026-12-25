/** V11 After Hours progression: save v8 namespace, one-operation payouts, unlock chain, gates, atomicity. */
import { describe, it, expect, beforeEach } from 'vitest';
import { newSave, repair, exportSave, importSave, SAVE_VERSION, type SaveData } from '../src/game/save';
import { buy, levelOf } from '../src/game/economy';
import { item } from '../src/game/data';
import { LEAVE_LAYOUTS, BOARD_CARDS, ENCOUNTERS, type LeaveLayout, type BoardCard, type Encounter } from '../src/game/chapters-v11';
import { newV11, repairV11, commitLeave, commitEncounterWin, leaveUnlocked, encounterUnlocked, cardProgress, cardGold, collection, v11Gate, v11Hooks, addShot, deleteShot, markOpen } from '../src/game/v11';

// spec tables stand in for the manifest until Content lands (the arrays are shared by reference)
const SPEC: [string, number, number][] = [['stop-line', 30, 20], ['back-in-frame', 35, 25], ['follow-through', 40, 30], ['thread-the-gap', 50, 35], ['night-switch', 55, 40], ['last-order', 70, 50]];
if (!LEAVE_LAYOUTS.length) SPEC.forEach(([n, coins, xp], i) => LEAVE_LAYOUTS.push({ id: 'v11-leave-' + n, name: n, order: i + 1, coins, xp } as LeaveLayout));
const CARDS: [string, string[], number, number, string?][] = [
  ['vinyl-warmup', [0, 1, 2].map(String), 55, 35],
  ['rooftop-angles', ['0', '3', '4'], 65, 40],
  ['night-market-run', ['1', '3', '5'], 75, 45],
  ['last-call', ['2', '4', '5'], 85, 50, 'v11-emblem-last-call'],
];
if (!BOARD_CARDS.length) CARDS.forEach(([n, l, coins, xp, it]) => BOARD_CARDS.push({ id: 'v11-board-' + n, name: n, layouts: l.map((i) => LEAVE_LAYOUTS[+i].id) as BoardCard['layouts'], coins, xp, item: it }));
if (!ENCOUNTERS.length)
  ENCOUNTERS.push(
    { id: 'v11-velvet-one-visit', unlock: 'two-bronze', coins: 75, xp: 50, item: 'v11-cue-needle-drop' } as Encounter,
    { id: 'v11-velvet-rail-locked', unlock: 'v11-velvet-one-visit', coins: 100, xp: 65, item: 'v11-felt-blue-hour' } as Encounter,
    { id: 'v11-velvet-final-side', unlock: 'v11-velvet-rail-locked', coins: 125, xp: 85, item: 'v11-frame-house-lights' } as Encounter,
  );

const L = LEAVE_LAYOUTS.map((l) => l.id);
const C = BOARD_CARDS.map((c) => c.id);
const E = ENCOUNTERS.map((e) => e.id);
const fresh = (): SaveData => {
  const s = newSave(1);
  s.onboarding.tutorial = 'done';
  // V26: level baseline already marked, so these totals measure After Hours pay only (level pay: v26-progress)
  s.ext['v26lv'] = 17;
  return s;
};
const wallet = (s: SaveData) => [s.coins, s.xp];

beforeEach(() => {
  v11Hooks.mid = undefined;
});

describe('V11 save v8', () => {
  it('migrates a v7 save with an empty V11 and pays nothing', () => {
    const old = JSON.parse(JSON.stringify(newSave(5))) as Record<string, unknown>;
    delete old.v11;
    Object.assign(old, { v: 7, coins: 321, xp: 700, owned: ['cue-house', 'cue-brass-angle'], loadouts: [{ name: 'Mine', eq: {} }] });
    const r = repair(old);
    expect(SAVE_VERSION).toBe(9);
    expect(r.save.v).toBe(9);
    expect(r.repaired).toBe(true);
    expect(r.save.v11).toEqual(newV11());
    expect(wallet(r.save)).toEqual([321, 700]);
    expect(r.save.loadouts[0].name).toBe('Mine');
    expect(r.save.owned).toContain('cue-brass-angle');
  });
  it('round-trips export/import and repairs a newer version', () => {
    const s = fresh();
    commitLeave(s, L[0], 2);
    expect(importSave(exportSave(s))!.v11).toEqual(s.v11);
    const future = { ...JSON.parse(JSON.stringify(s)), v: 99 };
    expect(repair(future).save.v11.claims).toEqual(s.v11.claims);
  });
  it('repairs garbage without throwing and bounds everything', () => {
    for (const g of [null, 5, 'x', [], { lines: 7, board: [], wins: {}, claims: 3, shots: 'no' }]) expect(repairV11(g)).toEqual(newV11());
    const v = repairV11({
      lines: { [L[0]]: { best: 9, tries: -3 }, bogus: { best: 2 }, 'BAD KEY': {} },
      board: { [C[0]]: [5, -1, 'x'], nope: [1, 1, 1] },
      wins: [E[0], E[0], 'zzz', 4],
      claims: ['ah:open', 'ah:open', 'x:y', ...Array.from({ length: 200 }, (_, i) => `bd:c${i}`)],
      shots: [{ id: 3 }, { id: 2 }, { id: 3 }, { id: 'a' }, { id: 5 }, { id: 6 }, { id: 7 }, { id: 8 }, { id: 9 }],
      shotSeq: -5,
      seen: Array.from({ length: 80 }, (_, i) => 's' + i),
    });
    expect(v.lines).toEqual({ [L[0]]: { best: 3, tries: 0 } });
    expect(v.board).toEqual({ [C[0]]: [3, 0, 0] });
    expect(v.wins).toEqual([E[0]]);
    expect(v.claims.length).toBeLessThanOrEqual(48);
    expect(v.claims[0]).toBe('ah:open');
    expect(v.shots.map((x) => (x as { id: number }).id)).toEqual([3, 5, 6, 7]);
    expect(v.shotSeq).toBe(7);
    expect(v.seen!.length).toBe(24);
    expect(repair({ v11: { shots: [{ id: 1, big: 'x'.repeat(5000) }] } }).save.v11.shots).toEqual([]);
  });
  it('keeps the persisted shot sequence monotonic', () => {
    const s = fresh();
    const a = addShot(s, { n: 1 } as never);
    const b = addShot(s, { n: 2 } as never);
    expect([a, b]).toEqual([1, 2]);
    expect(deleteShot(s, 2)).toBe(true);
    expect(addShot(s, { n: 3 } as never)).toBe(3);
    for (let i = 0; i < 5; i++) addShot(s, { n: i } as never);
    expect(s.v11.shots.length).toBe(4);
    expect(addShot(s, { n: 9 } as never, 1)).toBeGreaterThan(3);
    expect(repairV11(JSON.parse(JSON.stringify(s.v11))).shotSeq).toBe(s.v11.shotSeq);
  });
});

describe('Leave Lines payouts', () => {
  it('first Bronze pays 15/10, first Silver pays the remainder, Gold pays nothing extra', () => {
    const s = fresh();
    const a = commitLeave(s, L[3], 1);
    expect(a.firstBronze && !a.firstSilver).toBe(true);
    expect([a.reward.coins, a.reward.xp]).toEqual([15, 10]);
    const b = commitLeave(s, L[3], 2);
    expect([b.reward.coins, b.reward.xp]).toEqual([35, 25]);
    const g = commitLeave(s, L[3], 3);
    expect([g.reward.coins, g.reward.xp, g.newBest]).toEqual([0, 0, true]);
    expect(s.coins).toBe(50);
    expect(s.v11.lines[L[3]]).toEqual({ best: 3, tries: 3 });
  });
  it('a first-shot Gold or Silver grants both milestones in one operation, once', () => {
    const s = fresh();
    const r = commitLeave(s, L[0], 3);
    expect(r.firstBronze && r.firstSilver).toBe(true);
    expect([r.reward.coins, r.reward.xp]).toEqual([30, 20]);
    expect(r.reward.claimed.sort()).toEqual([`ll:${L[0]}:b`, `ll:${L[0]}:s`]);
    expect(commitLeave(s, L[0], 3).reward.claimed).toEqual([]);
    expect(wallet(s)).toEqual([30, 20]);
  });
  it('Silver then Bronze order and duplicate results pay once; misses pay nothing but count', () => {
    const s = fresh();
    commitLeave(s, L[1], 0);
    expect(wallet(s)).toEqual([0, 0]);
    commitLeave(s, L[1], 2);
    commitLeave(s, L[1], 1);
    commitLeave(s, L[1], 2);
    expect(wallet(s)).toEqual([35, 25]);
    expect(s.v11.lines[L[1]].best).toBe(2);
    expect(s.v11.lines[L[1]].tries).toBe(4);
  });
  it('lifetime totals across the six layouts are 280 coins and 200 XP', () => {
    const s = fresh();
    for (const id of L) commitLeave(s, id, 2);
    expect(wallet(s)).toEqual([LEAVE_LAYOUTS.reduce((a, l) => a + l.coins, 0), LEAVE_LAYOUTS.reduce((a, l) => a + l.xp, 0)]);
    expect(LEAVE_LAYOUTS.reduce((a, l) => a + l.coins, 0)).toBe(280);
    expect(LEAVE_LAYOUTS.reduce((a, l) => a + l.xp, 0)).toBe(200);
  });
  it('level-ups fire through the shared machinery', () => {
    const s = fresh();
    s.xp = 99_999;
    const r = commitLeave(s, L[0], 2).reward;
    expect(r.claimed.length).toBe(2);
    expect(levelOf(s.xp)).toBeGreaterThan(1);
    expect(s.xp).toBe(100_019);
  });
});

describe('Midnight Board', () => {
  const play = (s: SaveData, ci: number, ms: number[]) => ms.forEach((m, slot) => commitLeave(s, BOARD_CARDS[ci].layouts[slot], m, { card: C[ci], slot }));
  it('board attempts never touch lines or the Bronze/Silver payouts', () => {
    const s = fresh();
    play(s, 0, [3, 2, 1]);
    expect(s.v11.lines).toEqual({});
    expect(s.v11.claims).toEqual([`bd:${C[0]}`]);
    expect(wallet(s)).toEqual([55, 35]);
    expect(s.v11.board[C[0]]).toEqual([3, 2, 1]);
  });
  it('pays a card once, even when finished slot by slot or replayed later (no clock input)', () => {
    const s = fresh();
    play(s, 0, [1, 0, 0]);
    expect(cardProgress(s, C[0]).cleared).toBe(1);
    expect(wallet(s)).toEqual([0, 0]);
    play(s, 0, [0, 1, 0]);
    const done = commitLeave(s, BOARD_CARDS[0].layouts[2], 1, { card: C[0], slot: 2 });
    expect(done.cardDone).toBe(true);
    expect(wallet(s)).toEqual([55, 35]);
    play(s, 0, [3, 3, 3]);
    expect(wallet(s)).toEqual([55, 35]);
    expect(cardProgress(s, C[0]).done && cardGold(s, C[0])).toBe(true);
    expect(cardGold(s, C[1])).toBe(false);
  });
  it('all four cards total 280 coins and 170 XP and refuse mismatched slots', () => {
    const s = fresh();
    expect(commitLeave(s, BOARD_CARDS[0].layouts[0], 3, { card: C[0], slot: 1 }).reward.claimed).toEqual([]);
    expect(s.v11.board[C[0]]).toBeUndefined();
    C.forEach((_, i) => play(s, i, [1, 1, 1]));
    expect(wallet(s)).toEqual([BOARD_CARDS.reduce((a, c) => a + c.coins, 0), BOARD_CARDS.reduce((a, c) => a + c.xp, 0)]);
    expect(wallet(s)).toEqual([280, 170]);
    const lc = item('v11-emblem-last-call');
    if (lc) expect(s.owned).toContain(lc.id);
  });
});

describe('Velvet encounters', () => {
  it('unlock chain: two Bronze layouts, then each win', () => {
    const s = fresh();
    expect(encounterUnlocked(s, E[0])).toBe(false);
    commitLeave(s, L[0], 1);
    commitLeave(s, L[0], 3);
    expect(encounterUnlocked(s, E[0])).toBe(false);
    commitLeave(s, L[1], 1);
    expect(encounterUnlocked(s, E[0])).toBe(true);
    expect(encounterUnlocked(s, E[1])).toBe(false);
    expect(commitEncounterWin(s, E[1]).claimed).toEqual([]);
    expect(commitEncounterWin(s, E[0]).claimed).toEqual([`vw:${E[0]}`]);
    expect(encounterUnlocked(s, E[1])).toBe(true);
    expect(encounterUnlocked(s, E[2])).toBe(false);
  });
  it('pays each first win once with its item and totals 300 coins / 200 XP', () => {
    const s = fresh();
    commitLeave(s, L[0], 1);
    commitLeave(s, L[1], 1);
    const base = wallet(s);
    const r = commitEncounterWin(s, E[0]);
    expect([r.coins, r.xp]).toEqual([75, 50]);
    if (item('v11-cue-needle-drop')) expect(r.items).toContain('v11-cue-needle-drop');
    expect(commitEncounterWin(s, E[0]).claimed).toEqual([]);
    commitEncounterWin(s, E[1]);
    commitEncounterWin(s, E[2]);
    expect([s.coins - base[0], s.xp - base[1]]).toEqual([300, 200]);
    expect(s.v11.wins).toEqual(E);
  });
});

describe('unlocks, collection and gates', () => {
  it('After Hours unlocks on tutorial, a rack, XP or a cleared drill; a clean new save stays locked', () => {
    expect(leaveUnlocked(newSave(1))).toBe(false);
    expect(commitLeave(newSave(1), L[0], 3).reward.claimed).toEqual([]);
    expect(leaveUnlocked(fresh())).toBe(true);
    const a = newSave(1);
    a.stats.racks = 1;
    const b = newSave(1);
    b.xp = 5;
    const c = newSave(1);
    markOpen(c);
    expect([a, b, c].map(leaveUnlocked)).toEqual([true, true, true]);
  });
  it('counts the collection and gates purchases', () => {
    const s = newSave(1);
    expect(collection(s)).toMatchObject({ owned: 0, total: 8 });
    s.owned.push('v11-cue-needle-drop');
    expect(collection(s).owned).toBe(1);
    expect([v11Gate(s, 'open'), v11Gate(s, 'board'), v11Gate(s, 'final'), v11Gate(s, 'earned')]).toEqual([false, false, false, false]);
    s.coins = 99_999;
    for (const id of ['v11-chalk-pocket-mint', 'v11-trim-vinyl-edge', 'v11-balls-midnight-ivory', 'v11-cue-needle-drop', 'v11-emblem-last-call']) {
      const r = buy(s, id);
      expect(r.ok).toBe(false);
      if (!r.ok && item(id)) expect(r.reason.length).toBeGreaterThan(3);
    }
    const t = fresh();
    expect(v11Gate(t, 'open')).toBe(true);
    expect(v11Gate(t, 'board')).toBe(false);
    t.v11.claims.push('bd:' + C[0]);
    expect(v11Gate(t, 'board')).toBe(true);
    t.v11.wins.push('v11-velvet-final-side');
    expect(v11Gate(t, 'final')).toBe(true);
    t.coins = 99_999;
    expect(buy(t, 'v11-cue-needle-drop').ok).toBe(false);
  });
});

describe('atomic commits', () => {
  it('an exception mid-commit leaves the save untouched and a retry pays once', () => {
    const s = fresh();
    const before = JSON.stringify(s);
    v11Hooks.mid = () => {
      throw new Error('boom');
    };
    expect(() => commitLeave(s, L[0], 3)).toThrow();
    expect(JSON.stringify(s)).toBe(before);
    v11Hooks.mid = undefined;
    expect(commitLeave(s, L[0], 3).reward.claimed.length).toBe(2);
    expect(wallet(s)).toEqual([30, 20]);
    v11Hooks.mid = () => {
      throw new Error('boom');
    };
    v11Hooks.mid = undefined;
    commitLeave(s, L[1], 1);
    v11Hooks.mid = () => {
      throw new Error('boom');
    };
    const snap = JSON.stringify(s);
    expect(() => commitEncounterWin(s, E[0])).toThrow();
    expect(JSON.stringify(s)).toBe(snap);
  });
  it('keeps the live match and the last result by reference', () => {
    const s = fresh();
    const lr = { id: 'x' } as never;
    s.lastResult = lr;
    commitLeave(s, L[0], 1);
    expect(s.lastResult).toBe(lr);
  });
});
