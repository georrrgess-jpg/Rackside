/**
 * Stops iOS's long-press magnifier (the text-selection loupe) and callout menu.
 *
 * Holding a finger on the game (most of all on "Hold to speed up", the power strip, spin ball and fine-aim
 * controls) made iOS Safari start a text selection and show its magnifier, even with `user-select: none` on
 * the page. Two layers stop it:
 *  - CSS (no-loupe.css) turns selection and the callout off on everything except text fields.
 *  - The hold controls cancel `touchstart`, which is what starts the loupe. Their pointer events still fire,
 *    so dragging, holding and double-tapping behave as before. Buttons that act on `click` are left alone.
 * `selectstart` and `contextmenu` are also cancelled outside text fields as a backstop.
 */
import './no-loupe.css';

/** controls driven only by pointer events, where cancelling touchstart is safe */
export const HOLD_CONTROLS = '.ff, .ff-fx, .fine, .power .strip, .spin .cb, .aimwheel, .match-canvas, .table-canvas';

const EDITABLE = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], .selectable';

export function isEditable(t: EventTarget | null): boolean {
  return t instanceof Element && !!t.closest(EDITABLE);
}

export function isHoldControl(t: EventTarget | null): boolean {
  return t instanceof Element && !!t.closest(HOLD_CONTROLS);
}

export function installNoLoupe(doc: Document = document): void {
  doc.addEventListener(
    'touchstart',
    (e) => {
      if (isHoldControl(e.target) && !isEditable(e.target)) e.preventDefault();
    },
    { passive: false, capture: true },
  );
  doc.addEventListener('selectstart', (e) => {
    if (!isEditable(e.target)) e.preventDefault();
  });
  doc.addEventListener('contextmenu', (e) => {
    if (!isEditable(e.target)) e.preventDefault();
  });
}
