/**
 * Popup arbitration helpers (V13). Two rules keep transient UI from colliding:
 *  1. An app toast raised while a sheet is open sits above the sheet layer and in the free band
 *     above or below the card, so it never hides a sheet title or button and is never dimmed.
 *  2. Match popups that float over the felt take their own row (see `popRow`).
 */
import './toast.css';

export interface Box {
  top: number;
  bottom: number;
}

/**
 * Where a toast of height `h` goes inside a container of height `ch` while a card (`card`) is open:
 * the vertical centre of the larger free band, or the very top when the card leaves no room.
 * Positions are relative to the container; `null` means the card leaves a band that fits it nowhere
 * (the caller keeps the toast on top, over the card edge).
 */
export function toastTop(card: Box, ch: number, h: number, gap = 8): number | null {
  const above = card.top;
  const below = ch - card.bottom;
  const need = h + gap * 2;
  if (above >= need && above >= below) return Math.round(above / 2 - h / 2);
  if (below >= need) return Math.round(card.bottom + below / 2 - h / 2);
  if (above >= need) return Math.round(above / 2 - h / 2);
  return null;
}

/** put the app toast clear of any open sheet (and above it); with no sheet it keeps its normal slot */
export function placeToast(root: HTMLElement, toast: HTMLElement): void {
  const wraps = root.querySelectorAll<HTMLElement>(':scope > .sheet-wrap:not(.closing)');
  const wrap = wraps[wraps.length - 1];
  if (!wrap) {
    toast.classList.remove('over-sheet');
    toast.style.top = '';
    return;
  }
  toast.classList.add('over-sheet');
  toast.style.top = '';
  const rr = root.getBoundingClientRect();
  const card = (wrap.firstElementChild as HTMLElement | null) ?? wrap;
  const cr = card.getBoundingClientRect();
  const th = toast.offsetHeight || 44;
  const top = toastTop({ top: cr.top - rr.top, bottom: cr.bottom - rr.top }, rr.height, th);
  toast.style.top = top === null ? 'calc(var(--sat) + 8px)' : `${Math.max(8, top)}px`;
}
