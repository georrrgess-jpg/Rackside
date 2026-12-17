/**
 * V23 celebrations and micro-interactions (wave 2, E).
 *
 *   coinFlight  coins arc from one element into a counter (Results: the coin tile into the wallet chip; Shop:
 *               the wallet into the item just bought). Web Animations on a few fixed <i>, transform/opacity only.
 *   burst       a one-off ring of sparks or coins at an element's centre (CSS keyframes on --x/--y).
 *   countTo     a number rolls from one value to another (one rAF loop that ends).
 *   Results     the staged reveal is CSS (celebrate.css); this adds the win confetti, the coin flight into the
 *               wallet chip and keeps a re-render of the same result calm (no replay).
 *
 * Nothing loops; every effect is skipped under Reduced Motion (the final values show at once).
 * Cost: two getBoundingClientRect per flight, read once before it starts; no per-frame layout reads.
 */
import { registerHook, type PluginHost } from '../ui/plugins';
import './celebrate.css';

const reduced = (): boolean => typeof document !== 'undefined' && document.documentElement.classList.contains('reduced');

/** the fixed layer effects draw in (above sheets and toasts, never takes input) */
function layer(root: HTMLElement): HTMLElement {
  let l = root.querySelector(':scope > .cb-layer') as HTMLElement | null;
  if (!l) {
    l = document.createElement('div');
    l.className = 'cb-layer';
    l.setAttribute('aria-hidden', 'true');
    root.appendChild(l);
  }
  return l;
}

/** pure: a quadratic arc from (x0, y0) to (x1, y1), lifted by `lift` px, sampled at k (0..1) */
export function arcPoint(x0: number, y0: number, x1: number, y1: number, lift: number, k: number): { x: number; y: number } {
  const cx = (x0 + x1) / 2;
  const cy = Math.min(y0, y1) - lift;
  const u = 1 - k;
  return { x: u * u * x0 + 2 * u * k * cx + k * k * x1, y: u * u * y0 + 2 * u * k * cy + k * k * y1 };
}

/** roll a number shown in `el` from `from` to `to` */
export function countTo(el: Element | null, from: number, to: number, ms = 700, prefix = ''): void {
  if (!el) return;
  const fmt = (n: number) => `${prefix}${Math.round(n).toLocaleString()}`;
  if (reduced() || from === to) {
    el.textContent = fmt(to);
    return;
  }
  const t0 = performance.now();
  const step = (t: number): void => {
    if (!el.isConnected) return;
    const k = Math.min(1, (t - t0) / ms);
    el.textContent = fmt(from + (to - from) * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(step);
  };
  el.textContent = fmt(from);
  requestAnimationFrame(step);
}

/**
 * Coins arc from `from` into `to`. `onLand` runs as each coin arrives (index, total); returns false when nothing flew.
 */
export function coinFlight(root: HTMLElement, from: Element | null, to: Element | null, n = 7, onLand?: (i: number, total: number) => void, size = 22): boolean {
  if (!from || !to || reduced() || typeof Element.prototype.animate !== 'function') return false;
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const rr = root.getBoundingClientRect();
  if (!a.width || !b.width) return false;
  const l = layer(root);
  const x0 = a.left + a.width / 2 - rr.left;
  const y0 = a.top + a.height / 2 - rr.top;
  const x1 = b.left + b.width / 2 - rr.left;
  const y1 = b.top + b.height / 2 - rr.top;
  const lift = Math.max(40, Math.abs(x1 - x0) * 0.25);
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i');
    c.className = 'cb-coin';
    c.style.width = c.style.height = `${size}px`;
    c.style.left = `${-size / 2}px`;
    c.style.top = `${-size / 2}px`;
    l.appendChild(c);
    // each coin starts from a slightly different spot and takes its own arc
    const jx = ((i * 37) % 23) - 11;
    const jy = ((i * 53) % 17) - 8;
    const frames: Keyframe[] = [];
    for (let k = 0; k <= 6; k++) {
      const p = arcPoint(x0 + jx, y0 + jy, x1, y1, lift + (i % 3) * 14, k / 6);
      const s = k === 0 ? 0.4 : k === 1 ? 1.15 : k === 6 ? 0.55 : 1 - k * 0.05;
      frames.push({ transform: `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) scale(${s}) rotate(${k * 50}deg)`, opacity: k === 0 ? 0 : 1 });
    }
    const anim = c.animate(frames, { duration: 620 + (i % 3) * 40, delay: i * 55, easing: 'cubic-bezier(0.45, 0, 0.6, 1)', fill: 'both' });
    const end = (): void => {
      c.remove();
      onLand?.(i, n);
    };
    anim.onfinish = end;
    anim.oncancel = () => c.remove();
  }
  return true;
}

