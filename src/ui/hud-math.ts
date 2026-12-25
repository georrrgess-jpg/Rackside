/**
 * Pure helpers for the in-match HUD (V15): the power meter's colour ramp and the scoreboard ball trays.
 * No DOM here so the rules are unit-tested. Nothing in this file feeds gameplay.
 */
import { BALL_COLORS } from '../render/balls';

/**
 * Power colour zones: a crisp stepped ramp (teal, amber, orange, red) instead of a blend, so the colour names
 * the power band at a glance and never passes through a muddy green. `from` is the first power step (0..20)
 * of each zone; the LED fill in hud-polish.css uses the same cut points (50 %, 75 %, 90 %).
 */
const ZONES: ReadonlyArray<{ from: number; rgb: readonly [number, number, number] }> = [
  { from: 0, rgb: [43, 210, 192] },
  { from: 10, rgb: [255, 211, 106] },
  { from: 15, rgb: [255, 154, 61] },
  { from: 18, rgb: [255, 61, 90] },
];
/** number of colour buckets the live handle glow steps through (keeps style writes rare) */
export const POWER_STEPS = 20;

/** bucket 0..POWER_STEPS for a 0..1 power (out-of-range values clamp) */
export function powerStep(p: number): number {
  const c = Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : 0;
  return Math.round(c * POWER_STEPS);
}

/** zone index 0..3 for a power bucket */
export function powerZone(step: number): number {
  const s = Math.max(0, Math.min(POWER_STEPS, step));
  let z = 0;
  for (let i = 0; i < ZONES.length; i++) if (s >= ZONES[i].from) z = i;
  return z;
}

/** rgb triple for a power bucket: teal, amber, orange, then red */
export function powerRgb(step: number): [number, number, number] {
  return [...ZONES[powerZone(step)].rgb] as [number, number, number];
}

export function powerColor(step: number): string {
  const [r, g, b] = powerRgb(step);
  return `${r},${g},${b}`;
}

/** milestone (0 none, 1..4) a pull has reached: 25, 50, 75, 100 %. Used for the haptic ticks. */
export function powerMilestone(p: number): number {
  const c = Number.isFinite(p) ? p : 0;
  return c >= 0.995 ? 4 : c >= 0.75 ? 3 : c >= 0.5 ? 2 : c >= 0.25 ? 1 : 0;
}

/**
 * Plain-language name of the cue-ball strike point from the real spin vector (a: right +, b: top +).
 * Empty string when centred. Matches the dead zone the HUD uses for the lit state.
 */
export function spinLabel(a: number, b: number): string {
  const dz = 0.12;
  const v = b > dz ? 'Top' : b < -dz ? 'Draw' : '';
  const h = a > dz ? 'right' : a < -dz ? 'left' : '';
  if (v && h) return `${v}-${h}`;
  if (v) return v;
  return h ? h[0].toUpperCase() + h.slice(1) : '';
}

/** spin strength as a word for screen readers: how far off centre the strike is (0..1) */
export function spinStrength(a: number, b: number): 'light' | 'medium' | 'full' {
  const m = Math.min(1, Math.hypot(a, b));
  return m < 0.4 ? 'light' : m < 0.75 ? 'medium' : 'full';
}

/**
 * What a released pull means. `p` is the pull (0..1), `ms` how long the finger was down, `peak` the deepest
 * pull seen. A very short, very shallow touch is a slip, not a shot.
 */
export function pullIntent(p: number, ms: number, peak: number, cancelled: boolean): 'shoot' | 'slip' | 'cancel' {
  if (cancelled || p < 0.03) return 'cancel';
  if (peak < 0.06 && ms < 220) return 'slip';
  return 'shoot';
}

export const SOLIDS = [1, 2, 3, 4, 5, 6, 7];
export const STRIPES = [9, 10, 11, 12, 13, 14, 15];

export interface TraySlot {
  n: number;
  /** the real ball colour */
  color: string;
  striped: boolean;
  /** pocketed: the pip sits in the slot */
  filled: boolean;
  /** pocketed since the previous render (plays the drop-in once) */
  fresh: boolean;
}

/**
 * Tray slots for one player. `group` is null while the table is open (seven empty slots). `onTable`
 * says whether a ball is still on the table; `prev` is the set of balls that were already shown as filled.
 */
export function traySlots(group: 'solid' | 'stripe' | null, onTable: (n: number) => boolean, prev?: ReadonlySet<number>): TraySlot[] {
  if (!group) return [];
  const nums = group === 'solid' ? SOLIDS : STRIPES;
  return nums.map((n) => {
    const filled = !onTable(n);
    return { n, color: BALL_COLORS[n], striped: n > 8, filled, fresh: filled && !!prev && !prev.has(n) };
  });
}

/** V26 (PC-04): the finger travel for a full-power pull: the strip's visual length, clamped so every phone pulls 240-320 px */
export const PULL_MIN = 240;
export const PULL_MAX = 320;
export function pullLen(visual: number): number {
  const v = Number.isFinite(visual) ? visual : PULL_MIN;
  return Math.max(PULL_MIN, Math.min(PULL_MAX, v));
}

