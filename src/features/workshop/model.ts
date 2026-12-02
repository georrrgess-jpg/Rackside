/**
 * Table Workshop model: a small, versioned challenge format, validation, conversion to a playable
 * lesson, deterministic solution replay and a compact share code.
 *
 * Share code: "RW1-" + base64url(binary). Binary layout (big endian):
 *   u8 version(1) | u8 kind | u8 target | u8 pocket (255 = none) | u8 ballCount (cue + objects)
 *   ballCount × (u8 n, u16 x, u16 y)                        integer table units
 *   if kind = leave: u16 zx, u16 zy, u8 zr
 *   u8 strokes(1..2) × (f64 ang, f64 pow, f64 a, f64 b, i8 call)
 *   u8 nameLen (≤ 24) × ASCII bytes
 *   u16 FNV-1a checksum of everything before it
 * Positions are integers so the creator plays exactly the layout the code describes, and strokes
 * are stored as float64 so the replay is bit-for-bit the stroke the creator played.
 */
import { PHY, POCKETS } from '../../core/table';
import { applyStrike, strikeVec, run, canPlace, type Ball } from '../../core/physics';
import { lessonBalls, judgeLesson } from '../../game/lessons';
import { lessonSteps, type Lesson, type LessonGoal } from '../../game/data';
import { isSolid } from '../../core/table';

export type WKind = 'pot' | 'bank' | 'leave' | 'finish';
export const KINDS: WKind[] = ['pot', 'bank', 'leave', 'finish'];
export const KIND_LABEL: Record<WKind, string> = { pot: 'Called pot', bank: 'Bank shot', leave: 'Pot & leave', finish: 'Two-shot finish' };
export const KIND_HELP: Record<WKind, string> = {
  pot: 'Pot the target ball in the marked pocket. One shot.',
  bank: 'Bank the target ball off a cushion into the marked pocket. One shot.',
  leave: 'Pot the target ball in the marked pocket and stop the cue ball in the ring. One shot.',
  finish: 'Pot your last group ball, then call and pot the 8. Two shots.',
};

export interface WStroke {
  ang: number;
  pow: number;
  a: number;
  b: number;
  /** called pocket for the 8 (-1 none) */
  call: number;
}
export interface WTable {
  name: string;
  kind: WKind;
  /** [n, x, y]; n = 0 is the cue ball */
  balls: [number, number, number][];
  target: number;
  /** marked pocket (0..5), -1 for the two-shot finish */
  pocket: number;
  zone?: { x: number; y: number; r: number };
  /** the creator's verified solution, one stroke per shot */
  sol: WStroke[];
}

export const LIMITS = { minObjects: 2, maxObjects: 6, codeMax: 600, nameMax: 24, zoneMin: 30, zoneMax: 90 };
const R = PHY.R;

