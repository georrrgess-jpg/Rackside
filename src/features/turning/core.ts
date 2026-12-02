/**
 * Turning Point: pick the one player decision that changed a finished rack, rebuild it as an
 * isolated practice table, and compare a retry with what really happened.
 *
 * Pure logic only (no DOM): candidate capture, selection criteria, compact storage + validation,
 * deterministic replay, foul classification, cue-ball leave analysis and the comparison text.
 */
import { ENGINE_VERSION, PHY, POCKETS, groupOf } from '../../core/table';
import { Ball, Strike, SimEvent, makeBall, applyStrike, strikeVec, run } from '../../core/physics';
import { pathClear } from '../../core/geometry';
import type { Lesson } from '../../game/data';
import type { TurnShot } from '../../game/controller';

const R = PHY.R;

export type MomentKind = 'eight-loss' | 'scratch' | 'foul' | 'run-end' | 'missed-clearance' | 'bad-leave';
export type Group = 'solid' | 'stripe';

/** what one stroke produced, in comparable terms */
export interface Outcome {
  /** own-group balls potted (or any ball while the table was open) */
  pots: number[];
  foul: 'scratch' | 'no-contact' | 'wrong-first' | 'no-rail' | null;
  /** potted the 8: true = legally (on the 8, no foul), false = loses the rack, null = 8 stayed up */
  eight: boolean | null;
  /** makeable shots the cue ball leaves (clear line to an own ball that has a clear path to a pocket) */
  leaveShots: number;
  /** distance from the cue ball to the nearest target ball (table units), -1 when none or scratched */
  leaveDist: number;
}

/** a compact, replayable snapshot of one player decision */
export interface Moment {
  v: 1;
  engine: number;
  matchId: string;
  shotNo: number;
  kind: MomentKind;
  score: number;
  /** why it was chosen, one plain sentence */
  why: string;
  /** on-table balls before the stroke: [n, x, y] at full precision so the replay is exact */
  pre: [number, number, number][];
  strike: Strike;
  call8: number;
  guide: 'full' | 'short' | 'pro';
  bih: 'none' | 'kitchen' | 'anywhere';
  /** the player's group before the stroke (null while the table was open) */
  group: Group | null;
  onEight: boolean;
  /** consecutive scoring visits before this stroke in the player's turn */
  runBefore: number;
  result: Outcome;
}

/** persisted in save.ext.turning */
export interface Stored {
  v: 1;
  /** ResultSummary.id the moment belongs to */
  resultId: string;
  moment: Moment;
  retries: number;
  /** best retry so far (by the same score used in compare) */
  bestRetry: Outcome | null;
}

// ---------------------------------------------------------------- outcome analysis
const KIND_LABEL: Record<MomentKind, string> = {
  'eight-loss': 'Lost on the 8',
  scratch: 'Scratch',
  foul: 'Foul',
  'run-end': 'Run ended',
  'missed-clearance': 'Missed clearance',
  'bad-leave': 'Pot without a leave',
};
export function kindLabel(k: MomentKind): string {
  return KIND_LABEL[k];
}

/** balls the player wants to hit next with this layout and group */
export function targetsFor(balls: Ball[], group: Group | null, onEight: boolean): number[] {
  if (onEight) return balls[8]?.on ? [8] : [];
  const own = balls.filter((b) => b.on && b.n !== 0 && b.n !== 8 && (group ? groupOf(b.n) === group : true)).map((b) => b.n);
  if (own.length) return own;
  return balls[8]?.on ? [8] : [];
}

/** makeable shots from the cue ball's resting place, and distance to the nearest target */
export function analyseLeave(balls: Ball[], targets: number[]): { shots: number; dist: number } {
  const c = balls[0];
  if (!c || !c.on) return { shots: 0, dist: -1 };
  let shots = 0;
  let dist = -1;
  for (const n of targets) {
    const t = balls[n];
    if (!t || !t.on) continue;
    const d = Math.hypot(t.x - c.x, t.y - c.y);
    if (dist < 0 || d < dist) dist = d;
    if (!pathClear(balls, c.x, c.y, t.x, t.y, [0, n])) continue;
    const ax = (t.x - c.x) / (d || 1);
    const ay = (t.y - c.y) / (d || 1);
    for (const P of POCKETS) {
      const px = P.mx - t.x;
      const py = P.my - t.y;
      const pl = Math.hypot(px, py) || 1;
      // cut no thinner than about 65 degrees, and a clear lane to the pocket mouth
      if ((ax * px + ay * py) / pl < Math.cos((65 * Math.PI) / 180)) continue;
      if (!pathClear(balls, t.x, t.y, P.mx, P.my, [0, n], 2 * R - 1)) continue;
      shots++;
      break;
    }
  }
  return { shots, dist: Math.round(dist) };
}

