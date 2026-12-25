/**
 * V26 Results director (META-01). sheet-queue.ts is the ONE place that decides when Results opens a reward sheet
 * and which one goes next:
 *
 *   1. the Results reveal plays to the end first (the ledger count, the XP fill and level pop, the coins flying
 *      into the wallet): the director waits for `revealSettlesIn(r.id)`;
 *   2. then the owed sheets open one at a time, in ORDER: placement reveal, Champion, level-up, venue unlock,
 *      rank promotion. A small "1 of 3" pager with Skip all rides on each queued sheet;
 *   3. when a sheet leaves (dismissSheet removes its wrap), the next one opens.
 *
 * unlock.ts, levelup.ts and ranked-reveal.ts no longer open their own sheets on Results; they keep their show
 * functions, which stay idempotent. Nothing is granted here: Skip all only records "shown" keys (the placement
 * reveal, which collects ladder steps, is closed through its own action so it pays exactly once).
 * Reduced Motion: the settle point is 0, so the first sheet opens at once.
 */
import { registerAction, registerHook, ACTIONS, type PluginHost } from '../ui/plugins';
import type { SaveData, ResultSummary } from '../game/save';
import { dismissSheet } from '../ui/fx';
import { resultUnlocks, markSeen, shownThisSession, unlockWaiting } from './arrival';
import { showUnlocks } from './unlock';
import { showLevelUp, levelUpSheet } from './levelup';
import { showReveal, showPromo, promoOwed } from './ranked-reveal';
import { revealPending, TOAST_KEY } from './ranked-state';
import { revealSettlesIn } from './celebrate';
import { showChampion, championOwed, CHAMP_KEY } from './champion';
import { preloadHero } from './venue-hero';

export type QueueKey = 'reveal' | 'champion' | 'levelup' | 'unlock' | 'promo';

/** the order owed sheets play in: the placement reveal, the Champion moment, level-up, venue unlock, rank promotion */
export const ORDER: QueueKey[] = ['reveal', 'champion', 'levelup', 'unlock', 'promo'];

/** the first owed sheet, or null when a sheet is already open or nothing is owed */
export function pickNext(owed: Partial<Record<QueueKey, boolean>>, sheetOpen: boolean): QueueKey | null {
  if (sheetOpen) return null;
  return ORDER.find((k) => owed[k]) ?? null;
}
/** pure: every owed key, in play order */
export function owedList(owed: Partial<Record<QueueKey, boolean>>): QueueKey[] {
  return ORDER.filter((k) => owed[k]);
}

/** what a result still owes the player (each predicate mirrors its show function's own guard) */
export function owedFor(s: SaveData, r: ResultSummary): Partial<Record<QueueKey, boolean>> {
  return {
    reveal: revealPending(s) && r.ranked?.matchId === s.ranked.placedId,
    champion: championOwed(s, r),
    levelup: !!r.levelUp && s.ext['lvl-shown'] !== r.id && !!levelUpSheet(r, s.xp),
    unlock: unlockWaiting(s, r),
    promo: promoOwed(s, r),
  };
}

/**
 * pure: Skip all. Every owed sheet that only needs a "shown" mark gets it; the save changes are returned as a
 * list so a test can check that nothing is paid. The placement reveal is never skipped this way.
 */
export function skipAllMarks(s: SaveData, r: ResultSummary, owed: QueueKey[]): QueueKey[] {
  const done: QueueKey[] = [];
  for (const k of owed) {
    if (k === 'champion') s.ext[CHAMP_KEY] = r.id;
    else if (k === 'levelup') s.ext['lvl-shown'] = r.id;
    else if (k === 'promo') s.ext[TOAST_KEY] = r.id;
    else if (k === 'unlock') {
      const ids = resultUnlocks(s, r).map((v) => v.id);
      ids.forEach((id) => shownThisSession.add(id));
      markSeen(s, ids);
    } else continue;
    done.push(k);
  }
  return done;
}

/** the queue for the Results on screen: how many sheets it held when it started and how many have opened */
let run = { id: '', total: 0, n: 0, skipped: false };
let watched: HTMLElement | null = null;
let timer = 0;

const openSheet = (root: HTMLElement): HTMLElement | null => root.querySelector<HTMLElement>(':scope > .sheet-wrap:not(.closing)');

function open(app: PluginHost, k: QueueKey, s: SaveData, r: ResultSummary): boolean {
  switch (k) {
    case 'reveal':
      return showReveal(app, true);
    case 'champion':
      return showChampion(app);
    case 'levelup':
      return showLevelUp(app);
    case 'unlock':
      return showUnlocks(app, resultUnlocks(s, r));
    case 'promo':
      return showPromo(app);
  }
}

/** the pager on a queued sheet: dots, "2 of 3" and Skip all (only when more than one sheet is owed) */
export function pager(n: number, total: number, cls = 'rq-pager'): string {
  const dots = Array.from({ length: total }, (_, i) => `<i class="${i < n ? 'on' : ''}${i === n - 1 ? ' now' : ''}"></i>`).join('');
  return `<div class="${cls}" role="group" aria-label="Reward ${n} of ${total}"><span class="rq-dots" aria-hidden="true">${dots}</span><span class="rq-n tnum">${n} of ${total}</span>${n < total ? SKIP : ''}</div>`;
}
const SKIP = '<button type="button" class="rq-skip" data-act="rq-skip-all">Skip all</button>';

