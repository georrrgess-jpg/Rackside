import { describe, it, expect, vi } from 'vitest';
import type { LeaveLayout } from '../src/game/chapters-v11';

// small local fixtures stand in for the authored content (matching the LeaveLayout / Encounter types)
const FX = vi.hoisted(() => {
  const Z = (x: number, y: number, r: number) => ({ x, y, r });
  const base = (id: string, name: string, order: number, over: Record<string, unknown> = {}) => ({
    id: `v11-leave-${id}`,
    name,
    order,
    kind: 'pot',
    ball: 3,
    pocket: 1,
    balls: [[3, 440, 180]],
    cue: [440, 300],
    outer: Z(440, 194, 60),
    inner: Z(440, 194, 12),
    tip: 'Stun it: a smooth, medium stroke.',
    hint: 'Hit the middle of the white, a touch softer.',
    coins: 30,
    xp: 20,
    gold: [],
    silver: { ang: 0, pow: 0.3, a: 0, b: 0 },
    ...over,
  });
  const layouts = [
    base('stop-line', 'Stop Line', 1),
    base('back-in-frame', 'Back in Frame', 2, { ball: 4, balls: [[4, 440, 180]] }),
    base('follow-through', 'Follow Through', 3, { ball: 5, balls: [[5, 440, 180]] }),
    base('thread-the-gap', 'Thread the Gap', 4, { ball: 6, balls: [[6, 440, 180]] }),
    base('night-switch', 'Night Switch', 5, { kind: 'bank', ball: 7, balls: [[7, 440, 180]], bankWall: 'bottom' }),
    base('last-order', 'Last Order', 6, { kind: 'eight', ball: 8, call: 1, balls: [[8, 440, 180]] }),
  ];
  const cards = [
    { id: 'v11-board-vinyl-warmup', name: 'Vinyl Warmup', layouts: [layouts[0].id, layouts[1].id, layouts[2].id], coins: 55, xp: 35 },
    { id: 'v11-board-rooftop-angles', name: 'Rooftop Angles', layouts: [layouts[0].id, layouts[3].id, layouts[4].id], coins: 65, xp: 40 },
    { id: 'v11-board-night-market-run', name: 'Night Market Run', layouts: [layouts[1].id, layouts[3].id, layouts[5].id], coins: 75, xp: 45 },
    { id: 'v11-board-last-call', name: 'Last Call', layouts: [layouts[2].id, layouts[4].id, layouts[5].id], coins: 85, xp: 50 },
  ];
  const snap = (cue: number[], balls: number[][], groups: string[]) => ({ cue, balls, groups });
  const encs = [
    { id: 'v11-velvet-one-visit', name: 'One Visit', unlock: 'two-bronze', rating: 650, intro: '', win: '', coins: 75, xp: 50, item: 'v11-cue-needle-drop', snapshot: snap([200, 220], [[2, 520, 150], [4, 600, 300], [7, 700, 120], [14, 350, 330], [8, 700, 260]], ['solid', 'stripe']) },
    { id: 'v11-velvet-rail-locked', name: 'Rail Locked', unlock: 'v11-velvet-one-visit', rating: 800, intro: '', win: '', coins: 100, xp: 65, item: 'v11-felt-blue-hour', snapshot: snap([300, 418], [[3, 500, 200], [6, 620, 330], [12, 450, 100], [8, 760, 220]], ['solid', 'stripe']) },
    { id: 'v11-velvet-final-side', name: 'Final Side', unlock: 'v11-velvet-rail-locked', rating: 950, intro: '', win: '', coins: 125, xp: 85, item: 'v11-frame-house-lights', snapshot: snap([200, 330], [[8, 640, 110]], ['solid', 'stripe']) },
  ];
  return { layouts, cards, encs };
});
vi.mock('../src/game/chapters-v11', async (orig) => ({ ...(await orig<any>()), LEAVE_LAYOUTS: FX.layouts, BOARD_CARDS: FX.cards, ENCOUNTERS: FX.encs }));

import { judgeLeave, playLeave, leaveLesson, leaveSandbox, boardSpotlight, nextObjective, snapshotLive, snapshotProblems, velvetProfile, velvetLocal, reviveLive, type RackSnap } from '../src/game/afterHours';
import { encodeShot, validateShot, clipProblem, restoreLesson, shotStrike, compareEnds, captureShot, shotForReview, type SavedShot } from '../src/game/savedShots';
import { judgeLesson, lessonBalls } from '../src/game/lessons';
import { newSave, liveOk } from '../src/game/save';
import { newV11, repairV11 } from '../src/game/v11';
import { applyStrike, strikeVec, run, cloneBalls, rack, type Ball, type SimEvent } from '../src/core/physics';
import { beginShot, resolveShot, playHeadless, placeCueBall } from '../src/core/match';
import { thinkSync } from '../src/core/ai';
import { mixSeed } from '../src/core/rng';
import { onEight } from '../src/core/rules';
import { ENGINE_VERSION } from '../src/core/table';
import type { TurnShot } from '../src/game/controller';