/**
 * Classify one stroke from its events, the way the rules would (scratch, no contact, wrong first ball,
 * no rail), plus pots, the 8 and the cue-ball leave. Used for both the original and every retry.
 */
/** call8: the pocket called for the 8 (-1 when no call was made, as in a practice retake) */
export function classify(events: SimEvent[], post: Ball[], group: Group | null, onEight: boolean, call8 = -1): Outcome {
  const pks = events.filter((e) => e.t === 'pk') as Extract<SimEvent, { t: 'pk' }>[];
  const first = events.find((e) => e.t === 'bb' && (e.a === 0 || e.b === 0)) as Extract<SimEvent, { t: 'bb' }> | undefined;
  const fb = first ? (first.a === 0 ? first.b : first.a) : -1;
  const scratched = pks.some((e) => e.a === 0) || !post[0]?.on;
  const legalFirst = (n: number) => (onEight ? n === 8 : group ? groupOf(n) === group : n !== 8);
  let foul: Outcome['foul'] = null;
  if (scratched) foul = 'scratch';
  else if (fb < 0) foul = 'no-contact';
  else if (!legalFirst(fb)) foul = 'wrong-first';
  else if (!pks.length && !events.some((e) => e.t === 'cu' && first && e.k > first.k)) foul = 'no-rail';
  const pottedNums = pks.filter((e) => e.a !== 0).map((e) => e.a);
  const pots = pottedNums.filter((n) => n !== 8 && (group ? groupOf(n) === group : true));
  const pk8 = pks.find((e) => e.a === 8);
  const eight = pk8 ? onEight && !foul && (call8 < 0 || pk8.p === call8) : null;
  // after the stroke the player's group may have just been assigned by the first pot
  const g2 = group ?? (pots.length ? groupOf(pots[0]) : null);
  const ownLeft = post.some((b) => b.on && b.n !== 0 && b.n !== 8 && (g2 ? groupOf(b.n) === g2 : true));
  const lv = analyseLeave(post, targetsFor(post, g2 as Group | null, onEight || (!!g2 && !ownLeft)));
  return { pots, foul, eight, leaveShots: foul === 'scratch' ? 0 : lv.shots, leaveDist: foul === 'scratch' ? -1 : lv.dist };
}

/** one number for "how good was this stroke", used to rank retries */
export function outcomeScore(o: Outcome): number {
  if (o.eight === false) return -100;
  if (o.eight === true) return 100;
  let s = 0;
  if (o.foul) s -= 40;
  s += o.pots.length * 25;
  if (o.pots.length && !o.foul) s += Math.min(3, o.leaveShots) * 6;
  return s;
}

