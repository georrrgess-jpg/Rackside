/**
 * V15 venue lighting, baked once with the table (no per-frame cost). The room's key light falls on the cloth as a
 * soft-light pool, the corners fall into the room's own deep colour, and the rail picks up a material sheen
 * (wood, brass, chrome, stone). Everything is a light, low-alpha overlay on top of the equipped felt, rail and trim,
 * so every cloth, trim and ball set still reads; Table Clarity halves it. The glow around the table is painted by
 * the scene into its static backdrop (drawVenueHalo).
 */
import type { VenueTheme } from './venue-theme';

type G = CanvasRenderingContext2D;

const rgba = (hex: string, a: number): string => {
  const v = parseInt(hex.slice(1), 16);
  return `rgba(${v >> 16},${(v >> 8) & 255},${v & 255},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
};

/** a soft elliptical pool of one colour, composited with `op` */
function pool(g: G, op: GlobalCompositeOperation, cx: number, cy: number, rx: number, ry: number, color: string, a: number): void {
  g.save();
  g.globalCompositeOperation = op;
  g.translate(cx, cy);
  g.scale(1, ry / rx);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  gr.addColorStop(0, rgba(color, a));
  gr.addColorStop(0.45, rgba(color, a * 0.5));
  gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr;
  g.fillRect(-rx, -rx, rx * 2, rx * 2);
  g.restore();
}

/** light entering from an edge: a gradient of `depth` units from the edge inward */
function edge(g: G, op: GlobalCompositeOperation, side: 'l' | 'r' | 't' | 'b', W: number, H: number, depth: number, color: string, a: number): void {
  g.save();
  g.globalCompositeOperation = op;
  const gr =
    side === 'l' ? g.createLinearGradient(0, 0, depth, 0) : side === 'r' ? g.createLinearGradient(W, 0, W - depth, 0) : side === 't' ? g.createLinearGradient(0, 0, 0, depth) : g.createLinearGradient(0, H, 0, H - depth);
  gr.addColorStop(0, rgba(color, a));
  gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr;
  g.fillRect(-40, -40, W + 80, H + 80);
  g.restore();
}

function ringPath(g: G, W: number, H: number, rail: number, cush: number): void {
  const x = -rail;
  const y = -rail;
  const w = W + 2 * rail;
  const h = H + 2 * rail;
  const r = 16;
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
  g.rect(-cush, -cush, W + 2 * cush, H + 2 * cush);
}

export function drawVenueLight(g: G, th: VenueTheme, W: number, H: number, rail: number, cush: number, clarity: boolean): void {
  const k = (th.k ?? 1) * (clarity ? 0.5 : 1);
  g.save();

  // ---------------------------------------------------------------- rail: material sheen over whatever wood or trim is equipped
  g.save();
  ringPath(g, W, H, rail, cush);
  g.clip('evenodd');
  const mat = th.mat;
  g.globalCompositeOperation = 'soft-light';
  g.fillStyle = rgba(th.glow, (mat === 'chrome' ? 0.5 : mat === 'stone' ? 0.32 : 0.38) * k);
  g.fillRect(-rail, -rail, W + 2 * rail, H + 2 * rail);
  g.globalCompositeOperation = 'source-over';
  const band = g.createLinearGradient(-rail, -rail, W * 0.55, H + rail);
  const sheen = mat === 'brass' ? '#ffe39a' : mat === 'chrome' ? '#e8f4ff' : mat === 'stone' ? '#ffffff' : th.lamp;
  const sa = (mat === 'chrome' ? 0.3 : mat === 'brass' ? 0.26 : mat === 'stone' ? 0.2 : 0.16) * k;
  band.addColorStop(0, rgba(sheen, 0));
  band.addColorStop(0.22, rgba(sheen, sa));
  band.addColorStop(mat === 'chrome' ? 0.3 : 0.4, rgba(sheen, sa * 0.2));
  band.addColorStop(0.7, rgba(sheen, 0));
  band.addColorStop(0.86, rgba(sheen, sa * 0.55));
  band.addColorStop(1, rgba(sheen, 0));
  g.fillStyle = band;
  g.fillRect(-rail, -rail, W + 2 * rail, H + 2 * rail);
  // the lamp's reflection on the near rail: a thin bright line just inside the outer lip
  g.strokeStyle = rgba(th.lamp, 0.34 * k);
  g.lineWidth = 1.1;
  g.strokeRect(-rail + 4.4, -rail + 4.4, W + 2 * rail - 8.8, H + 2 * rail - 8.8);
  g.restore();

  // ---------------------------------------------------------------- cloth and cushions: key light and falloff
  g.save();
  g.beginPath();
  g.rect(-cush, -cush, W + 2 * cush, H + 2 * cush);
  g.clip();
  const cx = W / 2;
  const cy = H / 2;
  // corners fall into the room's own colour (multiply keeps the pockets black)
  const vig = (a: number): void => {
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.translate(cx, cy);
    g.scale(1, H / W);
    const vg = g.createRadialGradient(0, 0, W * 0.22, 0, 0, W * 0.62);
    vg.addColorStop(0, rgba(th.shade, 0));
    vg.addColorStop(1, rgba(th.shade, a));
    g.fillStyle = vg;
    g.fillRect(-W, -W, W * 2, W * 2);
    g.restore();
  };
  switch (th.style) {
    case 'pendants':
      vig(0.2 * k);
      for (const f of [0.2, 0.5, 0.8]) pool(g, 'soft-light', W * f, cy, W * 0.2, H * 0.72, th.lamp, 0.62 * k);
      break;
    case 'spot':
      vig(0.3 * k);
      pool(g, 'soft-light', cx, cy, W * 0.46, H * 1.0, th.lamp, 0.8 * k);
      pool(g, 'screen', cx, cy, W * 0.3, H * 0.6, th.lamp, 0.05 * k);
      break;
    case 'window': {
      vig(0.2 * k);
      g.save();
      g.translate(cx, cy);
      g.rotate(-0.5);
      for (const off of [-0.2, 0.05, 0.3]) {
        const x0 = W * off;
        const bw = W * (off === 0.05 ? 0.16 : 0.1);
        const lg = g.createLinearGradient(x0 - bw, 0, x0 + bw, 0);
        lg.addColorStop(0, rgba(th.lamp, 0));
        lg.addColorStop(0.5, rgba(th.lamp, 0.5 * k));
        lg.addColorStop(1, rgba(th.lamp, 0));
        g.globalCompositeOperation = 'soft-light';
        g.fillStyle = lg;
        g.fillRect(x0 - bw, -W, bw * 2, W * 2);
      }
      g.restore();
      pool(g, 'soft-light', cx, cy, W * 0.4, H * 0.9, th.lamp, 0.3 * k);
      break;
    }
    case 'cove':
      vig(0.12 * k);
      for (const s of ['l', 'r'] as const) edge(g, 'soft-light', s, W, H, W * 0.22, th.glow, 0.6 * k);
      for (const s of ['t', 'b'] as const) edge(g, 'soft-light', s, W, H, H * 0.3, th.glow2 ?? th.glow, 0.5 * k);
      pool(g, 'soft-light', cx, cy, W * 0.36, H * 0.8, th.lamp, 0.3 * k);
      break;
    case 'neon':
      vig(0.22 * k);
      edge(g, 'soft-light', 'l', W, H, W * 0.5, th.lamp, 0.62 * k);
      edge(g, 'soft-light', 'r', W, H, W * 0.5, th.glow2 ?? th.glow, 0.62 * k);
      break;
    case 'edge':
      vig(0.28 * k);
      edge(g, 'soft-light', 'b', W, H, H * 0.5, th.lamp, 0.7 * k);
      edge(g, 'soft-light', 't', W, H, H * 0.4, th.lamp, 0.55 * k);
      for (const s of ['l', 'r'] as const) edge(g, 'soft-light', s, W, H, W * 0.16, th.lamp, 0.55 * k);
      break;
  }
  g.restore();
  if (th.arena) drawArena(g, th.arena, W, H, rail, cush, k);
  g.restore();
}

/**
 * V23 Ranked arena markings, baked with the table: a rank-coloured pinstripe on the rail just outside the cushions,
 * a lit head string, ringed head, centre and foot spots, and a faint crest ring at the centre of the cloth. The
 * table bake draws its usual faint white head string and spots over these.
 */
function drawArena(g: G, c: string, W: number, H: number, rail: number, cush: number, k: number): void {
  g.save();
  // the pinstripe: a soft wide glow under a crisp line, on the rail's inner edge, broken at the six pockets
  const pin = (inset: number, w: number, a: number): void => {
    const e = inset;
    const cg = 30; // clear of a corner pocket
    const mg = 26; // clear of a side pocket
    g.strokeStyle = rgba(c, a * k);
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath();
    for (const y of [-e, H + e]) {
      g.moveTo(cg, y);
      g.lineTo(W / 2 - mg, y);
      g.moveTo(W / 2 + mg, y);
      g.lineTo(W - cg, y);
    }
    for (const x of [-e, W + e]) {
      g.moveTo(x, cg);
      g.lineTo(x, H - cg);
    }
    g.stroke();
  };
  pin(cush + 3.2, 4, 0.16);
  pin(cush + 3.2, 1.1, 0.8);
  // a second, thinner stripe near the outer lip reads as an inlay band
  pin(rail - 5.6, 0.8, 0.34);
  g.beginPath();
  g.rect(-cush, -cush, W + 2 * cush, H + 2 * cush);
  g.clip();
  // head string: a glow and a fine line
  g.lineCap = 'round';
  for (const [w, a] of [
    [5, 0.08],
    [1.2, 0.34],
  ] as const) {
    g.strokeStyle = rgba(c, a * k);
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(W / 4, 8);
    g.lineTo(W / 4, H - 8);
    g.stroke();
  }
  // the crest ring at the centre: two thin circles and four ticks, very faint under the balls
  const r = H * 0.2;
  g.strokeStyle = rgba(c, 0.13 * k);
  g.lineWidth = 1.4;
  for (const rr of [r, r * 0.82]) {
    g.beginPath();
    g.arc(W / 2, H / 2, rr, 0, Math.PI * 2);
    g.stroke();
  }
  g.beginPath();
  for (let i = 0; i < 4; i++) {
    const t = (i * Math.PI) / 2 + Math.PI / 4;
    g.moveTo(W / 2 + Math.cos(t) * r * 0.82, H / 2 + Math.sin(t) * r * 0.82);
    g.lineTo(W / 2 + Math.cos(t) * r * 1.12, H / 2 + Math.sin(t) * r * 1.12);
  }
  g.stroke();
  // spots: a coloured ring around the head, centre and foot spots
  for (const x of [W / 4, W / 2, W * 0.75]) {
    g.strokeStyle = rgba(c, 0.55 * k);
    g.lineWidth = 1;
    g.beginPath();
    g.arc(x, H / 2, 5.2, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = rgba(c, 0.14 * k);
    g.beginPath();
    g.arc(x, H / 2, 8.5, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/**
 * The glow the table throws on the floor and the room's light on its rim, painted behind the table into the scene's
 * static backdrop. Gradients only (a shadowBlur pass over a full-screen canvas cost more than the whole table bake).
 */
export function drawVenueHalo(g: G, th: VenueTheme, x: number, y: number, w: number, h: number, _r: number, dpr: number): void {
  const E = 46 * dpr;
  const c1 = th.glow;
  const c2 = th.glow2 ?? th.glow;
  const side = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number, c: string): void => {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, rgba(c, 0.85));
    gr.addColorStop(0.35, rgba(c, 0.32));
    gr.addColorStop(1, rgba(c, 0));
    g.fillStyle = gr;
    g.fillRect(rx, ry, rw, rh);
  };
  const corner = (cx: number, cy: number, rx: number, ry: number, c: string): void => {
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, E);
    gr.addColorStop(0, rgba(c, 0.85));
    gr.addColorStop(0.35, rgba(c, 0.32));
    gr.addColorStop(1, rgba(c, 0));
    g.fillStyle = gr;
    g.fillRect(rx, ry, E, E);
  };
  g.save();
  side(0, y, 0, y - E, x, y - E, w, E, c1); // top
  side(0, y + h, 0, y + h + E, x, y + h, w, E, c2); // bottom
  side(x, 0, x - E, 0, x - E, y, E, h, c1); // left
  side(x + w, 0, x + w + E, 0, x + w, y, E, h, c2); // right
  corner(x, y, x - E, y - E, c1);
  corner(x + w, y, x + w, y - E, c2);
  corner(x, y + h, x - E, y + h, c1);
  corner(x + w, y + h, x + w, y + h, c2);
  g.restore();
}
