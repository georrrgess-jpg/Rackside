/**
 * "Green means it goes in": the pot indicator is decided by the real simulator, not by geometry.
 *
 * For the current table and stroke, the shot is simulated on private copies of the balls, and the
 * pocket lights only if the first ball the cue ball hits drops in the same pocket, without a
 * scratch, in every variation:
 *   - soft (0.28) and very firm (0.92) power, because a pull-strip stroke's power is not known in advance
 *   - the aim nudged by -0.004 and +0.004 rad (about one fine-aim tap) at medium and firm power
 *   - the player's current spin
 * Nothing here touches live balls, rules or results.
 */
import { Ball, Strike, Sim, cloneBalls, applyStrike, strikeVec, newSim, step, SimEvent } from '../core/physics';

const SIM_CAP_T = 7; // seconds of simulated time; plenty for a pot to resolve

function variantsOf(strike: Strike): Strike[] {
  // the most likely to fail first, so a miss is found after one or two short sims
  return [
    { ...strike, ang: strike.ang - 0.004, pow: 0.88 },
    { ...strike, ang: strike.ang + 0.004, pow: 0.88 },
    { ...strike, pow: 0.28 },
    { ...strike, pow: 0.92 },
    { ...strike, ang: strike.ang - 0.004, pow: 0.55 },
    { ...strike, ang: strike.ang + 0.004, pow: 0.55 },
  ];
}

/** Pocket index the shot pots the first-hit ball into in every variation, or -1. Synchronous: up to six short sims. */
export function predictPot(balls: Ball[], strike: Strike): number {
  let pocket = -2;
  let ball = -1;
  for (const v of variantsOf(strike)) {
    const r = simulateFirstPot(balls, v);
    if (r.pocket < 0) return -1;
    if (pocket === -2) {
      pocket = r.pocket;
      ball = r.ball;
    } else if (r.pocket !== pocket || r.ball !== ball) return -1;
  }
  return pocket < 0 ? -1 : pocket;
}

/** One variation in progress: the sim can be stepped in slices across frames. */
interface Run {
  sim: Sim;
  first: number;
  pocket: number;
  k: number;
  done: boolean;
  scratch: boolean;
}

function startRun(balls: Ball[], s: Strike): Run {
  const B = cloneBalls(balls);
  applyStrike(B, strikeVec(s));
  return { sim: newSim(B), first: -1, pocket: -1, k: 0, done: false, scratch: false };
}

/** Steps a run until it resolves or `deadline` (performance.now ms) passes. Returns true when resolved. */
function advance(r: Run, deadline: number): boolean {
  const sim = r.sim;
  let n = 0;
  while (!r.done) {
    if (sim.time >= SIM_CAP_T) {
      r.done = true;
      break;
    }
    const moving = step(sim);
    for (; r.k < sim.events.length; r.k++) {
      const e = sim.events[r.k] as SimEvent;
      if (e.t === 'bb' && r.first < 0 && (e.a === 0 || e.b === 0)) r.first = e.a === 0 ? e.b : e.a;
      if (e.t === 'pk') {
        if (e.a === 0) {
          r.scratch = true; // scratch
          r.done = true;
        } else if (e.a === r.first && r.pocket < 0) r.pocket = e.p;
      }
    }
    if (r.done || !moving) break;
    // once the object ball is down, only a later scratch could spoil it: keep watching the cue ball briefly
    if (r.pocket >= 0 && sim.time > 2.2) break;
    // nothing contacted yet, or the first ball has had ample time and stayed up: stop early
    if ((r.first < 0 && sim.time > 1.6) || (r.first >= 0 && r.pocket < 0 && sim.time > 4)) break;
    // check the clock every few steps (performance.now is not free)
    if (++n % 24 === 0 && performance.now() > deadline) return false;
  }
  r.done = true;
  return true;
}

function simulateFirstPot(balls: Ball[], s: Strike): { pocket: number; ball: number } {
  const r = startRun(balls, s);
  advance(r, Infinity);
  return r.scratch ? { pocket: -1, ball: -1 } : { pocket: r.pocket, ball: r.first };
}

/** Cheap numeric key for the aim + table: any change restarts the check. */
function keyOf(balls: Ball[], s: Strike): number {
  let h = 2166136261 >>> 0;
  const mix = (v: number) => {
    h = Math.imul(h ^ (v | 0), 16777619) >>> 0;
  };
  mix(Math.round(s.ang * 10000));
  mix(Math.round(s.a * 100));
  mix(Math.round(s.b * 100));
  for (const b of balls) {
    if (b.on) {
      mix(Math.round(b.x * 10));
      mix(Math.round(b.y * 10));
    } else mix(-7);
  }
  return h;
}

/**
 * Incremental wrapper for the render loop. Call every frame with the current table and stroke.
 * Work is time-sliced: each call spends at most `budgetMs` of real time stepping the current
 * variation and resumes where it stopped on the next call, so a long roll never costs a frame.
 * It returns -1 until every variation for the current aim has passed. Any change to the aim, spin
 * or table drops the job at once (stale work stops and is never reported), so the glow can lag
 * behind a moving aim but can never show a stale "yes".
 */
export class PotPredictor {
  /** real-time budget per call, in ms */
  budgetMs = 1.5;
  private key = -1;
  private job: { balls: Ball[]; vars: Strike[]; i: number; run: Run | null; pocket: number; ball: number } | null = null;
  private result = -1;

  get(balls: Ball[], strike: Strike): number {
    const k = keyOf(balls, strike);
    if (k !== this.key) {
      this.key = k;
      this.result = -1;
      this.job = { balls: cloneBalls(balls), vars: variantsOf(strike), i: 0, run: null, pocket: -2, ball: -1 };
    }
    const j = this.job;
    if (!j) return this.result;
    const deadline = performance.now() + this.budgetMs;
    while (this.job) {
      j.run ??= startRun(j.balls, j.vars[j.i]);
      if (!advance(j.run, deadline)) break; // out of time: resume next frame
      const r = j.run;
      j.run = null;
      const pocket = r.scratch ? -1 : r.pocket;
      if (pocket < 0 || (j.pocket !== -2 && (pocket !== j.pocket || r.first !== j.ball))) {
        this.result = -1;
        this.job = null;
      } else {
        j.pocket = pocket;
        j.ball = r.first;
        if (++j.i >= j.vars.length) {
          this.result = j.pocket;
          this.job = null;
        }
      }
      if (performance.now() > deadline) break;
    }
    return this.result;
  }

  /** true while a check for the current aim is still running */
  get busy(): boolean {
    return this.job !== null;
  }

  reset(): void {
    this.key = -1;
    this.result = -1;
    this.job = null;
  }
}
