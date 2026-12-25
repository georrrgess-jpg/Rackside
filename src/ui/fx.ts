/**
 * Menu micro-animations: screen entrance and the Results count-up.
 * Menu-only (never runs during a rack) and fully skipped under reduced motion.
 */
import { dressSheet } from './sheet-x';

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

export type Dir = 'fwd' | 'back' | 'left' | 'right' | 'rise' | 'fade';

/** the four bottom-nav destinations sit side by side; everything else drills in from them */
const TAB: Record<string, number> = { home: 0, career: 1, club: 2, shop: 3 };
const DEPTH: Record<string, number> = { home: 0, career: 0, club: 0, shop: 0, academy: 1, nights: 1, settings: 1, results: 2, welcome: 0 };

/** which way a screen change should move: tabs slide sideways, drill-ins push, backs pop, Results rises */
export function screenDir(from: string, to: string): Dir {
  if (!from || from === 'welcome' || to === 'welcome' || from === 'match') return to === 'results' ? 'rise' : 'fade';
  // Results rises in after a rack; coming back to it from a screen opened from Results is a "back"
  if (to === 'results') return from in DEPTH ? 'rise' : 'back';
  if (from === 'results' && !(to in DEPTH)) return 'fwd';
  if (from in TAB && to in TAB) return TAB[to] > TAB[from] ? 'left' : 'right';
  // plugin screens (Ranked, Workshop, Turning Point…) are drill-ins from Play unless listed
  const a = DEPTH[from] ?? 1;
  const b = DEPTH[to] ?? 1;
  if (b > a) return 'fwd';
  if (b < a) return 'back';
  return 'fade';
}

/** when a menu screen last changed: background art builders (idle prewarm) hold off while the player is navigating */
let lastNav = -1e9;
export const menuBusy = (): boolean => performance.now() - lastNav < 900;

/** bottom-nav tab order of a nav action ('nav:career' -> 1); -1 for anything that is not a tab */
export function navTab(act: string): number {
  const [a, b] = act.split(':');
  return a === 'nav' && b in TAB ? TAB[b] : -1;
}

/**
 * A press on a bottom-nav tab navigates on touch-down (pointerdown) instead of waiting for the click:
 * only a primary press, only on a tab that is not already the current one, never during a match.
 * The click that follows the same press is then swallowed (see `navPressSwallows`).
 */
export function navOnPress(act: string, isOn: boolean, screen: string, button = 0): boolean {
  return button === 0 && !isOn && screen !== 'match' && navTab(act) >= 0;
}
/** the click that ends a press which already navigated on pointerdown must not run the action again */
export function navPressSwallows(pressed: { act: string; t: number } | null, act: string, now: number): boolean {
  return !!pressed && pressed.act === act && now - pressed.t < 1500;
}

/** one screen change: the incoming layer slides and fades in, the outgoing layer fades out a little faster */
export interface ScreenMotion {
  /** incoming offset (px) and scale */
  x: number;
  y: number;
  s: number;
  enterMs: number;
  /** the incoming layer stays clear until the outgoing one is nearly gone (fade-through: no doubled text) */
  fadeDelayMs: number;
  fadeMs: number;
  leaveMs: number;
  /** drill-ins and Results keep the list cascade (.enter); tab switches are one layer, no cascade */
  cascade: boolean;
}
export function screenMotion(dir: Dir): ScreenMotion {
  // V24: a true shared axis between tabs (the outgoing tab slides the other way, see leaveDrift) and depth for
  // drill-ins: a pushed screen slides in over one that recedes, a popped one falls away while the parent comes forward
  const base = { y: 0, s: 1, enterMs: 240, fadeDelayMs: 50, fadeMs: 160, leaveMs: 130, cascade: false };
  switch (dir) {
    // V26 (MOT-03): tabs hand over in sequence: the old tab is gone in 120 ms, the new one starts at 80 ms and
    // glides 40 px over 280 ms; the two are never both above 0.4 opacity (see tabExposure)
    case 'left':
      return { ...base, x: 40, enterMs: 280, fadeDelayMs: TAB_IN_AT, fadeMs: 280, leaveMs: 120 };
    case 'right':
      return { ...base, x: -40, enterMs: 280, fadeDelayMs: TAB_IN_AT, fadeMs: 280, leaveMs: 120 };
    case 'fwd':
      return { ...base, x: 56, enterMs: 300, fadeDelayMs: 40, fadeMs: 170, leaveMs: 170, cascade: true };
    case 'back':
      return { ...base, x: -18, s: 0.955, enterMs: 300, fadeDelayMs: 60, fadeMs: 180, leaveMs: 140 };
    case 'rise':
      return { ...base, x: 0, y: 28, s: 0.98, enterMs: 320, fadeMs: 200, cascade: true };
    default:
      return { ...base, x: 0, y: 8, cascade: true };
  }
}

