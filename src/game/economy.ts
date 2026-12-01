import { ECONOMY, VENUES, GOALS, goal, item, lesson, cup, BANK_BADGES, BRASS_RAIL_RACKS, rival, Venue, Slot } from './data';
import type { SaveData, LiveMatch, ResultSummary } from './save';
import type { Judgement } from '../core/rules';

export function clone<T>(x: T): T {
  return JSON.parse(JSON.stringify(x));
}

export function openVenues(xp: number): Venue[] {
  return VENUES.filter((v) => xp >= v.xp);
}
export function isVenueOpen(s: SaveData, id: string): boolean {
  const v = VENUES.find((x) => x.id === id);
  return !!v && s.xp >= v.xp;
}
export function nextVenue(xp: number): Venue | null {
  return VENUES.find((v) => v.xp > xp) ?? null;
}

export interface GoalView {
  id: string;
  name: string;
  value: number;
  need: number;
  done: boolean;
  label: string;
  desc: string;
  available: boolean;
}

export function goalView(s: SaveData, id: string): GoalView | null {
  const g = goal(id);
  if (!g) return null;
  const available = isVenueOpen(s, g.venue);
  let value = 0;
  let need = g.need;
  let done = false;
  let label = '';
  switch (g.kind) {
    case 'racks':
      done = s.owned.includes(g.reward);
      value = done ? need : Math.min(need, s.projects[id] ?? 0);
      label = done ? 'Earned' : `${value} / ${need} racks`;
      break;
    case 'coins':
      done = s.owned.includes(g.reward);
      value = done ? need : Math.min(need, s.coins);
      label = done ? 'Owned' : `${value} / ${need} coins`;
      break;
    case 'set': {
      const parts = ['brass-ferrule', 'brass-chalk', 'brass-rail'];
      value = parts.filter((p) => s.owned.includes(p)).length;
      done = value >= 3;
      const racks = Math.min(BRASS_RAIL_RACKS, s.projects[id] ?? 0);
      label = done ? 'Set complete' : `${value} / 3 parts · rail ${racks}/${BRASS_RAIL_RACKS} racks`;
      break;
    }
    case 'badge': {
      const nextBadge = BANK_BADGES.find((b) => !s.badges.includes(b.id));
      if (!nextBadge) {
        done = true;
        value = need = BANK_BADGES[BANK_BADGES.length - 1].need;
        label = 'All bank badges earned';
      } else {
        need = nextBadge.need;
        value = Math.min(need, s.calledBanks);
        label = `${nextBadge.name}: ${value} / ${need} called banks`;
      }
      break;
    }
  }
  return { id, name: g.name, value, need, done, label, desc: g.desc, available };
}

export function canPin(s: SaveData, id: string): boolean {
  const v = goalView(s, id);
  return !!v && v.available && !v.done;
}

export function pin(s: SaveData, id: string | null): SaveData {
  const n = clone(s);
  if (id === null || canPin(n, id)) n.pin = id;
  return n;
}

export interface Eligibility {
  eligible: boolean;
  win: boolean;
  reason: string;
}

/** Eligibility is separate from who won. Evaluated at final resolution. */
export function rackEligibility(live: LiveMatch): Eligibility {
  const r = live.core.result;
  if (!r) return { eligible: false, win: false, reason: 'The rack did not finish.' };
  if (r.reason === 'conceded') return { eligible: false, win: false, reason: 'Conceded racks do not pay.' };
  if (r.reason === 'restart') return { eligible: false, win: false, reason: 'Restarted racks do not pay.' };
  if (r.winner === 0) return { eligible: true, win: true, reason: 'Completed win.' };
  if (!r.selfInflicted) return { eligible: true, win: false, reason: 'Completed rack.' };
  const st = live.core.stats;
  if (st.playerTurnsCompleted >= ECONOMY.cutoffTurns || st.playerLegalStrokes >= ECONOMY.cutoffStrokes)
    return { eligible: true, win: false, reason: 'Completed rack.' };
  return {
    eligible: false,
    win: false,
    reason: `An early 8 pays once you have finished ${ECONOMY.cutoffTurns} turns or ${ECONOMY.cutoffStrokes} legal shots in the rack.`,
  };
}

