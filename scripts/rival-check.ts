/**
 * V8 rival profile check: does each AiProfile in chapters8.ts play the way its card says, does
 * difficulty rise with the venue order, and are the first two venues accessible?
 *
 *   npx vite-node scripts/rival-check.ts [racks] [workers]   → docs/v8-rivals.json + console report
 *
 * Everything runs on the real planner (thinkSync), simulator and adjudicator, seeded, so the
 * numbers reproduce exactly. Two parts:
 *  (a) spot checks: shared positions (authored SPOTS plus mid-rack positions captured from seeded
 *      reference self-play); every rival plans each one and the choice is classified.
 *  (b) racks: each rival plays seeded racks against a fixed reference (Mia for the first two
 *      venues and the early comparison rivals, Sena from Bowling Annex onward), breaking alternately.
 * V8 rivals are not Ranked profiles; nothing here touches ranked files.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { thinkSync, candidates, bestChance, type AiProfile } from '../src/core/ai';
import { newRack, placeCueBall, playHeadless, type MatchCore } from '../src/core/match';
import { mixSeed, mulberry32 } from '../src/core/rng';
import { cloneBalls, makeBall, canPlace, applyStrike, strikeVec, run, type Ball } from '../src/core/physics';
import { cloneRules, newRules, judge, type RulesState } from '../src/core/rules';
import { rival } from '../src/game/data';
import { V8_RIVALS, V8_VENUES } from '../src/game/chapters8';
import { SPOTS, spotTable, readDecision, type ShotRead } from './rival-spots';

// ------------------------------------------------------------------ setup
const REF_EARLY = 'mia';
const REF_MID = 'sena';
/** existing rivals at nearby XP gates, measured against the same reference as Maple Rec and Bowling Annex */
const EARLY = [
  { id: 'mia', gate: 0 },
  { id: 'jay', gate: 0 },
  { id: 'mara', gate: 280 },
  { id: 'leo', gate: 280 },
  { id: 'dani', gate: 280 },
  { id: 'dex', gate: 420 },
  { id: 'ines', gate: 420 },
];
const VENUE_ORDER = V8_VENUES.map((v) => v.id);
const prof = (id: string): AiProfile => (V8_RIVALS.find((r) => r.id === id) ?? rival(id)).ai;
/** one fixed eye judges every leave, so leave quality compares across rivals */
const LEAVE_EYE = rival(REF_MID).ai;

interface Job {
  id: string;
  ref: string;
}
function jobs(): Job[] {
  const out: Job[] = [];
  for (const r of V8_RIVALS) {
    const vi = VENUE_ORDER.indexOf(r.venue);
    if (vi <= 1) out.push({ id: r.id, ref: REF_EARLY });
    if (vi >= 1) out.push({ id: r.id, ref: REF_MID });
  }
  for (const e of EARLY) out.push({ id: e.id, ref: REF_EARLY });
  return out;
}

// ------------------------------------------------------------------ racks
export interface RackStat {
  racks: number;
  wins: number;
  shots: number;
  pots: number;
  fouls: number;
  scratches: number;
  safeties: number;
  bankTries: number;
  comboTries: number;
  /** pots whose first touch came from another object ball (planned or not) */
  comboPots: number;
  breakPots: number;
  visits: number;
  potPow: number;
  potShots: number;
  potCut: number;
  draw: number;
  follow: number;
  /** sum of the next-shot chance left after a pot that keeps the turn (judged by the reference eye) */
  leave: number;
  leaves: number;
}
const blank = (): RackStat => ({ racks: 0, wins: 0, shots: 0, pots: 0, fouls: 0, scratches: 0, safeties: 0, bankTries: 0, comboTries: 0, comboPots: 0, breakPots: 0, visits: 0, potPow: 0, potShots: 0, potCut: 0, draw: 0, follow: 0, leave: 0, leaves: 0 });

