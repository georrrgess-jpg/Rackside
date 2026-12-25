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
  /**
   * optional: the far end of the aim guide (the ghost ball, or where the line ends) in root coordinates. With it the
   * picker picks a spot that clears the whole cue-to-target line, so the live guide stays in view while spin changes.
   */
  aim?(): { x: number; y: number } | null;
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

/** what hiding the guide's target costs in pickerPlace, against px of line hidden (more than any line on a phone) */
const GHOST_COST = 2000;

/**
 * V26 fix: a smaller ball when no spot clears the guide in portrait (the break: a straight line up the table), so the
 * card fits in the gap between the target and the cue ball. `overhead` is the card's height beyond the ball; the
 * result is never above `d`, and 0 when even the smallest ball (100: drags are relative, so a smaller ball loses no
 * precision) cannot fit.
 */
export function pickerFitD(d: number, overhead: number, cue: { y: number }, aim: { y: number }): number {
  // the cue-ball margin (26) below, the ghost margin (28) above, and a little air
  const gap = Math.abs(cue.y - aim.y) - 26 - 28 - 8;
  const fit = Math.floor(Math.min(d, gap - overhead));
  return fit >= 100 ? fit : 0;
}

/** V27: does a placement still hide the guide's target (the ghost ball, the rack at the break)? */
export function hidesTarget(at: { cost: number }): boolean {
  return at.cost >= GHOST_COST;
}

/** V27: the compact card's ball (chips beside it, not below): small enough to fit above or below a break line */
export function compactD(d: number, portrait: boolean): number {
  return Math.min(d, portrait ? 104 : 100);
}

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

/** how much of the segment (x0,y0)-(x1,y1) lies inside a rect (Liang-Barsky clip); 0 when it misses */
export function segInRect(x0: number, y0: number, x1: number, y1: number, l: number, t: number, r: number, b: number): number {
  const dx = x1 - x0;
  const dy = y1 - y0;
  let u0 = 0;
  let u1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [x0 - l, r - x0, y0 - t, b - y0];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return 0;
      continue;
    }
    const u = q[i] / p[i];
    if (p[i] < 0) u0 = Math.max(u0, u);
    else u1 = Math.min(u1, u);
    if (u0 > u1) return 0;
  }
  return (u1 - u0) * Math.hypot(dx, dy);
}

/**
 * Where the picker goes: over the lower table above the controls in portrait (beside the spin column), over the table
 * next to the control column in landscape. It never covers the cue ball (with a margin). Given the aim guide's far end
 * it also keeps off the cue-to-target line and the ghost ball: the first candidate spot that clears both wins, else the
 * one that hides the least of the line, and `clear` is false (the card then ghosts while dragging, so the line shows).
 */
