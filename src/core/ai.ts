import { Ball, cloneBalls, applyStrike, strikeVec, run, canPlace, Strike } from './physics';
import { PHY, POCKETS, FOOT_SPOT, HEAD_STRING } from './table';
import { RulesState, Side, ShotCall, judge, legalTargets, onEight } from './rules';
import { pathClear, castCue } from './geometry';
import { mulberry32, gauss, Rng } from './rng';

const { R, W, H } = PHY;

/** Rival behaviour profile. Physics and rules are identical for everyone. */
export interface AiProfile {
  /** aim error: std of the cue angle in degrees */
  aim: number;
  /** relative power error std */
  psig: number;
  /** break aim error, degrees */
  brk: number;
  /** look-ahead candidates simulated (3-8) */
  look: number;
  /** weight of the next shot when scoring position */
  pos: number;
  /** play a safety when the best pot chance is below this */
  safe: number;
  /** random safety tries */
  sTry: number;
  /** multiplier on bank scores */
  bank: number;
  /** uses side spin for position */
  spin: boolean;
  /** power scale (>1 hits too hard, <1 soft) */
  power: number;
  /** 0..1 dislike of thin cuts (scales chance down as the cut gets thinner) */
  thin?: number;
  /** looks for two-ball combinations */
  combo?: boolean;
}

export interface Candidate {
  target: number;
  pocket: number;
  ang: number;
  pow: number;
  chance: number;
  bank: boolean;
  cut: number;
  /** combination: the ball meant to drop */
  combo?: number;
}

export interface Decision {
  strike: Strike;
  call: ShotCall;
  place: { x: number; y: number } | null;
  kind: 'pot' | 'bank' | 'safety' | 'kick' | 'break' | 'fallback';
  /** noiseless intended strike (diagnostics and tests) */
  intended: Strike;
  sims: number;
}

const SQRT2 = Math.SQRT2;

function erf(x: number): number {
  const s = Math.sign(x);
  x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}

function potChance(dcg: number, dob: number, cosCut: number, slack: number, sigDeg: number): number {
  const sig = Math.max(0.01, sigDeg) * (Math.PI / 180);
  const phi = Math.atan(slack / Math.max(1, dob));
  const theta = Math.acos(Math.max(-1, Math.min(1, cosCut)));
  const x = 2 * R * Math.abs(Math.sin(theta + phi) - Math.sin(theta));
  const x2 = 2 * R * Math.abs(Math.sin(theta) - Math.sin(Math.max(0, theta - phi)));
  const tol = Math.min(x, x2 > 0 ? x2 : x) / Math.max(1, dcg);
  return Math.max(0, Math.min(0.99, erf(tol / (sig * SQRT2))));
}

export function estimatePower(dcg: number, dob: number, cosCut: number, scale = 1): number {
  const vo = Math.sqrt(2 * 150 * (dob + 70));
  const vc = vo / (0.975 * Math.max(0.2, cosCut));
  const v0 = Math.sqrt(vc * vc + 2 * 320 * dcg) * 1.12 * scale;
  return Math.max(0.08, Math.min(1, (v0 - PHY.MINV) / (PHY.MAXV - PHY.MINV)));
}

