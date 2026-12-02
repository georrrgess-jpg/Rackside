/**
 * Shared spot-check positions for V8 rival profiles (scripts/rival-check.ts and tests/rivals8.test.ts).
 * Each spot is a fixed table with side 0 to shoot; the planner runs on it with several seeds and the
 * decision is classified (target, pocket, bank, combo, safety, power, cue-ball travel).
 */
import { makeBall, newSim, step, cloneBalls, applyStrike, strikeVec, run, canPlace, type Ball, type Strike } from '../src/core/physics';
import { newRules, cloneRules, judge, type RulesState } from '../src/core/rules';
import { newRack, placeCueBall, playHeadless } from '../src/core/match';
import { mixSeed, mulberry32 } from '../src/core/rng';
import { candidates, thinkSync, bestChance, type AiProfile, type Decision } from '../src/core/ai';

export interface Spot {
  id: string;
  /** what the spot is meant to separate */
  about: string;
  /** side 0's group (null = open table) */
  group: 'solid' | 'stripe' | null;
  balls: [number, number, number][];
}

export const SPOTS: Spot[] = [
  {
    id: 'open-pot',
    about: 'Plain pots with an open table: separates pace, spin, cue-ball travel and how straight a pot each player picks.',
    group: 'solid',
    balls: [[0, 300, 230], [2, 600, 300], [11, 420, 90], [13, 200, 360], [6, 150, 120], [8, 760, 120]],
  },
  {
    id: 'combo-look',
    about: 'The 5 is covered but the 4 can be played into it: separates combination hunters.',
    group: 'solid',
    balls: [[0, 520, 260], [4, 260, 330], [5, 214, 365], [9, 300, 400], [10, 380, 170], [13, 140, 300], [8, 700, 90]],
  },
  {
    id: 'bank-early',
    about: 'No direct pot on the 6, only one-rail banks: separates bank appetite at the early and middle venues.',
    group: 'solid',
    balls: [[0, 113, 252], [6, 369, 66], [9, 247, 345], [12, 297, 97], [8, 560, 135], [15, 183, 258], [10, 479, 130], [13, 775, 380]],
  },
  {
    id: 'bank-late',
    about: 'No direct pot, a makeable bank for a sharp eye: separates bank appetite among the strongest players.',
    group: 'solid',
    balls: [[0, 676, 67], [8, 577, 299], [1, 70, 326], [6, 47, 371], [14, 128, 231], [15, 497, 351], [13, 818, 315]],
  },
  {
    id: 'safety-mid',
    about: 'Only low-percentage pots and a good hiding place: separates safety players at Brickworks and Cedar Lodge.',
    group: 'solid',
    balls: [[0, 151, 384], [6, 576, 227], [8, 809, 370], [15, 608, 190], [10, 694, 322], [13, 281, 119], [2, 227, 174]],
  },
  {
    id: 'safety-sunset',
    about: 'A hard cut or a simple safety: separates Tali from Skye.',
    group: 'solid',
    balls: [[0, 244, 219], [4, 180, 331], [9, 529, 217], [8, 491, 335], [15, 498, 282], [10, 139, 346], [13, 94, 325], [7, 491, 103]],
  },
  {
    id: 'safety-late',
    about: 'A long thin pot from the corner or a safety: separates defensive players among the strongest.',
    group: 'solid',
    balls: [[0, 836, 407], [8, 457, 80], [5, 755, 40], [15, 829, 168], [11, 443, 283], [12, 609, 349]],
  },
];

export function spotTable(s: Spot): { balls: Ball[]; rules: RulesState } {
  const balls: Ball[] = [];
  for (let n = 0; n <= 15; n++) {
    const b = makeBall(n, -100, -100);
    b.on = false;
    balls[n] = b;
  }
  for (const [n, x, y] of s.balls) balls[n] = makeBall(n, x, y);
  const rules = newRules(0);
  rules.isBreak = false;
  rules.bih = 'none';
  if (s.group) {
    rules.open = false;
    rules.groups = [s.group, s.group === 'solid' ? 'stripe' : 'solid'];
  }
  return { balls, rules };
}

export interface ShotRead {
  kind: Decision['kind'];
  target: number;
  pocket: number;
  bank: boolean;
  combo: boolean;
  safety: boolean;
  pow: number;
  spin: number;
  /** cosine of the cut on a pot or bank (1 = straight), 0 otherwise */
  cut: number;
  /** distance the cue ball travels on the intended (noiseless) stroke */
  travel: number;
}