const EASE_SLIDE = 'cubic-bezier(0.16, 1, 0.3, 1)';
/** V26: the tab glide and the old tab's quick ease-in exit */
const EASE_TAB = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
const EASE_TAB_OUT = 'cubic-bezier(0.4, 0, 1, 1)';
const isTab = (d: Dir): boolean => d === 'left' || d === 'right';
/** the new tab starts this soon (ms): early enough that no frame shows neither screen, late enough that the two
 *  are never both above 0.4 opacity (tabExposure, worst ~0.36) */
const TAB_IN_AT = 66;
/** the sticky CTA waits for the content it belongs to (V26: ~200 ms) */
const CTA_HOLD_MS = 200;

/** pure: a cubic-bezier easing as a function of time progress (Newton on x, a few steps are plenty) */
export function bezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (u: number) => ((ax * u + bx) * u + cx) * u;
  const sy = (u: number) => ((ay * u + by) * u + cy) * u;
  return (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let u = t;
    for (let i = 0; i < 8; i++) {
      const d = (3 * ax * u + 2 * bx) * u + cx;
      if (Math.abs(d) < 1e-6) break;
      u -= (sx(u) - t) / d;
      u = Math.min(1, Math.max(0, u));
    }
    return sy(u);
  };
}

/** pure: the outgoing and incoming opacity of a tab switch `t` ms after the tap (tests: never both above 0.4) */
export function tabExposure(t: number, dir: Dir = 'left'): { out: number; in: number } {
  const m = screenMotion(dir);
  const outE = bezier(0.4, 0, 1, 1);
  const inE = bezier(0.2, 0.8, 0.2, 1);
  return { out: 1 - outE(t / m.leaveMs), in: inE((t - m.fadeDelayMs) / m.fadeMs) };
}

/**
 * A top bar inside a column stays put on a tab switch (the wallet does not slide): it only crossfades. On the way
 * out (`leaving`) it stays put for every direction, matching the press pose (pressOut never moves the header).
 */
function movers(part: HTMLElement, dir: Dir, leaving = false): { move: HTMLElement[]; still: HTMLElement[] } {
  // a top bar handed over as a part of its own (its column holds the floating CTA)
  if ((leaving || isTab(dir)) && part.classList.contains('top-bar')) return { move: [], still: [part] };
  if ((leaving || isTab(dir)) && part.classList.contains('column') && part.querySelector(':scope > .top-bar')) {
    const move: HTMLElement[] = [];
    const still: HTMLElement[] = [];
    for (const k of [...part.children] as HTMLElement[]) (k.classList.contains('top-bar') ? still : move).push(k);
    return { move, still };
  }
  return { move: [part], still: [] };
}

/** screens whose outgoing layer was pressed down on touch-down (pressOut): their exit starts from the pressed pose */
const pressedOut = new WeakMap<HTMLElement, Animation[]>();
const PRESS_POSE = 'scale(0.97)';
const PRESS_DIM = 0.78;

/**
 * V26 (MOT-02): the first frame of a navigation tap. The outgoing screen's content sinks to 0.97 and dims at
 * once (transform and opacity only, no layout), so the tap answers on the frame it lands; the new screen is built
 * on the next frame. Fixed bars (the dock, the CTA) are not touched.
 */
export function pressOut(root: HTMLElement): void {
  if (isReduced()) return;
  const sc = root.querySelector('.screen:not(.leaving)') as HTMLElement | null;
  if (!sc || typeof sc.animate !== 'function' || pressedOut.has(sc)) return;
  const anims: Animation[] = [];
  // the header (title, wallet) holds still: only the content under it sinks
  for (const part of slidingParts(sc).parts)
    for (const el of movers(part, 'left', true).move) anims.push(el.animate({ transform: ['none', PRESS_POSE], opacity: [1, PRESS_DIM] }, { duration: 110, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'forwards' }));
  pressedOut.set(sc, anims);
}

/** a press that did not navigate after all (the action changed nothing): the screen springs back */
export function pressBack(root: HTMLElement): void {
  const sc = root.querySelector('.screen:not(.leaving)') as HTMLElement | null;
  const a = sc ? pressedOut.get(sc) : undefined;
  if (!sc || !a) return;
  pressedOut.delete(sc);
  a.forEach((x) => x.reverse());
}

/**
 * V26 (MOT-07): play the entrance of a screen that is already on screen (the menu under the title sequence):
 * the header drops in, the hero springs, cards deal in 38 ms steps and the dock rises. Returns its length (ms).
 */