/** safe display name: letters, digits, spaces and a little punctuation */
export function cleanName(s: string): string {
  return s.replace(/[^A-Za-z0-9 '!?.,&-]/g, '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.nameMax);
}

export function shotCount(t: Pick<WTable, 'kind'>): number {
  return t.kind === 'finish' ? 2 : 1;
}

/** every problem with a layout, in plain words; empty means playable */
export function validate(t: Omit<WTable, 'sol'> & { sol?: WStroke[] }): string[] {
  const errs: string[] = [];
  if (!KINDS.includes(t.kind)) errs.push('Pick a challenge type.');
  const cue = t.balls.filter((b) => b[0] === 0);
  const obj = t.balls.filter((b) => b[0] !== 0);
  if (cue.length !== 1) errs.push('Place exactly one cue ball.');
  if (obj.length < LIMITS.minObjects) errs.push(`Add at least ${LIMITS.minObjects} object balls.`);
  if (obj.length > LIMITS.maxObjects) errs.push(`Use at most ${LIMITS.maxObjects} object balls.`);
  const nums = obj.map((b) => b[0]);
  if (nums.some((n) => !Number.isInteger(n) || n < 1 || n > 15)) errs.push('Ball numbers run from 1 to 15.');
  if (new Set(nums).size !== nums.length) errs.push('Each ball number can only appear once.');
  // geometry: on the cloth, not overlapping (pockets sit outside the play area, so this covers them)
  const B: Ball[] = lessonBalls({ balls: t.balls } as Lesson);
  for (const [n, x, y] of t.balls) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !canPlace(B, x, y, false, n)) {
      errs.push(n === 0 ? 'The cue ball overlaps a ball or sits off the cloth.' : `The ${n} overlaps a ball or sits off the cloth.`);
    }
    for (const P of POCKETS) if (Math.hypot(x - P.mx, y - P.my) < R * 2.2) errs.push(n === 0 ? 'The cue ball is in a pocket mouth.' : `The ${n} is in a pocket mouth.`);
  }
  if (!nums.includes(t.target)) errs.push('Pick a target ball.');
  if (t.kind === 'finish') {
    if (!nums.includes(8)) errs.push('A two-shot finish needs the 8 on the table.');
    if (t.target === 8) errs.push('The target is your last group ball, not the 8.');
    const mine = isSolid(t.target);
    if (nums.some((n) => n !== t.target && n !== 8 && isSolid(n) === mine)) errs.push('The target must be your last group ball: remove the other balls of its group.');
  } else {
    if (t.target === 8) errs.push('Pick a group ball as the target, not the 8.');
    if (!Number.isInteger(t.pocket) || t.pocket < 0 || t.pocket > 5) errs.push('Tap a pocket to mark it.');
  }
  if (t.kind === 'leave') {
    const z = t.zone;
    if (!z || z.r < LIMITS.zoneMin || z.r > LIMITS.zoneMax || z.x < 0 || z.x > PHY.W || z.y < 0 || z.y > PHY.H) errs.push('Place the leave ring on the cloth.');
  }
  return [...new Set(errs)];
}

/** the playable lesson for a table (same judge as Academy drills) */
export function toLesson(t: Omit<WTable, 'sol'>, id = 'workshop'): Lesson {
  let goal: LessonGoal;
  if (t.kind === 'pot') goal = { kind: 'pot', ball: t.target, pocket: t.pocket };
  else if (t.kind === 'bank') goal = { kind: 'bank', ball: t.target, pocket: t.pocket };
  else if (t.kind === 'leave') goal = { kind: 'pot-zone', ball: t.target, pocket: t.pocket, zone: { ...t.zone! } };
  else goal = { kind: 'pattern', ball: t.target };
  return {
    id,
    name: t.name || 'Workshop table',
    skill: KIND_LABEL[t.kind],
    venue: 'neighborhood',
    goal,
    text: KIND_HELP[t.kind],
    hint: 'Line up the guide, then set the power.',
    balls: t.balls.map((b) => [b[0], b[1], b[2]] as [number, number, number]),
  };
}

/** replay a solution with the live simulator and judge; true only if every stroke succeeds in order */
export function replay(t: WTable): { ok: boolean; message: string } {
  const l = toLesson(t);
  const steps = lessonSteps(l);
  if (t.sol.length !== steps) return { ok: false, message: 'The stored solution has the wrong number of shots.' };
  const B = lessonBalls(l);
  for (let i = 0; i < steps; i++) {
    const w = t.sol[i];
    applyStrike(B, strikeVec({ ang: w.ang, pow: w.pow, a: w.a, b: w.b }));
    const sim = run(B);
    const out = judgeLesson(l, sim.events, B, { step: i, call: w.call });
    if (!out.success) return { ok: false, message: `Shot ${i + 1} of the stored solution fails: ${out.message}` };
    if (i < steps - 1 && !out.next) return { ok: false, message: 'The stored solution ends early.' };
    if (i < steps - 1 && !B[0].on) return { ok: false, message: 'The stored solution scratches.' };
  }
  return { ok: true, message: 'Solution verified.' };
}

// ---------------------------------------------------------------- codec
const PREFIX = 'RW1-';
const VERSION = 1;

