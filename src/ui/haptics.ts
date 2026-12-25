/**
 * V26 haptics: the one place the game calls navigator.vibrate.
 *
 * - haptic(p) does nothing unless the source getter (the Haptics setting) says yes and the device can vibrate.
 * - HAPTIC holds the named patterns, so every screen feels the same for the same moment.
 * - A tiny throttle stops a burst of identical taps (a fast break, a run of detents) from turning into a buzz.
 */
let source: () => boolean = () => false;
let lastAt = 0;
let lastKey = '';

/** wire the setting once at boot: `setHapticsSource(() => app.data.settings.haptics)` */
export function setHapticsSource(get: () => boolean): void {
  source = get;
}

function canVibrate(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

/** vibrate a duration in ms or an on/off pattern; a no-op when haptics are off or unsupported */
export function haptic(p: number | number[]): void {
  let on = false;
  try {
    on = !!source();
  } catch {
    on = false;
  }
  if (!on || !canVibrate()) return;
  const pat = Array.isArray(p) ? p.map((x) => Math.max(0, Math.round(x))) : Math.max(0, Math.round(p));
  if (Array.isArray(pat) ? pat.length === 0 : pat <= 0) return;
  // the same short pulse inside 30 ms reads as one tap, not two
  const key = String(pat);
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (key === lastKey && now - lastAt < 30) return;
  lastKey = key;
  lastAt = now;
  try {
    navigator.vibrate(pat);
  } catch {
    /* some browsers throw when the page has no user activation yet */
  }
}

/** strike length for a shot power 0..1: 8 ms for a feather touch up to 28 ms for a full-power stroke */
export function strikeMs(power: number): number {
  const p = Math.min(1, Math.max(0, Number.isFinite(power) ? power : 0));
  return Math.round(8 + 20 * p);
}

export const HAPTIC = {
  strike: (power: number): number => strikeMs(power),
  break: 35,
  pot: 10,
  eight: [25, 40, 40] as number[],
  foul: [20, 60, 20] as number[],
  win: [30, 50, 30, 50, 70] as number[],
  levelUp: [15, 40, 15, 40, 40] as number[],
  detent: 4,
  tick: 6,
  reveal: [12, 40, 24] as number[],
  coin: 8,
} as const;