function playRack(seed: number, me: AiProfile, ref: AiProfile, meBreaks: boolean, st: RackStat): boolean {
  const breaker = meBreaks ? 0 : 1;
  const m: MatchCore = newRack('rc' + seed, seed, 0, breaker as 0 | 1);
  let shots = 0;
  let last = -1;
  while (!m.result && shots < 220) {
    const side = m.rules.turn;
    const p = side === 0 ? me : ref;
    const brk = m.rules.isBreak;
    const pre: RulesState = cloneRules(m.rules);
    const d = thinkSync(m.balls, m.rules, side, p, mixSeed(seed, shots));
    if (d.place) placeCueBall(m, d.place.x, d.place.y);
    let read: ShotRead | null = null;
    if (side === 0 && !brk) read = readDecision(m.balls, pre, 0, p, d, false);
    const j = playHeadless(m, d.strike, d.call);
    if (side === 0) {
      if (last !== 0) st.visits++;
      st.shots++;
      st.pots += j.pottedOwn.length;
      if (j.foul) st.fouls++;
      if (j.scratched) st.scratches++;
      if (brk) st.breakPots += j.potted.filter((n) => n !== 0).length;
      if (read) {
        if (read.safety) st.safeties++;
        if (read.bank) st.bankTries++;
        if (read.combo) st.comboTries++;
        if (read.kind === 'pot' || read.kind === 'bank') {
          st.potShots++;
          st.potPow += read.pow;
          st.potCut += read.cut;
          if (read.spin < -0.3) st.draw++;
          if (read.spin > 0.3) st.follow++;
        }
      }
      st.comboPots += j.combos.length;
      if (!brk && j.continueTurn && !j.foul && j.pottedOwn.length) {
        st.leave += bestChance(m.balls, j.next, 0, LEAVE_EYE);
        st.leaves++;
      }
    }
    last = side;
    shots++;
  }
  st.racks++;
  const won = m.result?.winner === 0;
  if (won) st.wins++;
  return won;
}

/** every rival meets its reference on the same seeded racks (common random numbers), alternating the break */
function runJob(j: Job, racks: number): RackStat {
  const st = blank();
  const me = prof(j.id);
  const ref = prof(j.ref);
  for (let g = 0; g < racks; g++) playRack(50021 + g * 7, me, ref, g % 2 === 0, st);
  return st;
}

// ------------------------------------------------------------------ spot checks
type Pos = { balls: Ball[]; rules: RulesState };
export interface Pools {
  /** an easy direct pot is on: separates planning (leave) and pace */
  open: Pos[];
  /** only a doubtful direct pot (reference chance 0.1 to 0.5): pot-or-safety decisions */
  contested: Pos[];
  /** no direct pot, but a one-rail bank is makeable: bank appetite */
  bank: Pos[];
  /** a two-ball combination is on: combination appetite */
  combo: Pos[];
}

function seatZero(m: { balls: Ball[]; rules: RulesState }, side: 0 | 1): Pos {
  const rules = cloneRules(m.rules);
  if (side === 1) {
    rules.groups = [rules.groups[1], rules.groups[0]];
    rules.turn = 0;
  }
  return { balls: cloneBalls(m.balls), rules };
}

/**
 * Shared positions. Open and contested ones come from seeded reference self-play (Sena v Sena);
 * bank and combination positions are seeded random tables filtered to have that option on, since
 * they are rare in racks. Every position is presented from side 0's seat.
 */
