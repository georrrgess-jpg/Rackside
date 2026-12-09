/**
 * Hit audit (V17): does what the aim guide draws match what the simulator does?
 *
 *   npx vite-node scripts/hit-audit.ts [layouts=3000] [seed=1]   (library: scripts/hit-audit-lib.ts)
 *
 * For thousands of seeded random layouts and aims (biased towards thin cuts and grazes) it compares the guide's
 * first contact (which ball, object-ball direction, rail or ball) with the first contact the real simulator
 * produces, stepping the simulator exactly like the game does (fixed 1/120 s steps pulled from a frame accumulator)
 * at 60 Hz, 30 Hz and a jittery 8-100 ms frame rate. It reports the disagreement rate, the worst cases and the
 * disagreement rate by distance from the graze threshold. Also exported for tests/v17-hits.test.ts.
 */
import { Ball, Sim, applyStrike, cloneBalls, makeBall, newSim, rack, step, strikeVec } from '../src/core/physics';
import { guideGeometry } from '../src/core/geometry';
import { PHY } from '../src/core/table';
import { mulberry32, mixSeed, Rng } from '../src/core/rng';

const { R, W, H } = PHY;

export interface AuditCase {
  balls: Ball[];
  ang: number;
  pow: number;
  a: number;
  b: number;
  /** signed gap (units) between the aim line and the nearest ball ahead of the cue ball: <0 touches, >0 misses */
  margin: number;
}

export type Contact =
  | { t: 'ball'; ball: number; dir: number; compound: boolean; speed: number; also: number[] }
  | { t: 'wall'; jaw: boolean; along: number; x0: number; y0: number; reach: number }
  | { t: 'pocket' }
  | { t: 'none' };

export function layout(rng: Rng, kind: number): Ball[] {
  const B: Ball[] = [];
  for (let n = 0; n < 16; n++) B.push(Object.assign(makeBall(n, -100, -100), { on: false }));
  const free = (x: number, y: number, upTo: number, gap: number) => {
    for (let n = 0; n < upTo; n++) if (B[n].on && Math.hypot(B[n].x - x, B[n].y - y) < 2 * R + gap) return false;
    return true;
  };
  if (kind === 0) {
    // a racked cluster with a random cue spot
    const rk = rack(1 + Math.floor(rng.next() * 100000));
    for (const b of rk) B[b.n] = b;
    for (let t = 0; t < 200; t++) {
      const x = R + rng.next() * (W - 2 * R);
      const y = R + rng.next() * (H - 2 * R);
      if (free(x, y, 16, 1) || t === 199) {
        B[0].x = x;
        B[0].y = y;
        if (free(x, y, 16, 1)) break;
      }
    }
    return B;
  }
  const cnt = 1 + Math.floor(rng.next() * 15);
  for (let n = 0; n < cnt + 1; n++) {
    for (let t = 0; t < 300; t++) {
      const x = R + rng.next() * (W - 2 * R);
      const y = R + rng.next() * (H - 2 * R);
      if (free(x, y, n, 0.5)) {
        B[n].x = x;
        B[n].y = y;
        B[n].on = true;
        break;
      }
    }
  }
  return B;
}

/** nearest forward passing distance minus 2R over all balls that the aim ray passes within 3R of */
function nearestMargin(B: Ball[], ang: number): number {
  const c = B[0];
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  let best = 1e9;
  for (const b of B) {
    if (!b.on || b.n === 0) continue;
    const fx = b.x - c.x;
    const fy = b.y - c.y;
    const along = fx * dx + fy * dy;
    if (along <= 0) continue;
    const perp = Math.abs(fx * dy - fy * dx);
    const m = perp - 2 * R;
    if (Math.abs(m) < Math.abs(best)) best = m;
  }
  return best;
}

