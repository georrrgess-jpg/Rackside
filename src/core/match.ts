import { Ball, cloneBalls, rack, spot8, nearestFree, Sim, Strike, StrikeVec, strikeVecFor, applyStrike, run, canPlace } from './physics';
import { RulesState, Side, ShotCall, Judgement, newRules, judge, judgeTimeout, cloneRules } from './rules';
import { mixSeed } from './rng';
import { ENGINE_VERSION, HEAD_STRING, PHY, groupOf } from './table';

/** Per-rack participation and technique tallies used for awards and feedback. */
export interface RackStats {
  playerTurnsCompleted: number;
  playerLegalStrokes: number;
  playerStrokes: number;
  rivalStrokes: number;
  playerPots: number;
  calledBanks: number;
  banks: number;
  combos: number;
  fouls: number;
  rivalHadTurn: boolean;
  playerHadTurn: boolean;
  /** technique tracking (player shots only; committed at an eligible settlement) */
  curRun: number;
  bestRun: number;
  escapes: number;
  comboPots: number;
  safeties: number;
  pendingSafety: boolean;
  eightWin: boolean;
  /** V12: the most balls the player ever had left to clear beyond the rival's (after groups were set); read at ranked settlement for Comeback */
  deficit?: number;
}

export interface PendingShot {
  strike: Strike;
  vec: StrikeVec;
  call: ShotCall;
  pre: Ball[];
  rules: RulesState;
  side: Side;
  shotNo: number;
  engine: number;
}

export interface RackResult {
  winner: Side;
  reason: 'golden-break' | '8-win' | 'early-8' | 'wrong-pocket' | '8-on-foul' | 'conceded' | 'restart';
  /** the loser ended it with their own illegal 8 */
  selfInflicted: boolean;
  breakAndRun: boolean;
}

export interface MatchCore {
  engine: number;
  id: string;
  seed: number;
  rackNo: number;
  breaker: Side;
  balls: Ball[];
  rules: RulesState;
  shotNo: number;
  stats: RackStats;
  pending: PendingShot | null;
  result: RackResult | null;
  lastJudgement: Judgement | null;
  /** cue ball placement chosen during ball in hand (not yet committed) */
  turnStartShot: number;
  breakerOnlyTurn: boolean;
}

export function newStats(): RackStats {
  return {
    playerTurnsCompleted: 0,
    playerLegalStrokes: 0,
    playerStrokes: 0,
    rivalStrokes: 0,
    playerPots: 0,
    calledBanks: 0,
    banks: 0,
    combos: 0,
    fouls: 0,
    rivalHadTurn: false,
    playerHadTurn: false,
    curRun: 0,
    bestRun: 0,
    escapes: 0,
    comboPots: 0,
    safeties: 0,
    pendingSafety: false,
    eightWin: false,
    deficit: 0,
  };
}

export function newRack(id: string, seed: number, rackNo: number, breaker: Side): MatchCore {
  const s = mixSeed(seed, rackNo, 0x8b);
  return {
    engine: ENGINE_VERSION,
    id,
    seed,
    rackNo,
    breaker,
    balls: rack(s),
    rules: newRules(breaker),
    shotNo: 0,
    stats: newStats(),
    pending: null,
    result: null,
    lastJudgement: null,
    turnStartShot: 0,
    breakerOnlyTurn: true,
  };
}

/** Place the cue ball for ball in hand (snapped to the nearest legal spot). */
export function placeCueBall(m: MatchCore, x: number, y: number): { x: number; y: number } {
  const kitchen = m.rules.bih === 'kitchen';
  const others = m.balls.map((b) => (b.n === 0 ? { ...b, on: false } : b));
  const p = canPlace(others, x, y, kitchen) ? { x, y } : nearestFree(others, x, y, kitchen);
  const c = m.balls[0];
  c.on = true;
  c.pk = -1;
  c.x = p.x;
  c.y = p.y;
  c.vx = c.vy = c.ux = c.uy = c.es = 0;
  return p;
}

/** Make sure the cue ball is on the table at the start of a turn (after a scratch). */
export function ensureCueBall(m: MatchCore): void {
  if (!m.balls[0].on) {
    const kitchen = m.rules.bih === 'kitchen';
    placeCueBall(m, kitchen ? HEAD_STRING - 40 : PHY.W / 4, PHY.H / 2);
  }
}

/** Record the stroke at cue contact. The caller persists this before advancing. */
export function beginShot(m: MatchCore, strike: Strike, call: ShotCall): PendingShot {
  const p: PendingShot = {
    strike,
    vec: strikeVecFor(m.balls, strike),
    call,
    pre: cloneBalls(m.balls),
    rules: cloneRules(m.rules),
    side: m.rules.turn,
    shotNo: m.shotNo,
    engine: ENGINE_VERSION,
  };
  m.pending = p;
  applyStrike(m.balls, p.vec);
  return p;
}

