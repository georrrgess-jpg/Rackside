/**
 * V13 venue ambience for the four rooms past the Grand Arena. When a match starts in one of them this
 * puts a layer between the generic backdrop and the table:
 *  - a backdrop baked once in code (canvas -> short blob URL, cached for the session): Monorail window
 *    skyline and light strip, Vault cove light and deposit-box wall, Caldera basalt and lava glow, Pinnacle
 *    dusk sky and skyline with lit windows. Portrait and landscape each get their own bake.
 *  - a handful of small animated pieces (monorail light streaks, vault glints, caldera embers, pinnacle
 *    window twinkle and drifting cloud) that move with transform and opacity only, so the compositor runs
 *    them without a repaint. None are drawn per frame and the table loop is untouched.
 *  - the room's rail inlays, baked into the table itself (src/render/venue-trim.ts), through Scene.setVenue.
 * Reduced motion (app setting or the OS) leaves the baked scene and still pieces: no animation at all.
 */
import { registerHook, type PluginHost } from '../ui/plugins';
import { toBlobUrl } from '../art';
import { BlobCache } from '../ui/blob-cache';
import { isNewVenue } from './venue-art';
import './venue-fx.css';

type G = CanvasRenderingContext2D;

/** deterministic PRNG so a bake is identical every time */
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
const rgba = (hex: string, a: number): string => {
  const v = parseInt(hex.slice(1), 16);
  return `rgba(${v >> 16},${(v >> 8) & 255},${v & 255},${a})`;
};

/** a soft light pool */
function glow(g: G, x: number, y: number, rx: number, ry: number, color: string, a: number): void {
  g.save();
  g.translate(x, y);
  g.scale(1, ry / rx);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  gr.addColorStop(0, rgba(color, a));
  gr.addColorStop(0.5, rgba(color, a * 0.35));
  gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr;
  g.fillRect(-rx, -rx, rx * 2, rx * 2);
  g.restore();
}

/** a skyline strip along the bottom edge: contiguous buildings, tops between lo and hi (fractions of h) */
function skyline(g: G, w: number, h: number, r: () => number, fill: string, lo: number, hi: number, lit: string[], alpha: number): void {
  let x = 0;
  while (x < w) {
    const bw = 12 + r() * 26;
    const bh = h * (lo + r() * (hi - lo));
    g.fillStyle = fill;
    g.fillRect(x, h - bh, bw + 1, bh + 1);
    const cols = Math.floor((bw - 4) / 5);
    for (let cx = 0; cx < cols; cx++)
      for (let wy = h - bh + 4; wy < h - 3; wy += 6)
        if (r() < 0.36) {
          g.fillStyle = rgba(lit[Math.floor(r() * lit.length)], alpha * (0.5 + r() * 0.5));
          g.fillRect(x + 3 + cx * 5, wy, 2, 2.4);
        }
    x += bw;
  }
}

type Bake = (g: G, w: number, h: number) => void;