function fnv16(bytes: Uint8Array, n: number): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < n; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h ^ (h >>> 16)) & 0xffff;
}
function b64urlEncode(u: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(s: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('chars');
  const pad = s.length % 4 === 2 ? '==' : s.length % 4 === 3 ? '=' : s.length % 4 === 1 ? null : '';
  if (pad === null) throw new Error('length');
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

export function encode(t: WTable): string {
  const buf = new ArrayBuffer(512);
  const v = new DataView(buf);
  let o = 0;
  const u8 = (x: number) => v.setUint8(o++, x);
  const u16 = (x: number) => {
    v.setUint16(o, x);
    o += 2;
  };
  u8(VERSION);
  u8(KINDS.indexOf(t.kind));
  u8(t.target);
  u8(t.pocket < 0 ? 255 : t.pocket);
  u8(t.balls.length);
  for (const [n, x, y] of t.balls) {
    u8(n);
    u16(Math.round(x));
    u16(Math.round(y));
  }
  if (t.kind === 'leave') {
    u16(Math.round(t.zone!.x));
    u16(Math.round(t.zone!.y));
    u8(Math.round(t.zone!.r));
  }
  u8(t.sol.length);
  for (const w of t.sol) {
    for (const f of [w.ang, w.pow, w.a, w.b]) {
      v.setFloat64(o, f);
      o += 8;
    }
    v.setInt8(o++, w.call);
  }
  const name = cleanName(t.name);
  u8(name.length);
  for (let i = 0; i < name.length; i++) u8(name.charCodeAt(i));
  const bytes = new Uint8Array(buf, 0, o + 2);
  v.setUint16(o, fnv16(bytes, o));
  return PREFIX + b64urlEncode(bytes);
}

export type DecodeResult = { ok: true; table: WTable } | { ok: false; error: string };

/**
 * Parse a share code. Bounded and strict: length cap, version check, exact schema with numeric
 * ranges, checksum, then layout validation. The solution replay is separate (see verifyCode).
 */
export function decode(raw: string): DecodeResult {
  const code = (raw ?? '').trim();
  if (!code) return { ok: false, error: 'Paste a table code first.' };
  if (code.length > LIMITS.codeMax) return { ok: false, error: 'That code is too long to be a Rackside table.' };
  const m = /^RW(\d+)-([A-Za-z0-9_-]+)$/.exec(code);
  if (!m) return { ok: false, error: 'That is not a Rackside table code. Codes start with "RW1-".' };
  if (m[1] !== String(VERSION)) return { ok: false, error: `This code was made by a newer version of Rackside (format ${m[1]}). Update the game to play it.` };
  let u: Uint8Array;
  try {
    u = b64urlDecode(m[2]);
  } catch {
    return { ok: false, error: 'The code is damaged: it contains characters that do not belong. Copy it again.' };
  }
  const v = new DataView(u.buffer, u.byteOffset, u.byteLength);
  let o = 0;
  const need = (n: number) => {
    if (o + n > u.length - 2) throw new Error('short');
  };
  const u8 = () => {
    need(1);
    return v.getUint8(o++);
  };
  const u16 = () => {
    need(2);
    const x = v.getUint16(o);
    o += 2;
    return x;
  };
  try {
    if (u.length < 8) throw new Error('short');
    if (fnv16(u, u.length - 2) !== v.getUint16(u.length - 2)) return { ok: false, error: 'The code is damaged or was edited (checksum mismatch). Ask your friend to copy it again.' };
    if (u8() !== VERSION) return { ok: false, error: 'This code uses a different table format.' };
    const kind = KINDS[u8()];
    if (!kind) return { ok: false, error: 'Unknown challenge type in the code.' };
    const target = u8();
    const pk = u8();
    const count = u8();
    if (count < 1 + LIMITS.minObjects || count > 1 + LIMITS.maxObjects) return { ok: false, error: 'The code has the wrong number of balls.' };
    const balls: [number, number, number][] = [];
    for (let i = 0; i < count; i++) {
      const n = u8();
      const x = u16();
      const y = u16();
      if (n > 15 || x > PHY.W || y > PHY.H) return { ok: false, error: 'A ball in the code is off the table.' };
      balls.push([n, x, y]);
    }
    let zone: WTable['zone'];
    if (kind === 'leave') zone = { x: u16(), y: u16(), r: u8() };
    const ns = u8();
    if (ns !== (kind === 'finish' ? 2 : 1)) return { ok: false, error: 'The solution in the code does not match the challenge.' };
    const sol: WStroke[] = [];
    for (let i = 0; i < ns; i++) {
      need(33);
      const f: number[] = [];
      for (let k = 0; k < 4; k++) {
        f.push(v.getFloat64(o));
        o += 8;
      }
      const call = v.getInt8(o++);
      const [ang, pow, a, b] = f;
      if (![ang, pow, a, b].every(Number.isFinite) || Math.abs(ang) > 10 || pow < 0 || pow > 1 || Math.abs(a) > 1 || Math.abs(b) > 1 || call < -1 || call > 5) return { ok: false, error: 'The solution in the code is out of range.' };
      sol.push({ ang, pow, a, b, call });
    }
    const nl = u8();
    if (nl > LIMITS.nameMax) return { ok: false, error: 'The table name in the code is too long.' };
    let name = '';
    for (let i = 0; i < nl; i++) name += String.fromCharCode(u8());
    if (o !== u.length - 2) return { ok: false, error: 'The code has extra data at the end.' };
    const table: WTable = { name: cleanName(name) || 'Shared table', kind, balls, target, pocket: pk === 255 ? -1 : pk, zone, sol };
    if (kind !== 'finish' && table.pocket < 0) return { ok: false, error: 'The code is missing its marked pocket.' };
    const errs = validate(table);
    if (errs.length) return { ok: false, error: `The layout in this code is not playable: ${errs[0]}` };
    return { ok: true, table };
  } catch {
    return { ok: false, error: 'The code is incomplete. Make sure you copied all of it.' };
  }
}

/** decode + replay the embedded solution; the full import check */
export function verifyCode(code: string): DecodeResult {
  const d = decode(code);
  if (!d.ok) return d;
  const r = replay(d.table);
  if (!r.ok) return { ok: false, error: `This table could not be verified on this version of Rackside: ${r.message}` };
  return d;
}

// ---------------------------------------------------------------- local collection
export interface WEntry {
  id: string;
  code: string;
  source: 'made' | 'imported';
  added: number;
  clears: number;
}
export interface WStore {
  v: 1;
  items: WEntry[];
  /** draft in the editor (no solution yet) */
  draft: Omit<WTable, 'sol'> | null;
  /** starter ids cleared */
  starters: string[];
}
export const MAX_ITEMS = 40;

export function newStore(): WStore {
  return { v: 1, items: [], draft: null, starters: [] };
}

/** read app.data.ext.workshop defensively: anything unexpected is dropped */
export function readStore(raw: unknown): WStore {
  const s = newStore();
  if (!raw || typeof raw !== 'object') return s;
  const o = raw as Record<string, unknown>;
  if (Array.isArray(o.items)) {
    for (const it of o.items.slice(0, MAX_ITEMS)) {
      if (!it || typeof it !== 'object') continue;
      const e = it as Record<string, unknown>;
      if (typeof e.code !== 'string' || e.code.length > LIMITS.codeMax || typeof e.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(e.id)) continue;
      if (!decode(e.code).ok) continue;
      s.items.push({ id: e.id, code: e.code, source: e.source === 'imported' ? 'imported' : 'made', added: Number.isFinite(e.added) ? (e.added as number) : 0, clears: Number.isInteger(e.clears) ? Math.max(0, Math.min(9999, e.clears as number)) : 0 });
    }
  }
  if (Array.isArray(o.starters)) s.starters = o.starters.filter((x): x is string => typeof x === 'string' && x.length < 30).slice(0, 20);
  const d = o.draft as Record<string, unknown> | null;
  if (d && typeof d === 'object' && KINDS.includes(d.kind as WKind) && Array.isArray(d.balls) && d.balls.length <= 1 + LIMITS.maxObjects) {
    const balls = (d.balls as unknown[]).filter((b): b is [number, number, number] => Array.isArray(b) && b.length === 3 && b.every((x) => Number.isFinite(x)));
    const z = d.zone as Record<string, unknown> | undefined;
    s.draft = {
      name: cleanName(String(d.name ?? '')),
      kind: d.kind as WKind,
      balls: balls.map(([n, x, y]) => [Math.round(n), Math.round(x), Math.round(y)]),
      target: Number.isInteger(d.target) ? (d.target as number) : 1,
      pocket: Number.isInteger(d.pocket) ? (d.pocket as number) : -1,
      zone: z && Number.isFinite(z.x) && Number.isFinite(z.y) && Number.isFinite(z.r) ? { x: Math.round(z.x as number), y: Math.round(z.y as number), r: Math.round(z.r as number) } : undefined,
    };
  }
  return s;
}
