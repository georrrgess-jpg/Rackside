/**
 * Break statistics (V17): seeded breaks through the real simulator.
 *
 *   npx vite-node scripts/break-stats.ts [breaks=2000] [json]
 *
 * For power 0.5 / 0.75 / 1.0 and an aim at the head ball's centre or slightly off it (+-3 units), plays `breaks`
 * seeded racks from a cue spot behind the head string and reports the pocketed-balls distribution, scratch and
 * 8-ball rates, balls that cross the head string, how far balls travel, the cue ball's final spot, the peak
 * speeds, how the head ball behaves and how much sim time a break costs. Exported for tests/v17-break.test.ts.
 */
import { Ball, applyStrike, cloneBalls, newSim, rack, step, strikeVecFor } from '../src/core/physics';
import { PHY, FOOT_SPOT, HEAD_STRING } from '../src/core/table';
import { mulberry32, mixSeed, gauss } from '../src/core/rng';

const { R, W, H } = PHY;

export interface BreakSetting {
  name: string;
  pow: number;
  /** lateral aim offset from the head ball's centre, units (sign is random per seed) */
  off: number;
}

export const SETTINGS: BreakSetting[] = [
  { name: 'pow 0.50 centre', pow: 0.5, off: 0 },
  { name: 'pow 0.50 off 3', pow: 0.5, off: 3 },
  { name: 'pow 0.75 centre', pow: 0.75, off: 0 },
  { name: 'pow 0.75 off 3', pow: 0.75, off: 3 },
  { name: 'pow 1.00 centre', pow: 1, off: 0 },
  { name: 'pow 1.00 off 3', pow: 1, off: 3 },
  { name: 'pow 1.00 off 6', pow: 1, off: 6 },
  // a human-like break: cue spot anywhere in the kitchen's middle, aim error about 6 units (0.6 deg at the rack)
  { name: 'pow 1.00 mixed', pow: 1, off: -1 },
  { name: 'pow 0.85 mixed', pow: 0.85, off: -1 },
];

export interface BreakOne {
  potted: number;
  scratch: boolean;
  eight: boolean;
  /** object balls that touched a cushion */
  railBalls: number;
  /** object balls that were ever behind the head string after the break started (x < head string) */
  crossedHead: number;
  /** object balls that reached the foot rail */
  reachedFoot: number;
  cue: { x: number; y: number };
  peakCue: number;
  peakObj: number;
  headBallPeak: number;
  /** head ball's share of the object-ball momentum 0.05 s after the first contact (1 = it takes everything) */
  headShare: number;
  /** spread of the object balls left on the table: std dev of x and y, units */
  sdx: number;
  sdy: number;
  time: number;
  steps: number;
  overlaps: number;
  timedOut: boolean;
  /** count of object balls ever fully outside the table (tunnelled) */
  escaped: number;
  /** most substeps/step of overlap penetration seen between two balls, units */
  maxPen: number;
  /** pocket the cue ball dropped in (-1 = none) */
  cuePocket: number;
}