const BAKE: Record<string, Bake> = {
  'monorail-lounge': (g, w, h) => {
    const r = rng(14675);
    const bgG = g.createLinearGradient(0, 0, 0, h);
    bgG.addColorStop(0, '#071a1e');
    bgG.addColorStop(0.5, '#0a2a2e');
    bgG.addColorStop(1, '#06141a');
    g.fillStyle = bgG;
    g.fillRect(0, 0, w, h);
    glow(g, w * 0.5, h * 0.46, w * 0.75, h * 0.5, '#46d6c0', 0.22);
    glow(g, 0, h * 0.5, w * 0.4, h * 0.6, '#ffb347', 0.14);
    glow(g, w, h * 0.5, w * 0.4, h * 0.6, '#ffb347', 0.14);
    // the night skyline outside the car, sitting on the window rail, and a dim city reflection at the foot
    skyline(g, w, h * 0.17, r, '#071418', 0.2, 0.9, ['#ffb347', '#46d6c0', '#e8fffa'], 0.9);
    g.save();
    g.globalAlpha = 0.5;
    skyline(g, w, h, rng(7), '#071418', 0.03, 0.08, ['#ffb347', '#46d6c0'], 0.7);
    g.restore();
    // window mullions: faint vertical bars with a brass rail at the top and foot
    for (let i = 1; i < 6; i++) {
      const x = (w / 6) * i;
      const mg = g.createLinearGradient(x - 2, 0, x + 2, 0);
      mg.addColorStop(0, 'rgba(0,0,0,0)');
      mg.addColorStop(0.5, 'rgba(120,230,215,0.07)');
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = mg;
      g.fillRect(x - 2, h * 0.17, 4, h * 0.66);
    }
    for (const y of [0.17, 0.83]) {
      const lg = g.createLinearGradient(0, 0, w, 0);
      lg.addColorStop(0, rgba('#d8b070', 0));
      lg.addColorStop(0.5, rgba('#d8b070', 0.55));
      lg.addColorStop(1, rgba('#d8b070', 0));
      g.fillStyle = lg;
      g.fillRect(0, h * y - 1, w, 2);
    }
    // a mint light strip near the roof line, a little glow under it
    const sg = g.createLinearGradient(0, 0, w, 0);
    sg.addColorStop(0, rgba('#46d6c0', 0));
    sg.addColorStop(0.5, rgba('#46d6c0', 0.85));
    sg.addColorStop(1, rgba('#46d6c0', 0));
    g.fillStyle = sg;
    g.fillRect(0, h * 0.215, w, 2);
    glow(g, w * 0.5, h * 0.215, w * 0.7, h * 0.03, '#46d6c0', 0.5);
  },

  'sapphire-vault': (g, w, h) => {
    const r = rng(16450);
    const bgG = g.createLinearGradient(0, 0, 0, h);
    bgG.addColorStop(0, '#040a1c');
    bgG.addColorStop(0.45, '#0a1840');
    bgG.addColorStop(1, '#040a1a');
    g.fillStyle = bgG;
    g.fillRect(0, 0, w, h);
    // the vault door ghosted behind the table: rim rings and bolts
    const cx = w / 2;
    const cy = h * 0.5;
    const R = Math.min(w, h) * 0.78;
    for (const [rr, a, lw] of [[R, 0.22, 7], [R * 0.86, 0.12, 2], [R * 0.62, 0.1, 2]] as const) {
      g.strokeStyle = rgba('#ffd76a', a);
      g.lineWidth = lw;
      g.beginPath();
      g.arc(cx, cy, rr, 0, Math.PI * 2);
      g.stroke();
    }
    for (let i = 0; i < 16; i++) {
      const an = (i / 16) * Math.PI * 2;
      g.fillStyle = rgba('#ffd76a', 0.2);
      g.beginPath();
      g.arc(cx + Math.cos(an) * R * 0.93, cy + Math.sin(an) * R * 0.93, 2.6, 0, Math.PI * 2);
      g.fill();
    }
    // brass deposit-box wall at the edges: rows of small frames, brighter toward the outer edge
    const bw = Math.max(16, w / 14);
    const bh = bw * 0.7;
    for (let y = 8; y < h - bh; y += bh + 4) {
      for (const side of [0, 1]) {
        for (let k = 0; k < 2; k++) {
          const x = side ? w - 6 - (k + 1) * (bw + 4) : 6 + k * (bw + 4);
          const a = (k === 0 ? 0.3 : 0.12) * (0.7 + r() * 0.5);
          g.strokeStyle = rgba('#e0b858', a);
          g.lineWidth = 1;
          g.strokeRect(x, y, bw, bh);
          g.fillStyle = rgba('#e0b858', a * 1.4);
          g.fillRect(x + bw / 2 - 1.5, y + bh / 2 - 1.5, 3, 3);
        }
      }
    }
    // cove lighting: sapphire strips top and bottom, and one warm lamp over the table
    for (const y of [0, h]) {
      const cg = g.createLinearGradient(0, y, 0, y ? h - h * 0.12 : h * 0.12);
      cg.addColorStop(0, rgba('#5a9aff', 0.55));
      cg.addColorStop(1, rgba('#5a9aff', 0));
      g.fillStyle = cg;
      g.fillRect(0, y ? h * 0.88 : 0, w, h * 0.12);
    }
    glow(g, w / 2, h * 0.08, w * 0.5, h * 0.16, '#ffd76a', 0.34);
    glow(g, w / 2, h * 0.5, w * 0.8, h * 0.55, '#2a5ad0', 0.16);
  },

  'caldera-lounge': (g, w, h) => {
    const r = rng(18325);
    const bgG = g.createLinearGradient(0, 0, 0, h);
    bgG.addColorStop(0, '#0a0504');
    bgG.addColorStop(0.55, '#160a07');
    bgG.addColorStop(1, '#2a0f08');
    g.fillStyle = bgG;
    g.fillRect(0, 0, w, h);
    // basalt columns: a faint hex lattice, strongest at the top
    const hs = Math.max(16, w / 11);
    g.lineWidth = 1;
    for (let row = 0; row * hs * 0.86 < h; row++) {
      for (let col = -1; col * hs < w + hs; col++) {
        const x = col * hs + (row % 2 ? hs / 2 : 0);
        const y = row * hs * 0.86;
        g.strokeStyle = `rgba(255,255,255,${0.05 * Math.max(0.15, 1 - y / h)})`;
        g.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k + Math.PI / 6;
          const px = x + Math.cos(a) * hs * 0.5;
          const py = y + Math.sin(a) * hs * 0.5;
          k ? g.lineTo(px, py) : g.moveTo(px, py);
        }
        g.closePath();
        g.stroke();
      }
    }
    // lava light climbing from the floor, and glowing veins in the stone
    glow(g, w / 2, h * 1.02, w * 0.85, h * 0.42, '#ff6a3a', 0.55);
    glow(g, w * 0.1, h * 0.9, w * 0.4, h * 0.3, '#ff4a1a', 0.3);
    glow(g, w * 0.92, h * 0.86, w * 0.4, h * 0.3, '#ff4a1a', 0.26);
    for (let v = 0; v < 7; v++) {
      let x = r() * w;
      let y = h * (0.62 + r() * 0.42);
      const pts: [number, number][] = [[x, y]];
      for (let k = 0; k < 7; k++) {
        x += (r() - 0.5) * w * 0.22;
        y -= r() * h * 0.05;
        pts.push([x, y]);
      }
      const trace = () => {
        g.beginPath();
        pts.forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py)));
      };
      g.lineJoin = 'round';
      g.shadowColor = rgba('#ff6a3a', 0.9);
      g.shadowBlur = 8;
      g.strokeStyle = rgba('#ff6a3a', 0.55);
      g.lineWidth = 2.2;
      trace();
      g.stroke();
      g.shadowBlur = 0;
      g.strokeStyle = rgba('#ffd9a0', 0.7);
      g.lineWidth = 0.9;
      trace();
      g.stroke();
    }
    // a dark rim at the very top and sides keeps the HUD readable
    const tg = g.createLinearGradient(0, 0, 0, h * 0.18);
    tg.addColorStop(0, 'rgba(4,2,2,0.8)');
    tg.addColorStop(1, 'rgba(4,2,2,0)');
    g.fillStyle = tg;
    g.fillRect(0, 0, w, h * 0.18);
  },

  'pinnacle-hall': (g, w, h) => {
    const r = rng(20300);
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#161226');
    sky.addColorStop(0.42, '#33264f');
    sky.addColorStop(0.7, '#7a4a62');
    sky.addColorStop(0.88, '#d98f56');
    sky.addColorStop(1, '#1a1624');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    // the last of the sun, low and wide, and a few bands of cloud lit from below
    glow(g, w / 2, h * 0.9, w * 0.8, h * 0.34, '#f4d27a', 0.62);
    glow(g, w / 2, h * 0.9, w * 0.3, h * 0.1, '#fff0c0', 0.8);
    for (let k = 0; k < 9; k++) {
      const cy = h * (0.5 + r() * 0.36);
      const cx = r() * w;
      glow(g, cx, cy, w * (0.25 + r() * 0.3), h * 0.025, k % 2 ? '#ffb88a' : '#e8a0b0', 0.2 + r() * 0.16);
    }
    // the glass roof: gold ribs fanning from a point above the table
    g.strokeStyle = rgba('#f4d27a', 0.16);
    g.lineWidth = 1.2;
    for (let k = -5; k <= 5; k++) {
      g.beginPath();
      g.moveTo(w / 2, -h * 0.1);
      g.lineTo(w / 2 + k * w * 0.2, h * 0.34);
      g.stroke();
    }
    for (const t of [0.12, 0.22, 0.32]) {
      g.beginPath();
      g.ellipse(w / 2, -h * 0.1, w * t * 2.6, h * t * 1.2, 0, 0, Math.PI);
      g.stroke();
    }
    // distant towers with lit windows against the glow, then the marble floor
    g.save();
    g.translate(0, h * 0.04);
    skyline(g, w, h * 0.96, r, '#130c1e', 0.055, 0.14, ['#ffe08a', '#fff0c0', '#ffb88a'], 0.95);
    g.restore();
    const fg = g.createLinearGradient(0, h * 0.94, 0, h);
    fg.addColorStop(0, 'rgba(26,22,36,0)');
    fg.addColorStop(1, 'rgba(26,22,36,0.55)');
    g.fillStyle = fg;
    g.fillRect(0, h * 0.94, w, h * 0.06);
    const tg = g.createLinearGradient(0, 0, 0, h * 0.14);
    tg.addColorStop(0, 'rgba(10,8,18,0.7)');
    tg.addColorStop(1, 'rgba(10,8,18,0)');
    g.fillStyle = tg;
    g.fillRect(0, 0, w, h * 0.14);
  },
};