export function replayEntrance(sc: HTMLElement): number {
  if (isReduced() || typeof sc.animate !== 'function') return 0;
  const { parts, fixed } = slidingParts(sc);
  let n = 0;
  const kids: HTMLElement[] = [];
  for (const p of parts) {
    if (p.classList.contains('column')) kids.push(...([...p.children] as HTMLElement[]));
    else kids.push(p);
  }
  for (const k of kids) {
    if (k.classList.contains('top-bar')) {
      k.animate({ transform: ['translate3d(0, -18px, 0)', 'none'], opacity: [0, 1] }, { duration: 360, easing: EASE_DEAL, fill: 'backwards' });
      continue;
    }
    const d = 60 + staggerDelay(n++);
    const hero = n === 1;
    k.animate({ transform: [hero ? 'translate3d(0, 26px, 0) scale(0.94)' : 'translate3d(0, 22px, 0) scale(0.985)', 'none'] }, { duration: hero ? 520 : 420, delay: d, easing: EASE_DEAL, fill: 'backwards' });
    k.animate({ opacity: [0, 1] }, { duration: 260, delay: d, easing: 'ease-out', fill: 'backwards' });
  }
  const nav = sc.querySelector(':scope > .bottom-nav') as HTMLElement | null;
  nav?.animate({ transform: ['translate3d(0, 110%, 0)', 'none'] }, { duration: 460, delay: 140, easing: EASE_DEAL, fill: 'backwards' });
  for (const f of fixed) f.animate({ transform: ['translate3d(0, 24px, 0)', 'none'], opacity: [0, 1] }, { duration: 380, delay: 260, easing: EASE_DEAL, fill: 'backwards' });
  return 60 + staggerDelay(Math.max(0, n - 1)) + 520;
}
/** a screen that is sliding in: its running animations, so a fast second tap or a re-render can take over mid-way */
interface Entering {
  anims: Animation[];
  dir: Dir;
  stagger?: boolean;
}
const entering = new WeakMap<HTMLElement, Entering>();
/** when the last animated screen swap started (deferPastSwap) */
let swapAt = -1e9;

/**
 * Run non-critical work (canvas fills from cache, bakes) after the first frame of a screen swap has been
 * produced, so the tap paints at once; outside a swap it runs now. The incoming layer is still clear for its
 * first ~60 ms (fade-through), so work done here lands before it shows.
 */
export function deferPastSwap(fn: () => void): void {
  if (performance.now() - swapAt > 260 || typeof requestAnimationFrame !== 'function') return fn();
  requestAnimationFrame(() => window.setTimeout(fn, 0));
}

/**
 * The parts of a screen that slide: its flow children as whole layers (the column, the Home band, a top bar).
 * A column that holds a fixed floating CTA cannot take a transform (the CTA would ride along and jump), so its
 * own children slide instead and the CTA only fades. Fixed bars (the nav) are never touched.
 */
function slidingParts(sc: HTMLElement): { parts: HTMLElement[]; fixed: HTMLElement[] } {
  const parts: HTMLElement[] = [];
  const fixed: HTMLElement[] = [];
  for (const el of [...sc.children] as HTMLElement[]) {
    if (el.classList.contains('bottom-nav') || el.classList.contains('rotate-card')) continue;
    if (el.classList.contains('sticky-cta')) fixed.push(el);
    else if (el.querySelector(':scope > .sticky-cta')) {
      for (const k of [...el.children] as HTMLElement[]) (k.classList.contains('sticky-cta') ? fixed : parts).push(k);
    } else parts.push(el);
  }
  return { parts, fixed };
}

/**
 * Slide/fade a freshly rendered menu screen in (~220 ms). Web Animations on one layer per part (the column,
 * the Home band), transform and opacity only, so the compositor runs it and nothing restyles at the end.
 */