function tipFor(j: Judgement | null, live: LiveMatch, win: boolean): string {
  const r = live.core.result;
  if (r?.reason === 'golden-break') return win ? 'Golden break: the 8 dropped on a clean break.' : 'The 8 dropped on their break. Nothing you could do.';
  if (r?.reason === 'early-8') return win ? 'Your rival pocketed the 8 early.' : 'The 8 went down before your group was cleared. Check the guide for the 8 before stroking.';
  if (r?.reason === 'wrong-pocket') return win ? 'Your rival sank the 8 in the wrong pocket.' : 'The 8 must drop in the called pocket. Tap a pocket to change the call.';
  if (r?.reason === '8-on-foul') return win ? 'Your rival fouled on the 8.' : 'A foul on the 8 loses the rack. Soften the stroke to keep the cue ball up.';
  if (win) return live.core.stats.fouls === 0 ? 'Clean rack: no fouls.' : 'Nice finish. Fewer fouls means fewer ball-in-hand chances for your rival.';
  if (j && j.banks.length) return 'Banks counted this rack. Call them for Bank Mastery.';
  return 'Losses still pay. Try the Academy to sharpen the shot that cost you.';
}

/**
 * Settle a finished rack exactly once: result, coins, XP, pin progress, badges, stats,
 * cup state and clearing the live match all happen in one new save object.
 */
