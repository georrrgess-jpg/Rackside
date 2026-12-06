/**
 * V11 Saved Shots: compact, versioned clips of a player stroke (starting table, stroke, call, final
 * white). A clip is saved only when the engine can restore its starting state, and practising it runs
 * in an isolated sandbox lesson (no payout, no match, no inventory, no rating).
 */
import { Ball, Strike } from '../core/physics';
import { ENGINE_VERSION, PHY } from '../core/table';
import { registerHook } from '../ui/plugins';
import type { ReviewShot } from '../ui/review';
import type { TurnShot } from './controller';
import type { Lesson } from './data';
import { setShotValidator } from './v11';

const WX = PHY.W * 10;
const HX = PHY.H * 10;
const TARGET = ['any ball but the 8', 'your solids (1-7)', 'your stripes (9-15)', 'the 8'];

/** positions are tenths of a table unit and the stroke is scaled integers, so a clip stays a few hundred bytes */
export interface SavedShot {
  /** assigned by the persisted sequence (addShot); 0 before saving */
  id: number;
  v: 1;
  /** engine version the clip was recorded on */
  e: number;
  /** balls on the table before the stroke: [n, x*10, y*10], the white (0) included */
  p: [number, number, number][];
  /** stroke: [angle*1e4 (0..2pi), power*1000, side spin*100, top spin*100] */
  s: [number, number, number, number];
  /** called pocket for the 8 (-1 = none) */
  c: number;
  /** legal target: 0 any but the 8, 1 solids, 2 stripes, 3 the 8 */
  t: number;
  /** white in hand before the stroke: 0 none, 1 kitchen, 2 anywhere */
  h: number;
  /** where the white finished (tenths), 0 when it dropped */
  z: [number, number] | 0;
  /** compact result label */
  l: string;
}

const int = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi;
const tenth = (x: number) => Math.round(x * 10);

const label = (t: TurnShot): string => {
  const pots = t.events.filter((e) => e.t === 'pk' && e.a !== 0).map((e) => (e as { a: number }).a);
  const sc = t.events.some((e) => e.t === 'pk' && e.a === 0) || !t.post[0].on;
  return `${pots.length ? `Potted ${pots.join(', ')}` : 'No pot'}${sc ? ' · Scratch' : ''}`.slice(0, 32);
};