// ---------------------------------------------------------------- candidate capture and selection
/** turn a settled shot into a scored candidate, or null when it teaches nothing */
export function candidateFrom(shot: TurnShot, runBefore: number): Moment | null {
  const j = shot.judgement;
  const r = shot.rules;
  if (r.isBreak || shot.engine !== ENGINE_VERSION) return null;
  const group = (r.groups[0] === 'solid' || r.groups[0] === 'stripe' ? r.groups[0] : null) as Group | null;
  const onEight = r.onEight;
  const result = classify(shot.events, shot.post, group, onEight, shot.call.pocket8);
  const ownBefore = shot.pre.filter((b) => b.on && b.n !== 0 && b.n !== 8 && (group ? groupOf(b.n) === group : false)).length;
  let kind: MomentKind | null = null;
  let score = 0;
  let why = '';
  if (j.shooterLoses) {
    kind = 'eight-loss';
    score = 100;
    why = j.loseReason === 'early-8' ? 'The 8 went down before your group was clear, which loses the rack.' : j.loseReason === 'wrong-pocket' ? 'The 8 dropped in a pocket you did not call.' : 'The 8 went down on a foul, which loses the rack.';
  } else if (j.foul && j.foulReason === 'scratch') {
    kind = 'scratch';
    score = 70 + (runBefore >= 2 ? 10 : 0) + (onEight ? 10 : 0);
    why = runBefore >= 2 ? `The cue ball dropped and ended a run of ${runBefore}, handing over ball in hand.` : 'The cue ball dropped, handing your rival ball in hand.';
  } else if (j.foul && !j.safetyCalled && j.foulReason !== 'clock') {
    kind = 'foul';
    score = 60 + (onEight ? 10 : 0);
    why = j.foulReason === 'wrong-first' ? 'The cue ball hit the wrong ball first: a foul and ball in hand.' : j.foulReason === 'no-contact' ? 'The cue ball missed everything: a foul and ball in hand.' : 'Nothing reached a cushion after contact: a foul and ball in hand.';
  } else if (!j.foul && !j.safetyCalled && j.pottedOwn.length === 0 && !j.shooterWins) {
    if (onEight || (group && ownBefore <= 3)) {
      kind = 'missed-clearance';
      score = 50 + (onEight ? 15 : 0) + runBefore * 3;
      why = onEight ? 'You were on the 8 and it stayed up.' : `You had ${ownBefore} left to clear and the pot stayed up.`;
    } else if (runBefore >= 2) {
      kind = 'run-end';
      score = 45 + runBefore * 3;
      why = `A run of ${runBefore} ended with a missed pot.`;
    }
  } else if (!j.foul && j.pottedOwn.length > 0 && j.continueTurn && result.leaveShots === 0 && targetsFor(shot.post, group ?? (j.next.groups[0] as Group | null), false).length > 0) {
    kind = 'bad-leave';
    score = 45 + (group && ownBefore <= 4 ? 5 : 0);
    why = 'The pot went in, but the cue ball stopped with no clear shot at your next ball.';
  }
  if (!kind) return null;
  return {
    v: 1,
    engine: shot.engine,
    matchId: shot.matchId,
    shotNo: shot.shotNo,
    kind,
    score,
    why,
    pre: shot.pre.filter((b) => b.on).map((b) => [b.n, b.x, b.y]),
    strike: { ang: shot.strike.ang, pow: shot.strike.pow, a: shot.strike.a, b: shot.strike.b },
    call8: shot.call.pocket8,
    guide: shot.guide,
    bih: (r.bih === 'kitchen' || r.bih === 'anywhere' ? r.bih : 'none') as Moment['bih'],
    group,
    onEight,
    runBefore,
    result,
  };
}

/** minimum score for a moment to be worth offering */
export const MEANINGFUL = 45;
export const MAX_CANDIDATES = 6;

/** keep the six strongest candidates (ties: the later shot, closer to the outcome) */
export function keepBest(list: Moment[], c: Moment): Moment[] {
  const out = [...list, c].sort((a, b) => b.score - a.score || b.shotNo - a.shotNo);
  return out.slice(0, MAX_CANDIDATES);
}
export function pick(list: Moment[]): Moment | null {
  const best = [...list].sort((a, b) => b.score - a.score || b.shotNo - a.shotNo)[0];
  return best && best.score >= MEANINGFUL ? best : null;
}

/** running count of consecutive scoring player shots in the current visit */
export function nextRun(run: number, shot: TurnShot): number {
  const j = shot.judgement;
  if (shot.rules.isBreak) return 0;
  return !j.foul && j.pottedOwn.length > 0 && j.continueTurn ? run + 1 : 0;
}

// ---------------------------------------------------------------- replay and practice table
/** fresh, at-rest balls from a moment (exactly what the sandbox builds) */
export function momentBalls(m: Moment): Ball[] {
  const B: Ball[] = [];
  for (let n = 0; n <= 15; n++) {
    const b = makeBall(n, -100, -100);
    b.on = false;
    B[n] = b;
  }
  for (const [n, x, y] of m.pre) B[n] = makeBall(n, x, y);
  return B;
}
/** replay a stroke from the moment's layout: deterministic */
export function replay(m: Moment, strike: Strike = m.strike): { post: Ball[]; events: SimEvent[] } {
  const B = momentBalls(m);
  applyStrike(B, strikeVec(strike));
  const sim = run(B);
  return { post: B, events: sim.events };
}

