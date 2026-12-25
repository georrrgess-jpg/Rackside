import type { Ball } from './physics';
import { PHY, POCKETS, SEGMENTS } from './table';

const { R, W, H } = PHY;

export interface RayHit {
  kind: 'ball' | 'rail' | 'pocket' | 'none';
  t: number;
  /** cue ball centre at first contact */
  x: number;
  y: number;
  ball: number;
  /** for rails: inward normal */
  nx: number;
  ny: number;
}

/** First thing the cue ball centre meets travelling from (x,y) along (dx,dy). */
export function castCue(balls: Ball[], x: number, y: number, dx: number, dy: number, ignore = 0): RayHit {
  let best: RayHit = { kind: 'none', t: 1e9, x, y, ball: -1, nx: 0, ny: 0 };
  for (const b of balls) {
    if (!b.on || b.n === ignore) continue;
    const t = rayCircle(x, y, dx, dy, b.x, b.y, 2 * R);
    if (t >= 0 && t < best.t) best = { kind: 'ball', t, x: x + dx * t, y: y + dy * t, ball: b.n, nx: 0, ny: 0 };
  }
  const rail = castWall(x, y, dx, dy);
  if (rail.t < best.t) best = rail;
  return best;
}

export function rayCircle(x: number, y: number, dx: number, dy: number, cx: number, cy: number, r: number): number {
  const fx = x - cx;
  const fy = y - cy;
  const b = fx * dx + fy * dy;
  const c = fx * fx + fy * fy - r * r;
  if (c < 0) return 0;
  const disc = b * b - c;
  if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : -1;
}

/** Cast against the ball-centre limits of the six rails; reports pocket mouths separately. */
export function castRail(x: number, y: number, dx: number, dy: number): RayHit {
  return castPlanes(x, y, dx, dy);
}

/** Straight cushions only: the ball-centre limits of the six rails, with a rough pocket-mouth flag. */
function castPlanes(x: number, y: number, dx: number, dy: number): RayHit {
  let tBest = 1e9;
  let nx = 0;
  let ny = 0;
  if (dx > 1e-9) {
    const t = (W - R - x) / dx;
    if (t >= 0 && t < tBest) {
      tBest = t;
      nx = -1;
      ny = 0;
    }
  } else if (dx < -1e-9) {
    const t = (R - x) / dx;
    if (t >= 0 && t < tBest) {
      tBest = t;
      nx = 1;
      ny = 0;
    }
  }
  if (dy > 1e-9) {
    const t = (H - R - y) / dy;
    if (t >= 0 && t < tBest) {
      tBest = t;
      nx = 0;
      ny = -1;
    }
  } else if (dy < -1e-9) {
    const t = (R - y) / dy;
    if (t >= 0 && t < tBest) {
      tBest = t;
      nx = 0;
      ny = 1;
    }
  }
  const hx = x + dx * tBest;
  const hy = y + dy * tBest;
  // inside a pocket mouth?
  let pocket = false;
  if ((hx < PHY.CM + 4 || hx > W - PHY.CM - 4) && (hy < PHY.CM + 4 || hy > H - PHY.CM - 4)) pocket = true;
  if (Math.abs(hx - W / 2) < PHY.SM - 6 && (hy <= R + 0.01 || hy >= H - R - 0.01)) pocket = true;
  return { kind: pocket ? 'pocket' : 'rail', t: tBest, x: hx, y: hy, ball: -1, nx, ny };
}

/**
 * Where the cue ball's centre first meets the real cushions and jaws, or the mouth of a pocket, travelling from
 * (x,y) along the unit vector (dx,dy). Far from the pockets this is the straight-rail limit; near them it follows
 * the simulator's own test (centre within R of a cushion segment, jaws included) so the guide shows the bounce
 * the simulator will give, with the true (possibly diagonal) normal, and 'pocket' only when the ball falls in.
 */
