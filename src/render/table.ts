import { PHY, POCKETS } from '../core/table';
import { RAIL } from './view';

export interface TableLook {
  felt: string;
  feltDark: string;
  brass: boolean;
  /** Table Trim: outer rail material and small accents only (cloth, cushions and pockets never change) */
  trim?: { wood: string; wood2: string; metal: string; dia: string } | null;
  /** cloth weave texture (plain, twill, herringbone, fine, wool); presentation only */
  weave?: string;
  /** equipped ball set (render spec) and Table Clarity; read by the scene, not baked into the table */
  balls?: { finish: string; band?: string; edge?: string; pin?: string };
  clarity?: boolean;
}

const CUSH = 14;

/** deterministic PRNG so the baked table is identical every time */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let clothTile: HTMLCanvasElement | null = null;
/** a small tile of cloth: fine nap noise plus a faint diagonal weave (device-pixel scale) */
function clothNoise(): HTMLCanvasElement {
  if (clothTile) return clothTile;
  const n = 96;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const img = g.createImageData(n, n);
  const r = rng(7);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const o = (y * n + x) * 4;
      const weave = ((x + y) % 4 === 0 ? 0.5 : 0) + ((x - y + 400) % 6 === 0 ? 0.3 : 0);
      const v = r() * 0.9 + weave * 0.45;
      const light = v > 0.55;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = light ? 255 : 0;
      img.data[o + 3] = Math.round(Math.abs(v - 0.55) * 46);
    }
  g.putImageData(img, 0, 0);
  clothTile = c;
  return c;
}

const weaveTiles = new Map<string, HTMLCanvasElement>();
/**
 * A restrained weave over the felt colour, one texel per device pixel. Light and dark threads only
 * (no hue), alpha kept under ~7% so guides, balls and pockets read the same on every cloth.
 */
function weaveTile(weave: string): HTMLCanvasElement | null {
  if (!weave || !['plain', 'twill', 'herringbone', 'fine', 'wool'].includes(weave)) return null;
  const hit = weaveTiles.get(weave);
  if (hit) return hit;
  const n = weave === 'herringbone' ? 48 : weave === 'wool' ? 128 : 32;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const img = g.createImageData(n, n);
  const r = rng(weave.length * 131 + 17);
  // wool: a smooth low-frequency mottle from a few summed waves
  const mottle = (x: number, y: number) => {
    const t = (2 * Math.PI) / n;
    return Math.sin(x * t * 2 + Math.sin(y * t * 3) * 1.4) * 0.5 + Math.sin(y * t * 2 - x * t + 1.3) * 0.35 + Math.sin((x + y) * t * 5) * 0.15;
  };
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const o = (y * n + x) * 4;
      let v = 0; // -1 dark thread .. +1 light thread
      switch (weave) {
        case 'plain':
          // over-under: alternate light and dark every 2 px in both directions
          v = ((x >> 1) + (y >> 1)) % 2 ? 0.7 : -0.55;
          break;
        case 'twill': {
          // diagonal ribs (2/1 twill)
          const d = (x + y) % 4;
          v = d === 0 ? 0.85 : d === 2 ? -0.75 : 0;
          break;
        }
        case 'herringbone': {
          // twill that flips direction every 8 px column band
          const flip = (x >> 3) % 2;
          const d = (flip ? x - y + 64 : x + y) % 4;
          v = d === 0 ? 0.8 : d === 2 ? -0.7 : 0;
          if (x % 8 === 0) v -= 0.4;
          break;
        }
        case 'fine':
          // tournament cloth: almost nothing, a faint fine grain
          v = (r() - 0.5) * 0.7 + ((x + y) % 2 ? 0.15 : -0.15);
          break;
        case 'wool':
          v = mottle(x, y) * 0.9 + (r() - 0.5) * 0.6;
          break;
      }
      const a = weave === 'fine' ? 7 : weave === 'wool' ? 13 : 14;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = v > 0 ? 255 : 0;
      img.data[o + 3] = Math.round(Math.min(1, Math.abs(v)) * a);
    }
  g.putImageData(img, 0, 0);
  weaveTiles.set(weave, c);
  return c;
}

