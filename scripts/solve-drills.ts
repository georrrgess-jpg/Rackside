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

const result: Record<string, { witness: W[]; precision: string }> = { ...prev };
const ALL: Lesson[] = [...TUTORIAL, ...LESSONS, ...NIGHTS.flatMap((n) => n.encounters.map((_, i) => encounterLesson(n, i)))];
for (const l of ALL) {
  if (only === '--missing' ? !!prev[l.id] : only && l.id !== only) continue;
  const t0 = Date.now();
  const base = lessonBalls(l);
  const first = search(l, base, 0);
  if (!first) {
    console.log(`FAIL ${l.id}: no solution (${Date.now() - t0} ms)`);
    continue;
  }
  const wit: W[] = [first.w];
  const bases: Ball[][] = [base];
  let cur = first.B;
  let failed = false;
  for (let st = 1; st < lessonSteps(l); st++) {
    const nx = search(l, cur, st);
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