function buildPools(): Pools {
  const ref = prof(REF_MID);
  const pools: Pools = { open: [], contested: [], bank: [], combo: [] };
  for (let seed = 1; seed < 200 && (pools.open.length < 40 || pools.contested.length < 60); seed++) {
    const m = newRack('pos' + seed, 9000 + seed, 0, 0);
    let shots = 0;
    let o = 0;
    let c = 0;
    while (!m.result && shots < 40) {
      const side = m.rules.turn;
      if (!m.rules.isBreak && m.rules.bih === 'none' && m.balls[0].on) {
        const top = candidates(m.balls, m.rules, side, ref, false)[0]?.chance ?? 0;
        if (top >= 0.6 && o < 2 && pools.open.length < 40) {
          pools.open.push(seatZero(m, side));
          o++;
        } else if (top >= 0.1 && top < 0.5 && c < 2 && pools.contested.length < 60) {
          pools.contested.push(seatZero(m, side));
          c++;
        }
      }
      const d = thinkSync(m.balls, m.rules, side, ref, mixSeed(seed, shots, 77));
      if (d.place) placeCueBall(m, d.place.x, d.place.y);
      playHeadless(m, d.strike, d.call);
      shots++;
    }
  }
  const rng = mulberry32(4242);
  const banker = { ...ref, bank: 1 };
  const comber = { ...ref, combo: true };
  for (let t = 0; t < 200000 && (pools.bank.length < 40 || pools.combo.length < 40); t++) {
    const balls: Ball[] = [];
    for (let n = 0; n <= 15; n++) {
      const b = makeBall(n, -100, -100);
      b.on = false;
      balls[n] = b;
    }
    const solids = [1, 2, 3, 4, 5, 6, 7].sort(() => rng.next() - 0.5).slice(0, 1 + Math.floor(rng.next() * 3));
    const stripes = [9, 10, 11, 12, 13, 14, 15].sort(() => rng.next() - 0.5).slice(0, 2 + Math.floor(rng.next() * 5));
    for (const n of [0, 8, ...solids, ...stripes])
      for (let k = 0; k < 40; k++) {
        const x = Math.round(30 + rng.next() * 820);
        const y = Math.round(30 + rng.next() * 380);
        if (canPlace(balls, x, y, false, n)) {
          balls[n] = makeBall(n, x, y);
          break;
        }
      }
    const rules = newRules(0);
    rules.isBreak = false;
    rules.bih = 'none';
    rules.open = false;
    rules.groups = ['solid', 'stripe'];
    const direct = candidates(balls, rules, 0, ref, false)[0]?.chance ?? 0;
    if (direct >= 0.35) continue;
    // a bank the reference eye rates as a middling chance and that really drops on its planned line
    const banks = candidates(balls, rules, 0, banker, true).filter((x) => x.bank && x.chance >= 0.08 && x.chance <= 0.5);
    const real = banks.some((c) => {
      const B = cloneBalls(balls);
      applyStrike(B, strikeVec({ ang: c.ang, pow: c.pow, a: 0, b: 0 }));
      run(B);
      return B[c.target].pk === c.pocket && B[0].on;
    });
    if (pools.bank.length < 40 && real) pools.bank.push({ balls, rules });
    else if (pools.combo.length < 40 && candidates(balls, rules, 0, comber, false).some((x) => x.combo && x.chance >= 0.15)) pools.combo.push({ balls, rules });
  }
  return pools;
}

export interface PoolAgg {
  reads: number;
  banks: number;
  combos: number;
  safeties: number;
  pots: number;
  pow: number;
  cut: number;
  travel: number;
  /** next-shot chance left by the planned (noiseless) stroke, 0 when it does not keep the turn */
  leave: number;
}

function poolAgg(id: string, ps: Pos[], seeds: number[], withLeave: boolean): PoolAgg {
  const p = prof(id);
  const a: PoolAgg = { reads: 0, banks: 0, combos: 0, safeties: 0, pots: 0, pow: 0, cut: 0, travel: 0, leave: 0 };
  ps.forEach((pos, i) => {
    for (const s of seeds) {
      const d = thinkSync(pos.balls, pos.rules, 0, p, mixSeed(s, i, 31));
      const r = readDecision(pos.balls, pos.rules, 0, p, d, withLeave);
      a.reads++;
      if (r.bank) a.banks++;
      if (r.combo) a.combos++;
      if (r.safety) a.safeties++;
      if (r.kind === 'pot' || r.kind === 'bank') {
        a.pots++;
        a.pow += r.pow;
        a.cut += r.cut;
      }
      if (withLeave) {
        a.travel += r.travel;
        const B = cloneBalls(pos.balls);
        applyStrike(B, strikeVec(d.intended));
        const sim = run(B);
        const j = judge(pos.rules, pos.balls, sim.events, B, d.call);
        if (j.continueTurn && !j.foul) a.leave += bestChance(B, j.next, 0, LEAVE_EYE);
      }
    }
  });
  return a;
}

