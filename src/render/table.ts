import { PHY, POCKETS } from '../core/table';
import { RAIL } from './view';
import { drawVenueTrim } from './venue-trim';
import { drawVenueLight } from './venue-light';
import { venueTheme } from './venue-theme';

export interface TableLook {
  felt: string;
  feltDark: string;
  brass: boolean;
  /** Table Trim: outer rail material and small accents only (cloth, cushions and pockets never change) */
  trim?: { wood: string; wood2: string; metal: string; dia: string; sight?: string; cap?: string; finish?: string } | null;
  /** cloth weave texture (plain, twill, herringbone, fine, wool; V10 baize, tweed, speed; V12 see WEAVES); presentation only */
  weave?: string;
  /** equipped ball set (render spec) and Table Clarity; read by the scene, not baked into the table */
  balls?: { finish: string; band?: string; edge?: string; pin?: string };
  clarity?: boolean;
  /** V13: the World Tour room being played; adds that room's rail inlays to the bake (match only) */
  venue?: string;
}

/** visual cushion depth (V10: 12, was 14, so the wood rail reads more substantial; matches the 12-unit corner jaws) */
const CUSH = 12;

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
  const field = new Float32Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const weave = ((x + y) % 4 === 0 ? 0.5 : 0) + ((x - y + 400) % 6 === 0 ? 0.3 : 0);
      field[y * n + x] = r() * 0.9 + weave * 0.45 - 0.55;
    }
  // V10: low-pass the noise (3x3, wrapping) and halve its strength, so the cloth reads as nap, not static
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let sum = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) sum += field[((y + j + n) % n) * n + ((x + i + n) % n)] * (i || j ? 1 : 2);
      const v = sum / 10 + field[y * n + x] * 0.35;
      const o = (y * n + x) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = v > 0 ? 255 : 0;
      img.data[o + 3] = Math.round(Math.min(1, Math.abs(v)) * 30);
    }
  g.putImageData(img, 0, 0);
  clothTile = c;
  return c;
}

/** every cloth weave the table can draw; V12 adds check .. moire (large-scale motifs, still under ~8% alpha) */
export const WEAVES = ['plain', 'twill', 'herringbone', 'fine', 'wool', 'baize', 'tweed', 'speed', 'check', 'pinstripe', 'cord', 'houndstooth', 'argyle', 'basket', 'chevron', 'tartan', 'quilt', 'denim', 'velour', 'moire', 'brocade', 'scallop', 'seersucker', 'trellis', 'seigaiha', 'honeycomb', 'meander', 'sashiko', 'bamboo', 'shippo', 'decofan', 'bargello', 'starfield', 'ripstop', 'waffle'] as const;
/** the V20 weaves: shippo (interlocking circles), decofan (art-deco fans), bargello (flame stitch), starfield (a sparse star print), ripstop (reinforced grid), waffle (recessed cells) */
export const V20_WEAVES = ['shippo', 'decofan', 'bargello', 'starfield', 'ripstop', 'waffle'] as const;
/** the V17 weaves: seigaiha (wave arcs), honeycomb (wax cells), meander (Greek key), sashiko (running stitch), bamboo (cut canes) */
export const V17_WEAVES = ['seigaiha', 'honeycomb', 'meander', 'sashiko', 'bamboo'] as const;
/** the V13 weaves: brocade (damask medallions), scallop (overlapping arcs), seersucker (puckered stripes), trellis (woven slats) */
export const V13_WEAVES = ['brocade', 'scallop', 'seersucker', 'trellis'] as const;
/** V12 tile sizes (px); the rest keep the V10 rule below */
const V12_TILE: Record<string, number> = { check: 32, pinstripe: 32, cord: 32, houndstooth: 32, argyle: 32, basket: 32, chevron: 32, tartan: 96, quilt: 48, denim: 32, velour: 64, moire: 128, brocade: 64, scallop: 32, seersucker: 32, trellis: 48, seigaiha: 32, honeycomb: 84, meander: 24, sashiko: 32, bamboo: 32, shippo: 32, decofan: 32, bargello: 32, starfield: 64, ripstop: 24, waffle: 16 };
/** V12 and V13 motifs are drawn at 2 texels per device pixel step so the pattern reads on a phone (older weaves stay 1:1) */
const MOTIF_ZOOM = 2;
/** tartan bands along one axis: a wide dark band, a hair line, a mid band, a second hair line */
const tartanBand = (t: number): number => (t < 20 ? -0.55 : t < 26 ? 0 : t < 28 ? 0.8 : t < 46 ? 0 : t < 56 ? -0.3 : t < 58 ? 0.7 : 0);
/** V12 tile strengths (alpha out of 255); every one stays under ~8% so guides, balls and pockets read the same */
const WEAVE_A: Record<string, number> = { check: 20, pinstripe: 22, cord: 17, houndstooth: 20, argyle: 20, basket: 17, chevron: 18, tartan: 20, quilt: 20, denim: 17, velour: 13, moire: 15, brocade: 22, scallop: 21, seersucker: 20, trellis: 21, seigaiha: 20, honeycomb: 19, meander: 20, sashiko: 19, bamboo: 20, shippo: 20, decofan: 20, bargello: 19, starfield: 26, ripstop: 18, waffle: 19 };
const weaveTiles = new Map<string, HTMLCanvasElement>();
/**
 * A restrained weave over the felt colour, one texel per device pixel. Light and dark threads only
 * (no hue), alpha kept under ~7% so guides, balls and pockets read the same on every cloth.
 */