/** Judge a finished stroke exactly once and advance the rack. */
export function resolveShot(m: MatchCore, sim: Sim, clockFoul = false): Judgement {
  const p = m.pending;
  if (!p) throw new Error('no pending shot');
  const j = judge(p.rules, p.pre, sim.events, m.balls, p.call, clockFoul);
  const st = m.stats;
  const playerShot = p.side === 0;
  if (playerShot) {
    st.playerStrokes++;
    st.playerHadTurn = true;
    if (!j.foul && !p.rules.isBreak && !j.shooterLoses) st.playerLegalStrokes++;
    st.playerPots += j.pottedOwn.length;
    if (j.calledBank) st.calledBanks++;
    st.banks += j.banks.length;
    st.combos += j.combos.length;
    if (!p.rules.isBreak) {
      const scoring = !j.foul && (j.pottedOwn.length > 0 || j.shooterWins);
      st.curRun = scoring ? st.curRun + 1 : 0;
      st.bestRun = Math.max(st.bestRun, st.curRun);
      if (!j.foul && !j.shooterLoses && j.cueRailFirst) st.escapes++;
      if (!j.foul && j.combos.some((n) => j.pottedOwn.includes(n) || (n === 8 && j.shooterWins))) st.comboPots++;
      st.pendingSafety = j.safetyCalled && !j.foul && j.potted.length === 0;
    }
    if (j.shooterWins && !j.goldenBreak) st.eightWin = true;
  } else {
    st.rivalStrokes++;
    st.rivalHadTurn = true;
    if (st.pendingSafety && (j.foul || j.cueRailFirst)) st.safeties++;
    st.pendingSafety = false;
    st.curRun = 0;
  }
  if (j.foul) st.fouls += playerShot ? 1 : 0;
  if (j.next.turn !== p.side) {
    m.breakerOnlyTurn = false;
    if (playerShot && j.next.winner < 0) st.playerTurnsCompleted++;
  }
  if (j.respot8) spot8(m.balls);
  m.rules = j.next;
  const g = j.next.groups;
  if (!j.next.open && g[0] && g[1]) {
    const left = (grp: string) => m.balls.filter((b) => b.on && b.n !== 0 && b.n !== 8 && groupOf(b.n) === grp).length;
    st.deficit = Math.max(st.deficit ?? 0, left(g[0]) - left(g[1]));
  }
  m.shotNo++;
  m.pending = null;
  m.lastJudgement = j;
  if (j.next.winner >= 0) {
    const w = j.next.winner as Side;
    const reason = j.goldenBreak ? 'golden-break' : j.shooterWins ? '8-win' : (j.loseReason ?? '8-win');
    m.result = {
      winner: w,
      reason: reason as RackResult['reason'],
      selfInflicted: j.shooterLoses,
      breakAndRun: j.shooterWins && m.breakerOnlyTurn && m.breaker === w,
    };
  } else {
    ensureCueBallIfNeeded(m);
  }
  return j;
}

function ensureCueBallIfNeeded(m: MatchCore) {
  if (!m.balls[0].on && m.rules.bih === 'none') m.rules.bih = 'anywhere';
}

/** Safety bound hit: return to the valid pre-shot snapshot with no judgement (logged by caller). */
export function abortPending(m: MatchCore): void {
  const p = m.pending;
  if (!p) return;
  m.balls = cloneBalls(p.pre);
  m.rules = cloneRules(p.rules);
  m.pending = null;
}

export function timeoutFoul(m: MatchCore): void {
  if (m.rules.turn === 0) m.stats.fouls++;
  m.rules = judgeTimeout(m.rules);
  m.breakerOnlyTurn = false;
  if (m.rules.turn === 1) m.stats.playerTurnsCompleted++;
}

/** Headless: play a stroke to the end (AI, tests, resume after reload). */
export function playHeadless(m: MatchCore, strike: Strike, call: ShotCall): Judgement {
  beginShot(m, strike, call);
  const sim = run(m.balls);
  return resolveShot(m, sim);
}

/** Resume a stroke saved at cue contact: restore the pre-shot table and finish it exactly once. */
export function finishPending(m: MatchCore): Judgement | null {
  const p = m.pending;
  if (!p) return null;
  m.balls = cloneBalls(p.pre);
  m.rules = cloneRules(p.rules);
  applyStrike(m.balls, p.vec);
  const sim = run(m.balls);
  return resolveShot(m, sim);
}

export function concede(m: MatchCore): void {
  m.result = { winner: 1, reason: 'conceded', selfInflicted: true, breakAndRun: false };
  m.pending = null;
}

export { judge };