/** the isolated practice table for the sandbox */
export function momentLesson(m: Moment): Lesson {
  const target = m.onEight ? 'the 8' : m.group ? `your ${m.group === 'solid' ? 'solids (1-7)' : 'stripes (9-15)'}` : 'any ball but the 8';
  return {
    id: `tp-${m.matchId}-${m.shotNo}`,
    name: 'Turning Point',
    skill: kindLabel(m.kind),
    venue: 'neighborhood',
    goal: { kind: 'free' },
    text: `Retake shot ${m.shotNo + 1}. Legal target: ${target}.`,
    hint: m.why,
    balls: m.pre.map(([n, x, y]) => [n, x, y] as [number, number, number]),
    guideMax: m.guide,
    place: m.bih === 'none' ? undefined : m.bih,
  };
}

// ---------------------------------------------------------------- comparison
function describe(o: Outcome): string {
  if (o.eight === true) return 'Potted the 8';
  if (o.eight === false) return 'The 8 went down illegally';
  const foul = o.foul === 'scratch' ? 'Scratch' : o.foul === 'no-contact' ? 'Missed everything' : o.foul === 'wrong-first' ? 'Wrong ball first' : o.foul === 'no-rail' ? 'No cushion after contact' : '';
  const pot = o.pots.length ? `Potted the ${o.pots.join(', ')}` : 'No pot';
  return foul ? `${pot} · ${foul}` : pot;
}
export function leaveText(o: Outcome): string {
  if (o.foul === 'scratch' || o.eight !== null) return '—';
  if (o.leaveShots === 0) return o.leaveDist < 0 ? 'No target left' : 'No clear shot';
  return o.leaveShots === 1 ? '1 makeable shot' : `${o.leaveShots} makeable shots`;
}
export function potText(o: Outcome): string {
  if (o.eight === true) return 'The 8, legally';
  if (o.eight === false) return 'The 8 (loses)';
  return o.pots.length ? `The ${o.pots.join(', ')}` : 'Nothing';
}
export function foulText(o: Outcome): string {
  return o.foul === 'scratch' ? 'Scratch' : o.foul === 'no-contact' ? 'No contact' : o.foul === 'wrong-first' ? 'Wrong ball first' : o.foul === 'no-rail' ? 'No cushion' : 'Clean';
}

export interface Comparison {
  better: boolean;
  same: boolean;
  /** one observed difference */
  difference: string;
  /** one actionable tip */
  tip: string;
}

/** compare a retry with the original: one difference, one tip */
export function compare(m: Moment, retry: Outcome, strike: Strike): Comparison {
  const o = m.result;
  const so = outcomeScore(o);
  const sr = outcomeScore(retry);
  const better = sr > so;
  const same = sr === so && o.foul === retry.foul && o.pots.length === retry.pots.length;
  let difference: string;
  if (o.foul && !retry.foul) difference = `This time the stroke was clean: no ${foulText(o).toLowerCase()}.`;
  else if (!o.foul && retry.foul) difference = `The retry fouled (${foulText(retry).toLowerCase()}) where the original did not.`;
  else if (retry.eight === true && o.eight !== true) difference = 'This time the 8 went down legally.';
  else if (retry.pots.length > o.pots.length) difference = `You potted ${retry.pots.length > 1 ? `${retry.pots.length} balls` : `the ${retry.pots[0]}`} where the original potted ${o.pots.length ? o.pots.length : 'nothing'}.`;
  else if (retry.pots.length < o.pots.length) difference = 'The original potted more than this retry.';
  else if (retry.leaveShots !== o.leaveShots) difference = `The cue ball left ${retry.foul ? 'your rival ' : ''}${leaveText(retry).toLowerCase()} instead of ${leaveText(o).toLowerCase()}.`;
  else difference = describe(retry) === describe(o) ? 'Same result as the original.' : `${describe(retry)} (original: ${describe(o).toLowerCase()}).`;
  // one tip, aimed at what still went wrong (or what fixed it)
  let tip: string;
  const f = retry.foul ?? (better ? null : o.foul);
  if (f === 'scratch') tip = strike.b > 0.2 ? 'Follow carries the cue ball on toward the pocket: try centre ball or a touch of draw.' : strike.pow > 0.6 ? 'Take some pace off: a softer stroke keeps the cue ball from running into a pocket.' : 'Watch the white path line: if it heads for a pocket, change the angle or add a touch of draw.';
  else if (f === 'wrong-first') tip = 'Check that the aim line lands on your own group first; tap the target ball to aim straight at it.';
  else if (f === 'no-contact') tip = 'Use the fine-aim wheel to settle the ghost ball on the target before you pull.';
  else if (f === 'no-rail') tip = 'Hit a little firmer: after contact, some ball has to reach a cushion.';
  else if (retry.eight === false || o.eight === false) tip = 'Clear your group before the 8, and only shoot the 8 into the pocket you called.';
  else if (!retry.pots.length && (m.kind === 'missed-clearance' || m.kind === 'run-end')) tip = 'Medium pace holds the line better than power; let the green pocket glow confirm the angle.';
  else if (retry.pots.length && retry.leaveShots === 0) tip = 'Plan the leave: top spin rolls the cue ball forward, draw pulls it back toward you.';
  else if (better) tip = 'That is the shot. Retake it a couple more times to make it repeatable.';
  else tip = 'Think one ball ahead: pick where the cue ball should stop, then choose the spin and pace that gets it there.';
  return { better, same, difference, tip };
}

