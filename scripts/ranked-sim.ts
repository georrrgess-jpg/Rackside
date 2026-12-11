/**
 * Ranked ladder simulation (V18): seeded careers of fixed-skill players against the real matchmaker and the
 * calibrated rival list, using the game's own rating code (rate, rankFloor, pickOpponent, the promotion shield).
 *
 *   npx vite-node scripts/ranked-sim.ts [--src=<dir holding game/>] [--careers=2000] [--racks=200] [--label=AFTER] [--json=<file>]
 *
 * --src points at another checkout's `src` folder, so the same script measures an older ladder:
 *   git archive <rev> src/game src/core | tar -x -C /tmp/old && npx vite-node scripts/ranked-sim.ts --src=/tmp/old/src --label=BEFORE
 * Outcomes are drawn from the Elo win probability of the player's skill against the paired rival's calibrated rating.
 */
import { resolve } from 'node:path';
import { writeFileSync } from 'node:fs';

const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const SRC = resolve(arg('src', new URL('../src', import.meta.url).pathname));
const CAREERS = Number(arg('careers', '2000'));
const RACKS = Number(arg('racks', '200'));
const LABEL = arg('label', 'AFTER');
const JSON_OUT = arg('json', '');
const SET = arg('set', '');

const rating: any = await import(`${SRC}/game/rating.ts`);
const ranked: any = await import(`${SRC}/game/ranked.ts`);
const { RATING, RANKS, rate, expected, tierOf, rankInfo, rankOrder } = rating;
const { pickOpponent } = ranked;
// --set=climb=1.15,cushion=0.85:0.7:0.5:0.3 overrides ladder constants for tuning runs
for (const kv of SET.split(',').filter(Boolean)) {
  const [k, v] = kv.split('=');
  (RATING as any)[k] = v.includes(':') ? v.split(':').map(Number) : Number(v);
}
const floorOf: (t: string[]) => number = rating.rankFloor ?? (() => 0);

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Sim {
  rating: number;
  games: number;
  form: string[];
  loss: number;
  recent: string[];
  tiers: string[];
  shield: number;
}
const fresh = (): Sim => ({ rating: RATING.start, games: 0, form: [], loss: 0, recent: [], tiers: [], shield: 0 });
const winRun = (f: string[]) => {
  let n = 0;
  for (let i = f.length - 1; i >= 0 && f[i] === 'W'; i--) n++;
  return n;
};

/** one rated rack, mirroring settleRanked: pairing, rate with cushion and floor, the V12 shield, rank rewards */
function play(m: Sim, win: boolean | null, rnd: () => number, seed: number): { win: boolean; opp: number; before: number } {
  const g = m.games;
  const o = pickOpponent(m.rating, g, m.recent, seed, m.loss, winRun(m.form));
  const w = win ?? rnd() < expected(skillOf.v, o.profile.rating);
  const placement = g < RATING.placementRacks;
  const before = m.rating;
  const u = rate(before, o.profile.rating, w, g, m.form, { floor: placement || noFloor.v ? 0 : floorOf(m.tiers) });
  let after: number = u.rating;
  if (!placement && !w && m.shield && after < before) {
    const f = Math.max(RATING.floor, rankInfo(before).from);
    if (after < f) {
      after = f;
      m.shield = 0;
    }
  }
  if (!placement && w && rankOrder(after) > rankOrder(before)) m.shield = 1;
  m.rating = after;
  m.games++;
  m.loss = w ? 0 : m.loss + 1;
  m.form = [...m.form, w ? 'W' : 'L'].slice(-20);
  m.recent = [...m.recent, o.profile.rival].slice(-6);
  if (m.games >= RATING.placementRacks) for (const t of RANKS) if (after >= t.min && !m.tiers.includes(t.id)) m.tiers.push(t.id);
  return { win: w, opp: o.profile.rating, before };
}
const skillOf = { v: 0 };
const noFloor = { v: false };

const med = (a: number[]) => {
  const b = [...a].sort((x, y) => x - y);
  return b[Math.floor(b.length / 2)];
};
const pct = (a: number[], p: number) => {
  const b = [...a].sort((x, y) => x - y);
  return b[Math.min(b.length - 1, Math.floor(b.length * p))];
};
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);

const SKILLS: number[] = [];
for (let s = 650; s <= 1250; s += 50) SKILLS.push(s);
const RANK_IDS = ['shark', 'phantom', 'legend'];