export function weaveTile(weave: string): HTMLCanvasElement | null {
  if (!weave || !(WEAVES as readonly string[]).includes(weave)) return null;
  const hit = weaveTiles.get(weave);
  if (hit) return hit;
  const n = V12_TILE[weave] ?? (weave === 'herringbone' ? 48 : weave === 'wool' || weave === 'baize' || weave === 'tweed' ? 128 : 32);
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
        case 'baize':
          // felted club baize: a soft, slow mottle with a faint nap along the table
          v = mottle(x * 0.5, y) * 0.55 + Math.sin((y * Math.PI * 2 * 3) / n) * 0.18 + (r() - 0.5) * 0.35;
          break;
        case 'tweed': {
          // tweed: short light and dark flecks running in both thread directions over a plain weave
          v = ((x >> 1) + (y >> 1)) % 2 ? 0.25 : -0.2;
          const f = r();
          if (f > 0.93) v = 1;
          else if (f < 0.07) v = -1;
          if ((x * 7 + y * 13) % 29 === 0 || (x * 11 + y * 3) % 31 === 0) v = v > 0 ? 1 : -1;
          break;
        }
        case 'speed':
          // worsted speed cloth: very tight diagonal, almost glassy
          v = (x + y) % 3 === 0 ? 0.5 : (x + y) % 3 === 1 ? -0.35 : 0;
          break;
        case 'check': {
          // gingham: 8 px bands each way, darker where they cross
          const a = (x >> 3) & 1;
          const b = (y >> 3) & 1;
          v = a && b ? -0.8 : a || b ? -0.3 : 0.25;
          break;
        }
        case 'pinstripe':
          // a one-pixel tailor stripe every 16 px along the table, over a plain weave
          v = y % 16 === 0 ? 0.95 : y % 16 === 1 ? -0.35 : ((x >> 1) + (y >> 1)) % 2 ? 0.14 : -0.1;
          break;
        case 'cord':
          // corduroy wales: ridge, shoulder, valley, shadow
          v = [0.8, 0.3, -0.3, -0.8][y & 3];
          break;
        case 'houndstooth': {
          // 4 px warp and weft bands with a 2/2 twill inside each cell, which breaks the checks into teeth
          const flip = ((x >> 2) ^ (y >> 2)) & 1;
          v = (flip ? (x + y) & 3 : (x - y + 64) & 3) < 2 ? -0.7 : 0.45;
          break;
        }
        case 'argyle': {
          // diamond lattice: hair lines on the diagonals, every other diamond a shade deeper
          const u = (x + y) % 32;
          const w = (x - y + 64) % 32;
          v = u < 2 || w < 2 ? 0.85 : (u >> 4) ^ (w >> 4) ? -0.4 : 0.1;
          break;
        }
        case 'basket':
          // 8 px blocks of horizontal then vertical threads
          v = ((x >> 3) + (y >> 3)) % 2 ? (y & 1 ? 0.6 : -0.5) : x & 1 ? 0.6 : -0.5;
          break;
        case 'chevron': {
          // stepped zigzag bands
          const t = (y + Math.abs((x % 16) - 8)) % 8;
          v = t < 2 ? 0.7 : t >= 6 ? -0.65 : 0;
          break;
        }
        case 'tartan': {
          // crossing wide bands, a plain-weave dot under both
          v = Math.max(-1, Math.min(1, tartanBand(x) + tartanBand(y) + (((x >> 1) + (y >> 1)) % 2 ? 0.06 : -0.06)));
          if (tartanBand(x) < 0 && tartanBand(y) < 0) v = -0.9;
          break;
        }
        case 'quilt': {
          // puffed diamonds: a dark stitch on the seams, a soft highlight in each cushion
          const u = (x + y) % 48;
          const w = (x - y + 96) % 48;
          v = u < 2 || w < 2 ? -0.95 : 0.55 * (1 - Math.min(1, Math.hypot(u - 24, w - 24) / 22)) - 0.1;
          break;
        }
        case 'denim':
          // raw denim: a tight twill with a few long slubs
          v = (x + y) % 2 ? 0.35 : -0.3;
          if (r() > 0.985 || (y % 7 === 3 && (x >> 3) % 3 === 0)) v = v > 0 ? 0.9 : -0.9;
          break;
        case 'velour':
          // soft lit nap: slow mottle with a fine, bright-tipped grain
          v = mottle(x, y) * 0.45 + (r() - 0.5) * 0.9;
          break;
        case 'moire': {
          // watered silk: two near-parallel gratings beat against each other
          const tt = (2 * Math.PI) / n;
          v = (Math.sin((23 * x + 4 * y) * tt) + Math.sin((21 * x - 3 * y) * tt)) * 0.48;
          break;
        }
        case 'brocade': {
          // damask: a diamond medallion ring with a four-petal bloom inside, small buds at the corners, satin float ground
          const dx = Math.abs(x - 32);
          const dy = Math.abs(y - 32);
          const ring = Math.abs(dx + dy - 21);
          const petal = Math.min(Math.hypot(dx - 6, dy), Math.hypot(dx, dy - 6)) < 4.2;
          const bud = Math.min(x, 64 - x) + Math.min(y, 64 - y) < 6 && Math.hypot(Math.min(x, 64 - x), Math.min(y, 64 - y)) < 3.6;
          v = ring < 1.8 ? 0.9 : petal ? 0.8 : bud ? 0.7 : dx + dy < 21 ? (((x >> 1) + (y >> 1)) % 2 ? 0.28 : -0.12) : (((x >> 1) + (y >> 1)) % 2 ? -0.32 : 0.06);
          if (ring >= 1.8 && ring < 3.2) v = -0.5;
          break;
        }
        case 'scallop': {
          // overlapping scales: rows of 16 px arcs, each row offset by half a scale
          const row = y >> 3;
          const lx = ((x + (row & 1) * 8) % 16) - 8;
          const ly = y % 8;
          const d = Math.hypot(lx, ly + 3);
          v = d > 8 && d < 9.8 ? -0.9 : d <= 8 ? 0.42 * (1 - d / 9) - 0.05 + (ly < 1 ? 0.35 : 0) : 0;
          break;
        }
        case 'seersucker': {
          // puckered bands: a raised, lit ruffle then a flat, fine-checked band, with a shadow line at each edge
          const b = x % 16;
          v = b < 8 ? 0.7 * Math.sin((Math.PI * b) / 8) - 0.18 + (((y >> 1) + (b >> 1)) % 2 ? 0.08 : -0.08) : ((x >> 1) + (y >> 1)) % 2 ? -0.3 : -0.1;
          if (b === 8 || b === 9) v = -0.85;
          break;
        }
        case 'seigaiha': {
          // blue ocean waves: rows of overlapping scale arcs, each a few concentric rings, the lower row lying on top
          const j0 = Math.floor(y / 8);
          v = 0;
          for (let j = j0 + 2; j >= j0; j--) {
            const off = (j & 1) * 8;
            const i = Math.round((x - off) / 16);
            const d = Math.hypot(x - (i * 16 + off), y - j * 8);
            if (d < 16) {
              v = d > 14.2 ? -0.9 : Math.floor(d / 3.6) % 2 ? 0.5 : -0.12;
              break;
            }
          }
          break;
        }
        case 'honeycomb': {
          // wax cells: a hexagonal lattice with dark walls, each cell lit from the upper left
          let d1 = 99;
          let d2 = 99;
          let lx = 0;
          let ly = 0;
          // only the cells within 14 px can be nearest: visit those (the lattice wraps over -1..7 by -1..4)
          for (let k = 0; k < 2; k++)
            for (let j = Math.max(-1, Math.ceil((y - 14 - k * 10.5) / 21)); j <= Math.min(4, Math.floor((y + 14 - k * 10.5) / 21)); j++)
              for (let i = Math.max(-1, Math.ceil((x - 14 - k * 6) / 12)); i <= Math.min(7, Math.floor((x + 14 - k * 6) / 12)); i++) {
                const cx = i * 12 + k * 6;
                const cy = j * 21 + k * 10.5;
                const d = Math.hypot(x - cx, (y - cy) * 1.1);
                if (d < d1) {
                  d2 = d1;
                  d1 = d;
                  lx = x - cx;
                  ly = y - cy;
                } else if (d < d2) d2 = d;
              }
          const e = d2 - d1;
          v = e < 1.3 ? -0.9 : e < 2.4 ? 0.55 : 0.34 - d1 / 22 - (lx + ly) * 0.012;
          break;
        }
        case 'meander': {
          // Greek key: a square-spiral fret in 3 px steps, with a shadow trailing each stroke
          const KEY = ['11111110', '10000010', '10111010', '10100010', '10101110', '10100000', '10111111', '00000000'];
          const bit = (a: number, b: number) => KEY[(((b / 3) | 0) + 8) % 8][(((a / 3) | 0) + 8) % 8] === '1';
          v = bit(x, y) ? 0.85 : bit(x - 2, y - 2) ? -0.75 : 0;
          break;
        }
        case 'sashiko': {
          // hand stitching: dashed lines in a grid with a small cross stitch in every square, over a slubbed ground
          const gx = x % 16;
          const gy = y % 16;
          const dashX = y % 6 < 4;
          const dashY = x % 6 < 4;
          const cross = Math.abs(gx - 8) + Math.abs(gy - 8) < 2 || (Math.abs(gx - gy) < 1 && gx > 5 && gx < 11) || (Math.abs(gx + gy - 16) < 1 && gx > 5 && gx < 11);
          v = (gx === 0 && dashX) || (gy === 0 && dashY) ? 0.9 : cross ? 0.7 : (gx === 1 && dashX) || (gy === 1 && dashY) ? -0.5 : (r() - 0.5) * 0.3 + (((x >> 1) + (y >> 1)) % 2 ? 0.05 : -0.05);
          break;
        }
        case 'bamboo': {
          // cut canes lying along the table: round, lit shoulders, dark joins between canes and a node ring on each
          const yy = y % 16;
          const nx = (x + (y >> 4) * 16) % 32;
          v = yy >= 13 ? -0.85 : yy === 12 ? -0.4 : 0.7 * Math.max(0, 1 - Math.abs(yy - 4) / 7) - 0.15;
          if (yy < 12 && (nx === 0 || nx === 1)) v = -0.7;
          else if (yy < 12 && nx === 2) v = 0.8;
          break;
        }
        // ---- V20 weaves
        case 'shippo': {
          // seven treasures: circles of radius 8 on two offset grids, interlocking into petals; the rings lit, a shadow inside
          let dm = 99;
          for (const [ox, oy] of [[0, 0], [8, 8]])
            for (let j = -1; j <= 2; j++)
              for (let i = -1; i <= 2; i++) dm = Math.min(dm, Math.abs(Math.hypot(x - (i * 16 + ox), y - (j * 16 + oy)) - 8));
          v = dm < 0.8 ? 0.85 : dm < 1.8 ? -0.55 : ((x >> 1) + (y >> 1)) % 2 ? 0.05 : -0.05;
          break;
        }
        case 'decofan': {
          // art-deco fans: rows of scallop fans opening upward, ribbed, each row lying over the one behind it
          v = 0;
          const j0 = Math.floor(y / 8);
          for (let j = j0 + 2; j >= j0; j--) {
            const off = (j & 1) * 8;
            const i = Math.round((x - off) / 16);
            const dx = x - (i * 16 + off);
            const dy = j * 8 + 8 - y;
            const d = Math.hypot(dx, dy);
            if (d < 15 && dy >= -0.5) {
              const ang = Math.atan2(dy, dx);
              v = d > 13.4 ? -0.9 : d > 12 ? 0.65 : d < 2.6 ? 0.75 : Math.floor(ang / (Math.PI / 9)) % 2 ? 0.35 : -0.2;
              break;
            }
          }
          break;
        }
        case 'bargello': {
          // flame stitch: stepped zigzag bands (2 px steps) cycling through four tones
          const tri = (xx: number) => {
            const t = (xx >> 1) % 16;
            return t < 8 ? t : 16 - t;
          };
          const band = Math.floor((y + tri(x) * 2) / 8) % 4;
          v = [0.65, 0.18, -0.3, -0.7][band];
          if ((y + tri(x) * 2) % 8 === 0) v = -0.85;
          break;
        }
        case 'starfield': {
          // a sparse star print: a few four-point sparkles and pin dots scattered over the cloth, nothing else
          v = 0;
          const S: [number, number, number][] = [[8, 12, 3], [39, 6, 2], [53, 29, 3], [20, 40, 2], [47, 52, 2], [5, 57, 1], [29, 23, 1], [59, 9, 1], [15, 27, 1], [35, 41, 1], [43, 17, 1], [24, 60, 1], [60, 44, 1]];
          for (const [sx, sy, sz] of S) {
            const ddx = Math.min(Math.abs(x - sx), 64 - Math.abs(x - sx));
            const ddy = Math.min(Math.abs(y - sy), 64 - Math.abs(y - sy));
            if (sz === 1) {
              if (ddx + ddy <= 1) v = ddx + ddy ? 0.55 : 0.95;
            } else if ((ddx === 0 && ddy <= sz + 1) || (ddy === 0 && ddx <= sz + 1) || (ddx <= 1 && ddy <= 1 && sz === 3)) v = ddx + ddy <= 1 ? 1 : 0.7;
          }
          break;
        }
        case 'ripstop': {
          // ripstop: a fine plain weave crossed by a reinforced double thread every 12 px
          const gx = x % 12;
          const gy = y % 12;
          v = gx === 0 || gy === 0 ? 0.75 : gx === 1 || gy === 1 ? -0.5 : (x + y) % 2 ? 0.14 : -0.14;
          break;
        }
        case 'waffle': {
          // waffle weave: square recessed cells with lit upper-left ridges and shadowed lower-right ones
          const gx = x % 8;
          const gy = y % 8;
          v = gx === 0 || gy === 0 ? 0.7 : gx === 7 || gy === 7 ? -0.75 : gx === 1 || gy === 1 ? -0.45 : -0.12;
          break;
        }
        case 'trellis': {
          // woven slats on the diagonal: the over strand is lit, the under strand shadowed, a bright rivet where they cross
          const u = (x + y) % 24;
          const w = (x - y + 96) % 24;
          const su = u < 4;
          const sw = w < 4;
          const over = (((x + y) / 24) | 0) % 2 === ((((x - y + 96) / 24) | 0) % 2);
          v = su && sw ? 0.95 : su ? (over ? 0.7 : -0.7) : sw ? (over ? -0.7 : 0.7) : ((x >> 1) + (y >> 1)) % 2 ? 0.06 : -0.1;
          break;
        }
      }
      const a = WEAVE_A[weave] ?? (weave === 'fine' ? 7 : weave === 'speed' ? 6 : weave === 'wool' ? 13 : weave === 'baize' ? 12 : weave === 'tweed' ? 16 : 14);
      img.data[o] = img.data[o + 1] = img.data[o + 2] = v > 0 ? 255 : 0;
      img.data[o + 3] = Math.round(Math.min(1, Math.abs(v)) * a);
    }
  g.putImageData(img, 0, 0);
  let out = c;
  if (V12_TILE[weave] !== undefined) {
    // V12/V13 motifs: crisp 2x nearest-neighbour step (a pattern tile that repeats every 2n device pixels)
    out = document.createElement('canvas');
    out.width = out.height = n * MOTIF_ZOOM;
    const og = out.getContext('2d')!;
    og.imageSmoothingEnabled = false;
    og.drawImage(c, 0, 0, out.width, out.height);
  }
  weaveTiles.set(weave, out);
  return out;
}