// ------------------------------------------------------------------ shard worker
const args = process.argv.slice(2);
if (args[0] === '--shard') {
  const [, si, sn, racksS, dir] = args;
  const shard = Number(si);
  const shards = Number(sn);
  const racks = Number(racksS);
  const res: Record<string, unknown> = {};
  jobs().forEach((j, idx) => {
    if (idx % shards !== shard) return;
    res[`rack:${j.id}:${j.ref}`] = runJob(j, racks);
  });
  const pools = JSON.parse(readFileSync(join(dir, 'pools.json'), 'utf8')) as Pools;
  const ids = [...V8_RIVALS.map((r) => r.id), ...EARLY.map((e) => e.id)];
  ids.forEach((id, idx) => {
    if (idx % shards !== shard) return;
    res[`pool:${id}`] = {
      open: poolAgg(id, pools.open, [11], true),
      contested: poolAgg(id, pools.contested, [11, 23], false),
      bank: poolAgg(id, pools.bank, [11, 23], false),
      combo: poolAgg(id, pools.combo, [11, 23], false),
    };
    const spots: Record<string, ShotRead[]> = {};
    for (const s of SPOTS) {
      const { balls, rules } = spotTable(s);
      spots[s.id] = [101, 202, 303].map((seed) => {
        const d = thinkSync(balls, rules, 0, prof(id), seed);
        const r = readDecision(balls, rules, 0, prof(id), d, true);
        return { ...r, pow: +r.pow.toFixed(3), spin: +r.spin.toFixed(2), cut: +r.cut.toFixed(3), travel: Math.round(r.travel) };
      });
    }
    res[`spot:${id}`] = spots;
  });
  writeFileSync(join(dir, `shard-${shard}.json`), JSON.stringify(res));
} else {
  await main(Number(args[0] ?? 100), Number(args[1] ?? 4));
}

