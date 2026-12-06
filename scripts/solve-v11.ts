/**
 * Authoring tool for V11 After Hours: evaluates Leave Lines strokes on the real simulator, measures the
 * Bronze/Silver/Gold success rates over a grid of small stroke errors, and proves the mid-rack snapshots.
 *   npx vite-node scripts/solve-v11.ts            report on the shipped LEAVE_LAYOUTS and ENCOUNTERS
 *   V11_SEARCH=1 npx vite-node scripts/solve-v11.ts <layout-index>   search strokes for a draft layout (see search())
 * The tests (tests/v11-content.test.ts) import evalLeave/sweep from here, so the shipped numbers stay checked.
 */
import { applyStrike, cloneBalls, makeBall, run, strikeVec, type Ball, type SimEvent, type Strike } from '../src/core/physics';
import { LEAVE_LAYOUTS, type LeaveLayout } from '../src/game/chapters-v11';

export type LeaveSpec = Pick<LeaveLayout, 'kind' | 'ball' | 'pocket' | 'call' | 'balls' | 'cue' | 'outer' | 'inner'>;
export interface LeaveEval {
  medal: 0 | 1 | 2 | 3;
  pot: boolean;
  foul: boolean;
  bank: boolean;
  end: { x: number; y: number };
  walls: number[];
}

const WALL = ['top', 'bottom', 'left', 'right'];
export const wallName = (w: number) => WALL[w];

export function layoutBalls(l: Pick<LeaveSpec, 'balls' | 'cue'>): Ball[] {
  const B: Ball[] = [];
  for (let n = 0; n <= 15; n++) {
    const b = makeBall(n, -100, -100);
    b.on = false;
    B[n] = b;
  }
  for (const [n, x, y] of l.balls) B[n] = makeBall(n, x, y);
  B[0] = makeBall(0, l.cue[0], l.cue[1]);
  return B;
}

/** Judge one stroke the way Leave Lines does: legal pot into the pocket, bank contact, no foul, zones by the cue ball's final centre. */
export function judgeEvents(l: LeaveSpec, events: SimEvent[], post: Ball[], call: number): LeaveEval {
  const pks = events.filter((e) => e.t === 'pk') as Extract<SimEvent, { t: 'pk' }>[];
  const first = events.find((e) => e.t === 'bb' && (e.a === 0 || e.b === 0)) as Extract<SimEvent, { t: 'bb' }> | undefined;
  const firstBall = first ? (first.a === 0 ? first.b : first.a) : -1;
  const scratched = pks.some((e) => e.a === 0) || !post[0].on;
  const pe = pks.find((e) => e.a === l.ball);
  const walls: number[] = [];
  let bank = false;
  if (pe) {
    const touch = events.find((e) => e.t === 'bb' && (e.a === l.ball || e.b === l.ball));
    for (const e of events) if (e.t === 'cu' && e.a === l.ball && !e.j && touch && e.k > touch.k && e.k < pe.k) walls.push(e.w);
    bank = walls.length > 0;
  }
  const want = l.kind === 'eight' ? (l.call ?? l.pocket) : l.pocket;
  const foul = scratched || firstBall !== l.ball || pks.some((e) => e.a !== l.ball) || (l.kind === 'eight' && call !== want);
  const pot = !!pe && pe.p === want && (l.kind !== 'bank' || bank);
  const end = { x: post[0].x, y: post[0].y };
  let medal: 0 | 1 | 2 | 3 = 0;
  if (pot && !foul) {
    medal = 1;
    if (post[0].on) {
      const d = (z: { x: number; y: number; r: number }) => Math.hypot(end.x - z.x, end.y - z.y) <= z.r;
      if (d(l.outer)) medal = 2;
      if (d(l.inner)) medal = 3;
    }
  }
  return { medal, pot, foul, bank, end, walls };
}

export function evalLeave(l: LeaveSpec, s: Strike): LeaveEval {
  const B = layoutBalls(l);
  applyStrike(B, strikeVec(s));
  const sim = run(B);
  return judgeEvents(l, sim.events, B, l.kind === 'eight' ? (l.call ?? l.pocket) : -1);
}

