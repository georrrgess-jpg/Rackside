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
import { item, type Item } from '../game/data';
import type { SaveData } from '../game/save';
import { drawBallPreview } from '../render/balls';
import { weaveTile } from '../render/table';
import { tableLook } from '../render/look';
import { cueSvg, cueInspectSvg } from '../ui/cue';
import { swatch, esc } from '../ui/screens';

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

/** run small jobs a frame apart on a time budget (at least one per frame), and stop if the sheet was closed meanwhile */
function stagger(alive: () => boolean, jobs: (() => void)[], budgetMs = 8): void {
  let i = 0;
  const step = (): void => {
    if (!alive()) return;
    const t0 = performance.now();
    do {
      try {
        jobs[i++]();
      } catch (e) {
        console.warn('[rackside] showcase paint failed', e);
      }
    } while (i < jobs.length && performance.now() - t0 < budgetMs);
    if (i < jobs.length) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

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
const LOUPE_URL = new Map<string, string>();
export function cueLoupe(it: Item, region: 'grip' | 'inlay' | 'tip', cls = 'cue-zoom'): string {
  const key = `${it.id}|${region}`;
  let u = LOUPE_URL.get(key);
  if (u === undefined) {
    u = '';
    try {
      if (typeof Blob !== 'undefined' && typeof URL?.createObjectURL === 'function') u = URL.createObjectURL(new Blob([cueInspectSvg(it, region, '')], { type: 'image/svg+xml' }));
    } catch {
      u = '';
    }
    LOUPE_URL.set(key, u);
  }
  if (!u) return cueInspectSvg(it, region, cls).replace('xMidYMid meet', 'xMidYMid slice');
  return `<img class="${cls}" src="${u}" alt="" aria-hidden="true" decoding="async" draggable="false">`;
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
let cardQueue: { cv: HTMLCanvasElement; set: string; k: number; off: HTMLCanvasElement }[] = [];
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
function near(cv: HTMLCanvasElement): boolean {
  const r = cv.getBoundingClientRect();
  const vh = window.innerHeight || 800;
  return r.bottom > -vh * 0.5 && r.top < vh * 1.5 && (r.width > 0 || r.height > 0);
}

function pumpCards(): void {
  cardRaf = 0;
  cardQueue = cardQueue.filter((j) => j.cv.isConnected);
  if (!cardQueue.length) return;
  // the ball in progress first, then whichever waiting card is closest to the screen
  const job = cardQueue.find((j) => j.k > 0 && near(j.cv)) ?? cardQueue.find((j) => near(j.cv));
  if (job) {
    const g = cardCtx(job.off);
    if (job.k === 0) g.clearRect(0, 0, CARD_W, CARD_H);
    drawBallPreview(g, item(job.set) ?? null, CARD_BALLS[job.k], 25 + job.k * 50, CARD_H / 2, 21, undefined, { shadow: false });
    job.k++;
    // show progress as each ball lands
    const t = cardCtx(job.cv);
    t.clearRect(0, 0, CARD_W, CARD_H);
    t.drawImage(job.off, 0, 0, CARD_W, CARD_H);
    if (job.k >= CARD_BALLS.length) {
      cardDone.set(job.set, job.off);
      cardQueue.splice(cardQueue.indexOf(job), 1);
    }
    cardRaf = requestAnimationFrame(pumpCards);
  } else {
    // nothing visible: look again shortly (the player may scroll)
    cardRaf = window.setTimeout(pumpCards, 220) as unknown as number;
  }
}

/** paint every ball-set card canvas under `root`: cached sets copy instantly, new ones take one ball per frame */
export function paintCardBalls(root: ParentNode): void {
  for (const cv of root.querySelectorAll<HTMLCanvasElement>('canvas.sp-ball-cv[data-set]')) {
    const set = cv.dataset.set ?? '';
    const hit = cardDone.get(set);
    if (hit) {
      const g = cardCtx(cv);
      g.clearRect(0, 0, CARD_W, CARD_H);
      g.drawImage(hit, 0, 0, CARD_W, CARD_H);
      continue;
    }
    if (cardQueue.some((j) => j.cv === cv)) continue;
    const off = document.createElement('canvas');
    cardQueue.push({ cv, set, k: 0, off });
  }
  if (cardQueue.length && !cardRaf) cardRaf = requestAnimationFrame(pumpCards);
}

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
  const jobs: (() => void)[] = [];
  let k = 0;
  for (let col = 0; col < 5; col++)
    for (let row = 0; row <= col; row++) {
      const n = order[k++];
      const x = x1 - (4 - col) * gx;
      const y = H / 2 + (row - col / 2) * r * 2.03 + r * 0.1;
      jobs.push(() => drawBallPreview(g, it, n, x, y, r, undefined, { felt }));
    }
  // the cue ball, left of the apex
  jobs.push(() => drawBallPreview(g, it, 0, x1 - 4 * gx - r * 3.1, H / 2 + r * 0.1, r, undefined, { felt }));
  stagger(alive, jobs);

  // the hero ball: one painter, three poses a third of a turn apart, cross-faded in CSS
  const hb = [...wrap.querySelectorAll<HTMLCanvasElement>('canvas.sp-hb')];
  const free = W - 12.6 * r;
  const hr = Math.max(22, Math.min(H * 0.32, free / 2 - 4));
  const hd = Math.round(hr * 2 + 14);
  const poses = [{ y: 0 }, { y: 2.15, x: 0.35 }, { y: 4.25, x: -0.3, z: 0.2 }];
  const hero = hb.map((cv, i) => () => {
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
  });
  const box = stage.querySelector('.sp-hero-ball') as HTMLElement | null;
  if (box) {
    box.style.width = `${hd}px`;
    box.style.height = `${hd}px`;
    box.style.left = `${Math.max(0, free / 2 - hd / 2)}px`;
  }
  // the expensive first build (the cube map at this size) waits until the rack is on screen
  setTimeout(() => stagger(alive, hero), 90);
}

function paintPatch(wrap: HTMLElement, it: Item, s: SaveData): void {
  const stage = wrap.querySelector('.sp-show-felt') as HTMLElement | null;
  const cv = wrap.querySelector('canvas.sp-patch') as HTMLCanvasElement | null;
  if (!stage || !cv) return;
  const W = Math.max(200, stage.clientWidth);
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
  // a ball and its contact shadow, from the player's own set
  const br = H * 0.17;
  const bx = W * 0.64;
  const by = H * 0.6;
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
  try {
    drawBallPreview(g, ownBalls(s), 3, bx, by, br, { y: 0.3, x: 0.15 }, { felt: f, shadow: false });
  } catch (e) {
    console.warn('[rackside] showcase ball failed', e);
  }
}

/** paint a freshly inserted product sheet's close-up (static canvases, a few frames apart) */
export function paintShowcase(wrap: HTMLElement, it: Item, s: SaveData): void {
  const alive = (): boolean => wrap.isConnected;
  if (it.slot === 'balls') requestAnimationFrame(() => alive() && paintRack(wrap, it, s, alive));
  else if (it.slot === 'felt') requestAnimationFrame(() => alive() && paintPatch(wrap, it, s));
}