const L = FX.layouts as unknown as LeaveLayout[];
const [POT, , , , BANK, EIGHT] = L;

// ---------------------------------------------------------------- synthetic events
const ball = (n: number, x: number, y: number, on = true): Ball => ({ n, x, y, vx: 0, vy: 0, ux: 0, uy: 0, es: 0, on, pk: -1 });
const post = (cx: number, cy: number, cueOn = true): Ball[] => Array.from({ length: 16 }, (_, n) => ball(n, n ? -100 : cx, n ? -100 : cy, n === 0 ? cueOn : false));
const bb = (a: number, b: number, k: number): SimEvent => ({ t: 'bb', a, b, s: 100, time: 0.1, k });
const pk = (a: number, p: number, k: number): SimEvent => ({ t: 'pk', a, p, rec: false, time: 0.5, k });
const cu = (a: number, w: number, k: number, j = false): SimEvent => ({ t: 'cu', a, s: 80, j, time: 0.3, k, w });
const CLEAN = [bb(0, 3, 1), pk(3, 1, 2)];

describe('judgeLeave medals', () => {
  it('Bronze for a legal pot, Silver inside the outer zone, Gold inside the inner zone (edges inclusive)', () => {
    expect(judgeLeave(POT, { events: CLEAN, post: post(440, 194), call: -1 }).medal).toBe(3);
    // exactly on the inner and outer circles still count
    expect(judgeLeave(POT, { events: CLEAN, post: post(440, 194 + 12), call: -1 }).medal).toBe(3);
    expect(judgeLeave(POT, { events: CLEAN, post: post(440, 194 + 12.01), call: -1 }).medal).toBe(2);
    expect(judgeLeave(POT, { events: CLEAN, post: post(440, 194 + 60), call: -1 }).medal).toBe(2);
    const far = judgeLeave(POT, { events: CLEAN, post: post(440, 194 + 60.01), call: -1 });
    expect(far.medal).toBe(1);
    expect(far.where).toBe('outside');
    expect(far.pot).toBe(true);
    expect(far.foul).toBe(false);
    expect(far.end).toEqual({ x: 440, y: 254.01 });
  });

  it('gives no medal for a scratch, no contact, a wrong first ball or a miss', () => {
    const at = post(440, 194);
    const scratch = judgeLeave(POT, { events: [bb(0, 3, 1), pk(3, 1, 2), pk(0, 4, 3)], post: post(440, 440, false), call: -1 });
    expect(scratch).toMatchObject({ medal: 0, foul: true, message: 'Scratch · no medal.' });
    expect(judgeLeave(POT, { events: [pk(3, 1, 1)], post: at, call: -1 })).toMatchObject({ medal: 0, foul: true, message: 'No contact · no medal.' });
    expect(judgeLeave(POT, { events: [bb(0, 9, 1), bb(9, 3, 2), pk(3, 1, 3)], post: at, call: -1 })).toMatchObject({ medal: 0, foul: true, message: 'Wrong ball first · no medal.' });
    expect(judgeLeave(POT, { events: [bb(0, 3, 1)], post: at, call: -1 })).toMatchObject({ medal: 0, foul: false, pot: false, message: 'Missed the pot · ball stayed up.' });
    expect(judgeLeave(POT, { events: [bb(0, 3, 1), pk(3, 0, 2)], post: at, call: -1 })).toMatchObject({ medal: 0, pot: false, message: 'Wrong pocket · no medal.' });
  });

  it('the bank needs a real cushion between the contact and the pot (jaws do not count)', () => {
    const at = post(440, 194);
    const banked = [bb(0, 7, 1), cu(7, 3, 2), pk(7, 1, 3)];
    expect(judgeLeave(BANK, { events: banked, post: at, call: -1 })).toMatchObject({ medal: 3, bank: true });
    expect(judgeLeave(BANK, { events: [bb(0, 7, 1), pk(7, 1, 3)], post: at, call: -1 })).toMatchObject({ medal: 0, bank: false, message: 'No cushion first · no bank.' });
    expect(judgeLeave(BANK, { events: [bb(0, 7, 1), cu(7, 3, 2, true), pk(7, 1, 3)], post: at, call: -1 }).medal).toBe(0);
    expect(judgeLeave(BANK, { events: [cu(7, 3, 0), bb(0, 7, 1), pk(7, 1, 3)], post: at, call: -1 }).medal).toBe(0);
  });

  it('Last Order needs the called 8: wrong call, early 8 and wrong pocket earn nothing', () => {
    const at = post(440, 194);
    const ev = [bb(0, 8, 1), pk(8, 1, 2)];
    expect(judgeLeave(EIGHT, { events: ev, post: at, call: 1 }).medal).toBe(3);
    expect(judgeLeave(EIGHT, { events: ev, post: at, call: -1 })).toMatchObject({ medal: 0, foul: true, message: 'Wrong call · no medal.' });
    expect(judgeLeave(EIGHT, { events: ev, post: at, call: 2 })).toMatchObject({ medal: 0, foul: true });
    expect(judgeLeave(EIGHT, { events: [bb(0, 8, 1), pk(8, 2, 2)], post: at, call: 1 })).toMatchObject({ medal: 0, foul: true, message: 'Wrong pocket · no medal.' });
    expect(judgeLeave(EIGHT, { events: [bb(0, 8, 1)], post: at, call: 1 })).toMatchObject({ medal: 0, foul: false, message: 'Missed the pot · the 8 stayed up.' });
  });

  it('explains the leave in the words the player sees (portrait: table +y is screen right, +x is up)', () => {
    // travel runs from the object ball toward the zone; use a zone to the table-left of the 3 (screen down in portrait)
    const l = { ...POT, inner: { x: 340, y: 180, r: 5 }, outer: { x: 340, y: 180, r: 20 } } as LeaveLayout;
    const side = (x: number, y: number, portrait = true) => judgeLeave(l, { events: CLEAN, post: post(x, y), call: -1 }, portrait);
    expect(side(340, 180).message).toBe('Clean pot · inside the zone. Gold!');
    expect(side(350, 180).message).toBe('Clean pot · short of the inner zone. Silver!');
    expect(side(340, 150)).toMatchObject({ side: 'left', where: 'outside', message: 'Clean pot · left of the zone.' });
    expect(side(340, 215)).toMatchObject({ side: 'right', message: 'Clean pot · right of the zone.' });
    expect(side(340, 150, false).side).toBe('above');
    expect(side(300, 180)).toMatchObject({ side: 'long', message: 'Clean pot · past the zone.' });
    expect(side(380, 180).side).toBe('short');
  });
});