export function enterScreen(root: HTMLElement, reduced: boolean, dir: Dir = 'fade', opts: { lazy?: boolean } = {}): void {
  lastNav = performance.now();
  if (reduced) return;
  const sc = root.querySelector('.screen:not(.leaving)') as HTMLElement | null;
  if (!sc) return;
  // V27: a screen that opens at its top builds its far-below-the-fold sections lazily (.cv-lazy: content-visibility
  // auto) through the slide, then in full once it has settled, so the tap only styles and lays out what shows
  if (opts.lazy) {
    sc.classList.add('cv-lazy');
    window.setTimeout(() => sc.classList.remove('cv-lazy'), LAZY_MS);
  }
  const m = screenMotion(dir);
  const key = root.dataset.screen ?? '';
  // V26 (MOT-01): Results stages its own reveal (results-v26): no cascade class and no dealt cards here, or the
  // two would fight and its cards would show, vanish and show again
  const results = key === 'results' || sc.classList.contains('results');
  // drill-ins keep the list cascade and the hero sheen (.enter); a freshly rendered screen has no class to restart
  if (m.cascade && !results) {
    if (sc.classList.contains('enter')) {
      sc.classList.remove('enter', 'enter-fwd', 'enter-back', 'enter-left', 'enter-right', 'enter-rise', 'enter-fade');
      void sc.offsetWidth;
    }
    sc.classList.add('enter', `enter-${dir}`);
    window.setTimeout(() => sc.classList.remove('enter', `enter-${dir}`), 340);
  }
  if (typeof sc.animate !== 'function') return;
  swapAt = performance.now();
  // V23: a screen's first showing (and every drill-in) deals its cards in one after another
  const stagger = !results && (!shownOnce.has(key) || dir === 'fwd' || dir === 'rise');
  shownOnce.add(key);
  animateIn(sc, dir, 0, stagger);
}

/** how long an entering screen keeps its far sections lazy (past the slide and its card deal) */
export const LAZY_MS = 900;
/** screens already shown this session: only a first showing (or a drill-in) staggers its cards */
const shownOnce = new Set<string>();

/** pure: the stagger for the i-th card of a first showing (ms); the tail rides with the last staggered card */
export function staggerDelay(i: number): number {
  return Math.min(i, STAGGER_MAX) * STAGGER_MS;
}
const STAGGER_MS = 38;
const STAGGER_MAX = 7;
const EASE_DEAL = 'cubic-bezier(0.22, 1.1, 0.36, 1)';

