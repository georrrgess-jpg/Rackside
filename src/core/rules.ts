import type { Ball, SimEvent } from './physics';
import { Group, groupOf } from './table';

export type Side = 0 | 1;
export type BallInHand = 'none' | 'kitchen' | 'anywhere';

/** Rackside 8-ball house profile state. */
export interface RulesState {
  groups: [Group | null, Group | null];
  open: boolean;
  turn: Side;
  isBreak: boolean;
  bih: BallInHand;
  winner: -1 | Side;
}

export interface ShotCall {
  /** called pocket for the 8 (index 0..5) or -1 */
  pocket8: number;
  /** clearly marked safety: voluntarily ends the turn */
  safety: boolean;
  /** called bank pocket (ordinary called-bank goal) or -1 */
  bankPocket: number;
}

export type FoulReason = 'scratch' | 'no-contact' | 'wrong-first' | 'no-rail' | 'clock' | 'illegal-break';
export type LoseReason = 'early-8' | 'wrong-pocket' | '8-on-foul' | null;

export interface Judgement {
  foul: boolean;
  foulReason: FoulReason | null;
  legalBreak: boolean;
  goldenBreak: boolean;
  scratched: boolean;
  firstContact: number;
  potted: number[];
  pottedOwn: number[];
  assigned: Group | null;
  continueTurn: boolean;
  shooterWins: boolean;
  shooterLoses: boolean;
  loseReason: LoseReason;
  respot8: boolean;
  banks: number[];
  combos: number[];
  calledBank: boolean;
  safetyCalled: boolean;
  /** the cue ball touched a real cushion before its first ball contact */
  cueRailFirst: boolean;
  next: RulesState;
  /** ordered outcome events for feedback and stats */
  outcome: string[];
}

export function newRules(breaker: Side): RulesState {
  return { groups: [null, null], open: true, turn: breaker, isBreak: true, bih: 'kitchen', winner: -1 };
}

export function cloneRules(s: RulesState): RulesState {
  return { ...s, groups: [s.groups[0], s.groups[1]] };
}

function other(g: Group): Group {
  return g === 'solid' ? 'stripe' : 'solid';
}

/** Balls the shooter may legally contact first, given the table before the shot. */
export function legalTargets(s: RulesState, balls: Ball[], side: Side = s.turn): number[] {
  const on = balls.filter((b) => b.on && b.n !== 0);
  if (s.open || !s.groups[side]) return on.filter((b) => b.n !== 8).map((b) => b.n);
  const g = s.groups[side];
  const mine = on.filter((b) => groupOf(b.n) === g).map((b) => b.n);
  return mine.length ? mine : on.filter((b) => b.n === 8).map((b) => b.n);
}

/** True when the shooter's group is cleared and the 8 is the legal target. */
export function onEight(s: RulesState, balls: Ball[], side: Side = s.turn): boolean {
  if (s.open || !s.groups[side]) return false;
  const g = s.groups[side];
  return !balls.some((b) => b.on && groupOf(b.n) === g);
}

/**
 * Judge one stroke. `pre` is the settled table at cue contact, `post` the settled table after.
 * Pure: the same inputs always produce the same judgement.
 */
