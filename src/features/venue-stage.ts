/**
 * V15 venue stage: during a match the table sits inside the room it was won in.
 *  - a full-bleed backdrop of the venue's own painted art, composed once on a small canvas (portrait and landscape):
 *    the bright upper half of the room at the top edge, its reflection in a polished floor at the bottom, and a
 *    dark, room-tinted middle behind the table so the felt stays the hero.
 *  - a few slow accents (dust, neon, rain, fireflies, sparks, string lights, light beams, stars) that move with
 *    transform and opacity only.
 *  - the lit table itself is baked by the renderer (src/render/venue-light.ts) from the same theme record.
 * The four World Tour rooms past the Grand Arena keep their V13 code-drawn backdrops (venue-fx.ts); every other room
 * gets this stage. Nothing here runs per frame, and nothing reads or changes the save or the gameplay.
 */
import { registerHook, type PluginHost } from '../ui/plugins';
import { art } from '../art';
import { venue } from '../game/data';
import { venueTheme, type Accent, type VenueTheme } from '../render/venue-theme';
import { isNewVenue } from './venue-art';
import './venue-stage.css';

const rgba = (hex: string, a: number): string => {
  const v = parseInt(hex.slice(1), 16);
  return `rgba(${v >> 16},${(v >> 8) & 255},${v & 255},${a})`;
};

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
const hash = (t: string): number => {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return h >>> 0;
};

// ---------------------------------------------------------------- the room backdrop
const IMGS = new Map<string, Promise<HTMLImageElement | null>>();
function loadArt(name: string): Promise<HTMLImageElement | null> {
  let p = IMGS.get(name);
  if (!p) {
    p = new Promise((resolve) => {
      const u = art(name);
      if (!u) return resolve(null);
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = u;
    });
    IMGS.set(name, p);
  }
  return p;
}

const ROOMS = new Map<string, HTMLCanvasElement>();