export function makeCases(n: number, seed: number): AuditCase[] {
  const rng = mulberry32(mixSeed(seed, 9001));
  const out: AuditCase[] = [];
  while (out.length < n) {
    const B = layout(rng, rng.next() < 0.2 ? 0 : 1);
    const c = B[0];
    // the cue ball must start clear of every ball (a shooter never starts inside a ball)
    if (B.some((b) => b.on && b.n !== 0 && Math.hypot(b.x - c.x, b.y - c.y) < 2 * R + 0.5)) continue;
    const others = B.filter((b) => b.on && b.n !== 0 && Math.hypot(b.x - c.x, b.y - c.y) > 2 * R + 2 && Math.hypot(b.x - c.x, b.y - c.y) < 780);
    if (!others.length || !c.on) continue;
    const tgt = others[Math.floor(rng.next() * others.length)];
    const d = Math.hypot(tgt.x - c.x, tgt.y - c.y);
    const r = rng.next();
    // lateral offset of the aim line from the target centre (units): uniform cut, thin cut, or right at the graze
    let p: number;
    if (r < 0.3) p = rng.next() * 2 * R;
    else if (r < 0.65) p = (1.6 + rng.next() * 0.4) * R * (rng.next() < 0.5 ? 1 : 1) + rng.next() * 4;
    else if (r < 0.85) p = 2 * R + (rng.next() - 0.5) * 0.6;
    else p = 2 * R + (rng.next() - 0.5) * 0.02;
    if (p > d - 1) continue;
    const ang = Math.atan2(tgt.y - c.y, tgt.x - c.x) + (rng.next() < 0.5 ? -1 : 1) * Math.asin(Math.min(1, p / d));
    const spin = rng.next() < 0.5;
    out.push({
      balls: B,
      ang,
      pow: 0.5 + rng.next() * 0.5,
      a: spin ? rng.next() * 2 - 1 : 0,
      b: spin ? rng.next() * 2 - 1 : 0,
      margin: nearestMargin(B, ang),
    });
  }
  return out;
}

/** frame time sources: what the game's frame loop would hand the accumulator */
export type FrameSrc = (i: number) => number;
export const HZ60: FrameSrc = () => 1 / 60;
export const HZ30: FrameSrc = () => 1 / 30;
export function jitter(seed: number): FrameSrc {
  const rng = mulberry32(seed);
  return () => 0.008 + rng.next() * 0.092;
}

export interface Played {
  first: Contact;
  /** hash of the whole finished shot (positions, spin, events) for determinism checks */
  hash: string;
  sim: Sim;
}

/** Play a shot the way MatchController.frame does (accumulator of fixed steps), recording the first contact. */
export function play(c: AuditCase, src: FrameSrc, full = true): Played {
  const B = cloneBalls(c.balls);
  applyStrike(B, strikeVec({ ang: c.ang, pow: c.pow, a: c.a, b: c.b }));
  const sim = newSim(B);
  const cue = B[0];
  let first: Contact | null = null;
  let acc = 0;
  let evIdx = 0;
  let frame = 0;
  let going = true;
  while (going) {
    acc += Math.min(0.1, src(frame++));
    let n = 0;
    while (acc >= PHY.DT && n < 28 && going) {
      const x0 = cue.x;
      const y0 = cue.y;
      const vx0 = cue.vx;
      const vy0 = cue.vy;
      const t0 = sim.time;
      const nEv0 = sim.events.length;
      const moving = step(sim);
      acc -= PHY.DT;
      n++;
      for (; evIdx < sim.events.length; evIdx++) {
        const e = sim.events[evIdx];
        if (first) continue;
        if (e.t === 'bb' && (e.a === 0 || e.b === 0)) {
          const o = e.a === 0 ? e.b : e.a;
          const ob = B[o];
          // more than the one contact in this step: the object ball's velocity may already be a later result
          // balls the cue met in the same contact window (a frozen pair is struck as one round, any may be listed first)
          const also: number[] = [];
          for (const f of sim.events.slice(nEv0)) if (f.t === 'bb' && (f.a === 0 || f.b === 0)) also.push(f.a === 0 ? f.b : f.a);
          first = { t: 'ball', ball: o, dir: Math.atan2(ob.vy, ob.vx), compound: sim.events.length - nEv0 > 1, speed: e.s, also };
        } else if (e.t === 'cu' && e.a === 0) {
          // along-rail coordinate where the straight path met the rail (pre-step ray)
          const jaw = e.j;
          let along = 0;
          if (!jaw) {
            if (e.w <= 1) {
              const wy = e.w === 0 ? R : H - R;
              along = vy0 !== 0 ? x0 + vx0 * ((wy - y0) / vy0) : x0;
            } else {
              const wx = e.w === 2 ? R : W - R;
              along = vx0 !== 0 ? y0 + vy0 * ((wx - x0) / vx0) : y0;
            }
          }
          first = { t: 'wall', jaw, along, x0, y0, reach: Math.hypot(vx0, vy0) * PHY.DT };
          void t0;
        } else if (e.t === 'pk' && e.a === 0) first = { t: 'pocket' };
      }
      if (!moving) going = false;
      else if (!full && first) going = false;
      else if (sim.time > 12) going = false;
    }
    if (n >= 28) acc = Math.min(acc, PHY.DT);
  }
  if (!first) first = { t: 'none' };
  const hash = full ? B.map((b) => `${b.x.toFixed(6)},${b.y.toFixed(6)},${b.on ? 1 : 0}`).join(';') + `|${sim.events.length}|${sim.time.toFixed(6)}` : '';
  return { first, hash, sim };
}