/** V17 trim finishes drawn over the rail wood (the cloth, cushions and pockets are painted after, so only the rail shows them) */
export const V17_TRIM_FINISHES = ['burl', 'zebra', 'carbon', 'brushed', 'inlay', 'marble'] as const;
/** V20 trim finishes: verdigris (copper patina), rattan (woven cane), tufted (buttoned leather), piano (gloss lacquer), mosaic (tesserae), racing (twin stripes) */
export const V20_TRIM_FINISHES = ['verdigris', 'rattan', 'tufted', 'piano', 'mosaic', 'racing'] as const;
export const TRIM_FINISHES = [...V17_TRIM_FINISHES, ...V20_TRIM_FINISHES] as const;
function paintTrimFinish(g: CanvasRenderingContext2D, kind: string, x0: number, y0: number, w: number, h: number, metal: string): void {
  const r = rng(kind.length * 97 + 5);
  const band = RAIL - CUSH;
  const line = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number, col: string, lw: number) => {
    g.strokeStyle = col;
    g.lineWidth = lw;
    g.beginPath();
    g.moveTo(ax, ay);
    g.quadraticCurveTo(cx, cy, bx, by);
    g.stroke();
  };
  const seg = (ax: number, ay: number, bx: number, by: number) => {
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.stroke();
  };
  switch (kind) {
    case 'burl':
      // swirled burl figure: nested curls and dark eyes scattered along every rail
      for (let i = 0; i < 520; i++) {
        const side = i % 4;
        const t = r();
        const u = r() * band;
        const px = side < 2 ? x0 + t * w : side === 2 ? x0 + u : x0 + w - u;
        const py = side < 2 ? (side ? y0 + h - u : y0 + u) : y0 + t * h;
        const rr = 1.2 + r() * 3.4;
        g.strokeStyle = r() < 0.6 ? 'rgba(30,10,2,0.38)' : 'rgba(255,214,160,0.2)';
        g.lineWidth = 0.5 + r() * 0.5;
        g.beginPath();
        g.ellipse(px, py, rr * 1.6, rr, r() * 3, 0, Math.PI * (1.2 + r()));
        g.stroke();
        if (r() < 0.12) {
          g.fillStyle = 'rgba(25,8,2,0.5)';
          g.beginPath();
          g.arc(px, py, 0.9, 0, 6.3);
          g.fill();
        }
      }
      break;
    case 'zebra':
      // bold dark stripes across the rail, wavering and tapering
      for (const [horiz, at, len, from] of [[true, y0, w, x0], [true, y0 + h - band, w, x0], [false, x0, h, y0], [false, x0 + w - band, h, y0]] as [boolean, number, number, number][])
        for (let t = 6 + r() * 5; t < len; t += 9 + r() * 12) {
          const wv = (r() - 0.5) * 7;
          g.fillStyle = `rgba(14,6,2,${(0.4 + r() * 0.3).toFixed(2)})`;
          const tw = 2 + r() * 4;
          g.beginPath();
          if (horiz) {
            g.moveTo(from + t, at);
            g.quadraticCurveTo(from + t + wv, at + band * 0.5, from + t + wv * 0.4, at + band);
            g.lineTo(from + t + wv * 0.4 + tw, at + band);
            g.quadraticCurveTo(from + t + wv + tw * 0.4, at + band * 0.5, from + t + tw, at);
          } else {
            g.moveTo(at, from + t);
            g.quadraticCurveTo(at + band * 0.5, from + t + wv, at + band, from + t + wv * 0.4);
            g.lineTo(at + band, from + t + wv * 0.4 + tw);
            g.quadraticCurveTo(at + band * 0.5, from + t + wv + tw * 0.4, at, from + t + tw);
          }
          g.closePath();
          g.fill();
        }
      break;
    case 'carbon': {
      // matte carbon twill: a 45 degree weave of light and dark squares, drawn as a repeating tile
      const c = document.createElement('canvas');
      c.width = c.height = 6;
      const k = c.getContext('2d')!;
      k.fillStyle = 'rgba(255,255,255,0.13)';
      k.fillRect(0, 0, 3, 3);
      k.fillRect(3, 3, 3, 3);
      k.fillStyle = 'rgba(0,0,0,0.3)';
      k.fillRect(3, 0, 3, 3);
      k.fillStyle = 'rgba(0,0,0,0.18)';
      k.fillRect(0, 3, 3, 3);
      const p = g.createPattern(c, 'repeat');
      if (p) {
        p.setTransform(new DOMMatrix().rotate(45).scale(0.7));
        g.fillStyle = p;
        g.fillRect(x0, y0, w, h);
      }
      break;
    }
    case 'brushed':
      // brushed metal: hundreds of long hair-fine streaks, and a cool sheen sweeping across the rail
      for (let i = 0; i < 420; i++) {
        g.strokeStyle = r() < 0.5 ? `rgba(255,255,255,${(0.05 + r() * 0.12).toFixed(3)})` : `rgba(0,0,0,${(0.06 + r() * 0.12).toFixed(3)})`;
        g.lineWidth = 0.3 + r() * 0.5;
        const a = r() * w;
        const b = r() * band;
        const l = 40 + r() * 220;
        seg(x0 + a, y0 + b, x0 + Math.min(w, a + l), y0 + b);
        seg(x0 + a, y0 + h - b, x0 + Math.min(w, a + l), y0 + h - b);
        if (i % 2) {
          const c2 = r() * h;
          seg(x0 + b, y0 + c2, x0 + b, y0 + Math.min(h, c2 + l));
          seg(x0 + w - b, y0 + c2, x0 + w - b, y0 + Math.min(h, c2 + l));
        }
      }
      break;
    case 'inlay': {
      // marquetry: a thin metal line and a dark line running round the middle of the rail, with a diamond at each corner
      const m = band * 0.5;
      g.lineWidth = 1.6;
      g.strokeStyle = metal;
      g.strokeRect(x0 + m, y0 + m, w - 2 * m, h - 2 * m);
      g.lineWidth = 0.7;
      g.strokeStyle = 'rgba(0,0,0,0.55)';
      g.strokeRect(x0 + m - 2.2, y0 + m - 2.2, w - 2 * m + 4.4, h - 2 * m + 4.4);
      g.strokeRect(x0 + m + 2.2, y0 + m + 2.2, w - 2 * m - 4.4, h - 2 * m - 4.4);
      g.fillStyle = metal;
      for (const [cx, cy] of [[x0 + m, y0 + m], [x0 + w - m, y0 + m], [x0 + m, y0 + h - m], [x0 + w - m, y0 + h - m]]) {
        g.beginPath();
        g.moveTo(cx, cy - 5);
        g.lineTo(cx + 5, cy);
        g.lineTo(cx, cy + 5);
        g.lineTo(cx - 5, cy);
        g.fill();
      }
      break;
    }
    case 'marble':
      // polished stone: pale clouds and a few long veins in two weights
      for (let i = 0; i < 26; i++) {
        const horiz = i % 2 === 0;
        const t = r() * (horiz ? w : h);
        const u = r() * band;
        const l = 60 + r() * 200;
        const sx = horiz ? x0 + t : x0 + u;
        const sy = horiz ? y0 + u : y0 + t;
        const ex = horiz ? sx + l : sx + (r() - 0.5) * 8;
        const ey = horiz ? sy + (r() - 0.5) * 8 : sy + l;
        line(sx, sy, ex, ey, (sx + ex) / 2 + (r() - 0.5) * 10, (sy + ey) / 2 + (r() - 0.5) * 10, i % 5 ? 'rgba(255,255,255,0.5)' : 'rgba(10,24,18,0.42)', i % 5 ? 1.1 : 1.6);
        if (horiz && i % 4 === 0) line(sx, y0 + h - u, ex, y0 + h - u + (r() - 0.5) * 6, sx + l / 2, y0 + h - u, 'rgba(255,255,255,0.4)', 1);
      }
      g.fillStyle = 'rgba(255,255,255,0.11)';
      for (let i = 0; i < 30; i++) {
        g.beginPath();
        g.ellipse(x0 + r() * w, y0 + r() * h, 10 + r() * 30, 3 + r() * 6, 0, 0, 6.3);
        g.fill();
      }
      break;
    // ---- V20 finishes
    case 'verdigris':
      // weathered copper: bright metal worn through on the edges, teal-green patina blooming in clouds and drips
      for (let i = 0; i < 360; i++) {
        const side = i % 4;
        const t = r();
        const u = r() * band;
        const px = side < 2 ? x0 + t * w : side === 2 ? x0 + u : x0 + w - u;
        const py = side < 2 ? (side ? y0 + h - u : y0 + u) : y0 + t * h;
        const k = r();
        g.fillStyle = k < 0.55 ? `rgba(74,190,160,${(0.16 + r() * 0.22).toFixed(3)})` : k < 0.8 ? `rgba(150,230,200,${(0.1 + r() * 0.16).toFixed(3)})` : `rgba(255,170,110,${(0.12 + r() * 0.16).toFixed(3)})`;
        g.beginPath();
        g.ellipse(px, py, 2 + r() * 7, 1.2 + r() * 3, r() * 3, 0, 6.3);
        g.fill();
      }
      g.strokeStyle = 'rgba(255,200,150,0.35)';
      g.lineWidth = 1;
      roundRect(g, x0 + 3.5, y0 + 3.5, w - 7, h - 7, 13);
      g.stroke();
      break;
    case 'rattan': {
      // woven cane: the classic open octagon weave of chair seats, as a repeating tile (light cane, dark holes)
      const c = document.createElement('canvas');
      c.width = c.height = 12;
      const k = c.getContext('2d')!;
      k.fillStyle = 'rgba(255,236,190,0.32)';
      k.fillRect(0, 4, 12, 4);
      k.fillRect(4, 0, 4, 12);
      k.fillStyle = 'rgba(255,240,200,0.2)';
      k.save();
      k.translate(6, 6);
      k.rotate(Math.PI / 4);
      k.fillRect(-9, -1.2, 18, 2.4);
      k.rotate(Math.PI / 2);
      k.fillRect(-9, -1.2, 18, 2.4);
      k.restore();
      k.fillStyle = 'rgba(10,4,0,0.55)';
      for (const [cx, cy] of [[0, 0], [12, 0], [0, 12], [12, 12]]) {
        k.beginPath();
        k.arc(cx, cy, 2.6, 0, 6.3);
        k.fill();
      }
      k.strokeStyle = 'rgba(40,18,4,0.45)';
      k.lineWidth = 0.6;
      k.strokeRect(0.3, 4, 11.4, 4);
      k.strokeRect(4, 0.3, 4, 11.4);
      const p = g.createPattern(c, 'repeat');
      if (p) {
        p.setTransform(new DOMMatrix().scale(0.75));
        g.fillStyle = p;
        g.fillRect(x0, y0, w, h);
      }
      break;
    }
    case 'tufted': {
      // chesterfield leather: a diamond grid of buttons down every rail, creases running between them, a puff in each diamond
      const step = band * 0.62;
      const rails: [number, number, number, number, boolean][] = [[x0, y0, w, band, true], [x0, y0 + h - band, w, band, true], [x0, y0, band, h, false], [x0 + w - band, y0, band, h, false]];
      for (const [rx, ry, rw2, rh, horiz] of rails) {
        const len = horiz ? rw2 : rh;
        const pts: [number, number][] = [];
        for (let t = step * 0.5, k = 0; t < len; t += step / 2, k++) {
          const a = k % 2 ? 0.28 : 0.72;
          pts.push(horiz ? [rx + t, ry + rh * a] : [rx + rw2 * a, ry + t]);
        }
        for (let k = 0; k < pts.length; k++) {
          const [px, py] = pts[k];
          const gr = g.createRadialGradient(px - 1, py - 1, 0, px, py, step * 0.5);
          gr.addColorStop(0, 'rgba(255,230,200,0.16)');
          gr.addColorStop(1, 'rgba(255,230,200,0)');
          g.fillStyle = gr;
          g.fillRect(px - step, py - step, step * 2, step * 2);
          if (k + 1 < pts.length) {
            g.strokeStyle = 'rgba(0,0,0,0.42)';
            g.lineWidth = 0.9;
            seg(px, py, pts[k + 1][0], pts[k + 1][1]);
            if (k + 2 < pts.length) seg(px, py, pts[k + 2][0], pts[k + 2][1]);
          }
        }
        for (const [px, py] of pts) {
          g.fillStyle = 'rgba(0,0,0,0.5)';
          g.beginPath();
          g.arc(px, py, 1.9, 0, 6.3);
          g.fill();
          g.fillStyle = metal;
          g.beginPath();
          g.arc(px - 0.2, py - 0.2, 1.25, 0, 6.3);
          g.fill();
        }
      }
      break;
    }
    case 'piano': {
      // piano lacquer: a deep, mirror-black gloss with long soft reflections and one sharp highlight near the outer edge
      g.fillStyle = 'rgba(0,0,0,0.28)';
      g.fillRect(x0, y0, w, h);
      for (const [ax, ay, aw, ah, horiz] of [[x0, y0, w, band, true], [x0, y0 + h - band, w, band, true], [x0, y0, band, h, false], [x0 + w - band, y0, band, h, false]] as [number, number, number, number, boolean][]) {
        const gr = horiz ? g.createLinearGradient(0, ay, 0, ay + ah) : g.createLinearGradient(ax, 0, ax + aw, 0);
        gr.addColorStop(0, 'rgba(255,255,255,0)');
        gr.addColorStop(0.16, 'rgba(255,255,255,0.32)');
        gr.addColorStop(0.24, 'rgba(255,255,255,0.05)');
        gr.addColorStop(0.55, 'rgba(255,255,255,0.12)');
        gr.addColorStop(0.7, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.fillRect(ax, ay, aw, ah);
      }
      // two diagonal window reflections slanting across each long rail
      g.fillStyle = 'rgba(255,255,255,0.08)';
      for (const yy of [y0, y0 + h - band])
        for (const f of [0.18, 0.62]) {
          const xx = x0 + w * f;
          g.beginPath();
          g.moveTo(xx, yy);
          g.lineTo(xx + 26, yy);
          g.lineTo(xx + 14, yy + band);
          g.lineTo(xx - 12, yy + band);
          g.fill();
        }
      break;
    }
    case 'mosaic': {
      // tesserae: rows of small square tiles in tints of the rail with metal-coloured accents, set in pale grout
      const ts = 4.2;
      for (const [ax, ay, aw, ah] of [[x0, y0, w, band], [x0, y0 + h - band, w, band], [x0, y0 + band, band, h - 2 * band], [x0 + w - band, y0 + band, band, h - 2 * band]] as [number, number, number, number][])
        for (let yy = ay; yy < ay + ah - 0.5; yy += ts)
          for (let xx = ax; xx < ax + aw - 0.5; xx += ts) {
            const k = r();
            g.fillStyle = k < 0.12 ? metal : k < 0.5 ? `rgba(255,255,255,${(0.06 + r() * 0.14).toFixed(3)})` : `rgba(0,0,0,${(0.05 + r() * 0.2).toFixed(3)})`;
            g.globalAlpha = k < 0.12 ? 0.75 : 1;
            g.fillRect(xx + 0.5, yy + 0.5, ts - 1, ts - 1);
            g.globalAlpha = 1;
          }
      g.strokeStyle = 'rgba(240,232,214,0.35)';
      g.lineWidth = 0.5;
      for (let xx = x0; xx < x0 + w; xx += ts) {
        seg(xx, y0, xx, y0 + band);
        seg(xx, y0 + h - band, xx, y0 + h);
      }
      for (let yy = y0; yy < y0 + h; yy += ts) {
        seg(x0, yy, x0 + band, yy);
        seg(x0 + w - band, yy, x0 + w, yy);
      }
      break;
    }
    case 'racing': {
      // twin racing stripes in the metal colour down the middle of every rail, with a chequer flag at each corner
      const m = band * 0.5;
      for (const [off, lw] of [[-2.6, 2.4], [2.6, 2.4]] as [number, number][]) {
        g.strokeStyle = metal;
        g.lineWidth = lw;
        g.strokeRect(x0 + m + off, y0 + m + off, w - 2 * (m + off), h - 2 * (m + off));
      }
      g.strokeStyle = 'rgba(0,0,0,0.5)';
      g.lineWidth = 0.6;
      for (const off of [-4, -1.2, 1.2, 4]) g.strokeRect(x0 + m + off, y0 + m + off, w - 2 * (m + off), h - 2 * (m + off));
      const q = 2.6;
      for (const [cx, cy] of [[x0 + m, y0 + m], [x0 + w - m, y0 + m], [x0 + m, y0 + h - m], [x0 + w - m, y0 + h - m]])
        for (let j = -2; j < 2; j++)
          for (let i = -2; i < 2; i++) {
            g.fillStyle = (i + j) & 1 ? 'rgba(10,10,12,0.9)' : 'rgba(250,250,245,0.92)';
            g.fillRect(cx + i * q, cy + j * q, q, q);
          }
      break;
    }
  }
}