/** Cue-ball path length of a stroke (sum of per-step displacements). */
export function cueTravel(balls: Ball[], s: Strike): number {
  const B = cloneBalls(balls);
  applyStrike(B, strikeVec(s));
  const sim = newSim(B);
  let x = B[0].x;
  let y = B[0].y;
  let d = 0;
  while (step(sim)) {
    if (!B[0].on) break;
    d += Math.hypot(B[0].x - x, B[0].y - y);
    x = B[0].x;
    y = B[0].y;
  }
  return d;
}

/** Classify a planner decision against the candidate list it came from. */
export function readDecision(balls: Ball[], rules: RulesState, side: 0 | 1, prof: AiProfile, d: Decision, travel = true): ShotRead {
  const c = d.kind === 'pot' || d.kind === 'bank' ? candidates(balls, rules, side, prof).find((x) => x.ang === d.intended.ang) : undefined;
  return {
    kind: d.kind,
    target: c ? (c.combo ?? c.target) : -1,
    pocket: c ? c.pocket : -1,
    bank: d.kind === 'bank',
    combo: !!c?.combo,
    safety: d.kind === 'safety',
    pow: d.intended.pow,
    spin: d.intended.b,
    cut: c ? c.cut : 0,
    travel: travel ? cueTravel(balls, d.intended) : 0,
  };
}

export function spotRead(s: Spot, prof: AiProfile, seed: number, travel = true): ShotRead {
  const { balls, rules } = spotTable(s);
  const d = thinkSync(balls, rules, 0, prof, seed);
  return readDecision(balls, rules, 0, prof, d, travel);
}

// ------------------------------------------------------------------ shared position pools
export type Pos = { balls: Ball[]; rules: RulesState };
export interface Pools {
  /** an easy direct pot is on: separates planning (leave) and pace */
  open: Pos[];
  /** only a doubtful direct pot (reference chance 0.1 to 0.5): pot-or-safety decisions */
  contested: Pos[];
  /** the same, judged by a sharp eye (aim about 0.03 degrees), for the last three venues */
  contestedLate: Pos[];
  /** a one-rail bank that really drops on its planned line, next to at best a middling direct pot: bank appetite */
  bank: Pos[];
  /** a two-ball combination is on: combination appetite */
  combo: Pos[];
}

function seatZero(m: { balls: Ball[]; rules: RulesState }, side: 0 | 1): Pos {
  const rules = cloneRules(m.rules);
  if (side === 1) {
    rules.groups = [rules.groups[1], rules.groups[0]];
    rules.turn = 0;
  }
  return { balls: cloneBalls(m.balls), rules };
}

/**
 * Shared positions. Open and contested ones come from seeded reference self-play (Sena v Sena);
 * bank and combination positions are seeded random tables filtered to have that option on, since
 * they are rare in racks. Every position is presented from side 0's seat.
 */