export type Verdict = 'ok' | 'missed-ball' | 'phantom-hit' | 'wrong-ball' | 'direction' | 'rail-mismatch';

export interface Judged {
  verdict: Verdict;
  /** angle error (degrees) of the object-ball line when both agree on the ball */
  dirErr: number;
  guide: string;
  sim: string;
}

const deg = (r: number) => (r * 180) / Math.PI;
function angDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export const DIR_TOL = 0.05; // degrees: object-ball line vs the guide's line
export const RAIL_TOL = 1.5; // units along the rail

export function judge(c: AuditCase, first: Contact): Judged {
  const g = guideGeometry(c.balls, c.ang, c.b);
  const gs = g.hit.kind === 'ball' ? `ball ${g.hit.ball}` : g.hit.kind;
  const ss = first.t === 'ball' ? `ball ${first.ball}` : first.t === 'wall' ? (first.jaw ? 'jaw' : 'rail') : first.t;
  let verdict: Verdict = 'ok';
  let dirErr = 0;
  if (g.hit.kind === 'ball') {
    if (first.t !== 'ball') verdict = 'missed-ball';
    else if (first.ball !== g.hit.ball && !(first.compound && first.also.includes(g.hit.ball))) verdict = 'wrong-ball';
    else if (first.ball !== g.hit.ball) dirErr = 0;
    else {
      dirErr = first.compound || first.speed < 10 || (Math.abs(first.dir) === 0) ? 0 : Math.abs(deg(angDiff(first.dir, Math.atan2(g.oy, g.ox))));
      if (dirErr > DIR_TOL) verdict = 'direction';
    }
  } else if (g.hit.kind === 'rail') {
    // a jaw has a diagonal normal; a straight cushion an axis-aligned one
    const diag = Math.abs(g.hit.nx) > 1e-9 && Math.abs(g.hit.ny) > 1e-9;
    if (first.t === 'ball') verdict = 'phantom-hit';
    else if (first.t === 'wall' && !first.jaw && !diag) {
      const al = g.hit.nx !== 0 ? g.hit.y : g.hit.x;
      if (Math.abs(first.along - al) > RAIL_TOL) verdict = 'rail-mismatch';
    } else if (first.t === 'wall' && diag) {
      // a jaw or a rounded cushion end: the guide's contact point must lie on the path the ball travelled in that step
      const ux = Math.cos(c.ang);
      const uy = Math.sin(c.ang);
      const s = (g.hit.x - first.x0) * ux + (g.hit.y - first.y0) * uy;
      if (s < -0.5 || s > first.reach + 0.5) verdict = 'rail-mismatch';
    } else verdict = 'rail-mismatch';
  } else if (g.hit.kind === 'pocket') {
    if (first.t === 'ball') verdict = 'phantom-hit';
    else if (first.t === 'wall') verdict = 'rail-mismatch';
  } else if (first.t === 'ball') verdict = 'phantom-hit';
  return { verdict, dirErr, guide: gs, sim: ss };
}

