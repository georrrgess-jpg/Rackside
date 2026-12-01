import { PHY, SEGMENTS, POCKETS, FOOT_SPOT, HEAD_STRING } from './table';
import { mulberry32 } from './rng';

export interface Ball {
  /** ball number, 0 = cue ball, 8 = the 8 */
  n: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** roll velocity: surface velocity where the ball touches the cloth */
  ux: number;
  uy: number;
  /** english: surface speed at the equator, + is right english */
  es: number;
  on: boolean;
  /** pocket index when pocketed, else -1 */
  pk: number;
}

export type SimEvent =
  | { t: 'bb'; a: number; b: number; s: number; time: number; k: number }
  | { t: 'cu'; a: number; s: number; j: boolean; time: number; k: number; w: number }
  | { t: 'pk'; a: number; p: number; rec: boolean; time: number; k: number };

export interface Sim {
  balls: Ball[];
  events: SimEvent[];
  time: number;
  steps: number;
  seq: number;
  moving: boolean;
  timedOut: boolean;
}

export interface Strike {
  ang: number;
  pow: number;
  /** side spin -1 left .. +1 right */
  a: number;
  /** top/back spin -1 draw .. +1 follow */
  b: number;
}

/** Resolved initial velocities. Stored with a pending shot so replays need no trig. */
export interface StrikeVec {
  vx: number;
  vy: number;
  ux: number;
  uy: number;
  es: number;
}

const { R, G, STOP, W, H } = PHY;
const D2 = 4 * R * R;

export function makeBall(n: number, x: number, y: number): Ball {
  return { n, x, y, vx: 0, vy: 0, ux: 0, uy: 0, es: 0, on: true, pk: -1 };
}

export function cloneBalls(B: Ball[]): Ball[] {
  return B.map((b) => ({ ...b }));
}

export function strikeVec(s: Strike): StrikeVec {
  const pow = Math.max(0, Math.min(1, s.pow));
  const v = PHY.MINV + pow * (PHY.MAXV - PHY.MINV);
  const cx = Math.cos(s.ang);
  const cy = Math.sin(s.ang);
  const b = Math.max(-1, Math.min(1, s.b));
  const a = Math.max(-1, Math.min(1, s.a));
  return { vx: cx * v, vy: cy * v, ux: cx * v * 1.25 * b, uy: cy * v * 1.25 * b, es: v * 0.6 * a };
}

export function applyStrike(B: Ball[], sv: StrikeVec): void {
  const c = B[0];
  c.vx = sv.vx;
  c.vy = sv.vy;
  c.ux = sv.ux;
  c.uy = sv.uy;
  c.es = sv.es;
}

export function newSim(B: Ball[]): Sim {
  return { balls: B, events: [], time: 0, steps: 0, seq: 0, moving: true, timedOut: false };
}

function isMoving(b: Ball): boolean {
  return b.on && (b.vx !== 0 || b.vy !== 0 || b.ux !== 0 || b.uy !== 0);
}

function friction(b: Ball, h: number): void {
  const sx = b.vx - b.ux;
  const sy = b.vy - b.uy;
  const slip = Math.hypot(sx, sy);
  if (slip > 0.5) {
    const a = PHY.MUS * G * h;
    if (slip <= 3.5 * a) {
      const rx = (5 * b.vx + 2 * b.ux) / 7;
      const ry = (5 * b.vy + 2 * b.uy) / 7;
      b.vx = b.ux = rx;
      b.vy = b.uy = ry;
    } else {
      const dx = sx / slip;
      const dy = sy / slip;
      b.vx -= dx * a;
      b.vy -= dy * a;
      b.ux += dx * 2.5 * a;
      b.uy += dy * 2.5 * a;
    }
  } else {
    const s = Math.hypot(b.vx, b.vy);
    if (s > 0) {
      let dec = PHY.MUR * G;
      if (s < PHY.VL) dec += PHY.MURL * G * (1 - s / PHY.VL);
      dec *= h;
      if (s <= dec) {
        b.vx = b.vy = 0;
      } else {
        const k = (s - dec) / s;
        b.vx *= k;
        b.vy *= k;
      }
    }
    b.ux = b.vx;
    b.uy = b.vy;
  }
  if (b.es !== 0) {
    const d = PHY.SPIN_DECAY * G * h;
    if (Math.abs(b.es) <= d) b.es = 0;
    else b.es -= Math.sign(b.es) * d;
  }
}