export function playBreak(seed: number, s: BreakSetting, cueY = H / 2, cueX = HEAD_STRING - 20): BreakOne {
  const B = rack(seed);
  const rng = mulberry32(mixSeed(seed, 77));
  const sign = rng.next() < 0.5 ? -1 : 1;
  let off = s.off;
  if (s.off < 0) {
    cueX = HEAD_STRING - 14 - rng.next() * 40;
    cueY = H / 2 + (rng.next() - 0.5) * 120;
    off = Math.abs(gauss(rng)) * 6;
  }
  B[0].x = cueX;
  B[0].y = cueY;
  // the head ball is the one nearest the foot spot
  let apex = B[1];
  let bd = 1e9;
  for (const b of B) {
    if (b.n === 0) continue;
    const d = (b.x - FOOT_SPOT.x) ** 2 + (b.y - FOOT_SPOT.y) ** 2;
    if (d < bd) {
      bd = d;
      apex = b;
    }
  }
  const dx = apex.x - B[0].x;
  const dy = apex.y - B[0].y;
  const ang = Math.atan2(dy + sign * off, dx);
  applyStrike(B, strikeVecFor(B, { ang, pow: s.pow, a: 0, b: 0 }));
  const sim = newSim(B);
  const rail = new Set<number>();
  const crossed = new Set<number>();
  const foot = new Set<number>();
  let peakCue = 0;
  let peakObj = 0;
  let headPeak = 0;
  let firstT = -1;
  let share = 0;
  let escaped = 0;
  let maxPen = 0;
  let evIdx = 0;
  while (step(sim)) {
    for (const b of B) {
      if (!b.on) continue;
      const sp = Math.hypot(b.vx, b.vy);
      if (b.n === 0) peakCue = Math.max(peakCue, sp);
      else {
        peakObj = Math.max(peakObj, sp);
        if (b.n === apex.n) headPeak = Math.max(headPeak, sp);
        if (b.x < HEAD_STRING - R) crossed.add(b.n);
        if (b.x > W - R - 1.5) foot.add(b.n);
      }
      if (b.x < -2 * R || b.x > W + 2 * R || b.y < -2 * R || b.y > H + 2 * R) escaped++;
    }
    for (; evIdx < sim.events.length; evIdx++) {
      const e = sim.events[evIdx];
      if (e.t === 'cu' && e.a !== 0) rail.add(e.a);
      if (e.t === 'bb' && firstT < 0 && (e.a === 0 || e.b === 0)) firstT = sim.time;
    }
    if (firstT >= 0 && share === 0 && sim.time >= firstT + 0.05) {
      let sum = 0;
      let head = 0;
      for (const b of B) {
        if (!b.on || b.n === 0) continue;
        const sp = Math.hypot(b.vx, b.vy);
        sum += sp;
        if (b.n === apex.n) head = sp;
      }
      share = sum > 0 ? head / sum : 1;
    }
    if (sim.steps % 4 === 0) {
      for (let i = 0; i < B.length; i++) {
        if (!B[i].on) continue;
        for (let j = i + 1; j < B.length; j++) {
          if (!B[j].on) continue;
          const d = Math.hypot(B[i].x - B[j].x, B[i].y - B[j].y);
          if (d < 2 * R) maxPen = Math.max(maxPen, 2 * R - d);
        }
      }
    }
    if (sim.time > 20) break;
  }
  let potted = 0;
  let eight = false;
  let scratch = false;
  for (const b of B) {
    if (b.on) continue;
    if (b.n === 0) scratch = true;
    else {
      potted++;
      if (b.n === 8) eight = true;
    }
  }
  const left = B.filter((b) => b.on && b.n !== 0);
  const mx = left.reduce((s2, b) => s2 + b.x, 0) / Math.max(1, left.length);
  const my = left.reduce((s2, b) => s2 + b.y, 0) / Math.max(1, left.length);
  const sdx = Math.sqrt(left.reduce((s2, b) => s2 + (b.x - mx) ** 2, 0) / Math.max(1, left.length));
  const sdy = Math.sqrt(left.reduce((s2, b) => s2 + (b.y - my) ** 2, 0) / Math.max(1, left.length));
  let overlaps = 0;
  const on = B.filter((b: Ball) => b.on);
  for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) if (Math.hypot(on[i].x - on[j].x, on[i].y - on[j].y) < 2 * R - 0.05) overlaps++;
  return {
    potted,
    scratch,
    eight,
    railBalls: rail.size,
    crossedHead: crossed.size,
    reachedFoot: foot.size,
    cue: { x: B[0].x, y: B[0].y },
    peakCue,
    peakObj,
    headBallPeak: headPeak,
    headShare: share,
    sdx,
    sdy,
    time: sim.time,
    steps: sim.steps,
    overlaps,
    timedOut: sim.timedOut,
    escaped,
    maxPen,
    cuePocket: ((sim.events.find((e) => e.t === 'pk' && e.a === 0) as { p?: number } | undefined)?.p) ?? -1,
  };
}

export interface BreakAgg {
  name: string;
  n: number;
  potDist: number[];
  meanPot: number;
  scratch: number;
  eight: number;
  legal: number;
  meanRail: number;
  meanCrossed: number;
  pCrossed: number;
  meanFoot: number;
  pFoot: number;
  cueX: number;
  cueY: number;
  cueHead: number;
  /** share of non-scratch breaks whose cue ball ends in the head / middle / foot third (x < W/3, < 2W/3, rest) */
  thirds: number[];
  peakObj: number;
  peakCue: number;
  headPeak: number;
  headShare: number;
  sdx: number;
  sdy: number;
  time: number;
  overlaps: number;
  timedOut: number;
  escaped: number;
  maxPen: number;
}