// ------------------------------------------------------------------ report
async function main(racks: number, workers: number) {
  const t0 = Date.now();
  const dir = join(tmpdir(), `rival-check-${process.pid}`);
  mkdirSync(dir, { recursive: true });
  const shared = buildPools();
  writeFileSync(join(dir, 'pools.json'), JSON.stringify(shared));
  await Promise.all(
    Array.from({ length: workers }, (_, i) =>
      new Promise<void>((ok, bad) => {
        const c = spawn('npx', ['vite-node', 'scripts/rival-check.ts', '--shard', String(i), String(workers), String(racks), dir], { stdio: 'inherit' });
        c.on('exit', (code) => (code === 0 ? ok() : bad(new Error(`shard ${i} exited ${code}`))));
      }),
    ),
  );
  const raw: Record<string, unknown> = {};
  for (let i = 0; i < workers; i++) Object.assign(raw, JSON.parse(readFileSync(join(dir, `shard-${i}.json`), 'utf8')));
  rmSync(dir, { recursive: true, force: true });

  const rk = (id: string, ref: string) => raw[`rack:${id}:${ref}`] as RackStat | undefined;
  const pool = (id: string) => raw[`pool:${id}`] as Record<keyof Pools, PoolAgg>;
  const r3 = (x: number) => +x.toFixed(3);
  const rackRow = (s: RackStat) => ({
    racks: s.racks,
    winPct: r3((100 * s.wins) / s.racks),
    potsPerShot: r3(s.pots / s.shots),
    potsPerVisit: r3(s.pots / Math.max(1, s.visits)),
    foulsPerRack: r3(s.fouls / s.racks),
    scratchesPerRack: r3(s.scratches / s.racks),
    safetiesPerRack: r3(s.safeties / s.racks),
    safetiesPer100: r3((100 * s.safeties) / s.shots),
    bankTriesPerRack: r3(s.bankTries / s.racks),
    bankTriesPer100: r3((100 * s.bankTries) / s.shots),
    comboTriesPerRack: r3(s.comboTries / s.racks),
    comboTriesPer100: r3((100 * s.comboTries) / s.shots),
    comboPotsPerRack: r3(s.comboPots / s.racks),
    breakPots: r3(s.breakPots / Math.max(1, Math.ceil(s.racks / 2))),
    potPower: r3(s.potPow / Math.max(1, s.potShots)),
    potCut: r3(s.potCut / Math.max(1, s.potShots)),
    leaveChance: r3(s.leave / Math.max(1, s.leaves)),
    drawPct: r3((100 * s.draw) / Math.max(1, s.potShots)),
    followPct: r3((100 * s.follow) / Math.max(1, s.potShots)),
  });
  const poolRow = (a: PoolAgg) => ({
    reads: a.reads,
    bankPct: r3((100 * a.banks) / a.reads),
    comboPct: r3((100 * a.combos) / a.reads),
    safetyPct: r3((100 * a.safeties) / a.reads),
    potPower: r3(a.pow / Math.max(1, a.pots)),
    potCut: r3(a.cut / Math.max(1, a.pots)),
    cueTravel: Math.round(a.travel / a.reads),
    leaveChance: r3(a.leave / a.reads),
  });
  const pools = (id: string) => {
    const p = pool(id);
    return { open: poolRow(p.open), contested: poolRow(p.contested), bank: poolRow(p.bank), combo: poolRow(p.combo) };
  };

  const rivals = V8_RIVALS.map((r) => {
    const early = rk(r.id, REF_EARLY);
    const m = rk(r.id, REF_MID);
    return {
      id: r.id,
      venue: r.venue,
      tags: r.tags,
      ai: r.ai,
      vsMia: early ? rackRow(early) : undefined,
      vsSena: m ? rackRow(m) : undefined,
      pools: pools(r.id),
      spots: raw[`spot:${r.id}`],
    };
  });
  const early = EARLY.map((e) => ({ id: e.id, gate: e.gate, ai: prof(e.id), vsMia: rackRow(rk(e.id, REF_EARLY)!), pools: pools(e.id) }));

  // ---------------------------------------------------------------- checks
  type Chk = { venue: string; claim: string; pass: boolean; detail: string };
  const checks: Chk[] = [];
  const R = (id: string) => rivals.find((x) => x.id === id)!;
  /** pooled rack row for a rival: every rack it played, whichever reference */
  const pooled = (id: string): ReturnType<typeof rackRow> => {
    const parts = [rk(id, REF_EARLY), rk(id, REF_MID)].filter(Boolean) as RackStat[];
    const t = blank();
    for (const p of parts) for (const k of Object.keys(t) as (keyof RackStat)[]) t[k] += p[k];
    return rackRow(t);
  };
  const more = (venue: string, a: string, b: string, label: string, f: (id: string) => number, margin: number) => {
    const x = f(a);
    const y = f(b);
    checks.push({ venue, claim: `${a} ${label} more than ${b}`, pass: x > y + margin, detail: `${r3(x)} vs ${r3(y)} (margin ${margin})` });
  };
  // style metrics: decision shares (%) on the matching shared pool; pace and cut from every rack pot; leave from the open pool
  const bank = (id: string) => R(id).pools.bank.bankPct;
  const combo = (id: string) => R(id).pools.combo.comboPct;
  const safe = (id: string) => R(id).pools.contested.safetyPct;
  const power = (id: string) => pooled(id).potPower;
  const straight = (id: string) => pooled(id).potCut;
  const leave = (id: string) => R(id).pools.open.leaveChance;
  // Maple Rec
  more('maple-rec', 'benny', 'nell', 'tries banks', bank, 5);
  more('maple-rec', 'benny', 'nell', 'hits harder (planned pot power)', power, 0.01);
  more('maple-rec', 'nell', 'benny', 'picks straighter pots (mean cut cosine)', straight, 0.01);
  more('maple-rec', 'jo', 'benny', 'leaves a better next shot (Benny leaves it loose)', leave, 0.02);
  // Bowling Annex
  more('bowling-annex', 'milo', 'kitra', 'tries combinations', combo, 5);
  more('bowling-annex', 'milo', 'piper', 'tries combinations', combo, 5);
  more('bowling-annex', 'kitra', 'milo', 'hits harder (planned pot power)', power, 0.005);
  more('bowling-annex', 'piper', 'kitra', 'leaves a better next shot', leave, 0.02);
  // Brickworks
  more('brickworks', 'rue', 'cal', 'tries banks', bank, 5);
  more('brickworks', 'vera', 'rue', 'plays safeties', safe, 5);
  more('brickworks', 'vera', 'cal', 'plays safeties', safe, 5);
  more('brickworks', 'vera', 'cal', 'moves the cue ball further (Cal: compact stun leaves)', (id) => R(id).pools.open.cueTravel, 10);
  // Sunset Motel
  more('sunset-motel', 'marcel', 'skye', 'hits harder (Skye plays soft)', power, 0.01);
  more('sunset-motel', 'tali', 'skye', 'plays safeties', safe, 5);
  more('sunset-motel', 'marcel', 'skye', 'tries banks', bank, 5);
  // Cedar Lodge
  more('cedar-lodge', 'rhea', 'anton', 'plays safeties', safe, 5);
  more('cedar-lodge', 'rhea', 'hollis', 'plays safeties', safe, 5);
  more('cedar-lodge', 'hollis', 'anton', 'tries banks', bank, 5);
  more('cedar-lodge', 'anton', 'rhea', 'leaves a better next shot', leave, 0.01);
  // Marble Gallery
  more('marble-gallery', 'ivo', 'dahlia', 'tries combinations', combo, 5);
  more('marble-gallery', 'ivo', 'zuri', 'tries combinations', combo, 5);
  more('marble-gallery', 'dahlia', 'zuri', 'tries banks (Zuri avoids them)', bank, 5);
  more('marble-gallery', 'ivo', 'dahlia', 'hits harder (Dahlia: stop and draw)', power, 0.01);
  // Seabreak Ferry
  more('seabreak-ferry', 'bram', 'lark', 'plays safeties', safe, 5);
  more('seabreak-ferry', 'uma', 'lark', 'plays safeties (two-way)', safe, 5);
  more('seabreak-ferry', 'lark', 'uma', 'tries banks (rail routes)', bank, 5);
  // Gilded Hotel
  more('gilded-hotel', 'dorian', 'celeste', 'tries banks', bank, 5);
  more('gilded-hotel', 'esme', 'celeste', 'tries combinations', combo, 5);
  more('gilded-hotel', 'celeste', 'dorian', 'picks straighter pots (refuses thin cuts)', straight, 0.01);
  more('gilded-hotel', 'dorian', 'celeste', 'plays safeties', safe, 5);

  // difficulty: venue means of win rate against Mia (first two venues) and Sena (Bowling Annex onward)
  const venueMean = (v: string, f: (id: string) => number) => {
    const ids = V8_RIVALS.filter((r) => r.venue === v).map((r) => r.id);
    return ids.reduce((s, id) => s + f(id), 0) / ids.length;
  };
  const difficulty = VENUE_ORDER.map((v, i) => ({
    venue: v,
    vsMiaWinPct: i <= 1 ? r3(venueMean(v, (id) => R(id).vsMia!.winPct)) : null,
    vsSenaWinPct: i >= 1 ? r3(venueMean(v, (id) => R(id).vsSena!.winPct)) : null,
    potsPerShot: r3(venueMean(v, (id) => pooled(id).potsPerShot)),
    foulsPerRack: r3(venueMean(v, (id) => pooled(id).foulsPerRack)),
    meanAimDeg: r3(venueMean(v, (id) => R(id).ai.aim)),
  }));
  for (let i = 1; i < difficulty.length; i++) {
    const a = difficulty[i - 1];
    const b = difficulty[i];
    const pass = i === 1 ? b.vsMiaWinPct! > a.vsMiaWinPct! : b.vsSenaWinPct! > a.vsSenaWinPct!;
    checks.push({ venue: b.venue, claim: `${b.venue} is harder than ${a.venue}`, pass, detail: i === 1 ? `vs Mia ${b.vsMiaWinPct}% vs ${a.vsMiaWinPct}%` : `vs Sena ${b.vsSenaWinPct}% vs ${a.vsSenaWinPct}%` });
  }
  // accessibility: no stronger than the existing rivals at nearby gates (group mean), all measured against Mia
  const eWin = (ids: string[]) => ids.reduce((s, id) => s + early.find((e) => e.id === id)!.vsMia.winPct, 0) / ids.length;
  const cap280 = r3(eWin(['mara', 'leo', 'dani']));
  const cap420 = r3(eWin(['dex', 'ines']));
  for (const r of V8_RIVALS.filter((x) => x.venue === 'maple-rec'))
    checks.push({ venue: 'maple-rec', claim: `${r.id} is no stronger than the 280 XP rivals (Mara, Leo, Dani mean)`, pass: R(r.id).vsMia!.winPct <= cap280, detail: `${R(r.id).vsMia!.winPct}% vs ${cap280}%` });
  for (const r of V8_RIVALS.filter((x) => x.venue === 'bowling-annex'))
    checks.push({ venue: 'bowling-annex', claim: `${r.id} is no stronger than the 420 XP rivals (Dex, Ines mean)`, pass: R(r.id).vsMia!.winPct <= cap420, detail: `${R(r.id).vsMia!.winPct}% vs ${cap420}%` });

  const out = {
    generated: 'npx vite-node scripts/rival-check.ts ' + racks,
    racksPerPairing: racks,
    references: { early: REF_EARLY, mid: REF_MID },
    poolSizes: { open: shared.open.length, contested: shared.contested.length, bank: shared.bank.length, combo: shared.combo.length },
    seconds: Math.round((Date.now() - t0) / 1000),
    rivals,
    early,
    difficulty,
    checks,
  };
  writeFileSync('docs/v8-rivals.json', JSON.stringify(out, null, 1) + '\n');
  console.table(rivals.map((r) => ({ id: r.id, venue: r.venue, aim: r.ai.aim, miaWin: r.vsMia?.winPct, senaWin: r.vsSena?.winPct, pps: pooled(r.id).potsPerShot, fouls: pooled(r.id).foulsPerRack, bank: r3(bank(r.id)), combo: r3(combo(r.id)), safe: r3(safe(r.id)), pow: power(r.id), cut: straight(r.id), leave: leave(r.id) })));
  console.table(early.map((e) => ({ id: e.id, gate: e.gate, miaWin: e.vsMia.winPct, pps: e.vsMia.potsPerShot, fouls: e.vsMia.foulsPerRack })));
  console.table(difficulty);
  for (const c of checks) console.log(`${c.pass ? 'PASS' : 'FAIL'}  [${c.venue}] ${c.claim}: ${c.detail}`);
  console.log(`${checks.filter((c) => !c.pass).length} failing checks, ${out.seconds} s`);
}
