import { describe, it, expect } from 'vitest';
import { makeBall, Ball, SimEvent, rack, applyStrike, strikeVec, run, cloneBalls } from '../src/core/physics';
import { judge, newRules, RulesState, ShotCall } from '../src/core/rules';
import { PHY } from '../src/core/table';

const NOCALL: ShotCall = { pocket8: -1, safety: false, bankPocket: -1 };
let k = 0;
const bb = (a: number, b: number): SimEvent => ({ t: 'bb', a, b, s: 500, time: 0, k: k++ });
const cu = (a: number, j = false): SimEvent => ({ t: 'cu', a, s: 300, j, time: 0, k: k++, w: j ? -1 : 0 });
const pk = (a: number, p: number): SimEvent => ({ t: 'pk', a, p, rec: false, time: 0, k: k++ });

function table(nums: number[]): Ball[] {
  const B: Ball[] = [];
  B[0] = makeBall(0, 200, 220);
  nums.forEach((n, i) => (B[n] = makeBall(n, 300 + i * 30, 100 + (i % 5) * 50)));
  for (let n = 0; n <= 15; n++) if (!B[n]) {
    B[n] = makeBall(n, 0, 0);
    B[n].on = false;
  }
  return B;
}
function after(pre: Ball[], events: SimEvent[]): Ball[] {
  const post = cloneBalls(pre);
  for (const e of events) if (e.t === 'pk') {
    post[e.a].on = false;
    post[e.a].pk = e.p;
  }
  return post;
}
function state(p: Partial<RulesState>): RulesState {
  return { ...newRules(0), isBreak: false, bih: 'none', ...p };
}
const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

describe('break', () => {
  it('seeded real breaks are judged legally or illegally and are reproducible', () => {
    let legal = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const B = rack(seed);
      const pre = cloneBalls(B);
      applyStrike(B, strikeVec({ ang: 0, pow: 1, a: 0, b: 0 }));
      const sim = run(B);
      const j = judge(newRules(0), pre, sim.events, B, NOCALL);
      if (j.legalBreak) legal++;
      expect(j.next.isBreak).toBe(false);
    }
    expect(legal).toBeGreaterThan(15);
  });
  it('soft break with no pot and fewer than four rail balls is illegal: kitchen ball in hand', () => {
    const pre = table(ALL);
    const ev = [bb(0, 1), cu(1), cu(2)];
    const j = judge(newRules(0), pre, ev, after(pre, ev), NOCALL);
    expect(j.foul).toBe(true);
    expect(j.foulReason).toBe('illegal-break');
    expect(j.next.bih).toBe('kitchen');
    expect(j.next.turn).toBe(1);
  });
  it('golden break: 8 down without a scratch wins', () => {
    const pre = table(ALL);
    const ev = [bb(0, 1), bb(1, 8), pk(8, 2)];
    const j = judge(newRules(0), pre, ev, after(pre, ev), NOCALL);
    expect(j.goldenBreak).toBe(true);
    expect(j.next.winner).toBe(0);
  });
  it('8 and the cue ball both drop: respot the 8, opponent in the kitchen', () => {
    const pre = table(ALL);
    const ev = [bb(0, 1), bb(1, 8), pk(8, 2), pk(0, 0)];
    const j = judge(newRules(0), pre, ev, after(pre, ev), NOCALL);
    expect(j.respot8).toBe(true);
    expect(j.next.winner).toBe(-1);
    expect(j.next.bih).toBe('kitchen');
    expect(j.next.turn).toBe(1);
  });
  it('legal break with a pot continues and keeps the table open', () => {
    const pre = table(ALL);
    const ev = [bb(0, 1), pk(3, 5), cu(4), cu(5)];
    const j = judge(newRules(0), pre, ev, after(pre, ev), NOCALL);
    expect(j.continueTurn).toBe(true);
    expect(j.next.open).toBe(true);
    expect(j.next.groups).toEqual([null, null]);
  });
});

describe('open table and groups', () => {
  it('first chronological group-ball pot assigns groups', () => {
    const pre = table(ALL);
    const ev = [bb(0, 3), bb(3, 12), pk(12, 0), pk(3, 5)];
    const j = judge(state({}), pre, ev, after(pre, ev), NOCALL);
    expect(j.assigned).toBe('stripe');
    expect(j.next.groups).toEqual(['stripe', 'solid']);
    expect(j.continueTurn).toBe(true);
  });
  it('8 cannot be contacted first on an open table', () => {
    const pre = table(ALL);
    const ev = [bb(0, 8), cu(8)];
    const j = judge(state({}), pre, ev, after(pre, ev), NOCALL);
    expect(j.foulReason).toBe('wrong-first');
    expect(j.next.bih).toBe('anywhere');
  });
  it('called safety keeps the table open and ends the turn', () => {
    const pre = table(ALL);
    const ev = [bb(0, 3), pk(3, 0)];
    const j = judge(state({}), pre, ev, after(pre, ev), { ...NOCALL, safety: true });
    expect(j.foul).toBe(false);
    expect(j.next.open).toBe(true);
    expect(j.next.turn).toBe(1);
    expect(j.continueTurn).toBe(false);
  });
});