/** V24: open-grain pores, short dark flecks running with the grain on every rail (plain wood only; finishes paint their own) */
function woodPores(g: CanvasRenderingContext2D, r: () => number, OX: number, OY: number, OW: number, OH: number, rw: number): void {
  const { W, H } = PHY;
  g.lineCap = 'round';
  const fleck = (horizontal: boolean, a: number, b: number, across0: number) => {
    const len = 1.2 + r() * 3.4;
    const at = across0 + r() * rw;
    const along = a + r() * (b - a);
    g.strokeStyle = r() < 0.8 ? `rgba(18,6,2,${(0.12 + r() * 0.2).toFixed(3)})` : `rgba(255,214,170,${(0.05 + r() * 0.07).toFixed(3)})`;
    g.lineWidth = 0.25 + r() * 0.45;
    g.beginPath();
    if (horizontal) {
      g.moveTo(along, at);
      g.lineTo(along + len, at + (r() - 0.5) * 0.3);
    } else {
      g.moveTo(at, along);
      g.lineTo(at + (r() - 0.5) * 0.3, along + len);
    }
    g.stroke();
  };
  for (let i = 0; i < 420; i++) {
    fleck(true, OX, OX + OW, OY);
    fleck(true, OX, OX + OW, H + CUSH);
    if (i % 2) {
      fleck(false, OY, OY + OH, OX);
      fleck(false, OY, OY + OH, W + CUSH);
    }
  }
  g.lineCap = 'butt';
}