function animateIn(sc: HTMLElement, dir: Dir, elapsed: number, stagger = false): void {
  const m = screenMotion(dir);
  const { parts, fixed } = slidingParts(sc);
  const from = `translate3d(${m.x}px, ${m.y}px, 0)${m.s !== 1 ? ` scale(${m.s})` : ''}`;
  const anims: Animation[] = [];
  // a column deals its children (cards) in, each a little later and from a little lower; other parts slide whole
  // (a column that holds the floating CTA already hands its children over as parts)
  let dealt = 0;
  const deal = `translate3d(${m.x}px, ${m.y + 16}px, 0) scale(${Math.min(m.s, 0.985)})`;
  const tab = isTab(dir);
  // V26 (MOT-03): between two screens that both carry the header wallet, the wallet does not blink: the old one
  // hides at once and the new one shows at full strength from the first frame (gliding the few px it moved)
  const oldWallet = tab ? (sc.parentElement?.querySelector(':scope > .screen.leaving .top-bar > .hd-wallet') as HTMLElement | null) : null;
  const headerIn = (bar: HTMLElement): void => {
    const w = oldWallet ? (bar.querySelector(':scope > .hd-wallet') as HTMLElement | null) : null;
    const fade = { duration: Math.round(m.fadeMs * 0.7), delay: m.fadeDelayMs, easing: 'ease-out', fill: 'backwards' as FillMode };
    if (!w || !oldWallet) {
      anims.push(bar.animate({ opacity: [0, 1] }, fade));
      return;
    }
    for (const c of [...bar.children] as HTMLElement[]) if (c !== w) anims.push(c.animate({ opacity: [0, 1] }, fade));
    // V27: measured in the first frame's rAF (before that frame's style, layout and paint), not in the tap: the
    // read would force a whole-screen layout inside the tap task. Nothing paints between, so no frame is lost
    const glide = (): void => {
      if (!w.isConnected || !oldWallet.isConnected || entering.get(sc)?.anims !== anims) return;
      const a = oldWallet.getBoundingClientRect();
      const b = w.getBoundingClientRect();
      oldWallet.style.visibility = 'hidden';
      const dx = a.right - b.right;
      const dy = a.top - b.top;
      if (Math.abs(dx) <= 0.5 && Math.abs(dy) <= 0.5) return;
      const g = w.animate({ transform: [`translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`, 'none'] }, { duration: m.enterMs, easing: EASE_TAB });
      if (elapsed > 0) g.currentTime = elapsed;
      anims.push(g);
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(glide);
    else glide();
  };
  for (const el of parts) {
    const kids = !stagger ? null : el.classList.contains('column') ? ([...el.children] as HTMLElement[]) : el.parentElement !== sc ? [el] : null;
    if (kids?.length) {
      for (const k of kids) {
        if (oldWallet && k.classList.contains('top-bar')) {
          headerIn(k);
          continue;
        }
        const d = staggerDelay(dealt++);
        anims.push(k.animate({ transform: [deal, 'none'] }, { duration: m.enterMs + 160, delay: d, easing: EASE_DEAL, fill: 'backwards' }));
        anims.push(k.animate({ opacity: [0, 1] }, { duration: m.fadeMs + 60, delay: m.fadeDelayMs + d, easing: 'ease-out', fill: 'backwards' }));
      }
      continue;
    }
    const { move, still } = movers(el, dir);
    for (const k of move) {
      // tabs: the glide starts with the fade (80 ms in), held at its start pose until then
      anims.push(k.animate({ transform: [from, 'none'] }, tab ? { duration: m.enterMs, delay: m.fadeDelayMs, easing: EASE_TAB, fill: 'backwards' } : { duration: m.enterMs, easing: EASE_SLIDE }));
      anims.push(k.animate({ opacity: [0, 1] }, { duration: m.fadeMs, delay: m.fadeDelayMs, easing: tab ? EASE_TAB : 'ease-out', fill: 'backwards' }));
    }
    for (const k of still) headerIn(k);
  }
  const ctaHold = dir === 'rise' ? 0 : CTA_HOLD_MS;
  for (const el of fixed) anims.push(el.animate({ opacity: [0, 1], transform: ['translate3d(0, 10px, 0)', 'none'] }, { duration: m.fadeMs + 40, delay: m.fadeDelayMs + ctaHold, easing: EASE_TAB, fill: 'backwards' }));
  if (elapsed > 0) anims.forEach((a) => (a.currentTime = elapsed));
  entering.set(sc, { anims, dir, stagger });
}

/**
 * A screen re-rendered in place while it is still sliding in (a plugin's after() that re-renders, a tap on a
 * chip mid-slide) picks the slide up where the old element was, instead of snapping to full opacity.
 */
export function carryEnter(from: HTMLElement | null, to: HTMLElement | null): void {
  if (!from || !to || typeof to.animate !== 'function') return;
  const e = entering.get(from);
  if (!e) return;
  entering.delete(from);
  // the animation's own clock, not the wall clock: a swap whose first frame has not been produced yet (a re-render
  // from inside the same task) is still at 0, like the outgoing fade it is paired with
  const elapsed = Number(e.anims[0]?.currentTime ?? 0) || 0;
  const m = screenMotion(e.dir);
  if (elapsed >= m.enterMs + (e.stagger ? STAGGER_MAX * STAGGER_MS + 160 : 0)) return;
  e.anims.forEach((a) => a.cancel());
  animateIn(to, e.dir, elapsed, e.stagger);
}

/**
 * The outgoing screen stays where it is in the DOM (no detach: its layout, paint and scroll position are kept)
 * and fades out as one layer. A screen that was still sliding in leaves from its current opacity, so fast
 * repeated taps never flash. Removed when the fade ends.
 */
export function leaveScreen(old: HTMLElement, dir: Dir): void {
  const m = screenMotion(dir);
  let from = 1;
  const running = entering.get(old)?.anims;
  if (running) {
    // anims run [transform, opacity] per part: the first part's opacity is where the fade has got to
    const probe = (running[1]?.effect as KeyframeEffect | null)?.target as HTMLElement | null;
    if (probe && running.some((a) => a.playState === 'running')) from = Math.max(0, Math.min(1, Number(getComputedStyle(probe).opacity) || 0));
    running.forEach((a) => a.cancel());
    entering.delete(old);
  }
  old.classList.remove('enter', 'enter-fwd', 'enter-back', 'enter-left', 'enter-right', 'enter-rise', 'enter-fade');
  old.classList.add('leaving', `leave-${dir}`);
  // V27: the outgoing layer's loops are held (.leave-hold) a frame later, not in the tap: the hold restyles every
  // element of the old screen, which would otherwise land in the same task as the incoming screen's build
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => window.setTimeout(() => old.isConnected && old.classList.add('leave-hold'), 0));
  old.setAttribute('aria-hidden', 'true');
  old.inert = true;
  const done = () => old.remove();
  if (typeof old.animate !== 'function' || from <= 0.02) return done();
  const pressed = pressedOut.get(old);
  pressedOut.delete(old);
  // a pressed-down screen's content is already dimmed (pressOut, the header is not): each content part keeps
  // that dim (below) while the layer fades from where it is, so nothing brightens
  const ms = Math.max(60, Math.round(m.leaveMs * from));
  // opacity only, one layer: the incoming screen carries the direction; no transform on a layer that still
  // holds fixed bars (they would ride along)
  const a = old.animate({ opacity: [from, 0] }, { duration: ms, easing: isTab(dir) ? EASE_TAB_OUT : 'ease-out', fill: 'forwards' });
  a.finished.then(done, done);
  // V23: the outgoing content drifts back a touch the way it is leaving (its flow parts only, never the layer
  // that holds the fixed bars), so the swap reads as one motion rather than a cut. V26: a screen pressed down on
  // touch-down (pressOut) leaves from that pose, and a tab's top bar stays where it is
  const drift = leaveDrift(dir);
  const start = pressed ? PRESS_POSE : 'none';
  if (drift || pressed) {
    for (const part of slidingParts(old).parts) {
      const { move } = movers(part, dir, true);
      for (const el of move) {
        const pose = start;
        el.animate(
          { transform: [pose, `${drift ?? ''}${pressed ? ` ${PRESS_POSE}` : ''}`.trim() || 'none'], ...(pressed ? { opacity: [PRESS_DIM, PRESS_DIM] } : {}) },
          { duration: ms, easing: dir === 'back' ? 'cubic-bezier(0.4, 0, 0.9, 0.6)' : isTab(dir) ? EASE_TAB_OUT : 'cubic-bezier(0.3, 0, 0.8, 0.5)', fill: 'forwards' },
        );
      }
    }
  }
  // the press pose hands over to the exit in the same frame (the new animations start where it is)
  pressed?.forEach((x) => x.cancel());
  // a hidden tab may never finish the animation: the layer must still go (a new swap drops it sooner)
  window.setTimeout(done, ms + 1000);
}

