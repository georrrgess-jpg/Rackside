import { describe, it, expect } from 'vitest';
import { newRack, beginShot, resolveShot, placeCueBall } from '../src/core/match';
import { thinkSync } from '../src/core/ai';
import { mixSeed } from '../src/core/rng';
import { run, cloneBalls, makeBall, applyStrike, strikeVec, type Ball, type SimEvent } from '../src/core/physics';
import { ENGINE_VERSION, PHY } from '../src/core/table';
import { onEight, type Judgement } from '../src/core/rules';
import { rival } from '../src/game/data';
import { lessonBalls } from '../src/game/lessons';
import { newSave } from '../src/game/save';
import type { TurnShot } from '../src/game/controller';
import { candidateFrom, keepBest, pick, nextRun, replay, momentBalls, momentLesson, classify, compare, readStored, recordRetry, validMoment, MEANINGFUL, type Moment, type Stored } from '../src/features/turning/core';

/** play a seeded rack headless and capture every settled player shot the way the controller does */
function playRack(seed: number): { shots: TurnShot[]; simPost: Map<number, Ball[]> } {
  const m = newRack(`tp${seed}`, seed, 0, 0);
  const shots: TurnShot[] = [];
  const simPost = new Map<number, Ball[]>();
  const prof = rival('mia').ai;
  for (let i = 0; i < 80 && !m.result; i++) {
    const side = m.rules.turn;
    const d = thinkSync(m.balls, m.rules, side, prof, mixSeed(seed, i, 0x51));
    if (d.place) placeCueBall(m, d.place.x, d.place.y);
    beginShot(m, d.strike, d.call);
    const p = m.pending!;
    const pre = cloneBalls(p.pre);
    const rules = { open: p.rules.open, groups: [p.rules.groups[0], p.rules.groups[1]] as [string | null, string | null], bih: p.rules.bih, isBreak: p.rules.isBreak, onEight: onEight(p.rules, p.pre, 0) };
    const sim = run(m.balls);
    const after = cloneBalls(m.balls);
    const j = resolveShot(m, sim);
    if (side === 0) {
      simPost.set(p.shotNo, after);
      shots.push({ matchId: m.id, mode: 'quick', shotNo: p.shotNo, engine: ENGINE_VERSION, pre, post: cloneBalls(m.balls), strike: { ...d.strike }, call: { ...d.call }, guide: 'full', rules, judgement: j, events: sim.events.slice() });
    }
  }
  return { shots, simPost };
}

function collect(seeds: number[]): { moments: Moment[]; posts: Ball[][] } {
  const moments: Moment[] = [];
  const posts: Ball[][] = [];
  for (const seed of seeds) {
    const { shots, simPost } = playRack(seed);
    let runN = 0;
    for (const s of shots) {
      const c = candidateFrom(s, runN);
      runN = nextRun(runN, s);
      if (c) {
        moments.push(c);
        posts.push(simPost.get(s.shotNo)!);
      }
    }
  }
  return { moments, posts };
}

// ---------------------------------------------------------------- synthetic shots for the criteria
function table(on: [number, number, number][]): Ball[] {
  const B: Ball[] = [];
  for (let n = 0; n <= 15; n++) {
    const b = makeBall(n, -100, -100);
    b.on = false;
    B[n] = b;
  }
  for (const [n, x, y] of on) B[n] = makeBall(n, x, y);
  return B;
}
const J = (o: Partial<Judgement>): Judgement =>
  ({ foul: false, foulReason: null, legalBreak: true, goldenBreak: false, scratched: false, firstContact: 1, potted: [], pottedOwn: [], assigned: null, continueTurn: false, shooterWins: false, shooterLoses: false, loseReason: null, banks: [], combos: [], calledBank: false, safetyCalled: false, cueRailFirst: false, next: { groups: ['solid', 'stripe'], open: false, turn: 1, isBreak: false, bih: 'none', winner: -1 }, outcome: [], ...o }) as unknown as Judgement;
