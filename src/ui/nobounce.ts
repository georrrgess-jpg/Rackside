/**
 * Stop iOS from rubber-banding the whole page (or the host frame around it).
 * A touch drag is allowed only when it lands inside an element that can actually scroll further in
 * that direction; everything else (dragging at the top or bottom edge of a list, or on a
 * non-scrolling area) is cancelled before WebKit hands it to the page.
 * The match canvas and controls already use touch-action: none, so play is unaffected.
 */
const SCROLLABLE = /(auto|scroll)/;

function scroller(el: Element | null, root: Element, axis: 'x' | 'y'): HTMLElement | null {
  for (let e = el as HTMLElement | null; e && e !== root.parentElement; e = e.parentElement) {
    if (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA') return e;
    const st = getComputedStyle(e);
    if (axis === 'y' && SCROLLABLE.test(st.overflowY) && e.scrollHeight > e.clientHeight + 1) return e;
    if (axis === 'x' && SCROLLABLE.test(st.overflowX) && e.scrollWidth > e.clientWidth + 1) return e;
  }
  return null;
}

export function installNoBounce(root: HTMLElement): void {
  let sx = 0;
  let sy = 0;
  let start: Element | null = null;
  let axis: 'x' | 'y' | null = null;
  let target: HTMLElement | null = null;
  let lx = 0;
  let ly = 0;
  document.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) return;
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
      lx = sx;
      ly = sy;
      start = e.target as Element;
      axis = null;
      target = null;
    },
    { passive: true },
  );
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length !== 1) return; // pinch-zoom stays with the browser
      const t = e.touches[0];
      // direction of this move (not of the whole gesture), so reversing mid-scroll behaves
      const dx = t.clientX - lx;
      const dy = t.clientY - ly;
      lx = t.clientX;
      ly = t.clientY;
      if (!axis) {
        const tx = t.clientX - sx;
        const ty = t.clientY - sy;
        if (Math.abs(tx) < 3 && Math.abs(ty) < 3) return;
        axis = Math.abs(ty) >= Math.abs(tx) ? 'y' : 'x';
        target = scroller(start, root, axis);
      }
      const el = target;
      if (!el) {
        if (e.cancelable) e.preventDefault();
        return;
      }
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return;
      if (axis === 'y') {
        const atTop = el.scrollTop <= 0;
        const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
        if ((dy > 0 && atTop) || (dy < 0 && atBottom)) {
          if (e.cancelable) e.preventDefault();
        }
      } else {
        const atLeft = el.scrollLeft <= 0;
        const atRight = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;
        if ((dx > 0 && atLeft) || (dx < 0 && atRight)) {
          if (e.cancelable) e.preventDefault();
        }
      }
    },
    { passive: false },
  );
}
