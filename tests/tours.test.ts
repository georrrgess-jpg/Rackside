/** District Tours: points, bests, one-time awards, patch thresholds and when Tours open. */
import { describe, it, expect } from 'vitest';
import { newSave, exportSave, importSave, repair, type LiveMatch, type SaveData } from '../src/game/save';
import { settleRack, tourOpen, tourAwardMet, tourTotal, grantEarned } from '../src/game/economy';
import { TOURS, ITEMS, tour, venue, type Tour } from '../src/game/data';
import { newRack } from '../src/core/match';
import type { RackResult } from '../src/core/match';
import { nextStop } from '../src/features/tours';

const HOP = tour('neighborhood-hop')!;
let seq = 0;

type Finish = 'win' | 'bonus' | 'loss' | 'conceded' | 'early8';
/** a finished Tour rack at `stop` (stats shaped like a real rack's authoritative counters) */
function rack(t: Tour, stop: number, finish: Finish, id = `t${++seq}`): LiveMatch {
  const core = newRack(id, 1234 + seq, 0, 0);
  const st = t.stops[stop];
  const results: Record<Finish, RackResult> = {
    win: { winner: 0, reason: '8-win', selfInflicted: false, breakAndRun: false },
    bonus: { winner: 0, reason: '8-win', selfInflicted: false, breakAndRun: false },
    loss: { winner: 1, reason: '8-win', selfInflicted: false, breakAndRun: false },
    conceded: { winner: 1, reason: 'conceded', selfInflicted: true, breakAndRun: false },
    early8: { winner: 1, reason: 'early-8', selfInflicted: true, breakAndRun: false },
  } as Record<Finish, RackResult>;
  core.result = results[finish];
  core.shotNo = 12;
  Object.assign(core.stats, finish === 'early8' ? { playerTurnsCompleted: 0, playerLegalStrokes: 1 } : { playerTurnsCompleted: 4, playerLegalStrokes: 8, playerPots: 4 });
  if (finish === 'bonus') {
    const b = st.bonus;
    if (b.kind === 'run') core.stats.bestRun = b.n;
    if (b.kind === 'bank') core.stats.calledBanks = 1;
    if (b.kind === 'eight') core.stats.eightWin = true;
    if (b.kind === 'escape') core.stats.escapes = 1;
    if (b.kind === 'safety') core.stats.safeties = 1;
    if (b.kind === 'combo') core.stats.comboPots = 1;
  }
  return { mode: 'tour', rivalId: st.rival, venueId: st.venue, cupId: null, pinAtStart: null, core, startedAt: 0, tour: { tourId: t.id, stop } };
}

function openSave(xp = 6000): SaveData {
  const s = newSave(0);
  s.xp = xp;
  // V10: level coins for the levels this XP already holds count as paid, so racks pay their ordinary amount
  s.ext.levels = 30;
  return s;
}
function play(s: SaveData, t: Tour, stop: number, f: Finish) {
  return settleRack(s, rack(t, stop, f), 1000);
}
const cueFor = (t: Tour, stop: number) => ITEMS.find((i) => i.earn?.kind === 'tour' && i.earn.id === `${t.id}:${stop}`);
const count = (s: SaveData, id: string) => s.owned.filter((x) => x === id).length;

describe('District Tours: points', () => {
  it('win 2, win with bonus 3, eligible loss 1, concession 0, ineligible early 8 is 0', () => {
    const cases: [Finish, number, boolean][] = [
      ['win', 2, false],
      ['bonus', 3, true],
      ['loss', 1, false],
      ['conceded', 0, false],
      ['early8', 0, false],
    ];
    for (const [f, pts, bonus] of cases) {
      const r = play(openSave(), HOP, 0, f);
      expect(r.summary.tour, f).toMatchObject({ id: HOP.id, stop: 0, points: pts, bonus, bestBefore: 0, bestAfter: pts, total: pts });
      expect(r.save.tours[HOP.id][0]).toBe(pts);
    }
  });

  it('every bonus kind is read from the rack stats on every Tour', () => {
    for (const t of TOURS)
      for (let i = 0; i < 3; i++) {
        expect(play(openSave(), t, i, 'bonus').summary.tour?.points, `${t.id}:${i}`).toBe(3);
        expect(play(openSave(), t, i, 'win').summary.tour?.points, `${t.id}:${i}`).toBe(2);
      }
  });

  it('a Tour rack pays coins and XP as an ordinary rack and counts for rival records', () => {
    const r = play(openSave(), HOP, 1, 'win');
    expect(r.summary.coins).toBe(125);
    expect(r.summary.xp).toBe(60);
    expect(r.save.rivalLog.piper?.w).toBe(1);
    expect(r.save.ranked.games).toBe(0);
  });
});