function collideBalls(sim: Sim, h: number): void {
  const B = sim.balls;
  const n = B.length;
  for (let pass = 0; pass < 12; pass++) {
    let any = false;
    for (let i = 0; i < n; i++) {
      const bi = B[i];
      if (!bi.on) continue;
      for (let j = i + 1; j < n; j++) {
        const bj = B[j];
        if (!bj.on) continue;
        let dx = bj.x - bi.x;
        let dy = bj.y - bi.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= D2 - 1e-9) continue;
        const wx = bj.vx - bi.vx;
        const wy = bj.vy - bi.vy;
        const dw = dx * wx + dy * wy;
        if (dw < 0) {
          // approaching: rewind to the exact instant of first touch
          const ww = wx * wx + wy * wy;
          const disc = dw * dw - ww * (d2 - D2);
          let tau = ww > 0 ? (dw + Math.sqrt(Math.max(0, disc))) / ww : 0;
          if (!(tau >= 0)) tau = 0;
          if (tau > h * 1.5) tau = h * 1.5;
          bi.x -= bi.vx * tau;
          bi.y -= bi.vy * tau;
          bj.x -= bj.vx * tau;
          bj.y -= bj.vy * tau;
          dx = bj.x - bi.x;
          dy = bj.y - bi.y;
          const dl = Math.hypot(dx, dy) || 1;
          const nx = dx / dl;
          const ny = dy / dl;
          const vn = (bj.vx - bi.vx) * nx + (bj.vy - bi.vy) * ny;
          if (vn < 0) {
            const J = (-(1 + PHY.EB) / 2) * vn;
            bi.vx -= J * nx;
            bi.vy -= J * ny;
            bj.vx += J * nx;
            bj.vy += J * ny;
            sim.events.push({ t: 'bb', a: bi.n, b: bj.n, s: -vn, time: sim.time, k: sim.seq++ });
            any = true;
          }
          bi.x += bi.vx * tau;
          bi.y += bi.vy * tau;
          bj.x += bj.vx * tau;
          bj.y += bj.vy * tau;
          separate(bi, bj);
        } else {
          separate(bi, bj);
        }
      }
    }
    if (!any) break;
  }
}

function separate(bi: Ball, bj: Ball): void {
  const dx = bj.x - bi.x;
  const dy = bj.y - bi.y;
  const d = Math.hypot(dx, dy);
  const min = 2 * R;
  if (d >= min) return;
  let nx: number;
  let ny: number;
  if (d < 1e-9) {
    nx = 1;
    ny = 0;
  } else {
    nx = dx / d;
    ny = dy / d;
  }
  const push = (min - d) / 2 + 1e-6;
  bi.x -= nx * push;
  bi.y -= ny * push;
  bj.x += nx * push;
  bj.y += ny * push;
}

function cushions(sim: Sim): void {
  for (const b of sim.balls) {
    if (!b.on) continue;
    if (b.x > R + 40 && b.x < W - R - 40 && b.y > R + 40 && b.y < H - R - 40) continue;
    for (const s of SEGMENTS) {
      const ex = s.bx - s.ax;
      const ey = s.by - s.ay;
      const L2 = ex * ex + ey * ey;
      let t = ((b.x - s.ax) * ex + (b.y - s.ay) * ey) / L2;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const cx = s.ax + ex * t;
      const cy = s.ay + ey * t;
      const dx = b.x - cx;
      const dy = b.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= R * R) continue;
      const d = Math.sqrt(d2);
      let nx: number;
      let ny: number;
      if (d < 1e-6) {
        nx = s.nx;
        ny = s.ny;
      } else {
        nx = dx / d;
        ny = dy / d;
      }
      b.x = cx + nx * R;
      b.y = cy + ny * R;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        const tx = ny;
        const ty = -nx;
        const vt = b.vx * tx + b.vy * ty;
        const into = -vn;
        const vt2 = vt * PHY.CF + b.es * PHY.ENG * Math.min(1, into / 600);
        b.vx = nx * into * PHY.EC + tx * vt2;
        b.vy = ny * into * PHY.EC + ty * vt2;
        b.es *= 0.55;
        const un = b.ux * nx + b.uy * ny;
        if (un < 0) {
          b.ux -= nx * un * 1.4;
          b.uy -= ny * un * 1.4;
        }
        if (into > 2) {
          // wall: 0 top, 1 bottom, 2 left, 3 right, -1 jaw
          const w = s.jaw ? -1 : s.ny > 0.5 ? 0 : s.ny < -0.5 ? 1 : s.nx > 0.5 ? 2 : 3;
          sim.events.push({ t: 'cu', a: b.n, s: into, j: s.jaw, time: sim.time, k: sim.seq++, w });
        }
      }
    }
  }
}

