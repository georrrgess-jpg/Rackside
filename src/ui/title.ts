/**
 * Start-up title sequence.
 *
 * A short cinematic (about 3 s, any tap skips): the room is dark, a pendant lamp flickers on over the
 * table, the cue strikes, the rack breaks with a burst of sparks, two balls drop, and the RACKSIDE
 * wordmark assembles with a metallic sheen. It settles on a title card with a big Play button and
 * gentle idle motion (dust in the lamp light, lamp flicker, a bobbing 8-ball).
 *
 * Built from DOM, SVG and CSS transitions, with one small canvas for sparks and dust. Nothing
 * heavy is decoded and it runs above the already-rendered menu, so the app is interactive under it.
 * The Play tap is the user gesture that unlocks audio, so the menu theme starts as Home appears.
 * Reduced motion shows the finished title instantly with no particles.
 */
import { softFocus } from './fx';
import './title.css';
import { art } from '../art';
import { icon } from './icons';

export interface TitleOpts {
  reduced: boolean;
  name: string;
  level: number;
  isNew: boolean;
  /** called inside the Play gesture, before the fade-out starts */
  onPlay: () => void;
}

const COLORS: Record<number, string> = {
  1: '#ffcc1a',
  2: '#2e63e6',
  3: '#f0382e',
  4: '#8a3bd1',
  5: '#ff7a1f',
  6: '#17a65a',
  7: '#a3311f',
  8: '#141218',
  9: '#ffcc1a',
  10: '#2e63e6',
  11: '#f0382e',
  12: '#8a3bd1',
  13: '#ff7a1f',
  14: '#17a65a',
  15: '#a3311f',
};

// table scene in SVG units (viewBox 0 0 420 240); felt is 26..394 x 26..214
const BR = 9.6;
const APEX = { x: 282, y: 120 };
const POCKETS: [number, number][] = [
  [26, 26],
  [210, 22],
  [394, 26],
  [26, 214],
  [210, 218],
  [394, 214],
];

/** deterministic little PRNG so the break looks the same every launch */
function prng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface BallSpot {
  n: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  rot: number;
  sink: boolean;
}

function rackSpots(): BallSpot[] {
  const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
  const rnd = prng(8);
  const out: BallSpot[] = [];
  let k = 0;
  for (let row = 0; row < 5; row++) {
    for (let j = 0; j <= row; j++) {
      const n = order[k++];
      const x = APEX.x + row * BR * 1.75;
      const y = APEX.y + (j - row / 2) * BR * 2.02;
      // scatter outward from the rack; balls that would leave the felt bounce back off the cushion
      const ang = Math.atan2(y - APEX.y, x - (APEX.x - 40)) + (rnd() - 0.5) * 2.6;
      const dist = 50 + rnd() * 150;
      let tx = x + Math.cos(ang) * dist;
      let ty = y + Math.sin(ang) * dist;
      const lo = 26 + BR + 2;
      const hiX = 394 - BR - 2;
      const hiY = 214 - BR - 2;
      for (let k = 0; k < 3; k++) {
        if (tx > hiX) tx = hiX - (tx - hiX) * 0.7;
        if (tx < lo) tx = lo + (lo - tx) * 0.7;
        if (ty > hiY) ty = hiY - (ty - hiY) * 0.7;
        if (ty < lo) ty = lo + (lo - ty) * 0.7;
      }
      out.push({ n, x, y, tx, ty, rot: (rnd() - 0.5) * 720, sink: false });
      // keep balls from settling on top of each other
      for (const o of out.slice(0, -1)) {
        const dd = Math.hypot(o.tx - tx, o.ty - ty);
        if (dd < BR * 2.2) {
          const last = out[out.length - 1];
          last.tx = Math.max(lo, Math.min(hiX, last.tx - BR * 2.4));
          last.ty = Math.max(lo, Math.min(hiY, last.ty + (last.ty > 120 ? -BR * 1.5 : BR * 1.5)));
        }
      }
    }
  }
  // two balls find a pocket: a gratifying first impression
  const a = out.find((b) => b.n === 11)!;
  [a.tx, a.ty, a.sink] = [394, 214, true];
  const b = out.find((b) => b.n === 2)!;
  [b.tx, b.ty, b.sink] = [394, 26, true];
  return out;
}