interface Row {
  skill: number;
  eq: number;
  winRate: number;
  med: Record<string, number>;
  within: Record<string, [number, number, number]>;
  below: number;
  ddPts: number;
  ddSteps: number;
  ddPtsP95: number;
  ddStepsP95: number;
  rating50: number;
  rating100: number;
}
const rows: Row[] = [];
for (const S of SKILLS) {
  skillOf.v = S;
  const first: Record<string, number[]> = { shark: [], phantom: [], legend: [] };
  const eq: number[] = [];
  const wr: number[] = [];
  const below: number[] = [];
  const ddP: number[] = [];
  const ddS: number[] = [];
  const r50: number[] = [];
  const r100: number[] = [];
  for (let c = 0; c < CAREERS; c++) {
    const seed = S * 7919 + c + 1;
    const rnd = rng(seed);
    const m = fresh();
    const reached: Record<string, number> = {};
    let peak = m.rating;
    let peakOrd = rankOrder(m.rating);
    let peakIdx = rankInfo(m.rating).index;
    let dp = 0;
    let ds = 0;
    let bl = 0;
    let n = 0;
    let wins = 0;
    for (let g = 0; g < RACKS; g++) {
      const r = play(m, null, rnd, seed * 1000 + g);
      if (g >= 100) wins += r.win ? 1 : 0;
      if (g >= RATING.placementRacks - 1) {
        const t = tierOf(m.rating).id;
        for (const k of RANK_IDS) if (!(k in reached) && RANKS.findIndex((x: any) => x.id === t) >= RANKS.findIndex((x: any) => x.id === k)) reached[k] = g + 1;
        peak = Math.max(peak, m.rating);
        peakOrd = Math.max(peakOrd, rankOrder(m.rating));
        peakIdx = Math.max(peakIdx, rankInfo(m.rating).index);
        dp = Math.max(dp, peak - m.rating);
        ds = Math.max(ds, peakOrd - rankOrder(m.rating));
        if (g >= RATING.placementRacks) {
          n++;
          if (rankInfo(m.rating).index < peakIdx) bl++;
        }
      }
      if (g === 49) r50.push(m.rating);
      if (g === 99) r100.push(m.rating);
      if (g >= RACKS - 50) eq.push(m.rating);
    }
    for (const k of RANK_IDS) first[k].push(reached[k] ?? Infinity);
    wr.push(wins / Math.max(1, RACKS - 100));
    below.push(bl / Math.max(1, n));
    ddP.push(dp);
    ddS.push(ds);
  }
  const row: Row = {
    skill: S,
    eq: mean(eq),
    winRate: mean(wr),
    med: {},
    within: {},
    below: mean(below),
    ddPts: mean(ddP),
    ddSteps: mean(ddS),
    ddPtsP95: pct(ddP, 0.95),
    ddStepsP95: pct(ddS, 0.95),
    rating50: med(r50),
    rating100: med(r100),
  };
  for (const k of RANK_IDS) {
    row.med[k] = med(first[k]);
    row.within[k] = [50, 100, 200].map((n) => first[k].filter((v) => v <= n).length / CAREERS) as [number, number, number];
  }
  rows.push(row);
}

// ---------------------------------------------------------------- scripted losing streaks from set starting points
const STARTS = [700, 860, 920, 1000, 1100, 1250];
const NS = [3, 5, 8, 10];
interface DD {
  start: number;
  n: number;
  meanPts: number;
  maxPts: number;
  meanRanks: number;
  maxRanks: number;
  maxSteps: number;
}
const dd: DD[] = [];
for (const st of STARTS) {
  for (const N of NS) {
    const pts: number[] = [];
    const ranks: number[] = [];
    const steps: number[] = [];
    for (let c = 0; c < 200; c++) {
      skillOf.v = 0;
      const m = fresh();
      m.rating = st;
      m.games = 40;
      m.form = ['L', 'W', 'L', 'W', 'L', 'W'];
      m.tiers = RANKS.filter((t: any) => t.min <= st).map((t: any) => t.id);
      const startIdx = rankInfo(st).index;
      const startOrd = rankOrder(st);
      for (let i = 0; i < N; i++) play(m, false, () => 0, st * 31 + c * 977 + i);
      pts.push(st - m.rating);
      ranks.push(startIdx - rankInfo(m.rating).index);
      steps.push(startOrd - rankOrder(m.rating));
    }
    dd.push({ start: st, n: N, meanPts: mean(pts), maxPts: Math.max(...pts), meanRanks: mean(ranks), maxRanks: Math.max(...ranks), maxSteps: Math.max(...steps) });
  }
}

// ---------------------------------------------------------------- break-even at the top (no floor): where does a player of skill S hold a rating?
/** mean rating after 100 racks for a player who starts at `start` (settled, no rank floor): rises above it when the skill beats the break-even */
function drift(S: number, start: number): { delta: number; wr: number } {
  const ds: number[] = [];
  const ws: number[] = [];
  for (let c = 0; c < 300; c++) {
    skillOf.v = S;
    const rnd = rng(S * 31 + c + start);
    const m = fresh();
    m.rating = start;
    m.games = 60;
    m.form = ['L', 'W', 'L', 'W'];
    let w = 0;
    for (let g = 0; g < 100; g++) w += play(m, null, rnd, c * 997 + g).win ? 1 : 0;
    ds.push(m.rating - start);
    ws.push(w / 100);
  }
  return { delta: mean(ds), wr: mean(ws) };
}
const BE_START = [1000, 1100, 1200];
noFloor.v = true;
const be: { start: number; skill: number; wr: number }[] = [];
for (const st of BE_START) {
  // bisect the skill at which the mean change over 100 racks is zero (rank floors are not part of this experiment)
  let lo = st - 250;
  let hi = st + 250;
  for (let i = 0; i < 9; i++) {
    const mid = (lo + hi) / 2;
    if (drift(mid, st).delta > 0) hi = mid;
    else lo = mid;
  }
  const S = (lo + hi) / 2;
  be.push({ start: st, skill: Math.round(S), wr: drift(S, st).wr });
}