/** the error grid: aim +-ANG rad, power +-POW (relative), tip height +-SPIN, evenly spaced */
export const ERR = { ang: 0.0175, pow: 0.12, spin: 0.2, na: 9, np: 7, ns: 3 };
export interface Rates {
  bronze: number;
  silver: number;
  gold: number;
  n: number;
}
export function sweep(l: LeaveSpec, s: Strike): Rates {
  let n = 0;
  let b = 0;
  let sv = 0;
  let g = 0;
  for (let i = 0; i < ERR.na; i++)
    for (let j = 0; j < ERR.np; j++)
      for (let k = 0; k < ERR.ns; k++) {
        const da = ((i / (ERR.na - 1)) * 2 - 1) * ERR.ang;
        const dp = ((j / (ERR.np - 1)) * 2 - 1) * ERR.pow;
        const db = ((k / (ERR.ns - 1)) * 2 - 1) * ERR.spin;
        const r = evalLeave(l, { ang: s.ang + da, pow: Math.min(1, s.pow * (1 + dp)), a: s.a, b: Math.max(-1, Math.min(1, s.b + db)) });
        n++;
        if (r.medal >= 1) b++;
        if (r.medal >= 2) sv++;
        if (r.medal >= 3) g++;
      }
  return { bronze: b / n, silver: sv / n, gold: g / n, n };
}

/** end points of every legal pot on the error grid around a stroke (the cue ball's resting centres), with the grid size */
export function spread(l: LeaveSpec, s: Strike): { ends: { x: number; y: number }[]; n: number } {
  const ends: { x: number; y: number }[] = [];
  let n = 0;
  for (let i = 0; i < ERR.na; i++)
    for (let j = 0; j < ERR.np; j++)
      for (let k = 0; k < ERR.ns; k++) {
        const da = ((i / (ERR.na - 1)) * 2 - 1) * ERR.ang;
        const dp = ((j / (ERR.np - 1)) * 2 - 1) * ERR.pow;
        const db = ((k / (ERR.ns - 1)) * 2 - 1) * ERR.spin;
        const r = evalLeave({ ...l, outer: { x: 0, y: 0, r: 0 }, inner: { x: 0, y: 0, r: 0 } }, { ang: s.ang + da, pow: Math.min(1, s.pow * (1 + dp)), a: s.a, b: Math.max(-1, Math.min(1, s.b + db)) });
        n++;
        if (r.medal >= 1) ends.push(r.end);
      }
  return { ends, n };
}

/** smallest radius around (cx,cy) that captures `rate` of the whole grid (null if the Bronze rate is lower) */
export function radiusFor(sp: { ends: { x: number; y: number }[]; n: number }, cx: number, cy: number, rate: number): number | null {
  const d = sp.ends.map((e) => Math.hypot(e.x - cx, e.y - cy)).sort((a, b) => a - b);
  const k = Math.ceil(rate * sp.n);
  return k <= d.length ? d[k - 1] : null;
}

/** contiguous aim window (degrees, each side) over which the stroke still pots legally */
export function aimWindow(l: LeaveSpec, s: Strike): { lo: number; hi: number } {
  const D = Math.PI / 180;
  let lo = 0;
  let hi = 0;
  while (lo < 6 && evalLeave(l, { ...s, ang: s.ang - (lo + 0.01) * D }).medal >= 1) lo += 0.01;
  while (hi < 6 && evalLeave(l, { ...s, ang: s.ang + (hi + 0.01) * D }).medal >= 1) hi += 0.01;
  return { lo, hi };
}

export const pct = (x: number) => Math.round(x * 100);

if (process.argv[1]?.includes('solve-v11')) {
  for (const l of LEAVE_LAYOUTS) {
    const g = l.gold[0];
    const r = sweep(l, g);
    const w = aimWindow(l, g);
    const e = (s: Strike) => evalLeave(l, s);
    console.log(`${l.id}: bronze ${pct(r.bronze)}% silver ${pct(r.silver)}% gold ${pct(r.gold)}% | aim window -${w.lo.toFixed(2)}/+${w.hi.toFixed(2)} deg | gold ${e(g).medal} silver ${e(l.silver).medal}`);
  }
}
