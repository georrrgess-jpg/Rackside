/**
 * Menu micro-animations: screen entrance and the Results count-up.
 * Menu-only (never runs during a rack) and fully skipped under reduced motion.
 */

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

/** slide/fade a freshly rendered menu screen in (≈220 ms, CSS-driven); fixed bars stay put */
export function enterScreen(root: HTMLElement, reduced: boolean, dir: Dir = 'fade'): void {
  lastNav = performance.now();
  if (reduced) return;
  const sc = root.querySelector('.screen:not(.leaving)') as HTMLElement | null;
  if (!sc) return;
  // a freshly rendered screen has no animation class to restart: skip the synchronous layout the reflow forced
  if (sc.classList.contains('enter')) {
    sc.classList.remove('enter', 'enter-fwd', 'enter-back', 'enter-left', 'enter-right', 'enter-rise', 'enter-fade');
    void sc.offsetWidth;
  }
  sc.classList.add('enter', `enter-${dir}`);
  window.setTimeout(() => sc.classList.remove('enter', `enter-${dir}`), 320);
}

/** sheets slide down and the backdrop fades before removal */
export function closeSheetAnimated(sh: HTMLElement, reduced: boolean): void {
  if (reduced || sh.classList.contains('closing')) {
    sh.remove();
    return;
  }
  sh.classList.add('closing');
  sh.style.pointerEvents = 'none';
  window.setTimeout(() => sh.remove(), 170);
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
    if (!on || row.scrollWidth <= row.clientWidth) return;
    const target = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
    row.scrollLeft = Math.max(0, Math.min(row.scrollWidth - row.clientWidth, target));
  });
}
