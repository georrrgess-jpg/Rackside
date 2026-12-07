/**
 * Authoring tool: search the real simulator for a solution to every Academy drill and
 * write src/game/witnesses.json. Run: npx vite-node scripts/solve-drills.ts [drill-id]
 * The tests replay each stored witness, so a physics or layout change that breaks a drill fails CI.
 */
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { LESSONS, NIGHTS, encounterLesson, lessonTarget, lessonSteps, type Lesson } from '../src/game/data';
import { lessonBalls, judgeLesson } from '../src/game/lessons';
import { TUTORIAL } from '../src/game/tutorial';
import { applyStrike, strikeVec, run, cloneBalls, canPlace, type Ball } from '../src/core/physics';
import { V8_DRILL_CHECKS, type DrillCheck } from '../src/game/drills8';
import { V10_DRILL_CHECKS } from '../src/game/drills10';
import { V12_DRILL_CHECKS } from '../src/game/drills12';

type W = { ang: number; pow: number; a: number; b: number; place?: [number, number]; call?: number };
const OUT = 'src/game/witnesses.json';
const only = process.argv[2];
const prev: Record<string, { witness: W[]; precision: string }> = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};

function attempt(l: Lesson, base: Ball[], w: W, step: number) {
  const B = cloneBalls(base);
  if (w.place) {
    B[0].x = w.place[0];
    B[0].y = w.place[1];
  }
  applyStrike(B, strikeVec(w));
  const sim = run(B);
  // a called-8 shot is called at the pocket the 8 actually drops in (the solver's "call")
  let call = w.call ?? -1;
  if (call < 0) {
    const pe = sim.events.find((e) => e.t === 'pk' && e.a === 8);
    if (pe && pe.t === 'pk') call = pe.p;
  }
  const out = judgeLesson(l, sim.events, B, { step, call });
  return { out, B, call };
}

function search(l: Lesson, base: Ball[], step: number, budget = 400000): { w: W; B: Ball[] } | null {
  const g = l.goal;
  const target = lessonTarget(l, step);
  const wide = g.kind === 'kick';
  const medium = g.kind === 'breakout' || g.kind === 'bank' || g.kind === 'route' || (g.kind === 'pot-zone' && g.cueRail) || g.kind === 'safety';
  const span = wide ? Math.PI : medium ? 0.5 : 0.14;
  const stepA = wide ? 0.003 : medium ? 0.0012 : 0.0006;
  const pows = [0.25, 0.32, 0.18, 0.4, 0.5, 0.12, 0.62, 0.75, 0.9];
  const bs = g.kind === 'pot-zone' || g.kind === 'route' || g.kind === 'safety' || g.kind === 'kick' || g.kind === 'pattern' || g.kind === 'sequence' || g.kind === 'breakout' || g.kind === 'bank' ? [0, -0.6, 0.6, -1, 1, -0.3, 0.3] : [0, -0.4];
  const as = (g.kind === 'pot-zone' && g.cueRail) || g.kind === 'route' || g.kind === 'breakout' ? [0, -0.8, 0.8] : [0];
  const places: ([number, number] | undefined)[] = [];
  if (l.place === 'kitchen' && step === 0) {
    for (let x = 200; x >= 40; x -= 20) for (let y = 40; y <= 400; y += 20) if (canPlace(base, x, y, true, 0)) places.push([x, y]);
  } else places.push(undefined);
  let tries = 0;
  for (const place of places) {
    const cx = place ? place[0] : base[0].x;
    const cy = place ? place[1] : base[0].y;
    const t = base[target];
    const toT = Math.atan2(t.y - cy, t.x - cx);
    const pl = place ? [0.25, 0.4, 0.18] : pows;
    for (const b of bs)
      for (const a of as)
        for (const pow of pl)
          for (let d = 0; d <= span; d += place ? stepA * 4 : stepA)
            for (const sgn of d === 0 ? [1] : [1, -1]) {
              if (++tries > budget) return null;
              const w: W = { ang: +(toT + sgn * d).toFixed(5), pow, a, b, place };
              const r = attempt(l, base, w, step);
              if (r.out.success) return { w: { ...w, call: r.call >= 0 ? r.call : undefined }, B: r.B };
            }
  }
  return null;
}

const D = Math.PI / 180;
const succeeds = (l: Lesson, base: Ball[], w: W, step: number) => attempt(l, base, w, step).out.success;

/** contiguous success either side of a stroke: aim in radians, power as multipliers */
function windowOf(l: Lesson, base: Ball[], w: W, step: number) {
  let lo = 0;
  let hi = 0;
  while (lo < 0.08 && succeeds(l, base, { ...w, ang: w.ang - lo - 0.0001 }, step)) lo += 0.0001;
  while (hi < 0.08 && succeeds(l, base, { ...w, ang: w.ang + hi + 0.0001 }, step)) hi += 0.0001;
  let plo = 1;
  let phi = 1;
  while (plo > 0.05 && succeeds(l, base, { ...w, pow: w.pow * (plo - 0.01) }, step)) plo -= 0.01;
  while (phi < 3 && w.pow * (phi + 0.01) <= 1 && succeeds(l, base, { ...w, pow: w.pow * (phi + 0.01) }, step)) phi += 0.01;
  return { lo, hi, plo, phi };
}