export function aggregate(s: BreakSetting, n: number, seed0 = 1): BreakAgg {
  const a: BreakAgg = { name: s.name, n, potDist: [0, 0, 0, 0, 0, 0, 0, 0], meanPot: 0, scratch: 0, eight: 0, legal: 0, meanRail: 0, meanCrossed: 0, pCrossed: 0, meanFoot: 0, pFoot: 0, cueX: 0, cueY: 0, cueHead: 0, thirds: [0, 0, 0], peakObj: 0, peakCue: 0, headPeak: 0, headShare: 0, sdx: 0, sdy: 0, time: 0, overlaps: 0, timedOut: 0, escaped: 0, maxPen: 0 };
  for (let i = 0; i < n; i++) {
    const r = playBreak(seed0 + i, s);
    a.potDist[Math.min(7, r.potted)]++;
    a.meanPot += r.potted;
    if (r.scratch) a.scratch++;
    if (r.eight) a.eight++;
    if ((r.potted > 0 || r.railBalls >= 4) && !r.scratch) a.legal++;
    a.meanRail += r.railBalls;
    a.meanCrossed += r.crossedHead;
    if (r.crossedHead > 0) a.pCrossed++;
    a.meanFoot += r.reachedFoot;
    if (r.reachedFoot > 0) a.pFoot++;
    if (!r.scratch) {
      a.cueX += r.cue.x;
      a.cueY += r.cue.y;
      if (r.cue.x < W / 2) a.cueHead++;
      a.thirds[r.cue.x < W / 3 ? 0 : r.cue.x < (2 * W) / 3 ? 1 : 2]++;
    }
    a.peakObj += r.peakObj;
    a.peakCue += r.peakCue;
    a.headPeak += r.headBallPeak;
    a.headShare += r.headShare;
    a.sdx += r.sdx;
    a.sdy += r.sdy;
    a.time += r.time;
    a.overlaps += r.overlaps;
    if (r.timedOut) a.timedOut++;
    a.escaped += r.escaped;
    a.maxPen = Math.max(a.maxPen, r.maxPen);
  }
  const live = n - a.scratch;
  for (const k of ['meanPot', 'meanRail', 'meanCrossed', 'meanFoot', 'peakObj', 'peakCue', 'headPeak', 'headShare', 'sdx', 'sdy', 'time'] as const) a[k] /= n;
  a.cueX /= Math.max(1, live);
  a.cueY /= Math.max(1, live);
  a.cueHead /= Math.max(1, live);
  a.thirds = a.thirds.map((v) => v / Math.max(1, live));
  return a;
}

export function printAgg(a: BreakAgg): void {
  const pct = (v: number) => `${((100 * v) / a.n).toFixed(1)}%`;
  console.log(
    `${a.name.padEnd(16)} pots mean ${a.meanPot.toFixed(2)} dist[0..7+] ${a.potDist.join('/')}  scratch ${pct(a.scratch)}  8-ball ${pct(a.eight)}  legal ${pct(a.legal)}\n` +
      `${''.padEnd(16)} rails/ball-count ${a.meanRail.toFixed(1)}  crossed head ${a.meanCrossed.toFixed(1)} (any ${pct(a.pCrossed)})  reach foot ${a.meanFoot.toFixed(1)} (any ${pct(a.pFoot)})  cue end (${a.cueX.toFixed(0)},${a.cueY.toFixed(0)}) in head half ${(100 * a.cueHead).toFixed(0)}%  thirds H/M/F ${a.thirds.map((v) => (100 * v).toFixed(0)).join('/')}\n` +
      `${''.padEnd(16)} peak speed cue ${a.peakCue.toFixed(0)} obj ${a.peakObj.toFixed(0)} head ball ${a.headPeak.toFixed(0)} share ${a.headShare.toFixed(2)}  spread sd ${a.sdx.toFixed(0)}x${a.sdy.toFixed(0)}  time ${a.time.toFixed(1)}s  overlaps ${a.overlaps} maxPen ${a.maxPen.toFixed(2)} escaped ${a.escaped} timedOut ${a.timedOut}`,
  );
}

export function sweep(n: number): BreakAgg[] {
  return SETTINGS.map((s) => aggregate(s, n));
}

export function costPerSimSecond(n = 60): { msPerSimSec: number; simSeconds: number } {
  let sim = 0;
  const t0 = performance.now();
  for (let i = 0; i < n; i++) sim += playBreak(500 + i, SETTINGS[4]).time;
  const ms = performance.now() - t0;
  return { msPerSimSec: ms / sim, simSeconds: sim / n };
}

void cloneBalls;