/** pure: where the outgoing content goes: tabs share one axis, a push recedes into depth, a pop falls away */
export function leaveDrift(dir: Dir): string | null {
  const m = screenMotion(dir);
  switch (dir) {
    case 'left':
    case 'right':
      // V26: 28 px the way the tab is going
      return `translate3d(${Math.round(-Math.sign(m.x) * 28)}px, 0px, 0)`;
    case 'fwd':
      return 'translate3d(-22px, 0px, 0) scale(0.94)';
    case 'back':
      return 'translate3d(64px, 0px, 0)';
    case 'rise':
      return 'translate3d(0px, -8px, 0) scale(0.985)';
    default: {
      const y = Math.round(-m.y * 0.5);
      return y ? `translate3d(0px, ${y}px, 0)` : null;
    }
  }
}

const isReduced = (): boolean => typeof document !== 'undefined' && document.documentElement.classList.contains('reduced');
const EASE_SHEET_IN = 'cubic-bezier(0.2, 1, 0.3, 1.06)';

/**
 * V26 (MOT-05/06): THE way a sheet leaves. The panel sinks 24 px and fades over 220 ms (ease-in) while the
 * backdrop fades over 200 ms; the wrap is inert from the first frame (a second tap cannot land on it) and is
 * removed when the panel is gone. `then` runs at once (the follow-up UI may render under the closing sheet:
 * App.render keeps a `.sheet-wrap.closing` until it removes itself). Under Reduced Motion it is removed at once.
 */
