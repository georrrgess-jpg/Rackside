/**
 * V13 sheet queue for Results. Several reward sheets can be owed by one result (placement reveal, venue
 * unlock, level-up, rank promotion). Each feature already refuses to open over another sheet; this
 * module is the one place that decides who goes next when a sheet closes, so none is left waiting
 * (a reveal that closes over a pending unlock used to leave both unshown until the next render).
 * It only calls the existing show functions, which stay idempotent: nothing is granted here.
 */
import { registerHook, type PluginHost } from '../ui/plugins';
import { resultUnlocks } from './arrival';
import { showUnlocks } from './unlock';
import { showLevelUp } from './levelup';
import { showReveal, showPromo } from './ranked-reveal';
import { revealPending } from './ranked-state';

export type QueueKey = 'reveal' | 'unlock' | 'levelup' | 'promo';

/** the order owed sheets play in: a placement reveal, then venue unlock, level-up, rank promotion */
export const ORDER: QueueKey[] = ['reveal', 'unlock', 'levelup', 'promo'];

/** the first owed sheet, or null when a sheet is already open or nothing is owed */
export function pickNext(owed: Partial<Record<QueueKey, boolean>>, sheetOpen: boolean): QueueKey | null {
  if (sheetOpen) return null;
  return ORDER.find((k) => owed[k]) ?? null;
}

let watched: HTMLElement | null = null;
let timer = 0;

function drain(app: PluginHost): void {
  if (app.screen !== 'results' || app.root.querySelector('.sheet-wrap') || document.querySelector('.st-scene')) return;
  const s = app.data;
  const r = s.lastResult;
  if (!r || s.onboarding.tutorial === 'pending') return;
  const owed: Partial<Record<QueueKey, boolean>> = {
    reveal: revealPending(s) && r.ranked?.matchId === s.ranked.placedId,
    unlock: resultUnlocks(s, r).length > 0,
    levelup: !!r.levelUp && s.ext['lvl-shown'] !== r.id,
    promo: !!r.ranked && s.ext['rk-toast'] !== r.id,
  };
  // in order: a show function with nothing to show (already seen, not due) returns false and the next is tried
  for (const k of ORDER) {
    if (!owed[k]) continue;
    const shown = k === 'reveal' ? showReveal(app) : k === 'unlock' ? showUnlocks(app, resultUnlocks(s, r)) : k === 'levelup' ? showLevelUp(app) : showPromo(app);
    if (shown) return;
  }
}

/** watch the app root: when the last sheet leaves Results, the next owed one plays */
function watch(app: PluginHost): void {
  if (watched === app.root) return;
  watched = app.root;
  new MutationObserver((muts) => {
    if (!muts.some((m) => [...m.removedNodes].some((n) => n instanceof HTMLElement && n.classList.contains('sheet-wrap')))) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => drain(app), 160);
  }).observe(app.root, { childList: true });
}

registerHook('screen-render', (p: { screen: string; app: PluginHost }) => {
  if (p.screen === 'results') watch(p.app);
});