export function castWall(x: number, y: number, dx: number, dy: number): RayHit {
  const plane = castPlanes(x, y, dx, dy);
  let near = false;
  for (const P of POCKETS) if ((plane.x - P.mx) ** 2 + (plane.y - P.my) ** 2 < 75 * 75) near = true;
  if (!near) {
    plane.kind = 'rail';
    return plane;
  }
  let tw = 1e9;
  let wnx = 0;
  let wny = 0;
  const consider = (t: number, nx: number, ny: number) => {
    if (t >= 0 && t < tw) {
      tw = t;
      wnx = nx;
      wny = ny;
    }
  };
  for (const s of SEGMENTS) {
    // the face: the segment pushed R along its inward normal
    const dn = dx * s.nx + dy * s.ny;
    if (dn < -1e-9) {
      const t = (R - ((x - s.ax) * s.nx + (y - s.ay) * s.ny)) / dn;
      if (t >= 0) {
        const ex = s.bx - s.ax;
        const ey = s.by - s.ay;
        const u = ((x + dx * t - s.ax) * ex + (y + dy * t - s.ay) * ey) / (ex * ex + ey * ey);
        if (u >= 0 && u <= 1) consider(t, s.nx, s.ny);
      }
    }
    // the rounded ends
    for (let e = 0; e < 2; e++) {
      const cx = e ? s.bx : s.ax;
      const cy = e ? s.by : s.ay;
      const t = rayCircle(x, y, dx, dy, cx, cy, R);
      if (t > 0) consider(t, (x + dx * t - cx) / R, (y + dy * t - cy) / R);
    }
  }
  // a pocket takes the ball when its centre gets inside the pocket circle
  let tp = 1e9;
  for (const P of POCKETS) {
    const t = rayCircle(x, y, dx, dy, P.x, P.y, P.r);
    if (t >= 0 && t < tp) tp = t;
  }
  if (tp < tw) return { kind: 'pocket', t: tp, x: x + dx * tp, y: y + dy * tp, ball: -1, nx: 0, ny: 0 };
  if (tw >= 1e9) return plane;
  return { kind: 'rail', t: tw, x: x + dx * tw, y: y + dy * tw, ball: -1, nx: wnx, ny: wny };
}

/** Is the straight path of a ball centre from A to B clear of other balls (excluding ids)? */
export function pathClear(balls: Ball[], ax: number, ay: number, bx: number, by: number, exclude: number[], clearance = 2 * R): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const L2 = dx * dx + dy * dy;
  if (L2 < 1e-9) return true;
  for (const b of balls) {
    if (!b.on || exclude.includes(b.n)) continue;
    let t = ((b.x - ax) * dx + (b.y - ay) * dy) / L2;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const px = ax + dx * t - b.x;
    const py = ay + dy * t - b.y;
    if (px * px + py * py < clearance * clearance - 0.01) return false;
  }
  return true;
}

export interface GuideGeom {
  hit: RayHit;
  /** object ball heading (unit) */
  ox: number;
  oy: number;
  /** cue ball heading after contact (unit, bent by follow/draw) */
  cx: number;
  cy: number;
  /** rebound direction when a rail comes first */
  rx: number;
  ry: number;
  /** object ball travel to its first obstacle */
  oLen: number;
}