export function buildPools(ref: AiProfile, lateEye: AiProfile): Pools {
  const pools: Pools = { open: [], contested: [], contestedLate: [], bank: [], combo: [] };
  for (let seed = 1; seed < 300 && (pools.open.length < 40 || pools.contested.length < 60 || pools.contestedLate.length < 60); seed++) {
    const m = newRack('pos' + seed, 9000 + seed, 0, 0);
    let shots = 0;
    let o = 0;
    let c = 0;
    let cl = 0;
    while (!m.result && shots < 40) {
      const side = m.rules.turn;
      if (!m.rules.isBreak && m.rules.bih === 'none' && m.balls[0].on) {
        const top = candidates(m.balls, m.rules, side, ref, false)[0]?.chance ?? 0;
        if (top >= 0.6 && o < 2 && pools.open.length < 40) {
          pools.open.push(seatZero(m, side));
          o++;
        } else if (top >= 0.1 && top < 0.5 && c < 2 && pools.contested.length < 60) {
          pools.contested.push(seatZero(m, side));
          c++;
        }
        const topLate = candidates(m.balls, m.rules, side, lateEye, false)[0]?.chance ?? 0;
        if (topLate >= 0.1 && topLate < 0.5 && cl < 2 && pools.contestedLate.length < 60) {
          pools.contestedLate.push(seatZero(m, side));
          cl++;
        }
      }
      const d = thinkSync(m.balls, m.rules, side, ref, mixSeed(seed, shots, 77));
      if (d.place) placeCueBall(m, d.place.x, d.place.y);
      playHeadless(m, d.strike, d.call);
      shots++;
    }
  }
  const rng = mulberry32(4242);
  const banker = { ...ref, bank: 1 };
  const comber = { ...ref, combo: true };
  for (let t = 0; t < 200000 && (pools.bank.length < 40 || pools.combo.length < 40); t++) {
    const balls: Ball[] = [];
    for (let n = 0; n <= 15; n++) {
      const b = makeBall(n, -100, -100);
      b.on = false;
      balls[n] = b;
    }
    const solids = [1, 2, 3, 4, 5, 6, 7].sort(() => rng.next() - 0.5).slice(0, 1 + Math.floor(rng.next() * 3));
    const stripes = [9, 10, 11, 12, 13, 14, 15].sort(() => rng.next() - 0.5).slice(0, 2 + Math.floor(rng.next() * 5));
    for (const n of [0, 8, ...solids, ...stripes])
      for (let k = 0; k < 40; k++) {
        const x = Math.round(30 + rng.next() * 820);
        const y = Math.round(30 + rng.next() * 380);
        if (canPlace(balls, x, y, false, n)) {
          balls[n] = makeBall(n, x, y);
          break;
        }
      }
    const rules = newRules(0);
    rules.isBreak = false;
    rules.bih = 'none';
    rules.open = false;
    rules.groups = ['solid', 'stripe'];
    const direct = candidates(balls, rules, 0, ref, false)[0]?.chance ?? 0;
    if (direct >= 0.6) continue;
    // a bank the reference eye rates as a middling chance and that really drops on its planned line
    // (the planner's own trial strokes: three spins, two paces)
    const banks = pools.bank.length < 40 ? candidates(balls, rules, 0, banker, true).filter((x) => x.bank && x.chance >= 0.08 && x.chance <= 0.6) : [];
    const real = banks.some((c) =>
      [-0.7, 0, 0.7].some((b) =>
        [1, 1.35].some((pm) => {
          const B = cloneBalls(balls);
          applyStrike(B, strikeVec({ ang: c.ang, pow: Math.min(1, c.pow * pm), a: 0, b }));
          run(B);
          return B[c.target].pk === c.pocket && B[0].on;
        }),
      ),
    );
    if (pools.bank.length < 40 && real) pools.bank.push({ balls, rules });
    else if (pools.combo.length < 40 && direct < 0.35 && candidates(balls, rules, 0, comber, false).some((x) => x.combo && x.chance >= 0.15)) pools.combo.push({ balls, rules });
  }
  return pools;
}

export interface PoolAgg {
  reads: number;
  banks: number;
  combos: number;
  safeties: number;
  pots: number;
  pow: number;
  cut: number;
  travel: number;
  /** next-shot chance left by the planned (noiseless) stroke, 0 when it does not keep the turn */
  leave: number;
}

export function poolAgg(p: AiProfile, ps: Pos[], seeds: number[], withLeave: boolean, leaveEye: AiProfile): PoolAgg {
  const a: PoolAgg = { reads: 0, banks: 0, combos: 0, safeties: 0, pots: 0, pow: 0, cut: 0, travel: 0, leave: 0 };
  ps.forEach((pos, i) => {
    for (const s of seeds) {
      const d = thinkSync(pos.balls, pos.rules, 0, p, mixSeed(s, i, 31));
      const r = readDecision(pos.balls, pos.rules, 0, p, d, withLeave);
      a.reads++;
      if (r.bank) a.banks++;
      if (r.combo) a.combos++;
      if (r.safety) a.safeties++;
      if (r.kind === 'pot' || r.kind === 'bank') {
        a.pots++;
        a.pow += r.pow;
        a.cut += r.cut;
      }
      if (withLeave) {
        a.travel += r.travel;
        const B = cloneBalls(pos.balls);
        applyStrike(B, strikeVec(d.intended));
        const sim = run(B);
        const j = judge(pos.rules, pos.balls, sim.events, B, d.call);
        if (j.continueTurn && !j.foul) a.leave += bestChance(B, j.next, 0, leaveEye);
      }
    }
  });
  return a;
}