export function settleRack(s0: SaveData, live: LiveMatch, now = Date.now()): { save: SaveData; summary: ResultSummary; duplicate: boolean } {
  const core = live.core;
  const id = `${core.id}:${core.rackNo}`;
  if (s0.processed.includes(id) && s0.lastResult?.id === id) {
    return { save: s0, summary: s0.lastResult, duplicate: true };
  }
  const s = clone(s0);
  const el = rackEligibility(live);
  const xpBefore = s.xp;
  const coins = el.eligible ? (el.win ? ECONOMY.win.coins : ECONOMY.loss.coins) : 0;
  const xp = el.eligible ? (el.win ? ECONOMY.win.xp : ECONOMY.loss.xp) : 0;
  s.coins += coins;
  s.xp += xp;
  const earned: string[] = [];

  // pinned project, using the pin recorded at rack start
  const pinId = live.pinAtStart;
  const pv0 = pinId ? goalView(s0, pinId) : null;
  if (el.eligible && pinId) {
    const g = goal(pinId);
    if (g?.kind === 'racks' && !s.owned.includes(g.reward)) {
      s.projects[pinId] = (s.projects[pinId] ?? 0) + 1;
      if (s.projects[pinId] >= g.need) {
        s.owned.push(g.reward);
        earned.push(g.reward);
      }
    }
    if (g?.kind === 'set' && !s.owned.includes('brass-rail')) {
      s.projects[pinId] = (s.projects[pinId] ?? 0) + 1;
      if (s.projects[pinId] >= BRASS_RAIL_RACKS) {
        s.owned.push('brass-rail');
        earned.push('brass-rail');
      }
    }
  }

  // mastery: confirmed only when an eligible rack finishes
  let badge: string | null = null;
  if (el.eligible && core.stats.calledBanks > 0) {
    s.calledBanks += core.stats.calledBanks;
    for (const b of BANK_BADGES) {
      if (!s.badges.includes(b.id) && s.calledBanks >= b.need) {
        s.badges.push(b.id);
        badge = b.id;
      }
    }
  }

  // stats
  if (el.eligible) {
    s.stats.racks++;
    if (el.win) s.stats.wins++;
    else s.stats.losses++;
    s.stats.pots += core.stats.playerPots;
    s.stats.banks += core.stats.banks;
    s.stats.combos += core.stats.combos;
    s.stats.fouls += core.stats.fouls;
    if (core.result?.breakAndRun && core.result.winner === 0) s.stats.breakAndRuns++;
    if (core.result?.reason === 'golden-break' && core.result.winner === 0) s.stats.goldenBreaks++;
  }

  // cups: ordinary awards per rack plus a one-time first-win bonus per venue cup
  let cupInfo: ResultSummary['cup'] = null;
  let trophy: string | null = null;
  let cupBonus = 0;
  if (live.mode === 'cup' && live.cupId && s.cupRun && s.cupRun.cupId === live.cupId) {
    const c = cup(live.cupId)!;
    const run = s.cupRun;
    const won = core.result?.winner === 0 && core.result.reason !== 'conceded';
    if (core.result?.reason === 'conceded') {
      cupInfo = { id: c.id, wins: run.wins, losses: run.losses, over: true, won: false };
      s.cupRun = null;
    } else {
      if (won) run.wins++;
      else run.losses++;
      run.rackNo++;
      const over = run.wins >= c.winsNeeded || run.losses >= c.winsNeeded;
      const cupWon = run.wins >= c.winsNeeded;
      cupInfo = { id: c.id, wins: run.wins, losses: run.losses, over, won: cupWon };
      if (cupWon) {
        if (!s.trophies.includes(c.trophy)) {
          s.trophies.push(c.trophy);
          trophy = c.trophy;
        }
        if (!s.cupsWon.includes(c.id)) {
          s.cupsWon.push(c.id);
          cupBonus = ECONOMY.cupFirstBonus;
          s.coins += cupBonus;
        }
      }
      if (over) s.cupRun = null;
    }
  } else if (live.mode !== 'cup') {
    s.nextBreaker = core.breaker === 0 ? 1 : 0;
  }

  const before = nextVenue(xpBefore);
  const venueOpened = before && s.xp >= before.xp ? before.id : null;
  const pv1 = pinId ? goalView(s, pinId) : null;
  const win = core.result?.winner === 0;
  const rv = rival(live.rivalId);
  const reasonConceded = core.result?.reason === 'conceded';
  const summary: ResultSummary = {
    id,
    kind: 'rack',
    mode: live.mode,
    outcome: reasonConceded ? 'conceded' : win ? 'win' : 'loss',
    title: reasonConceded ? 'Rack conceded' : win ? 'Rack won' : 'Rack complete',
    detail: reasonConceded ? 'No award for a conceded rack.' : el.eligible ? (win ? `You beat ${rv.name}.` : `${rv.name} took this one.`) : el.reason,
    eligible: el.eligible,
    coins: coins + cupBonus,
    xp,
    xpBefore,
    xpAfter: s.xp,
    venueOpened,
    goalId: pinId,
    goalBefore: pv0?.value ?? 0,
    goalAfter: pv1?.value ?? 0,
    goalNeed: pv1?.need ?? 0,
    goalDone: !!pv1?.done && !pv0?.done,
    earned,
    badge,
    trophy,
    cupBonus,
    cup: cupInfo,
    tip: tipFor(core.lastJudgement, live, win),
    rivalId: live.rivalId,
    lessonId: null,
  };
  // unpin a finished project so Home can suggest the next one
  if (pinId && pv1?.done) s.pin = null;
  s.processed.push(id);
  if (s.processed.length > 300) s.processed = s.processed.slice(-300);
  s.lastResult = summary;
  s.lastRival = live.rivalId;
  s.live = null;
  s.log.push(`${new Date(now).toISOString()} ${id} ${summary.outcome} +${summary.coins}c +${xp}xp`);
  if (s.log.length > 30) s.log = s.log.slice(-30);
  return { save: s, summary, duplicate: false };
}

