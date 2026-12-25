import { PHY } from '../core/table';

/** Rail and frame width around the playing surface, in canonical units (V10: 33, was 31, for a more substantial rail). */
export const RAIL = 33;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The single invertible transform between canonical table units and CSS pixels.
 * Portrait puts the long axis vertical with the head string at the bottom.
 */
export class View {
  portrait = false;
  s = 1;
  cx = 0;
  cy = 0;
  // canvas transform coefficients (CSS px)
  a = 1;
  b = 0;
  c = 0;
  d = 1;
  e = 0;
  f = 0;

  fit(slot: Rect, portrait: boolean): void {
    this.portrait = portrait;
    const tw = PHY.W + 2 * RAIL;
    const th = PHY.H + 2 * RAIL;
    const w = portrait ? th : tw;
    const h = portrait ? tw : th;
    this.s = Math.max(0.05, Math.min(slot.w / w, slot.h / h));
    this.cx = slot.x + slot.w / 2;
    this.cy = slot.y + slot.h / 2;
    const s = this.s;
    const { W, H } = PHY;
    if (portrait) {
      this.a = 0;
      this.b = -s;
      this.c = s;
      this.d = 0;
      this.e = this.cx - s * (H / 2);
      this.f = this.cy + s * (W / 2);
    } else {
      this.a = s;
      this.b = 0;
      this.c = 0;
      this.d = s;
      this.e = this.cx - s * (W / 2);
      this.f = this.cy - s * (H / 2);
    }
  }

  toScreen(x: number, y: number): { x: number; y: number } {
    return { x: this.a * x + this.c * y + this.e, y: this.b * x + this.d * y + this.f };
  }

  toTable(X: number, Y: number): { x: number; y: number } {
    const { W, H } = PHY;
    if (this.portrait) return { x: W / 2 - (Y - this.cy) / this.s, y: H / 2 + (X - this.cx) / this.s };
    return { x: W / 2 + (X - this.cx) / this.s, y: H / 2 + (Y - this.cy) / this.s };
  }

  /** rotate a canonical direction into screen space (no translation) */
  dirToScreen(dx: number, dy: number): { x: number; y: number } {
    return { x: (this.a * dx + this.c * dy) / this.s, y: (this.b * dx + this.d * dy) / this.s };
  }

  apply(ctx: CanvasRenderingContext2D, dpr: number): void {
    ctx.setTransform(this.a * dpr, this.b * dpr, this.c * dpr, this.d * dpr, this.e * dpr, this.f * dpr);
  }

  /** screen-space bounding rect of the table including rails */
  outer(): Rect {
    const p1 = this.toScreen(-RAIL, -RAIL);
    const p2 = this.toScreen(PHY.W + RAIL, PHY.H + RAIL);
    return { x: Math.min(p1.x, p2.x), y: Math.min(p1.y, p2.y), w: Math.abs(p2.x - p1.x), h: Math.abs(p2.y - p1.y) };
  }
}

/**
 * V26: where the called-pocket badge (radius r, CSS px) goes. `out` is the spot just outside the rail; when that circle
 * leaves the canvas (less `m`) or touches a HUD obstacle (the power strip, the spin pad, the scoreboard, the control
 * row: `side` is one rect or a list), the badge moves to the felt side of the pocket (`inward` px from the pocket,
 * toward the felt centre), further in if it still touches one. The result is clamped into the canvas; when every
 * spot is covered it is pushed sideways out of the obstacle it touches.
 */
export function badgeSpot(
  pocket: { x: number; y: number },
  out: { x: number; y: number },
  centre: { x: number; y: number },
  cw: number,
  ch: number,
  side: Rect | readonly Rect[] | null,
  r = 11,
  inward = 26,
  m = 8,
): { x: number; y: number } {
  const obs: readonly Rect[] = !side ? [] : Array.isArray(side) ? side : [side as Rect];
  const hitAt = (x: number, y: number): Rect | null => {
    for (const o of obs) if (x + r > o.x && x - r < o.x + o.w && y + r > o.y && y - r < o.y + o.h) return o;
    return null;
  };
  const off = (x: number, y: number) => x - r < m || y - r < m || x + r > cw - m || y + r > ch - m;
  const clampX = (x: number) => Math.max(m + r, Math.min(cw - m - r, x));
  const clampY = (y: number) => Math.max(m + r, Math.min(ch - m - r, y));
  if (!off(out.x, out.y) && !hitAt(out.x, out.y)) return { x: out.x, y: out.y };
  const dx = centre.x - pocket.x;
  const dy = centre.y - pocket.y;
  const d = Math.hypot(dx, dy) || 1;
  let first: { x: number; y: number } | null = null;
  for (const k of [1, 1.6, 2.3, 3.1]) {
    const x = clampX(pocket.x + (dx / d) * inward * k);
    const y = clampY(pocket.y + (dy / d) * inward * k);
    if (!first) first = { x, y };
    if (!hitAt(x, y)) return { x, y };
  }
  let { x, y } = first!;
  const o = hitAt(x, y);
  if (o) {
    // out of the obstacle on whichever side has room (the felt side first)
    const left = o.x - r - 1;
    const right = o.x + o.w + r + 1;
    const nx = left >= m + r && (centre.x < o.x || right > cw - m - r) ? left : right;
    if (!hitAt(nx, y) && nx >= m + r && nx <= cw - m - r) x = nx;
    else {
      const up = o.y - r - 1;
      const down = o.y + o.h + r + 1;
      y = clampY(centre.y < o.y && up >= m + r ? up : down);
    }
  }
  return { x, y };
}