export function pickerPlace(root: { w: number; h: number }, slot: R, size: { w: number; h: number }, side: 'right' | 'left', cue: { x: number; y: number } | null, aim: { x: number; y: number } | null = null): { left: number; top: number; clear: boolean; cost: number } {
  const portrait = root.h >= root.w;
  const pad = 8;
  const near = side === 'right' ? slot.left + slot.width - size.w - pad : slot.left + pad;
  const far = side === 'right' ? slot.left + pad : slot.left + slot.width - size.w - pad;
  const low = slot.top + slot.height - size.h - pad;
  const high = slot.top + pad;
  const mid = slot.top + (slot.height - size.h) / 2;
  const spots: Array<[number, number]> = portrait
    ? [[near, low], [far, low], [near, high], [far, high], [near, mid], [far, mid]]
    : [[near, mid], [far, mid], [near, high], [near, low], [far, high], [far, low]];
  // V26 fix: a guide straight up the table (the break) crosses every side spot; the card may sit between the target
  // and the cue ball instead, hiding only the middle of the line
  if (portrait && cue && aim) {
    const between = (cue.y + aim.y) / 2 - size.h / 2;
    spots.push([near, between], [far, between]);
  }
  const fit = ([l, t]: [number, number]): [number, number] => [Math.max(4, Math.min(root.w - size.w - 4, l)), Math.max(4, Math.min(root.h - size.h - 4, t))];
  const onCue = (l: number, t: number): boolean => !!cue && cue.x > l - 26 && cue.x < l + size.w + 26 && cue.y > t - 26 && cue.y < t + size.h + 26;
  // V27: the target is more than the ghost point: the object ball (the whole rack at the break) lies just beyond it
  const reach = 0.15 * Math.max(slot.width, slot.height);
  const spread = reach * 0.4 + 4;
  const len = cue && aim ? Math.hypot(aim.x - cue.x, aim.y - cue.y) || 1 : 1;
  const far2 = cue && aim ? { x: aim.x + ((aim.x - cue.x) / len) * reach, y: aim.y + ((aim.y - cue.y) / len) * reach } : null;
  // the line from the cue ball to the target, plus the ghost ball at its end (a 16 px margin round the card)
  const hides = (l: number, t: number): number => {
    if (!cue || !aim) return 0;
    const m = 16;
    // V26 fix: hiding the target (the ghost ball, the rack at the break) costs more than any length of line
    const ghost = aim.x > l - m - 12 && aim.x < l + size.w + m + 12 && aim.y > t - m - 12 && aim.y < t + size.h + m + 12;
    // the zone widens away from the ghost (a rack is a triangle), so it starts one spread past it: the ghost's own
    // margin covers the near end
    const nx = aim.x + ((aim.x - cue.x) / len) * spread;
    const ny = aim.y + ((aim.y - cue.y) / len) * spread;
    const beyond = !!far2 && segInRect(nx, ny, far2.x, far2.y, l - spread, t - spread, l + size.w + spread, t + size.h + spread) > 0;
    return segInRect(cue.x, cue.y, aim.x, aim.y, l - m, t - m, l + size.w + m, t + size.h + m) + (ghost || beyond ? GHOST_COST : 0);
  };
  let best: { l: number; t: number; cost: number } | null = null;
  for (const s of spots) {
    const [l, t] = fit(s);
    if (onCue(l, t)) continue;
    const cost = hides(l, t);
    if (cost === 0) return { left: Math.round(l), top: Math.round(t), clear: true, cost: 0 };
    if (!best || cost < best.cost) best = { l, t, cost };
  }
  if (best) return { left: Math.round(best.l), top: Math.round(best.t), clear: false, cost: best.cost };
  // a tiny table: every spot touches the cue ball; the default spot, ghosted
  const [l, t] = fit(spots[0]);
  return { left: Math.round(l), top: Math.round(t), clear: false, cost: Number.POSITIVE_INFINITY };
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
  let drag: { id: number; x0: number; y0: number; start: [number, number]; moved: boolean; fromSmall: boolean; wasOpen: boolean } | null = null;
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
    let size = { w: el.offsetWidth, h: el.offsetHeight };
    const cue = o.cue?.() ?? null;
    const aim = o.aim?.() ?? null;
    let at = pickerPlace({ w: rr.width, h: rr.height }, slot, size, side, cue, aim);
    // V26 fix: nothing clears the guide in portrait (the break): a smaller ball, so the card fits between target and cue
    const d2 = !at.clear && portrait && cue && aim ? pickerFitD(d, size.h - d, cue, aim) : 0;
    if (d2 && d2 < d) {
      rad = d2 / 2 - d2 * 0.12;
      el.style.setProperty('--d', `${d2}px`);
      size = { w: el.offsetWidth, h: el.offsetHeight };
      const at2 = pickerPlace({ w: rr.width, h: rr.height }, slot, size, side, cue, aim);
      if (at2.clear || !at.clear) at = at2;
    }
    // V27: the target is still hidden (320x568 portrait, short landscape): the compact card, chips beside a smaller
    // ball, is short enough to sit between the target and the cue ball, or above the line in landscape
    if (cue && aim && hidesTarget(at)) {
      const cd = compactD(d2 || d, portrait);
      el.classList.add('cmp');
      el.style.width = '';
      el.style.setProperty('--d', `${cd}px`);
      const cs = { w: el.offsetWidth, h: el.offsetHeight };
      const at3 = pickerPlace({ w: rr.width, h: rr.height }, slot, cs, side, cue, aim);
      if (at3.cost < at.cost) {
        at = at3;
        rad = cd / 2 - cd * 0.12;
      } else {
        el.classList.remove('cmp');
        el.style.width = `${Math.max(d + 20, portrait ? 214 : 196)}px`;
        el.style.setProperty('--d', `${d2 && d2 < d ? d2 : d}px`);
      }
    }
    // the guide could not be cleared (or is unknown): the card ghosts while the finger drags, so the line shows through
    el.classList.toggle('ghost', !at.clear || !o.aim);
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
      chip(t.closest('.sp-chip') as HTMLElement);
      return;
    }
    const wasOpen = !!el;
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
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, start: o.get(), moved: false, fromSmall: onSmall, wasOpen };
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
    const { moved, fromSmall, wasOpen } = drag;
    drag = null;
    el?.classList.remove('drag');
    // the first tap on the small ball opens the picker and leaves it open; a second tap there closes it (a toggle);
    // a drag (from either ball) ends with the release
    if (moved) closeTimer = window.setTimeout(close, o.still() ? 0 : 120);
    else if (fromSmall && wasOpen) close();
  };

  /** a quick chip: set it, light it, close (pointer and keyboard alike) */
  const chip = (c: HTMLElement): void => {
    if (!el || !o.enabled()) return;
    const [x, y] = c.dataset.sp!.split(',').map(Number);
    apply(x, y);
    el.querySelectorAll('.sp-chip').forEach((b) => b.classList.toggle('on', b === c));
    window.clearTimeout(closeTimer);
    closeTimer = window.setTimeout(close, o.still() ? 0 : 220);
  };
  // keyboard: Enter or Space on a chip arrives as a click with no pointer (detail 0); pointer taps are handled on down
  const onClick = (e: MouseEvent): void => {
    const c = (e.target as Element | null)?.closest?.('.sp-chip') as HTMLElement | null;
    if (!c || !el?.contains(c) || e.detail !== 0) return;
    e.stopPropagation();
    chip(c);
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
  root.addEventListener('click', onClick, true);
  window.addEventListener('keydown', onKey, true);
  return () => {
    close();
    root.removeEventListener('pointerdown', onDown, true);
    root.removeEventListener('pointermove', onMove, true);
    root.removeEventListener('pointerup', onUp, true);
    root.removeEventListener('pointercancel', onUp, true);
    root.removeEventListener('click', onClick, true);
    window.removeEventListener('keydown', onKey, true);
  };
}