/** Academy attempt. First clear pays once; repeats only improve records. */
export function settleLesson(s0: SaveData, lessonId: string, success: boolean, attemptId: string): { save: SaveData; summary: ResultSummary } {
  const s = clone(s0);
  const l = lesson(lessonId)!;
  const rec = s.lessons[lessonId] ?? { cleared: false, tries: 0, clears: 0 };
  rec.tries++;
  let coins = 0;
  let xp = 0;
  const earned: string[] = [];
  const first = success && !rec.cleared;
  const id = `lesson:${lessonId}:${attemptId}`;
  if (success && !s.processed.includes(id)) {
    rec.clears++;
    if (first) {
      rec.cleared = true;
      coins = ECONOMY.academyFirst.coins;
      xp = ECONOMY.academyFirst.xp;
      if (l.grantsPart && !s.owned.includes(l.grantsPart)) {
        s.owned.push(l.grantsPart);
        earned.push(l.grantsPart);
      }
    }
    s.processed.push(id);
  }
  s.lessons[lessonId] = rec;
  const xpBefore = s.xp;
  s.coins += coins;
  s.xp += xp;
  const before = nextVenue(xpBefore);
  const summary: ResultSummary = {
    id,
    kind: 'lesson',
    mode: 'academy',
    outcome: success ? 'cleared' : 'missed',
    title: success ? (first ? 'Lesson cleared' : 'Cleared again') : 'Not yet',
    detail: success ? (first ? 'First clear pays once.' : 'Repeat clears improve your record. No coins for repeats.') : 'Try again. Retries are free.',
    eligible: first,
    coins,
    xp,
    xpBefore,
    xpAfter: s.xp,
    venueOpened: before && s.xp >= before.xp ? before.id : null,
    goalId: s.pin,
    goalBefore: 0,
    goalAfter: 0,
    goalNeed: 0,
    goalDone: false,
    earned,
    badge: null,
    trophy: null,
    cupBonus: 0,
    cup: null,
    tip: l.hint,
    rivalId: null,
    lessonId,
  };
  return { save: s, summary };
}

export type BuyResult = { ok: true; save: SaveData } | { ok: false; reason: string };

export function buy(s0: SaveData, itemId: string): BuyResult {
  const it = item(itemId);
  if (!it) return { ok: false, reason: 'Unknown item.' };
  if (s0.owned.includes(itemId)) return { ok: false, reason: 'Already owned.' };
  if (it.price <= 0) return { ok: false, reason: 'This one is earned, not bought.' };
  if (!isVenueOpen(s0, it.venue)) return { ok: false, reason: `Opens with ${VENUES.find((v) => v.id === it.venue)?.name}.` };
  if (s0.coins < it.price) return { ok: false, reason: `Needs ${it.price - s0.coins} more coins.` };
  const s = clone(s0);
  s.coins -= it.price;
  s.owned.push(itemId);
  return { ok: true, save: s };
}

export function equip(s0: SaveData, itemId: string): SaveData {
  const it = item(itemId);
  if (!it || !s0.owned.includes(itemId)) return s0;
  const s = clone(s0);
  s.equipped[it.slot] = itemId;
  return s;
}

export function unequip(s0: SaveData, slot: Slot): SaveData {
  if (slot === 'cue' || slot === 'felt') return s0;
  const s = clone(s0);
  s.equipped[slot] = null;
  return s;
}

/** The one current target shown on Home and Results. */
export function currentTarget(s: SaveData): GoalView | null {
  if (s.pin) {
    const v = goalView(s, s.pin);
    if (v && !v.done) return v;
  }
  return null;
}

export function suggestedGoal(s: SaveData): string | null {
  for (const g of GOALS) if (canPin(s, g.id)) return g.id;
  return null;
}

export function nextUnlockText(s: SaveData): string {
  const v = nextVenue(s.xp);
  if (!v) return 'Every venue is open.';
  return `${v.name} opens at ${v.xp} XP · ${v.xp - s.xp} to go`;
}
