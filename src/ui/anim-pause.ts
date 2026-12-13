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

if (typeof window !== 'undefined') {
  registerHook('screen-render', (p) => {
    const { screen, app } = p as { screen: string; app: { root: HTMLElement } };
    if (screen === 'match' || !app?.root) return;
    schedule(app.root);
  });
}