describe('Leave Lines through the real physics', () => {
  it('a straight stun shot pots the 3 and is judged identically every time', () => {
    const s = { ang: -Math.PI / 2, pow: 0.3, a: 0, b: 0 };
    const a = playLeave(POT, s);
    const b = playLeave(POT, s);
    expect(a.verdict).toEqual(b.verdict);
    expect(a.verdict).toMatchObject({ pot: true, foul: false });
    expect(a.verdict.medal).toBeGreaterThanOrEqual(1);
    // follow drops the white too: a scratch earns nothing
    expect(playLeave(POT, { ...s, pow: 0.5, b: 0.6 }).verdict).toMatchObject({ medal: 0, foul: true, message: 'Scratch · no medal.' });
    // a Silver or Gold needs only the resting centre: carve zones around the real end
    const e = a.verdict.end;
    const tight = { ...POT, inner: { x: e.x, y: e.y, r: 0.5 } } as LeaveLayout;
    expect(playLeave(tight, s).verdict.medal).toBe(3);
  });

  it('the sandbox lesson succeeds exactly when the verdict is a medal (pot, bank and called 8)', () => {
    for (const l of [POT, EIGHT]) {
      const les = leaveLesson(l);
      expect(leaveLesson(l)).toBe(les);
      expect(les.balls[0]).toEqual([0, l.cue[0], l.cue[1]]);
      let hits = 0;
      for (let i = -12; i <= 12; i++) {
        for (const pow of [0.2, 0.45]) {
          const B = lessonBalls(les);
          applyStrike(B, strikeVec({ ang: -Math.PI / 2 + i * 0.012, pow, a: 0, b: 0 }));
          const ev = run(B).events;
          for (const call of [-1, 1]) {
            const ok = judgeLesson(les, ev, B, { step: 0, call }).success;
            const v = judgeLeave(l, { events: ev, post: B, call });
            expect(v.medal >= 1, `${l.id} ${i} ${pow} ${call}`).toBe(ok);
            if (ok) hits++;
          }
        }
      }
      expect(hits).toBeGreaterThan(0);
    }
    const sb = leaveSandbox(POT, { toggles: [['ah-next', 'Next']] });
    expect(sb.zones).toHaveLength(2);
    expect(sb.zones![0].r).toBeGreaterThan(sb.zones![1].r);
    expect(sb.delay).toBeLessThanOrEqual(100);
    expect(sb.lesson.goal).toEqual({ kind: 'pot', ball: 3, pocket: 1 });
    expect(leaveLesson(BANK).goal.kind).toBe('bank');
    expect(leaveLesson(EIGHT).goal).toEqual({ kind: 'call8', pocket: 1 });
  });
});