function shot(o: { j: Partial<Judgement>; pre?: [number, number, number][]; post?: [number, number, number][]; events?: SimEvent[]; isBreak?: boolean; onEight?: boolean; group?: 'solid' | 'stripe' | null; shotNo?: number }): TurnShot {
  const pre = table(o.pre ?? [[0, 200, 220], [1, 500, 200], [2, 600, 300], [3, 700, 100], [9, 400, 350], [8, 650, 220]]);
  const post = table(o.post ?? (o.pre ?? [[0, 260, 220], [1, 500, 200], [2, 600, 300], [3, 700, 100], [9, 400, 350], [8, 650, 220]]));
  return {
    matchId: 'm1',
    mode: 'quick',
    shotNo: o.shotNo ?? 5,
    engine: ENGINE_VERSION,
    pre,
    post,
    strike: { ang: 0, pow: 0.5, a: 0, b: 0 },
    call: { pocket8: -1, safety: false, bankPocket: -1 },
    guide: 'full',
    rules: { open: o.group === null, groups: [o.group === undefined ? 'solid' : o.group, o.group === undefined ? 'stripe' : null], bih: 'none', isBreak: !!o.isBreak, onEight: !!o.onEight },
    judgement: J(o.j),
    events: o.events ?? [{ t: 'bb', a: 0, b: 1, s: 300, time: 0.2, k: 1 }, { t: 'cu', a: 1, s: 100, j: false, time: 0.5, k: 2, w: 0 }],
  } as unknown as TurnShot;
}

describe('turning point: selection criteria', () => {
  it('ranks an 8-ball loss above a scratch above other fouls', () => {
    const loss = candidateFrom(shot({ j: { shooterLoses: true, loseReason: 'early-8', foul: false } }), 0)!;
    const scratch = candidateFrom(shot({ j: { foul: true, foulReason: 'scratch', scratched: true } }), 0)!;
    const foul = candidateFrom(shot({ j: { foul: true, foulReason: 'wrong-first' } }), 0)!;
    expect([loss.kind, scratch.kind, foul.kind]).toEqual(['eight-loss', 'scratch', 'foul']);
    expect(loss.score).toBeGreaterThan(scratch.score);
    expect(scratch.score).toBeGreaterThan(foul.score);
    expect(pick([foul, scratch, loss])).toBe(loss);
  });
  it('a scratch that ends a run outranks a plain scratch', () => {
    const plain = candidateFrom(shot({ j: { foul: true, foulReason: 'scratch' } }), 0)!;
    const ended = candidateFrom(shot({ j: { foul: true, foulReason: 'scratch' } }), 3)!;
    expect(ended.score).toBeGreaterThan(plain.score);
    expect(ended.why).toMatch(/run of 3/);
  });
  it('ignores breaks, called safeties, clock fouls and ordinary misses', () => {
    expect(candidateFrom(shot({ j: { foul: true, foulReason: 'scratch' }, isBreak: true }), 0)).toBeNull();
    expect(candidateFrom(shot({ j: { safetyCalled: true } }), 0)).toBeNull();
    expect(candidateFrom(shot({ j: { foul: true, foulReason: 'clock' } }), 0)).toBeNull();
    // a miss early in the rack with plenty of balls left and no run: nothing to learn from
    const many = shot({ j: {}, pre: [[0, 200, 220], [1, 500, 200], [2, 600, 300], [3, 700, 100], [4, 300, 100], [5, 320, 330], [8, 650, 220]] });
    expect(candidateFrom(many, 0)).toBeNull();
  });
  it('flags a missed clearance, a run ending and a pot with no leave', () => {
    const clearance = candidateFrom(shot({ j: {}, pre: [[0, 200, 220], [1, 500, 200], [2, 600, 300], [8, 650, 220]] }), 0)!;
    expect(clearance.kind).toBe('missed-clearance');
    const onEight = candidateFrom(shot({ j: {}, onEight: true, pre: [[0, 200, 220], [8, 650, 220], [9, 400, 350]] }), 0)!;
    expect(onEight.kind).toBe('missed-clearance');
    expect(onEight.score).toBeGreaterThan(clearance.score);
    const runEnd = candidateFrom(shot({ j: {}, pre: [[0, 200, 220], [1, 500, 200], [2, 600, 300], [3, 700, 100], [4, 300, 100], [5, 320, 330], [8, 650, 220]] }), 2)!;
    expect(runEnd.kind).toBe('run-end');
    // pot the 1, keep the turn, but the cue ball is frozen behind the 8 with the 2 and 3 blocked
    const blocked = shot({
      j: { pottedOwn: [1], potted: [1], continueTurn: true },
      pre: [[0, 200, 220], [1, 500, 200], [2, 760, 220], [8, 650, 220], [9, 700, 200], [10, 700, 240]],
      post: [[0, 625, 220], [2, 760, 220], [8, 650, 220], [9, 700, 200], [10, 700, 240]],
      events: [{ t: 'bb', a: 0, b: 1, s: 300, time: 0.2, k: 1 }, { t: 'pk', a: 1, p: 2, rec: true, time: 0.6, k: 2 }] as SimEvent[],
    });
    const leave = candidateFrom(blocked, 0)!;
    expect(leave.kind).toBe('bad-leave');
    expect(leave.result.leaveShots).toBe(0);
  });
  it('keeps at most six candidates and only offers meaningful ones', () => {
    let list: Moment[] = [];
    for (let i = 0; i < 9; i++) list = keepBest(list, { ...candidateFrom(shot({ j: { foul: true, foulReason: 'wrong-first' }, shotNo: i }), 0)!, score: 50 + i });
    expect(list.length).toBe(6);
    expect(list[0].score).toBe(58);
    expect(pick([{ ...list[0], score: MEANINGFUL - 1 }])).toBeNull();
  });
  it('tracks the run across a visit', () => {
    const pot = shot({ j: { pottedOwn: [1], continueTurn: true } });
    const miss = shot({ j: {} });
    expect(nextRun(nextRun(0, pot), pot)).toBe(2);
    expect(nextRun(2, miss)).toBe(0);
  });
});