// ---------------------------------------------------------------- storage
const okNum = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

function validOutcome(o: unknown): o is Outcome {
  if (!o || typeof o !== 'object') return false;
  const r = o as Outcome;
  return Array.isArray(r.pots) && r.pots.every((n) => Number.isInteger(n) && n >= 1 && n <= 15) && (r.foul === null || ['scratch', 'no-contact', 'wrong-first', 'no-rail'].includes(r.foul)) && (r.eight === null || typeof r.eight === 'boolean') && okNum(r.leaveShots, 0, 15) && okNum(r.leaveDist, -1, 2000);
}

/** validate a stored moment (anything from storage is untrusted data) */
export function validMoment(m: unknown): m is Moment {
  if (!m || typeof m !== 'object') return false;
  const x = m as Moment;
  if (x.v !== 1 || x.engine !== ENGINE_VERSION || typeof x.matchId !== 'string' || x.matchId.length > 80) return false;
  if (!Number.isInteger(x.shotNo) || x.shotNo < 0 || x.shotNo > 500) return false;
  if (!(x.kind in KIND_LABEL) || !okNum(x.score, 0, 200) || typeof x.why !== 'string' || x.why.length > 200) return false;
  if (!Array.isArray(x.pre) || x.pre.length < 2 || x.pre.length > 16) return false;
  const seen = new Set<number>();
  for (const p of x.pre) {
    if (!Array.isArray(p) || p.length !== 3) return false;
    const [n, px, py] = p;
    if (!Number.isInteger(n) || n < 0 || n > 15 || seen.has(n)) return false;
    seen.add(n);
    if (!okNum(px, -R, PHY.W + R) || !okNum(py, -R, PHY.H + R)) return false;
  }
  if (!seen.has(0)) return false;
  const s = x.strike;
  if (!s || !okNum(s.ang, -10, 10) || !okNum(s.pow, 0, 1) || !okNum(s.a, -1, 1) || !okNum(s.b, -1, 1)) return false;
  if (!Number.isInteger(x.call8) || x.call8 < -1 || x.call8 > 5) return false;
  if (!['full', 'short', 'pro'].includes(x.guide) || !['none', 'kitchen', 'anywhere'].includes(x.bih)) return false;
  if (!(x.group === null || x.group === 'solid' || x.group === 'stripe') || typeof x.onEight !== 'boolean') return false;
  if (!Number.isInteger(x.runBefore) || x.runBefore < 0 || x.runBefore > 15) return false;
  return validOutcome(x.result);
}

export function readStored(ext: Record<string, unknown> | undefined): Stored | null {
  const v = ext?.turning as Stored | undefined;
  if (!v || typeof v !== 'object' || v.v !== 1 || typeof v.resultId !== 'string' || v.resultId.length > 120) return null;
  if (!validMoment(v.moment)) return null;
  if (!Number.isInteger(v.retries) || v.retries < 0) return null;
  if (v.bestRetry !== null && !validOutcome(v.bestRetry)) return null;
  return v;
}

/**
 * Record a retry. Touches only ext.turning (retry count and best result): never rating, match,
 * quests, coins or XP.
 */
export function recordRetry(ext: Record<string, unknown>, retry: Outcome): Stored | null {
  const st = readStored(ext);
  if (!st) return null;
  const next: Stored = { ...st, retries: st.retries + 1, bestRetry: !st.bestRetry || outcomeScore(retry) > outcomeScore(st.bestRetry) ? retry : st.bestRetry };
  ext.turning = next;
  return next;
}