/**
 * V24: the rounded top of each rail under the lamp: a crisp specular ridge a quarter of the way in from the outer
 * lip (brightest where it faces the lamp, fading toward the corners), a broad soft reflection in the middle of
 * each rail, and the inner slope rolling off into shadow before the cushion.
 */
function railProfile(g: CanvasRenderingContext2D, OX: number, OY: number, OW: number, OH: number, rw: number, k: number): void {
  const { W, H } = PHY;
  // [x, y, w, h] of the rail band, its across axis (unit, outer -> cushion) and whether it runs along x
  const rails: [number, number, number, number, number, number, boolean][] = [
    [OX, OY, OW, rw, 0, 1, true],
    [OX, H + CUSH, OW, rw, 0, -1, true],
    [OX, OY, rw, OH, 1, 0, false],
    [W + CUSH, OY, rw, OH, -1, 0, false],
  ];
  for (const [x, y, w, h, ax, ay, horiz] of rails) {
    // outer lip edge (where the across axis starts)
    const ox0 = ax > 0 ? x : ax < 0 ? x + w : 0;
    const oy0 = ay > 0 ? y : ay < 0 ? y + h : 0;
    // inner slope: rolls off toward the cushion
    const sl = g.createLinearGradient(horiz ? 0 : ox0, horiz ? oy0 : 0, horiz ? 0 : ox0 + ax * rw, horiz ? oy0 + ay * rw : 0);
    sl.addColorStop(0, 'rgba(0,0,0,0)');
    sl.addColorStop(0.5, 'rgba(0,0,0,0)');
    sl.addColorStop(0.82, `rgba(0,0,0,${(0.12 * k).toFixed(3)})`);
    sl.addColorStop(1, `rgba(0,0,0,${(0.26 * k).toFixed(3)})`);
    g.fillStyle = sl;
    g.fillRect(x, y, w, h);
    // the lamp's broad reflection, centred on the rail
    const L = horiz ? w : h;
    const cx = horiz ? x + w / 2 : ox0 + ax * rw * 0.34;
    const cy = horiz ? oy0 + ay * rw * 0.34 : y + h / 2;
    g.save();
    g.translate(cx, cy);
    if (horiz) g.scale(1, (rw * 0.5) / (L * 0.36));
    else g.scale((rw * 0.5) / (L * 0.36), 1);
    const hot = g.createRadialGradient(0, 0, 0, 0, 0, L * 0.36);
    hot.addColorStop(0, `rgba(255,236,206,${(0.26 * k).toFixed(3)})`);
    hot.addColorStop(0.5, `rgba(255,236,206,${(0.08 * k).toFixed(3)})`);
    hot.addColorStop(1, 'rgba(255,236,206,0)');
    g.fillStyle = hot;
    g.fillRect(-L, -L, 2 * L, 2 * L);
    g.restore();
    // crisp specular ridge, fading toward both ends of the rail
    const rg = horiz ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h);
    rg.addColorStop(0, 'rgba(255,240,215,0)');
    rg.addColorStop(0.2, `rgba(255,240,215,${(0.16 * k).toFixed(3)})`);
    rg.addColorStop(0.5, `rgba(255,244,225,${(0.55 * k).toFixed(3)})`);
    rg.addColorStop(0.8, `rgba(255,240,215,${(0.16 * k).toFixed(3)})`);
    rg.addColorStop(1, 'rgba(255,240,215,0)');
    g.fillStyle = rg;
    const t = 0.24 * rw;
    if (horiz) g.fillRect(x, oy0 + ay * t - 0.55, w, 1.1);
    else g.fillRect(ox0 + ax * t - 0.55, y, 1.1, h);
    // a fainter second ridge where the top turns down into the outer lip
    g.globalAlpha = 0.45;
    if (horiz) g.fillRect(x, oy0 + ay * 0.09 * rw - 0.35, w, 0.7);
    else g.fillRect(ox0 + ax * 0.09 * rw - 0.35, y, 0.7, h);
    g.globalAlpha = 1;
  }
}