/** Geometry-only aim guide. It never simulates the shot. */
export function guideGeometry(balls: Ball[], ang: number, follow: number): GuideGeom {
  const c = balls[0];
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  const hit = castCue(balls, c.x, c.y, dx, dy);
  const g: GuideGeom = { hit, ox: 0, oy: 0, cx: 0, cy: 0, rx: 0, ry: 0, oLen: 0 };
  if (hit.kind === 'ball') {
    const ob = balls[hit.ball];
    let nx = ob.x - hit.x;
    let ny = ob.y - hit.y;
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl;
    ny /= nl;
    g.ox = nx;
    g.oy = ny;
    const dn = dx * nx + dy * ny;
    let tx = dx - dn * nx;
    let ty = dy - dn * ny;
    const tl = Math.hypot(tx, ty);
    if (tl > 1e-6) {
      tx /= tl;
      ty /= tl;
    }
    const sinT = tl;
    let cx = tx * sinT + nx * follow * dn * 0.75;
    let cy = ty * sinT + ny * follow * dn * 0.75;
    const cl = Math.hypot(cx, cy);
    if (cl > 1e-6) {
      cx /= cl;
      cy /= cl;
    }
    g.cx = cx;
    g.cy = cy;
    const oh = castCue(balls, ob.x, ob.y, nx, ny, ob.n);
    g.oLen = oh.kind === 'none' ? 0 : oh.t;
  } else if (hit.kind === 'rail') {
    // mirror reflection off the real cushion normal (jaws are diagonal); the simulator adds throw from speed and english
    const dn = dx * hit.nx + dy * hit.ny;
    g.rx = dx - 2 * dn * hit.nx;
    g.ry = dy - 2 * dn * hit.ny;
  }
  return g;
}

/** Suggest a pocket for a ball travelling along (dx,dy) from (x,y): the one it heads toward, else the nearest. */
export function suggestPocket(x: number, y: number, dx: number, dy: number): number {
  let best = -1;
  let bestScore = -1e9;
  for (let p = 0; p < POCKETS.length; p++) {
    const P = POCKETS[p];
    const vx = P.mx - x;
    const vy = P.my - y;
    const d = Math.hypot(vx, vy) || 1;
    const cos = (vx * dx + vy * dy) / d;
    const score = cos * 2 - d / 900;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

export function nearestPocket(x: number, y: number): number {
  let best = 0;
  let bd = 1e18;
  POCKETS.forEach((P, i) => {
    const d = (P.mx - x) ** 2 + (P.my - y) ** 2;
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

export { SEGMENTS };

/**
 * Pocket the object ball is heading for, from the straight-line guide (no throw or spin), or -1.
 * Tolerances were tuned on 6,800 simulated shots at powers 0.25 / 0.5 / 0.9 with random modest spin
 * and blockers: when it lights, the ball drops in that pocket 98% of the time at every power
 * (it flags about a third of all pots; it errs on the side of saying nothing).
 * `reach` is how far the object ball can travel before its first obstruction (GuideGeom.oLen).
 * A helper for the Full guide only: it never affects the simulation.
 */
export function predictPocket(obx: number, oby: number, ox: number, oy: number, reach: number): number {
  let best = -1;
  let bt = Infinity;
  for (let i = 0; i < POCKETS.length; i++) {
    const P = POCKETS[i];
    const dx = P.mx - obx;
    const dy = P.my - oby;
    const t = dx * ox + dy * oy;
    if (t <= 0 || t > reach + 34) continue;
    const perp = Math.abs(dx * oy - dy * ox);
    if (P.corner) {
      if (perp > 13) continue;
    } else {
      // side pockets only accept balls arriving at a reasonable angle
      if (perp > 11 || Math.abs(oy) < 0.5) continue;
    }
    if (t < bt) {
      bt = t;
      best = i;
    }
  }
  return best;
}

/**
 * V26 (PC-14): how long the object-ball line is drawn. The base length follows where the ball really travels (at least
 * 3.2 R, never past the guide's reach `base`); in the Full guide only, a straight path into a pocket mouth extends the
 * line to that mouth (`pocket` is then the pocket index, else -1). Never affects the simulation.
 */
export function objLineLen(mode: 'full' | 'short' | 'pro', obx: number, oby: number, ox: number, oy: number, oLen: number, base: number): { len: number; pocket: number } {
  const R = PHY.R;
  const L = Math.max(R * 3.2, Math.min(base, oLen + R));
  if (mode !== 'full' || !(oLen > 0)) return { len: L, pocket: -1 };
  const p = predictPocket(obx, oby, ox, oy, oLen);
  if (p < 0) return { len: L, pocket: -1 };
  const P = POCKETS[p];
  const t = (P.mx - obx) * ox + (P.my - oby) * oy;
  return { len: Math.max(L, t), pocket: p };
}
