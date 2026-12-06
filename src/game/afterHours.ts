/**
 * V11 After Hours gameplay: Leave Lines judging, the Midnight Board clock, the next objective and
 * Velvet's Comeback Racks. Pure and deterministic (docs/V11_RUNBOOK.md); no DOM.
 */
import { Ball, SimEvent, Strike, applyStrike, cloneBalls, run, strikeVec } from '../core/physics';
import { PHY } from '../core/table';
import { newRack } from '../core/match';
import { mixSeed } from '../core/rng';
import { PROFILES } from './ranked';
import { liveOk, type LiveMatch, type SaveData } from './save';
import { LEAVE_LAYOUTS, BOARD_CARDS, ENCOUNTERS, type LeaveLayout, type Medal } from './chapters-v11';
import type { Lesson } from './data';
import { judgeLesson, lessonBalls } from './lessons';
import { encounterUnlocked, leaveUnlocked } from './v11';
import type { LocalOpts, SandboxOpts, TurnShot } from './controller';
import type { ReviewShot } from '../ui/review';

export type { Medal };
export interface LeaveVerdict {
  medal: Medal;
  pot: boolean;
  foul: boolean;
  bank: boolean;
  end: { x: number; y: number };
  where: 'inner' | 'outer' | 'outside';
  /** left | right (as the player sees the table) | short | long (relative to the white's intended travel) */
  side: string;
  message: string;
}

// ---------------------------------------------------------------- Leave Lines
const cache = new WeakMap<LeaveLayout, Lesson>();
/** sandbox lesson whose success is exactly a Bronze (a legal pot, the bank rail, the called 8) */
export function leaveLesson(l: LeaveLayout): Lesson {
  let x = cache.get(l);
  if (!x) {
    const goal = l.kind === 'bank' ? ({ kind: 'bank', ball: l.ball, pocket: l.pocket } as const) : l.kind === 'eight' ? ({ kind: 'call8', pocket: l.call ?? l.pocket } as const) : ({ kind: 'pot', ball: l.ball, pocket: l.pocket } as const);
    x = { id: l.id, name: l.name, skill: 'Leave Lines', venue: 'vinyl-room', goal, text: l.tip, hint: l.hint, balls: [[0, l.cue[0], l.cue[1]], ...l.balls] };
    cache.set(l, x);
  }
  return x;
}

/** sandbox options for a layout: both zones stay drawn, the host gets the verdict right after the white stops */
export function leaveSandbox(l: LeaveLayout, o: { subtitle?: string; leaveLabel?: string; toggles?: [string, string][] } = {}): SandboxOpts {
  return {
    lesson: leaveLesson(l),
    title: l.name,
    subtitle: o.subtitle ?? 'Leave Lines',
    leaveLabel: o.leaveLabel,
    toggles: o.toggles,
    zones: [{ ...l.outer, color: 'rgba(73,228,210,1)' }, { ...l.inner, color: 'rgba(255,196,95,1)' }],
    delay: 60,
  };
}

const inZ = (p: { x: number; y: number }, z: { x: number; y: number; r: number }) => Math.hypot(p.x - z.x, p.y - z.y) <= z.r;
const phrase = (w: string) => (w === 'long' ? 'past the zone' : /^(a|b)/.test(w) ? `${w} the zone` : `${w} of the zone`);

/**
 * Word for where the white finished relative to a zone, as the player sees it: left/right follow the
 * screen (portrait puts table +y to the right), short/long follow the white's intended travel
 * (object ball to the zone centre), whichever offset is larger.
 */
function sideOf(l: LeaveLayout, e: { x: number; y: number }, z: { x: number; y: number }, portrait: boolean): string {
  const ob = l.balls.find((b) => b[0] === l.ball);
  const ox = ob ? ob[1] : l.cue[0];
  const oy = ob ? ob[2] : l.cue[1];
  const tx = z.x - ox;
  const ty = z.y - oy;
  const n = Math.hypot(tx, ty) || 1;
  const dx = e.x - z.x;
  const dy = e.y - z.y;
  const along = (dx * tx + dy * ty) / n;
  const across = (-dx * ty + dy * tx) / n;
  if (Math.abs(along) >= Math.abs(across) && n > 1) return along < 0 ? 'short' : 'long';
  // the perpendicular's screen direction: table +y is screen right (and +x up) in portrait
  const px = -ty / n;
  const py = tx / n;
  const sx = portrait ? py : px;
  const sy = portrait ? -px : py;
  return Math.abs(sx) >= Math.abs(sy) ? (across * sx < 0 ? 'left' : 'right') : across * sy < 0 ? 'above' : 'below';
}