describe('turning point: classification and comparison', () => {
  const B = table([[0, 200, 220], [1, 500, 200], [9, 400, 350], [8, 650, 220]]);
  it('classifies scratch, no contact, wrong ball and no cushion from events', () => {
    expect(classify([{ t: 'bb', a: 0, b: 1, s: 1, time: 0, k: 1 }, { t: 'pk', a: 0, p: 0, rec: true, time: 1, k: 2 }] as SimEvent[], B, 'solid', false).foul).toBe('scratch');
    expect(classify([], B, 'solid', false).foul).toBe('no-contact');
    expect(classify([{ t: 'bb', a: 0, b: 9, s: 1, time: 0, k: 1 }, { t: 'cu', a: 9, s: 1, j: false, time: 1, k: 2, w: 0 }] as SimEvent[], B, 'solid', false).foul).toBe('wrong-first');
    expect(classify([{ t: 'bb', a: 0, b: 1, s: 1, time: 0, k: 1 }] as SimEvent[], B, 'solid', false).foul).toBe('no-rail');
    expect(classify([{ t: 'bb', a: 0, b: 1, s: 1, time: 0, k: 1 }, { t: 'cu', a: 1, s: 1, j: false, time: 1, k: 2, w: 0 }] as SimEvent[], B, 'solid', false).foul).toBeNull();
    const eight = classify([{ t: 'bb', a: 0, b: 8, s: 1, time: 0, k: 1 }, { t: 'pk', a: 8, p: 2, rec: true, time: 1, k: 2 }] as SimEvent[], B, 'solid', true);
    expect(eight.eight).toBe(true);
  });
  it('gives one difference and one tip', () => {
    const m = candidateFrom(shot({ j: { foul: true, foulReason: 'scratch' }, events: [{ t: 'bb', a: 0, b: 1, s: 1, time: 0, k: 1 }, { t: 'pk', a: 0, p: 2, rec: true, time: 1, k: 2 }] as SimEvent[] }), 0)!;
    expect(m.result.foul).toBe('scratch');
    const clean = classify([{ t: 'bb', a: 0, b: 1, s: 1, time: 0, k: 1 }, { t: 'pk', a: 1, p: 2, rec: true, time: 1, k: 2 }] as SimEvent[], B, 'solid', false);
    const c = compare(m, clean, { ang: 0, pow: 0.4, a: 0, b: 0 });
    expect(c.better).toBe(true);
    expect(c.difference).toMatch(/clean/);
    expect(c.tip.length).toBeGreaterThan(10);
    const again = compare(m, m.result, { ang: 0, pow: 0.9, a: 0, b: 0.6 });
    expect(again.better).toBe(false);
    expect(again.tip).toMatch(/Follow|pace|path/);
  });
});