/** Direct pots and one-rail banks for every legal target and pocket. */
export function candidates(balls: Ball[], state: RulesState, side: Side, prof: AiProfile, banks = true): Candidate[] {
  const c = balls[0];
  const out: Candidate[] = [];
  const targets = legalTargets(state, balls, side);
  for (const t of targets) {
    const ob = balls[t];
    for (let p = 0; p < POCKETS.length; p++) {
      const P = POCKETS[p];
      direct(ob, P, p);
      if (banks && prof.bank > 0.2) bank(ob, P, p);
    }
  }
  function direct(ob: Ball, P: (typeof POCKETS)[number], p: number) {
    const ax = P.ax;
    const ay = P.ay;
    let ux = ax - ob.x;
    let uy = ay - ob.y;
    const dob = Math.hypot(ux, uy);
    if (dob < 1) return;
    ux /= dob;
    uy /= dob;
    if (!P.corner && Math.abs(uy) < 0.42) return; // side pockets refuse shallow approaches
    const gx = ob.x - ux * 2 * R;
    const gy = ob.y - uy * 2 * R;
    let vx = gx - c.x;
    let vy = gy - c.y;
    const dcg = Math.hypot(vx, vy);
    if (dcg < 1) return;
    vx /= dcg;
    vy /= dcg;
    const cosCut = vx * ux + vy * uy;
    if (cosCut < 0.17) return;
    if (!pathClear(balls, ob.x, ob.y, ax, ay, [ob.n, 0])) return;
    if (!pathClear(balls, c.x, c.y, gx, gy, [0, ob.n])) return;
    const hit = castCue(balls, c.x, c.y, vx, vy);
    if (hit.kind !== 'ball' || hit.ball !== ob.n) return;
    const slack = P.corner ? 9 : 7;
    const chance = potChance(dcg, dob, cosCut, slack, prof.aim);
    const thinK = prof.thin ? 1 - prof.thin * (1 - cosCut) : 1;
    out.push({ target: ob.n, pocket: p, ang: Math.atan2(vy, vx), pow: estimatePower(dcg, dob, cosCut, prof.power), chance: chance * thinK, bank: false, cut: cosCut });
  }
  // two-ball combinations: hit a legal ball into another ball that drops
  if (prof.combo) {
    const own = state.open ? null : state.groups[side];
    for (const t of targets) {
      const tb = balls[t];
      for (const o of balls) {
        if (!o.on || o.n === 0 || o.n === t || o.n === 8) continue;
        if (own && ((own === 'solid' && o.n > 8) || (own === 'stripe' && o.n < 8))) continue;
        if (Math.hypot(o.x - tb.x, o.y - tb.y) > 260) continue;
        for (let p = 0; p < POCKETS.length; p++) {
          const P = POCKETS[p];
          let ux = P.ax - o.x;
          let uy = P.ay - o.y;
          const dop = Math.hypot(ux, uy);
          ux /= dop;
          uy /= dop;
          if (!P.corner && Math.abs(uy) < 0.42) continue;
          const g1x = o.x - ux * 2 * R;
          const g1y = o.y - uy * 2 * R;
          let tx = g1x - tb.x;
          let ty = g1y - tb.y;
          const dt = Math.hypot(tx, ty);
          if (dt < 1) continue;
          tx /= dt;
          ty /= dt;
          const cos2 = tx * ux + ty * uy;
          if (cos2 < 0.8) continue;
          const g0x = tb.x - tx * 2 * R;
          const g0y = tb.y - ty * 2 * R;
          let vx = g0x - c.x;
          let vy = g0y - c.y;
          const dcg = Math.hypot(vx, vy);
          if (dcg < 1) continue;
          vx /= dcg;
          vy /= dcg;
          const cos1 = vx * tx + vy * ty;
          if (cos1 < 0.5) continue;
          if (!pathClear(balls, o.x, o.y, P.ax, P.ay, [o.n, 0, t])) continue;
          if (!pathClear(balls, tb.x, tb.y, g1x, g1y, [t, o.n, 0])) continue;
          if (!pathClear(balls, c.x, c.y, g0x, g0y, [0, t])) continue;
          const hit = castCue(balls, c.x, c.y, vx, vy);
          if (hit.kind !== 'ball' || hit.ball !== t) continue;
          const chance = potChance(dcg, dt + dop, cos1, P.corner ? 9 : 7, prof.aim * 1.6) * cos2 * 0.8;
          out.push({ target: t, pocket: p, ang: Math.atan2(vy, vx), pow: estimatePower(dcg, dt + dop + 60, cos1, prof.power), chance, bank: false, cut: cos1, combo: o.n });
        }
      }
    }
  }
  function bank(ob: Ball, P: (typeof POCKETS)[number], p: number) {
    // mirror the pocket aim point across each rail's ball-centre line
    const mirrors: [number, number, 'x' | 'y', number][] = [
      [P.ax, 2 * R - P.ay, 'y', R],
      [P.ax, 2 * (H - R) - P.ay, 'y', H - R],
      [2 * R - P.ax, P.ay, 'x', R],
      [2 * (W - R) - P.ax, P.ay, 'x', W - R],
    ];
    for (const [mx, my, axis, line] of mirrors) {
      // skip rails the pocket sits on
      if (axis === 'y' && Math.abs(P.ay - line) < 40) continue;
      if (axis === 'x' && Math.abs(P.ax - line) < 40) continue;
      let ux = mx - ob.x;
      let uy = my - ob.y;
      const dtot = Math.hypot(ux, uy);
      if (dtot < 1) continue;
      ux /= dtot;
      uy /= dtot;
      // bounce point on the rail line
      const tb = axis === 'y' ? (line - ob.y) / uy : (line - ob.x) / ux;
      if (!(tb > 0) || tb > dtot) continue;
      const bx = ob.x + ux * tb;
      const by = ob.y + uy * tb;
      if (bx < PHY.CM + 20 || bx > W - PHY.CM - 20 || by < PHY.CM + 20 || by > H - PHY.CM - 20) {
        if (axis === 'y' && (bx < PHY.CM + 20 || bx > W - PHY.CM - 20 || Math.abs(bx - W / 2) < PHY.SM + 10)) continue;
        if (axis === 'x' && (by < PHY.CM + 20 || by > H - PHY.CM - 20)) continue;
      }
      if (axis === 'y' && Math.abs(bx - W / 2) < PHY.SM + 10) continue;
      const gx = ob.x - ux * 2 * R;
      const gy = ob.y - uy * 2 * R;
      let vx = gx - c.x;
      let vy = gy - c.y;
      const dcg = Math.hypot(vx, vy);
      if (dcg < 1) continue;
      vx /= dcg;
      vy /= dcg;
      const cosCut = vx * ux + vy * uy;
      if (cosCut < 0.3) continue;
      if (!pathClear(balls, ob.x, ob.y, bx, by, [ob.n, 0])) continue;
      if (!pathClear(balls, bx, by, P.ax, P.ay, [ob.n, 0])) continue;
      if (!pathClear(balls, c.x, c.y, gx, gy, [0, ob.n])) continue;
      const hit = castCue(balls, c.x, c.y, vx, vy);
      if (hit.kind !== 'ball' || hit.ball !== ob.n) continue;
      const slack = (P.corner ? 9 : 7) / 2;
      const chance = potChance(dcg, dtot * 1.15, cosCut, slack, prof.aim) * prof.bank;
      out.push({ target: ob.n, pocket: p, ang: Math.atan2(vy, vx), pow: estimatePower(dcg, dtot * 1.3, cosCut, prof.power), chance: Math.min(0.95, chance), bank: true, cut: cosCut });
    }
  }
  out.sort((a, b) => b.chance - a.chance || a.target - b.target || a.pocket - b.pocket);
  return out;
}