/**
 * V24 cloth light: faint brushed-nap streaks running head to foot, a warm pool under the overhead lamp and a
 * vignette into the corners. Halved under a room's own light (it adds its pools) and under Table Clarity.
 */
/** V26: where the overhead lamps hang, as fractions of the table length (by the room's light style) */
export function lampXs(look: Pick<TableLook, 'venue'>): number[] {
  const th = look.venue ? venueTheme(look.venue) : null;
  switch (th?.style) {
    case 'pendants':
      return [0.2, 0.5, 0.8];
    case 'spot':
      return [0.5];
    default:
      return [0.3, 0.7];
  }
}

/** V26 (MV13): a soft specular streak on the long rails' crowns under each lamp (call inside the pocket-free clip) */
function railSpecular(g: CanvasRenderingContext2D, look: TableLook): void {
  const { W, H } = PHY;
  const k = look.clarity ? 0.5 : 1;
  g.save();
  g.globalCompositeOperation = 'screen';
  for (const f of lampXs(look)) {
    for (const y of [-RAIL * 0.42 - CUSH * 0.5, H + RAIL * 0.42 + CUSH * 0.5]) {
      g.save();
      g.translate(W * f, y);
      g.scale(1, 0.09);
      const rr = W * 0.13;
      const sp = g.createRadialGradient(0, 0, 0, 0, 0, rr);
      sp.addColorStop(0, `rgba(255,236,206,${(0.5 * k).toFixed(3)})`);
      sp.addColorStop(0.45, `rgba(255,226,190,${(0.18 * k).toFixed(3)})`);
      sp.addColorStop(1, 'rgba(255,226,190,0)');
      g.fillStyle = sp;
      g.fillRect(-rr, -rr, rr * 2, rr * 2);
      g.restore();
    }
  }
  g.restore();
}

function clothLight(g: CanvasRenderingContext2D, look: TableLook, roomLit: boolean): void {
  const { W, H } = PHY;
  const k = (roomLit ? 0.5 : 1) * (look.clarity ? 0.5 : 1);
  g.save();
  g.beginPath();
  g.rect(-CUSH, -CUSH, W + 2 * CUSH, H + 2 * CUSH);
  g.clip();
  // brushed nap: long, barely-there streaks along the table
  const r = rng(23);
  for (let i = 0; i < 110; i++) {
    const y = -CUSH + r() * (H + 2 * CUSH);
    const x0 = -CUSH + r() * W * 0.6;
    const len = W * (0.25 + r() * 0.7);
    const lg = g.createLinearGradient(x0, 0, x0 + len, 0);
    const c = r() < 0.5 ? '255,255,255' : '0,0,0';
    const a = (0.01 + r() * 0.016) * (look.clarity ? 0.5 : 1);
    lg.addColorStop(0, `rgba(${c},0)`);
    lg.addColorStop(0.5, `rgba(${c},${a.toFixed(4)})`);
    lg.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = lg;
    g.fillRect(x0, y, len, 0.5 + r() * 1.1);
  }
  // warm lamp pool
  g.save();
  g.translate(W / 2, H / 2);
  g.scale(1, (H / W) * 1.25);
  g.globalCompositeOperation = 'soft-light';
  const lp = g.createRadialGradient(0, 0, 0, 0, 0, W * 0.46);
  lp.addColorStop(0, `rgba(255,232,190,${(0.5 * k).toFixed(3)})`);
  lp.addColorStop(0.55, `rgba(255,232,190,${(0.2 * k).toFixed(3)})`);
  lp.addColorStop(1, 'rgba(255,232,190,0)');
  g.fillStyle = lp;
  g.fillRect(-W, -W, 2 * W, 2 * W);
  g.restore();
  // V26 (MV13): the overhead lamps, 1-3 hotspots along the long axis (venue-driven), about a 12% luminance range
  for (const f of lampXs(look)) {
    g.save();
    g.translate(W * f, H / 2);
    g.scale(1, 2.1);
    g.globalCompositeOperation = 'soft-light';
    const rr = W * (lampXs(look).length === 1 ? 0.34 : 0.21);
    const hp = g.createRadialGradient(0, 0, 0, 0, 0, rr);
    const a = (roomLit ? 0.42 : 0.55) * (look.clarity ? 0.5 : 1);
    hp.addColorStop(0, `rgba(255,240,210,${a.toFixed(3)})`);
    hp.addColorStop(0.5, `rgba(255,236,200,${(a * 0.45).toFixed(3)})`);
    hp.addColorStop(1, 'rgba(255,236,200,0)');
    g.fillStyle = hp;
    g.fillRect(-rr, -rr, rr * 2, rr * 2);
    g.restore();
  }
  // vignette into the corners and along the cushions
  g.save();
  g.translate(W / 2, H / 2);
  g.scale(1, H / W);
  const vg = g.createRadialGradient(0, 0, W * 0.3, 0, 0, W * 0.64);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(0.6, `rgba(0,0,0,${(0.14 * k).toFixed(3)})`);
  vg.addColorStop(1, `rgba(0,0,0,${(0.42 * k).toFixed(3)})`);
  g.fillStyle = vg;
  g.fillRect(-W, -W, 2 * W, 2 * W);
  g.restore();
  g.restore();
}