/** V22: capped (two orientations of a few rooms); an evicted backdrop is baked again when a room needs it */
const URLS = new BlobCache(12);
/** bakes in flight, so two callers for the same room share one bake (the loser's blob was never freed) */
const BAKING = new Map<string, Promise<string>>();
/** the baked backdrop for a room and orientation as a short, cached URL ('' when canvas is unavailable) */
export function bakedBackdrop(id: string, portrait: boolean): string {
  const key = `${id}|${portrait ? 'p' : 'l'}`;
  const hit = URLS.get(key);
  if (hit !== undefined) return hit;
  let url = '';
  try {
    const bake = BAKE[id];
    const cv = document.createElement('canvas');
    cv.width = portrait ? 360 : 640;
    cv.height = portrait ? 640 : 360;
    const g = cv.getContext('2d');
    if (bake && g) {
      bake(g, cv.width, cv.height);
      const data = cv.toDataURL('image/webp', 0.86);
      url = toBlobUrl(data);
    }
  } catch {
    url = '';
  }
  URLS.set(key, url);
  return url;
}

/**
 * The same backdrop, drawn now but encoded off the main thread (toBlob): the synchronous toDataURL of two 360x640 /
 * 640x360 WebP images was a 250 ms stall (at 4x CPU) on the first frames of every new-venue match.
 */
