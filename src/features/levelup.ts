/**
 * V10 level-up moment. Settlement (economy.ts settleLevels) records what a result paid in
 * `ResultSummary.levelUp`; this feature only shows it once, as a sheet over Results. It never grants
 * anything. Styling: `.lvl-sheet` (Interface workstream). Shown-state: s.ext['lvl-shown'] = result id.
 */
import { registerAction, type PluginHost } from '../ui/plugins';
import type { ResultSummary } from '../game/save';
import { item } from '../game/data';
import { MAX_LEVEL, masteryInfo } from '../game/economy';
import type { SaveData } from '../game/save';
import { icon } from '../ui/icons';
import { revealSettlesIn, finishFlights, cuePlayed } from './celebrate';
import { rewardCardHtml, walletChipHtml, stageBurst, coinsIntoWallet } from './reward-stage';
import { dismissSheet } from '../ui/fx';
import { audio } from '../audio/engine';
import { haptic, HAPTIC } from '../ui/haptics';

const SHOWN_KEY = 'lvl-shown';

/** the sheet markup for a result's level-up (empty when it has none). With the save, reward cards get Equip. */
export function levelUpSheet(r: ResultSummary, xp: number, s?: SaveData): string {
  const lu = r.levelUp;
  if (!lu || (!lu.levels.length && !lu.stars)) return '';
  const top = lu.levels.length ? lu.levels[lu.levels.length - 1].level : null;
  const ids = lu.levels.flatMap((l) => l.items).filter((id) => !!item(id));
  // V26: big reward cards from the shared stage kit (64-80 px swatches, rarity colour, Equip in place)
  const cards = ids.length
    ? `<div class="lvl-cards">${ids.map((id, i) => `<div class="lvl-card" style="--i:${i}">${s ? rewardCardHtml(s, id) : rewardCardHtml({ owned: [], equipped: {} } as unknown as SaveData, id, { equip: false })}</div>`).join('')}</div>`
    : '';
  const m = masteryInfo(xp);
  const stars = lu.stars
    ? `<p class="lvl-mastery">${icon('star')}<span><b>Club Mastery ${lu.stars > 1 ? `+${lu.stars} stars` : 'star'}</b> <span class="tnum">· ${lu.starsTotal} total</span></span></p>`
    : '';
  const next = top === MAX_LEVEL || (top === null && lu.stars) ? `<p class="muted small lvl-next tnum">Next Club Mastery star in ${(m.need - m.into).toLocaleString()} XP.</p>` : '';
  const title = top !== null ? `Level ${top}` : 'Club Mastery';
  // the big brass badge: the number rolls up from the one before, inside rays and a ring burst
  const lvls = lu.levels.map((l) => l.level).slice(-5);
  const roll = top !== null ? [lvls[0] - 1, ...lvls].filter((n) => n > 0) : [];
  let sparks = '';
  for (let i = 0; i < 12; i++) sparks += `<i class="lvl-sp" style="--a:${i * 30 + (i % 2) * 12}deg;--d:${(0.75 + (i % 3) * 0.04).toFixed(2)}s"></i>`;
  const burstHtml = `<span class="lvl-burst" aria-hidden="true"><i class="lvl-r"></i><i class="lvl-r b"></i>${sparks}</span>`;
  const num = roll.length > 1 ? `<span class="lvl-roll" style="--n:${roll.length - 1}"><span class="lvl-strip">${roll.map((n) => `<span>${n}</span>`).join('')}</span></span>` : `<span class="lvl-one">${top ?? '★'}</span>`;
  const badge = `<div class="lvl-stage" aria-hidden="true"><span class="lvl-big">${burstHtml}<span class="lvl-big-n tnum">${num}</span></span></div>`;
  const coins = lu.coins > 0 ? `<p class="lvl-pay tnum"><i class="coin" aria-hidden="true"></i><b data-lvl-coins="${lu.coins}">+${lu.coins.toLocaleString()}</b> coins</p>` : '';
  // the chip starts at the total before this level's coins: they fly in and it counts up to the wallet (never down)
  const wallet = s && lu.coins > 0 && r.id ? walletChipHtml(Math.max(0, s.coins - lu.coins)) : '';
  const label = top !== null ? `Level up: level ${top}` : 'Club Mastery star earned';
  // .lvl-l (the badge side) and .lvl-rt (the copy and CTA) are display: contents in portrait and two columns in landscape
  return `<div class="sheet-wrap lvl-wrap" data-sheet="levelup" data-act="lvl-tap"><div class="card sheet lvl-sheet lvl26${ids.length ? '' : ' no-cards'}" role="dialog" aria-modal="true" aria-label="${label}">
    <div class="lvl-l">
    ${wallet}
    <span class="kicker">${top !== null ? (lu.levels.length > 1 ? `${lu.levels.length} levels reached` : 'Level up') : `Past level ${MAX_LEVEL}`}</span>
    ${badge}
    </div><div class="lvl-rt">
    <h2 class="lvl-title tnum">${title}</h2>
    ${coins}
    ${cards}
    ${stars}${next}
    <p class="muted small lvl-note">${ids.length ? 'Added to your Club.' : 'Paid into your wallet.'}</p>
    <button class="btn btn-primary" data-act="lvl-close">Continue</button>
    </div>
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
  if (app.root.querySelector(':scope > .sheet-wrap:not(.closing)')) return false;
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
  const html = levelUpSheet(r, app.data.xp, app.data);
  if (!html) return false;
  finishFlights(app.root);
  app.data.ext[SHOWN_KEY] = r.id;
  app.persist();
  app.root.insertAdjacentHTML('beforeend', html);
  const w = app.root.querySelector<HTMLElement>('[data-sheet="levelup"]');
  if (w) w.dataset.at = String(performance.now());
  // Results already played the jingle and haptic as its bar crossed the level: the sheet does not play them again
  playLevelUp(app, w, r.levelUp?.coins ?? 0, cuePlayed(r.id, 'levelUp'));
  (app.root.querySelector('[data-sheet="levelup"] .btn-primary') as HTMLElement | null)?.focus({ preventScroll: true });
  return true;
}

/**
 * the stage motion on an opened level-up sheet: rays and a burst on the badge, the sound and haptic as the number
 * lands, coins into the wallet. `cueDone`: the level-up jingle already played for this level-up (Results' bar
 * crossing), so the landing stays visual and the sheet's open whoosh and coins carry the sound.
 */
export function playLevelUp(app: PluginHost, wrap: Element | null, coins: number, cueDone = false): void {
  const sheet = wrap?.querySelector('.lvl-sheet');
  if (!sheet) return;
  const still = app.reducedMotion();
  const big = sheet.querySelector('.lvl-big');
  stageBurst(app.root, big, '#ffd27a', still);
  audio.sheet(true);
  const land = (): void => {
    if (!sheet.isConnected || cueDone) return;
    audio.levelUp();
    haptic(HAPTIC.levelUp);
  };
  if (still) land();
  else window.setTimeout(land, 1050);
  const after = app.data.coins;
  if (coins > 0) coinsIntoWallet(app.root, sheet.querySelector('.lvl-pay .coin'), sheet, Math.max(0, after - coins), after, 1350);
}

// V26: Results opens this sheet through the director (sheet-queue.ts), after the Results reveal has settled
registerAction('lvl-close', (app) => {
  dismissSheet(app.root.querySelector('[data-sheet="levelup"]'));
});
/** tap to continue: a tap on the backdrop (not the card) closes the sheet like Continue */
registerAction('lvl-tap', (app) => {
  const w = app.root.querySelector<HTMLElement>('[data-sheet="levelup"]:not(.closing)');
  // the first beat of the stage cannot be tapped away by accident
  if (w && performance.now() - Number(w.dataset.at ?? 0) > 900) dismissSheet(w);
});
