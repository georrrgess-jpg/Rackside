/**
 * V26 spin picker (PC-03): tapping the small spin ball opens a big cue ball above the controls, over the lower table.
 * The tip marker follows the finger relatively (no jump on touch-down; 1 px is 0.01 spin), snaps to centre, and stays
 * on the ball (unit circle). Chips set Centre, Follow, Draw, Left and Right. The table aim updates live through set().
 * It closes on release after a drag, on a chip, or on a tap outside; a double tap on the small ball still resets.
 * Transform and opacity only; under Reduced Motion it just appears. The math is pure and tested (tests/v26-hud).
 */
import './spin-picker.css';
import { spinLabel, spinStrength } from '../ui/hud-math';
import { haptic } from '../ui/haptics';

export interface SpinPickerOpts {
  get(): [number, number];
  set(a: number, b: number): void;
  enabled(): boolean;
  still(): boolean;
  /** optional: the cue ball in root coordinates, so the picker never covers the aim's origin */
  cue?(): { x: number; y: number } | null;
}

// ---------------------------------------------------------------- pure helpers

/** spin per pixel of finger travel */
export const SPIN_PER_PX = 0.01;
/** inside this radius the marker snaps to centre */
export const SNAP = 0.07;

/** keep a spin on the cue ball (the unit circle) */
export function clampUnit(a: number, b: number): [number, number] {
  const l = Math.hypot(a, b);
  return l > 1 ? [a / l, b / l] : [a, b];
}

/** snap a spin near the centre to dead centre */
export function snapCentre(a: number, b: number, r = SNAP): [number, number] {
  return Math.hypot(a, b) < r ? [0, 0] : [a, b];
}

/** a relative drag: the spin it started at plus the finger's travel (screen y down is draw), clamped and snapped */
export function spinDrag(start: [number, number], dx: number, dy: number, k = SPIN_PER_PX): [number, number] {
  const [a, b] = snapCentre(...clampUnit(start[0] + dx * k, start[1] - dy * k));
  // two decimals, rounded toward the centre so a clamped spin stays on the ball
  const r2 = (v: number): number => (Math.hypot(a, b) >= 0.999 ? Math.trunc(v * 100) : Math.round(v * 100)) / 100 || 0;
  return [r2(a), r2(b)];
}

/** the quick chips */
export const SPIN_CHIPS: ReadonlyArray<[string, number, number]> = [
  ['Centre', 0, 0],
  ['Follow', 0, 0.7],
  ['Draw', 0, -0.7],
  ['Left', -0.7, 0],
  ['Right', 0.7, 0],
];

/** the picker's ball diameter for a screen: 200 px, scaled down on small screens and short landscape tables */
export function pickerSize(w: number, h: number, slotH: number): number {
  const portrait = h >= w;
  const d = portrait ? Math.min(200, w * 0.52, h * 0.3) : Math.min(180, slotH * 0.52);
  return Math.max(120, Math.round(d));
}