function bakedBackdropAsync(id: string, portrait: boolean): Promise<string> {
  const key = `${id}|${portrait ? 'p' : 'l'}`;
  const hit = URLS.get(key);
  if (hit !== undefined) return Promise.resolve(hit);
  const busy = BAKING.get(key);
  if (busy) return busy;
  const p = new Promise<string>((resolve) => {
    const fail = (): void => {
      URLS.set(key, '');
      resolve('');
    };
    try {
      const bake = BAKE[id];
      const cv = document.createElement('canvas');
      cv.width = portrait ? 360 : 640;
      cv.height = portrait ? 640 : 360;
      const g = cv.getContext('2d');
      if (!bake || !g || typeof cv.toBlob !== 'function' || typeof URL?.createObjectURL !== 'function') return fail();
      bake(g, cv.width, cv.height);
      cv.toBlob((b) => {
        // a synchronous bake for the same room may have landed meanwhile: keep that one, free this one
        const had = URLS.get(key);
        if (had !== undefined) return resolve(had);
        const u = b ? URL.createObjectURL(b) : '';
        URLS.set(key, u);
        resolve(u);
      }, 'image/webp', 0.86);
    } catch {
      fail();
    }
  }).finally(() => BAKING.delete(key));
  BAKING.set(key, p);
  return p;
}

/** fill a room's empty backdrop layers: the orientation on screen first, the other one a moment later */
function fillBackdrops(match: HTMLElement, id: string): void {
  const order: boolean[] = match.classList.contains('landscape') ? [false, true] : [true, false];
  order.forEach((portrait, i) => {
    setTimeout(() => {
      void bakedBackdropAsync(id, portrait).then((u) => {
        const el = match.querySelector<HTMLElement>(`.vfx .vf-bg.${portrait ? 'p' : 'l'}`);
        if (!el || !u || match.dataset.venue !== id) return;
        el.style.backgroundImage = `url('${u}')`;
        el.removeAttribute('data-pending');
      });
    }, i === 0 ? 60 : 1500);
  });
}

// ---------------------------------------------------------------- animated pieces (compositor only)
const pct = (n: number) => `${n.toFixed(1)}%`;

/** deterministic spread of n values in [lo, hi) */
function spread(n: number, lo: number, hi: number, seed: number): number[] {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => lo + ((i + r() * 0.8) / n) * (hi - lo));
}

