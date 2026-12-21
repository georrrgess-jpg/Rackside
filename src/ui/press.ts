/**
 * V23 touch feel: ONE delegated pointer listener for every tappable control.
 *
 *   press    .is-pressed on the control while a finger or button is down (iOS paints no :active without a
 *            touch listener), cleared on release, cancel (a scroll took over) or blur
 *   ripple   a <v-rip> grown from the touch point inside .btn (removed when it ends); none under Reduced Motion
 *   haptic   an 8 ms tick when Settings > Haptics is on and the device can vibrate
 *   nope     a short shake on a disabled button (it stays focusable so a tap can explain why)
 *   spring   V24: .v24-spring on a lift, a short overshoot back past rest size (CSS keyframes, transform only)
 *   entrance .v23-in on a screen for its first moments after a screen change: the header sheen and the
 *            one-off button sweeps run from it (ui-v23.css); a re-render of the same screen does not replay them
 *
 * Cost: one getBoundingClientRect per press on a .btn; no per-frame work.
 */
import { registerHook } from './plugins';
// V24: the felt-and-brass menu layer loads here, after every other menu stylesheet (main.ts imports this module last)
import './menu-v24.css';
// V25: epic icons (coin, XP gem, Home mode medals), loaded after everything else
import './gems-v25.css';

const PRESS = '.btn, .icon-btn, .nav-btn, .chip-btn, .tab, .seg button, .hd-wallet, .switch, .mode-tile, button.card, .td-ring, .td-chest, .coin-btn, .un-badge, .goal-line';
/** V24: controls that spring back past their rest size when the finger lifts */
const SPRING = '.btn, .icon-btn, .mode-tile, button.card, .td-ring, .td-chest, .coin-btn, .hd-wallet, .chip-btn, .un-badge';
const OFF = '[disabled], [aria-disabled="true"]';

interface Host {
  root: HTMLElement;
  data: { settings: { haptics?: boolean } };
}
let host: Host | null = null;
let pressed: HTMLElement | null = null;
let lastScreen = '';
let inTimer = 0;

const reduced = (): boolean => document.documentElement.classList.contains('reduced');

/** pure: the ripple's diameter and top-left for a press at (x, y) inside a w x h box */
export function rippleGeom(w: number, h: number, x: number, y: number): { d: number; left: number; top: number } {
  const rx = Math.max(x, w - x);
  const ry = Math.max(y, h - y);
  const d = Math.ceil(2 * Math.hypot(rx, ry));
  return { d, left: Math.round(x - d / 2), top: Math.round(y - d / 2) };
}

function haptic(): void {
  if (!host?.data?.settings?.haptics || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(8);
  } catch {
    /* no vibration here */
  }
}

function ripple(btn: HTMLElement, e: PointerEvent): void {
  if (reduced()) return;
  const r = btn.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return;
  const g = rippleGeom(r.width, r.height, e.clientX - r.left, e.clientY - r.top);
  const el = document.createElement('v-rip');
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = `width:${g.d}px;height:${g.d}px;left:${g.left}px;top:${g.top}px`;
  btn.appendChild(el);
  const done = () => el.remove();
  el.addEventListener('animationend', done, { once: true });
  window.setTimeout(done, 900);
}

/** V24: the release overshoot (a press-down then a spring back up); a fresh press restarts it */
function spring(el: HTMLElement): void {
  if (reduced() || !el.isConnected || !el.matches(SPRING)) return;
  el.classList.remove('v24-spring');
  void el.offsetWidth;
  el.classList.add('v24-spring');
  const done = () => el.classList.remove('v24-spring');
  el.addEventListener('animationend', done, { once: true });
  window.setTimeout(done, 520);
}

function release(e?: Event): void {
  const el = pressed;
  el?.classList.remove('is-pressed');
  pressed = null;
  // a lift (not a cancel: a scroll took over, or focus left) springs the control back
  if (el && e?.type === 'pointerup') spring(el);
}

function onDown(e: PointerEvent): void {
  if (e.button > 0) return;
  const t = e.target as Element | null;
  const el = t?.closest?.(PRESS) as HTMLElement | null;
  if (!el) return;
  release();
  el.classList.remove('v24-spring');
  if (el.matches(OFF)) {
    if (el.classList.contains('btn') && !reduced()) {
      el.classList.remove('v23-nope');
      void el.offsetWidth;
      el.classList.add('v23-nope');
      window.setTimeout(() => el.classList.remove('v23-nope'), 360);
    }
    return;
  }
  pressed = el;
  el.classList.add('is-pressed');
  haptic();
  if (el.classList.contains('btn')) ripple(el, e);
}

/** a screen just changed: mark it for its one-off entrance sheens */
function entered(root: HTMLElement, screen: string): void {
  const changed = screen !== lastScreen;
  lastScreen = screen;
  if (!changed || screen === 'match' || reduced()) return;
  const sc = root.querySelector('.screen:not(.leaving)');
  if (!sc) return;
  sc.classList.add('v23-in');
  window.clearTimeout(inTimer);
  inTimer = window.setTimeout(() => sc.classList.remove('v23-in'), 1800);
}

if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', onDown, { capture: true, passive: true });
  for (const ev of ['pointerup', 'pointercancel', 'dragstart'] as const) document.addEventListener(ev, release, { capture: true, passive: true });
  window.addEventListener('blur', () => release());
  registerHook('screen-render', (p: { screen: string; app: Host }) => {
    if (p?.app) host = p.app;
    if (p?.app?.root) entered(p.app.root, p.screen);
  });
  registerHook('match-start', (p: { app?: Host }) => {
    if (p?.app) host = p.app;
    lastScreen = 'match';
  });
}