/** a one-off burst of sparks (or coins) from the centre of `at` */
export function burst(root: HTMLElement, at: Element | null, o: { n?: number; reach?: number; coins?: boolean; hue?: string } = {}): void {
  if (!at || reduced()) return;
  const r = at.getBoundingClientRect();
  const rr = root.getBoundingClientRect();
  if (!r.width) return;
  const n = o.n ?? 12;
  const reach = o.reach ?? 70;
  const box = document.createElement('div');
  box.className = 'cb-burst';
  box.style.left = `${(r.left + r.width / 2 - rr.left).toFixed(0)}px`;
  box.style.top = `${(r.top + r.height / 2 - rr.top).toFixed(0)}px`;
  if (o.hue) box.style.setProperty('--cb-hue', o.hue);
  let html = '<i class="cb-ring"></i>';
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + (i % 2) * 0.2;
    const d = reach * (0.7 + ((i * 7) % 5) * 0.08);
    html += `<i class="${o.coins && i % 2 ? 'cb-c' : 'cb-s'}" style="--x:${(Math.cos(ang) * d).toFixed(0)}px;--y:${(Math.sin(ang) * d).toFixed(0)}px;--d:${((i % 4) * 0.03).toFixed(2)}s"></i>`;
  }
  box.innerHTML = html;
  layer(root).appendChild(box);
  window.setTimeout(() => box.remove(), 1100);
}

/** a counter swells as something lands in it */
export function bump(el: Element | null | undefined): void {
  if (!el || reduced() || typeof (el as HTMLElement).animate !== 'function') return;
  (el as HTMLElement).animate([{ transform: 'scale(1)' }, { transform: 'scale(1.14)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
}

/** confetti pieces for a won result (falls once through the hero) */
function confetti(n: number): string {
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = (i * 61) % 100;
    const dx = ((i * 29) % 60) - 30;
    out += `<i class="c${i % 5}" style="--x:${x}%;--dx:${dx}px;--r:${(i * 97) % 360}deg;--d:${((i % 7) * 0.06).toFixed(2)}s;--t:${(1.3 + (i % 4) * 0.18).toFixed(2)}s"></i>`;
  }
  return `<div class="res-confetti" aria-hidden="true">${out}</div>`;
}

// ---------------------------------------------------------------- Results: confetti, coins into the wallet, calm re-renders
let shownResult = '';
let flightTimer = 0;
registerHook('screen-render', (p: { screen: string; app: PluginHost }) => {
  if (p.screen !== 'results') return;
  const app = p.app;
  const r = app.data.lastResult;
  const sc = app.root.querySelector('.screen.results:not(.leaving)') as HTMLElement | null;
  if (!r || !sc) return;
  const fresh = shownResult !== r.id;
  shownResult = r.id;
  const walletN = sc.querySelector('.res-wallet-n');
  if (!fresh || reduced()) {
    // the same result drawn again (an equip, a pin): everything shows in place, nothing replays
    if (!fresh) sc.classList.add('res-calm');
    return;
  }
  if (sc.classList.contains('mood-win')) sc.querySelector('.hero')?.insertAdjacentHTML('beforeend', confetti(22));
  const gain = r.coins > 0 ? sc.querySelector('.gain .coin') : null;
  if (!gain || !walletN) return;
  const after = app.data.coins;
  const before = Math.max(0, after - r.coins);
  walletN.textContent = before.toLocaleString();
  window.clearTimeout(flightTimer);
  flightTimer = window.setTimeout(() => {
    if (!sc.isConnected) return;
    const wallet = sc.querySelector('.res-wallet');
    const coin = wallet?.querySelector('.coin') ?? null;
    let landed = 0;
    const ok = coinFlight(app.root, gain, coin, Math.min(8, 3 + Math.round(r.coins / 25)), (_i, n) => {
      landed++;
      bump(wallet);
      if (landed === 1) countTo(walletN, before, after, 520);
      if (landed === n) wallet?.classList.add('full');
    });
    if (!ok) walletN.textContent = after.toLocaleString();
  }, 1150);
});