describe('District Tours: bests and replays', () => {
  it('keeps the per-stop best across replays; a worse replay never lowers it', () => {
    let s = openSave();
    s = play(s, HOP, 0, 'bonus').save;
    const r = play(s, HOP, 0, 'loss');
    expect(r.summary.tour).toMatchObject({ points: 1, bestBefore: 3, bestAfter: 3, total: 3 });
    s = play(r.save, HOP, 0, 'conceded').save;
    expect(s.tours[HOP.id]).toEqual([3, 0, 0]);
    s = play(s, HOP, 1, 'loss').save;
    s = play(s, HOP, 1, 'win').save;
    expect(s.tours[HOP.id]).toEqual([3, 2, 0]);
    expect(tourTotal(s, HOP.id)).toBe(5);
  });

  it('Next Stop: next unscored stop, else the lowest-scored, else back to the Tour', () => {
    const s = openSave();
    s.tours[HOP.id] = [2, 0, 0];
    expect(nextStop(s, HOP.id, 0)).toBe(1);
    s.tours[HOP.id] = [2, 3, 0];
    expect(nextStop(s, HOP.id, 1)).toBe(2);
    s.tours[HOP.id] = [2, 3, 1];
    expect(nextStop(s, HOP.id, 2)).toBe(2);
    s.tours[HOP.id] = [2, 3, 3];
    expect(nextStop(s, HOP.id, 2)).toBe(0);
    s.tours[HOP.id] = [3, 3, 3];
    expect(nextStop(s, HOP.id, 1)).toBeNull();
  });
});

