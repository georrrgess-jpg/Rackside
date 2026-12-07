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
  const label = top !== null ? `Level up: level ${top}` : 'Club Mastery star earned';
  return `<div class="sheet-wrap lvl-wrap" data-sheet="levelup"><div class="card sheet lvl-sheet" role="dialog" aria-modal="true" aria-label="${label}">
    <span class="kicker">${top !== null ? (lu.levels.length > 1 ? `${lu.levels.length} levels reached` : 'Level up') : `Past level ${MAX_LEVEL}`}</span>
    <h2 class="lvl-title tnum">${title}</h2>
    ${rows ? `<ul class="lvl-rows">${rows}</ul>` : ''}
    ${stars}${next}
    <p class="muted small lvl-note">Already in your collection. Coins are included in this result.</p>
    <button class="btn btn-primary" data-act="lvl-close">Continue</button>
  </div></div>`;
}

/** show the level-up sheet for the result on screen, once per result */
export function showLevelUp(app: PluginHost): boolean {
  const r = app.data.lastResult;
  if (!r?.levelUp || app.data.ext[SHOWN_KEY] === r.id) return false;
  if (app.root.querySelector('.sheet-wrap')) return false;
  // a venue unlock sheet comes first; it hands over through 'unlock-closed'
  if (unlockWaiting(app.data, r)) return false;
  const html = levelUpSheet(r, app.data.xp);
  if (!html) return false;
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
