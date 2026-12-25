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
    // a rAF timestamp can predate t0 (it is the frame's start): clamp, or the count dips below `from` first
    const k = Math.max(0, Math.min(1, (t - t0) / ms));
    el.textContent = fmt(from + (to - from) * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(step);
  };
  el.textContent = fmt(from);
  requestAnimationFrame(step);
}

/**
 * Coins arc from `from` into `to`. `onLand` runs as each coin arrives (its landing order 0..total-1, total), so a
 * rising pitch ladder or an "i === total - 1" check follows what the eye sees; returns false when nothing flew.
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
  // coins take slightly different times (620-700 ms), so they land out of index order: count arrivals instead
  let landedN = 0;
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
      onLand?.(landedN++, n);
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
export function confetti(n: number): string {
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = (i * 61) % 100;
    const dx = ((i * 29) % 60) - 30;
    out += `<i class="c${i % 5}" style="--x:${x}%;--dx:${dx}px;--r:${(i * 97) % 360}deg;--d:${((i % 7) * 0.06).toFixed(2)}s;--t:${(1.3 + (i % 4) * 0.18).toFixed(2)}s"></i>`;
  }
  return `<div class="res-confetti" aria-hidden="true">${out}</div>`;
}

/** snap any coins still in the air to where they land (their onLand runs, so counters end on the right value) */
export function finishFlights(root: HTMLElement): void {
  const l = root.querySelector(':scope > .cb-layer');
  if (!l) return;
  for (const c of l.querySelectorAll<HTMLElement>('.cb-coin')) for (const a of c.getAnimations?.() ?? []) a.finish();
}

// ---------------------------------------------------------------- sheets spring in once
/** a sheet's identity: which sheet, and for item sheets which item (a Shop sheet for another item is a new open) */
export const sheetKey = (d: { sheet?: string; item?: string }): string => `${d.sheet ?? ''}|${d.item ?? ''}`;
/** pure: a sheet just added is drawn again (not opened) when one with the same key was open before it */
export const isRedraw = (openBefore: ReadonlySet<string>, key: string): boolean => openBefore.has(key);

let sheetRoot: HTMLElement | null = null;
let openSheets = new Set<string>();
/**
 * app.render() replaces every child of #app, and features put their open sheet back; without this the sheet
 * sprang in (and its backdrop faded in) again on every redraw. A sheet whose key was already open is marked
 * `.cb-again` (celebrate.css: no entrance); a sheet opened for the first time keeps its entrance.
 * MutationObserver callbacks run before the next paint, so the class lands before the first frame.
 */
export function watchSheets(root: HTMLElement): void {
  if (sheetRoot === root || typeof MutationObserver === 'undefined') return;
  sheetRoot = root;
  const wraps = (): HTMLElement[] => [...root.querySelectorAll<HTMLElement>(':scope > .sheet-wrap:not(.closing)')];
  openSheets = new Set(wraps().map((w) => sheetKey(w.dataset)));
  new MutationObserver((muts) => {
    for (const m of muts) {
      for (const n of m.addedNodes) {
        if (n instanceof HTMLElement && n.classList.contains('sheet-wrap') && isRedraw(openSheets, sheetKey(n.dataset))) n.classList.add('cb-again');
      }
    }
    openSheets = new Set(wraps().map((w) => sheetKey(w.dataset)));
  }).observe(root, { childList: true });
}
registerHook('screen-render', (p: { app: PluginHost }) => watchSheets(p.app.root));

// ---------------------------------------------------------------- Results: confetti, coins into the wallet, calm re-renders
let shownResult = '';
let flightTimer = 0;
/** when the coin flight starts after a fresh Results render, and when the reveal + flight have played out */
export const FLIGHT_AT = 1150;
export const REVEAL_MS = 1900;
/** how long a flight of `n` coins takes from its start to the last coin landing (see coinFlight timings) */
export const flightMs = (n: number): number => {
  let end = 0;
  for (let i = 0; i < n; i++) end = Math.max(end, i * 55 + 620 + (i % 3) * 40);
  return end;
};
const coinsFor = (coins: number): number => Math.min(8, 3 + Math.round(coins / 25));
let settle = { id: '', at: 0, hold: 0 };
/** while coins are in the air the settle point is unknown: callers poll at this interval until the last one lands */
export const FLIGHT_POLL_MS = 120;
/**
 * ms until the Results reveal and its coin flight have finished for result `id` (0 when done, under Reduced
 * Motion, or for a result this module did not stage). Sheets owed by the result (the level-up) wait for this.
 * While a flight is held open (holdSettle) it never reads 0, however late the timers run, up to a safety cap.
 */