describe('Midnight Board spotlight', () => {
  const E = Date.UTC(2026, 0, 5);
  const WK = 7 * 864e5;
  it('rolls over exactly at Monday 00:00 UTC, whole weeks, modulo 4', () => {
    expect(boardSpotlight(E)).toBe(0);
    expect(boardSpotlight(E + WK - 1)).toBe(0);
    expect(boardSpotlight(E + WK)).toBe(1);
    expect(boardSpotlight(E + 2 * WK)).toBe(2);
    expect(boardSpotlight(E + 3 * WK + 6 * 864e5)).toBe(3);
    expect(boardSpotlight(E + 4 * WK)).toBe(0);
    expect(boardSpotlight(Date.UTC(2026, 11, 7, 0, 0, 0))).toBe(((Math.floor((Date.UTC(2026, 11, 7) - E) / WK) % 4) + 4) % 4);
  });
  it('never goes negative or throws before the epoch, backwards or far in the future', () => {
    expect(boardSpotlight(E - 1)).toBe(3);
    expect(boardSpotlight(E - WK)).toBe(3);
    expect(boardSpotlight(E - 5 * WK)).toBe(3);
    expect(boardSpotlight(0)).toBe(((Math.floor(-E / WK) % 4) + 4) % 4);
    expect(boardSpotlight(-1e15)).toBeGreaterThanOrEqual(0);
    for (const t of [NaN, Infinity, -Infinity, 8.64e15, -8.64e15, 1e300, -1e300]) {
      const v = boardSpotlight(t);
      expect([0, 1, 2, 3]).toContain(v);
      expect(Object.is(v, -0)).toBe(false);
    }
    // a clock stepping backwards week by week walks the cards backwards and stays in range
    const seq = [0, 1, 2, 3, 4, 5].map((i) => boardSpotlight(E + (10 - i) * WK));
    expect(seq.every((v) => v >= 0 && v <= 3)).toBe(true);
    expect(seq.slice(1).every((v, i) => v === (seq[i] + 3) % 4)).toBe(true);
  });
});

describe('next objective', () => {
  const fresh = () => {
    const s = newSave();
    s.xp = 10; // After Hours unlocked on an established save
    s.v11 = newV11();
    return s;
  };
  it('starts with the first unplayed layout in recommended order, then the next', () => {
    const s = fresh();
    expect(nextObjective(s, 0)).toMatchObject({ kind: 'line', id: L[0].id });
    s.v11.lines[L[0].id] = { best: 0, tries: 1 };
    expect(nextObjective(s, 0)).toMatchObject({ kind: 'line', id: L[1].id });
    s.v11.lines[L[1].id] = { best: 1, tries: 1 };
    expect(nextObjective(s, 0)).toMatchObject({ kind: 'line', id: L[2].id });
  });
  it('returns nothing while After Hours is locked and survives a broken namespace', () => {
    const s = newSave();
    expect(nextObjective(s, 0)).toBeNull();
    s.xp = 5;
    (s as unknown as { v11: unknown }).v11 = { lines: 7, board: null };
    expect(() => nextObjective(s, 0)).not.toThrow();
  });
  it('then Velvet when unlocked and unwon, then unfinished board slots (spotlight card first)', () => {
    const s = fresh();
    s.v11.lines[L[0].id] = { best: 1, tries: 1 };
    s.v11.lines[L[1].id] = { best: 1, tries: 1 };
    expect(nextObjective(s, 0)).toMatchObject({ kind: 'encounter', id: FX.encs[0].id });
    s.v11.wins = FX.encs.map((e) => e.id);
    // week 0 spotlights Vinyl Warmup: its first open slot (board records are separate from standalone ones)
    expect(nextObjective(s, Date.UTC(2026, 0, 5))).toMatchObject({ kind: 'board', card: FX.cards[0].id, slot: 0, id: L[0].id });
    s.v11.board[FX.cards[0].id] = [3, 2, 0];
    expect(nextObjective(s, Date.UTC(2026, 0, 5))).toMatchObject({ kind: 'board', card: FX.cards[0].id, slot: 2, id: L[2].id });
    // week 2 spotlights Night Market Run
    expect(nextObjective(s, Date.UTC(2026, 0, 19))).toMatchObject({ kind: 'board', card: FX.cards[2].id, slot: 0 });
    // a finished card moves the objective to the next card with an open slot
    s.v11.board[FX.cards[0].id] = [1, 1, 1];
    expect(nextObjective(s, Date.UTC(2026, 0, 5))).toMatchObject({ kind: 'board', card: FX.cards[1].id });
    for (const c of FX.cards) s.v11.board[c.id] = [1, 1, 1];
    // everything cleared at Bronze or better: nothing left to nag about
    expect(nextObjective(s, 0)).toBeNull();
  });
});

