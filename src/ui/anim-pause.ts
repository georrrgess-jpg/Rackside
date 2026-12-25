/**
 * V22 (audit item 12): looping CSS animations only run where they can be seen.
 *
 * Menus carry about a hundred `infinite` animations (sheens, twinkles, bobbing art). Most are transform/opacity and
 * cheap while on screen, but the ones on SVG parts and box-shadows restyle and repaint on the main thread every
 * frame, wherever they are. This pauses each loop of the current screen while it is scrolled out of view (the
 * `anim-off` class, see styles.css) and lets it run again as it comes back. A screen that is leaving and a screen
 * under an open sheet are paused in CSS alone (`.screen.leaving *`, `#app:has(> .sheet-wrap) > .screen *`).
 *
 * Cost: one getAnimations() and one IntersectionObserver per screen, taken after the swap has painted.
 */
import { registerHook } from './plugins';

const OFF = 'anim-off';
let io: IntersectionObserver | null = null;
let timers: number[] = [];
let watched = new Set<Element>();

function loops(sc: Element): Element[] {
  const list = typeof sc.getAnimations === 'function' ? sc.getAnimations({ subtree: true }) : [];
  const out = new Set<Element>();
  for (const a of list) {
    // CSS animations only (a class can pause those); Web Animations started from code manage themselves
    if (!('animationName' in a)) continue;
    const fx = a.effect as KeyframeEffect | null;
    if (!fx?.target || fx.getTiming().iterations !== Infinity) continue;
    out.add(fx.target);
  }
  return [...out];
}

/**
 * V26 (MOT-05, PERF-8): hold a screen's decorative loops still (an open sheet covers them, or the menu has been
 * idle long enough to go calm). Only the looping elements get the class, so a sheet opening restyles a few
 * dozen elements, not the whole screen (the old `#app:has(> .sheet-wrap) > .screen *` rule touched ~1,200).
 */
const HOLD = 'anim-hold';
const held = new Map<string, Set<Element>>();
export function holdLoops(sc: Element | null, on: boolean, why = 'sheet'): void {
  const prev = held.get(why);
  if (!on) {
    if (!prev) return;
    held.delete(why);
    const still = new Set<Element>();
    for (const s of held.values()) for (const el of s) still.add(el);
    for (const el of prev) if (!still.has(el)) el.classList.remove(HOLD);
    return;
  }
  if (!sc) return;
  const list = loops(sc);
  const set = prev ?? new Set<Element>();
  for (const el of list) {
    set.add(el);
    el.classList.add(HOLD);
  }
  held.set(why, set);
}

function watch(root: HTMLElement): void {
  const sc = root.querySelector('.screen:not(.leaving)');
  if (!sc || !sc.isConnected || typeof IntersectionObserver === 'undefined') return;
  io ??= new IntersectionObserver(
    (es) => {
      for (const e of es) e.target.classList.toggle(OFF, !e.isIntersecting);
    },
    { root: null, rootMargin: '80px 0px' },
  );
  // a loop that joined after the last scan (a pump filled a card in) is picked up here; ones already watched stay
  for (const el of loops(sc)) {
    if (watched.has(el)) continue;
    watched.add(el);
    io.observe(el);
  }
}

function schedule(root: HTMLElement): void {
  timers.forEach((t) => window.clearTimeout(t));
  // a new screen: forget the old one's targets (they are leaving, and paused by CSS until removed)
  io?.disconnect();
  io = null;
  // anything carried over into the new screen runs again until it is measured afresh
  for (const el of watched) el.classList.remove(OFF);
  watched = new Set();
  // after the swap (the entrance takes ~340 ms) and once more after the idle pumps have filled the screen in
  timers = [420, 1800].map((ms) => window.setTimeout(() => watch(root), ms));
}

/**
 * V26 (PERF-8): a menu left alone for 20 s goes calm: its decorative loops hold still (holdLoops 'calm') until the
 * next touch, key or scroll. Never in a match (the table manages its own frames).
 */
const CALM_MS = 20_000;
let calmTimer = 0;
let calmRoot: HTMLElement | null = null;
function calmOff(): void {
  if (calmRoot?.classList.contains('calm')) {
    calmRoot.classList.remove('calm');
    holdLoops(null, false, 'calm');
  }
}
function calmArm(): void {
  window.clearTimeout(calmTimer);
  calmOff();
  const root = calmRoot;
  if (!root) return;
  calmTimer = window.setTimeout(() => {
    if (root.dataset.screen === 'match' || root.querySelector(':scope > .match') || document.hidden) return;
    root.classList.add('calm');
    // the screen and anything layered over it (story scene, arrival card); #app::before's ambient drift is
    // held by CSS (#app.calm::before in ui-v23.css)
    for (const c of root.children) if (!c.classList.contains('leaving')) holdLoops(c, true, 'calm');
  }, CALM_MS);
}

if (typeof window !== 'undefined') {
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) window.addEventListener(ev, calmArm, { capture: true, passive: true });
  registerHook('screen-render', (p) => {
    const { screen, app } = p as { screen: string; app: { root: HTMLElement } };
    if (app?.root) {
      calmRoot = app.root;
      if (screen !== 'match') calmArm();
    }
  });
  registerHook('match-start', () => {
    window.clearTimeout(calmTimer);
    calmOff();
  });
}

if (typeof window !== 'undefined') {
  registerHook('screen-render', (p) => {
    const { screen, app } = p as { screen: string; app: { root: HTMLElement } };
    if (screen === 'match' || !app?.root) return;
    schedule(app.root);
  });
}
