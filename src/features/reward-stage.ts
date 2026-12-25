/**
 * V26 shared reward stage kit (META-15). One visual language for every reward moment (level-up, Champion,
 * rank-up, chest, After Hours):
 *
 *   stageBurst      rays plus a spark burst on an anchor (the badge, the trophy, the crest)
 *   rewardCardHtml  a big item card: a 64-80 px swatch, the rarity colour and name, an Equip or Use button
 *   walletChipHtml  the wallet chip coins fly into; coinsIntoWallet flies them (celebrate.coinFlight) with a coin
 *                   sound and a haptic per landing and rolls the number
 *   tapHint         "Tap to continue" for a stage whose backdrop advances
 *
 * Transform and opacity only, nothing loops; under Reduced Motion every helper shows its end state.
 */
import { registerAction, type PluginHost } from '../ui/plugins';
import type { SaveData } from '../game/save';
import { item } from '../game/data';
import { equip } from '../game/economy';
import { esc, swatch } from '../ui/screens';
import { lockerTier, TIER_LABEL } from '../ui/locker-model';
import { icon } from '../ui/icons';
import { audio } from '../audio/engine';
import { haptic, HAPTIC } from '../ui/haptics';
import { burst, coinFlight, countTo, bump, flightMs } from './celebrate';
import './reward-stage.css';

const reduced = (): boolean => typeof document !== 'undefined' && document.documentElement.classList.contains('reduced');

/** what kind of thing an item is, in the player's words */
export function kindWord(slot: string): string {
  return slot === 'balls' ? 'Ball set' : slot === 'emblem' ? 'Card emblem' : slot === 'frame' ? 'Card frame' : slot === 'trim' ? 'Table trim' : slot === 'felt' ? 'Felt' : slot === 'cue' ? 'Cue' : slot === 'chalk' ? 'Chalk' : slot === 'ferrule' ? 'Ferrule' : slot.charAt(0).toUpperCase() + slot.slice(1);
}

/**
 * A big reward card for an item: the real swatch (64-80 px), its rarity colour and label, and an Equip (cue,
 * felt, balls, trim) or Use button that equips it in place (`rs-equip:<id>`). Already equipped shows a check.
 */
export function rewardCardHtml(s: SaveData, itemId: string, o: { equip?: boolean } = {}): string {
  const it = item(itemId);
  if (!it) return '';
  const tier = lockerTier(it);
  const on = s.equipped[it.slot] === it.id;
  const owned = s.owned.includes(it.id);
  const verb = it.slot === 'cue' || it.slot === 'felt' || it.slot === 'balls' || it.slot === 'trim' ? 'Equip' : 'Use';
  const btn =
    o.equip === false || !owned
      ? ''
      : on
        ? `<span class="rs-eq on">${icon('check')}Equipped</span>`
        : `<button class="btn btn-secondary btn-sm rs-eq" data-act="rs-equip:${it.id}" aria-label="${verb} ${esc(it.name)}">${verb}</button>`;
  return `<div class="rs-card t-${tier} s-${it.slot}" data-item="${it.id}"><span class="rs-sw">${swatch(it)}</span><span class="rs-txt"><span class="rs-tier">${TIER_LABEL[tier]}<span class="rs-kind"><span class="rs-dot"> · </span>${esc(kindWord(it.slot))}</span></span><b>${esc(it.name)}</b></span>${btn}</div>`;
}

/** rays and a spark burst centred on `at` (inside `root`); `still` leaves the rays in place without motion */
export function stageBurst(root: Element, at: Element | null, hue: string, still: boolean): void {
  if (!at) return;
  const host = at as HTMLElement;
  if (!host.querySelector(':scope > .rs-rays')) host.insertAdjacentHTML('afterbegin', `<span class="rs-rays${still || reduced() ? ' still' : ''}" style="--rs-hue:${hue}" aria-hidden="true"><i></i><i class="b"></i></span>`);
  if (still || reduced()) return;
  burst(root as HTMLElement, at, { n: 18, reach: 96, hue });
}

/** the wallet chip coins fly into (shows `before`; coinsIntoWallet rolls it to the total) */
export function walletChipHtml(before: number): string {
  return `<span class="rs-wallet tnum" aria-hidden="true"><i class="coin"></i><span class="rs-wallet-n">${before.toLocaleString()}</span></span>`;
}

/**
 * Coins arc from `from` into the wallet chip in `sheet`, one coin sound and haptic per landing, the number rolling
 * from `before` to `after`. Returns the ms until the last coin lands (0 when nothing flew: the total shows at once).
 */
export function coinsIntoWallet(root: HTMLElement, from: Element | null, sheet: Element | null, before: number, after: number, delay = 0): number {
  const chip = sheet?.querySelector<HTMLElement>('.rs-wallet');
  const n = chip?.querySelector<HTMLElement>('.rs-wallet-n');
  if (!chip || !n) return 0;
  if (reduced() || after <= before) {
    n.textContent = after.toLocaleString();
    return 0;
  }
  const count = Math.min(8, 3 + Math.round((after - before) / 40));
  window.setTimeout(() => {
    if (!chip.isConnected) return;
    let landed = 0;
    const ok = coinFlight(root, from, chip.querySelector('.coin'), count, (i, total) => {
      landed++;
      audio.coin(i);
      haptic(HAPTIC.coin);
      bump(chip);
      if (landed === 1) countTo(n, before, after, 520);
      if (landed === total) chip.classList.add('full');
    });
    if (!ok) n.textContent = after.toLocaleString();
  }, delay);
  return delay + flightMs(count);
}

export const tapHint = (text = 'Tap to continue'): string => `<span class="rs-tap" aria-hidden="true">${esc(text)}</span>`;

/** equip a reward from its card, in place (the sheet stays; the card shows Equipped) */
registerAction('rs-equip', (app: PluginHost, [id]) => {
  const s = app.data;
  if (!id || !s.owned.includes(id)) return;
  (app as unknown as { commit(n: SaveData): void }).commit(equip(s, id));
  audio.equip();
  haptic(HAPTIC.tick);
  const card = app.root.querySelector<HTMLElement>(`.rs-card[data-item="${id}"]`);
  const btn = card?.querySelector('.rs-eq');
  if (btn) btn.outerHTML = `<span class="rs-eq on">${icon('check')}Equipped</span>`;
  // a card for another item in the same slot is no longer the equipped one
  const slot = item(id)?.slot;
  app.root.querySelectorAll<HTMLElement>(`.rs-card.s-${slot}:not([data-item="${id}"]) .rs-eq.on`).forEach((el) => {
    const other = el.closest<HTMLElement>('.rs-card')?.dataset.item ?? '';
    el.outerHTML = `<button class="btn btn-secondary btn-sm rs-eq" data-act="rs-equip:${other}">Equip</button>`;
  });
  app.toast(`${item(id)?.name ?? 'Item'} equipped. You'll see it in your next rack.`);
});