export function bestChance(balls: Ball[], state: RulesState, side: Side, prof: AiProfile): number {
  const cs = candidates(balls, state, side, prof, false);
  return cs.length ? cs[0].chance : 0;
}

/** Choose a cue ball spot on a 40 unit grid where the next shot is easiest. */
export function* placeCue(balls: Ball[], state: RulesState, side: Side, prof: AiProfile, kitchen: boolean): Generator<void, { x: number; y: number }> {
  let best = { x: HEAD_STRING - 40, y: H / 2 };
  let bestScore = -1;
  let n = 0;
  const xMax = kitchen ? HEAD_STRING : W - R;
  for (let x = R + 8; x <= xMax; x += 40) {
    for (let y = R + 8; y <= H - R; y += 40) {
      if (!canPlace(balls, x, y, kitchen)) continue;
      const B = cloneBalls(balls);
      B[0].on = true;
      B[0].x = x;
      B[0].y = y;
      const cs = candidates(B, state, side, prof, false);
      const score = (cs.length ? cs[0].chance : 0) + (cs.length > 1 ? cs[1].chance * 0.15 : 0) - Math.abs(y - H / 2) * 0.00005;
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
      if (++n % 12 === 0) yield;
    }
  }
  if (bestScore < 0) {
    // nothing legal on the grid: fall back to any free spot
    for (let x = R + 2; x <= xMax; x += 6)
      for (let y = R + 2; y <= H - R; y += 6) if (canPlace(balls, x, y, kitchen)) return { x, y };
  }
  return best;
}

