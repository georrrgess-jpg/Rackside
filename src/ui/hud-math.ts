/**
 * Pure helpers for the in-match HUD (V15): the power meter's colour ramp and the scoreboard ball trays.
 * No DOM here so the rules are unit-tested. Nothing in this file feeds gameplay.
 */
import { BALL_COLORS } from '../render/balls';

/** power ramp stops: cool teal, amber, hot red (the same hues the strip fill uses) */
const RAMP: ReadonlyArray<readonly [number, number, number]> = [
  [43, 210, 192],
  [255, 211, 106],
  [255, 61, 90],
];
/** number of colour buckets the live handle glow steps through (keeps style writes rare) */
export const POWER_STEPS = 20;

/** bucket 0..POWER_STEPS for a 0..1 power (out-of-range values clamp) */
export function powerStep(p: number): number {
  const c = Number.isFinite(p) ? Math.max(0, Math.min(1, p)) : 0;
  return Math.round(c * POWER_STEPS);
}

/** rgb triple for a power bucket: teal at 0, amber at the middle, red at the top */
export function powerRgb(step: number): [number, number, number] {
  const t = Math.max(0, Math.min(POWER_STEPS, step)) / POWER_STEPS;
  const seg = t < 0.5 ? 0 : 1;
  const u = t < 0.5 ? t * 2 : (t - 0.5) * 2;
  const a = RAMP[seg];
  const b = RAMP[seg + 1];
  return [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * u)) as [number, number, number];
}

export function powerColor(step: number): string {
  const [r, g, b] = powerRgb(step);
  return `${r},${g},${b}`;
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