/** compose a room onto a canvas; the table covers the middle, so the work is in the top and bottom bands and the sides */
function composeRoom(im: HTMLImageElement, th: VenueTheme, portrait: boolean): HTMLCanvasElement {
  const w = portrait ? 360 : 640;
  const h = portrait ? 640 : 360;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = th.shade;
  g.fillRect(0, 0, w, h);
  g.imageSmoothingQuality = 'high';
  const ar = im.naturalWidth / im.naturalHeight;
  if (portrait) {
    // the room's upper two thirds across the top, mirrored across the bottom as a floor reflection
    const dw = w * 1.4;
    const dh = dw / ar;
    const dx = (w - dw) / 2;
    g.save();
    g.globalAlpha = 0.7;
    g.translate(0, h);
    g.scale(1, -1);
    g.drawImage(im, dx, -dh * 0.1, dw, dh);
    g.restore();
    g.drawImage(im, dx, -dh * 0.08, dw, dh);
  } else {
    // cover-fit, framed a little high so lamps and windows stay in
    const dw = Math.max(w, h * ar);
    const dh = dw / ar;
    g.drawImage(im, (w - dw) / 2, -(dh - h) * 0.3, dw, dh);
  }
  // darkening: bright at the edges, deep behind the table; the top and bottom edges stay legible under the HUD
  const v = g.createLinearGradient(0, 0, 0, h);
  if (portrait) {
    v.addColorStop(0, 'rgba(6,4,14,0.34)');
    v.addColorStop(0.1, 'rgba(6,4,14,0.12)');
    v.addColorStop(0.3, 'rgba(6,4,14,0.55)');
    v.addColorStop(0.5, 'rgba(6,4,14,0.78)');
    v.addColorStop(0.72, 'rgba(6,4,14,0.55)');
    v.addColorStop(0.92, 'rgba(6,4,14,0.2)');
    v.addColorStop(1, 'rgba(6,4,14,0.42)');
  } else {
    v.addColorStop(0, 'rgba(6,4,14,0.22)');
    v.addColorStop(0.18, 'rgba(6,4,14,0.4)');
    v.addColorStop(0.5, 'rgba(6,4,14,0.62)');
    v.addColorStop(1, 'rgba(6,4,14,0.45)');
  }
  g.fillStyle = v;
  g.fillRect(0, 0, w, h);
  if (!portrait) {
    const rg = g.createRadialGradient(w * 0.46, h * 0.52, h * 0.2, w * 0.46, h * 0.52, w * 0.62);
    rg.addColorStop(0, 'rgba(6,4,14,0.55)');
    rg.addColorStop(1, 'rgba(6,4,14,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, w, h);
  }
  // the side walls keep a thread of the room's colour
  for (const x of [0, w]) {
    const sg = g.createLinearGradient(x, 0, x ? w * 0.84 : w * 0.16, 0);
    sg.addColorStop(0, rgba(th.glow, 0.22));
    sg.addColorStop(1, rgba(th.glow, 0));
    g.fillStyle = sg;
    g.fillRect(0, 0, w, h);
  }
  // the room's light blooms on the top edge
  g.globalCompositeOperation = 'screen';
  const bl = g.createRadialGradient(w * 0.5, -h * 0.02, 0, w * 0.5, -h * 0.02, w * 0.8);
  bl.addColorStop(0, rgba(th.lamp, 0.2));
  bl.addColorStop(1, rgba(th.lamp, 0));
  g.fillStyle = bl;
  g.fillRect(0, 0, w, h);
  return c;
}

const key = (id: string, portrait: boolean): string => `${id}|${portrait ? 'p' : 'l'}`;

async function roomFor(id: string, portrait: boolean, th: VenueTheme): Promise<HTMLCanvasElement | null> {
  const k = key(id, portrait);
  const hit = ROOMS.get(k);
  if (hit) return hit;
  const im = await loadArt(venue(id).art);
  if (!im) return null;
  const c = composeRoom(im, th, portrait);
  ROOMS.set(k, c);
  return c;
}

// ---------------------------------------------------------------- slow accents (compositor only)
const pct = (n: number): string => `${n.toFixed(1)}%`;

/** edge-weighted position: most pieces sit in the top and bottom bands and the side gutters, where the room shows */
function edgeY(r: () => number): number {
  const u = r();
  return u < 0.4 ? r() * 14 : u < 0.7 ? 86 + r() * 14 : r() * 100;
}

export function accentHtml(kind: Accent, th: VenueTheme, id: string): string {
  const r = rng(hash(id));
  let out = '';
  const dur = (lo: number, hi: number) => lo + r() * (hi - lo);
  if (kind === 'dust' || kind === 'fireflies' || kind === 'sparks') {
    const n = kind === 'dust' ? 9 : 8;
    for (let i = 0; i < n; i++) {
      const d = kind === 'sparks' ? dur(5, 9) : dur(14, 26);
      const col = kind === 'fireflies' ? '#d8ff9a' : kind === 'sparks' ? '#ffb15a' : th.lamp;
      out += `<i class="vs-mote ${kind}" style="--x:${pct(r() * 100)};--y:${pct(edgeY(r))};--s:${(kind === 'dust' ? 2 + r() * 2.4 : 2.4 + r() * 2.4).toFixed(1)}px;--d:${d.toFixed(1)}s;--dl:${(-r() * d).toFixed(1)}s;--dx:${((r() - 0.5) * 36).toFixed(0)}px;--c:${col}"></i>`;
    }
  } else if (kind === 'strings') {
    // a row of lamps hung along the top edge, twinkling
    for (let i = 0; i < 12; i++) {
      const d = dur(2.4, 4.6);
      out += `<i class="vs-bulb" style="--x:${pct(4 + (i / 11) * 92)};--y:${pct(1 + Math.sin(i * 0.9) * 0.6 + (i % 2) * 1.2)};--d:${d.toFixed(1)}s;--dl:${(-r() * d).toFixed(1)}s;--c:${i % 3 === 0 ? th.glow : th.lamp}"></i>`;
    }
  } else if (kind === 'neon') {
    for (const [i, side] of ['l', 'r', 'b'].entries()) {
      const d = dur(5, 8);
      out += `<i class="vs-neon ${side}" style="--c:${i === 1 ? (th.glow2 ?? th.glow) : th.glow};--d:${d.toFixed(1)}s;--dl:${(-r() * d).toFixed(1)}s"></i>`;
    }
  } else if (kind === 'rain') {
    for (let i = 0; i < 14; i++) {
      const d = dur(0.9, 1.7);
      out += `<i class="vs-rain" style="--x:${pct(r() * 104 - 2)};--l:${(14 + r() * 22).toFixed(0)}px;--d:${d.toFixed(2)}s;--dl:${(-r() * d).toFixed(2)}s;--o:${(0.2 + r() * 0.25).toFixed(2)}"></i>`;
    }
  } else if (kind === 'beam') {
    out += `<i class="vs-beam" style="--c:${th.lamp}"></i><i class="vs-beam b" style="--c:${th.glow2 ?? th.glow}"></i>`;
  } else if (kind === 'stars') {
    for (let i = 0; i < 12; i++) {
      const d = dur(2.6, 5.4);
      out += `<i class="vs-star" style="--x:${pct(r() * 100)};--y:${pct(r() < 0.75 ? r() * 13 : 86 + r() * 13)};--s:${(1.6 + r() * 1.8).toFixed(1)}px;--d:${d.toFixed(1)}s;--dl:${(-r() * d).toFixed(1)}s"></i>`;
    }
  }
  return out;
}

export function stageHtml(id: string, still: boolean): string {
  const th = venueTheme(id);
  if (!th) return '';
  const room = isNewVenue(id) ? '' : '<canvas class="vs-room p" data-pending="1"></canvas><canvas class="vs-room l" data-pending="1"></canvas>';
  return `<div class="vstage vs-${th.mat}${still ? ' vs-still' : ''}" aria-hidden="true">${room}${accentHtml(th.accent, th, id)}</div>`;
}

/** paint a baked room into the match's empty canvas for that orientation and fade it in */
function fillRoom(match: HTMLElement, id: string, portrait: boolean, th: VenueTheme): void {
  void roomFor(id, portrait, th).then((src) => {
    const el = match.querySelector<HTMLCanvasElement>(`.vstage .vs-room.${portrait ? 'p' : 'l'}`);
    if (!el || !src || match.dataset.stage !== id) return;
    el.width = src.width;
    el.height = src.height;
    el.getContext('2d')?.drawImage(src, 0, 0);
    el.removeAttribute('data-pending');
  });
}

registerHook('match-start', (p: { live?: { venueId?: string } | null; app: PluginHost }) => {
  const id = p.live?.venueId ?? '';
  const th = venueTheme(id);
  const match = p.app.root.querySelector<HTMLElement>('.match');
  if (!th || !match) return;
  // the table is lit for every room; the rail and cloth bake reads the same theme
  (p.app.ctl as { scene?: { setVenue?(v: string): void } } | null)?.scene?.setVenue?.(id);
  match.querySelector('.vstage')?.remove();
  match.dataset.stage = id;
  match.classList.add(`vs-on`);
  match.insertAdjacentHTML('afterbegin', stageHtml(id, p.app.reducedMotion()));
  if (isNewVenue(id)) return;
  const first = !match.classList.contains('landscape');
  fillRoom(match, id, first, th);
  setTimeout(() => {
    if (match.dataset.stage === id && match.isConnected) fillRoom(match, id, !first, th);
  }, 1200);
});