function noisy(s: Strike, prof: AiProfile, rng: Rng, brk: boolean): Strike {
  const sig = (brk ? prof.brk : prof.aim) * (Math.PI / 180);
  return {
    ang: s.ang + gauss(rng) * sig,
    pow: Math.max(0.05, Math.min(1, s.pow * (1 + gauss(rng) * prof.psig))),
    a: Math.max(-1, Math.min(1, s.a + (rng.next() - 0.5) * 0.24)),
    b: Math.max(-1, Math.min(1, s.b + (rng.next() - 0.5) * 0.24)),
  };
}

const MAX_SIMS = 30;

/**
 * Cooperative AI: a generator that yields between simulations so the caller can slice it
 * across frames (about 5 ms per frame). Fully deterministic for a given seed.
 */
export function* think(input: Ball[], state: RulesState, side: Side, prof: AiProfile, seed: number): Generator<void, Decision> {
  const rng = mulberry32(seed);
  const balls = cloneBalls(input);
  let place: { x: number; y: number } | null = null;
  let sims = 0;

  if (state.isBreak) {
    const x = HEAD_STRING - 12 - rng.next() * 30;
    const y = H / 2 + (rng.next() - 0.5) * 80;
    place = { x, y };
    balls[0].on = true;
    balls[0].x = x;
    balls[0].y = y;
    let apex = balls[1];
    let bd = 1e9;
    for (const b of balls) {
      if (!b.on || b.n === 0) continue;
      const d = (b.x - FOOT_SPOT.x) ** 2 + (b.y - FOOT_SPOT.y) ** 2;
      if (d < bd) {
        bd = d;
        apex = b;
      }
    }
    const pow = prof.brk <= 0.9 ? 1 : 0.93 + rng.next() * 0.07;
    const intended: Strike = { ang: Math.atan2(apex.y - y, apex.x - x), pow, a: 0, b: 0 };
    return { strike: noisy(intended, prof, rng, true), call: { pocket8: -1, safety: false, bankPocket: -1 }, place, kind: 'break', intended, sims: 0 };
  }

  if (state.bih !== 'none' || !balls[0].on) {
    place = yield* placeCue(balls, state, side, prof, state.bih === 'kitchen');
    balls[0].on = true;
    balls[0].x = place.x;
    balls[0].y = place.y;
    yield;
  }

  const on8 = onEight(state, balls, side);
  const opp: Side = side === 0 ? 1 : 0;
  const cands = candidates(balls, state, side, prof);
  const top = cands.slice(0, Math.max(1, prof.look));
  let best: { s: Strike; c: Candidate; score: number } | null = null;

  const spins = prof.spin ? [-0.7, 0, 0.7] : [-0.6, 0, 0.6];
  for (const cand of top) {
    if (sims >= MAX_SIMS) break;
    for (const b of spins) {
      for (const pm of [1, 1.35]) {
        if (sims >= MAX_SIMS) break;
        const s: Strike = { ang: cand.ang, pow: Math.min(1, cand.pow * pm), a: 0, b };
        const call: ShotCall = { pocket8: cand.target === 8 ? cand.pocket : -1, safety: false, bankPocket: -1 };
        const B = cloneBalls(balls);
        applyStrike(B, strikeVec(s));
        const sim = run(B);
        sims++;
        const j = judge(state, balls, sim.events, B, call);
        if (j.foul || j.shooterLoses || sim.timedOut) continue;
        const want = cand.combo ?? cand.target;
        if (!j.potted.includes(want)) continue;
        if (!B.some((x) => x.pk === cand.pocket && x.n === want)) continue;
        let score = cand.chance;
        if (j.shooterWins) score += 1;
        else if (j.continueTurn) score += prof.pos * bestChance(B, j.next, side, prof);
        if (!best || score > best.score + 1e-9) best = { s, c: cand, score };
        if (sims % 2 === 0) yield;
      }
    }
  }

  const threshold = on8 ? prof.safe * 0.6 : prof.safe;
  if (best && best.c.chance >= threshold) {
    const call: ShotCall = { pocket8: best.c.target === 8 ? best.c.pocket : -1, safety: false, bankPocket: -1 };
    return { strike: noisy(best.s, prof, rng, false), call, place, kind: best.c.bank ? 'bank' : 'pot', intended: best.s, sims };
  }

  // safety: soft legal hits that leave the opponent the worst next shot
  const targets = legalTargets(state, balls, side);
  let safety: { s: Strike; opp: number } | null = null;
  for (let i = 0; i < prof.sTry && sims < MAX_SIMS + prof.sTry; i++) {
    const t = balls[targets[Math.floor(rng.next() * targets.length)]];
    if (!t) break;
    const off = (rng.next() - 0.5) * 1.6 * R;
    const dx = t.x - balls[0].x;
    const dy = t.y - balls[0].y;
    const dl = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy + (dx / dl) * off, dx - (dy / dl) * off);
    const s: Strike = { ang, pow: 0.12 + rng.next() * 0.22, a: 0, b: (rng.next() - 0.5) * 1.2 };
    const B = cloneBalls(balls);
    applyStrike(B, strikeVec(s));
    const sim = run(B);
    sims++;
    const call: ShotCall = { pocket8: -1, safety: true, bankPocket: -1 };
    const j = judge(state, balls, sim.events, B, call);
    if (j.foul || j.shooterLoses) continue;
    const oppState = { ...j.next, turn: opp };
    const o = bestChance(B, oppState, opp, prof);
    if (!safety || o < safety.opp) safety = { s, opp: o };
    yield;
  }
  if (safety && (safety.opp < 0.5 || !best)) {
    return { strike: noisy(safety.s, prof, rng, false), call: { pocket8: -1, safety: true, bankPocket: -1 }, place, kind: 'safety', intended: safety.s, sims };
  }
  if (best) {
    const call: ShotCall = { pocket8: best.c.target === 8 ? best.c.pocket : -1, safety: false, bankPocket: -1 };
    return { strike: noisy(best.s, prof, rng, false), call, place, kind: best.c.bank ? 'bank' : 'pot', intended: best.s, sims };
  }

  // kick or firm hit: sample angles and keep the first legal outcome
  let fallback: Strike | null = null;
  const nearest = targets.map((n) => balls[n]).sort((a, b) => Math.hypot(a.x - balls[0].x, a.y - balls[0].y) - Math.hypot(b.x - balls[0].x, b.y - balls[0].y))[0];
  const base = nearest ? Math.atan2(nearest.y - balls[0].y, nearest.x - balls[0].x) : 0;
  for (let i = 0; i < 48; i++) {
    const ang = i === 0 ? base : base + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * ((2 * Math.PI) / 48);
    const s: Strike = { ang, pow: 0.45, a: 0, b: 0 };
    const B = cloneBalls(balls);
    applyStrike(B, strikeVec(s));
    const sim = run(B);
    sims++;
    const j = judge(state, balls, sim.events, B, { pocket8: -1, safety: false, bankPocket: -1 });
    if (!j.foul && !j.shooterLoses) {
      fallback = s;
      break;
    }
    if (i % 3 === 2) yield;
  }
  const s = fallback ?? { ang: base, pow: 0.4, a: 0, b: 0 };
  return { strike: noisy(s, prof, rng, false), call: { pocket8: -1, safety: false, bankPocket: -1 }, place, kind: fallback ? 'kick' : 'fallback', intended: s, sims };
}

/** Run a think generator to completion (tests, headless sample matches). */
export function thinkSync(...args: Parameters<typeof think>): Decision {
  const g = think(...args);
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}