interface R {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Where the picker goes: over the lower table above the controls in portrait (beside the spin column), over the table
 * next to the control column in landscape. If that would cover the cue ball (with a margin), it moves to the other half.
 */
export function pickerPlace(root: { w: number; h: number }, slot: R, size: { w: number; h: number }, side: 'right' | 'left', cue: { x: number; y: number } | null): { left: number; top: number } {
  const portrait = root.h >= root.w;
  const pad = 8;
  let left: number;
  let top: number;
  if (portrait) {
    left = side === 'right' ? slot.left + slot.width - size.w - pad : slot.left + pad;
    top = slot.top + slot.height - size.h - pad;
  } else {
    left = side === 'right' ? slot.left + slot.width - size.w - pad : slot.left + pad;
    top = slot.top + (slot.height - size.h) / 2;
  }
  const hit = (l: number, t: number): boolean => !!cue && cue.x > l - 26 && cue.x < l + size.w + 26 && cue.y > t - 26 && cue.y < t + size.h + 26;
  if (hit(left, top)) {
    if (portrait) top = slot.top + pad;
    else left = side === 'right' ? slot.left + pad : slot.left + slot.width - size.w - pad;
    // still on it (a small table): the other side of the same half
    if (hit(left, top)) left = side === 'right' ? slot.left + pad : slot.left + slot.width - size.w - pad;
  }
  left = Math.max(4, Math.min(root.w - size.w - 4, left));
  top = Math.max(4, Math.min(root.h - size.h - 4, top));
  return { left: Math.round(left), top: Math.round(top) };
}

// ---------------------------------------------------------------- DOM

function readout(a: number, b: number): string {
  const n = spinLabel(a, b);
  return n ? `<b>${n}</b><small>${spinStrength(a, b)}</small>` : '<b>Centre</b><small>no spin</small>';
}

/** wire the picker to a match root; returns a detach function */
export function attachSpinPicker(root: HTMLElement, o: SpinPickerOpts): () => void {
  if (typeof document === 'undefined' || !root?.addEventListener) return () => {};
  let el: HTMLElement | null = null;
  let tip: HTMLElement | null = null;
  let read: HTMLElement | null = null;
  let rad = 100;
  let drag: { id: number; x0: number; y0: number; start: [number, number]; moved: boolean; fromSmall: boolean } | null = null;
  let lastTap = 0;
  let closeTimer = 0;

  const paint = (a: number, b: number): void => {
    if (tip) tip.style.transform = `translate(${(a * rad).toFixed(1)}px, ${(-b * rad).toFixed(1)}px)`;
    if (read) read.innerHTML = readout(a, b);
    el?.classList.toggle('off', Math.hypot(a, b) > 0.05);
  };

  const close = (): void => {
    window.clearTimeout(closeTimer);
    const e = el;
    el = tip = read = null;
    drag = null;
    root.classList.remove('v26-spin-open');
    if (!e) return;
    if (o.still()) e.remove();
    else {
      e.classList.add('out');
      window.setTimeout(() => e.remove(), 160);
    }
  };

  const open = (): void => {
    if (el) return;
    const rr = root.getBoundingClientRect();
    const slotEl = root.querySelector<HTMLElement>('.table-slot');
    const small = root.querySelector<HTMLElement>('.spin');
    if (!slotEl) return;
    const sr = slotEl.getBoundingClientRect();
    const slot = { left: sr.left - rr.left, top: sr.top - rr.top, width: sr.width, height: sr.height };
    const d = pickerSize(rr.width, rr.height, slot.height);
    rad = d / 2 - d * 0.12;
    const portrait = rr.height >= rr.width;
    const side = root.classList.contains('left') ? 'left' : 'right';
    const [a, b] = o.get();
    el = document.createElement('div');
    el.className = `v26-spin${o.still() ? ' still' : ''}${portrait ? '' : ' land'}`;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Spin: drag the tip marker; tap outside to close');
    el.style.cssText = `left:0;top:0;width:${Math.max(d + 20, portrait ? 214 : 196)}px;--d:${d}px`;
    el.innerHTML = `<div class="sp-ball"><i class="sp-grid"></i><i class="sp-tip"></i></div><div class="sp-read">${readout(a, b)}</div><div class="sp-chips">${SPIN_CHIPS.map(([n, x, y]) => `<button type="button" class="sp-chip" data-sp="${x},${y}">${n}</button>`).join('')}</div>`;
    root.appendChild(el);
    // placed once it has its real size (one layout read, at tap time)
    const size = { w: el.offsetWidth, h: el.offsetHeight };
    const at = pickerPlace({ w: rr.width, h: rr.height }, slot, size, side, o.cue?.() ?? null);
    el.style.left = `${at.left}px`;
    el.style.top = `${at.top}px`;
    if (small) {
      const sm = small.getBoundingClientRect();
      el.style.transformOrigin = `${Math.round(sm.left + sm.width / 2 - rr.left - at.left)}px ${Math.round(sm.top + sm.height / 2 - rr.top - at.top)}px`;
    }
    root.classList.add('v26-spin-open');
    tip = el.querySelector('.sp-tip');
    read = el.querySelector('.sp-read');
    paint(a, b);
  };

  const apply = (a: number, b: number): void => {
    const [pa, pb] = o.get();
    o.set(a, b);
    paint(a, b);
    // a detent when the marker lands on centre
    if ((a === 0 && b === 0) !== (pa === 0 && pb === 0) && a === 0 && b === 0) haptic(8);
  };

  const onDown = (e: PointerEvent): void => {
    const t = e.target as Element | null;
    const onSmall = !!t?.closest?.('.spin');
    const inPicker = !!(el && t && el.contains(t));
    if (el && !inPicker && !onSmall) {
      // a tap outside closes the picker and goes no further (it never aims by accident)
      e.stopPropagation();
      e.preventDefault();
      close();
      return;
    }
    if (!onSmall && !inPicker) return;
    if (!o.enabled()) return;
    e.stopPropagation();
    e.preventDefault();
    if (inPicker && t?.closest?.('.sp-chip')) {
      const [x, y] = (t.closest('.sp-chip') as HTMLElement).dataset.sp!.split(',').map(Number);
      apply(x, y);
      el?.querySelectorAll('.sp-chip').forEach((c) => c.classList.toggle('on', c === t.closest('.sp-chip')));
      window.clearTimeout(closeTimer);
      closeTimer = window.setTimeout(close, o.still() ? 0 : 220);
      return;
    }
    if (onSmall) {
      const now = performance.now();
      if (now - lastTap < 300) {
        lastTap = 0;
        apply(0, 0);
        const sp = root.querySelector('.spin');
        sp?.classList.remove('reset');
        void (sp as HTMLElement | null)?.offsetWidth;
        sp?.classList.add('reset');
        close();
        return;
      }
      lastTap = now;
      open();
    }
    if (!el) return;
    try {
      (e.target as Element).setPointerCapture?.(e.pointerId);
    } catch {
      /* capture is best effort */
    }
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, start: o.get(), moved: false, fromSmall: onSmall };
    el.classList.add('drag');
  };

  const onMove = (e: PointerEvent): void => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x0;
    const dy = e.clientY - drag.y0;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    e.stopPropagation();
    const [a, b] = spinDrag(drag.start, dx, dy);
    const [ca, cb] = o.get();
    if (a !== ca || b !== cb) apply(a, b);
  };

  const onUp = (e: PointerEvent): void => {
    if (!drag || drag.id !== e.pointerId) return;
    const moved = drag.moved;
    drag = null;
    el?.classList.remove('drag');
    // a tap on the small ball leaves the picker open; a drag (from either ball) ends with the release
    if (moved) closeTimer = window.setTimeout(close, o.still() ? 0 : 120);
  };

  const onKey = (e: KeyboardEvent): void => {
    if (el && e.key === 'Escape') {
      e.stopPropagation();
      close();
    }
  };

  root.addEventListener('pointerdown', onDown, true);
  root.addEventListener('pointermove', onMove, true);
  root.addEventListener('pointerup', onUp, true);
  root.addEventListener('pointercancel', onUp, true);
  window.addEventListener('keydown', onKey, true);
  return () => {
    close();
    root.removeEventListener('pointerdown', onDown, true);
    root.removeEventListener('pointermove', onMove, true);
    root.removeEventListener('pointerup', onUp, true);
    root.removeEventListener('pointercancel', onUp, true);
    window.removeEventListener('keydown', onKey, true);
  };
}