// ---------------------------------------------------------------- Velvet racks
const encs = FX.encs as unknown as { id: string; name: string; rating: 650 | 800 | 950; snapshot: RackSnap }[];

/** both sides decide with the same think() the controller runs; the player side is seeded stand-in play */
function playOut(live: ReturnType<typeof snapshotLive>, max = 300, stopAt = Infinity) {
  const c = live.core;
  const velvet = velvetProfile(encs.find((e) => `ah-${e.id}` === c.id)!.rating).ai;
  const you = velvetProfile(800).ai;
  while (!c.result && c.shotNo < max && c.shotNo < stopAt) {
    const side = c.rules.turn;
    const d = thinkSync(c.balls, c.rules, side, side ? velvet : you, mixSeed(c.seed, c.rackNo, c.shotNo, side ? 0xa1 : 0x51));
    if (d.place) placeCueBall(c, d.place.x, d.place.y);
    playHeadless(c, d.strike, d.call);
  }
  return c;
}

describe("Velvet's Comeback Racks", () => {
  it('uses the calibrated Ranked profile nearest 650, 800 and 950', () => {
    expect(velvetProfile(650).id).toBe('mia-r1');
    expect(velvetProfile(800).id).toBe('dex-r3');
    expect(velvetProfile(950).id).toBe('vale-r5');
    expect(Math.abs(velvetProfile(650).rating - 650)).toBeLessThan(20);
    expect(Math.abs(velvetProfile(800).rating - 800)).toBeLessThan(20);
    expect(Math.abs(velvetProfile(950).rating - 950)).toBeLessThan(30);
  });

  for (const e of encs) {
    it(`${e.name}: the snapshot is a legal mid-rack LiveMatch with the player shooting first`, () => {
      expect(snapshotProblems(e.snapshot)).toEqual([]);
      const live = snapshotLive(e.id, e.snapshot);
      expect(liveOk({ ...live, mode: 'career' })).toBe(true);
      const c = live.core;
      expect(c.engine).toBe(ENGINE_VERSION);
      expect(c.rules).toMatchObject({ turn: 0, isBreak: false, open: false, bih: 'none', winner: -1 });
      expect(c.rules.groups).toEqual(e.snapshot.groups);
      expect(c.result).toBeNull();
      expect(c.balls.filter((b) => b.on).map((b) => b.n).sort((a, b) => a - b)).toEqual([0, ...e.snapshot.balls.map((b) => b[0])].sort((a, b) => a - b));
      expect(c.balls[8].on).toBe(true);
      // identical input, identical rack (replay starts from the authored state)
      expect(JSON.stringify(snapshotLive(e.id, e.snapshot))).toBe(JSON.stringify(live));
    });
  }

  it('Final Side starts with both groups cleared and the 8 live for both sides', () => {
    const c = snapshotLive(encs[2].id, encs[2].snapshot).core;
    expect(onEight(c.rules, c.balls, 0)).toBe(true);
    expect(onEight(c.rules, c.balls, 1)).toBe(true);
    const one = snapshotLive(encs[0].id, encs[0].snapshot).core;
    expect(onEight(one.rules, one.balls, 0)).toBe(false);
  });

  it('rejects illegal snapshots', () => {
    expect(snapshotProblems({ cue: [100, 100], balls: [[8, 110, 100]], groups: ['solid', 'stripe'] })[0]).toMatch(/overlap/);
    expect(snapshotProblems({ cue: [100, 100], balls: [[3, 300, 100]], groups: ['solid', 'stripe'] })).toContain('the 8 must be live');
    expect(snapshotProblems({ cue: [-5, 100], balls: [[8, 300, 100]], groups: ['solid', 'stripe'] }).join()).toMatch(/off the cloth/);
  });

  it('a seeded AI-vs-player rack from the snapshot completes, identically every time', () => {
    for (const e of encs) {
      const a = playOut(snapshotLive(e.id, e.snapshot));
      const b = playOut(snapshotLive(e.id, e.snapshot));
      expect(a.result, e.id).not.toBeNull();
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
      expect(a.shotNo).toBeGreaterThan(0);
    }
  });

  it('resumes from a stored rack without rerolling, and a reload mid-rack matches an unbroken one', () => {
    const e = encs[0];
    const live = snapshotLive(e.id, e.snapshot);
    playOut(live, 300, 12);
    expect(live.core.result).toBeNull();
    const stored = JSON.parse(JSON.stringify(live));
    const back = reviveLive(stored, e.id)!;
    expect(back).not.toBeNull();
    expect(back.core.shotNo).toBe(live.core.shotNo);
    expect(reviveLive(stored, encs[1].id)).toBeNull();
    expect(reviveLive({ junk: 1 }, e.id)).toBeNull();
    expect(reviveLive(null, e.id)).toBeNull();
    const rest = playOut(back);
    const whole = playOut(snapshotLive(e.id, e.snapshot));
    expect(JSON.stringify(rest.balls)).toBe(JSON.stringify(whole.balls));
    expect(rest.result).toEqual(whole.result);
  });

  it('reports a win and a loss exactly once, never settles the rack and replays from the authored state', () => {
    const e = encs[1];
    for (const winner of [0, 1] as const) {
      const live = snapshotLive(e.id, e.snapshot);
      const save = vi.fn();
      const finish = vi.fn();
      const opts = velvetLocal(e, { save, finish });
      expect(opts.kind).toBe('afterhours');
      expect(opts.names).toEqual(['You', 'Velvet']);
      expect(opts.ai).toEqual(velvetProfile(800).ai);
      opts.finish!(live); // no result yet: nothing reported
      expect(finish).not.toHaveBeenCalled();
      live.core.result = { winner, reason: '8-win', selfInflicted: false, breakAndRun: false };
      opts.finish!(live);
      opts.finish!(live);
      expect(finish).toHaveBeenCalledTimes(1);
      expect(finish.mock.calls[0][0].won).toBe(winner === 0);
    }
    // a concession is a loss
    const lost = snapshotLive(e.id, e.snapshot);
    lost.core.result = { winner: 0, reason: 'conceded', selfInflicted: false, breakAndRun: false };
    const fin = vi.fn();
    velvetLocal(e, { save: vi.fn(), finish: fin }).finish!(lost);
    expect(fin.mock.calls[0][0].won).toBe(false);
    // the runback builds the authored start, never the stored (played) rack
    const played = snapshotLive(e.id, e.snapshot);
    playOut(played, 300, 3);
    const rerun = velvetLocal(e, { save: vi.fn(), finish: vi.fn() });
    expect(JSON.stringify(rerun.live)).toBe(JSON.stringify(snapshotLive(e.id, e.snapshot, (rerun.live as typeof played).startedAt)));
    expect(velvetLocal(e, { live: played, save: vi.fn(), finish: vi.fn() }).live).toBe(played);
  });

  it('keeps the last player stroke for Shot Review and hands every player stroke to the feature', () => {
    const e = encs[0];
    const opts = velvetLocal(e, { save: vi.fn(), finish: vi.fn(), onShot: vi.fn() });
    const t = turnShot(opts.live.core);
    opts.onShot!(t);
    const fin = vi.fn();
    const o2 = velvetLocal(e, { save: vi.fn(), finish: fin });
    o2.onShot!(t);
    const lv = snapshotLive(e.id, e.snapshot);
    lv.core.result = { winner: 1, reason: '8-win', selfInflicted: false, breakAndRun: false };
    o2.finish!(lv);
    const last = fin.mock.calls[0][0].last;
    expect(last.strike).toEqual(t.strike);
    expect(last.pre).toHaveLength(16);
  });
});