/** Judge one Leave Lines stroke from the real physics events: pure, same result for the same stroke. */
export function judgeLeave(l: LeaveLayout, r: { events: SimEvent[]; post: Ball[]; call: number }, portrait = true): LeaveVerdict {
  const ev = r.events;
  const pks = ev.filter((e) => e.t === 'pk') as Extract<SimEvent, { t: 'pk' }>[];
  const first = ev.find((e) => e.t === 'bb' && (e.a === 0 || e.b === 0)) as Extract<SimEvent, { t: 'bb' }> | undefined;
  const fb = first ? (first.a === 0 ? first.b : first.a) : -1;
  const c = r.post[0];
  const scratch = pks.some((e) => e.a === 0) || !c.on;
  const ok = judgeLesson(leaveLesson(l), ev, r.post, { step: 0, call: r.call }).success;
  const pe = pks.find((e) => e.a === l.ball);
  const eight = l.kind === 'eight';
  const want = l.call ?? l.pocket;
  const badEight = eight && !!pe && (r.call !== want || pe.p !== want);
  const foul = scratch || fb !== l.ball || badEight;
  const bank = l.kind === 'bank' && ok;
  const end = { x: c.x, y: c.y };
  const medal: Medal = ok && !foul ? (inZ(end, l.inner) ? 3 : inZ(end, l.outer) ? 2 : 1) : 0;
  const where = medal === 3 ? 'inner' : medal === 2 ? 'outer' : 'outside';
  const side = medal === 3 ? 'inside' : sideOf(l, end, medal === 2 ? l.inner : l.outer, portrait);
  const m = medal
    ? `Clean pot · ${medal === 3 ? 'inside the zone. Gold!' : medal === 2 ? `${phrase(side).replace('the zone', 'the inner zone')}. Silver!` : `${phrase(side)}.`}`
    : scratch
      ? 'Scratch · no medal.'
      : fb < 0
        ? 'No contact · no medal.'
        : fb !== l.ball
          ? 'Wrong ball first · no medal.'
          : badEight
            ? `${r.call !== want ? 'Wrong call' : 'Wrong pocket'} · no medal.`
            : l.kind === 'bank' && pe && pe.p === l.pocket
              ? 'No cushion first · no bank.'
              : pe
                ? 'Wrong pocket · no medal.'
                : `Missed the pot · ${eight ? 'the 8' : 'ball'} stayed up.`;
  return { medal, pot: !!pe && pe.p === l.pocket, foul, bank, end, where, side, message: m };
}

/** headless stroke from the layout (the same simulate path as the lesson tests) */
export function playLeave(l: LeaveLayout, s: Strike, call = -1, portrait = true): { events: SimEvent[]; post: Ball[]; verdict: LeaveVerdict } {
  const post = lessonBalls(leaveLesson(l));
  applyStrike(post, strikeVec(s));
  const events = run(post).events;
  return { events, post, verdict: judgeLeave(l, { events, post, call: call < 0 && l.kind === 'eight' ? (l.call ?? l.pocket) : call }, portrait) };
}

// ---------------------------------------------------------------- Midnight Board clock
const EPOCH = Date.UTC(2026, 0, 5);
const WEEK = 604800000;
/** index of the spotlight card: whole UTC weeks from 2026-01-05, nonnegative modulo 4; a bad clock reads as week 0 */
export function boardSpotlight(nowMs: number): number {
  const w = Number.isFinite(nowMs) ? Math.floor((nowMs - EPOCH) / WEEK) : 0;
  return (((w % 4) + 4) % 4) | 0;
}