/** score every stroke on an aim x power grid for the drill's spins: min(aim, power window) over the declared tolerance */
function gridScores(l: Lesson, base: Ball[], step: number, chk: DrillCheck, coarse: boolean): { w: W; score: number }[] {
  let toT: number;
  let span = 0.2;
  if (l.goal.kind === 'kick') {
    // kicks: find any cushion-first solution first, then widen around it
    const seed = search(l, base, step);
    if (!seed) return [];
    toT = seed.w.ang;
    span = 0.05;
  } else {
    const t = base[lessonTarget(l, step)];
    toT = Math.atan2(t.y - base[0].y, t.x - base[0].x);
  }
  const dp = coarse ? 0.08 : 0.04;
  const pows: number[] = [];
  for (let p = 0.08; p <= 0.96; p += dp) pows.push(+p.toFixed(2));
  const st = coarse ? 0.0016 : 0.0008;
  const n = Math.round(span / st);
  const out: { w: W; score: number }[] = [];
  for (const b of chk.spin) {
    const grid = pows.map((pow) => {
      const row: boolean[] = [];
      for (let k = -n; k <= n; k++) row.push(succeeds(l, base, { ang: toT + k * st, pow, a: 0, b }, step));
      return row;
    });
    for (let pi = 0; pi < pows.length; pi++)
      for (let k = 0; k <= 2 * n; k++) {
        if (!grid[pi][k]) continue;
        let r = 0;
        while (k + r + 1 <= 2 * n && k - r - 1 >= 0 && grid[pi][k + r + 1] && grid[pi][k - r - 1]) r++;
        let q = 0;
        while (pi + q + 1 < pows.length && pi - q - 1 >= 0 && grid[pi + q + 1][k] && grid[pi - q - 1][k]) q++;
        const aimHalf = (r * st) / D;
        const powHalf = (q * dp) / pows[pi];
        out.push({ w: { ang: toT + (k - n) * st, pow: pows[pi], a: 0, b }, score: Math.min(aimHalf / chk.aim, powHalf / chk.pow) + 0.01 * (aimHalf + powHalf) });
      }
  }
  return out.sort((x, y) => y.score - x.score);
}

/**
 * V8 drills (those with a DrillCheck): keep the stroke with the widest success window relative to
 * the drill's declared tolerance, then centre it so the stored witness sits in the middle of its aim
 * and power windows. On a multi-shot drill, an earlier shot is also scored by how forgiving the
 * next shot it leaves is (coarse look-ahead over its best few strokes).
 */
function robustSearch(l: Lesson, base: Ball[], step: number, chk: DrillCheck): { w: W; B: Ball[] } | null {
  const all = gridScores(l, base, step, chk, false);
  if (!all.length) return null;
  let best = all[0].w;
  if (step < lessonSteps(l) - 1) {
    const picks: { w: W; score: number }[] = [];
    for (const c of all) {
      if (picks.length >= 12) break;
      if (picks.some((p) => p.w.b === c.w.b && Math.abs(p.w.pow - c.w.pow) < 0.06 && Math.abs(p.w.ang - c.w.ang) < 0.004)) continue;
      picks.push(c);
    }
    let bestScore = -1;
    for (const p of picks) {
      const r = attempt(l, base, p.w, step);
      const nx = gridScores(l, r.B, step + 1, chk, true);
      const sc = Math.min(p.score, nx.length ? nx[0].score : 0);
      if (sc > bestScore) {
        bestScore = sc;
        best = p.w;
      }
    }
  }
  let c = best;
  // an 8 is judged against a fixed call: the pocket the best stroke sinks it in
  const c0 = attempt(l, base, c, step).call;
  if (c0 >= 0) c = { ...c, call: c0 };
  for (let i = 0; i < 3; i++) {
    const a = windowOf(l, base, c, step);
    c = { ...c, ang: +(c.ang + (a.hi - a.lo) / 2).toFixed(5) };
    const p = windowOf(l, base, c, step);
    c = { ...c, pow: +Math.min(1, (c.pow * (p.plo + p.phi)) / 2).toFixed(3) };
  }
  const r = attempt(l, base, c, step);
  if (!r.out.success) return null;
  return { w: { ...c, call: r.call >= 0 ? r.call : undefined }, B: r.B };
}

const result: Record<string, { witness: W[]; precision: string }> = { ...prev };
const ALL: Lesson[] = [...TUTORIAL, ...LESSONS, ...NIGHTS.flatMap((n) => n.encounters.map((_, i) => encounterLesson(n, i)))];
for (const l of ALL) {
  if (only === '--missing' ? !!prev[l.id] : only && l.id !== only) continue;
  const t0 = Date.now();
  const base = lessonBalls(l);
  const chk = V8_DRILL_CHECKS[l.id] ?? V10_DRILL_CHECKS[l.id] ?? V12_DRILL_CHECKS[l.id];
  const find = (b: Ball[], st: number) => (chk ? robustSearch(l, b, st, chk) : search(l, b, st));
  const first = find(base, 0);
  if (!first) {
    console.log(`FAIL ${l.id}: no solution (${Date.now() - t0} ms)`);
    continue;
  }
  const wit: W[] = [first.w];
  const bases: Ball[][] = [base];
  let cur = first.B;
  let failed = false;
  for (let st = 1; st < lessonSteps(l); st++) {
    const nx = find(cur, st);
    if (!nx) {
      console.log(`FAIL ${l.id}: no solution for shot ${st + 1}`);
      failed = true;
      break;
    }
    bases.push(cur);
    wit.push(nx.w);
    cur = nx.B;
  }
  if (failed) continue;
  // precision: does one fine-aim tap either side still succeed?
  const w0 = wit[wit.length - 1];
  const baseLast = bases[wit.length - 1];
  const ok = [-0.0017, 0.0017].every((d) => attempt(l, baseLast, { ...w0, ang: w0.ang + d }, wit.length - 1).out.success);
  result[l.id] = { witness: wit, precision: ok ? 'relaxed' : 'precise' };
  console.log(`ok ${l.id} ${JSON.stringify(wit)} ${ok ? 'relaxed' : 'precise'} (${Date.now() - t0} ms)`);
}
writeFileSync(OUT, JSON.stringify(result, null, 1) + '\n');