describe('fouls', () => {
  const st = () => state({ open: false, groups: ['solid', 'stripe'] });
  it('wrong first ball', () => {
    const pre = table(ALL);
    const ev = [bb(0, 10), cu(10)];
    expect(judge(st(), pre, ev, after(pre, ev), NOCALL).foulReason).toBe('wrong-first');
  });
  it('scratch', () => {
    const pre = table(ALL);
    const ev = [bb(0, 1), cu(1), pk(0, 3)];
    const j = judge(st(), pre, ev, after(pre, ev), NOCALL);
    expect(j.foulReason).toBe('scratch');
    expect(j.next.bih).toBe('anywhere');
  });
  it('no rail after contact', () => {
    const pre = table(ALL);
    const ev = [bb(0, 1)];
    expect(judge(st(), pre, ev, after(pre, ev), NOCALL).foulReason).toBe('no-rail');
  });
  it('no contact', () => {
    const pre = table(ALL);
    const ev = [cu(0)];
    expect(judge(st(), pre, ev, after(pre, ev), NOCALL).foulReason).toBe('no-contact');
  });
  it('rail-first kick is legal when contact and rail conditions pass', () => {
    const pre = table(ALL);
    const ev = [cu(0), bb(0, 2), cu(2)];
    const j = judge(st(), pre, ev, after(pre, ev), NOCALL);
    expect(j.foul).toBe(false);
    expect(j.next.turn).toBe(1);
  });
  it('pocketed group balls stay down after a foul', () => {
    const pre = table(ALL);
    const ev = [bb(0, 10), bb(10, 1), pk(1, 0)];
    const j = judge(st(), pre, ev, after(pre, ev), NOCALL);
    expect(j.foul).toBe(true);
    expect(j.potted).toEqual([1]);
  });
});

describe('banks', () => {
  it('real rail before the pot counts as a bank; jaw does not', () => {
    const pre = table(ALL);
    const ev = [bb(0, 2), cu(2, false), pk(2, 1)];
    const j = judge(state({ open: false, groups: ['solid', 'stripe'] }), pre, ev, after(pre, ev), { ...NOCALL, bankPocket: 1 });
    expect(j.banks).toEqual([2]);
    expect(j.calledBank).toBe(true);
    const ev2 = [bb(0, 2), cu(2, true), pk(2, 1)];
    const j2 = judge(state({ open: false, groups: ['solid', 'stripe'] }), pre, ev2, after(pre, ev2), { ...NOCALL, bankPocket: 1 });
    expect(j2.banks).toEqual([]);
    expect(j2.calledBank).toBe(false);
  });
});

describe('the 8', () => {
  const on8 = () => state({ open: false, groups: ['solid', 'stripe'] });
  it('legal called 8 wins', () => {
    const pre = table([8, 9, 10]);
    const ev = [bb(0, 8), pk(8, 2)];
    const j = judge(on8(), pre, ev, after(pre, ev), { ...NOCALL, pocket8: 2 });
    expect(j.shooterWins).toBe(true);
  });
  it('wrong pocket loses', () => {
    const pre = table([8, 9, 10]);
    const ev = [bb(0, 8), pk(8, 3)];
    const j = judge(on8(), pre, ev, after(pre, ev), { ...NOCALL, pocket8: 2 });
    expect(j.shooterLoses).toBe(true);
    expect(j.loseReason).toBe('wrong-pocket');
  });
  it('early 8 loses', () => {
    const pre = table([1, 8, 9]);
    const ev = [bb(0, 1), bb(1, 8), pk(8, 2)];
    const j = judge(on8(), pre, ev, after(pre, ev), { ...NOCALL, pocket8: 2 });
    expect(j.loseReason).toBe('early-8');
    expect(j.next.winner).toBe(1);
  });
  it('8 on a foul loses', () => {
    const pre = table([8, 9]);
    const ev = [bb(0, 8), pk(8, 2), pk(0, 4)];
    const j = judge(on8(), pre, ev, after(pre, ev), { ...NOCALL, pocket8: 2 });
    expect(j.loseReason).toBe('8-on-foul');
  });
});

describe('real-physics adjudication', () => {
  it('straight-in shot on an assigned group continues the turn', () => {
    const B: Ball[] = [];
    for (let n = 0; n <= 15; n++) {
      B[n] = makeBall(n, 0, 0);
      B[n].on = false;
    }
    B[0] = makeBall(0, 500, 300);
    B[3] = makeBall(3, 700, 300);
    B[9] = makeBall(9, 200, 100);
    B[8] = makeBall(8, 300, 200);
    // pot the 3 into the right rail? aim it at the bottom-right corner instead
    const P = { x: PHY.W - 2, y: PHY.H - 2 };
    const d = Math.hypot(P.x - 700, P.y - 300);
    const gx = 700 - ((P.x - 700) / d) * 24;
    const gy = 300 - ((P.y - 300) / d) * 24;
    const pre = cloneBalls(B);
    applyStrike(B, strikeVec({ ang: Math.atan2(gy - 300, gx - 500), pow: 0.35, a: 0, b: 0 }));
    const sim = run(B);
    const j = judge(state({ open: false, groups: ['solid', 'stripe'] }), pre, sim.events, B, NOCALL);
    expect(j.potted).toContain(3);
    expect(j.continueTurn).toBe(true);
  });
});
