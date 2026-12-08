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