export interface AuditReport {
  cases: number;
  /** disagreement counts per frame source and verdict */
  rates: Record<string, Record<string, number>>;
  /** do all frame sources give the same shot (hash)? */
  frameDivergent: number;
  worst: { verdict: Verdict; margin: number; dirErr: number; guide: string; sim: string; ang: number; pow: number; a: number; b: number }[];
  byMargin: { lo: number; hi: number; n: number; bad: number }[];
  guideBallCases: number;
  maxDirErr: number;
}

const BUCKETS = [-1e9, -2, -0.5, -0.1, -0.02, 0, 0.02, 0.1, 0.5, 2, 1e9];

export function audit(cases: AuditCase[], opts: { sources?: Record<string, FrameSrc>; keepWorst?: number } = {}): AuditReport {
  const sources = opts.sources ?? { '60Hz': HZ60, '30Hz': HZ30, jitter: jitter(5) };
  const names = Object.keys(sources);
  const rep: AuditReport = { cases: cases.length, rates: {}, frameDivergent: 0, worst: [], byMargin: [], guideBallCases: 0, maxDirErr: 0 };
  for (const nm of names) rep.rates[nm] = {};
  for (let i = 0; i < BUCKETS.length - 1; i++) rep.byMargin.push({ lo: BUCKETS[i], hi: BUCKETS[i + 1], n: 0, bad: 0 });
  for (const c of cases) {
    let h0 = '';
    let bad0 = false;
    names.forEach((nm, k) => {
      const pl = play(c, sources[nm], k === 0 || true);
      if (k === 0) h0 = pl.hash;
      else if (pl.hash !== h0) rep.frameDivergent++;
      const j = judge(c, pl.first);
      const r = rep.rates[nm];
      r[j.verdict] = (r[j.verdict] ?? 0) + 1;
      if (k === 0) {
        if (j.guide.startsWith('ball')) {
          rep.guideBallCases++;
          if (j.verdict === 'ok' || j.verdict === 'direction') rep.maxDirErr = Math.max(rep.maxDirErr, j.dirErr);
        }
        bad0 = j.verdict !== 'ok';
        const bk = rep.byMargin.find((x) => c.margin >= x.lo && c.margin < x.hi);
        if (bk) {
          bk.n++;
          if (bad0) bk.bad++;
        }
        if (bad0) rep.worst.push({ verdict: j.verdict, margin: c.margin, dirErr: j.dirErr, guide: j.guide, sim: j.sim, ang: c.ang, pow: c.pow, a: c.a, b: c.b });
      }
    });
  }
  rep.worst.sort((a, b) => Math.abs(a.margin) - Math.abs(b.margin));
  rep.worst = rep.worst.slice(0, opts.keepWorst ?? 8);
  return rep;
}

export function printReport(rep: AuditReport): void {
  console.log(`cases ${rep.cases}, guide shows a ball hit in ${rep.guideBallCases}`);
  for (const [nm, r] of Object.entries(rep.rates)) {
    const bad = Object.entries(r).filter(([k]) => k !== 'ok');
    const nb = bad.reduce((s, [, v]) => s + v, 0);
    console.log(`  ${nm.padEnd(7)} ok ${r.ok ?? 0}  disagree ${nb} (${((100 * nb) / rep.cases).toFixed(3)}%)  ${bad.map(([k, v]) => `${k}:${v}`).join(' ')}`);
  }
  console.log(`  frame-rate divergence (different final state across rates): ${rep.frameDivergent}`);
  console.log(`  max object-line error when contact agrees: ${rep.maxDirErr.toFixed(4)} deg`);
  console.log('  disagreement by margin (aim-line gap to nearest ball minus 2R, units):');
  for (const m of rep.byMargin) console.log(`    [${m.lo < -1e8 ? '-inf' : m.lo}, ${m.hi > 1e8 ? 'inf' : m.hi}) n=${m.n} bad=${m.bad}`);
  console.log('  worst (closest to graze):');
  for (const w of rep.worst) console.log(`    ${w.verdict} margin=${w.margin.toFixed(4)} guide=${w.guide} sim=${w.sim} dirErr=${w.dirErr.toFixed(3)} ang=${w.ang.toFixed(5)} pow=${w.pow.toFixed(2)} a=${w.a.toFixed(2)} b=${w.b.toFixed(2)}`);
}