export function dismissSheet(wrap: Element | null, then?: () => void): void {
  const w = wrap as HTMLElement | null;
  if (!w || !w.isConnected || w.classList.contains('closing')) {
    if (w && !w.classList.contains('closing')) w.remove();
    then?.();
    return;
  }
  const panel = w.querySelector<HTMLElement>(':scope > .sheet') ?? (w.firstElementChild as HTMLElement | null);
  const done = () => w.remove();
  if (isReduced() || typeof w.animate !== 'function') {
    done();
    then?.();
    return;
  }
  w.classList.add('closing');
  w.style.pointerEvents = 'none';
  w.inert = true;
  w.removeAttribute('aria-modal');
  // hand the release over to Web Animations (the CSS entrance may still be running: start from where it is)
  const from = Math.max(0, Math.min(1, Number(getComputedStyle(w).opacity) || 1));
  w.getAnimations().forEach((a) => a.cancel());
  panel?.getAnimations().forEach((a) => a.cancel());
  w.style.animation = 'none';
  if (panel) panel.style.animation = 'none';
  const back = w.animate({ opacity: [from, 0] }, { duration: 200, easing: 'ease-in', fill: 'forwards' });
  const sink = panel?.animate({ transform: ['none', 'translate3d(0, 24px, 0) scale(0.985)'], opacity: [1, 0] }, { duration: 220, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' });
  (sink ?? back).finished.then(done, done);
  // a hidden tab may never finish the animation: the wrap must still go
  window.setTimeout(done, 700);
  then?.();
}

/**
 * V26: replace one open sheet with another without a backdrop flash: the backdrop stays, the old panel slides
 * down 16 px and fades (140 ms), and the new panel springs up in its place. `html` is the new `.sheet-wrap`
 * markup (or just its panel); returns the wrap that now holds the new panel.
 */
export function swapSheet(old: Element, html: string): HTMLElement | null {
  const w = old as HTMLElement;
  const tpl = document.createElement('template');
  tpl.innerHTML = html.trim();
  const first = tpl.content.firstElementChild as HTMLElement | null;
  if (!first) return null;
  const incomingWrap = first.classList.contains('sheet-wrap') ? first : null;
  const panel = (incomingWrap ? (incomingWrap.querySelector(':scope > .sheet') ?? incomingWrap.firstElementChild) : first) as HTMLElement | null;
  if (!panel) return null;
  if (!w?.isConnected) {
    if (!incomingWrap) return null;
    document.getElementById('app')?.appendChild(incomingWrap);
    return incomingWrap;
  }
  // the wrap keeps its place (and its backdrop); it takes the new wrap's identity
  if (incomingWrap) {
    for (const a of [...w.attributes]) if (a.name !== 'class' && a.name !== 'style') w.removeAttribute(a.name);
    for (const a of [...incomingWrap.attributes]) if (a.name !== 'class' && a.name !== 'style') w.setAttribute(a.name, a.value);
    w.className = incomingWrap.className;
  }
  w.style.animation = 'none';
  const outgoing = [...w.children] as HTMLElement[];
  const reduced = isReduced() || typeof w.animate !== 'function';
  panel.style.animation = 'none';
  if (reduced) {
    outgoing.forEach((e) => e.remove());
    w.appendChild(panel);
    dressSheet(w, panel);
    return w;
  }
  for (const o of outgoing) {
    o.style.position = 'absolute';
    o.style.pointerEvents = 'none';
    o.setAttribute('aria-hidden', 'true');
    o.animate({ transform: ['none', 'translate3d(0, 16px, 0)'], opacity: [1, 0] }, { duration: 140, easing: 'ease-in', fill: 'forwards' }).finished.then(
      () => o.remove(),
      () => o.remove(),
    );
    window.setTimeout(() => o.remove(), 600);
  }
  w.appendChild(panel);
  dressSheet(w, panel);
  panel.animate({ transform: ['translate3d(0, 28px, 0) scale(0.97)', 'none'], opacity: [0, 1] }, { duration: 320, delay: 70, easing: EASE_SHEET_IN, fill: 'backwards' });
  return w;
}

/** sheets slide down and the backdrop fades before removal */
export function closeSheetAnimated(sh: HTMLElement, reduced: boolean): void {
  if (reduced) {
    sh.remove();
    return;
  }
  dismissSheet(sh);
}

/** tick every [data-count] number up from 0 and fill [data-fill] bars from their start width */
export function animateResults(root: HTMLElement, reduced: boolean): void {
  const nums = [...root.querySelectorAll<HTMLElement>('[data-count]')];
  const bars = [...root.querySelectorAll<HTMLElement>('[data-fill]')];
  if (reduced) return;
  const dur = 900;
  const delay = 220;
  nums.forEach((el) => (el.textContent = `${el.dataset.prefix ?? ''}0`));
  bars.forEach((b) => {
    b.style.transition = 'none';
    b.style.width = `${b.dataset.from ?? 0}%`;
  });
  const t0 = performance.now() + delay;
  const tick = (t: number) => {
    if (!root.isConnected) return;
    const k = Math.max(0, Math.min(1, (t - t0) / dur));
    const e = easeOut(k);
    nums.forEach((el) => {
      const to = Number(el.dataset.count) || 0;
      el.textContent = `${el.dataset.prefix ?? ''}${Math.round(to * e).toLocaleString()}`;
    });
    if (k < 1) requestAnimationFrame(tick);
    else nums.forEach((el) => el.classList.add('counted'));
  };
  requestAnimationFrame(tick);
  window.setTimeout(() => {
    bars.forEach((b) => {
      b.style.transition = 'width 1s cubic-bezier(0.2, 0.8, 0.2, 1)';
      b.style.width = `${b.dataset.fill}%`;
    });
  }, delay + 120);
}

/** in-screen changes (Club tabs, filters, Career venues): only the content below the tab or chip bar fades in */
export function tabFade(root: HTMLElement, reduced: boolean): void {
  if (reduced) return;
  const sc = root.querySelector('.screen:not(.leaving)') as HTMLElement | null;
  if (!sc) return;
  if (sc.classList.contains('tabfade')) {
    sc.classList.remove('tabfade');
    void sc.offsetWidth;
  }
  sc.classList.add('tabfade');
  window.setTimeout(() => sc.classList.remove('tabfade'), 260);
}

/**
 * V26 (MOT-10): in-screen tabs and segmented controls glide their selection instead of jumping. Before the tap's
 * action re-renders the screen, captureSel notes where the lit jewel sat in its row; glideSel then lays one
 * transient pill under the new row's selected button and slides it (translateX + scaleX, a 260 ms spring) from
 * the old place to the new. The pill is removed when it lands; the button's own jewel shows again.
 */
export interface SelCap {
  cls: 'tabs' | 'seg';
  label: string;
  x: number;
  w: number;
}
const SEL_ON = ':scope > .on, :scope > [aria-checked="true"]';
export function captureSel(t: HTMLElement): SelCap | null {
  if (isReduced()) return null;
  const g = t.closest('.tabs, .seg') as HTMLElement | null;
  if (!g || !g.closest('.screen') || t.parentElement !== g) return null;
  const on = g.querySelector(SEL_ON) as HTMLElement | null;
  if (!on || on === t) return null;
  const gr = g.getBoundingClientRect();
  const r = on.getBoundingClientRect();
  return { cls: g.classList.contains('tabs') ? 'tabs' : 'seg', label: g.getAttribute('aria-label') ?? '', x: r.left - gr.left, w: r.width };
}
export function glideSel(root: HTMLElement, cap: SelCap | null): void {
  if (!cap || isReduced()) return;
  const sc = root.querySelector('.screen:not(.leaving)');
  const g = sc ? ([...sc.querySelectorAll(`.${cap.cls}`)] as HTMLElement[]).find((e) => (e.getAttribute('aria-label') ?? '') === cap.label) : undefined;
  const on = g?.querySelector(SEL_ON) as HTMLElement | null | undefined;
  if (!g || !on || typeof on.animate !== 'function') return;
  const gr = g.getBoundingClientRect();
  const r = on.getBoundingClientRect();
  if (r.width < 1 || cap.w < 1) return;
  const x = r.left - gr.left;
  if (Math.abs(x - cap.x) < 1) return;
  const pill = document.createElement('i');
  pill.className = 'sel-glide';
  pill.setAttribute('aria-hidden', 'true');
  pill.style.cssText = `left:${(x - g.clientLeft).toFixed(1)}px;top:${(r.top - gr.top - g.clientTop).toFixed(1)}px;width:${r.width.toFixed(1)}px;height:${r.height.toFixed(1)}px`;
  g.classList.add('sel-gliding');
  g.prepend(pill);
  const a = pill.animate({ transform: [`translate3d(${(cap.x - x).toFixed(1)}px, 0, 0) scaleX(${(cap.w / r.width).toFixed(3)})`, 'none'] }, { duration: 260, easing: 'cubic-bezier(0.3, 1.3, 0.5, 1)' });
  // the label lights as the jewel arrives (it reads dark-on-dark while the jewel is still on its way)
  on.animate({ opacity: [0.55, 1] }, { duration: 200, delay: 40, easing: 'ease-out', fill: 'backwards' });
  const end = (): void => {
    pill.remove();
    g.classList.remove('sel-gliding');
  };
  a.finished.then(end, end);
  window.setTimeout(end, 900);
}

/**
 * Focus an element for screen readers and keyboards without painting a focus ring after a tap.
 * The ring comes back as soon as the player uses the keyboard (Tab or arrows).
 */
export function softFocus(el: HTMLElement | null | undefined): void {
  if (!el) return;
  el.setAttribute('data-soft', '');
  try {
    el.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
  } catch {
    el.focus();
  }
  el.addEventListener('blur', () => el.removeAttribute('data-soft'), { once: true });
}
let keyWatch = false;
export function watchKeyboardFocus(): void {
  if (keyWatch) return;
  keyWatch = true;
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' || e.key.startsWith('Arrow')) document.querySelectorAll('[data-soft]').forEach((n) => n.removeAttribute('data-soft'));
  });
}

/** keep the selected chip of a horizontal chip row in view (Career venues, Club filters) */
export function revealSelectedChip(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('.chip-row').forEach((row) => {
    const on = row.querySelector<HTMLElement>('.chip-btn.on');
    // V22: the first chip needs no scrolling (rows are freshly rendered, at 0), and asking would force a layout of the whole
    // new screen inside the tap (~50-100 ms at 4x CPU on the Studio)
    if (!on || on === row.firstElementChild) return;
    if (row.scrollWidth <= row.clientWidth) return;
    const target = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
    row.scrollLeft = Math.max(0, Math.min(row.scrollWidth - row.clientWidth, target));
  });
}