/** Bake the static table (frame, rails, cloth, pockets, diamonds) once per size and look. */
export function bakeTable(scale: number, look: TableLook): HTMLCanvasElement {
  const { W, H, CM, SM } = PHY;
  const cw = Math.ceil((W + 2 * RAIL) * scale);
  const ch = Math.ceil((H + 2 * RAIL) * scale);
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const g = c.getContext('2d')!;
  g.setTransform(scale, 0, 0, scale, RAIL * scale, RAIL * scale);
  const tr = look.trim;
  const woodA = tr ? tr.wood : '#7d3a2a';
  const woodB = tr ? tr.wood2 : '#3f1914';
  const metal = look.brass ? '#d9b36a' : tr ? tr.metal : '#c8a47c';

  // ---------------------------------------------------------------- outer frame: lacquered wood
  const fr = 16;
  const OX = -RAIL;
  const OY = -RAIL;
  const OW = W + 2 * RAIL;
  const OH = H + 2 * RAIL;
  roundRect(g, OX, OY, OW, OH, fr);
  const wood = g.createLinearGradient(0, OY, 0, OY + OH);
  wood.addColorStop(0, shade(woodA, 1.05));
  wood.addColorStop(0.5, shade(woodA, 0.86));
  wood.addColorStop(1, woodB);
  g.fillStyle = wood;
  g.fill();

  // wood grain: long, slightly wavy figure lines running along each rail
  g.save();
  roundRect(g, OX, OY, OW, OH, fr);
  g.clip();
  const r = rng(11);
  const grainLine = (horizontal: boolean, at: number, from: number, to: number) => {
    const amp = 0.6 + r() * 1.6;
    const freq = 0.004 + r() * 0.01;
    const ph = r() * 6.28;
    g.beginPath();
    const steps = 24;
    for (let i = 0; i <= steps; i++) {
      const t = from + ((to - from) * i) / steps;
      const off = Math.sin(t * freq + ph) * amp + Math.sin(t * freq * 3.1 + ph * 2) * amp * 0.3;
      if (horizontal) i ? g.lineTo(t, at + off) : g.moveTo(t, at + off);
      else i ? g.lineTo(at + off, t) : g.moveTo(at + off, t);
    }
    g.stroke();
  };
  for (let i = 0; i < 70; i++) {
    const dark = r() < 0.62;
    g.strokeStyle = dark ? `rgba(20,6,2,${(0.08 + r() * 0.16).toFixed(3)})` : `rgba(255,220,180,${(0.03 + r() * 0.06).toFixed(3)})`;
    g.lineWidth = 0.35 + r() * 0.9;
    const band = r();
    // long rails (top and bottom)
    grainLine(true, OY + band * (RAIL - CUSH), OX, OX + OW);
    grainLine(true, H + CUSH + band * (RAIL - CUSH), OX, OX + OW);
    // short rails (left and right)
    if (i % 2 === 0) {
      grainLine(false, OX + band * (RAIL - CUSH), OY, OY + OH);
      grainLine(false, W + CUSH + band * (RAIL - CUSH), OY, OY + OH);
    }
  }
  // lacquer: a soft highlight band along the outer third of every rail, darker toward the cushion
  const rw = RAIL - CUSH;
  const gloss = (x: number, y: number, w: number, h: number, x0: number, y0: number, x1: number, y1: number) => {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, 'rgba(0,0,0,0.25)');
    gr.addColorStop(0.18, 'rgba(255,236,210,0.16)');
    gr.addColorStop(0.36, 'rgba(255,236,210,0.04)');
    gr.addColorStop(0.85, 'rgba(0,0,0,0.12)');
    gr.addColorStop(1, 'rgba(0,0,0,0.32)');
    g.fillStyle = gr;
    g.fillRect(x, y, w, h);
  };
  gloss(OX, OY, OW, rw, 0, OY, 0, -CUSH);
  gloss(OX, H + CUSH, OW, rw, 0, H + RAIL, 0, H + CUSH);
  gloss(OX, OY, rw, OH, OX, 0, -CUSH, 0);
  gloss(W + CUSH, OY, rw, OH, W + RAIL, 0, W + CUSH, 0);
  g.restore();

  // bevels: dark outer lip, a satin highlight just inside it, and a groove where the rail meets the cushion
  g.lineWidth = 1.6;
  g.strokeStyle = 'rgba(0,0,0,0.55)';
  roundRect(g, OX + 0.8, OY + 0.8, OW - 1.6, OH - 1.6, fr);
  g.stroke();
  g.lineWidth = 1.2;
  g.strokeStyle = 'rgba(255,232,200,0.28)';
  roundRect(g, OX + 2.6, OY + 2.6, OW - 5.2, OH - 5.2, fr - 2);
  g.stroke();
  g.lineWidth = 2.2;
  g.strokeStyle = 'rgba(0,0,0,0.5)';
  g.strokeRect(-CUSH - 1, -CUSH - 1, W + 2 * CUSH + 2, H + 2 * CUSH + 2);
  g.lineWidth = 0.9;
  g.strokeStyle = 'rgba(255,226,190,0.3)';
  g.strokeRect(-CUSH - 2.6, -CUSH - 2.6, W + 2 * CUSH + 5.2, H + 2 * CUSH + 5.2);
  if (look.brass) {
    g.strokeStyle = 'rgba(243,213,143,0.85)';
    g.lineWidth = 1.6;
    roundRect(g, OX + 5.5, OY + 5.5, OW - 11, OH - 11, fr - 5);
    g.stroke();
  }

  // ---------------------------------------------------------------- pocket caps: shaded metal plates
  for (const P of POCKETS) {
    const cx = P.corner ? (P.x < 0 ? -RAIL + 13 : W + RAIL - 13) : P.x;
    const cy = P.corner ? (P.y < 0 ? -RAIL + 13 : H + RAIL - 13) : P.y < 0 ? -RAIL + 7 : H + RAIL - 7;
    const rr = P.corner ? 24 : 18;
    g.save();
    g.beginPath();
    if (P.corner) g.arc(cx, cy, rr, 0, Math.PI * 2);
    else g.ellipse(cx, cy, rr * 1.15, rr * 0.85, 0, 0, Math.PI * 2);
    g.clip();
    const mg = g.createLinearGradient(cx - rr, cy - rr, cx + rr, cy + rr);
    mg.addColorStop(0, shade(metal, 1.35));
    mg.addColorStop(0.35, shade(metal, 1.05));
    mg.addColorStop(0.6, shade(metal, 0.72));
    mg.addColorStop(1, shade(metal, 0.5));
    g.fillStyle = mg;
    g.fillRect(cx - rr * 1.3, cy - rr * 1.3, rr * 2.6, rr * 2.6);
    // brushed sheen and a bright rim
    g.strokeStyle = 'rgba(255,255,255,0.12)';
    g.lineWidth = 0.4;
    for (let i = -rr; i < rr; i += 1.6) {
      g.beginPath();
      g.moveTo(cx - rr, cy + i);
      g.lineTo(cx + rr, cy + i + rr * 0.4);
      g.stroke();
    }
    g.restore();
    g.beginPath();
    if (P.corner) g.arc(cx, cy, rr - 0.6, 0, Math.PI * 2);
    else g.ellipse(cx, cy, rr * 1.15 - 0.6, rr * 0.85 - 0.6, 0, 0, Math.PI * 2);
    g.strokeStyle = 'rgba(255,255,255,0.38)';
    g.lineWidth = 0.9;
    g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.lineWidth = 1;
    g.beginPath();
    if (P.corner) g.arc(cx, cy, rr + 0.3, 0, Math.PI * 2);
    else g.ellipse(cx, cy, rr * 1.15 + 0.3, rr * 0.85 + 0.3, 0, 0, Math.PI * 2);
    g.stroke();
  }

  // ---------------------------------------------------------------- cloth
  g.fillStyle = look.feltDark;
  g.fillRect(-CUSH, -CUSH, W + 2 * CUSH, H + 2 * CUSH);
  // an overhead lamp: brighter pool in the middle, falling off toward the cushions
  const pool = g.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, W * 0.58);
  pool.addColorStop(0, shade(look.felt, 1.2));
  pool.addColorStop(0.45, shade(look.felt, 1.04));
  pool.addColorStop(0.8, shade(look.felt, 0.86));
  pool.addColorStop(1, shade(look.felt, 0.72));
  g.fillStyle = pool;
  g.save();
  g.beginPath();
  g.rect(-CUSH, -CUSH, W + 2 * CUSH, H + 2 * CUSH);
  g.clip();
  g.translate(W / 2, H / 2);
  g.scale(1, H / W + 0.28);
  g.translate(-W / 2, -H / 2);
  g.fillRect(-W, -W, W * 3, W * 3);
  g.restore();
  // nap and weave, one texel per device pixel
  const tile = g.createPattern(clothNoise(), 'repeat');
  if (tile) {
    tile.setTransform(new DOMMatrix().scale(1 / scale));
    g.fillStyle = tile;
    g.fillRect(-CUSH, -CUSH, W + 2 * CUSH, H + 2 * CUSH);
  }
  // the felt's weave (cached tile, device-pixel scale so it never shimmers)
  const wt = look.weave ? weaveTile(look.weave) : null;
  const wp = wt ? g.createPattern(wt, 'repeat') : null;
  if (wp) {
    wp.setTransform(new DOMMatrix().scale(1 / scale));
    g.fillStyle = wp;
    g.fillRect(-CUSH, -CUSH, W + 2 * CUSH, H + 2 * CUSH);
  }

  // pocket mouths fall away into shadow, so the jaws read as a recess rather than a flat patch
  g.save();
  g.beginPath();
  g.rect(-CUSH, -CUSH, W + 2 * CUSH, H + 2 * CUSH);
  g.clip();
  for (const P of POCKETS) {
    const rr = P.corner ? 58 : 44;
    const mg = g.createRadialGradient(P.x, P.y, P.corner ? 18 : 16, P.x, P.y, rr);
    mg.addColorStop(0, 'rgba(0,0,0,0.55)');
    mg.addColorStop(0.45, 'rgba(0,0,0,0.18)');
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = mg;
    g.fillRect(P.x - rr, P.y - rr, rr * 2, rr * 2);
  }
  g.restore();

  // ---------------------------------------------------------------- cushions: shaped rubber under cloth
  const hx = W / 2;
  const cushion = (pts: [number, number][], nose: [number, number, number, number]) => {
    const [ax, ay, bx, by] = nose;
    // gradient from the rail (dark) to the nose (lit)
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const backX = (pts[2][0] + pts[3][0]) / 2;
    const backY = (pts[2][1] + pts[3][1]) / 2;
    const gr = g.createLinearGradient(backX, backY, mx, my);
    gr.addColorStop(0, shade(look.felt, 0.55));
    gr.addColorStop(0.55, shade(look.felt, 0.82));
    gr.addColorStop(0.9, shade(look.felt, 1.05));
    gr.addColorStop(1, shade(look.felt, 0.9));
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
    g.closePath();
    g.fillStyle = gr;
    g.fill();
    g.fillStyle = tile ?? 'transparent';
    if (tile) g.fill();
    // a crisp lit nose line
    g.strokeStyle = 'rgba(255,255,255,0.2)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.stroke();
  };
  cushion([[CM, 0], [hx - SM, 0], [hx - SM + 3, -CUSH], [CM - CUSH, -CUSH]], [CM, 0, hx - SM, 0]);
  cushion([[hx + SM, 0], [W - CM, 0], [W - CM + CUSH, -CUSH], [hx + SM - 3, -CUSH]], [hx + SM, 0, W - CM, 0]);
  cushion([[CM, H], [hx - SM, H], [hx - SM + 3, H + CUSH], [CM - CUSH, H + CUSH]], [CM, H, hx - SM, H]);
  cushion([[hx + SM, H], [W - CM, H], [W - CM + CUSH, H + CUSH], [hx + SM - 3, H + CUSH]], [hx + SM, H, W - CM, H]);
  cushion([[0, CM], [0, H - CM], [-CUSH, H - CM + CUSH], [-CUSH, CM - CUSH]], [0, CM, 0, H - CM]);
  cushion([[W, CM], [W, H - CM], [W + CUSH, H - CM + CUSH], [W + CUSH, CM - CUSH]], [W, CM, W, H - CM]);
  // soft contact shadow from every cushion onto the bed
  const sh = 10;
  const edge = (x: number, y: number, w: number, h: number, x2: number, y2: number) => {
    const gr = g.createLinearGradient(x, y, x2, y2);
    gr.addColorStop(0, 'rgba(0,0,0,0.3)');
    gr.addColorStop(0.35, 'rgba(0,0,0,0.12)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x, y, w, h);
  };
  edge(CM, 0, hx - SM - CM, sh, CM, sh);
  edge(hx + SM, 0, W - CM - hx - SM, sh, hx + SM, sh);
  edge(CM, H - sh, hx - SM - CM, sh, CM, H - sh);
  edge(hx + SM, H - sh, W - CM - hx - SM, sh, hx + SM, H - sh);
  edge(0, CM, sh, H - 2 * CM, sh, CM);
  edge(W - sh, CM, sh, H - 2 * CM, W - sh, CM);

  // ---------------------------------------------------------------- pocket collars: a metal ring on the rail around each hole
  g.save();
  roundRect(g, OX + 1.5, OY + 1.5, OW - 3, OH - 3, fr - 1);
  g.rect(-CUSH, -CUSH, W + 2 * CUSH, H + 2 * CUSH);
  g.clip('evenodd');
  for (const P of POCKETS) {
    const rad = P.corner ? 22 : 20;
    const ro = rad + 7.5;
    const mg = g.createLinearGradient(P.x - ro, P.y - ro, P.x + ro, P.y + ro);
    mg.addColorStop(0, shade(metal, 1.4));
    mg.addColorStop(0.4, shade(metal, 1.05));
    mg.addColorStop(0.62, shade(metal, 0.7));
    mg.addColorStop(1, shade(metal, 0.48));
    g.beginPath();
    g.arc(P.x, P.y, ro, 0, Math.PI * 2);
    g.fillStyle = mg;
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.lineWidth = 0.9;
    g.stroke();
    g.beginPath();
    g.arc(P.x, P.y, ro - 1.3, Math.PI * 1.05, Math.PI * 1.6);
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 0.9;
    g.stroke();
  }
  g.restore();

  // ---------------------------------------------------------------- pockets: leather liner, deep throat
  for (const P of POCKETS) {
    const rad = P.corner ? 22 : 20;
    // liner lip
    g.beginPath();
    g.arc(P.x, P.y, rad + 2.2, 0, Math.PI * 2);
    const lip = g.createRadialGradient(P.x, P.y, rad - 2, P.x, P.y, rad + 2.2);
    lip.addColorStop(0, '#1a0f0b');
    lip.addColorStop(0.6, '#3a2418');
    lip.addColorStop(1, 'rgba(58,36,24,0)');
    g.fillStyle = lip;
    g.fill();
    // throat: darkest toward the far wall (away from the table), lit lip on the near side
    const toward = { x: W / 2 - P.x, y: H / 2 - P.y };
    const tl = Math.hypot(toward.x, toward.y);
    const ux = toward.x / tl;
    const uy = toward.y / tl;
    const hole = g.createRadialGradient(P.x - ux * 4, P.y - uy * 4, 1, P.x, P.y, rad);
    hole.addColorStop(0, '#000');
    hole.addColorStop(0.7, '#050307');
    hole.addColorStop(0.92, '#140c10');
    hole.addColorStop(1, '#2a1a14');
    g.beginPath();
    g.arc(P.x, P.y, rad, 0, Math.PI * 2);
    g.fillStyle = hole;
    g.fill();
    // a thin highlight where the liner rolls over on the far side
    const ang = Math.atan2(-uy, -ux);
    g.strokeStyle = 'rgba(255,214,170,0.16)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(P.x, P.y, rad - 1, ang - 0.9, ang + 0.9);
    g.stroke();
  }

  // ---------------------------------------------------------------- sights: mother-of-pearl diamonds with an inlay line
  const pearlBase = look.brass ? '#f3d58f' : tr ? tr.dia : '#f6efe4';
  const dia = (x: number, y: number, along: 'x' | 'y') => {
    const a = along === 'x' ? 4.6 : 3.2;
    const b = along === 'x' ? 3.2 : 4.6;
    g.beginPath();
    g.moveTo(x, y - b - 0.9);
    g.lineTo(x + a + 0.9, y);
    g.lineTo(x, y + b + 0.9);
    g.lineTo(x - a - 0.9, y);
    g.closePath();
    g.fillStyle = 'rgba(20,8,4,0.6)';
    g.fill();
    g.beginPath();
    g.moveTo(x, y - b);
    g.lineTo(x + a, y);
    g.lineTo(x, y + b);
    g.lineTo(x - a, y);
    g.closePath();
    const pg = g.createLinearGradient(x - a, y - b, x + a, y + b);
    pg.addColorStop(0, '#ffffff');
    pg.addColorStop(0.35, pearlBase);
    pg.addColorStop(0.6, shade(pearlBase, 0.86));
    pg.addColorStop(0.8, '#dfe9ee');
    pg.addColorStop(1, shade(pearlBase, 0.78));
    g.fillStyle = pg;
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.beginPath();
    g.arc(x - a * 0.28, y - b * 0.28, 0.75, 0, Math.PI * 2);
    g.fill();
  };
  const ry = -RAIL / 2 - CUSH / 2 + 1;
  for (let i = 1; i <= 7; i++) {
    if (i === 4) continue;
    dia((W / 8) * i, ry, 'x');
    dia((W / 8) * i, H - ry, 'x');
  }
  for (let i = 1; i <= 3; i++) {
    dia(ry, (H / 4) * i, 'y');
    dia(W - ry, (H / 4) * i, 'y');
  }

  // ---------------------------------------------------------------- markings: faint head string, spots
  g.strokeStyle = 'rgba(255,255,255,0.075)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(W / 4, 6);
  g.lineTo(W / 4, H - 6);
  g.stroke();
  for (const [sx, sy] of [
    [W * 0.75, H / 2],
    [W / 4, H / 2],
  ]) {
    g.fillStyle = 'rgba(255,255,255,0.32)';
    g.beginPath();
    g.arc(sx, sy, 2.4, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = 0.6;
    g.stroke();
  }
  return c;
}

export function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function shade(hex: string, k: number): string {
  if (hex.startsWith('rgb')) return hex;
  const v = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, Math.round(((v >> 16) & 255) * k)));
  const gg = Math.max(0, Math.min(255, Math.round(((v >> 8) & 255) * k)));
  const b = Math.max(0, Math.min(255, Math.round((v & 255) * k)));
  return `rgb(${r},${gg},${b})`;
}