// ---------------------------------------------------------------- Saved Shots
/** one player stroke from a rack, assembled the way the controller assembles its TurnShot */
function turnShot(core: ReturnType<typeof snapshotLive>['core'], strike = { ang: Math.atan2(150 - 220, 520 - 200), pow: 0.55, a: 0, b: 0 }, call = -1): TurnShot {
  const pend = beginShot(core, strike, { pocket8: call, safety: false, bankPocket: -1 });
  const sim = run(core.balls);
  const rules = { open: pend.rules.open, groups: [pend.rules.groups[0], pend.rules.groups[1]] as [string | null, string | null], bih: pend.rules.bih, isBreak: pend.rules.isBreak, onEight: onEight(pend.rules, pend.pre, 0) };
  const pre = cloneBalls(pend.pre);
  const j = resolveShot(core, sim);
  return { matchId: core.id, mode: 'versus', shotNo: pend.shotNo, engine: ENGINE_VERSION, pre, post: cloneBalls(core.balls), strike, call: { pocket8: call, safety: false, bankPocket: -1 }, guide: 'full', rules, judgement: j, events: sim.events };
}

describe('Saved Shots', () => {
  const one = () => snapshotLive(encs[0].id, encs[0].snapshot).core;

  it('encodes a completed player stroke compactly and restores its starting table', () => {
    const t = turnShot(one());
    const clip = encodeShot(t)!;
    expect(clip).not.toBeNull();
    expect(validateShot(clip)).toEqual(clip);
    expect(clip.v).toBe(1);
    expect(clip.p).toHaveLength(6);
    expect(clip.t).toBe(1); // solids
    expect(clip.h).toBe(0);
    expect(clipProblem(clip)).toBeNull();
    expect(JSON.stringify(clip).length).toBeLessThan(400);
    const les = restoreLesson({ ...clip, id: 3 });
    expect(les.goal.kind).toBe('free');
    expect(les.id).toBe('v11-shot-3');
    const B = lessonBalls(les);
    for (const b of t.pre) if (b.on) expect(Math.hypot(B[b.n].x - b.x, B[b.n].y - b.y)).toBeLessThan(0.08);
    expect(B.filter((b) => b.on)).toHaveLength(6);
    const s = shotStrike(clip);
    expect(Math.cos(s.ang)).toBeCloseTo(Math.cos(t.strike.ang), 3);
    expect(Math.sin(s.ang)).toBeCloseTo(Math.sin(t.strike.ang), 3);
    expect(s.pow).toBeCloseTo(t.strike.pow, 3);
    // the original stroke replayed on the restored table finishes where the clip says the white finished
    applyStrike(B, strikeVec(s));
    run(B);
    const cmp = compareEnds(clip, B);
    expect(cmp.dist).not.toBeNull();
    expect(cmp.dist!).toBeLessThan(1.5);
    // a different retry is compared in ball widths
    const far = cloneBalls(B);
    far[0].x += 24;
    expect(compareEnds(clip, far).dist!).toBeGreaterThan(0.5);
    expect(compareEnds(clip, far).text).toMatch(/ball widths/);
  });

  it('compares scratches, and refuses strokes whose state cannot be restored', () => {
    const t = turnShot(one());
    const clip = encodeShot(t)!;
    const gone = cloneBalls(t.post);
    gone[0].on = false;
    expect(compareEnds(clip, gone)).toEqual({ dist: null, text: 'The white dropped this time.' });
    expect(compareEnds({ ...clip, z: 0 }, gone).text).toBe('The white dropped both times.');
    expect(encodeShot({ ...t, engine: ENGINE_VERSION + 1 })).toBeNull();
    expect(encodeShot({ ...t, rules: { ...t.rules, isBreak: true } })).toBeNull();
    const noCue = cloneBalls(t.pre);
    noCue[0].on = false;
    expect(encodeShot({ ...t, pre: noCue })).toBeNull();
    expect(encodeShot({ ...t, call: { ...t.call, pocket8: 9 } })).toBeNull();
    const bad = cloneBalls(t.pre);
    bad[2].x = NaN;
    expect(encodeShot({ ...t, pre: bad })).toBeNull();
    bad[2].x = 5000;
    expect(encodeShot({ ...t, pre: bad })).toBeNull();
  });

  it('validates numbers, ids, calls and the version; an old-engine clip loads with a reason', () => {
    const clip = { ...encodeShot(turnShot(one()))!, id: 2 };
    expect(validateShot(clip)).toEqual(clip);
    const mut = (f: (c: SavedShot) => void) => {
      const c = JSON.parse(JSON.stringify(clip)) as SavedShot;
      f(c);
      return validateShot(c);
    };
    expect(mut((c) => (c.v = 2 as 1))).toBeNull();
    expect(mut((c) => (c.c = 6))).toBeNull();
    expect(mut((c) => (c.c = -2))).toBeNull();
    expect(mut((c) => (c.p[1][0] = 16))).toBeNull();
    expect(mut((c) => (c.p[1][0] = c.p[2][0]))).toBeNull();
    expect(mut((c) => (c.p[1][1] = NaN))).toBeNull();
    expect(mut((c) => (c.p[1][1] = 9000))).toBeNull();
    expect(mut((c) => (c.p[1][2] = 1.5))).toBeNull();
    expect(mut((c) => (c.p = c.p.filter((b) => b[0] !== 0)))).toBeNull();
    expect(mut((c) => (c.s[1] = 0))).toBeNull();
    expect(mut((c) => (c.s[2] = 101))).toBeNull();
    expect(mut((c) => (c.s[0] = -1))).toBeNull();
    expect(mut((c) => (c.z = [99999, 1]))).toBeNull();
    expect(mut((c) => (c.id = -1))).toBeNull();
    expect(mut((c) => (c.t = 4))).toBeNull();
    expect(mut((c) => (c.l = 'x'.repeat(200)))!.l.length).toBeLessThanOrEqual(32);
    for (const junk of [null, undefined, 5, 'a', [], {}, { v: 1 }]) expect(validateShot(junk)).toBeNull();
    expect(clipProblem(junk())).toMatch(/damaged/);
    const old = validateShot({ ...clip, e: ENGINE_VERSION + 7 })!;
    expect(old).not.toBeNull();
    expect(clipProblem(old)).toMatch(/older table engine/);
  });

  it('stays bounded: four worst-case 15-ball clips fit in 8 KiB (and each in the V11 per-clip limit)', () => {
    const B = rack(12345);
    B[0].x = 211.9;
    B[0].y = 219.9;
    const worst: SavedShot[] = [1, 2, 3, 4].map((id) => {
      const t: TurnShot = { matchId: 'm', mode: 'quick', shotNo: id, engine: ENGINE_VERSION, pre: B.map((b) => ({ ...b, x: 879.9 - id / 10, y: 439.9, on: true })), post: B, strike: { ang: 6.283, pow: 1, a: -1, b: -1 }, call: { pocket8: 5, safety: false, bankPocket: -1 }, guide: 'full', rules: { open: false, groups: ['stripe', 'solid'], bih: 'anywhere', isBreak: false, onEight: true }, judgement: null as never, events: Array.from({ length: 15 }, (_, i) => pk(i + 1, 5, i)) };
      const c = encodeShot(t)!;
      expect(c).not.toBeNull();
      return { ...c, id: 1e9 - id };
    });
    expect(worst[0].p).toHaveLength(16);
    for (const c of worst) expect(JSON.stringify(c).length).toBeLessThanOrEqual(2048);
    expect(JSON.stringify(worst).length).toBeLessThanOrEqual(8192);
    // the Progression owner's namespace accepts the clips and keeps ids strictly increasing
    const v = repairV11({ shots: [...worst].reverse().map((w, i) => ({ ...w, id: i + 1 })), shotSeq: 4 });
    expect(v.shots).toHaveLength(4);
  });

  it('hands Shot Review the clip of the stroke it shows, and only that stroke', () => {
    const t = turnShot(one());
    captureShot(t);
    const rev = { pre: t.pre, strike: t.strike, mode: 'versus', lessonId: null, step: 0 };
    expect(shotForReview(rev)).toEqual(encodeShot(t));
    expect(shotForReview({ ...rev, strike: { ...t.strike, pow: 0.9 } })).toBeNull();
    expect(shotForReview({ ...rev, strike: { ...t.strike, ang: t.strike.ang + 0.01 } })).toBeNull();
    expect(shotForReview(null)).toBeNull();
    const moved = cloneBalls(t.pre);
    moved[0].x += 30;
    expect(shotForReview({ ...rev, pre: moved })).toBeNull();
    captureShot({ ...t, rules: { ...t.rules, isBreak: true } });
    expect(shotForReview(rev)).toBeNull();
  });

  it('practice is an isolated copy: no match, no save and no state is touched', () => {
    const s = newSave();
    s.xp = 1;
    const before = JSON.stringify(s);
    const clip = { ...encodeShot(turnShot(one()))!, id: 1 };
    restoreLesson(clip);
    const B = lessonBalls(restoreLesson(clip));
    applyStrike(B, strikeVec(shotStrike(clip)));
    run(B);
    compareEnds(clip, B);
    expect(JSON.stringify(s)).toBe(before);
    expect(restoreLesson(clip).goal).toEqual({ kind: 'free' });
  });
});

function junk(): unknown {
  return { v: 1, id: 1, e: ENGINE_VERSION, p: 'x' };
}
