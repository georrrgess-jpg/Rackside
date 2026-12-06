/**
 * Authoring tool for V11 After Hours: evaluates Leave Lines strokes on the real simulator, measures the
 * Bronze/Silver/Gold success rates over a grid of small stroke errors, and proves the mid-rack snapshots.
 *   V11_REPORT=1 npx vite-node scripts/solve-v11.ts   re-measure the shipped LEAVE_LAYOUTS (rates, aim window, witnesses)
 *   V11_SOLVE=1 npx vite-node scripts/solve-v11.ts    re-derive zones, Gold/Silver witnesses and rates from DRAFTS (paste into chapters-v11.ts)
 * The tests (tests/v11-content.test.ts) import evalLeave/sweep from here, so the shipped numbers stay checked.
 */
import { applyStrike, makeBall, run, strikeVec, type Ball, type SimEvent, type Strike } from '../src/core/physics';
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
export const ERR = { ang: 0.0105, pow: 0.1, spin: 0.15, na: 9, np: 7, ns: 3 };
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

// ---------------------------------------------------------------- authoring: draft layouts -> zones, witnesses, rates
type Draft = Omit<LeaveSpec, 'outer' | 'inner'>;
const ZERO = { x: 0, y: 0, r: 0 };
const D = (kind: Draft['kind'], ball: number, pocket: number, balls: Draft['balls'], cue: Draft['cue'], call?: number): Draft => ({ kind, ball, pocket, call, balls, cue });
/** Layout geometry and the seed stroke found with grid searches of the real simulator (cue spot x aim x power x tip height). */
export const DRAFTS: { id: string; d: Draft; seed: Strike; maxOuter: number }[] = [
  { id: 'v11-leave-stop-line', d: D('pot', 3, 1, [[3, 440, 195]], [435, 375]), seed: { ang: -1.54226, pow: 0.6, a: 0, b: -0.25 }, maxOuter: 60 },
  { id: 'v11-leave-back-in-frame', d: D('pot', 4, 1, [[4, 445, 120]], [440, 290]), seed: { ang: -1.53806, pow: 0.27, a: 0, b: -1 }, maxOuter: 60 },
  { id: 'v11-leave-follow-through', d: D('pot', 5, 1, [[5, 470, 175]], [480, 315]), seed: { ang: -1.63298, pow: 0.34, a: 0, b: 0.3 }, maxOuter: 60 },
  { id: 'v11-leave-thread-the-gap', d: D('pot', 6, 0, [[6, 200, 130], [11, 176, 262], [13, 296, 262]], [280, 160]), seed: { ang: -2.85527, pow: 0.27, a: 0, b: -0.6 }, maxOuter: 34 },
  { id: 'v11-leave-night-switch', d: D('bank', 7, 1, [[7, 560, 300]], [585, 235]), seed: { ang: 2.03997, pow: 0.27, a: 0, b: 0.3 }, maxOuter: 60 },
  { id: 'v11-leave-last-order', d: D('eight', 8, 2, [[8, 700, 130], [9, 300, 340]], [640, 200], 2), seed: { ang: -0.94839, pow: 0.34, a: 0, b: 0.6 }, maxOuter: 60 },
];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const q = (n: number, k = 5) => +n.toFixed(k);

export function finalize(x: (typeof DRAFTS)[number]) {
  const d = x.d;
  const base: LeaveSpec = { ...d, outer: ZERO, inner: ZERO };
  const C = evalLeave(base, x.seed).end;
  const cx = Math.round(C.x);
  const cy = Math.round(C.y);
  const sp = spread(base, x.seed);
  const inner = Math.round(clamp(radiusFor(sp, cx, cy, 0.12) ?? 20, 14, 26));
  const outer = Math.round(clamp(radiusFor(sp, cx, cy, 0.45) ?? 50, inner + 14, x.maxOuter));
  const spec: LeaveSpec = { ...d, outer: { x: cx, y: cy, r: outer }, inner: { x: cx, y: cy, r: inner } };
  const gold: Strike[] = [x.seed];
  let silver: Strike | null = null;
  let bestGap = 1e9;
  const mid = (inner + outer) / 2;
  for (const dp of [0, -0.04, 0.04, -0.08, 0.08, -0.12, 0.12, 0.2, -0.2])
    for (const db of [0, 0.1, -0.1, 0.2, -0.2, 0.3, -0.3])
      for (let da = -0.01; da <= 0.0101; da += 0.0005) {
        const s: Strike = { ang: q(x.seed.ang + da), pow: q(clamp(x.seed.pow * (1 + dp), 0.05, 1), 3), a: 0, b: q(clamp(x.seed.b + db, -1, 1), 2) };
        const r = evalLeave(spec, s);
        if (r.medal === 3 && gold.length < 3 && (s.pow !== x.seed.pow || s.b !== x.seed.b) && !gold.some((g) => g.pow === s.pow && g.b === s.b)) gold.push(s);
        if (r.medal === 2) {
          const gap = Math.abs(Math.hypot(r.end.x - cx, r.end.y - cy) - mid);
          if (gap < bestGap) {
            bestGap = gap;
            silver = s;
          }
        }
      }
  return { id: x.id, spec, gold, silver: silver as Strike | null, rates: sweep(spec, x.seed), window: aimWindow(spec, x.seed) };
}

if (process.env.V11_SOLVE) {
  for (const x of DRAFTS) {
    const f = finalize(x);
    console.log(JSON.stringify({ id: f.id, outer: f.spec.outer, inner: f.spec.inner, gold: f.gold, silver: f.silver, bronze: pct(f.rates.bronze), silverRate: pct(f.rates.silver), goldRate: pct(f.rates.gold), win: [+f.window.lo.toFixed(2), +f.window.hi.toFixed(2)] }));
  }
} else if (process.env.V11_REPORT) {
  for (const l of LEAVE_LAYOUTS) {
    const g = l.gold[0];
    const r = sweep(l, g);
    const w = aimWindow(l, g);
    const e = (s: Strike) => evalLeave(l, s);
    console.log(`${l.id}: bronze ${pct(r.bronze)}% silver ${pct(r.silver)}% gold ${pct(r.gold)}% | aim window -${w.lo.toFixed(2)}/+${w.hi.toFixed(2)} deg | gold ${e(g).medal} silver ${e(l.silver).medal}`);
  }
}
