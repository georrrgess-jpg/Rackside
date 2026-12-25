/**
 * Shop showcase art (owner: Shop/Catalog): the large previews on the product sheet and the bigger ball art on cards.
 *
 *  - cue: the full cue at width plus three loupes (wrap, inlay, tip and ferrule) cut from the same cue model the match bakes
 *  - ball set: a rack of 15 balls and a hero ball in three poses, painted with the real ball renderer on the player's own cloth
 *  - cloth: a patch of table with the weave blown up, a cushion, a rail and a ball resting on it
 *
 * Everything is painted once into static canvases (a few frames apart, so opening a sheet never stalls a frame);
 * the only motion is CSS transform and opacity on those finished layers (see shop.css).
 */
import { ITEMS, item, type Item } from '../game/data';
import { registerHook } from '../ui/plugins';
import type { SaveData } from '../game/save';
import { drawBallPreview, warmBallPreview } from '../render/balls';
import { weaveTile } from '../render/table';
import { tableLook } from '../render/look';
import { cueSvg, cueInspectSvg } from '../ui/cue';
import { swatch, esc, inputQuiet } from '../ui/screens';
import { BlobCache } from '../ui/blob-cache';
import { menuBusy } from '../ui/fx';

const dprOf = (): number => Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);

function sizeCanvas(cv: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D {
  const d = dprOf();
  cv.width = Math.max(1, Math.round(w * d));
  cv.height = Math.max(1, Math.round(h * d));
  cv.style.width = `${w}px`;
  cv.style.height = `${h}px`;
  const g = cv.getContext('2d')!;
  g.setTransform(d, 0, 0, d, 0, 0);
  return g;
}

/**
 * Run small jobs a frame apart on a time budget (at least one step per frame), and stop if the sheet was closed
 * meanwhile. A job gets the milliseconds left in this frame and returns false when it needs another frame to finish
 * (the big ball bakes are sliced that way, see warmBallPreview).
 */
type Job = (left: number) => boolean | void;
function stagger(alive: () => boolean, jobs: Job[], budgetMs = 6): void {
  let i = 0;
  const step = (): void => {
    if (!alive()) return;
    const t0 = performance.now();
    do {
      try {
        if (jobs[i](Math.max(1, budgetMs - (performance.now() - t0))) === false) break;
      } catch (e) {
        console.warn('[rackside] showcase paint failed', e);
      }
      i++;
    } while (i < jobs.length && performance.now() - t0 < budgetMs);
    if (i < jobs.length) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** a ball preview job: bake in slices, then paint */
const ballJob = (g: CanvasRenderingContext2D, it: Item | null, n: number, x: number, y: number, r: number, pose: { x?: number; y?: number; z?: number } | undefined, opts: { felt?: string; shadow?: boolean }, afterPaint?: () => void): Job => (left) => {
  if (!warmBallPreview(it, n, r, dprOf(), opts, left)) return false;
  afterPaint?.();
  drawBallPreview(g, it, n, x, y, r, pose, opts);
};

// ---------------------------------------------------------------- markup

const LOUPES: { region: 'grip' | 'inlay' | 'tip'; label: string }[] = [
  { region: 'grip', label: 'Wrap' },
  { region: 'inlay', label: 'Inlay' },
  { region: 'tip', label: 'Tip' },
];

/**
 * A close-up of one part of a cue as a cached image (built once per cue and part, like the locker's cue art), so a
 * grid of 60 cue cards carries short URLs instead of 14 KB of inline SVG each. The image is cropped to fill its box.
 */
const LOUPE_URL = new BlobCache(96);
/**
 * key -> baked bitmap URL (an SVG image is rasterised on the main thread every time it scrolls into view; a bitmap
 * decodes off-thread). V22: capped; the SVG a bitmap replaces is freed.
 */
const LOUPE_BMP = new BlobCache(240);
const loupeQueue: { key: string; it: Item; region: 'grip' | 'inlay' | 'tip' }[] = [];
const loupeQueued = new Set<string>();
let loupeTimer = 0;
let loupeActive = 0;
let seen = new Map<string, number>();
let seenAt = -1e9;

function pumpLoupes(): void {
  loupeTimer = 0;
  if (loupeActive >= 3) return;
  // what is on screen now, by key: one query, not one per queued loupe
  const vh = window.innerHeight || 800;
  const now = performance.now();
  // (measured at most every 300 ms: three jobs finishing together must not re-measure 200 images each)
  if (now - seenAt > 300) {
    seenAt = now;
    seen = new Map<string, number>();
    for (const el of document.querySelectorAll<HTMLImageElement>('img[data-lk]')) {
      const key = el.dataset.lk ?? '';
      const r = el.getBoundingClientRect();
      const d = r.width > 0 ? (r.bottom < 0 ? -r.bottom + vh : Math.max(0, r.top)) : 1e6;
      if (d < (seen.get(key) ?? Infinity)) seen.set(key, d);
    }
  }
  // drop what no screen shows any more (it is queued again when a card asks for it)
  for (let i = loupeQueue.length - 1; i >= 0; i--) {
    if (!seen.has(loupeQueue[i].key)) {
      loupeQueued.delete(loupeQueue[i].key);
      loupeQueue.splice(i, 1);
    }
  }
  if (!loupeQueue.length) return;
  // never while a finger is scrolling or a sheet is opening: the bake waits for a still moment.
  // But a loupe on screen is never left empty meanwhile: it shows its SVG straight away (the bitmap replaces it later)
  // V26: nor while a screen swap is still settling (menuBusy): the decode, raster and encode stacked onto the slide
  if (!inputQuiet(350) || menuBusy() || document.querySelector('[data-sheet="shop"][data-item]')) {
    for (const el of document.querySelectorAll<HTMLImageElement>('img[data-lk]:not([src])')) {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.bottom < -vh * 0.25 || r.top > vh * 1.25) continue;
      const j = loupeQueue.find((q) => q.key === el.dataset.lk);
      const u = j ? loupeSvgUrl(j.it, j.region) : '';
      if (u) el.src = u;
    }
    loupeTimer = window.setTimeout(pumpLoupes, 120);
    return;
  }
  // the one nearest the top of the screen first, and only what is on or close to the screen
  let pick = 0;
  let best = Infinity;
  loupeQueue.forEach((j, i) => {
    const d = seen.get(j.key) ?? 1e6;
    if (d < best) {
      best = d;
      pick = i;
    }
  });
  if (best > vh * 1.5) {
    loupeTimer = window.setTimeout(pumpLoupes, 400);
    return;
  }
  const job = loupeQueue.splice(pick, 1)[0];
  loupeActive++;
  const done = (): void => {
    loupeActive--;
    loupeQueued.delete(job.key);
    if (loupeQueue.length && !loupeTimer) loupeTimer = window.setTimeout(pumpLoupes, 0);
  };
  // three at a time: the decode and the encode run mostly off the main thread
  if (loupeActive < 3 && loupeQueue.length && !loupeTimer) loupeTimer = window.setTimeout(pumpLoupes, 0);
  // if the bake fails the SVG itself is shown
  const showSvg = (): void => {
    const u = loupeSvgUrl(job.it, job.region);
    if (u) for (const el of document.querySelectorAll<HTMLImageElement>('img[data-lk]')) if (el.dataset.lk === job.key) el.src = u;
  };
  const im = new Image();
  im.src = loupeSvgUrl(job.it, job.region);
  im.decode().then(
    () => {
      try {
        const aw = im.naturalWidth || 100;
        const ah = im.naturalHeight || 100;
        const k = Math.min(192 / Math.min(aw, ah), 640 / Math.max(aw, ah));
        const c = document.createElement('canvas');
        c.width = Math.max(8, Math.round(aw * k));
        c.height = Math.max(8, Math.round(ah * k));
        c.getContext('2d')?.drawImage(im, 0, 0, c.width, c.height);
        c.toBlob((blob) => {
          if (!blob) {
            showSvg();
            done();
            return;
          }
          const u = URL.createObjectURL(blob);
          // decoded before any card switches to it, so a loupe showing its SVG never flashes empty
          const pre = new Image();
          pre.src = u;
          void pre
            .decode()
            .catch(() => undefined)
            .then(() => {
              LOUPE_BMP.set(job.key, u);
              for (const el of document.querySelectorAll<HTMLImageElement>('img[data-lk]')) if (el.dataset.lk === job.key) el.src = u;
              // the SVG is no longer needed (freed once nothing shows it)
              LOUPE_URL.delete(job.key);
              done();
            });
        }, 'image/webp', 0.9);
      } catch {
        showSvg();
        done();
      }
    },
    () => {
      showSvg();
      done();
    },
  );
}

function queueLoupe(key: string, it: Item, region: 'grip' | 'inlay' | 'tip'): void {
  if (loupeQueued.has(key) || typeof document === 'undefined' || typeof window === 'undefined') return;
  loupeQueued.add(key);
  loupeQueue.push({ key, it, region });
  seenAt = -1e9;
  // after the screen has painted, and never ahead of the first frame
  if (!loupeTimer) loupeTimer = window.setTimeout(pumpLoupes, 120);
}

/** the SVG of a loupe as a blob URL ('' when blobs are unavailable), built once */
function loupeSvgUrl(it: Item, region: 'grip' | 'inlay' | 'tip'): string {
  const key = `${it.id}|${region}`;
  let u = LOUPE_URL.get(key);
  if (u === undefined) {
    u = '';
    try {
      if (typeof Blob !== 'undefined' && typeof URL?.createObjectURL === 'function') {
        // a fixed pixel size so the image has an intrinsic shape (an SVG with only a viewBox has none)
        const svg = cueInspectSvg(it, region, '');
        const vb = /viewBox="([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)"/.exec(svg);
        const vw = vb ? Number(vb[3]) : 100;
        const vh = vb ? Number(vb[4]) : 30;
        const k = 192 / Math.min(vw, vh);
        u = URL.createObjectURL(new Blob([svg.replace('<svg ', `<svg width="${Math.round(vw * k)}" height="${Math.round(vh * k)}" `)], { type: 'image/svg+xml' }));
      }
    } catch {
      u = '';
    }
    LOUPE_URL.set(key, u);
  }
  return u;
}

/**
 * A loupe (a close-up of one part of a cue). Card loupes (cls 'cue-zoom', dozens per tab) start empty and are filled
 * with a bitmap baked in the background for the cards on screen, so opening a tab never builds 60 SVGs and scrolling
 * never rasterises them; product-sheet loupes (a handful) show their SVG straight away.
 */
export function cueLoupe(it: Item, region: 'grip' | 'inlay' | 'tip', cls = 'cue-zoom'): string {
  const key = `${it.id}|${region}`;
  const bmp = LOUPE_BMP.get(key);
  if (bmp) return `<img class="${cls}" src="${bmp}" alt="" aria-hidden="true" decoding="async" draggable="false">`;
  if (cls === 'cue-zoom' && typeof document !== 'undefined' && typeof window !== 'undefined' && typeof URL?.createObjectURL === 'function') {
    queueLoupe(key, it, region);
    // V22: an SVG already built (shown while scrolling) goes straight in; only an unbuilt one waits for the pump
    const svg = LOUPE_URL.get(key);
    return `<img class="${cls}" data-lk="${key}"${svg ? ` src="${svg}"` : ''} alt="" aria-hidden="true" decoding="async" draggable="false">`;
  }
  const u = loupeSvgUrl(it, region);
  if (!u) return cueInspectSvg(it, region, cls).replace('xMidYMid meet', 'xMidYMid slice');
  return `<img class="${cls}" src="${u}" alt="" aria-hidden="true" decoding="async" draggable="false">`;
}

/**
 * V28: the close-up's frame for the sheet's first frame: the same boxes as showcaseHtml (so nothing moves when the
 * art arrives) with no art, no loops and no shimmer. openSheet swaps the real close-up in after that frame.
 */
export function showcaseSkeleton(it: Item, accent: string): string {
  const st = `style="--ac:${accent}"`;
  if (it.slot === 'cue') {
    const loupes = LOUPES.map((l) => `<figure class="sp-loupe l-${l.region}"><span></span><figcaption>${l.label}</figcaption></figure>`).join('');
    return `<div class="sp-show sp-show-cue sp-ph" ${st} aria-hidden="true"><div class="sp-cue-main"><i class="sp-ph-cue"></i></div><div class="sp-loupes">${loupes}</div></div>`;
  }
  if (it.slot === 'balls') return `<div class="sp-show sp-show-balls sp-ph" ${st} aria-hidden="true"><div class="sp-hero-ball"></div></div>`;
  if (it.slot === 'felt') return `<div class="sp-show sp-show-felt sp-ph" ${st} aria-hidden="true"></div>`;
  return `<div class="sp-show sp-show-other s-${it.slot} sp-ph" ${st} aria-hidden="true"></div>`;
}

/** the close-up panel of a product sheet, by slot (painted by paintShowcase) */
export function showcaseHtml(it: Item, accent: string): string {
  const st = `style="--ac:${accent}"`;
  const fx = `<i class="sp-spot" aria-hidden="true"></i><i class="sp-sheen" aria-hidden="true"></i><i class="sp-spark" aria-hidden="true"></i>`;
  if (it.slot === 'cue') {
    const loupes = LOUPES.map((l) => `<figure class="sp-loupe l-${l.region}"><span>${cueLoupe(it, l.region, 'cue-loupe')}</span><figcaption>${l.label}</figcaption></figure>`).join('');
    return `<div class="sp-show sp-show-cue" ${st} role="img" aria-label="${esc(it.name)} close-up: full cue, wrap, inlay and tip">${fx}<div class="sp-cue-main"><span class="sp-sway">${cueSvg(it, 'cue-art')}</span></div><div class="sp-loupes">${loupes}</div></div>`;
  }
  if (it.slot === 'balls') {
    return `<div class="sp-show sp-show-balls" ${st} role="img" aria-label="${esc(it.name)}: a full rack and a close-up ball">${fx}<div class="sp-hero-ball"><canvas class="sp-hb" data-pose="0"></canvas><canvas class="sp-hb" data-pose="1"></canvas><canvas class="sp-hb" data-pose="2"></canvas></div><canvas class="sp-rack"></canvas></div>`;
  }
  if (it.slot === 'felt') {
    return `<div class="sp-show sp-show-felt" ${st} role="img" aria-label="${esc(it.name)} cloth close-up with a ball on it"><canvas class="sp-patch"></canvas>${fx}</div>`;
  }
  return `<div class="sp-show sp-show-other s-${it.slot}" ${st}>${fx}<span class="sp-ico s-${it.slot}">${swatch(it)}</span></div>`;
}

/** a ball-set card's art: three big balls (1, 10, 8) on a transparent canvas, painted by paintCardBalls */
export function cardBallsHtml(it: Item): string {
  return `<span class="sp-ico s-balls"><span class="ball-art" role="img" aria-label="${esc(it.name)} ball set: 1, 10 and 8"><canvas class="sp-ball-cv" data-set="${esc(it.id)}" aria-hidden="true"></canvas></span></span>`;
}

// ---------------------------------------------------------------- ball cards (painted lazily, cached per set)

const CARD_W = 150;
const CARD_H = 48;
const CARD_BALLS = [1, 10, 8];
const cardDone = new Map<string, HTMLCanvasElement>();
let cardQueue: CardJob[] = [];
let cardRaf = 0;

function cardCtx(cv: HTMLCanvasElement): CanvasRenderingContext2D {
  const d = dprOf();
  if (cv.width !== CARD_W * d || cv.height !== CARD_H * d) {
    cv.width = CARD_W * d;
    cv.height = CARD_H * d;
  }
  const g = cv.getContext('2d')!;
  g.setTransform(d, 0, 0, d, 0, 0);
  return g;
}

/** is a card canvas on or near the screen? Off-screen cards wait, so opening a long tab never bakes 36 sets at once */
function near(cv: HTMLCanvasElement | null): boolean {
  if (!cv) return false;
  const r = cv.getBoundingClientRect();
  const vh = window.innerHeight || 800;
  return r.bottom > -vh * 1 && r.top < vh * 3 && (r.width > 0 || r.height > 0);
}

/** cv is null for a set baked ahead of its card (Home idle): the card adopts the job when it appears */
type CardJob = { cv: HTMLCanvasElement | null; set: string; k: number; off: HTMLCanvasElement };
/** bake (a slice of) one card; true once its three balls are painted */
function stepCard(job: CardJob, budget: number): boolean {
  // the bake is sliced (a new set's painter and cube maps are the cost), the paint is one drawImage
  if (!warmBallPreview(item(job.set) ?? null, CARD_BALLS[job.k], 21, dprOf(), { shadow: false }, budget)) return false;
  const g = cardCtx(job.off);
  if (job.k === 0) g.clearRect(0, 0, CARD_W, CARD_H);
  drawBallPreview(g, item(job.set) ?? null, CARD_BALLS[job.k], 25 + job.k * 50, CARD_H / 2, 21, undefined, { shadow: false });
  job.k++;
  // the card is revealed once, with all three balls (a card with one ball painted reads as a broken half item)
  if (job.k >= CARD_BALLS.length) {
    cardDone.set(job.set, job.off);
    cardQueue.splice(cardQueue.indexOf(job), 1);
    if (job.cv?.isConnected) {
      delete job.cv.dataset.ph;
      job.cv.dataset.painted = job.set;
      const t = cardCtx(job.cv);
      t.clearRect(0, 0, CARD_W, CARD_H);
      t.drawImage(job.off, 0, 0, CARD_W, CARD_H);
    }
    return true;
  }
  return false;
}

let cardIdle = 0;
function pumpCards(): void {
  cardRaf = 0;
  cardQueue = cardQueue.filter((j) => !j.cv || j.cv.isConnected);
  if (!cardQueue.length) return;
  // the ball in progress first, then whichever waiting card is closest to the screen
  // (the card nearest the screen first, so a scroll never outruns the bake)
  const vh = window.innerHeight || 800;
  const dist = (j: { cv: HTMLCanvasElement | null }): number => {
    if (!j.cv) return Infinity;
    const r = j.cv.getBoundingClientRect();
    return r.bottom < 0 ? -r.bottom + vh : Math.max(0, r.top);
  };
  const t0 = performance.now();
  // V22: several balls a frame when they are quick (a cached painter), still one slice at a time when not
  for (let guard = 0; guard < 6 && performance.now() - t0 < 7; guard++) {
    const job = cardQueue.find((j) => j.k > 0 && near(j.cv)) ?? cardQueue.filter((j) => near(j.cv)).sort((a, b) => dist(a) - dist(b))[0];
    if (!job) break;
    stepCard(job, Math.max(1, 7 - (performance.now() - t0)));
  }
  // V22: the rest of the tab is baked ahead of a fast fling in idle time (alongside the near cards)
  if (cardQueue.length && !cardIdle) idleCards();
  if (cardQueue.some((j) => near(j.cv))) {
    cardRaf = requestAnimationFrame(pumpCards);
    return;
  }
  // nothing near: look again shortly (the player may scroll)
  if (cardQueue.length) cardRaf = window.setTimeout(pumpCards, 100) as unknown as number;
}

/** ahead-of-time card bakes in idle periods (a fling can outrun a bake that only starts once a card is near) */
function idleCards(): void {
  const ric = (window as unknown as { requestIdleCallback?: (cb: (d: { timeRemaining(): number; didTimeout: boolean }) => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (!ric) return;
  cardIdle = ric(
    (d) => {
      cardIdle = 0;
      cardQueue = cardQueue.filter((j) => !j.cv || j.cv.isConnected);
      if (!cardQueue.length) return;
      // only the time the browser says is spare in this frame (a scroll keeps its budget), the card in progress first
      // and then in list order (the list is laid out top to bottom, so that is nearest the top first)
      // V22.1: always one small slice (a busy Home leaves no spare time, so the callback only ever fires on its timeout)
      const t0 = performance.now();
      let first = true;
      while (cardQueue.length && (first || d.timeRemaining() > 3) && performance.now() - t0 < 12) {
        first = false;
        // a card on screen first, then the ball in progress, then list order
        const job = cardQueue.find((j) => j.cv && near(j.cv) && r0(j.cv)) ?? cardQueue.find((j) => j.k > 0) ?? cardQueue[0];
        stepCard(job, Math.max(4, Math.min(8, d.timeRemaining() - 2)));
      }
      if (cardQueue.length) idleCards();
    },
    { timeout: 250 },
  );
}

/** paint every ball-set card canvas under `root`: cached sets copy instantly, new ones take one ball per frame */
export function paintCardBalls(root: ParentNode, only?: (cv: HTMLCanvasElement) => boolean): void {
  for (const cv of root.querySelectorAll<HTMLCanvasElement>('canvas.sp-ball-cv[data-set]')) {
    if (only && !only(cv)) continue;
    const set = cv.dataset.set ?? '';
    const hit = cardDone.get(set);
    if (hit) {
      if (cv.dataset.painted === set) continue;
      const g = cardCtx(cv);
      g.clearRect(0, 0, CARD_W, CARD_H);
      g.drawImage(hit, 0, 0, CARD_W, CARD_H);
      cv.dataset.painted = set;
      delete cv.dataset.ph;
      continue;
    }
    if (cardQueue.some((j) => j.cv === cv)) continue;
    // V22: a re-render keeps a bake in progress (its half-painted canvas moves to the new card)
    const old = cardQueue.find((j) => j.set === set && (!j.cv || !j.cv.isConnected));
    if (old) {
      old.cv = cv;
      placeholderBalls(cv);
      continue;
    }
    const off = document.createElement('canvas');
    cardQueue.push({ cv, set, k: 0, off });
    placeholderBalls(cv);
  }
  if (cardQueue.length && !cardRaf) cardRaf = requestAnimationFrame(pumpCards);
}

/** a soft skeleton (three pale discs) on a card whose set is still baking: it reads as "loading", never as a wrong ball */
function placeholderBalls(cv: HTMLCanvasElement): void {
  const g = cardCtx(cv);
  g.clearRect(0, 0, CARD_W, CARD_H);
  for (let i = 0; i < 3; i++) {
    const x = 25 + i * 50;
    const y = CARD_H / 2;
    const r = 21;
    const sh = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    sh.addColorStop(0, 'rgba(255,255,255,0.34)');
    sh.addColorStop(1, 'rgba(255,255,255,0.1)');
    g.fillStyle = sh;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.16)';
    g.lineWidth = 1;
    g.stroke();
  }
  cv.dataset.ph = '1';
}

/** is a card canvas actually on screen (not just near)? */
function r0(cv: HTMLCanvasElement): boolean {
  const r = cv.getBoundingClientRect();
  return r.bottom > 0 && r.top < (window.innerHeight || 800);
}

/** bake the first ball sets in idle time, before their cards exist (Home idle), so opening the Shop finds them ready */
export function prebakeBallSets(ids: string[]): void {
  for (const id of ids) {
    if (cardDone.has(id) || cardQueue.some((j) => j.set === id)) continue;
    cardQueue.push({ cv: null, set: id, k: 0, off: document.createElement('canvas') });
  }
  if (cardQueue.length && !cardIdle) idleCards();
}

// V22.1: the first ball sets a Shop visit shows are baked while Home is idle (a slow phone needs seconds for them)
registerHook('menu-idle', (p) => {
  const mine = (p as { app?: { data?: SaveData } }).app?.data?.equipped?.balls;
  const sale = ITEMS.filter((it) => it.slot === 'balls' && it.price > 0)
    .sort((x, y) => x.price - y.price)
    .slice(0, 20)
    .map((it) => it.id);
  prebakeBallSets(mine ? [mine, ...sale] : sale);
});

/** is a ball set's card art already baked? */
export const cardBaked = (set: string): boolean => cardDone.has(set);

// ---------------------------------------------------------------- sheet painters

/** a copy of a weave tile with its alpha multiplied (the table keeps weaves under ~8%; a close-up can show them) */
const BOOSTED = new Map<string, HTMLCanvasElement>();
function boosted(weave: string, k: number): HTMLCanvasElement | null {
  const key = `${weave}|${k}`;
  const hit = BOOSTED.get(key);
  if (hit) return hit;
  const t = weaveTile(weave);
  if (!t) return null;
  const c = document.createElement('canvas');
  c.width = t.width;
  c.height = t.height;
  const g = c.getContext('2d')!;
  g.drawImage(t, 0, 0);
  const img = g.getImageData(0, 0, c.width, c.height);
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = Math.min(255, img.data[i] * k);
  g.putImageData(img, 0, 0);
  BOOSTED.set(key, c);
  return c;
}

function shade(hex: string, k: number): string {
  const v = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c * k)));
  return `rgb(${f((v >> 16) & 255)},${f((v >> 8) & 255)},${f(v & 255)})`;
}

/** the equipped (or default) ball set, for a ball resting on a previewed cloth */
function ownBalls(s: SaveData): Item | null {
  return item(s.equipped.balls ?? 'balls-classic') ?? null;
}

function paintRack(wrap: HTMLElement, it: Item, s: SaveData, alive: () => boolean): void {
  const stage = wrap.querySelector('.sp-show-balls') as HTMLElement | null;
  const rack = wrap.querySelector('canvas.sp-rack') as HTMLCanvasElement | null;
  if (!stage || !rack) return;
  const W = Math.max(200, stage.clientWidth);
  const H = Math.round(stage.clientHeight || (W * 9) / 16);
  const look = tableLook(s, {});
  const felt = it.slot === 'balls' ? look.felt : '#137d73';
  stage.style.setProperty('--felt', felt);
  stage.style.setProperty('--felt-dark', look.feltDark);
  // rack on the right, 5 rows apex-left (the break rack), hero ball on the left
  const r = Math.min(H / 10.4, W * 0.046);
  const gx = r * 1.74;
  const x1 = W - r * 1.5;
  const g = sizeCanvas(rack, W, H);
  const order = [1, 10, 3, 9, 8, 11, 2, 14, 5, 12, 7, 13, 15, 4, 6];
  const jobs: Job[] = [];
  let k = 0;
  for (let col = 0; col < 5; col++)
    for (let row = 0; row <= col; row++) {
      const n = order[k++];
      const x = x1 - (4 - col) * gx;
      const y = H / 2 + (row - col / 2) * r * 2.03 + r * 0.1;
      jobs.push(ballJob(g, it, n, x, y, r, undefined, { felt }));
    }
  // the cue ball, left of the apex
  jobs.push(ballJob(g, it, 0, x1 - 4 * gx - r * 3.1, H / 2 + r * 0.1, r, undefined, { felt }));

  // the hero ball: one painter, three poses a third of a turn apart, cross-faded in CSS
  const hb = [...wrap.querySelectorAll<HTMLCanvasElement>('canvas.sp-hb')];
  const free = W - 12.6 * r;
  const hr = Math.max(22, Math.min(H * 0.32, free / 2 - 4));
  const hd = Math.round(hr * 2 + 14);
  const poses = [{ y: 0 }, { y: 2.15, x: 0.35 }, { y: 4.25, x: -0.3, z: 0.2 }];
  const hero: Job[] = hb.map((cv, i) => {
    const draw = (): void => {
      const hg = sizeCanvas(cv, hd, hd);
      // a soft contact shadow of our own (the painter's shadow sprite shows its square edge at this size)
      hg.save();
      hg.translate(hd / 2 + hr * 0.16, hd / 2 + hr * 0.86);
      hg.scale(1, 0.32);
      const sh = hg.createRadialGradient(0, 0, 1, 0, 0, hr * 1.2);
      sh.addColorStop(0, 'rgba(0,0,0,0.5)');
      sh.addColorStop(1, 'rgba(0,0,0,0)');
      hg.fillStyle = sh;
      hg.beginPath();
      hg.arc(0, 0, hr * 1.2, 0, Math.PI * 2);
      hg.fill();
      hg.restore();
      drawBallPreview(hg, it, 10, hd / 2, hd / 2 - hr * 0.04, hr, poses[i], { felt, shadow: false });
    };
    // the baked painter is shared by the three poses; only the first one waits on the bake
    return (left) => {
      if (!warmBallPreview(it, 10, hr, dprOf(), { felt, shadow: false }, left)) return false;
      draw();
    };
  });
  const box = stage.querySelector('.sp-hero-ball') as HTMLElement | null;
  if (box) {
    box.style.width = `${hd}px`;
    box.style.height = `${hd}px`;
    box.style.left = `${Math.max(0, free / 2 - hd / 2)}px`;
  }
  // the rack first (small, quick), then the hero ball, whose big bake is sliced across frames
  stagger(alive, [...jobs, ...hero]);
}

function paintPatch(wrap: HTMLElement, it: Item, s: SaveData): void {
  const stage = wrap.querySelector('.sp-show-felt') as HTMLElement | null;
  const cv = wrap.querySelector('canvas.sp-patch') as HTMLCanvasElement | null;
  if (!stage || !cv) return;
  const W = Math.max(120, stage.clientWidth);
  const H = Math.round(stage.clientHeight || (W * 9) / 16);
  const g = sizeCanvas(cv, W, H);
  const f = it.colors?.felt ?? '#137d73';
  const fd = it.colors?.dark ?? shade(f, 0.7);
  const look = tableLook(s, {});
  const wood = look.trim?.wood ?? '#7d3a2a';
  const wood2 = look.trim?.wood2 ?? '#3f1914';
  const rail = Math.round(H * 0.17);
  // cloth: the lamp pool, then the weave blown up and boosted so the motif reads
  const pool = g.createRadialGradient(W * 0.45, H * 0.5, H * 0.1, W * 0.45, H * 0.55, W * 0.7);
  pool.addColorStop(0, shade(f, 1.22));
  pool.addColorStop(0.55, f);
  pool.addColorStop(1, fd);
  g.fillStyle = pool;
  g.fillRect(0, 0, W, H);
  const wt = it.pattern ? boosted(it.pattern, 3.2) : null;
  if (wt) {
    const p = g.createPattern(wt, 'repeat');
    if (p) {
      const z = 2.4 / dprOf();
      p.setTransform(new DOMMatrix().scale(z, z));
      g.fillStyle = p;
      g.fillRect(0, 0, W, H);
    }
  }
  // nap: a faint sweep along the table so the cloth has a direction
  const nap = g.createLinearGradient(0, 0, W, 0);
  nap.addColorStop(0, 'rgba(0,0,0,0.16)');
  nap.addColorStop(0.5, 'rgba(0,0,0,0)');
  nap.addColorStop(1, 'rgba(255,255,255,0.07)');
  g.fillStyle = nap;
  g.fillRect(0, 0, W, H);
  // the cushion and rail along the top, and a corner pocket
  const cush = g.createLinearGradient(0, rail, 0, rail + H * 0.07);
  cush.addColorStop(0, 'rgba(0,0,0,0.55)');
  cush.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = cush;
  g.fillRect(0, rail, W, H * 0.07);
  const wg = g.createLinearGradient(0, 0, 0, rail);
  wg.addColorStop(0, shade(wood, 1.25));
  wg.addColorStop(0.55, wood);
  wg.addColorStop(1, wood2);
  g.fillStyle = wg;
  g.fillRect(0, 0, W, rail);
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.fillRect(0, 2, W, 1.5);
  g.fillStyle = shade(look.trim?.metal ?? '#c8a47c', 1);
  for (const x of [W * 0.32, W * 0.58, W * 0.84]) {
    g.beginPath();
    g.moveTo(x, rail * 0.5 - 4);
    g.lineTo(x + 4, rail * 0.5);
    g.lineTo(x, rail * 0.5 + 4);
    g.lineTo(x - 4, rail * 0.5);
    g.fill();
  }
  const pk = g.createRadialGradient(W * 0.04, rail * 0.9, 2, W * 0.04, rail * 0.9, H * 0.2);
  pk.addColorStop(0, '#07050a');
  pk.addColorStop(0.7, '#07050a');
  pk.addColorStop(1, 'rgba(7,5,10,0)');
  g.fillStyle = pk;
  g.fillRect(0, 0, H * 0.4, H * 0.4);
  // a ball and its contact shadow, from the player's own set (its bake is sliced across frames, the cloth is already up)
  const br = H * 0.17;
  const bx = W * 0.64;
  const by = H * 0.6;
  const shadow = (): void => {
    g.save();
    g.translate(bx + br * 0.28, by + br * 0.82);
    g.scale(1, 0.34);
    const sh = g.createRadialGradient(0, 0, 1, 0, 0, br * 1.25);
    sh.addColorStop(0, 'rgba(0,0,0,0.55)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh;
    g.beginPath();
    g.arc(0, 0, br * 1.25, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  stagger(() => wrap.isConnected, [ballJob(g, ownBalls(s), 3, bx, by, br, { y: 0.3, x: 0.15 }, { felt: f, shadow: false }, shadow)]);
}

/** paint a freshly inserted product sheet's close-up (static canvases, a few frames apart) */
export function paintShowcase(wrap: HTMLElement, it: Item, s: SaveData): void {
  const alive = (): boolean => wrap.isConnected;
  if (it.slot === 'balls') requestAnimationFrame(() => alive() && paintRack(wrap, it, s, alive));
  else if (it.slot === 'felt') requestAnimationFrame(() => alive() && paintPatch(wrap, it, s));
}