export function ambientPieces(id: string): string {
  const r = rng(id.length * 977);
  let out = '';
  if (id === 'monorail-lounge') {
    // light streaks of passing windows and platform lamps: long thin gradients crossing the screen
    const ys = [6, 13, 21, 33, 50, 64, 76, 84, 92];
    ys.forEach((y, i) => {
      const w = 36 + r() * 40;
      const d = 3.4 + r() * 3.6;
      out += `<i class="vf-streak c${i % 3}" style="--y:${pct(y)};--w:${w.toFixed(0)}vw;--d:${d.toFixed(2)}s;--dl:${(-r() * d).toFixed(2)}s;--h:${i % 4 === 0 ? 3 : 2}px"></i>`;
    });
  } else if (id === 'sapphire-vault') {
    const xs = spread(7, 6, 94, 3);
    const ys = [12, 78, 30, 88, 55, 20, 66];
    xs.forEach((x, i) => {
      const d = 4 + r() * 4;
      out += `<i class="vf-glint" style="--x:${pct(x)};--y:${pct(ys[i])};--s:${(10 + r() * 10).toFixed(0)}px;--d:${d.toFixed(2)}s;--dl:${(-r() * d).toFixed(2)}s"></i>`;
    });
    out += '<i class="vf-sweep"></i>';
  } else if (id === 'caldera-lounge') {
    out += '<i class="vf-heat"></i>';
    const xs = spread(14, 4, 96, 5);
    xs.forEach((x, i) => {
      const d = 6 + r() * 7;
      out += `<i class="vf-ember e${i % 3}" style="--x:${pct(x)};--s:${(2 + r() * 2.6).toFixed(1)}px;--d:${d.toFixed(2)}s;--dl:${(-r() * d).toFixed(2)}s;--dx:${((r() - 0.5) * 60).toFixed(0)}px"></i>`;
    });
  } else if (id === 'pinnacle-hall') {
    // lit windows twinkle on the skyline (bottom band, always over a building), cloud drifts across the sunset
    const xs = spread(10, 4, 96, 11);
    xs.forEach((x, i) => {
      const d = 2.8 + r() * 3.4;
      out += `<i class="vf-win" style="--x:${pct(x)};--b:${(1.2 + r() * 3).toFixed(1)}%;--d:${d.toFixed(2)}s;--dl:${(-r() * d).toFixed(2)}s;--c:${i % 2 ? '#fff0c0' : '#ffd27a'}"></i>`;
    });
    out += '<i class="vf-cloud" style="--y:58%;--d:90s;--dl:-30s"></i><i class="vf-cloud b" style="--y:70%;--d:120s;--dl:-80s"></i><i class="vf-sun"></i>';
  }
  return out;
}

/** build the ambience layer markup for a room (exported for tests); `lazy` leaves the backdrops empty for fillBackdrops */
export function ambienceHtml(id: string, still: boolean, lazy = false): string {
  const p = lazy ? '' : bakedBackdrop(id, true);
  const l = lazy ? '' : bakedBackdrop(id, false);
  const sty = (u: string) => (u ? ` style="background-image:url('${u}')"` : lazy ? ' data-pending="1"' : '');
  return `<div class="vfx vf-${id.split('-')[0]}${still ? ' vf-still' : ''}" aria-hidden="true"><i class="vf-bg p"${sty(p)}></i><i class="vf-bg l"${sty(l)}></i>${ambientPieces(id)}</div>`;
}

interface MatchCtl {
  scene?: { setVenue?(id: string): void };
  live?: { venueId?: string } | null;
}

registerHook('match-start', (p: { live?: { venueId?: string } | null; app: PluginHost }) => {
  const id = p.live?.venueId ?? '';
  const ctl = p.app.ctl as MatchCtl | null;
  const match = p.app.root.querySelector<HTMLElement>('.match');
  if (!match || !isNewVenue(id)) return;
  ctl?.scene?.setVenue?.(id);
  match.querySelector('.vfx')?.remove();
  // an already baked room shows at once; a new one is drawn and encoded in later tasks, so the first frames stay light
  const cached = URLS.get(`${id}|p`) !== undefined && URLS.get(`${id}|l`) !== undefined;
  match.insertAdjacentHTML('afterbegin', ambienceHtml(id, p.app.reducedMotion(), !cached));
  match.dataset.venue = id;
  if (!cached) fillBackdrops(match, id);
});
