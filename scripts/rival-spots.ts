/**
 * Shared spot-check positions for V8 rival profiles (scripts/rival-check.ts and tests/rivals8.test.ts).
 * Each spot is a fixed table with side 0 to shoot; the planner runs on it with several seeds and the
 * decision is classified (target, pocket, bank, combo, safety, power, cue-ball travel).
 */
import { makeBall, newSim, step, cloneBalls, applyStrike, strikeVec, type Ball, type Strike } from '../src/core/physics';
import { newRules, type RulesState } from '../src/core/rules';
import { candidates, thinkSync, type AiProfile, type Decision } from '../src/core/ai';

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
