/**
 * Ranked calibration: seeded AI self-play between ranked profiles, then a Bradley-Terry (Elo) fit.
 *
 *   npx vite-node scripts/calibrate-ranked.ts run <shard> <shards> [racksPerPair]   → writes a shard file
 *   npx vite-node scripts/calibrate-ranked.ts fit                                  → src/game/ranked-ratings.json
 *
 * Every rack uses the real simulator, adjudicator and AI (thinkSync), the same code a player meets.
 * Pairs: each profile against neighbours up to two skill levels away (both breaking first equally).
 * Anchor: the mean of level-3 profiles (aim error ~0.33°, about the first Career rival's precision)
 * is pinned at 760, so a new player starting at 800 meets a slight edge. That anchor is a modelling
 * assumption to be revisited with human play data.
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { thinkSync } from '../src/core/ai';
import { newRack, placeCueBall, playHeadless } from '../src/core/match';
import { mixSeed } from '../src/core/rng';
import { PROFILES, RankedProfile } from '../src/game/ranked';

const DIR = process.env.RANKED_CAL_DIR ?? 'scripts/.ranked-cal';
const [mode, a1, a2, a3] = process.argv.slice(2);

interface SideStat {
  shots: number;
  pots: number;
  fouls: number;
  bestRun: number;
  safeties: number;
}
interface PairResult {
  a: string;
  b: string;
  winsA: number;
  games: number;
  statA: SideStat;
  statB: SideStat;
}

function blank(): SideStat {
  return { shots: 0, pots: 0, fouls: 0, bestRun: 0, safeties: 0 };
}

function playRack(seed: number, p0: RankedProfile, p1: RankedProfile, s0: SideStat, s1: SideStat): 0 | 1 {
  const m = newRack('cal' + seed, seed, 0, (seed % 2) as 0 | 1);
  let shots = 0;
  const run = [0, 0];
  while (!m.result && shots < 220) {
    const side = m.rules.turn;
    const prof = side === 0 ? p0 : p1;
    const st = side === 0 ? s0 : s1;
    const d = thinkSync(m.balls, m.rules, side, prof.ai, mixSeed(seed, shots));
    if (d.place) placeCueBall(m, d.place.x, d.place.y);
    const j = playHeadless(m, d.strike, d.call);
    st.shots++;
    st.pots += j.pottedOwn.length;
    if (j.foul) st.fouls++;
    if (d.call.safety) st.safeties++;
    if (!j.foul && j.pottedOwn.length > 0) {
      run[side]++;
      st.bestRun = Math.max(st.bestRun, run[side]);
    } else run[side] = 0;
    shots++;
  }
  return (m.result?.winner ?? 1) as 0 | 1;
}

function pairs(): [RankedProfile, RankedProfile][] {
  const ps = [...PROFILES].sort((x, y) => x.level - y.level || x.id.localeCompare(y.id));
  const out: [RankedProfile, RankedProfile][] = [];
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++) if (Math.abs(ps[i].level - ps[j].level) <= 2) out.push([ps[i], ps[j]]);
  return out;
}

if (mode === 'run') {
  const shard = Number(a1);
  const shards = Number(a2);
  const per = Number(a3 ?? 30);
  mkdirSync(DIR, { recursive: true });
  const res: PairResult[] = [];
  const all = pairs();
  const t0 = Date.now();
  all.forEach(([A, B], idx) => {
    if (idx % shards !== shard) return;
    const r: PairResult = { a: A.id, b: B.id, winsA: 0, games: 0, statA: blank(), statB: blank() };
    for (let g = 0; g < per; g++) {
      const seed = 10007 * (idx + 1) + g;
      // alternate seats so each profile breaks equally often
      const aFirst = g % 2 === 0;
      const w = aFirst ? playRack(seed, A, B, r.statA, r.statB) : playRack(seed, B, A, r.statB, r.statA);
      if ((aFirst && w === 0) || (!aFirst && w === 1)) r.winsA++;
      r.games++;
    }
    res.push(r);
    console.log(`[${shard}] ${A.id} v ${B.id}: ${r.winsA}/${r.games} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  });
  writeFileSync(`${DIR}/shard-${shard}.json`, JSON.stringify(res));
} else if (mode === 'fit') {
  const res: PairResult[] = readdirSync(DIR)
    .filter((f) => f.startsWith('shard-'))
    .flatMap((f) => JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')) as PairResult[]);
  const ids = PROFILES.map((p) => p.id);
  // Bradley-Terry by gradient ascent on the log-likelihood, with a weak prior toward level spacing
  const R: Record<string, number> = {};
  for (const p of PROFILES) R[p.id] = 500 + p.level * 110;
  for (let it = 0; it < 4000; it++) {
    const g: Record<string, number> = Object.fromEntries(ids.map((i) => [i, 0]));
    for (const r of res) {
      const e = 1 / (1 + Math.pow(10, (R[r.b] - R[r.a]) / 400));
      // smoothed wins (add half a game each way) so 100% sweeps do not run away
      const wa = r.winsA + 0.5;
      const n = r.games + 1;
      g[r.a] += wa - n * e;
      g[r.b] -= wa - n * e;
    }
    for (const p of PROFILES) g[p.id] -= (R[p.id] - (500 + p.level * 110)) * 0.002;
    for (const i of ids) R[i] += g[i] * 2.0;
  }
  // anchor: level-3 mean → 760
  const l3 = PROFILES.filter((p) => p.level === 3);
  const shift = 760 - l3.reduce((s, p) => s + R[p.id], 0) / l3.length;
  const out: Record<string, number> = {};
  for (const p of PROFILES) out[p.id] = Math.round(R[p.id] + shift);
  writeFileSync('src/game/ranked-ratings.json', JSON.stringify(out, null, 1) + '\n');
  // stats summary
  const st: Record<string, SideStat & { games: number; wins: number }> = {};
  for (const r of res) {
    for (const [id, s, w] of [
      [r.a, r.statA, r.winsA],
      [r.b, r.statB, r.games - r.winsA],
    ] as [string, SideStat, number][]) {
      const t = (st[id] ??= { ...blank(), games: 0, wins: 0 });
      t.shots += s.shots;
      t.pots += s.pots;
      t.fouls += s.fouls;
      t.safeties += s.safeties;
      t.bestRun = Math.max(t.bestRun, s.bestRun);
      t.games += r.games;
      t.wins += w;
    }
  }
  const rows = PROFILES.map((p) => ({ id: p.id, rating: out[p.id], winPct: +((st[p.id]?.wins ?? 0) / Math.max(1, st[p.id]?.games ?? 1) * 100).toFixed(1), potsPerShot: +((st[p.id]?.pots ?? 0) / Math.max(1, st[p.id]?.shots ?? 1)).toFixed(3), foulsPerRack: +((st[p.id]?.fouls ?? 0) / Math.max(1, st[p.id]?.games ?? 1)).toFixed(2), safetiesPerRack: +((st[p.id]?.safeties ?? 0) / Math.max(1, st[p.id]?.games ?? 1)).toFixed(2), bestRun: st[p.id]?.bestRun ?? 0 })).sort((x, y) => x.rating - y.rating);
  writeFileSync('docs/ranked-calibration.json', JSON.stringify({ racks: res.reduce((s, r) => s + r.games, 0), pairs: res.length, anchor: 'level-3 mean = 760', profiles: rows, results: res.map((r) => ({ a: r.a, b: r.b, winsA: r.winsA, games: r.games })) }, null, 1) + '\n');
  console.table(rows);
} else {
  console.log('usage: run <shard> <shards> [racksPerPair] | fit');
}