/** power 0..1 for a pull of `dy` px when a full pull is `len` px */
export function pullPowerOf(dy: number, len: number): number {
  if (!(len > 0)) return 0;
  return Math.max(0, Math.min(1, dy / len));
}

/** V26 (PC-07): ball in hand rides this far above a touching fingertip (screen px), eased in over BIH_LIFT_MS */
export const BIH_LIFT_PX = 36;
export const BIH_LIFT_MS = 120;
/** the upward offset (px) `ms` after touch-down: an ease-out from 0 to BIH_LIFT_PX; mouse and pen never lift */
export function bihLift(ms: number, pointer: string): number {
  if (pointer !== 'touch') return 0;
  const k = Math.max(0, Math.min(1, (Number.isFinite(ms) ? ms : 0) / BIH_LIFT_MS));
  return BIH_LIFT_PX * (1 - (1 - k) * (1 - k) * (1 - k));
}

/**
 * Screen point the held cue ball goes to: the finger plus the grab offset taken at touch-down (so the ball never
 * jumps under the finger) plus the lift straight up the screen.
 */
export function bihPoint(finger: { x: number; y: number }, grab: { x: number; y: number }, lift: number): { x: number; y: number } {
  return { x: finger.x + grab.x, y: finger.y + grab.y - lift };
}

/** V26 (PC-17): the rival's cue turns at most this fast (degrees per second) */
export const AI_TURN_MAX = 300;
/** smoothstep sweep length (s) that keeps a turn of `deg` degrees under AI_TURN_MAX at its peak (1.5x the mean) */
export function sweepDur(deg: number, base: number): number {
  return Math.max(base, (1.5 * Math.abs(deg)) / (AI_TURN_MAX * 0.94));
}

/** V26 (MV8): a strike power on the break as a speed in mph (full power on the break is about 30 mph) */
export function breakMph(pow: number, breakv: number, maxv: number): number {
  const v = Math.max(0, Math.min(1, pow)) * breakv * maxv;
  // table units per second: 880 units = 9 ft of cloth; 1 unit/s = 9/880 ft/s = 0.00697 mph
  return Math.round(v * (9 / 880) * (3600 / 5280));
}

/** V26 (AUD-3): roll loudness 0..1 from the summed ball speeds (table units/s) */
export function rollLevel(sumSpeed: number): number {
  if (!(sumSpeed > 1)) return 0;
  return Math.min(1, sumSpeed / 2600);
}

/** V26 (AUD-8): stereo pan -0.5..0.5 for a screen x across a width */
export function panOf(x: number, width: number): number {
  if (!(width > 0)) return 0;
  return Math.max(-0.5, Math.min(0.5, ((x / width) * 2 - 1) * 0.5));
}

/** V26 (PC-06): one-line foul status (≤ 40 chars) */
export function foulLine(reason: string, shooterIsYou: boolean, rival: string, kitchen: boolean, max = 40): string {
  void kitchen;
  const short: Record<string, string> = { scratch: 'Scratch', 'no-contact': 'No contact', 'wrong-first': 'Wrong ball first', 'no-rail': 'No rail', clock: 'Shot clock', 'illegal-break': 'Illegal break' };
  const why = short[reason] ?? 'Foul';
  // a narrow chip (landscape, small phones) takes the tighter forms, so the line never wraps
  const tight = reason === 'wrong-first' ? 'Wrong ball' : reason === 'illegal-break' ? 'Break foul' : why;
  const nm = rival.length > 12 ? rival.slice(0, 11) + '…' : rival;
  const lines = shooterIsYou
    ? [`${why} · ${nm} has ball in hand`, `${why} · ${nm}'s ball in hand`, `${why} · ${nm} in hand`, `${tight} · ${nm} in hand`, `${tight} · their ball`]
    : [`${why} · your ball in hand`, `${tight} · your ball in hand`, `${why} · ball in hand`, `${tight} · ball in hand`, `${tight} · your ball`];
  for (const l of lines) if (l.length <= max) return l;
  return shooterIsYou ? `${tight} · their ball` : `${tight} · your ball`;
}

/** V26 (MV3): the praise word and tier (0 none) for a shot difficulty score; NICE only outside a run */
export function praiseTier(score: number, run: number): { text: string; tier: 0 | 1 | 2 | 3 } {
  if (score >= 3.3) return { text: 'INCREDIBLE!', tier: 3 };
  if (score >= 2.4) return { text: 'SUPERB!', tier: 3 };
  if (score >= 1.6) return { text: 'GREAT SHOT!', tier: 2 };
  if (score >= 1.05 && run < 2) return { text: 'NICE!', tier: 1 };
  return { text: '', tier: 0 };
}

/**
 * V27: the wrong-ball foul stamp's reason line. The title already says WRONG BALL, so the line names the ball that was
 * hit and its group ("Hit the 11, a stripe"), or that the 8 came too early. Short enough for the 320 px stamp.
 */
export function wrongBallLine(first: number): string {
  if (first === 8) return 'Hit the 8 too early';
  if (first >= 1 && first <= 7) return `Hit the ${first}, a solid`;
  if (first >= 9 && first <= 15) return `Hit the ${first}, a stripe`;
  return 'Hit the wrong group';
}