function pockets(sim: Sim): void {
  for (const b of sim.balls) {
    if (!b.on) continue;
    let hit = -1;
    for (let p = 0; p < POCKETS.length; p++) {
      const P = POCKETS[p];
      const dx = b.x - P.x;
      const dy = b.y - P.y;
      if (dx * dx + dy * dy < P.r * P.r) {
        hit = p;
        break;
      }
    }
    let rec = false;
    if (hit < 0 && (b.x < -40 || b.x > W + 40 || b.y < -40 || b.y > H + 40)) {
      // emergency recovery: never expected; logged separately from a real pot
      rec = true;
      let best = 1e18;
      for (let p = 0; p < POCKETS.length; p++) {
        const d = (b.x - POCKETS[p].x) ** 2 + (b.y - POCKETS[p].y) ** 2;
        if (d < best) {
          best = d;
          hit = p;
        }
      }
    }
    if (hit >= 0) {
      b.on = false;
      b.pk = hit;
      b.vx = b.vy = b.ux = b.uy = b.es = 0;
      sim.events.push({ t: 'pk', a: b.n, p: hit, rec, time: sim.time, k: sim.seq++ });
    }
  }
}

/** Advance one fixed 1/120 s step. Returns true while anything moves. */
export function step(sim: Sim): boolean {
  const B = sim.balls;
  const dt = PHY.DT;
  let vmax = 0;
  for (const b of B) {
    if (!b.on) continue;
    const s = Math.hypot(b.vx, b.vy);
    if (s > vmax) vmax = s;
  }
  const n = Math.max(1, Math.ceil((vmax * dt) / PHY.MAX_SUB_TRAVEL));
  const h = dt / n;
  for (let k = 0; k < n; k++) {
    for (const b of B) {
      if (!isMoving(b)) continue;
      friction(b, h);
      b.x += b.vx * h;
      b.y += b.vy * h;
    }
    collideBalls(sim, h);
    cushions(sim);
    pockets(sim);
    sim.time += h;
  }
  let moving = false;
  for (const b of B) {
    if (!b.on) continue;
    if (Math.abs(b.vx) < STOP && Math.abs(b.vy) < STOP && Math.hypot(b.vx, b.vy) < STOP && Math.hypot(b.ux, b.uy) < STOP) {
      b.vx = b.vy = b.ux = b.uy = 0;
      b.es = 0;
    } else moving = true;
  }
  sim.steps++;
  sim.moving = moving;
  if (moving && sim.time >= PHY.MAX_SIM_T) {
    sim.timedOut = true;
    sim.moving = false;
    for (const b of B) {
      b.vx = b.vy = b.ux = b.uy = b.es = 0;
    }
    return false;
  }
  return moving;
}

/** Run a shot to the end headlessly (AI, tests, resume). Same step as live play. */
export function run(B: Ball[], maxT: number = PHY.MAX_SIM_T): Sim {
  const sim = newSim(B);
  while (step(sim)) {
    if (sim.time >= maxT) {
      sim.timedOut = true;
      break;
    }
  }
  return sim;
}