/** the compact clip of a settled player stroke, or null when its starting state cannot be restored */
export function encodeShot(t: TurnShot): SavedShot | null {
  try {
    const on = t.pre.filter((b) => b.on);
    const k = t.strike;
    if (t.engine !== ENGINE_VERSION || t.rules.isBreak || !t.pre[0]?.on || on.length < 2 || !t.post[0]) return null;
    const p = on.map((b) => [b.n, tenth(b.x), tenth(b.y)] as [number, number, number]);
    const g = t.rules.groups[0];
    const out: SavedShot = {
      id: 0,
      v: 1,
      e: t.engine,
      p,
      s: [Math.round((((k.ang % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) * 1e4), Math.round(k.pow * 1000), Math.round(k.a * 100), Math.round(k.b * 100)],
      c: t.call.pocket8,
      t: t.rules.onEight ? 3 : t.rules.open || !g ? 0 : g === 'solid' ? 1 : 2,
      h: t.rules.bih === 'kitchen' ? 1 : t.rules.bih === 'anywhere' ? 2 : 0,
      z: t.post[0].on ? [tenth(t.post[0].x), tenth(t.post[0].y)] : 0,
      l: label(t),
    };
    return validateShot(out);
  } catch {
    return null;
  }
}

/** a clean copy of a stored clip, or null when any number, ball id, call or the version is not valid */
export function validateShot(x: unknown): SavedShot | null {
  try {
    const o = x as SavedShot;
    if (!o || typeof o !== 'object' || o.v !== 1 || !int(o.id, 0, 1e9) || !int(o.e, 0, 1e6) || !Array.isArray(o.p) || o.p.length < 2 || o.p.length > 16) return null;
    const ids = new Set<number>();
    for (const b of o.p) {
      if (!Array.isArray(b) || b.length !== 3 || !int(b[0], 0, 15) || !int(b[1], 0, WX) || !int(b[2], 0, HX) || ids.has(b[0])) return null;
      ids.add(b[0]);
    }
    const s = o.s;
    if (!ids.has(0) || !Array.isArray(s) || s.length !== 4 || !int(s[0], 0, 62832) || !int(s[1], 1, 1000) || !int(s[2], -100, 100) || !int(s[3], -100, 100)) return null;
    if (!int(o.c, -1, 5) || !int(o.t, 0, 3) || !int(o.h, 0, 2)) return null;
    if (o.z !== 0 && !(Array.isArray(o.z) && o.z.length === 2 && int(o.z[0], 0, WX) && int(o.z[1], 0, HX))) return null;
    if (typeof o.l !== 'string') return null;
    return { id: o.id, v: 1, e: o.e, p: o.p.map((b) => [b[0], b[1], b[2]]), s: [s[0], s[1], s[2], s[3]], c: o.c, t: o.t, h: o.h, z: o.z === 0 ? 0 : [o.z[0], o.z[1]], l: o.l.replace(/[^ -~·]/g, '').slice(0, 32) };
  } catch {
    return null;
  }
}

/** why a (valid) clip cannot be practised, for the UI; null when it loads */
export function clipProblem(x: unknown): string | null {
  const o = validateShot(x);
  return !o ? 'This clip is damaged, so it cannot be loaded. You can delete it.' : o.e !== ENGINE_VERSION ? 'This clip was saved on an older table engine and cannot be replayed exactly. You can delete it.' : null;
}

/** the original stroke */
export function shotStrike(s: SavedShot): Strike {
  return { ang: s.s[0] / 1e4, pow: s.s[1] / 1000, a: s.s[2] / 100, b: s.s[3] / 100 };
}

/** the isolated Practice copy: a sandbox lesson with no objective, so it can only ever be replayed */
export function restoreLesson(s: SavedShot): Lesson {
  return {
    id: `v11-shot-${s.id}`,
    name: 'Saved Shot',
    skill: 'Try This Shot',
    venue: 'vinyl-room',
    goal: { kind: 'free' },
    text: `Retake it. Legal target: ${TARGET[s.t]}.`,
    hint: s.l,
    balls: s.p.map(([n, x, y]) => [n, x / 10, y / 10] as [number, number, number]),
    place: s.h === 1 ? 'kitchen' : s.h === 2 ? 'anywhere' : undefined,
  };
}

/** original versus new white: distance in ball widths (null when either dropped) and one plain line */
export function compareEnds(s: SavedShot, post: Ball[]): { dist: number | null; text: string } {
  const now = post[0]?.on ? post[0] : null;
  if (!s.z || !now) return { dist: null, text: !s.z && !now ? 'The white dropped both times.' : now ? 'The white stayed up this time. It dropped before.' : 'The white dropped this time.' };
  const d = Math.round((Math.hypot(now.x - s.z[0] / 10, now.y - s.z[1] / 10) / (2 * PHY.R)) * 10) / 10;
  return { dist: d, text: d < 0.5 ? 'Same leave: within half a ball of the original.' : `The white finished ${d} ball widths from the original leave.` };
}

// ---------------------------------------------------------------- capture of the last player stroke
let last: SavedShot | null = null;
/** the last settled player stroke of a rack (memory only, like Shot Review's own copy) */
export function captureShot(t: TurnShot): void {
  last = encodeShot(t);
}
registerHook('turn-shot', (t) => captureShot(t as TurnShot));

/**
 * The clip for Shot Review's "Save Shot": pass the same ReviewShot the sheet shows (`app.lastShot`).
 * Null when that stroke has no restorable state (not a rack stroke, a break, an older engine).
 */
export function shotForReview(r: ReviewShot | null): SavedShot | null {
  const w = last?.p.find((b) => !b[0]);
  if (!r || !last || !w || !r.pre[0]?.on || w[1] !== tenth(r.pre[0].x) || w[2] !== tenth(r.pre[0].y)) return null;
  const k = shotStrike(last);
  const ang = ((r.strike.ang % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  return Math.abs(k.ang - ang) < 2e-4 && Math.abs(k.pow - r.strike.pow) < 2e-3 ? last : null;
}

setShotValidator((x) => !!validateShot(x));
