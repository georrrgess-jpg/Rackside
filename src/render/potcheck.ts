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
import { Ball, Strike, cloneBalls, applyStrike, strikeVec, newSim, step, SimEvent } from '../core/physics';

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

function simulateFirstPot(balls: Ball[], s: Strike): { pocket: number; ball: number } {
  const B = cloneBalls(balls);
  applyStrike(B, strikeVec(s));
  const sim = newSim(B);
  let first = -1;
  let pocket = -1;
  let k = 0;
  while (sim.time < SIM_CAP_T) {
    const moving = step(sim);
    for (; k < sim.events.length; k++) {
      const e = sim.events[k] as SimEvent;
      if (e.t === 'bb' && first < 0 && (e.a === 0 || e.b === 0)) first = e.a === 0 ? e.b : e.a;
      if (e.t === 'pk') {
        if (e.a === 0) return { pocket: -1, ball: -1 }; // scratch
        if (e.a === first && pocket < 0) pocket = e.p;
      }
    }
    if (!moving) break;
    // once the object ball is down, only a later scratch could spoil it: keep watching the cue ball briefly
    if (pocket >= 0 && sim.time > 2.2) break;
    // nothing contacted yet, or the first ball has had ample time and stayed up: stop early
    if ((first < 0 && sim.time > 1.6) || (first >= 0 && pocket < 0 && sim.time > 4)) break;
  }
  return { pocket, ball: first };
}

/**
 * Incremental wrapper for the render loop. Call every frame with the current table and stroke:
 * it runs at most one short simulation per call, so it never costs a frame, and it returns -1 until
 * every variation for the current aim has passed. A changed aim restarts the check, so the glow can
 * lag behind a moving aim (about 0.1 s) but can never show a stale "yes".
 */
export class PotPredictor {
  private key = '';
  private job: { strike: Strike; balls: Ball[]; vars: Strike[]; i: number; pocket: number; ball: number } | null = null;
  private result = -1;

  get(balls: Ball[], strike: Strike): number {
    let k = `${strike.ang.toFixed(4)}|${strike.a.toFixed(2)}|${strike.b.toFixed(2)}`;
    for (const b of balls) k += b.on ? `|${b.x.toFixed(1)},${b.y.toFixed(1)}` : '|-';
    if (k !== this.key) {
      this.key = k;
      this.result = -1;
      this.job = { strike: { ...strike }, balls: cloneBalls(balls), vars: variantsOf(strike), i: 0, pocket: -2, ball: -1 };
    }
    const j = this.job;
    if (j) {
      const r = simulateFirstPot(j.balls, j.vars[j.i]);
      if (r.pocket < 0 || (j.pocket !== -2 && (r.pocket !== j.pocket || r.ball !== j.ball))) {
        this.result = -1;
        this.job = null;
      } else {
        j.pocket = r.pocket;
        j.ball = r.ball;
        if (++j.i >= j.vars.length) {
          this.result = j.pocket;
          this.job = null;
        }
      }
    }
    return this.result;
  }

  reset(): void {
    this.key = '';
    this.result = -1;
    this.job = null;
  }
}