/**
 * put the pager on an opened sheet. A panel sheet gets it as a footer row under its own buttons, in flow, so it
 * never covers the corner X, the wallet chip or a CTA. The venue arrival is a full-bleed stage: a multi-venue
 * arrival keeps its own venue pager (one counter, not two) and only gains Skip all; a single venue gets the
 * reward counter where the venue pager would sit.
 */
export function attachPager(w: HTMLElement, n: number, total: number): void {
  if (w.querySelector('.rq-pager, .rq-vu, .vu-pager .rq-skip')) return;
  const where = pagerPlace(w.classList.contains('vu-wrap'), !!w.querySelector('.vu-pager'), n, total);
  if (where === 'vu-skip') w.querySelector('.vu-pager')?.insertAdjacentHTML('beforeend', SKIP);
  else if (where === 'vu-counter') w.querySelector('.vu')?.insertAdjacentHTML('beforeend', pager(n, total, 'vu-pager rq-vu'));
  else if (where === 'panel') {
    const panel = w.querySelector<HTMLElement>(':scope > .sheet') ?? (w.firstElementChild as HTMLElement | null);
    panel?.insertAdjacentHTML('beforeend', pager(n, total));
  }
}

/** pure: where the pager goes on sheet n of total (a venue arrival with its own pager never gets a second counter) */
export function pagerPlace(arrival: boolean, ownPager: boolean, n: number, total: number): 'none' | 'panel' | 'vu-skip' | 'vu-counter' {
  if (total < 2) return 'none';
  if (!arrival) return 'panel';
  if (ownPager) return n < total ? 'vu-skip' : 'none';
  return 'vu-counter';
}

/** the next sheet starts as soon as the one in front begins its exit (it fades out under the new one) */
function onExit(app: PluginHost, w: HTMLElement): void {
  const mo = new MutationObserver(() => {
    if (w.isConnected && !w.classList.contains('closing')) return;
    mo.disconnect();
    window.clearTimeout(timer);
    timer = window.setTimeout(() => drain(app), 150);
  });
  mo.observe(w, { attributes: true, attributeFilter: ['class'] });
}

function drain(app: PluginHost): void {
  window.clearTimeout(timer);
  if (app.screen !== 'results' || openSheet(app.root)) return;
  // a story scene over Results holds the queue; it is a body overlay the root observer cannot see leave, so look again
  if (document.querySelector('.st-scene')) {
    timer = window.setTimeout(() => drain(app), 400);
    return;
  }
  const s = app.data;
  const r = s.lastResult;
  if (!r || s.onboarding.tutorial === 'pending') return;
  const wait = revealSettlesIn(r.id);
  if (wait > 0) {
    timer = window.setTimeout(() => drain(app), wait + 60);
    return;
  }
  if (run.id !== r.id) run = { id: r.id, total: 0, n: 0, skipped: false };
  if (run.skipped) return;
  const list = owedList(owedFor(s, r));
  if (!list.length) return;
  if (!run.total) run.total = list.length;
  // a sheet can be owed again later (a reveal that pays a level): the count grows rather than lying
  run.total = Math.max(run.total, run.n + list.length);
  for (const k of list) {
    if (!open(app, k, s, r)) continue;
    run.n++;
    const w = openSheet(app.root);
    if (!w) return;
    attachPager(w, run.n, run.total);
    onExit(app, w);
    return;
  }
}

/** watch the app root: when the last sheet leaves Results, the next owed one plays */
function watch(app: PluginHost): void {
  if (watched === app.root) return;
  watched = app.root;
  new MutationObserver((muts) => {
    if (!muts.some((m) => [...m.removedNodes].some((n) => n instanceof HTMLElement && n.classList.contains('sheet-wrap')))) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => drain(app), 140);
  }).observe(app.root, { childList: true });
}

registerHook('screen-render', (p: { screen: string; app: PluginHost }) => {
  if (p.screen !== 'results') return;
  const app = p.app;
  watch(app);
  const r = app.data.lastResult;
  // MV19: the venue art decodes while Results plays, so the unlock stage has it ready when it opens
  if (r) for (const v of resultUnlocks(app.data, r)) void preloadHero(v.id);
  // after every other screen-render hook (the Results timeline reports its settle point there)
  window.clearTimeout(timer);
  timer = window.setTimeout(() => drain(app), 0);
});

/** Skip all: the sheet in front closes and every queued sheet after it is marked shown (nothing is granted) */
registerAction('rq-skip-all', (app) => {
  const s = app.data;
  const r = s.lastResult;
  const w = openSheet(app.root);
  if (!r) return;
  run.skipped = true;
  window.clearTimeout(timer);
  const key = w?.dataset.sheet ?? '';
  // the sheet in front closes the way its own button would (a reveal collects its ladder steps there)
  if (key === 'rk-reveal') ACTIONS['rk-reveal-close']?.(app, []);
  else if (key === 'arrival') ACTIONS['vu-later']?.(app, []);
  else if (w) dismissSheet(w);
  skipAllMarks(s, r, owedList(owedFor(s, r)));
  app.persist();
});