// ---------------------------------------------------------------- next objective
export interface Objective {
  kind: 'line' | 'encounter' | 'board';
  id: string;
  label: string;
  /** board: the card and slot (id is the slot's layout) */
  card?: string;
  slot?: number;
}
/** the one thing to do next: Velvet when unlocked, else the next layout, then unfinished board slots (spotlight first) */
export function nextObjective(s: SaveData, nowMs: number): Objective | null {
  try {
    if (!leaveUnlocked(s)) return null;
    const v = s.v11;
    const lines = v?.lines ?? {};
    const board = v?.board ?? {};
    const by = [...LEAVE_LAYOUTS].sort((a, b) => a.order - b.order);
    const done = (id: string) => (lines[id]?.best ?? 0) >= 1 || BOARD_CARDS.some((c) => c.layouts.some((x, i) => x === id && (board[c.id]?.[i] ?? 0) >= 1));
    const played = (id: string) => done(id) || (lines[id]?.tries ?? 0) > 0;
    const enc = ENCOUNTERS.find((e) => !(v?.wins ?? []).includes(e.id) && encounterUnlocked(s, e.id));
    if (enc) return { kind: 'encounter', id: enc.id, label: `Take on ${enc.name}` };
    const open = by.find((l) => !played(l.id)) ?? by.find((l) => !done(l.id));
    const spot = BOARD_CARDS[boardSpotlight(nowMs)];
    const cards = spot ? [spot, ...BOARD_CARDS.filter((c) => c !== spot)] : BOARD_CARDS;
    if ((v?.wins.length ?? 0) < ENCOUNTERS.length && open) return { kind: 'line', id: open.id, label: `Next: ${open.name}` };
    for (const c of cards) {
      const i = [0, 1, 2].find((k) => (board[c.id]?.[k] ?? 0) < 1);
      const l = i === undefined ? undefined : LEAVE_LAYOUTS.find((x) => x.id === c.layouts[i]);
      if (i !== undefined && l) return { kind: 'board', id: l.id, label: `${c.name} · ${l.name}`, card: c.id, slot: i };
    }
    return open ? { kind: 'line', id: open.id, label: `Next: ${open.name}` } : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- Velvet's Comeback Racks
export interface RackSnap {
  /** [x, y] of the white */
  cue: [number, number];
  /** [n, x, y] balls still up, the 8 included */
  balls: [number, number, number][];
  /** [player, Velvet] groups */
  groups: ['solid' | 'stripe', 'solid' | 'stripe'];
}
export interface EncounterDef {
  id: string;
  name: string;
  rating: 650 | 800 | 950;
}

/** the existing calibrated Ranked profile nearest a rating (650 -> mia-r1, 800 -> dex-r3, 950 -> vale-r5) */
export function velvetProfile(rating: number) {
  return PROFILES.reduce((a, p) => (Math.abs(p.rating - rating) < Math.abs(a.rating - rating) ? p : a));
}

/** the authored mid-rack state as a fresh, legal LiveMatch: the player shoots first; the same input always builds the same rack */
export function snapshotLive(id: string, sn: RackSnap, now = 0): LiveMatch {
  const core = newRack(`ah-${id}`, mixSeed(0xa11, ...[...id].map((c) => c.charCodeAt(0))), 0, 0);
  core.balls.forEach((b, n) => {
    const s = n ? sn.balls.find((x) => x[0] === n) : [0, sn.cue[0], sn.cue[1]];
    Object.assign(b, { x: s ? s[1] : -100, y: s ? s[2] : -100, vx: 0, vy: 0, ux: 0, uy: 0, es: 0, on: !!s, pk: s ? -1 : n % 6 });
  });
  core.rules = { groups: [sn.groups[0], sn.groups[1]], open: false, turn: 0, isBreak: false, bih: 'none', winner: -1 };
  core.shotNo = core.turnStartShot = 9;
  core.breakerOnlyTurn = false;
  core.stats.playerHadTurn = core.stats.rivalHadTurn = true;
  return { mode: 'versus', rivalId: 'local', venueId: 'vinyl-room', cupId: null, pinAtStart: null, core, startedAt: now };
}

/** problems that make a snapshot illegal (empty = a legal mid-rack table) */
export function snapshotProblems(sn: RackSnap): string[] {
  const out: string[] = [];
  const ns = sn.balls.map((b) => b[0]);
  if (new Set(ns).size !== ns.length || ns.some((n) => !Number.isInteger(n) || n < 1 || n > 15)) out.push('ball ids');
  if (!ns.includes(8)) out.push('the 8 must be live');
  const pts = [[0, sn.cue[0], sn.cue[1]], ...sn.balls];
  for (const [n, x, y] of pts) if (![x, y].every(Number.isFinite) || x < PHY.R || x > PHY.W - PHY.R || y < PHY.R || y > PHY.H - PHY.R) out.push(`ball ${n} off the cloth`);
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (Math.hypot(pts[i][1] - pts[j][1], pts[i][2] - pts[j][2]) < 2 * PHY.R) out.push(`balls ${pts[i][0]} and ${pts[j][0]} overlap`);
  return out;
}

/** a stored rack for an encounter, or null (other encounter, bad shape, wrong engine): never rerolled */
export function reviveLive(x: unknown, id: string): LiveMatch | null {
  try {
    const t = { ...(x as LiveMatch), mode: 'career' as const };
    return liveOk(t) && t.core.id === `ah-${id}` ? { ...t, mode: 'versus' } : null;
  } catch {
    return null;
  }
}

export interface AhResult {
  won: boolean;
  /** the last player stroke in Shot Review's own shape (null before the player shot) */
  last: ReviewShot | null;
  live: LiveMatch;
}
/**
 * LocalOpts for a Velvet rack. `live` resumes a stored rack (otherwise the authored start, which is also
 * the one-tap runback). `finish` fires once per start with the result; the rack is never settled by the
 * game (no rating, Cup, Career counters, coins or XP), so the feature commits the first win itself.
 */
export function velvetLocal(e: EncounterDef & { snapshot: RackSnap }, h: { live?: LiveMatch | null; save(l: LiveMatch): void; finish(r: AhResult): void; onLeave?(): void; onShot?(t: TurnShot): void; toggles?: [string, string][] }): LocalOpts {
  let last: ReviewShot | null = null;
  let fired = false;
  return {
    kind: 'afterhours',
    live: h.live ?? snapshotLive(e.id, e.snapshot, Date.now()),
    names: ['You', 'Velvet'],
    title: e.name,
    subtitle: 'After Hours · no rating change',
    leaveLabel: 'Leave · rack stays saved',
    ai: velvetProfile(e.rating).ai,
    toggles: h.toggles,
    save: h.save,
    onShot(t) {
      last = { pre: cloneBalls(t.pre), strike: { ...t.strike }, mode: 'versus', lessonId: null, step: 0 };
      h.onShot?.(t);
    },
    finish(live) {
      const r = live.core.result;
      if (fired || !r) return;
      fired = true;
      h.finish({ won: r.winner === 0 && r.reason !== 'conceded', last, live });
    },
    onLeave: h.onLeave,
  };
}
