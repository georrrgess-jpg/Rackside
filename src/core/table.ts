/**
 * Canonical Rackside table: 880 x 440 units measured from the cushion noses,
 * origin at the top-left nose, seconds as the time unit.
 */
export const PHY = {
  W: 880,
  H: 440,
  R: 12,
  G: 3390,
  // pocket mouths: widened ~10% in v5 to make pots more forgiving
  CM: 34,
  SM: 30,
  STOP: 3,
  MAXV: 3200,
  MINV: 60,
  MUS: 0.2,
  MUR: 0.035,
  MURL: 0.06,
  VL: 320,
  SPIN_DECAY: 0.9 * 0.15,
  EB: 0.95,
  EC: 0.78,
  CF: 0.97,
  ENG: 0.35,
  DT: 1 / 120,
  MAX_SUB_TRAVEL: 4,
  MAX_SIM_T: 16,
  /** the opening break is struck this much harder than the same power on any other shot (full power = a hard break) */
  BREAKV: 1.3,
  /** contacts this close in time (s) are one round: balls stay in contact for a moment, so an impact shares through a tight rack */
  WIN: 0.00006,
  /** two balls that collided less than this long ago (s) hit again without bounce: they never really parted */
  CT: 0.0002,
  /** how much of its normal bounce such a re-hit keeps (0 = none) */
  EAG: 0.85,
  /** restitution falls off at high impact speed (units/s): full value below VE0, the *H value at VE1 and above */
  VE0: 2500,
  VE1: 4200,
  EBH: 0.86,
  ECH: 0.65,
  /** rack: gap between neighbouring balls (units) and the most each ball may be nudged (units per axis) */
  RGAP: 0.14,
  RJIT: 0.049,
} as const;

export const ENGINE_VERSION = 2;

export interface Seg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** unit normal pointing into the playing area */
  nx: number;
  ny: number;
  jaw: boolean;
}

export interface Pocket {
  x: number;
  y: number;
  r: number;
  /** AI aim point slightly inside the mouth */
  ax: number;
  ay: number;
  corner: boolean;
  /** mouth centre on the cushion line, used for guides and call suggestions */
  mx: number;
  my: number;
}

const { W, H, CM, SM } = PHY;

function seg(ax: number, ay: number, bx: number, by: number, jaw: boolean, inside: [number, number]): Seg {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  let nx = -dy / len;
  let ny = dx / len;
  // orient the normal towards a known interior point
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  if ((inside[0] - mx) * nx + (inside[1] - my) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  return { ax, ay, bx, by, nx, ny, jaw };
}

function buildSegments(): Seg[] {
  const c: [number, number] = [W / 2, H / 2];
  const J = 12; // 45 degree corner jaws of length 17 (12 * sqrt 2)
  const sideIn = 3; // side jaws narrow slightly
  const sideDepth = 16;
  const s: Seg[] = [];
  const hx = W / 2;
  // top rail (two halves) and bottom rail
  s.push(seg(CM, 0, hx - SM, 0, false, c));
  s.push(seg(hx + SM, 0, W - CM, 0, false, c));
  s.push(seg(CM, H, hx - SM, H, false, c));
  s.push(seg(hx + SM, H, W - CM, H, false, c));
  // left and right rails
  s.push(seg(0, CM, 0, H - CM, false, c));
  s.push(seg(W, CM, W, H - CM, false, c));
  // corner jaws: they angle back into the pocket
  // interior point for each jaw is the corner pocket mouth
  const tl: [number, number] = [6, 6];
  const tr: [number, number] = [W - 6, 6];
  const bl: [number, number] = [6, H - 6];
  const br: [number, number] = [W - 6, H - 6];
  s.push(seg(CM, 0, CM - J, -J, true, tl));
  s.push(seg(0, CM, -J, CM - J, true, tl));
  s.push(seg(W - CM, 0, W - CM + J, -J, true, tr));
  s.push(seg(W, CM, W + J, CM - J, true, tr));
  s.push(seg(CM, H, CM - J, H + J, true, bl));
  s.push(seg(0, H - CM, -J, H - CM + J, true, bl));
  s.push(seg(W - CM, H, W - CM + J, H + J, true, br));
  s.push(seg(W, H - CM, W + J, H - CM + J, true, br));
  // side pocket jaws, slightly narrowing
  s.push(seg(hx - SM, 0, hx - SM + sideIn, -sideDepth, true, [hx, -8]));
  s.push(seg(hx + SM, 0, hx + SM - sideIn, -sideDepth, true, [hx, -8]));
  s.push(seg(hx - SM, H, hx - SM + sideIn, H + sideDepth, true, [hx, H + 8]));
  s.push(seg(hx + SM, H, hx + SM - sideIn, H + sideDepth, true, [hx, H + 8]));
  return s;
}

export const SEGMENTS: Seg[] = buildSegments();

/** Pockets in player-facing order 1..6: TL, TM, TR, BL, BM, BR. */
export const POCKETS: Pocket[] = [
  { x: -9, y: -9, r: 21, ax: 2, ay: 2, corner: true, mx: 6, my: 6 },
  { x: W / 2, y: -17, r: 19, ax: W / 2, ay: -6, corner: false, mx: W / 2, my: 0 },
  { x: W + 9, y: -9, r: 21, ax: W - 2, ay: 2, corner: true, mx: W - 6, my: 6 },
  { x: -9, y: H + 9, r: 21, ax: 2, ay: H - 2, corner: true, mx: 6, my: H - 6 },
  { x: W / 2, y: H + 17, r: 19, ax: W / 2, ay: H + 6, corner: false, mx: W / 2, my: H },
  { x: W + 9, y: H + 9, r: 21, ax: W - 2, ay: H - 2, corner: true, mx: W - 6, my: H - 6 },
];

export const FOOT_SPOT = { x: W * 0.75, y: H / 2 };
export const HEAD_STRING = W / 4;

export function isSolid(n: number): boolean {
  return n >= 1 && n <= 7;
}
export function isStripe(n: number): boolean {
  return n >= 9 && n <= 15;
}
export type Group = 'solid' | 'stripe';
export function groupOf(n: number): Group | null {
  return isSolid(n) ? 'solid' : isStripe(n) ? 'stripe' : null;
}