/** Bake the static table (frame, rails, cloth, pockets, diamonds) once per size and look. */
/** `crop` (width and height as fractions of the full width, from the top-left corner): the canvas is only that corner, so only it is rasterised */
export function bakeTable(scale: number, look: TableLook, crop?: { w: number; h: number }): HTMLCanvasElement {
  const { W, H, CM, SM } = PHY;
  const cw = Math.ceil((W + 2 * RAIL) * scale);
  const ch = Math.ceil((H + 2 * RAIL) * scale);
  const c = document.createElement('canvas');
  c.width = crop ? Math.max(1, Math.round(cw * crop.w)) : cw;
  c.height = crop ? Math.max(1, Math.round(cw * crop.h)) : ch;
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
  if (tr?.finish && (TRIM_FINISHES as readonly string[]).includes(tr.finish)) paintTrimFinish(g, tr.finish, OX, OY, OW, OH, metal);
  else woodPores(g, r, OX, OY, OW, OH, rw);
  railProfile(g, OX, OY, OW, OH, rw, look.clarity ? 0.6 : 1);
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
  // V10: round (default), square or none (trim `cap`); clipped to the frame so corner caps follow its radius
  const capKind = tr?.cap ?? 'round';
  const capPath = (P: (typeof POCKETS)[number], cx: number, cy: number, rr: number, grow: number) => {
    g.beginPath();
    if (capKind === 'square') {
      if (P.corner) roundRect(g, cx - rr - grow, cy - rr - grow, (rr + grow) * 2, (rr + grow) * 2, 4);
      else roundRect(g, cx - rr * 1.25 - grow, cy - rr * 0.8 - grow, (rr * 1.25 + grow) * 2, (rr * 0.8 + grow) * 2, 3);
    } else if (P.corner) g.arc(cx, cy, rr + grow, 0, Math.PI * 2);
    else g.ellipse(cx, cy, rr * 1.15 + grow, rr * 0.85 + grow, 0, 0, Math.PI * 2);
  };
  if (capKind !== 'none') {
    g.save();
    roundRect(g, OX + 0.4, OY + 0.4, OW - 0.8, OH - 0.8, fr);
    g.clip();
    for (const P of POCKETS) {
      const cx = P.corner ? (P.x < 0 ? -RAIL + 13 : W + RAIL - 13) : P.x;
      const cy = P.corner ? (P.y < 0 ? -RAIL + 13 : H + RAIL - 13) : P.y < 0 ? -RAIL + 7 : H + RAIL - 7;
      const rr = P.corner ? 24 : 18;
      g.save();
      capPath(P, cx, cy, rr, 0);
      g.clip();
      const mg = g.createLinearGradient(cx - rr, cy - rr, cx + rr, cy + rr);
      mg.addColorStop(0, shade(metal, 1.35));
      mg.addColorStop(0.35, shade(metal, 1.05));
      mg.addColorStop(0.6, shade(metal, 0.72));
      mg.addColorStop(1, shade(metal, 0.5));
      g.fillStyle = mg;
      g.fillRect(cx - rr * 1.4, cy - rr * 1.4, rr * 2.8, rr * 2.8);
      // brushed sheen and a bright rim
      g.strokeStyle = 'rgba(255,255,255,0.12)';
      g.lineWidth = 0.4;
      for (let i = -rr; i < rr; i += 1.6) {
        g.beginPath();
        g.moveTo(cx - rr * 1.3, cy + i);
        g.lineTo(cx + rr * 1.3, cy + i + rr * 0.4);
        g.stroke();
      }
      g.restore();
      capPath(P, cx, cy, rr, -0.6);
      g.strokeStyle = 'rgba(255,255,255,0.38)';
      g.lineWidth = 0.9;
      g.stroke();
      capPath(P, cx, cy, rr, 0.3);
      g.strokeStyle = 'rgba(0,0,0,0.45)';
      g.lineWidth = 1;
      g.stroke();
    }
    g.restore();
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
  // V10 cloth lighting: a faint directional nap (a touch darker toward the head rail, where the nap runs
  // away from the eye) and a soft falloff into the rails; both very low contrast so the balls still lead
  const nap = g.createLinearGradient(-CUSH, 0, W + CUSH, 0);
  nap.addColorStop(0, 'rgba(0,0,0,0.075)');
  nap.addColorStop(0.45, 'rgba(0,0,0,0)');
  nap.addColorStop(1, 'rgba(255,255,255,0.03)');
  g.fillStyle = nap;
  g.fillRect(-CUSH, -CUSH, W + 2 * CUSH, H + 2 * CUSH);
  for (const [x0, y0, x1, y1, x, y, w, h] of [
    [0, -CUSH, 0, 40, -CUSH, -CUSH, W + 2 * CUSH, 40 + CUSH],
    [0, H + CUSH, 0, H - 40, -CUSH, H - 40, W + 2 * CUSH, 40 + CUSH],
    [-CUSH, 0, 40, 0, -CUSH, -CUSH, 40 + CUSH, H + 2 * CUSH],
    [W + CUSH, 0, W - 40, 0, W - 40, -CUSH, 40 + CUSH, H + 2 * CUSH],
  ]) {
    const fo = g.createLinearGradient(x0, y0, x1, y1);
    fo.addColorStop(0, 'rgba(0,0,0,0.12)');
    fo.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = fo;
    g.fillRect(x, y, w, h);
  }
  clothLight(g, look, !!(look.venue && venueTheme(look.venue)));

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

  // ---------------------------------------------------------------- pocket collars: a metal ring on the rail around each hole
  // V26: one full ring, under the cushion jaws (it was clipped off at the cloth line, which read as a seam)
  g.save();
  roundRect(g, OX + 1.5, OY + 1.5, OW - 3, OH - 3, fr - 1);
  g.clip();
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

  // ---------------------------------------------------------------- cushions: shaped rubber under cloth
  // V10: darker than the bed along the back, a lit crest just behind the nose, a bright nose line, angled
  // jaw facings with a lit strip, and a crisp undercut shadow on the bed
  const hx = W / 2;
  const sj = (3 * CUSH) / 16; // side jaws lean in 3 units over their 16-unit depth (core/table)
  const cushion = (pts: [number, number][], nose: [number, number, number, number]) => {
    const [ax, ay, bx, by] = nose;
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const backX = (pts[2][0] + pts[3][0]) / 2;
    const backY = (pts[2][1] + pts[3][1]) / 2;
    const gr = g.createLinearGradient(backX, backY, mx, my);
    gr.addColorStop(0, shade(look.felt, 0.48));
    gr.addColorStop(0.45, shade(look.felt, 0.72));
    gr.addColorStop(0.8, shade(look.felt, 1.02));
    gr.addColorStop(0.9, shade(look.felt, 1.14));
    gr.addColorStop(1, shade(look.felt, 0.9));
    const poly = () => {
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.closePath();
    };
    poly();
    g.fillStyle = gr;
    g.fill();
    if (tile) {
      g.fillStyle = tile;
      g.fill();
    }
    // jaw facings: the angled ends of the rubber, lit where they turn toward the table
    g.save();
    poly();
    g.clip();
    for (const [e0, e1] of [
      [pts[0], pts[3]],
      [pts[1], pts[2]],
    ]) {
      g.lineCap = 'round';
      g.strokeStyle = shade(look.felt, 1.3);
      g.globalAlpha = 0.55;
      g.lineWidth = 3.4;
      g.beginPath();
      g.moveTo(e0[0], e0[1]);
      g.lineTo(e1[0], e1[1]);
      g.stroke();
      g.globalAlpha = 1;
      g.strokeStyle = 'rgba(255,255,255,0.22)';
      g.lineWidth = 1;
      g.stroke();
    }
    // nose highlight: the crest of the rubber catching the lamp
    const nlx = mx - backX;
    const nly = my - backY;
    const nl = Math.hypot(nlx, nly) || 1;
    const ix = (nlx / nl) * 1.3;
    const iy = (nly / nl) * 1.3;
    g.strokeStyle = 'rgba(255,255,255,0.42)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(ax - ix, ay - iy);
    g.lineTo(bx - ix, by - iy);
    g.stroke();
    g.restore();
    // the facing's outer edge where it meets the pocket shelf
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    g.lineTo(pts[3][0], pts[3][1]);
    g.moveTo(pts[1][0], pts[1][1]);
    g.lineTo(pts[2][0], pts[2][1]);
    g.stroke();
  };
  cushion([[CM, 0], [hx - SM, 0], [hx - SM + sj, -CUSH], [CM - CUSH, -CUSH]], [CM, 0, hx - SM, 0]);
  cushion([[hx + SM, 0], [W - CM, 0], [W - CM + CUSH, -CUSH], [hx + SM - sj, -CUSH]], [hx + SM, 0, W - CM, 0]);
  cushion([[CM, H], [hx - SM, H], [hx - SM + sj, H + CUSH], [CM - CUSH, H + CUSH]], [CM, H, hx - SM, H]);
  cushion([[hx + SM, H], [W - CM, H], [W - CM + CUSH, H + CUSH], [hx + SM - sj, H + CUSH]], [hx + SM, H, W - CM, H]);
  cushion([[0, CM], [0, H - CM], [-CUSH, H - CM + CUSH], [-CUSH, CM - CUSH]], [0, CM, 0, H - CM]);
  cushion([[W, CM], [W, H - CM], [W + CUSH, H - CM + CUSH], [W + CUSH, CM - CUSH]], [W, CM, W, H - CM]);
  // undercut: a crisp dark line right under the nose, then a soft contact shadow onto the bed
  const sh = 10;
  // (gradient runs from the nose line g0 into the bed g1; V9 passed a zero-length gradient for the bottom
  // and right cushions, so they had no shadow at all)
  const edge = (x: number, y: number, w: number, h: number, g0x: number, g0y: number, g1x: number, g1y: number) => {
    const gr = g.createLinearGradient(g0x, g0y, g1x, g1y);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)');
    gr.addColorStop(0.16, 'rgba(0,0,0,0.28)');
    gr.addColorStop(0.42, 'rgba(0,0,0,0.09)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x, y, w, h);
  };
  edge(CM, 0, hx - SM - CM, sh, 0, 0, 0, sh);
  edge(hx + SM, 0, W - CM - hx - SM, sh, 0, 0, 0, sh);
  edge(CM, H - sh, hx - SM - CM, sh, 0, H, 0, H - sh);
  edge(hx + SM, H - sh, W - CM - hx - SM, sh, 0, H, 0, H - sh);
  edge(0, CM, sh, H - 2 * CM, 0, 0, sh, 0);
  edge(W - sh, CM, sh, H - 2 * CM, W, 0, W - sh, 0);

  // ---------------------------------------------------------------- pockets: leather liner, deep throat
  // V10 stack: a throat that is darkest on the far side (away from the table), a rolled leather liner lit
  // from the table side, the near wall of the liner seen just inside the hole, and a lit lip edge
  for (const P of POCKETS) {
    const rad = P.corner ? 22 : 20;
    const tx = W / 2 - P.x;
    const ty = H / 2 - P.y;
    const tl = Math.hypot(tx, ty);
    const ux = tx / tl;
    const uy = ty / tl;
    const near = Math.atan2(uy, ux);
    // liner ring: dark on the far side, warm leather toward the table
    const lr = rad + 2.8;
    const lin = g.createLinearGradient(P.x - ux * lr, P.y - uy * lr, P.x + ux * lr, P.y + uy * lr);
    lin.addColorStop(0, '#0e0705');
    lin.addColorStop(0.45, '#2a1810');
    lin.addColorStop(0.8, '#5c3a26');
    lin.addColorStop(1, '#7a5034');
    g.beginPath();
    g.arc(P.x, P.y, lr, 0, Math.PI * 2);
    g.fillStyle = lin;
    g.fill();
    // throat
    const hole = g.createRadialGradient(P.x - ux * rad * 0.32, P.y - uy * rad * 0.32, 0, P.x + ux * rad * 0.12, P.y + uy * rad * 0.12, rad * 1.04);
    hole.addColorStop(0, '#000');
    hole.addColorStop(0.55, '#020103');
    hole.addColorStop(0.82, '#0b0608');
    hole.addColorStop(1, '#1a0f0b');
    g.beginPath();
    g.arc(P.x, P.y, rad, 0, Math.PI * 2);
    g.fillStyle = hole;
    g.fill();
    // the liner's near wall, falling away into the dark (a smooth crescent: the hole filled with a gradient
    // that fades from the near rim inward)
    const wall = g.createLinearGradient(P.x + ux * rad, P.y + uy * rad, P.x + ux * rad * 0.2, P.y + uy * rad * 0.2);
    wall.addColorStop(0, 'rgba(120,78,52,0.62)');
    wall.addColorStop(0.18, 'rgba(84,54,36,0.38)');
    wall.addColorStop(0.5, 'rgba(40,24,16,0.12)');
    wall.addColorStop(1, 'rgba(0,0,0,0)');
    g.beginPath();
    g.arc(P.x, P.y, rad, 0, Math.PI * 2);
    g.fillStyle = wall;
    g.fill();
    // V24: inner shadow just under the rim, so the hole reads as a deep cup rather than a flat disc
    const ish = g.createRadialGradient(P.x + ux * rad * 0.15, P.y + uy * rad * 0.15, rad * 0.55, P.x, P.y, rad);
    ish.addColorStop(0, 'rgba(0,0,0,0)');
    ish.addColorStop(0.75, 'rgba(0,0,0,0.25)');
    ish.addColorStop(1, 'rgba(0,0,0,0.6)');
    g.beginPath();
    g.arc(P.x, P.y, rad, 0, Math.PI * 2);
    g.fillStyle = ish;
    g.fill();
    // V24: metal rim between the liner and the table, lit on the side facing the lamp
    const rimG = g.createLinearGradient(P.x - ux * lr, P.y - uy * lr, P.x + ux * lr, P.y + uy * lr);
    rimG.addColorStop(0, shade(metal, 0.45));
    rimG.addColorStop(0.5, shade(metal, 0.85));
    rimG.addColorStop(0.85, shade(metal, 1.35));
    rimG.addColorStop(1, shade(metal, 1.1));
    g.beginPath();
    g.arc(P.x, P.y, lr + 0.7, 0, Math.PI * 2);
    g.strokeStyle = rimG;
    g.lineWidth = 1.3;
    g.stroke();
    // V24: saddle stitching round the leather liner
    g.save();
    g.setLineDash([1.1, 1.1]);
    g.strokeStyle = 'rgba(236,206,160,0.42)';
    g.lineWidth = 0.42;
    g.beginPath();
    g.arc(P.x, P.y, lr - 1.35, 0, Math.PI * 2);
    g.stroke();
    g.restore();
    // lit lip edge where the leather rolls over toward the table, and a faint glint on the far rim
    g.strokeStyle = 'rgba(255,214,170,0.4)';
    g.lineWidth = 0.9;
    g.beginPath();
    g.arc(P.x, P.y, lr - 0.7, near - 0.95, near + 0.95);
    g.stroke();
    g.strokeStyle = 'rgba(255,214,170,0.1)';
    g.lineWidth = 0.8;
    g.beginPath();
    g.arc(P.x, P.y, rad + 0.6, near + Math.PI - 0.7, near + Math.PI + 0.7);
    g.stroke();
  }

  // ---------------------------------------------------------------- sights: mother-of-pearl inlays (diamond, dot, bar or star)
  const pearlBase = look.brass ? '#f3d58f' : tr ? tr.dia : '#f6efe4';
  const sightKind = tr?.sight ?? 'diamond';
  const sightPath = (x: number, y: number, along: 'x' | 'y', grow: number) => {
    const a = (along === 'x' ? 4.6 : 3.2) + grow;
    const b = (along === 'x' ? 3.2 : 4.6) + grow;
    g.beginPath();
    switch (sightKind) {
      case 'dot':
        g.arc(x, y, 2.7 + grow, 0, Math.PI * 2);
        break;
      case 'bar': {
        const l = 5.2 + grow;
        const w = 1.5 + grow;
        if (along === 'x') roundRect(g, x - l, y - w, l * 2, w * 2, w);
        else roundRect(g, x - w, y - l, w * 2, l * 2, w);
        break;
      }
      case 'star': {
        const ro = 4.6 + grow;
        const ri = 1.9 + grow * 0.6;
        for (let i = 0; i < 10; i++) {
          const an = -Math.PI / 2 + (i * Math.PI) / 5;
          const rr = i % 2 ? ri : ro;
          if (i) g.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr);
          else g.moveTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr);
        }
        g.closePath();
        break;
      }
      default:
        g.moveTo(x, y - b);
        g.lineTo(x + a, y);
        g.lineTo(x, y + b);
        g.lineTo(x - a, y);
        g.closePath();
    }
  };
  const dia = (x: number, y: number, along: 'x' | 'y') => {
    // V24: inlaid in a metal bezel set into the wood (a soft dark seat, the bezel, then a thin recess line)
    sightPath(x, y + 0.5, along, 2.1);
    g.fillStyle = 'rgba(10,4,2,0.4)';
    g.fill();
    sightPath(x, y, along, 1.5);
    const bz = g.createLinearGradient(x - 5, y - 5, x + 5, y + 5);
    bz.addColorStop(0, shade(metal, 1.4));
    bz.addColorStop(0.45, shade(metal, 1));
    bz.addColorStop(1, shade(metal, 0.5));
    g.fillStyle = bz;
    g.fill();
    sightPath(x, y, along, 0.55);
    g.fillStyle = 'rgba(20,8,4,0.7)';
    g.fill();
    sightPath(x, y, along, 0);
    const pg = g.createLinearGradient(x - 4.6, y - 4.6, x + 4.6, y + 4.6);
    pg.addColorStop(0, '#ffffff');
    pg.addColorStop(0.35, pearlBase);
    pg.addColorStop(0.6, shade(pearlBase, 0.86));
    pg.addColorStop(0.8, '#dfe9ee');
    pg.addColorStop(1, shade(pearlBase, 0.78));
    g.fillStyle = pg;
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.beginPath();
    g.arc(x - 1.1, y - 1.1, 0.75, 0, Math.PI * 2);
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

  // ---------------------------------------------------------------- V13 venue inlays on the rail (none for other rooms)
  // V26: the room's inlays and light never paint over a pocket (they left an L-shaped quadrant and a seam in the hole)
  g.save();
  g.beginPath();
  g.rect(-RAIL - 4, -RAIL - 4, W + 2 * RAIL + 8, H + 2 * RAIL + 8);
  for (const P of POCKETS) {
    const lr = (P.corner ? 22 : 20) + 8.6;
    g.moveTo(P.x + lr, P.y);
    g.arc(P.x, P.y, lr, 0, Math.PI * 2);
  }
  g.clip('evenodd');
  if (look.venue) drawVenueTrim(g, look.venue);
  // V15: the room's light on rail and cloth (soft overlays on the equipped felt and trim)
  const vth = look.venue ? venueTheme(look.venue) : null;
  if (vth) drawVenueLight(g, vth, W, H, RAIL, CUSH, !!look.clarity);
  railSpecular(g, look);
  g.restore();

  // ---------------------------------------------------------------- markings: faint head string, spots
  g.strokeStyle = 'rgba(255,255,255,0.075)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(W / 4, 6);
  g.lineTo(W / 4, H - 6);
  g.stroke();
  // V24: the racking triangle's faint chalk outline round the foot spot (seen once the rack is broken)
  {
    const R = PHY.R;
    const ax = W * 0.75 - R * 1.25;
    const bx = W * 0.75 + 4 * Math.sqrt(3) * R + R * 1.15;
    const hh = (bx - ax) / Math.sqrt(3);
    g.strokeStyle = `rgba(255,255,255,${look.clarity ? 0.05 : 0.07})`;
    g.lineWidth = 0.9;
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(ax, H / 2);
    g.lineTo(bx, H / 2 - hh);
    g.lineTo(bx, H / 2 + hh);
    g.closePath();
    g.stroke();
  }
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