/** Seeded rack. Index = ball number. */
export function rack(seed: number): Ball[] {
  const rng = mulberry32(seed);
  const D = 2 * R * 1.03;
  const dx = D * Math.cos(Math.PI / 6);
  const pos: [number, number][] = [];
  for (let r = 0; r < 5; r++) {
    for (let k = 0; k <= r; k++) {
      pos.push([FOOT_SPOT.x + r * dx, FOOT_SPOT.y + (k - r / 2) * D]);
    }
  }
  // position 4 = middle of the third row (the 8); 10 and 14 = back corners
  const solids = [1, 2, 3, 4, 5, 6, 7];
  const stripes = [9, 10, 11, 12, 13, 14, 15];
  const pick = (arr: number[]) => arr.splice(Math.floor(rng.next() * arr.length), 1)[0];
  const assign: number[] = new Array(15).fill(-1);
  assign[4] = 8;
  const solidLeft = rng.next() < 0.5;
  assign[10] = solidLeft ? pick(solids) : pick(stripes);
  assign[14] = solidLeft ? pick(stripes) : pick(solids);
  const rest = [...solids, ...stripes];
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  let ri = 0;
  for (let p = 0; p < 15; p++) if (assign[p] < 0) assign[p] = rest[ri++];
  const B: Ball[] = [];
  B[0] = makeBall(0, HEAD_STRING, PHY.H / 2);
  for (let p = 0; p < 15; p++) {
    const nx = (rng.next() - 0.5) * 0.6;
    const ny = (rng.next() - 0.5) * 0.6;
    B[assign[p]] = makeBall(assign[p], pos[p][0] + nx, pos[p][1] + ny);
  }
  return B;
}

export function inPlayArea(x: number, y: number): boolean {
  return x >= R && x <= W - R && y >= R && y <= H - R;
}

export function canPlace(B: Ball[], x: number, y: number, kitchen: boolean, ignore = 0): boolean {
  if (!inPlayArea(x, y)) return false;
  if (kitchen && x > PHY.W / 4) return false;
  for (const b of B) {
    if (!b.on || b.n === ignore) continue;
    if ((b.x - x) ** 2 + (b.y - y) ** 2 < (2 * R + 0.5) ** 2) return false;
  }
  return true;
}

/** Snap a requested cue ball spot to the nearest legal spot (spiral search). */
export function nearestFree(B: Ball[], x: number, y: number, kitchen: boolean): { x: number; y: number } {
  const cx = Math.max(R, Math.min((kitchen ? PHY.W / 4 : W - R), x));
  const cy = Math.max(R, Math.min(H - R, y));
  if (canPlace(B, cx, cy, kitchen)) return { x: cx, y: cy };
  for (let rad = 2; rad < 900; rad += 2) {
    const steps = Math.max(8, Math.ceil((2 * Math.PI * rad) / 4));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (canPlace(B, px, py, kitchen)) return { x: px, y: py };
    }
  }
  return { x: R, y: R };
}

/** Respot the 8 on the foot spot, else the nearest free spot behind it, never overlapping. */
export function spot8(B: Ball[]): void {
  const b8 = B[8];
  const free = (x: number, y: number) => {
    if (!inPlayArea(x, y)) return false;
    for (const b of B) {
      if (!b.on || b.n === 8) continue;
      if ((b.x - x) ** 2 + (b.y - y) ** 2 < (2 * R + 0.5) ** 2) return false;
    }
    return true;
  };
  let tx = FOOT_SPOT.x;
  let ty = FOOT_SPOT.y;
  if (!free(tx, ty)) {
    let found = false;
    // along the long string toward the foot rail, then toward the head
    for (let d = 1; d < 440 && !found; d += 1) {
      for (const sx of [FOOT_SPOT.x + d, FOOT_SPOT.x - d]) {
        if (free(sx, ty)) {
          tx = sx;
          found = true;
          break;
        }
      }
    }
    if (!found) {
      const p = nearestFree(B.filter((b) => b.n !== 8), FOOT_SPOT.x, FOOT_SPOT.y, false);
      tx = p.x;
      ty = p.y;
    }
  }
  b8.x = tx;
  b8.y = ty;
  b8.on = true;
  b8.pk = -1;
  b8.vx = b8.vy = b8.ux = b8.uy = b8.es = 0;
}