noFloor.v = false;

// ---------------------------------------------------------------- report
const f = (v: number) => (Number.isFinite(v) ? String(v) : `>${RACKS}`);
const p0 = (v: number) => `${Math.round(v * 100)}%`;
console.log(`\n## ${LABEL}: ${CAREERS} careers x ${RACKS} racks per skill (src ${SRC})\n`);
console.log('| Skill | Rating @50 | @100 | Equil. (racks 150-200) | vs skill | Win % (100+) | Median racks to Shark | Phantom | Legend |');
console.log('|---|---|---|---|---|---|---|---|---|');
for (const r of rows) console.log(`| ${r.skill} | ${Math.round(r.rating50)} | ${Math.round(r.rating100)} | ${Math.round(r.eq)} | ${r.eq - r.skill >= 0 ? '+' : ''}${Math.round(r.eq - r.skill)} | ${p0(r.winRate)} | ${f(r.med.shark)} | ${f(r.med.phantom)} | ${f(r.med.legend)} |`);
console.log('\nShare of careers that reached each rank within 50 / 100 / 200 racks\n');
console.log('| Skill | Shark | Phantom | Legend |');
console.log('|---|---|---|---|');
for (const r of rows) console.log(`| ${r.skill} | ${r.within.shark.map(p0).join(' / ')} | ${r.within.phantom.map(p0).join(' / ')} | ${r.within.legend.map(p0).join(' / ')} |`);
console.log('\nWorst drawdown inside a career (peak to later low) and time spent a rank or more below the peak rank\n');
console.log('| Skill | Mean drop (pts) | p95 (pts) | Mean steps | p95 steps | Time below peak rank |');
console.log('|---|---|---|---|---|---|');
for (const r of rows) console.log(`| ${r.skill} | ${r.ddPts.toFixed(0)} | ${r.ddPtsP95} | ${r.ddSteps.toFixed(1)} | ${r.ddStepsP95} | ${p0(r.below)} |`);
console.log('\nConsecutive losses from a set start (200 seeds each; the matchmaker pairs every rack): rating points lost mean / max, ranks lost max, ladder steps lost max\n');
console.log('| Start | N=3 | N=5 | N=8 | N=10 |');
console.log('|---|---|---|---|---|');
for (const st of STARTS) console.log(`| ${st} (${rankInfo(st).label}) | ${NS.map((N) => { const d = dd.find((x) => x.start === st && x.n === N)!; return `${d.meanPts.toFixed(0)} / ${d.maxPts} · ${d.maxRanks}r ${d.maxSteps}s`; }).join(' | ')} |`);
console.log('\nBreak-even: the skill that holds a rating without drifting (no floors), and the win rate it plays at against the paired rivals\n');
console.log('| Rating | Break-even skill | Skill minus rating | Win rate vs paired rivals | Win rate vs the eight strongest rivals (avg 1117) |');
console.log('|---|---|---|---|---|');
for (const b of be) console.log(`| ${b.start} | ${b.skill} | ${b.skill - b.start >= 0 ? '+' : ''}${b.skill - b.start} | ${p0(b.wr)} | ${p0(expected(b.skill, 1117))} |`);
{
  const at = (S: number) => rows.find((r) => r.skill === S)!;
  const sh = (S: number, k: string) => Math.round(at(S).within[k][2] * 100);
  const D = (st: number, n: number) => dd.find((x) => x.start === st && x.n === n)!;
  console.log(`\nSUMMARY offs800 ${Math.round(at(800).eq - 800)} offs1000 ${Math.round(at(1000).eq - 1000)} offs1100 ${Math.round(at(1100).eq - 1100)} | med1000 shark ${at(1000).med.shark} phantom ${at(1000).med.phantom} | phantom@200 800:${sh(800, 'phantom')} 900:${sh(900, 'phantom')} | legend@200 1000:${sh(1000, 'legend')} 1050:${sh(1050, 'legend')} 1100:${sh(1100, 'legend')} 1150:${sh(1150, 'legend')} 1200:${sh(1200, 'legend')} | N5max ${[860, 1000, 1100, 1250].map((s) => D(s, 5).maxPts)} N10max ${[860, 1000, 1100, 1250].map((s) => D(s, 10).maxPts)} | BE ${be.map((b) => b.skill - b.start).join('/')} | below-peak ${p0(at(900).below)}`);
}
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify({ label: LABEL, rows, dd }, null, 1));