describe('turning point: deterministic replay of real racks', () => {
  const { moments, posts } = collect([3, 11, 19, 27, 35, 43, 51, 59]);
  it('finds teachable moments in seeded racks', () => {
    expect(moments.length).toBeGreaterThan(0);
  });
  it('replaying a stored candidate reproduces the original post-shot table exactly', () => {
    moments.forEach((m, i) => {
      const stored = JSON.parse(JSON.stringify(m)) as Moment; // through storage, like the save
      expect(validMoment(stored)).toBe(true);
      const a = replay(stored).post;
      const b = posts[i];
      for (let n = 0; n <= 15; n++) {
        expect(a[n].on, `ball ${n}`).toBe(b[n].on);
        if (a[n].on) {
          expect(a[n].x).toBe(b[n].x);
          expect(a[n].y).toBe(b[n].y);
        }
      }
      // twice gives the same answer
      expect(replay(stored).post.map((x) => [x.x, x.y, x.on])).toEqual(a.map((x) => [x.x, x.y, x.on]));
    });
  });
  it('the sandbox table is the same layout the replay uses', () => {
    for (const m of moments) {
      const L = momentLesson(m);
      expect(L.goal.kind).toBe('free');
      const viaSandbox = lessonBalls(L);
      const viaReplay = momentBalls(m);
      expect(viaSandbox.map((b) => [b.n, b.x, b.y, b.on])).toEqual(viaReplay.map((b) => [b.n, b.x, b.y, b.on]));
      const A = cloneBalls(viaSandbox);
      applyStrike(A, strikeVec(m.strike));
      run(A);
      expect(A.map((b) => [b.x, b.y, b.on])).toEqual(replay(m).post.map((b) => [b.x, b.y, b.on]));
      expect(L.place ?? 'none').toBe(m.bih);
      expect(L.guideMax).toBe(m.guide);
    }
  });
});

describe('turning point: storage and isolation', () => {
  const m = candidateFrom(shot({ j: { foul: true, foulReason: 'scratch' } }), 0)!;
  const stored: Stored = { v: 1, resultId: 'r1:0', moment: m, retries: 0, bestRetry: null };
  it('round-trips through JSON and rejects bad data', () => {
    expect(readStored({ turning: JSON.parse(JSON.stringify(stored)) })?.moment.shotNo).toBe(m.shotNo);
    expect(readStored({ turning: { ...stored, moment: { ...m, engine: ENGINE_VERSION + 1 } } })).toBeNull();
    expect(readStored({ turning: { ...stored, moment: { ...m, pre: [[1, 100, 100]] } } })).toBeNull();
    expect(readStored({ turning: { ...stored, moment: { ...m, pre: [[0, 1e9, 100], [1, 100, 100]] } } })).toBeNull();
    expect(readStored({ turning: { ...stored, moment: { ...m, strike: { ang: 0, pow: 5, a: 0, b: 0 } } } })).toBeNull();
    expect(readStored({ turning: { ...stored, retries: -1 } })).toBeNull();
    expect(readStored({ turning: '<script>' })).toBeNull();
    expect(readStored(undefined)).toBeNull();
  });
  it('a retry only touches ext.turning: never coins, XP, rating, quests or stats', () => {
    const s = newSave(0);
    s.coins = 321;
    s.xp = 654;
    s.ext.turning = JSON.parse(JSON.stringify(stored));
    s.ext.ranked = { rating: 812 };
    const before = JSON.parse(JSON.stringify(s));
    const clean = classify([{ t: 'bb', a: 0, b: 1, s: 1, time: 0, k: 1 }, { t: 'pk', a: 1, p: 2, rec: true, time: 1, k: 2 }] as SimEvent[], m.pre.length ? momentBalls(m) : [], m.group, m.onEight);
    const st = recordRetry(s.ext, clean)!;
    expect(st.retries).toBe(1);
    const after = JSON.parse(JSON.stringify(s));
    delete before.ext.turning;
    delete after.ext.turning;
    expect(after).toEqual(before);
    expect(readStored(s.ext)!.bestRetry!.pots).toEqual([1]);
  });
  it('positions stay inside the table', () => {
    for (const [, x, y] of m.pre) {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(PHY.W);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(PHY.H);
    }
  });
});
