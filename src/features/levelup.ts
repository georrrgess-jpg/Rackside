/**
 * V10 level-up moment. Settlement (economy.ts settleLevels) records what a result paid in
 * `ResultSummary.levelUp`; this feature only shows it once, as a sheet over Results. It never grants
 * anything. Styling: `.lvl-sheet` (Interface workstream). Shown-state: s.ext['lvl-shown'] = result id.
 */
import { registerHook, registerAction, type PluginHost } from '../ui/plugins';
import type { ResultSummary } from '../game/save';
import { item } from '../game/data';
import { MAX_LEVEL, masteryInfo } from '../game/economy';
import { esc, swatch } from '../ui/screens';
import { unlockWaiting } from './arrival';
import { icon } from '../ui/icons';
import { revealSettlesIn, finishFlights } from './celebrate';

const SHOWN_KEY = 'lvl-shown';

function slotWord(slot: string): string {
  return slot === 'balls' ? 'ball set' : slot === 'emblem' ? 'card emblem' : slot === 'frame' ? 'card frame' : slot;
}

/** the sheet markup for a result's level-up (empty when it has none) */
export function levelUpSheet(r: ResultSummary, xp: number): string {
  const lu = r.levelUp;
  if (!lu || (!lu.levels.length && !lu.stars)) return '';
  const top = lu.levels.length ? lu.levels[lu.levels.length - 1].level : null;
  const rows = lu.levels
    .map((l) => {
      const items = l.items
        .map((id) => item(id))
        .filter((it): it is NonNullable<typeof it> => !!it)
        .map((it) => `<li class="lvl-item"><span class="lvl-sw">${swatch(it)}</span><span><b>${esc(it.name)}</b><small>${esc(slotWord(it.slot))}</small></span></li>`)
        .join('');
      return `<li class="lvl-row"><span class="lvl-n tnum" aria-label="Level ${l.level}">${l.level}</span><span class="lvl-what">${l.coins ? `<span class="lvl-coins tnum"><i class="coin sm" aria-hidden="true"></i>+${l.coins} coins</span>` : ''}${items ? `<ul class="lvl-items">${items}</ul>` : ''}</span></li>`;
    })
    .join('');
  const m = masteryInfo(xp);
  const stars = lu.stars
    ? `<p class="lvl-mastery">${icon('star')}<span><b>Club Mastery ${lu.stars > 1 ? `+${lu.stars} stars` : 'star'}</b> <span class="tnum">· ${lu.starsTotal} total · +${lu.starCoins} coins</span></span></p>`
    : '';
  const next = top === MAX_LEVEL || (top === null && lu.stars) ? `<p class="muted small lvl-next tnum">Next Club Mastery star in ${(m.need - m.into).toLocaleString()} XP.</p>` : '';
  const title = top !== null ? `Level ${top}` : 'Club Mastery';
  // V23: the level number rolls up from the one before, inside a ring burst
  const lvls = lu.levels.map((l) => l.level).slice(-5);
  const roll = top !== null ? [lvls[0] - 1, ...lvls].filter((n) => n > 0) : [];
  let sparks = '';
  for (let i = 0; i < 12; i++) sparks += `<i class="lvl-sp" style="--a:${i * 30 + (i % 2) * 12}deg;--d:${(0.55 + (i % 3) * 0.04).toFixed(2)}s"></i>`;
  const burstHtml = `<span class="lvl-burst" aria-hidden="true"><i class="lvl-r"></i><i class="lvl-r b"></i>${sparks}</span>`;
  // the burst goes off around the rolling number itself (not the middle of "Level 12")
  const heading =
    roll.length > 1
      ? `<span class="sr-only">${title}</span><span class="lvl-tw" aria-hidden="true"><span class="lvl-word">Level </span><span class="lvl-rw">${burstHtml}<span class="lvl-roll" style="--n:${roll.length - 1}"><span class="lvl-strip">${roll.map((n) => `<span>${n}</span>`).join('')}</span></span></span></span>`
      : burstHtml + title;
  const label = top !== null ? `Level up: level ${top}` : 'Club Mastery star earned';
  return `<div class="sheet-wrap lvl-wrap" data-sheet="levelup"><div class="card sheet lvl-sheet" role="dialog" aria-modal="true" aria-label="${label}">
    <span class="kicker">${top !== null ? (lu.levels.length > 1 ? `${lu.levels.length} levels reached` : 'Level up') : `Past level ${MAX_LEVEL}`}</span>
    <h2 class="lvl-title tnum">${heading}</h2>
    ${rows ? `<ul class="lvl-rows">${rows}</ul>` : ''}
    ${stars}${next}
    <p class="muted small lvl-note">Already in your collection. Coins are included in this result.</p>
    <button class="btn btn-primary" data-act="lvl-close">Continue</button>
  </div></div>`;
}

let waitTimer = 0;
let waitFor = '';

/** the Results screen for result `id` is the one showing (not leaving, not replaced) */
const resultsCurrent = (app: PluginHost, id: string): boolean =>
  app.screen === 'results' && app.data.lastResult?.id === id && !!app.root.querySelector('.screen.results:not(.leaving)');

/**
 * show the level-up sheet for the result on screen, once per result. A fresh Results plays its staged reveal
 * and coin flight first (celebrate.ts): until those settle the sheet is held, and true is returned so the
 * sheet queue keeps its order (a promotion waits behind it). When the wait ends it shows only if the same
 * Results is still current and no other sheet has opened; otherwise the queue offers it again when that
 * sheet closes.
 */
export function showLevelUp(app: PluginHost): boolean {
  const r = app.data.lastResult;
  if (!r?.levelUp || app.data.ext[SHOWN_KEY] === r.id) return false;
  if (app.root.querySelector('.sheet-wrap')) return false;
  // a venue unlock sheet comes first; it hands over through 'unlock-closed'
  if (unlockWaiting(app.data, r)) return false;
  if (!levelUpSheet(r, app.data.xp)) return false;
  const wait = revealSettlesIn(r.id);
  if (wait > 0) {
    if (waitFor !== r.id) {
      window.clearTimeout(waitTimer);
      waitFor = r.id;
      const id = r.id;
      waitTimer = window.setTimeout(() => {
        waitFor = '';
        if (resultsCurrent(app, id)) showLevelUp(app);
      }, wait + 30);
    }
    return true;
  }
  return openLevelUp(app, r);
}

/** a level-up is owed and is waiting for the Results reveal to finish */
export const levelUpPending = (id: string | undefined): boolean => !!id && waitFor === id;

function openLevelUp(app: PluginHost, r: ResultSummary): boolean {
  const html = levelUpSheet(r, app.data.xp);
  if (!html) return false;
  finishFlights(app.root);
  app.data.ext[SHOWN_KEY] = r.id;
  app.persist();
  app.root.insertAdjacentHTML('beforeend', html);
  (app.root.querySelector('[data-sheet="levelup"] .btn-primary') as HTMLElement | null)?.focus({ preventScroll: true });
  return true;
}

registerHook('screen-render', (p: { screen: string; app: PluginHost }) => {
  if (p.screen !== 'results') return;
  showLevelUp(p.app);
});
/** a venue unlock sheet was in front: the level-up it held back plays now */
registerHook('unlock-closed', (p: { screen: string; app: PluginHost }) => {
  if (p.screen === 'results') showLevelUp(p.app);
});
registerAction('lvl-close', (app) => {
  app.root.querySelector('[data-sheet="levelup"]')?.remove();
});
