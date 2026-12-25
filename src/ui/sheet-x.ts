/**
 * V26 sheet chrome (M11, MOT-05): one MutationObserver for every sheet, in menus and in matches.
 *
 *  - Every sheet gets the same 44 px round close button (.sheet-x) in its top corner, wired to the sheet's own
 *    close action (close-sheet, or the sheet's existing *-close button). A sheet that is a real choice opts out
 *    with data-nox (confirms, Reset); in a match, a sheet with no way to close it is a choice too.
 *  - While a sheet is open, the screen under it holds its decorative loops still (anim-pause holdLoops), and lets
 *    them run again once the last sheet has gone.
 *
 * Cost: childList observers on #app and on the match root only (never the subtree, so HUD updates cost nothing).
 */
import { holdLoops } from './anim-pause';
import './sheet-x.css';

/** data-sheet values that are a decision, never dismissed by a corner X */
const CHOICE = new Set(['confirm', 'reset', 'import', 'lesson', 'encounter', 'tp-compare', 'ws-done', 'rack-over', 'tutorial']);
const CLOSE_ACTS = /^(close-sheet|now-playing-close|[a-z-]+-close|[a-z-]+:close)$/;

/** pure: what a sheet's corner X does, or null for a sheet that keeps no X (a choice, or it has one) */
export function sheetXAction(o: { nox: boolean; kind: string; inMatch: boolean; acts: string[]; hasIconClose: boolean }): string | null {
  if (o.nox || o.hasIconClose || CHOICE.has(o.kind)) return null;
  const own = o.acts.find((a) => CLOSE_ACTS.test(a));
  // in a match a sheet with no close of its own is a decision (lesson result, encounter, retake): no X
  if (o.inMatch && !own) return null;
  return own ?? 'close-sheet';
}

const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';

function dress(wrap: HTMLElement, into?: HTMLElement): void {
  if (wrap.dataset.xd || wrap.classList.contains('closing')) return;
  wrap.dataset.xd = '1';
  const panel = (into ?? wrap.querySelector(':scope > .sheet') ?? wrap.firstElementChild) as HTMLElement | null;
  if (!panel || panel.querySelector(':scope > .sheet-x')) return;
  const acts = [...panel.querySelectorAll<HTMLElement>('[data-act]')].map((b) => b.dataset.act ?? '');
  const hasIconClose = !!panel.querySelector('.icon-btn[data-act*="close"], [aria-label="Close"].icon-btn, .sheet-close, .rv-close');
  const kind = wrap.dataset.sheet ?? '';
  const act = sheetXAction({ nox: wrap.hasAttribute('data-nox'), kind, inMatch: !!wrap.closest('.match'), acts, hasIconClose });
  if (!act) {
    if (!wrap.hasAttribute('data-nox')) {
      wrap.setAttribute('data-nox', '');
      wrap.dataset.noxAuto = '1';
    }
    return;
  }
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'sheet-x';
  b.dataset.act = act;
  b.setAttribute('aria-label', 'Close');
  b.innerHTML = ICON;
  panel.classList.add('has-x');
  panel.prepend(b);
}

/**
 * Re-dress a wrap whose panel was swapped in place (fx swapSheet keeps the wrap, so the observers never see it):
 * the new panel gets its own X, or the wrap its data-nox, by the same rules as a freshly opened sheet.
 */
export function dressSheet(wrap: HTMLElement, panel?: HTMLElement): void {
  delete wrap.dataset.xd;
  if (wrap.dataset.noxAuto) {
    wrap.removeAttribute('data-nox');
    delete wrap.dataset.noxAuto;
  }
  dress(wrap, panel);
}

let holdFrame = 0;
function syncHold(app: HTMLElement): void {
  if (holdFrame) return;
  // after the frame that opened or closed the sheet has painted: the loop scan must not land in the tap's frame
  holdFrame = requestAnimationFrame(() =>
    window.setTimeout(() => {
      holdFrame = 0;
      const open = app.querySelector(':scope > .sheet-wrap:not(.closing)');
      holdLoops(null, false, 'sheet');
      if (open) holdLoops(app.querySelector(':scope > .screen:not(.leaving)'), true, 'sheet');
    }, 0),
  );
}

let watched: HTMLElement | null = null;
let matchMo: MutationObserver | null = null;
let matchEl: Element | null = null;

function scan(host: Element): void {
  for (const w of host.querySelectorAll<HTMLElement>(':scope > .sheet-wrap')) dress(w);
}

/** start watching #app (and the match root while a match is on) for sheets */
export function watchSheetChrome(app: HTMLElement): void {
  if (watched === app || typeof MutationObserver === 'undefined') return;
  watched = app;
  const watchMatch = (): void => {
    const m = app.querySelector(':scope > .match');
    if (m === matchEl) return;
    matchMo?.disconnect();
    matchMo = null;
    matchEl = m;
    if (!m) return;
    scan(m);
    matchMo = new MutationObserver((muts) => {
      for (const r of muts) for (const n of r.addedNodes) if (n instanceof HTMLElement && n.classList.contains('sheet-wrap')) dress(n);
    });
    matchMo.observe(m, { childList: true });
  };
  new MutationObserver((muts) => {
    let sheets = false;
    for (const r of muts) {
      for (const n of r.addedNodes) {
        if (!(n instanceof HTMLElement)) continue;
        if (n.classList.contains('sheet-wrap')) {
          dress(n);
          sheets = true;
        }
      }
      for (const n of r.removedNodes) if (n instanceof HTMLElement && n.classList.contains('sheet-wrap')) sheets = true;
    }
    watchMatch();
    if (sheets || app.querySelector(':scope > .sheet-wrap')) syncHold(app);
  }).observe(app, { childList: true });
  scan(app);
  watchMatch();
}

/** a sheet started closing (dismissSheet): the loops under it may run again once it is the last one */
export function sheetClosing(app: HTMLElement | null): void {
  if (app) syncHold(app);
}