describe('District Tours: awards', () => {
  it('a new-venue stop cue is granted once at 2+ points, never at 1', () => {
    const cue = cueFor(HOP, 0)!;
    let s = openSave();
    let r = play(s, HOP, 0, 'loss');
    expect(r.save.owned).not.toContain(cue.id);
    r = play(r.save, HOP, 0, 'win');
    expect(r.summary.earned).toContain(cue.id);
    r = play(r.save, HOP, 0, 'bonus');
    expect(r.summary.earned).not.toContain(cue.id);
    s = r.save;
    expect(count(s, cue.id)).toBe(1);
  });

  it('replaying the same result id is a duplicate: nothing pays twice', () => {
    const live = rack(HOP, 1, 'bonus', 'dup1');
    const a = settleRack(openSave(), live, 1);
    const cue = cueFor(HOP, 1)!;
    expect(a.save.owned).toContain(cue.id);
    const b = settleRack(a.save, live, 2);
    expect(b.duplicate).toBe(true);
    expect(b.save.coins).toBe(a.save.coins);
    expect(count(b.save, cue.id)).toBe(1);
  });

  it('awards survive export/import and reload via repair without being granted again', () => {
    let s = openSave();
    for (const [i, f] of [[0, 'bonus'], [1, 'bonus'], [2, 'win']] as [number, Finish][]) s = play(s, HOP, i, f).save;
    const ids = [cueFor(HOP, 0)!.id, cueFor(HOP, 1)!.id, `emblem-tour-${HOP.id}`, `emblem-tour-${HOP.id}-silver`, `emblem-tour-${HOP.id}-gold`];
    for (const id of ids) expect(count(s, id), id).toBe(1);
    const imp = importSave(exportSave(s))!;
    expect(imp.tours[HOP.id]).toEqual([3, 3, 2]);
    const rep = repair(JSON.parse(JSON.stringify(s))).save;
    for (const sv of [imp, rep]) {
      expect(grantEarned(sv)).toEqual([]);
      const r = play(sv, HOP, 2, 'bonus');
      expect(r.summary.earned.filter((e) => ids.includes(e))).toEqual([]);
      for (const id of ids) expect(count(r.save, id), id).toBe(1);
      expect(r.save.tours[HOP.id]).toEqual([3, 3, 3]);
    }
  });

  it('an imported save with Tour facts but missing items is granted each award exactly once', () => {
    const s = openSave();
    s.tours[HOP.id] = [3, 2, 1];
    const imp = importSave(exportSave(s))!;
    const r = play(imp, HOP, 2, 'loss');
    const want = [cueFor(HOP, 0)!.id, cueFor(HOP, 1)!.id, `emblem-tour-${HOP.id}`, `emblem-tour-${HOP.id}-silver`];
    expect([...r.summary.earned].sort()).toEqual([...want].sort());
    expect(play(r.save, HOP, 2, 'loss').summary.earned).toEqual([]);
  });

  it('a guest stop never grants a venue reward', () => {
    for (const t of TOURS) {
      const g = t.stops.findIndex((x) => x.guest);
      expect(g).toBe(2);
      expect(cueFor(t, g)).toBeUndefined();
      const r = play(openSave(), t, g, 'bonus');
      expect(r.summary.tour?.points).toBe(3);
      // (a win can still earn that rival's own signature cue, exactly as in Quick Rack)
      expect(r.summary.earned.filter((e) => ITEMS.find((i) => i.id === e)?.earn?.kind === 'tour')).toEqual([]);
      expect(r.summary.earned.filter((e) => ITEMS.find((i) => i.id === e)?.venue === t.stops[g].venue && ITEMS.find((i) => i.id === e)?.earn?.kind !== 'rival')).toEqual([]);
      expect(tourAwardMet(r.save, `${t.id}:${g}`)).toBe(false);
    }
  });

  it('patch thresholds: all three stops scored; Silver at 5 (not 4), Gold at 8 (not 7)', () => {
    const at = (b: number[]) => {
      const s = openSave();
      s.tours[HOP.id] = b;
      return { patch: tourAwardMet(s, `${HOP.id}:patch`), silver: tourAwardMet(s, `${HOP.id}:silver`), gold: tourAwardMet(s, `${HOP.id}:gold`) };
    };
    expect(at([2, 2, 0])).toEqual({ patch: false, silver: false, gold: false });
    expect(at([3, 3, 0])).toEqual({ patch: false, silver: false, gold: false });
    expect(at([1, 1, 2])).toEqual({ patch: true, silver: false, gold: false });
    expect(at([1, 2, 2])).toEqual({ patch: true, silver: true, gold: false });
    expect(at([3, 3, 1])).toEqual({ patch: true, silver: true, gold: false });
    expect(at([3, 3, 2])).toEqual({ patch: true, silver: true, gold: true });
  });

  it('patch boundaries through real settlement: 4 → 5 earns Silver, 7 → 8 earns Gold', () => {
    let s = openSave();
    s = play(s, HOP, 0, 'loss').save;
    s = play(s, HOP, 1, 'loss').save;
    let r = play(s, HOP, 2, 'win'); // [1,1,2] = 4
    expect(r.summary.earned).toContain(`emblem-tour-${HOP.id}`);
    expect(r.save.owned).not.toContain(`emblem-tour-${HOP.id}-silver`);
    r = play(r.save, HOP, 0, 'win'); // [2,1,2] = 5
    expect(r.summary.earned).toContain(`emblem-tour-${HOP.id}-silver`);
    r = play(r.save, HOP, 0, 'bonus'); // [3,1,2] = 6
    r = play(r.save, HOP, 1, 'bonus'); // [3,3,2] = 8
    expect(r.save.tours[HOP.id]).toEqual([3, 3, 2]);
    expect(r.summary.earned).toContain(`emblem-tour-${HOP.id}-gold`);
    // 7 does not earn Gold
    let t = openSave();
    t = play(t, HOP, 0, 'bonus').save;
    t = play(t, HOP, 1, 'bonus').save;
    const seven = play(t, HOP, 2, 'loss');
    expect(seven.summary.tour?.total).toBe(7);
    expect(seven.save.owned).not.toContain(`emblem-tour-${HOP.id}-gold`);
    expect(seven.save.owned).toContain(`emblem-tour-${HOP.id}-silver`);
  });
});

describe('District Tours: opening', () => {
  it('each Tour opens exactly when both of its new venues are open', () => {
    for (const t of TOURS) {
      const gate = Math.max(...t.opensWith.map((v) => venue(v).xp));
      expect(tourOpen(openSave(gate - 1), t), t.id).toBe(false);
      expect(tourOpen(openSave(gate), t), t.id).toBe(true);
    }
    expect(Math.max(...HOP.opensWith.map((v) => venue(v).xp))).toBe(420);
  });
});