export function revealSettlesIn(id: string): number {
  if (settle.id !== id) return 0;
  const now = performance.now();
  const left = Math.max(0, settle.at - now);
  return settle.hold > now ? Math.max(left, FLIGHT_POLL_MS) : left;
}
/** V26: the Results timeline (results-v26.ts) reports when its reveal, level pop and coin flight have played out */
export function markSettle(id: string, ms: number): void {
  settle = { id, at: performance.now() + Math.max(0, ms), hold: 0 };
}
/**
 * V26: the Results coin flight for `id` has started (on) or its last coin has landed (off). While on, the sheets
 * wait (at most `capMs`); when off, the settle point is at least `beatMs` from now so the wallet count can land.
 */
export function holdSettle(id: string, on: boolean, capMs = 2400, beatMs = 180): void {
  if (settle.id !== id) return;
  const now = performance.now();
  if (on) settle.hold = now + Math.max(0, capMs);
  else {
    settle.hold = 0;
    settle.at = Math.max(settle.at, now + Math.max(0, beatMs));
  }
}
/** V26: one-shot cues a result has already played (Results plays the level-up jingle as the bar crosses; the sheet then skips it) */
const cues = new Map<string, Set<string>>();
export function markCue(id: string, cue: string): void {
  if (!id) return;
  let set = cues.get(id);
  if (!set) {
    set = new Set();
    cues.set(id, set);
    if (cues.size > 6) cues.delete(cues.keys().next().value as string);
  }
  set.add(cue);
}
export const cuePlayed = (id: string | undefined, cue: string): boolean => !!id && !!cues.get(id)?.has(cue);
/** cancel the opacity fade-ins running on the Results hero itself (transform slides keep playing) */
export function holdHero(hero: Element | null): void {
  if (!hero || typeof (hero as HTMLElement).getAnimations !== 'function') return;
  for (const a of (hero as HTMLElement).getAnimations()) {
    const kf = (a.effect as KeyframeEffect | null)?.getKeyframes?.() ?? [];
    if (kf.some((k) => 'opacity' in k)) a.cancel();
  }
}
const sheetOpen = (root: HTMLElement): boolean => !!root.querySelector(':scope > .sheet-wrap:not(.closing)');
registerHook('screen-render', (p: { screen: string; app: PluginHost }) => {
  if (p.screen !== 'results') return;
  const app = p.app;
  const r = app.data.lastResult;
  const sc = app.root.querySelector('.screen.results:not(.leaving)') as HTMLElement | null;
  if (!r || !sc) return;
  // V26 Results runs its own timeline (results-v26.ts) and reports its settle point through markSettle
  if (sc.classList.contains('rv26')) {
    shownResult = r.id;
    return;
  }
  const fresh = shownResult !== r.id;
  shownResult = r.id;
  const walletN = sc.querySelector('.res-wallet-n');
  if (fresh) {
    // the reveal (celebrate.css) runs ~1.9 s; a flight that ends later pushes the settle point back
    const flies = r.coins > 0 && !!sc.querySelector('.gain .coin') && !!walletN;
    const ms = reduced() ? 0 : Math.max(REVEAL_MS, flies ? FLIGHT_AT + flightMs(coinsFor(r.coins)) + 150 : 0);
    settle = { id: r.id, at: performance.now() + ms, hold: 0 };
  }
  if (!fresh || reduced()) {
    // the same result drawn again (an equip, a pin): everything shows in place, nothing replays
    if (!fresh) sc.classList.add('res-calm');
    return;
  }
  // V24: the hero (venue art and headline) is the first thing on screen when a rack hands over, so the menu
  // fade (fx enterScreen) keeps its slide but not its opacity on it: no blank frame between table and Results
  holdHero(sc.querySelector('.hero'));
  if (sc.classList.contains('mood-win')) sc.querySelector('.hero')?.insertAdjacentHTML('beforeend', confetti(22));
  const gain = r.coins > 0 ? sc.querySelector('.gain .coin') : null;
  if (!gain || !walletN) return;
  const after = app.data.coins;
  const before = Math.max(0, after - r.coins);
  walletN.textContent = before.toLocaleString();
  window.clearTimeout(flightTimer);
  flightTimer = window.setTimeout(() => {
    if (!sc.isConnected) return;
    // a sheet in front (a venue unlock, a promotion): no coins fly over it, the wallet just shows the total
    if (sheetOpen(app.root)) {
      walletN.textContent = after.toLocaleString();
      return;
    }
    const wallet = sc.querySelector('.res-wallet');
    const coin = wallet?.querySelector('.coin') ?? null;
    let landed = 0;
    const ok = coinFlight(app.root, gain, coin, coinsFor(r.coins), (_i, n) => {
      landed++;
      bump(wallet);
      if (landed === 1) countTo(walletN, before, after, 520);
      if (landed === n) wallet?.classList.add('full');
    });
    if (!ok) walletN.textContent = after.toLocaleString();
  }, FLIGHT_AT);
});
