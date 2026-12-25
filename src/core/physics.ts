import { PHY, SEGMENTS, POCKETS, FOOT_SPOT, HEAD_STRING, type Seg } from './table';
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
  | { t: 'pk'; a: number; p: number; rec: boolean; time: number; k: number; /** V26: the ball's speed as it dropped (presentation only) */ s?: number };

export interface Sim {
  balls: Ball[];
  events: SimEvent[];
  time: number;
  steps: number;
  seq: number;
  moving: boolean;
  timedOut: boolean;
  /** when each pair of balls last collided (index i*n+j), so a re-hit inside the contact time can be inelastic */
  hit?: Float64Array;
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

/** Is this the untouched opening rack (15 balls in the triangle, cue ball behind it)? */
export function isOpeningRack(B: Ball[]): boolean {
  if (!B[0] || !B[0].on || B[0].x >= FOOT_SPOT.x - 2 * R) return false;
  const D = 2 * R + PHY.RGAP;
  const xMax = FOOT_SPOT.x + 4 * D * Math.cos(Math.PI / 6) + 1;
  let n = 0;
  for (const b of B) {
    if (b.n === 0) continue;
    if (!b.on || b.vx !== 0 || b.vy !== 0 || b.x < FOOT_SPOT.x - 1 || b.x > xMax || Math.abs(b.y - FOOT_SPOT.y) > 2 * D + 1) return false;
    n++;
  }
  return n === 15;
}

/** Resolved strike for these balls: an opening break is struck PHY.BREAKV times harder, everything else as strikeVec. */
export function strikeVecFor(B: Ball[], s: Strike): StrikeVec {
  const v = strikeVec(s);
  if (!isOpeningRack(B)) return v;
  const k = PHY.BREAKV;
  return { vx: v.vx * k, vy: v.vy * k, ux: v.ux * k, uy: v.uy * k, es: v.es * k };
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

/** most contact rounds resolved inside one sub-step (a safety bound for pathological squeezes) */
const MAX_EVENTS = 64;
// scratch for one round of contacts
const GI: number[] = [];
const GJ: number[] = [];
const GS: number[] = [];
let NX = new Float64Array(64);
let NY = new Float64Array(64);
let VN0 = new Float64Array(64);
let LAM = new Float64Array(64);
let again = new Uint8Array(64);

/**
 * Move every ball through one sub-step of length h as rounds of exact collisions, in time order.
 * A pair's time of impact comes from solving |relative position + relative velocity * s| = 2R from the balls'
 * current spots, so a contact is found whenever two paths touch (a thin graze included), whatever the step size.
 * Contacts that fall within PHY.WIN of the first one are one round and are resolved together from the same
 * velocities, the way real balls (which stay in contact for a moment) share an impact through a tight rack;
 * resolving them one by one would shoot all the energy down the lines of centres to the back corners (a Newton's
 * cradle) and leave the rest of the rack asleep. A ball that reaches a cushion before the round turns first.
 */
function advance(sim: Sim, h: number): void {
  const B = sim.balls;
  const n = B.length;
  if (NX.length < n * n) {
    NX = new Float64Array(n * n);
    NY = new Float64Array(n * n);
    VN0 = new Float64Array(n * n);
    LAM = new Float64Array(n * n);
    again = new Uint8Array(n * n);
  }
  // leftover overlaps that are not closing (placement, cushion squeezes) are just pushed apart
  for (let i = 0; i < n; i++) {
    const bi = B[i];
    if (!bi.on) continue;
    for (let j = i + 1; j < n; j++) {
      const bj = B[j];
      if (!bj.on) continue;
      const dx = bj.x - bi.x;
      const dy = bj.y - bi.y;
      if (dx * dx + dy * dy >= D2 - 1e-9) continue;
      if (dx * (bj.vx - bi.vx) + dy * (bj.vy - bi.vy) >= 0) separate(bi, bj);
    }
  }
  if (!sim.hit || sim.hit.length !== n * n) sim.hit = new Float64Array(n * n).fill(-1);
  const hit = sim.hit;
  let t = 0;
  for (let ev = 0; ev < MAX_EVENTS; ev++) {
    const rem = h - t;
    GI.length = 0;
    GJ.length = 0;
    GS.length = 0;
    let first = rem + PHY.WIN;
    for (let i = 0; i < n; i++) {
      const bi = B[i];
      if (!bi.on) continue;
      for (let j = i + 1; j < n; j++) {
        const bj = B[j];
        if (!bj.on) continue;
        const wx = bj.vx - bi.vx;
        const wy = bj.vy - bi.vy;
        const ww = wx * wx + wy * wy;
        if (ww === 0) continue;
        const dx = bj.x - bi.x;
        const dy = bj.y - bi.y;
        const dw = dx * wx + dy * wy;
        if (dw >= 0) continue;
        const d2 = dx * dx + dy * dy;
        let s = 0;
        if (d2 > D2 + 1e-9) {
          const disc = dw * dw - ww * (d2 - D2);
          if (disc < 0) continue;
          s = (-dw - Math.sqrt(disc)) / ww;
          if (s < 0) s = 0;
        }
        if (s > rem + PHY.WIN) continue;
        GI.push(i);
        GJ.push(j);
        GS.push(s);
        if (s < first) first = s;
      }
    }
    if (GI.length === 0) break;
    // the round: contacts within WIN of the first one (never past the end of the sub-step)
    const last = Math.min(first + PHY.WIN, rem);
    if (first > rem) break;
    // a cushion met before the round comes first
    let ck = -1;
    let cs = first;
    for (let g = 0; g < GI.length; g++) {
      if (GS[g] > last) continue;
      for (let q = 0; q < 2; q++) {
        const k = q ? GJ[g] : GI[g];
        if (!nearRail(B[k])) continue;
        const sc = cushionTouch(B[k], first);
        if (sc >= 0 && sc < cs) {
          cs = sc;
          ck = k;
        }
      }
    }
    if (ck >= 0) {
      flyAll(B, cs);
      t += cs;
      reflect(sim, B[ck], CNX, CNY, CSEG!);
      continue;
    }
    flyAll(B, first);
    t += first;
    // one round: solve every contact together. Each pair leaves at e times the speed it arrived at (from the
    // velocities at the start of the round) while no impulse may pull balls together; projected Gauss-Seidel
    // converges on the one consistent answer, so ball numbers and scan order do not matter
    let m = 0;
    for (let g = 0; g < GI.length; g++) {
      if (GS[g] > last) continue;
      const bi = B[GI[g]];
      const bj = B[GJ[g]];
      const dx = bj.x - bi.x;
      const dy = bj.y - bi.y;
      const dl = Math.hypot(dx, dy) || 1;
      GI[m] = GI[g];
      GJ[m] = GJ[g];
      GS[m] = GS[g];
      NX[m] = dx / dl;
      NY[m] = dy / dl;
      VN0[m] = (bj.vx - bi.vx) * NX[m] + (bj.vy - bi.vy) * NY[m];
      LAM[m] = 0;
      m++;
    }
    // balls that hit a moment ago have not really parted yet (a real impact lasts a few hundred microseconds)
    for (let g = 0; g < m; g++) again[g] = sim.time + t - hit[GI[g] * n + GJ[g]] < PHY.CT ? 1 : 0;
    const iters = m > 1 ? 24 : 1;
    for (let it = 0; it < iters; it++) {
      let dmax = 0;
      for (let g = 0; g < m; g++) {
        const bi = B[GI[g]];
        const bj = B[GJ[g]];
        const vn = (bj.vx - bi.vx) * NX[g] + (bj.vy - bi.vy) * NY[g];
        const want = VN0[g] < 0 ? -restitution(PHY.EB, PHY.EBH, VN0[g]) * (again[g] ? PHY.EAG : 1) * VN0[g] : 0;
        let nl = LAM[g] + (want - vn) / 2;
        if (nl < 0) nl = 0;
        const d = nl - LAM[g];
        if (d === 0) continue;
        LAM[g] = nl;
        bi.vx -= d * NX[g];
        bi.vy -= d * NY[g];
        bj.vx += d * NX[g];
        bj.vy += d * NY[g];
        if (Math.abs(d) > dmax) dmax = Math.abs(d);
      }
      if (dmax < 1e-7) break;
    }
    let any = false;
    for (let g = 0; g < m; g++) {
      if (LAM[g] > 0 && VN0[g] < 0) {
        sim.events.push({ t: 'bb', a: B[GI[g]].n, b: B[GJ[g]].n, s: -VN0[g], time: sim.time, k: sim.seq++ });
        hit[GI[g] * n + GJ[g]] = sim.time + t;
        any = true;
      }
    }
    GI.length = m;
    for (let g = 0; g < m; g++) separate(B[GI[g]], B[GJ[g]]);
    if (!any) break;
  }
  flyAll(B, h - t);
}

/** impact speed softens the rebound: full restitution below VE0, the high-speed value at VE1 and above */
function restitution(e0: number, e1: number, speed: number): number {
  const a = speed < 0 ? -speed : speed;
  if (a <= PHY.VE0) return e0;
  return e0 + (e1 - e0) * Math.min(1, (a - PHY.VE0) / (PHY.VE1 - PHY.VE0));
}

function flyAll(B: Ball[], s: number): void {
  if (s <= 0) return;
  for (const b of B) {
    if (b.on && (b.vx !== 0 || b.vy !== 0)) {
      b.x += b.vx * s;
      b.y += b.vy * s;
    }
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

function nearRail(b: Ball): boolean {
  return !(b.x > R + 40 && b.x < W - R - 40 && b.y > R + 40 && b.y < H - R - 40);
}

// the cushion found by cushionTouch
let CNX = 0;
let CNY = 0;
let CSEG: Seg | null = null;

/** Time (seconds, within tmax) until a ball first reaches a cushion or jaw on its present heading, or -1. */
function cushionTouch(b: Ball, tmax: number): number {
  const sp = Math.hypot(b.vx, b.vy);
  if (sp === 0) return -1;
  const ux = b.vx / sp;
  const uy = b.vy / sp;
  const reach = sp * tmax;
  let best = -1;
  const take = (d: number, nx: number, ny: number, s: Seg) => {
    if (d >= 0 && d <= reach && (best < 0 || d / sp < best)) {
      best = d / sp;
      CNX = nx;
      CNY = ny;
      CSEG = s;
    }
  };
  for (const s of SEGMENTS) {
    const dn = ux * s.nx + uy * s.ny;
    if (dn < -1e-9) {
      const d = (R - ((b.x - s.ax) * s.nx + (b.y - s.ay) * s.ny)) / dn;
      if (d >= 0 && d <= reach) {
        const ex = s.bx - s.ax;
        const ey = s.by - s.ay;
        const u = ((b.x + ux * d - s.ax) * ex + (b.y + uy * d - s.ay) * ey) / (ex * ex + ey * ey);
        if (u >= 0 && u <= 1) take(d, s.nx, s.ny, s);
      }
    }
    for (let e = 0; e < 2; e++) {
      const cx = e ? s.bx : s.ax;
      const cy = e ? s.by : s.ay;
      const fx = b.x - cx;
      const fy = b.y - cy;
      const bq = fx * ux + fy * uy;
      const cq = fx * fx + fy * fy - R * R;
      if (cq <= 0) continue;
      const disc = bq * bq - cq;
      if (disc < 0) continue;
      const d = -bq - Math.sqrt(disc);
      if (d > 0 && d <= reach) take(d, (fx + ux * d) / R, (fy + uy * d) / R, s);
    }
  }
  return best;
}

/** the bounce itself: rebound along the contact normal, friction along the cushion, english bites */
function reflect(sim: Sim, b: Ball, nx: number, ny: number, s: Seg): void {
  const vn = b.vx * nx + b.vy * ny;
  if (vn >= 0) return;
  const tx = ny;
  const ty = -nx;
  const vt = b.vx * tx + b.vy * ty;
  const into = -vn;
  const vt2 = vt * PHY.CF + b.es * PHY.ENG * Math.min(1, into / 600);
  const ec = restitution(PHY.EC, PHY.ECH, into);
  b.vx = nx * into * ec + tx * vt2;
  b.vy = ny * into * ec + ty * vt2;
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

function cushions(sim: Sim): void {
  for (const b of sim.balls) {
    if (!b.on || !nearRail(b)) continue;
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
      reflect(sim, b, nx, ny, s);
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
      const s = Math.hypot(b.vx, b.vy);
      b.on = false;
      b.pk = hit;
      b.vx = b.vy = b.ux = b.uy = b.es = 0;
      sim.events.push({ t: 'pk', a: b.n, p: hit, rec, time: sim.time, k: sim.seq++, s });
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
    for (const b of B) if (isMoving(b)) friction(b, h);
    advance(sim, h);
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
  const D = 2 * R + PHY.RGAP;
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
    const nx = (rng.next() - 0.5) * 2 * PHY.RJIT;
    const ny = (rng.next() - 0.5) * 2 * PHY.RJIT;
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