export function judge(state: RulesState, pre: Ball[], events: SimEvent[], post: Ball[], call: ShotCall, clockFoul = false): Judgement {
  const s = state;
  const side = s.turn;
  const opp: Side = side === 0 ? 1 : 0;
  const next = cloneRules(s);
  const outcome: string[] = [];

  const pks = events.filter((e) => e.t === 'pk') as Extract<SimEvent, { t: 'pk' }>[];
  const scratched = pks.some((e) => e.a === 0) || !post[0].on;
  const potted = pks.filter((e) => e.a !== 0).map((e) => e.a);
  const eightEv = pks.find((e) => e.a === 8);
  const firstHit = events.find((e) => e.t === 'bb' && (e.a === 0 || e.b === 0)) as Extract<SimEvent, { t: 'bb' }> | undefined;
  const firstContact = firstHit ? (firstHit.a === 0 ? firstHit.b : firstHit.a) : -1;

  // banks and combos (never on the break)
  const banks: number[] = [];
  const combos: number[] = [];
  if (!s.isBreak) {
    for (const pe of pks) {
      if (pe.a === 0) continue;
      const firstTouch = events.find((e) => e.t === 'bb' && (e.a === pe.a || e.b === pe.a)) as Extract<SimEvent, { t: 'bb' }> | undefined;
      if (!firstTouch) continue;
      const realRail = events.some((e) => e.t === 'cu' && e.a === pe.a && !e.j && e.k > firstTouch.k && e.k < pe.k);
      if (realRail) banks.push(pe.a);
      const partner = firstTouch.a === pe.a ? firstTouch.b : firstTouch.a;
      if (partner !== 0) combos.push(pe.a);
    }
  }

  const j: Judgement = {
    foul: false,
    foulReason: null,
    legalBreak: false,
    goldenBreak: false,
    scratched,
    firstContact,
    potted,
    pottedOwn: [],
    assigned: null,
    continueTurn: false,
    shooterWins: false,
    shooterLoses: false,
    loseReason: null,
    respot8: false,
    banks,
    combos,
    calledBank: false,
    safetyCalled: call.safety,
    cueRailFirst: !!firstHit && events.some((e) => e.t === 'cu' && e.a === 0 && !e.j && e.k < firstHit.k),
    next,
    outcome,
  };

  if (s.isBreak) {
    const railBalls = new Set<number>();
    for (const e of events) if (e.t === 'cu' && e.a !== 0) railBalls.add(e.a);
    const legal = potted.length > 0 || railBalls.size >= 4;
    j.legalBreak = legal && !scratched && firstContact >= 0;
    next.isBreak = false;
    next.open = true;
    if (eightEv && !scratched) {
      j.goldenBreak = true;
      j.shooterWins = true;
      next.winner = side;
      outcome.push('golden-break');
      return j;
    }
    if (eightEv && scratched) {
      j.respot8 = true;
      outcome.push('8-respot');
    }
    if (scratched || !legal || firstContact < 0) {
      j.foul = true;
      j.foulReason = scratched ? 'scratch' : 'illegal-break';
      next.turn = opp;
      next.bih = 'kitchen';
      outcome.push('break-foul');
      return j;
    }
    next.bih = 'none';
    const objPotted = potted.filter((n) => n !== 8);
    if (objPotted.length > 0) {
      j.continueTurn = true;
      outcome.push('break-pot');
    } else {
      next.turn = opp;
      outcome.push('break-dry');
    }
    return j;
  }

  // ordinary shot
  const targets = legalTargets(s, pre, side);
  const wasOn8 = onEight(s, pre, side);
  let foul: FoulReason | null = null;
  if (clockFoul) foul = 'clock';
  else if (scratched) foul = 'scratch';
  else if (firstContact < 0) foul = 'no-contact';
  else if (!targets.includes(firstContact)) foul = 'wrong-first';
  else {
    const anyPot = pks.length > 0;
    const railAfter = events.some((e) => e.t === 'cu' && firstHit && e.k > firstHit.k);
    if (!anyPot && !railAfter) foul = 'no-rail';
  }
  j.foul = foul !== null;
  j.foulReason = foul;

  if (eightEv) {
    if (wasOn8 && !j.foul && eightEv.p === call.pocket8) {
      j.shooterWins = true;
      next.winner = side;
      outcome.push('8-win');
    } else {
      j.shooterLoses = true;
      next.winner = opp;
      j.loseReason = !wasOn8 ? 'early-8' : j.foul ? '8-on-foul' : 'wrong-pocket';
      outcome.push('8-lose:' + j.loseReason);
    }
    return j;
  }

  // group assignment: first legal chronological group-ball pocket on a non-foul, non-safety shot
  if (s.open && !j.foul && !call.safety) {
    const first = pks.find((e) => groupOf(e.a) !== null);
    if (first) {
      const g = groupOf(first.a)!;
      next.groups = side === 0 ? [g, other(g)] : [other(g), g];
      next.open = false;
      j.assigned = g;
      outcome.push('assigned:' + g);
    }
  }
  const myGroup = next.groups[side];
  j.pottedOwn = s.open && !myGroup ? potted.filter((n) => n !== 8) : potted.filter((n) => groupOf(n) === myGroup);

  if (call.bankPocket >= 0 && !j.foul && firstContact > 0) {
    const pe = pks.find((e) => e.a === firstContact);
    j.calledBank = !!pe && pe.p === call.bankPocket && banks.includes(firstContact) && targets.includes(firstContact);
    if (j.calledBank) outcome.push('called-bank');
  }

  if (j.foul) {
    next.turn = opp;
    next.bih = 'anywhere';
    outcome.push('foul:' + foul);
    return j;
  }
  next.bih = 'none';
  if (call.safety) {
    next.turn = opp;
    outcome.push('safety');
    return j;
  }
  if (j.pottedOwn.length > 0) {
    j.continueTurn = true;
    outcome.push('continue');
  } else {
    next.turn = opp;
    outcome.push('miss');
  }
  return j;
}

/** Shot clock expiry: an ordinary foul without a stroke. */
export function judgeTimeout(state: RulesState): RulesState {
  const next = cloneRules(state);
  next.turn = state.turn === 0 ? 1 : 0;
  next.bih = state.isBreak ? 'kitchen' : 'anywhere';
  return next;
}