function ballSvg(n: number): string {
  const c = COLORS[n];
  const stripe = n >= 9;
  const body = stripe
    ? `<circle r="${BR}" fill="#fbf6ea"/><rect x="${-BR}" y="${-BR * 0.52}" width="${BR * 2}" height="${BR * 1.04}" fill="${c}" clip-path="url(#tb-clip)"/>`
    : `<circle r="${BR}" fill="${c}"/>`;
  return `${body}<circle r="${BR * 0.42}" fill="#fffaf0"/><text y="${BR * 0.17}" font-size="${BR * 0.58}" text-anchor="middle" font-weight="800" fill="#1a1420" font-family="DM Sans, system-ui, sans-serif">${n}</text><circle r="${BR}" fill="url(#tb-shade)"/><ellipse cx="${-BR * 0.33}" cy="${-BR * 0.42}" rx="${BR * 0.36}" ry="${BR * 0.22}" fill="#fff" opacity="0.75" transform="rotate(-24 ${-BR * 0.33} ${-BR * 0.42})"/>`;
}

function tableSvg(spots: BallSpot[]): string {
  const pockets = POCKETS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11" fill="url(#tb-hole)"/>`).join('');
  const diamonds = [0.25, 0.5, 0.75]
    .flatMap((f) => [
      `<circle cx="${26 + 368 * f}" cy="13" r="1.6" fill="#f3dfb6"/>`,
      `<circle cx="${26 + 368 * f}" cy="227" r="1.6" fill="#f3dfb6"/>`,
    ])
    .concat([0.5].flatMap((f) => [`<circle cx="13" cy="${26 + 188 * f}" r="1.6" fill="#f3dfb6"/>`, `<circle cx="407" cy="${26 + 188 * f}" r="1.6" fill="#f3dfb6"/>`]))
    .join('');
  const balls = spots
    .map(
      (b) =>
        `<g class="tb-ball${b.sink ? ' sink' : ''}" style="--x:${b.x.toFixed(1)}px;--y:${b.y.toFixed(1)}px;--tx:${b.tx.toFixed(1)}px;--ty:${b.ty.toFixed(1)}px;--rot:${b.rot.toFixed(0)}deg;--d:${(Math.hypot(b.tx - b.x, b.ty - b.y) / 160).toFixed(2)}"><g class="tb-spin">${ballSvg(b.n)}</g></g>`,
    )
    .join('');
  return `<svg class="tb-svg" viewBox="0 0 420 240" aria-hidden="true">
    <defs>
      <clipPath id="tb-clip"><circle r="${BR}"/></clipPath>
      <radialGradient id="tb-shade" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity="0.18"/><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/></radialGradient>
      <radialGradient id="tb-hole"><stop offset="0.55" stop-color="#050308"/><stop offset="1" stop-color="#2a1f33"/></radialGradient>
      <radialGradient id="tb-felt" cx="50%" cy="48%" r="70%"><stop offset="0" stop-color="#1fa596"/><stop offset="0.6" stop-color="#138074"/><stop offset="1" stop-color="#0a4f48"/></radialGradient>
      <linearGradient id="tb-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a4a3c"/><stop offset="0.5" stop-color="#5c2c2e"/><stop offset="1" stop-color="#3a1a1e"/></linearGradient>
      <linearGradient id="tb-cue" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2a140c"/><stop offset="0.35" stop-color="#5b2f1c"/><stop offset="0.36" stop-color="#d9b36a"/><stop offset="0.4" stop-color="#d9b36a"/><stop offset="0.41" stop-color="#e9cf98"/><stop offset="0.97" stop-color="#f4e2bc"/><stop offset="0.975" stop-color="#fff"/><stop offset="1" stop-color="#3f78c8"/></linearGradient>
    </defs>
    <rect x="1" y="1" width="418" height="238" rx="16" fill="url(#tb-wood)"/>
    <rect x="5" y="5" width="410" height="230" rx="13" fill="none" stroke="rgba(255,214,160,0.22)" stroke-width="1.5"/>
    ${diamonds}
    <rect x="20" y="20" width="380" height="200" rx="5" fill="#0c5a52"/>
    <rect x="26" y="26" width="368" height="188" rx="3" fill="url(#tb-felt)"/>
    <line x1="118" y1="30" x2="118" y2="210" stroke="rgba(255,255,255,0.13)" stroke-width="0.8" stroke-dasharray="3 3"/>
    ${pockets}
    <g class="tb-balls">${balls}</g>
    <g class="tb-cueball" style="--x:96px;--y:120px"><circle r="${BR}" fill="#fbf6ea"/><circle r="${BR}" fill="url(#tb-shade)"/><ellipse cx="${-BR * 0.33}" cy="${-BR * 0.42}" rx="${BR * 0.36}" ry="${BR * 0.22}" fill="#fff" opacity="0.85"/></g>
    <g class="tb-cue"><rect x="-236" y="117.6" width="226" height="4.8" rx="2.4" fill="url(#tb-cue)"/></g>
    <circle class="tb-flash" cx="${APEX.x - 4}" cy="${APEX.y}" r="26" fill="url(#tb-flashg)"/>
    <defs><radialGradient id="tb-flashg"><stop offset="0" stop-color="#fff" stop-opacity="0.95"/><stop offset="0.4" stop-color="#ffe9a8" stop-opacity="0.6"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient></defs>
  </svg>`;
}

export class Title {
  private el: HTMLElement;
  private opts: TitleOpts;
  private timers: number[] = [];
  private raf = 0;
  private parts: { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; spark: boolean }[] = [];
  private cv: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private done = false;
  private leaving = false;
  private last = 0;

  constructor(host: HTMLElement, opts: TitleOpts) {
    this.opts = opts;
    const el = document.createElement('div');
    el.className = `title-screen${opts.reduced ? ' static' : ''}`;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Rackside');
    const letters = 'RACKSIDE'.split('').map((ch, i) => `<span style="--i:${i}">${ch}</span>`).join('');
    const sub = opts.isNew ? 'New here? Velvet will show you the ropes.' : `Welcome back${opts.name ? `, ${escapeHtml(opts.name)}` : ''} · Level ${opts.level}`;
    el.innerHTML = `
      <div class="ts-room" style="background-image:url('${art('home_room')}')"></div>
      <div class="ts-vignette"></div>
      <div class="ts-lamp"><i class="ts-cord"></i><i class="ts-shade"></i><i class="ts-bulb"></i></div>
      <div class="ts-cone"></div>
      <canvas class="ts-fx" aria-hidden="true"></canvas>
      <div class="ts-stage">
        <div class="ts-brand">
          <div class="ts-ball8" aria-hidden="true"><div class="ts-ball8-in"><b>8</b></div></div>
          <h1 class="ts-word" aria-label="Rackside">${letters}</h1>
          <p class="ts-tag">Pool, after dark</p>
        </div>
        <div class="ts-table">${tableSvg(rackSpots())}</div>
        <div class="ts-cta">
          <button class="ts-play" type="button"><span>Play</span>${icon('play')}</button>
          <p class="ts-sub">${sub}</p>
        </div>
      </div>
      <p class="ts-skip">Tap to skip</p>`;
    host.appendChild(el);
    this.el = el;
    this.cv = el.querySelector('.ts-fx') as HTMLCanvasElement;
    this.ctx = this.cv.getContext('2d');
    el.addEventListener('click', (e) => {
      const play = (e.target as HTMLElement).closest('.ts-play');
      if (play || this.done) this.play();
      else this.skip();
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (this.done) this.play();
        else this.skip();
      }
    });
    if (opts.reduced) {
      this.finish();
      return;
    }
    // timeline (ms)
    const at = (ms: number, f: () => void) => this.timers.push(window.setTimeout(f, ms));
    requestAnimationFrame(() => el.classList.add('s1')); // lamp flickers on, room fades up
    at(650, () => el.classList.add('s2')); // table rises in
    at(1250, () => el.classList.add('s3')); // cue draws back and strikes
    at(1620, () => {
      el.classList.add('s4'); // break
      this.burst();
    });
    at(2050, () => el.classList.add('s5')); // wordmark assembles
    at(2900, () => this.finish());
    this.resize();
    window.addEventListener('resize', this.onResize);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private onResize = () => this.resize();
  private resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = this.el.getBoundingClientRect();
    this.cv.width = Math.max(1, Math.round(r.width * dpr));
    this.cv.height = Math.max(1, Math.round(r.height * dpr));
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** spark burst at the rack apex, in screen space */
  private burst(): void {
    const svg = this.el.querySelector('.tb-svg') as SVGSVGElement | null;
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const host = this.el.getBoundingClientRect();
    const x = r.left - host.left + (APEX.x / 420) * r.width;
    const y = r.top - host.top + (APEX.y / 240) * r.height;
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 80 + Math.random() * 320;
      this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7 - 40, life: 0, max: 0.45 + Math.random() * 0.5, r: 1 + Math.random() * 1.8, spark: true });
    }
  }

  private tick = (t: number): void => {
    if (!this.el.isConnected) return;
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    const ctx = this.ctx;
    const w = this.cv.width / Math.min(2, window.devicePixelRatio || 1);
    const h = this.cv.height / Math.min(2, window.devicePixelRatio || 1);
    // dust motes drifting through the lamp light
    if (this.el.classList.contains('s1') && this.parts.filter((p) => !p.spark).length < 34 && Math.random() < 0.5) {
      this.parts.push({ x: w * (0.3 + Math.random() * 0.4), y: h * (0.05 + Math.random() * 0.6), vx: (Math.random() - 0.5) * 8, vy: 4 + Math.random() * 8, life: 0, max: 4 + Math.random() * 4, r: 0.6 + Math.random() * 1.2, spark: false });
    }
    if (ctx) {
      ctx.clearRect(0, 0, w, h);
      for (const p of this.parts) {
        p.life += dt;
        if (p.spark) {
          p.vy += 420 * dt;
          p.vx *= 1 - 2.2 * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const k = p.life / p.max;
        const a = p.spark ? Math.max(0, 1 - k) : Math.sin(Math.min(1, k) * Math.PI) * 0.55;
        ctx.globalAlpha = a;
        ctx.fillStyle = p.spark ? (Math.random() < 0.3 ? '#fff6d8' : '#ffd36a') : '#fff2d8';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      this.parts = this.parts.filter((p) => p.life < p.max);
    }
    this.raf = requestAnimationFrame(this.tick);
  };

  /** jump straight to the finished title card */
  skip(): void {
    if (this.done) return;
    this.el.classList.add('skip');
    this.finish();
  }

  private finish(): void {
    if (this.done) return;
    this.done = true;
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
    this.el.classList.add('s1', 's2', 's3', 's4', 's5', 'done');
    softFocus(this.el.querySelector('.ts-play') as HTMLElement | null);
  }

  /** the Play gesture: unlock audio (via onPlay), then dissolve into the menu */
  play(): void {
    if (this.leaving) return;
    this.leaving = true;
    this.finish();
    this.opts.onPlay();
    this.el.classList.add('out');
    const end = () => this.destroy();
    if (this.opts.reduced) end();
    else window.setTimeout(end, 520);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    for (const t of this.timers) clearTimeout(t);
    window.removeEventListener('resize', this.onResize);
    this.el.remove();
  }

  get visible(): boolean {
    return this.el.isConnected && !this.leaving;
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
