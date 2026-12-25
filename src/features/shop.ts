/**
 * Pro Shop: one obvious place to buy cues, ball sets, cloths and table trim.
 *
 * A bottom-bar tab (also reached from the coin counter, Club and Results). Every card shows its state in one chip
 * (price, Owned, Equipped, Locked, Earned); tapping one opens a product sheet with a large close-up (shop-show.ts),
 * a toggle for the player's own table and one primary button.
 *
 * V13: filters and sort, collections (sets) with progress, a "New" badge for the V12 and V13 stock, clear lock
 * reasons, and a distinct frame (and no price, ever) for items that are earned rather than bought.
 * V16 (docs/V16_SHOP.md): a storefront. A swipeable spotlight, Today's picks (rotating by date, prices untouched),
 * collections and new arrivals on Top; a slim pill bar for the shelves; a uniform 2/3-column product grid with tier
 * frames; a compact product sheet with one primary action and a quick purchase confirmation.
 * The pure parts (states, tiers, sorting, what is featured today) live in ui/shop-model.ts.
 */
import { registerScreen, registerAction, registerSlot, registerHook, ACTIONS, slot, type PluginHost } from '../ui/plugins';
import { ITEMS, item, venue, type Item } from '../game/data';
import { buy, equip } from '../game/economy';
import { v11BuyBlock } from '../game/v11';
import { LOADOUT_SLOTS, type SaveData, type LoadoutSlot } from '../game/save';
import { COLLECTIONS, collectionOf, collectionItems, collectionProgress, isNewStock, isNewest, type Collection } from '../game/collections';
import { bottomNav, esc, swatch } from '../ui/screens';
import { icon } from '../ui/icons';
import { paintBallSwatches, paintLook } from './studio';
import { showcaseHtml, showcaseSkeleton, cardBallsHtml, paintCardBalls, paintShowcase, cueLoupe, cardBaked } from './shop-show';
import { closeSheetAnimated, deferPastSwap } from '../ui/fx';
import { sfx } from '../audio/engine';
import { coinFlight, burst, bump } from './celebrate';
import {
  CATS,
  SHOWS,
  SORTS,
  TIER_ORDER,
  TIER_NAME,
  TIER_COL,
  SLIDE_LABEL,
  tierOf,
  isEarned,
  isOwned,
  shopState,
  affordable,
  lockInfo,
  sorter,
  passes,
  dayIndex,
  spotlight,
  todaysPicks,
  newArrivals,
  newestShelf,
  freshIn,
  sortedCollections,
  comingSoon,
  moneyAfter,
  fold,
  type Cat,
  type Show,
  type Sort,
  type TierFilter,
  type ShopState,
  type Slide,
} from '../ui/shop-model';
import './shop.css';
import './shop-v24.css';

export { tierOf, shopState, affordable, lockInfo, type Tier, type ShopState } from '../ui/shop-model';

const SLOT_NAME: Record<string, string> = { cue: 'Cue', balls: 'Ball set', felt: 'Cloth', trim: 'Table trim', ferrule: 'Ferrule', shelf: 'Lounge', chalk: 'Chalk', rail: 'Rails', sign: 'Lounge', prop: 'Lounge', emblem: 'Player card', frame: 'Player card' };
/** the Club Locker group an item lives in (its ids: cue, balls, felt, trim, card, room, extras) */
const LOCKER_OF: Record<string, string> = { cue: 'cue', balls: 'balls', felt: 'felt', trim: 'trim', emblem: 'card', frame: 'card', prop: 'room', sign: 'room', shelf: 'room' };

const ui: { cat: Cat; scroll: number; afford: boolean; show: Show; sort: Sort; tier: TierFilter; sets: boolean; open: Set<string>; slide: number; flash: string } = {
  cat: 'featured',
  scroll: 0,
  afford: false,
  show: 'all',
  sort: 'price',
  tier: 'all',
  sets: false,
  /** sections unfolded past their first rows (cleared on a shelf change) */
  open: new Set(),
  /** the spotlight slide in view */
  slide: 0,
  /** the card to light up when the purchase sheet closes */
  flash: '',
};

/** tab icons (24 box, currentColor): one glyph per shelf */
const TAB_ICON: Record<Cat, string> = {
  featured: '<path d="M12 2.8l2.7 5.7 6.2.8-4.5 4.3 1.1 6.2L12 16.8l-5.5 3 1.1-6.2L3.1 9.3l6.2-.8Z" fill="currentColor"/>',
  cue: '<path d="M3.5 20.5 19 5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M3.5 20.5 8 16" stroke="currentColor" stroke-width="4.4" stroke-linecap="round"/><circle cx="20" cy="4" r="1.7" fill="currentColor"/>',
  balls: '<circle cx="12" cy="12" r="9" fill="currentColor"/><circle cx="12" cy="12" r="4.2" fill="var(--sp-hole,#1d1433)"/><path d="M8.2 7.2a6 6 0 0 1 3-1.4" stroke="#fff" stroke-width="1.6" stroke-linecap="round" fill="none" opacity=".7"/>',
  felt: '<rect x="3" y="5" width="18" height="14" rx="3" fill="currentColor" opacity=".35"/><rect x="3" y="5" width="18" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 9.5h12M6 14.5h12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="16.5" cy="12" r="1.8" fill="currentColor"/>',
  trim: '<path d="M4 20V8a4 4 0 0 1 4-4h12" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/><path d="M9.5 20V12a2.5 2.5 0 0 1 2.5-2.5h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".6"/><circle cx="19" cy="19" r="1.6" fill="currentColor"/>',
  extras: '<rect x="4" y="9" width="16" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 9v11M4 13.5h16" stroke="currentColor" stroke-width="2"/><path d="M12 9c-2.6 0-4.5-1-4.5-2.6S9.5 4 12 9c2.5-5 4.5-3.6 4.5-2.6S14.6 9 12 9Z" fill="currentColor"/>',
};
const slotIcon = (slot: Item['slot']): string => TAB_ICON[slot === 'cue' ? 'cue' : slot === 'balls' ? 'balls' : slot === 'felt' ? 'felt' : slot === 'trim' ? 'trim' : 'extras'];
const X_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';

/** the item's own colour, used to light its card */
function accentOf(it: Item): string {
  const c = (it.colors ?? {}) as Record<string, string | undefined>;
  const v = c.accent ?? c.felt ?? c.a ?? c.tip ?? c.metal ?? c.wood ?? TIER_COL[tierOf(it)];
  return /^#[0-9a-f]{3,8}$/i.test(v) ? v : TIER_COL[tierOf(it)];
}

/** short label for how an earned item is won */
const EARN_LABEL: Record<string, string> = { rival: 'Rival', track: 'Season', ledger: 'Ledger', cup: 'Cup', night: 'Night', rivals: 'Rivals', drills: 'Drills', streak: 'Streak', rank: 'Ranked', milestone: 'Ranked', tour: 'Tour', level: 'Level', v11: 'After Hours' };
const earnLabel = (it: Item): string => EARN_LABEL[it.earn?.kind ?? ''] ?? 'Reward';

function coins(n: number, cls = ''): string {
  return `<span class="sp-coins tnum ${cls}"><i class="coin sm" aria-hidden="true"></i>${n.toLocaleString()}</span>`;
}
const filtering = (): boolean => ui.show !== 'all' || ui.tier !== 'all';

// ---------------------------------------------------------------- cards
/** a card's art: a rack strip for ball sets, a zoomed cue with an inlay loupe, the item swatch otherwise */
function cardArt(it: Item): string {
  if (it.slot === 'balls') return cardBallsHtml(it);
  if (it.slot === 'cue') return `<span class="sp-ico s-cue">${swatch(it)}</span><span class="sp-lp" aria-hidden="true">${cueLoupe(it, 'inlay')}</span>`;
  return `<span class="sp-ico s-${it.slot}">${swatch(it)}</span>`;
}

/** the one state chip at the foot of a card */
function chip(s: SaveData, it: Item, st: ShopState): string {
  if (st === 'equipped') return `<span class="sp-tag eq">${icon('check')}Equipped</span>`;
  if (st === 'owned') return `<span class="sp-tag own">Owned</span>`;
  if (st === 'locked') {
    const l = lockInfo(s, it);
    return `<span class="sp-tag lock" title="${esc(l.long)}">${icon('lock')}${esc(l.short)}</span>`;
  }
  if (st === 'earn') return `<span class="sp-tag earn" title="${esc(it.earn?.text ?? 'Earned by playing')}">${icon('trophy')}Earned</span>`;
  return `<span class="sp-price${st === 'buy' ? ' can' : ''}">${coins(it.price)}</span>`;
}

function cardLabel(s: SaveData, it: Item, st: ShopState): string {
  const earned = isEarned(it);
  const what = st === 'equipped' ? 'Equipped' : st === 'owned' ? 'Owned' : st === 'locked' ? lockInfo(s, it).long : st === 'earn' ? `Earned, not bought: ${it.earn?.text ?? 'play to earn it'}` : `${it.price} coins${st === 'short' ? `, ${it.price - s.coins} more needed` : ''}`;
  return `${it.name}, ${earned ? `${earnLabel(it)} reward` : TIER_NAME[tierOf(it)]} ${SLOT_NAME[it.slot] ?? it.slot}. ${what}${isNewStock(it) ? '. New' : ''}`;
}

function card(s: SaveData, it: Item, shelf = false): string {
  const st = shopState(s, it);
  const tier = tierOf(it);
  const earned = isEarned(it);
  const owned = st === 'equipped' || st === 'owned';
  const badge = isNewStock(it) && !owned ? `<span class="sp-new${isNewest(it) ? ' v13' : ''}" aria-hidden="true">New</span>` : '';
  // V24: inside a shelf the slot is the shelf's name, so the meta line names the rarity only
  const kind = shelf ? '' : ` · ${esc(SLOT_NAME[it.slot] ?? it.slot)}`;
  const meta = earned ? `${icon('trophy')}${esc(earnLabel(it))} reward` : `<i class="sp-tdot" aria-hidden="true"></i>${TIER_NAME[tier]}${kind}`;
  const gem = earned || tier === 'common' ? '' : `<i class="sp-gem" aria-hidden="true"></i>`;
  const over = st === 'equipped' ? `<span class="sp-rib" aria-hidden="true">${icon('check')}On table</span>` : st === 'locked' ? `<span class="sp-lockb" aria-hidden="true">${icon('lock')}</span>` : '';
  return `<button class="sp-card t-${tier} ${st}${earned ? ' earned' : ''}${it.slot === 'cue' ? ' is-cue' : ''}${ui.flash === it.id ? ' flash' : ''}" style="--ac:${accentOf(it)}" data-act="sp-open:${it.id}" aria-label="${esc(cardLabel(s, it, st))}">
    <span class="sp-art"><i class="sp-spot" aria-hidden="true"></i>${cardArt(it)}<i class="sp-spark" aria-hidden="true"></i><i class="sp-floor" aria-hidden="true"></i>${gem}${badge}${over}</span>
    <span class="sp-nm" title="${esc(it.name)}">${esc(it.name)}</span>
    <span class="sp-meta" title="${esc(meta.replace(/<[^>]*>/g, ''))}">${meta}</span>
    <span class="sp-foot">${chip(s, it, st)}</span>
  </button>`;
}

/** a titled section: a uniform grid, folded after its first rows ("Show N more" re-renders it open) */
function section(key: string, title: string, list: Item[], s: SaveData, o: { sub?: string; count?: boolean; see?: string; cap?: boolean; head?: string; fold?: boolean; n?: number; shelf?: boolean } = {}): string {
  if (!list.length) return '';
  const f = o.fold === false ? { shown: list, rest: 0 } : fold(list, ui.open.has(key), o.n);
  const n = o.count ? ` <span class="sp-h-n tnum">${list.length}</span>` : '';
  const see = o.see ? `<button class="sp-see" data-act="${o.see}">See all${icon('right')}</button>` : '';
  const more = f.rest ? `<button class="sp-more" data-act="sp-more:${key}"><span class="tnum">Show ${f.rest} more</span>${icon('right')}</button>` : '';
  return `<section class="sp-sec"><div class="sp-sh"><h2 class="sp-h">${title}${n}</h2>${see}</div>${o.sub ? `<p class="sp-sub">${o.sub}</p>` : ''}${o.head ?? ''}<div class="sp-grid${o.cap ? ' cap' : ''}">${f.shown.map((it) => card(s, it, o.shelf)).join('')}</div>${more}</section>`;
}

// ---------------------------------------------------------------- spotlight
function slideHtml(s: SaveData, sl: Slide, i: number, n: number): string {
  const it = sl.it;
  const tier = tierOf(it);
  const st = shopState(s, it);
  let foot = '';
  if (st === 'buy') foot = `${coins(it.price, 'gold big')}<span class="sp-sl-cta">View${icon('right')}</span>`;
  else if (st === 'short') {
    const pct = Math.max(4, Math.min(100, Math.round((s.coins / it.price) * 100)));
    foot = `<span class="sp-sl-save">${coins(it.price, 'gold')}<span class="sp-sl-bar" aria-hidden="true"><i style="width:${pct}%"></i></span><span class="sp-sl-d tnum">${(it.price - s.coins).toLocaleString()} more to go</span></span><span class="sp-sl-cta ghost">View${icon('right')}</span>`;
  } else if (st === 'locked') foot = `<span class="sp-sl-d">${icon('lock')}${esc(lockInfo(s, it).short === 'After Hours' ? 'After Hours' : `Opens at ${lockInfo(s, it).short}`)}</span><span class="sp-sl-cta ghost">Preview${icon('right')}</span>`;
  else foot = `${chip(s, it, st)}<span class="sp-sl-cta ghost">View${icon('right')}</span>`;
  const label = `${SLIDE_LABEL[sl.kind]}, ${i + 1} of ${n}: ${cardLabel(s, it, st)}`;
  return `<button class="sp-slide t-${tier} k-${sl.kind}${i === Math.min(ui.slide, n - 1) ? ' on' : ''}" style="--ac:${accentOf(it)}" data-act="sp-open:${it.id}" data-st="${st}" aria-label="${esc(label)}">
    <span class="sp-sl-art"><i class="sp-spot" aria-hidden="true"></i><i class="sp-cone" aria-hidden="true"></i>${cardArt(it)}<i class="sp-spark" aria-hidden="true"></i><i class="sp-floor" aria-hidden="true"></i><span class="sp-sl-k">${SLIDE_LABEL[sl.kind]}</span></span>
    <span class="sp-sl-t">
      <span class="sp-sl-m"><i class="sp-tdot" aria-hidden="true"></i>${TIER_NAME[tier]} · ${esc(SLOT_NAME[it.slot] ?? it.slot)}</span>
      <b>${esc(it.name)}</b>
      <span class="sp-sl-f">${foot}</span>
    </span>
  </button>`;
}
/** hours until the local day turns (Today's picks and the spotlight rotate then); read once per render, no timer */
export function hoursToReset(now: number = Date.now()): number {
  const d = new Date(now);
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  return Math.max(1, Math.ceil((next - now) / 3_600_000));
}
function spotlightHtml(s: SaveData, slides: Slide[]): string {
  if (!slides.length) return '';
  const n = slides.length;
  const at = Math.min(ui.slide, n - 1);
  const dots = n > 1 ? `<div class="dots sp-dots">${slides.map((_, i) => `<button class="${i === at ? 'on' : ''}" data-act="sp-slide:${i}" aria-label="Show spotlight ${i + 1} of ${n}" aria-current="${i === at}"><i></i></button>`).join('')}</div>` : '';
  const h = hoursToReset();
  return `<section class="sp-hero" aria-roledescription="carousel" aria-label="Spotlight"><div class="sp-hero-h"><span class="sp-hero-k">${icon('star')}Featured today</span><span class="sp-hero-r tnum">New picks in ${h}h</span></div><div class="sp-slides">${slides.map((sl, i) => slideHtml(s, sl, i, n)).join('')}</div>${dots}</section>`;
}

/** V24: shop by category, a tile per shelf with what is waiting on it */
function catTiles(s: SaveData): string {
  const tiles = CATS.filter((c) => c.id !== 'featured')
    .map((c) => {
      const list = ITEMS.filter((it) => c.slots.includes(it.slot));
      const sale = list.filter((it) => it.price > 0 && !isOwned(s, it));
      if (c.id === 'extras' && !list.some((it) => it.price > 0)) return '';
      const can = sale.filter((it) => shopState(s, it) === 'buy').length;
      const mine = list.filter((it) => isOwned(s, it)).length;
      const fresh = freshIn(s, c.slots);
      const line = can ? `<span class="tnum">${can}</span> to buy now` : sale.length ? `<span class="tnum">${sale.length}</span> in stock` : 'All yours';
      return `<button class="sp-ct c-${c.id}" data-act="sp-cat:${c.id}" aria-label="${esc(`${c.name}: ${can} you can buy now, ${mine} owned${fresh ? ', new stock' : ''}`)}"><span class="sp-ct-ico" aria-hidden="true"><svg viewBox="0 0 24 24">${TAB_ICON[c.id]}</svg></span><span class="sp-ct-t"><b>${esc(c.name)}</b><small>${line}</small></span>${fresh ? '<i class="sp-fresh" aria-hidden="true"></i>' : ''}</button>`;
    })
    .join('');
  return `<section class="sp-sec sp-cts-sec"><div class="sp-sh"><h2 class="sp-h">Shop by category</h2></div><div class="sp-cts">${tiles}</div></section>`;
}

// ---------------------------------------------------------------- collections
function colCard(s: SaveData, col: Collection): string {
  const p = collectionProgress(col, s.owned);
  const items = collectionItems(col);
  // owned pieces first, so the icons that fit show progress; the row keeps as many as its width holds
  const ordered = [...items.filter((it) => isOwned(s, it)), ...items.filter((it) => !isOwned(s, it))];
  const dots = ordered
    .map((it) => `<i class="sp-cdot${isOwned(s, it) ? ' own' : ''}" style="--ac:${accentOf(it)}"><svg viewBox="0 0 24 24" aria-hidden="true">${slotIcon(it.slot)}</svg></i>`)
    .join('');
  const pct = p.total ? Math.round((p.owned / p.total) * 100) : 0;
  const newest = items.some(isNewest);
  return `<button class="sp-col${p.done ? ' done' : ''}" data-act="sp-col:${col.id}" aria-label="${esc(`${col.name} collection, ${p.owned} of ${p.total} owned${p.done ? ', complete' : ''}`)}">
    ${newest ? '<span class="sp-new v13" aria-hidden="true">New</span>' : ''}<span class="sp-col-dots" aria-hidden="true">${colMore(items.length)}${dots}</span>
    <b>${esc(col.name)}</b>
    <span class="sp-col-p tnum">${p.done ? `${icon('check')}Complete` : `${p.owned} of ${p.total} owned`}</span>
    <span class="sp-col-bar" aria-hidden="true"><i style="width:${pct}%"></i></span>
  </button>`;
}
/**
 * "+N" counters for the collection icon row. The row is a size container; at a width that holds `c` slots and a
 * set larger than that, CSS shows the first c-1 icons and the counter `m{c}` ("+N" for the rest). Counters come
 * first in the DOM so `~` can hide the icons after them; flex order puts the counter at the end.
 */
export function colMore(total: number): string {
  let out = '';
  for (let c = COL_SLOTS_MIN; c <= COL_SLOTS_MAX; c++) if (total > c) out += `<b class="sp-cmore m${c}">+${total - c + 1}</b>`;
  return out;
}
const COL_SLOTS_MIN = 2;
const COL_SLOTS_MAX = 8;
function colRail(s: SaveData): string {
  const done = COLLECTIONS.filter((c) => collectionProgress(c, s.owned).done).length;
  return `<section class="sp-sec"><div class="sp-sh"><h2 class="sp-h">Collections</h2></div><p class="sp-sub tnum">${done ? `${done} of ${COLLECTIONS.length} complete` : `${COLLECTIONS.length} sets to complete`}</p><div class="sp-rail sp-colrail">${sortedCollections(s).map((c) => colCard(s, c)).join('')}</div></section>`;
}
/** a collection's header inside a shelf: progress, and a button to open the set */
function colHead(s: SaveData, col: Collection): string {
  const p = collectionProgress(col, s.owned);
  const pct = p.total ? Math.round((p.owned / p.total) * 100) : 0;
  return `<button class="sp-colhead" data-act="sp-col:${col.id}" aria-label="${esc(`${col.name}: ${p.owned} of ${p.total} owned. Open the set`)}"><span><b class="tnum">${p.done ? 'Set complete' : `${p.owned} of ${p.total} owned`}</b><small>Open the full set</small></span><span class="sp-col-bar" aria-hidden="true"><i style="width:${pct}%"></i></span>${icon('right')}</button>`;
}

function colSheetHtml(s: SaveData, col: Collection): string {
  const p = collectionProgress(col, s.owned);
  const pct = p.total ? Math.round((p.owned / p.total) * 100) : 0;
  const rows = collectionItems(col)
    .map((it) => {
      const st = shopState(s, it);
      return `<button class="sp-crow ${st}" style="--ac:${accentOf(it)}" data-act="sp-open:${it.id}" aria-label="${esc(`${it.name}, ${SLOT_NAME[it.slot] ?? it.slot}`)}"><span class="sp-crow-art s-${it.slot}">${it.slot === 'cue' ? cueLoupe(it, 'inlay') : swatch(it)}</span><span class="sp-crow-t"><b>${esc(it.name)}</b><small>${esc(SLOT_NAME[it.slot] ?? it.slot)} · ${TIER_NAME[tierOf(it)]}</small></span>${chip(s, it, st)}</button>`;
    })
    .join('');
  return `<div class="sheet-wrap" data-sheet="shop"><div class="card sheet sp-sheet sp-colsheet" role="dialog" aria-modal="true" aria-labelledby="sp-h">
    <button class="sp-x" data-act="sp-close" aria-label="Close">${X_ICON}</button>
    <span class="kicker">Collection · <span class="tnum">${p.owned} of ${p.total}</span> owned</span>
    <h2 id="sp-h">${esc(col.name)}</h2>
    <p class="muted small sp-desc">${esc(col.blurb)}</p>
    <div class="bar" role="progressbar" aria-label="Collection progress" aria-valuenow="${p.owned}" aria-valuemax="${p.total}"><i style="width:${pct}%"></i></div>
    <div class="sp-crows">${rows}</div>
    <p class="muted small sp-desc tnum">${p.done ? 'Collection complete. Equip the whole outfit from the Club Locker.' : `${coins(p.cost)} buys the missing ${p.total - p.owned === 1 ? 'piece' : 'pieces'}.`}</p>
  </div></div>`;
}

// ---------------------------------------------------------------- Top
function featured(s: SaveData): string {
  const day = dayIndex();
  const slides = spotlight(s, day);
  const shown = slides.map((x) => x.it.id);
  // V24: new arrivals lead with what can be bought (then saved for, then locked) and keep their buyable pieces;
  // Today's picks draws from the rest, so the arrivals row is not left with only padlocks
  const rank = (it: Item): number => ({ buy: 0, short: 1 } as Record<string, number>)[shopState(s, it)] ?? 2;
  const fresh = newArrivals(s)
    .filter((it) => !shown.includes(it.id))
    .map((it, i) => ({ it, i, r: rank(it) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.it);
  const keep = fresh.filter((it) => rank(it) < 2).slice(0, 4).map((it) => it.id);
  const picks = todaysPicks(s, day, 6, [...shown, ...keep]);
  const soon = comingSoon(s);
  const later = new Set(soon?.items.slice(0, 6).map((it) => it.id));
  const arrivals = fresh.filter((it) => !picks.includes(it) && !later.has(it.id));
  // at most two padlocked teasers on Top; See all lists the rest
  const open = arrivals.filter((it) => rank(it) < 2);
  const newRow = [...open.slice(0, 6), ...arrivals.filter((it) => rank(it) === 2).slice(0, Math.max(0, Math.min(2, 6 - open.length)))];
  const can = affordable(s).length;
  const cheapest = ITEMS.filter((it) => shopState(s, it) === 'short').sort((a, b) => a.price - b.price)[0];
  const empty = can
    ? ''
    : cheapest
      ? `<div class="sp-empty"><span class="sp-empty-ico" aria-hidden="true">${icon('coins')}</span><span><b>Win racks, earn coins</b><span class="sp-empty-from tnum">Cheapest: ${coins(cheapest.price)}</span></span><button class="sp-empty-go" data-act="quick">${icon('play')}Play</button></div>`
      : '';
  return `${spotlightHtml(s, slides)}${empty}
    ${catTiles(s)}
    ${section('picks', "Today's picks", picks, s, { sub: 'A fresh selection every day', cap: true, fold: false })}
    ${colRail(s)}
    ${section('new', 'New arrivals', newRow, s, { see: arrivals.length > newRow.length || arrivals.length > 4 ? `sp-see:new` : '', cap: true, fold: false })}
    ${soon ? section('soon', `Coming with ${esc(soon.name)}`, soon.items.slice(0, 6), s, { sub: `Opens at <span class="tnum">${soon.xp.toLocaleString()}</span> XP`, cap: true, fold: false }) : ''}`;
}

// ---------------------------------------------------------------- shelves
function chipsHtml(cat: Cat): string {
  const sort = SORTS.find((x) => x.id === ui.sort)!;
  const tierName = ui.tier === 'all' ? 'Any tier' : TIER_NAME[ui.tier];
  const showChips = SHOWS.map((x) => `<button class="sp-chip${ui.show === x.id ? ' on' : ''}" data-act="sp-show:${x.id}" aria-pressed="${ui.show === x.id}">${x.name}</button>`).join('');
  const sets = ['cue', 'balls', 'felt'].includes(cat) ? `<button class="sp-chip${ui.sets ? ' on' : ''}" data-act="sp-sets" aria-pressed="${ui.sets}">${icon('shelf')}Sets</button>` : '';
  const reset = filtering() || ui.afford ? `<button class="sp-chip sp-chip-x" data-act="sp-reset" aria-label="Clear filters">${X_ICON}Clear</button>` : '';
  return `<div class="sp-chips" role="group" aria-label="Filter and sort">
    <button class="sp-chip sp-afford${ui.afford ? ' on' : ''}" role="switch" aria-checked="${ui.afford}" data-act="sp-afford">${icon('coins')}Can afford</button>${showChips}<i class="sp-chip-sep" aria-hidden="true"></i>${sets}<button class="sp-chip${ui.tier !== 'all' ? ' on' : ''}" data-act="sp-tier" aria-label="Tier: ${esc(tierName)}. Tap to change">${esc(tierName)}</button><button class="sp-chip" data-act="sp-sort" aria-label="Sort: ${esc(sort.name)}. Tap to change"><span class="sp-chip-k">Sort</span>${esc(sort.short)}</button>${reset}
  </div>`;
}

function category(s: SaveData, cat: Cat): string {
  const def = CATS.find((c) => c.id === cat)!;
  const cmp = sorter(ui.sort);
  const sh = cat !== 'extras';
  const all = ITEMS.filter((it) => def.slots.includes(it.slot));
  const f = all.filter((it) => passes(s, it, ui));
  const sale = f.filter((it) => it.price > 0);
  const st = new Map(f.map((it) => [it.id, shopState(s, it)]));
  const now = sale.filter((it) => (ui.afford ? st.get(it.id) === 'buy' : st.get(it.id) === 'buy' || st.get(it.id) === 'short')).sort(cmp);
  const mine = f.filter((it) => isOwned(s, it)).sort((a, b) => Number(s.equipped[b.slot] === b.id) - Number(s.equipped[a.slot] === a.id) || cmp(a, b));
  const later = sale.filter((it) => st.get(it.id) === 'locked').sort((a, b) => (ui.sort === 'price' ? venue(a.venue).xp - venue(b.venue).xp : 0) || cmp(a, b));
  const earnList = f.filter((it) => st.get(it.id) === 'earn').sort(cmp);
  const earnedAll = all.filter((it) => shopState(s, it) === 'earn').length;
  const earnNote = earnedAll
    ? `<button class="sp-earned" data-act="sp-club:${cat}">${icon('trophy')}<span><b><span class="tnum">${earnedAll}</span> more ${esc(def.name.toLowerCase())} are earned, not bought</b><span>Rivals, cups, tours, Ranked and goals award them. Your Locker shows how.</span></span>${icon('right')}</button>`
    : '';
  const earnSec = section(`${cat}:earn`, 'Earned, not bought', earnList, s, { count: true, sub: 'Rewards for play · never sold', n: 6, shelf: sh });

  let body: string;
  if (ui.sets && ['cue', 'balls', 'felt'].includes(cat)) {
    // grouped by collection, every state in one place so a set reads as a set
    const shown = f.filter((it) => it.price > 0 || isOwned(s, it));
    const groups = COLLECTIONS.map((col) => ({ col, list: shown.filter((it) => collectionOf(it)?.id === col.id).sort(cmp) })).filter((g) => g.list.length);
    const single = shown.filter((it) => !collectionOf(it)).sort(cmp);
    body =
      groups.map((g) => section(`${cat}:set:${g.col.id}`, esc(g.col.name), g.list, s, { head: colHead(s, g.col), shelf: sh })).join('') +
      section(`${cat}:single`, 'Singles', single, s, { sub: 'Not part of a set', count: true, shelf: sh });
  } else {
    body = `${section(`${cat}:sale`, ui.afford ? 'You can afford' : 'For sale', now, s, { count: true, shelf: sh })}
    ${section(`${cat}:mine`, 'Yours', mine, s, { count: true, n: 6, shelf: sh })}
    ${section(`${cat}:later`, 'Opens later', later, s, { count: true, sub: 'Reach the venue to buy', n: 6, shelf: sh })}`;
  }
  const empty = !now.length && !mine.length && !later.length && !earnList.length && !(ui.sets && f.length);
  const clear = filtering() || ui.afford ? ' <button class="sp-link" data-act="sp-reset">Clear filters</button>' : '';
  const none = empty
    ? `<p class="sp-none">${filtering() ? 'Nothing here matches these filters.' : ui.afford ? 'Nothing here is within your coins yet.' : 'You own every item here that is for sale.'}${clear}</p>`
    : !now.length && !ui.sets && !filtering()
      ? `<p class="sp-none">${ui.afford ? 'Nothing here is within your coins yet.' : later.length ? 'Everything open to you here is bought. More stock arrives as new venues open.' : 'You own every item here that is for sale.'}${ui.afford ? clear : ''}</p>`
      : '';
  return `${none}${body}${earnSec}${earnNote}`;
}

function header(s: SaveData): string {
  return `<header class="top-bar sp-bar"><button class="sp-earn" data-act="quick" aria-label="Earn coins: play a rack"><i class="coin sm" aria-hidden="true"></i><span>Earn</span></button><h1 class="screen-title">Pro Shop</h1><span class="hd-wallet tnum sp-wallet" aria-label="${s.coins} coins"><i class="coin"></i><span class="sp-wallet-n">${s.coins.toLocaleString()}</span></span><i class="sp-top-sen" aria-hidden="true"></i></header>`;
}

function shopScreen(app: PluginHost): string {
  const s = app.data;
  const tabs = CATS.map((c) => {
    if (c.id === 'extras' && !ITEMS.some((it) => c.slots.includes(it.slot) && it.price > 0)) return '';
    const on = ui.cat === c.id;
    const fresh = c.id !== 'featured' && freshIn(s, c.slots);
    return `<button class="sp-tab${on ? ' on' : ''}" role="tab" aria-selected="${on}" data-act="sp-cat:${c.id}"${fresh ? ` aria-label="${c.tab}, new stock"` : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${TAB_ICON[c.id]}</svg><span class="sp-tab-nm">${c.tab}</span>${fresh ? '<i class="sp-fresh" aria-hidden="true"></i>' : ''}</button>`;
  }).join('');
  return `<div class="screen has-nav shop"><div class="column">
    ${header(s)}
    <div class="sp-top"><div class="sp-tabs" role="tablist" aria-label="Shop shelves">${tabs}</div></div>
    ${ui.cat === 'featured' ? '' : chipsHtml(ui.cat)}
    <div class="sp-body">${ui.cat === 'cue' ? slot('shop-studio', s) : ''}${ui.cat === 'featured' ? featured(s) : category(s, ui.cat)}</div>
  </div>${bottomNav('shop')}</div>`;
}

// ---------------------------------------------------------------- product sheet
const STAGE_SLOTS = LOADOUT_SLOTS as readonly string[];

/** "1,950 · after buying 4,050" on one line; the two figures stay whole (non-wrapping cells) */
function moneyRow(s: SaveData, it: Item): string {
  const m = moneyAfter(s, it);
  return `<dl class="sp-money tnum"><div><dt class="sr-only">Price</dt><dd>${coins(m.price, 'gold')}</dd></div><div><dt>After buying</dt><dd>${coins(m.after)}</dd></div></dl>`;
}

function sheetHtml(s: SaveData, it: Item, done = false, from = s.coins, skeleton = false): string {
  const st = shopState(s, it);
  const v = venue(it.venue);
  const stage = STAGE_SLOTS.includes(it.slot);
  const tier = tierOf(it);
  const earned = isEarned(it) || st === 'earn';
  const col = collectionOf(it);
  const view = done && stage ? 'table' : 'show';
  const accent = accentOf(it);
  const stamp = done ? '<span class="sp-stamp" aria-hidden="true">Owned</span>' : '';
  // V28: the first frame carries the close-up's frame only; openSheet swaps the art in after it is painted
  const show = skeleton ? showcaseSkeleton(it, accent) : showcaseHtml(it, accent);
  const art = stage
    ? `<div class="sp-view" data-view="${view}">${stamp}<div class="sp-pane sp-pane-show"${view === 'show' ? '' : ' hidden'}>${show}</div><div class="sp-pane sp-pane-table"${view === 'table' ? '' : ' hidden'}><div class="sp-stage"><canvas class="sp-stage-cv" aria-hidden="true"></canvas></div><p class="sp-cap">${done ? 'Your table now' : st === 'equipped' ? 'On your table' : 'Preview on your table'}</p></div>
      <div class="sp-seg" role="group" aria-label="Preview"><button class="${view === 'show' ? 'on' : ''}" aria-pressed="${view === 'show'}" data-act="sp-view:show">Close-up</button><button class="${view === 'table' ? 'on' : ''}" aria-pressed="${view === 'table'}" data-act="sp-view:table">On your table</button></div></div>`
    : `<div class="sp-view" data-view="show">${stamp}<div class="sp-pane sp-pane-show">${show}</div></div>`;
  const links: string[] = [];
  const link = (act: string, ic: string, text: string): string => `<button class="sp-lnk" data-act="${act}">${icon(ic)}<span>${text}</span></button>`;
  let status = '';
  let main = '';
  if (done) {
    status = `<div class="sp-done" role="status">${icon('check')}<span><b>Bought and ${it.slot === 'sign' ? 'applied' : 'equipped'}</b><span class="sp-bal">Balance <span class="sp-coins tnum"><i class="coin sm" aria-hidden="true"></i><span class="sp-tick" data-from="${from}">${s.coins.toLocaleString()}</span></span></span></span></div>`;
    main = `<button class="btn btn-primary sp-buy" data-act="quick">${icon('play')}Play a rack</button>`;
    links.push(link('sp-close', 'bag', 'Keep shopping'));
  } else if (st === 'buy') {
    status = moneyRow(s, it);
    main = `<button class="btn btn-primary sp-buy" data-act="sp-buy:${it.id}">${icon('bag')}Buy &amp; equip</button>`;
  } else if (st === 'short') {
    const pct = Math.max(4, Math.min(100, Math.round((s.coins / it.price) * 100)));
    status = `<div class="sp-save"><p class="tnum">${coins(it.price, 'gold')}<span>You have ${s.coins.toLocaleString()}</span></p><div class="bar" role="progressbar" aria-label="Saved toward this" aria-valuenow="${s.coins}" aria-valuemax="${it.price}"><i style="width:${pct}%"></i></div></div>`;
    main = `<button class="btn btn-ghost sp-buy" aria-disabled="true" data-act="noop">Need ${(it.price - s.coins).toLocaleString()} more coins</button>`;
    links.push(link('quick', 'play', 'Play a rack to earn'));
  } else if (st === 'owned') {
    main = `<button class="btn btn-primary sp-buy" data-act="sp-equip:${it.id}">${icon('check')}${it.slot === 'sign' ? 'Apply' : 'Equip'}</button>`;
  } else if (st === 'equipped') {
    main = `<button class="btn btn-ghost sp-buy is-on" aria-disabled="true" data-act="noop">${icon('check')}Equipped</button>`;
  } else if (st === 'earn') {
    // never a price and never a buy button: this one is a reward
    status = `<p class="sp-earn-how"><b>${icon('trophy')}Earned, not sold</b><span>${esc(it.earn?.text ?? 'Awarded for play. Check the Club Locker for how.')}</span></p>`;
    main = `<button class="btn btn-secondary sp-buy" data-act="sp-club:${LOCKER_OF[it.slot] ?? 'extras'}">${icon('club')}Open the Club Locker</button>`;
  } else if (v11BuyBlock(s, it.id)) {
    status = `<p class="sp-lock-note">${esc(v11BuyBlock(s, it.id)!)}</p>`;
    main = `<button class="btn btn-ghost sp-buy" aria-disabled="true" data-act="noop">${icon('lock')}Locked</button>`;
    links.push(link('nav:afterhours', 'star', 'Open After Hours'));
  } else {
    status = `<p class="sp-lock-note">${esc(lockInfo(s, it).long)} Every rack you play earns more.</p>`;
    main = `<button class="btn btn-ghost sp-buy" aria-disabled="true" data-act="noop">${icon('lock')}Unlocks at ${v.xp.toLocaleString()} XP</button>`;
  }
  if (stage && !done && st !== 'earn') links.push(link(`sp-studio:${it.id}`, 'brush', 'Try in the Studio'));
  if (col && !done) {
    const p = collectionProgress(col, s.owned);
    links.push(`<button class="sp-lnk sp-setline" data-act="sp-col:${col.id}">${icon('shelf')}<span>${esc(col.name)} <small class="tnum">${p.done ? 'complete' : `${p.owned}/${p.total}`}</small></span></button>`);
  }
  const pill = earned ? `<span class="sp-pill rw">${esc(earnLabel(it))} reward</span>` : `<span class="sp-pill t-${tier}">${TIER_NAME[tier]}</span>`;
  const newTag = isNewStock(it) ? `<span class="sp-pill nw">New</span>` : '';
  // V24: the facts at a glance: rarity, what it is, where it is sold, and the set it completes
  const setP = col ? collectionProgress(col, s.owned) : null;
  const stats = `<dl class="sp-stats">
      <div class="sp-st-r"><dt>Rarity</dt><dd><i class="sp-gem" aria-hidden="true"></i>${earned ? 'Reward' : TIER_NAME[tier]}</dd></div>
      ${col ? '' : `<div><dt>Type</dt><dd>${esc(SLOT_NAME[it.slot] ?? it.slot)}</dd></div>`}
      <div><dt>${earned ? 'Earned in' : 'Sold at'}</dt><dd>${esc(v.name)}</dd></div>
      ${col && setP ? `<div><dt>Set</dt><dd class="tnum">${setP.owned}/${setP.total}</dd></div>` : ''}
    </dl>`;
  return `<div class="sheet-wrap${done ? ' sp-bought' : ''}" data-sheet="shop" data-item="${it.id}"><div class="card sheet sp-sheet t-${tier}${done ? ' done' : ''}${earned ? ' earned' : ''}" style="--ac:${accent}" role="dialog" aria-modal="true" aria-labelledby="sp-h">
    <button class="sp-x" data-act="sp-close" aria-label="Close">${X_ICON}</button>
    ${art}
    <div class="sp-info">
      <span class="kicker">${pill}${newTag}<span class="sp-kd">${esc(SLOT_NAME[it.slot] ?? it.slot)} · ${esc(v.name)}</span></span>
      <h2 id="sp-h">${esc(it.name)}</h2>
      <p class="sp-desc">${esc(it.desc)}</p>
    </div>
    ${done ? '' : stats}
    ${status}${main}
    ${links.length ? `<div class="sp-links">${links.join('')}</div>` : ''}
  </div></div>`;
}

/** swipe the sheet down (from its top, not mid-scroll) to close it */
function wireSwipe(app: PluginHost, wrap: HTMLElement): void {
  const sh = wrap.querySelector('.sheet') as HTMLElement | null;
  if (!sh) return;
  let y0 = 0;
  let dy = 0;
  let on = false;
  sh.addEventListener(
    'touchstart',
    (e) => {
      on = sh.scrollTop <= 0 && e.touches.length === 1;
      y0 = e.touches[0]?.clientY ?? 0;
      dy = 0;
    },
    { passive: true },
  );
  sh.addEventListener(
    'touchmove',
    (e) => {
      if (!on) return;
      dy = Math.max(0, (e.touches[0]?.clientY ?? y0) - y0);
      sh.style.transform = dy > 6 ? `translateY(${Math.round(dy)}px)` : '';
    },
    { passive: true },
  );
  const end = (): void => {
    if (!on) return;
    on = false;
    if (dy > 90) {
      closeSheet(app, wrap);
      return;
    }
    if (!dy) return;
    sh.style.transition = 'transform 0.18s ease-out';
    sh.style.transform = '';
    window.setTimeout(() => (sh.style.transition = ''), 200);
  };
  sh.addEventListener('touchend', end);
  sh.addEventListener('touchcancel', end);
}

/** close a shop sheet, and light up the card just bought */
function closeSheet(app: PluginHost, wrap: HTMLElement): void {
  closeSheetAnimated(wrap, app.reducedMotion());
  const id = ui.flash;
  if (!id) return;
  ui.flash = '';
  if (app.reducedMotion()) return;
  for (const c of app.root.querySelectorAll<HTMLElement>(`.screen.shop:not(.leaving) [data-act="sp-open:${id}"]`)) {
    c.classList.remove('flash');
    void c.offsetWidth;
    c.classList.add('flash');
  }
}

/** wire a freshly inserted sheet wrapper: tap outside or swipe down closes, paint what is visible */
function wireSheet(app: PluginHost, wrap: HTMLElement): void {
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap) closeSheet(app, wrap);
  });
  wireSwipe(app, wrap);
  paintBallSwatches(wrap);
}

function paintView(app: PluginHost, wrap: HTMLElement, it: Item, view: 'show' | 'table'): void {
  const done = (wrap.dataset.painted ?? '').split(',');
  if (done.includes(view)) return;
  wrap.dataset.painted = [...done, view].join(',');
  if (view === 'show') {
    paintShowcase(wrap, it, app.data);
    return;
  }
  const cv = wrap.querySelector('.sp-stage-cv') as HTMLCanvasElement | null;
  if (cv && LOADOUT_SLOTS.includes(it.slot as LoadoutSlot)) {
    // the bought (or previewed) item on the player's own table
    requestAnimationFrame(() => {
      try {
        paintLook(cv, app.data, { [it.slot]: it.id });
      } catch (e) {
        console.warn('[rackside] shop preview failed', e);
      }
    });
  }
}

/** count a number from `from` to its shown value (coins after a purchase) */
function tick(el: HTMLElement | null, from: number, to: number, reduced: boolean, ms = 650): void {
  if (!el || reduced || from === to) return;
  const t0 = performance.now();
  const step = (now: number): void => {
    if (!el.isConnected) return;
    const k = Math.min(1, (now - t0) / ms);
    const e = 1 - (1 - k) ** 3;
    el.textContent = Math.round(from + (to - from) * e).toLocaleString();
    if (k < 1) requestAnimationFrame(step);
  };
  el.textContent = from.toLocaleString();
  requestAnimationFrame(step);
}

function openSheet(app: PluginHost, id: string, done = false, from = app.data.coins): void {
  const it = item(id);
  if (!it) return;
  app.root.querySelector('[data-sheet="shop"]')?.remove();
  // V28 (MOT-16): the tap inserts the sheet with a static frame for the close-up, so the sheet is on screen in the
  // next frame; the close-up's art is built and painted in the task after that frame, and fades in (opacity only)
  const lazy = !done && typeof requestAnimationFrame === 'function';
  app.root.insertAdjacentHTML('beforeend', sheetHtml(app.data, it, done, from, lazy));
  const wrap = app.root.querySelector('[data-sheet="shop"]') as HTMLElement | null;
  if (!wrap) return;
  wireSheet(app, wrap);
  const view = (wrap.querySelector('.sp-view') as HTMLElement | null)?.dataset.view === 'table' ? 'table' : 'show';
  if (lazy) requestAnimationFrame(() => window.setTimeout(() => fillArt(app, wrap, it), 0));
  else paintView(app, wrap, it, view);
  if (done) tick(wrap.querySelector('.sp-tick'), from, app.data.coins, app.reducedMotion());
  (wrap.querySelector('.sp-buy:not([aria-disabled]), .btn-primary') as HTMLElement | null)?.focus({ preventScroll: true });
}

/** swap a skeleton close-up for the real one (same boxes), paint it, and let it fade up */
function fillArt(app: PluginHost, wrap: HTMLElement, it: Item): void {
  const pane = wrap.querySelector('.sp-pane-show') as HTMLElement | null;
  if (!wrap.isConnected || !pane?.querySelector(':scope > .sp-ph')) return;
  pane.innerHTML = showcaseHtml(it, accentOf(it));
  if (!app.reducedMotion()) pane.querySelector('.sp-show')?.classList.add('sp-fill');
  paintBallSwatches(pane);
  // the close-up is painted when it is filled; a later switch back to it must not paint it twice
  const done = (wrap.dataset.painted ?? '').split(',').filter((v) => v && v !== 'show');
  wrap.dataset.painted = done.join(',');
  paintView(app, wrap, it, 'show');
}

function openCollection(app: PluginHost, id: string): void {
  const col = COLLECTIONS.find((c) => c.id === id);
  if (!col) return;
  app.root.querySelector('[data-sheet="shop"]')?.remove();
  app.root.insertAdjacentHTML('beforeend', colSheetHtml(app.data, col));
  const wrap = app.root.querySelector('[data-sheet="shop"]') as HTMLElement | null;
  if (wrap) wireSheet(app, wrap);
}

const shopEl = (app: PluginHost): HTMLElement | null => app.root.querySelector('.screen.shop:not(.leaving)');
function rememberScroll(app: PluginHost): void {
  const sc = shopEl(app);
  if (sc) ui.scroll = sc.scrollTop;
}
function rerender(app: PluginHost): void {
  rememberScroll(app);
  app.render();
  const sc = shopEl(app);
  if (sc) sc.scrollTop = ui.scroll;
}

// ---------------------------------------------------------------- spotlight carousel
let autoTimer = 0;
let pausedUntil = 0;
const SLIDE_MS = 5500;
function track(app: PluginHost): HTMLElement | null {
  return app.root.querySelector('.screen.shop:not(.leaving) .sp-slides');
}
/** one slide's width plus the gap between slides */
const stepOf = (t: HTMLElement): number => Math.max(1, t.clientWidth + (parseFloat(getComputedStyle(t).columnGap) || 0));
function showSlide(t: HTMLElement, i: number, smooth: boolean): void {
  t.scrollTo({ left: i * stepOf(t), behavior: smooth ? 'smooth' : 'auto' });
}
function markDots(t: HTMLElement, i: number): void {
  const dots = t.parentElement?.querySelectorAll<HTMLElement>('.sp-dots button') ?? [];
  dots.forEach((d, k) => {
    d.classList.toggle('on', k === i);
    d.setAttribute('aria-current', String(k === i));
  });
  [...t.children].forEach((sl, k) => sl.classList.toggle('on', k === i));
}
function wireCarousel(app: PluginHost): void {
  const t = track(app);
  if (!t) return;
  const n = t.children.length;
  ui.slide = Math.min(ui.slide, n - 1);
  if (ui.slide > 0) showSlide(t, ui.slide, false);
  let raf = 0;
  t.addEventListener(
    'scroll',
    () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const i = Math.max(0, Math.min(n - 1, Math.round(t.scrollLeft / stepOf(t))));
        if (i !== ui.slide) {
          ui.slide = i;
          markDots(t, i);
        }
      });
    },
    { passive: true },
  );
  // a finger on the spotlight holds it still for a while
  const hold = (): void => {
    pausedUntil = performance.now() + 9000;
  };
  t.addEventListener('pointerdown', hold, { passive: true });
  t.addEventListener('touchstart', hold, { passive: true });
  t.addEventListener('wheel', hold, { passive: true });
  if (n < 2 || app.reducedMotion() || autoTimer) return;
  autoTimer = window.setInterval(() => {
    const cur = track(app);
    if (!cur || app.screen !== 'shop') {
      window.clearInterval(autoTimer);
      autoTimer = 0;
      return;
    }
    if (app.reducedMotion() || document.hidden || performance.now() < pausedUntil || app.root.querySelector('.sheet-wrap')) return;
    const r = cur.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) return;
    showSlide(cur, (ui.slide + 1) % cur.children.length, true);
  }, SLIDE_MS);
}

/**
 * V24: the category rail gets its felt backdrop (covering the screen's top padding and the safe area) only while it
 * is stuck. A 1px sentinel just above the rail tells an IntersectionObserver when it has scrolled past the sticky
 * line: no scroll handler, no layout reads while scrolling.
 */
let stickIO: IntersectionObserver | null = null;
/**
 * V26: wired after the Shop's first frame, not in the tap: reading the screen's computed padding straight after the
 * new Shop DOM went in forced a style pass over the whole Shop on the tap's task (~190 ms at 4x CPU). By the next
 * task the frame has resolved style, so the read is free. The observer's first callback lands after a frame anyway.
 */
let stickJob = 0;
function wireStickSoon(app: PluginHost): void {
  stickIO?.disconnect();
  stickIO = null;
  const id = ++stickJob;
  if (typeof requestAnimationFrame !== 'function') return wireStick(app);
  requestAnimationFrame(() =>
    window.setTimeout(() => {
      if (id === stickJob) wireStick(app);
    }, 0),
  );
}
function wireStick(app: PluginHost): void {
  stickIO?.disconnect();
  stickIO = null;
  const sc = shopEl(app);
  const sen = sc?.querySelector('.sp-top-sen') as HTMLElement | null;
  const top = sc?.querySelector('.sp-top') as HTMLElement | null;
  if (!sc || !sen || !top || typeof IntersectionObserver === 'undefined') return;
  const pad = parseFloat(getComputedStyle(sc).paddingTop) || 0;
  stickIO = new IntersectionObserver(
    ([e]) => {
      if (!e?.rootBounds) return;
      top.classList.toggle('stuck', !e.isIntersecting && e.boundingClientRect.top < e.rootBounds.top + 1);
    },
    { root: sc, rootMargin: `${-Math.max(0, Math.round(pad) - 1)}px 0px 0px 0px`, threshold: 0 },
  );
  stickIO.observe(sen);
}

/** remember which affordable items the player has seen, so the Shop tab only lights up for new ones */
function markSeen(app: PluginHost): void {
  const ids = affordable(app.data).map((it) => it.id);
  const seen = (app.data.ext['shop-seen'] as string[] | undefined) ?? [];
  if (ids.every((id) => seen.includes(id))) return;
  app.data.ext['shop-seen'] = [...new Set([...seen.filter((id) => !app.data.owned.includes(id)), ...ids])];
  app.persist();
}
export function unseenDeals(s: SaveData): number {
  const seen = (s.ext['shop-seen'] as string[] | undefined) ?? [];
  return affordable(s).filter((it) => !seen.includes(it.id)).length;
}

registerScreen('shop', {
  render: shopScreen,
  tab: 'shop',
  after: (app) => {
    markSeen(app);
    wireCarousel(app);
    wireStickSoon(app);
    // V22: cached sets on the first screenful are copied in now, so the swap's first frame already shows them
    // (a few drawImage calls); the rest of the cached stills (~100 ms at 4x throttle) and every bake wait
    const sc = shopEl(app);
    if (sc?.querySelector('canvas.sp-ball-cv[data-set]')) {
      const vh = window.innerHeight || 800;
      // V27: a Shop that opens at its top (fx.ts .cv-lazy) fills its cards after the first frame (deferPastSwap
      // below, while the incoming layer is still clear): a canvas fill in the tap forced a whole-Shop style and
      // layout inside it. A restored scroll position still fills what shows before the first frame
      const top = sc.classList.contains('cv-lazy');
      let n = 0;
      paintCardBalls(sc, (cv) => {
        if (top || n >= 8 || !cardBaked(cv.dataset.set ?? '')) return false;
        const r = cv.getBoundingClientRect();
        return r.bottom > 0 && r.top < vh && ++n > 0;
      });
    }
    deferPastSwap(() => {
      paintCardBalls(app.root);
      // keep the chosen pill in view if the bar ever scrolls (read after the first frame: no forced layout in the swap)
      const on = app.root.querySelector('.screen.shop:not(.leaving) .sp-tab.on') as HTMLElement | null;
      const bar = on?.parentElement;
      if (on && bar && bar.scrollWidth > bar.clientWidth + 1) bar.scrollLeft = Math.max(0, on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2);
    });
  },
});

registerAction('sp-cat', (app, [c]) => {
  if (!CATS.some((x) => x.id === c)) return;
  const moved = ui.cat !== c;
  if (moved) ui.open.clear();
  // V23: the lit pill glides from the old shelf to the new one (one rect read before, one after), the shelf fades up
  const was = moved && !app.reducedMotion() ? (shopEl(app)?.querySelector('.sp-tab.on') as HTMLElement | null)?.getBoundingClientRect() : null;
  ui.cat = c as Cat;
  app.render();
  const sc = shopEl(app);
  if (sc && was) {
    const on = sc.querySelector('.sp-tab.on') as HTMLElement | null;
    const now = on?.getBoundingClientRect();
    if (on && now?.width) {
      on.style.setProperty('--sp-fx', `${Math.round(was.left - now.left)}px`);
      on.style.setProperty('--sp-fs', (was.width / now.width).toFixed(3));
      on.classList.add('sp-glide');
    }
    sc.querySelector('.sp-body')?.classList.add('sp-in');
  }
  const top = sc?.querySelector('.sp-top') as HTMLElement | null;
  // keep the bar in view: a new shelf starts at its top
  if (sc && top && sc.scrollTop > top.offsetTop - 8) sc.scrollTop = Math.max(0, top.offsetTop - 8);
});
registerAction('sp-afford', (app) => {
  ui.afford = !ui.afford;
  rerender(app);
});
registerAction('sp-show', (app, [x]) => {
  if (!SHOWS.some((o) => o.id === x)) return;
  ui.show = x as Show;
  rerender(app);
});
registerAction('sp-tier', (app) => {
  ui.tier = TIER_ORDER[(TIER_ORDER.indexOf(ui.tier) + 1) % TIER_ORDER.length];
  rerender(app);
});
registerAction('sp-sort', (app) => {
  ui.sort = SORTS[(SORTS.findIndex((o) => o.id === ui.sort) + 1) % SORTS.length].id;
  rerender(app);
});
registerAction('sp-sets', (app) => {
  ui.sets = !ui.sets;
  rerender(app);
});
registerAction('sp-reset', (app) => {
  ui.show = 'all';
  ui.tier = 'all';
  ui.afford = false;
  rerender(app);
});
registerAction('sp-more', (app, parts) => {
  // section keys hold a colon ('cue:sale'), which the action router splits: join the parts back
  ui.open.add(parts.join(':'));
  rerender(app);
});
registerAction('sp-see', (app, [what]) => {
  if (what !== 'new') return;
  ui.show = 'new';
  ui.tier = 'all';
  ACTIONS['sp-cat']?.(app, [newestShelf(app.data)]);
});
registerAction('sp-slide', (app, [i]) => {
  const t = track(app);
  if (!t) return;
  pausedUntil = performance.now() + 9000;
  showSlide(t, Math.max(0, Math.min(t.children.length - 1, Number(i) || 0)), !app.reducedMotion());
});
registerAction('sp-open', (app, [id]) => openSheet(app, id));
registerAction('sp-col', (app, [id]) => openCollection(app, id));
registerAction('sp-close', (app) => {
  const wrap = app.root.querySelector('[data-sheet="shop"]') as HTMLElement | null;
  if (wrap) closeSheet(app, wrap);
});
registerAction('sp-view', (app, [v]) => {
  const wrap = app.root.querySelector('[data-sheet="shop"]') as HTMLElement | null;
  const box = wrap?.querySelector('.sp-view') as HTMLElement | null;
  if (!wrap || !box || (v !== 'show' && v !== 'table')) return;
  const it = item(wrap.dataset.item ?? '');
  box.dataset.view = v;
  (box.querySelector('.sp-pane-show') as HTMLElement).hidden = v !== 'show';
  (box.querySelector('.sp-pane-table') as HTMLElement).hidden = v !== 'table';
  for (const b of box.querySelectorAll<HTMLElement>('.sp-seg button')) {
    const on = b.dataset.act === `sp-view:${v}`;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  }
  if (it) paintView(app, wrap, it, v);
});
/**
 * V23: the buy button charges for a beat (a fill sweeps across it) before the bought sheet shows. The purchase
 * itself is committed (and saved) at the tap: the charge is decoration only, so a re-render or a closed sheet
 * during it can never drop a purchase. After the beat the bought moment plays if the player is still on the
 * screen they bought from; if they have moved on, a toast confirms it.
 */
let charging = '';
registerAction('sp-buy', (app, [id]) => {
  if (charging) return;
  const btn = app.root.querySelector(`[data-sheet="shop"] [data-act="sp-buy:${id}"]`) as HTMLElement | null;
  if (!btn || app.reducedMotion()) return buyNow(app, id);
  const before = app.data.coins;
  const from = app.screen;
  if (!commitBuy(app, id)) return;
  charging = id;
  btn.classList.add('sp-charge');
  btn.setAttribute('aria-busy', 'true');
  window.setTimeout(() => {
    charging = '';
    if (app.screen === from) showBought(app, id, before);
    else app.toast(`${item(id)?.name ?? 'Item'} bought and equipped.`);
  }, 380);
});
function buyNow(app: PluginHost, id: string): void {
  const before = app.data.coins;
  if (commitBuy(app, id)) showBought(app, id, before);
}
/** buy and equip `id` and save; false (with a toast saying why) when it cannot be bought */
function commitBuy(app: PluginHost, id: string): boolean {
  const it = item(id);
  if (!it || it.price <= 0) {
    app.toast('This one is earned, not bought.');
    return false;
  }
  const r = buy(app.data, id);
  if (!r.ok) {
    app.toast(r.reason);
    return false;
  }
  app.data = equip(r.save, id);
  app.persist();
  return true;
}
/** the bought moment for a committed purchase: chime, wallet ticks down, the sheet comes back stamped Owned */
function showBought(app: PluginHost, id: string, before: number): void {
  sfx.purchase();
  // V28 (META-12): the sheet and the Shop behind it change in place (no re-render: the art stays mounted, the
  // scroll stays put and nothing blinks). A sheet that is not open (or a Shop that is not on screen) re-renders.
  if (morphBought(app, id, before)) {
    patchCards(app, id);
    ui.flash = id;
    const n = app.root.querySelector('.screen.shop:not(.leaving) .sp-wallet-n') as HTMLElement | null;
    if (n) {
      n.textContent = app.data.coins.toLocaleString();
      n.parentElement?.setAttribute('aria-label', `${app.data.coins} coins`);
    }
    tick(n, before, app.data.coins, app.reducedMotion());
    celebrateBuy(app);
    return;
  }
  // the card behind the sheet flips to Equipped now, and lights up when the sheet closes
  ui.flash = id;
  rerender(app);
  tick(app.root.querySelector('.screen.shop:not(.leaving) .sp-wallet-n'), before, app.data.coins, app.reducedMotion());
  openSheet(app, id, true, before);
  celebrateBuy(app);
}

const htmlEl = (html: string): HTMLElement | null => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement | null;
};

/**
 * turn the open product sheet into its bought state where it stands: the close-up (or table) keeps its painted
 * art and gets the Owned stamp; the text, the status and the actions around it are swapped. Cues stay on the
 * close-up (a shine runs down the shaft); cloth, trim and ball sets move to the table view, where they read.
 */
function morphBought(app: PluginHost, id: string, before: number): boolean {
  const it = item(id);
  const wrap = app.root.querySelector(`[data-sheet="shop"][data-item="${id}"]:not(.closing)`) as HTMLElement | null;
  const sh = wrap?.querySelector('.sp-sheet') as HTMLElement | null;
  const view = sh?.querySelector(':scope > .sp-view') as HTMLElement | null;
  if (!it || !wrap || !sh || !view || !shopEl(app) || typeof document === 'undefined') return false;
  const fw = htmlEl(sheetHtml(app.data, it, true, before));
  const fsh = fw?.querySelector('.sp-sheet') as HTMLElement | null;
  const fview = fsh?.querySelector(':scope > .sp-view') as HTMLElement | null;
  if (!fw || !fsh || !fview) return false;
  // a skeleton still waiting for its art is filled now, so the stamp lands on the real item
  if (view.querySelector('.sp-pane-show > .sp-ph')) fillArt(app, wrap, it);
  view.querySelector('.sp-stamp')?.remove();
  const stamp = fview.querySelector('.sp-stamp');
  if (stamp) view.prepend(stamp);
  const cap = view.querySelector('.sp-cap');
  if (cap) cap.textContent = 'Your table now';
  if (it.slot === 'cue' && !app.reducedMotion()) view.querySelector('.sp-pane-show .sp-show')?.insertAdjacentHTML('beforeend', '<i class="sp-shine" aria-hidden="true"><i></i></i>');
  fview.replaceWith(view);
  sh.className = fsh.className;
  sh.replaceChildren(...Array.from(fsh.childNodes));
  wrap.classList.add('sp-bought', 'sp-morph');
  if (STAGE_SLOTS.includes(it.slot) && it.slot !== 'cue' && view.dataset.view !== 'table') ACTIONS['sp-view']?.(app, ['table']);
  tick(sh.querySelector('.sp-tick'), before, app.data.coins, app.reducedMotion());
  (sh.querySelector('.sp-buy') as HTMLElement | null)?.focus({ preventScroll: true });
  return true;
}

/**
 * the Shop behind the sheet catches up in place: every card and spotlight slide whose state the purchase changed
 * (the item bought, the one it replaced, the ones no longer affordable) gets its new chip, ribbon and label. The
 * card art (and its painted canvases) is left alone. The bought card plays a short stamp on its chip.
 */
function patchCards(app: PluginHost, boughtId: string): void {
  const sc = shopEl(app);
  if (!sc) return;
  const s = app.data;
  const STATES = ['buy', 'short', 'owned', 'equipped', 'locked', 'earn'];
  for (const el of sc.querySelectorAll<HTMLElement>('.sp-card[data-act^="sp-open:"], .sp-slide[data-act^="sp-open:"]')) {
    const it = item((el.dataset.act ?? '').slice('sp-open:'.length));
    if (!it) continue;
    const st = shopState(s, it);
    if (el.classList.contains('sp-slide')) {
      const foot = el.querySelector('.sp-sl-f');
      const was = el.dataset.st;
      if (!foot || was === st) continue;
      const kind = (Array.from(el.classList).find((c) => c.startsWith('k-')) ?? 'k-best').slice(2) as Slide['kind'];
      const fresh = htmlEl(slideHtml(s, { kind, it } as Slide, 0, 1));
      const ff = fresh?.querySelector('.sp-sl-f');
      if (ff) foot.innerHTML = ff.innerHTML;
      el.dataset.st = st;
      const lbl = el.getAttribute('aria-label') ?? '';
      const cut = lbl.indexOf(': ');
      if (cut > 0) el.setAttribute('aria-label', `${lbl.slice(0, cut)}: ${cardLabel(s, it, st)}`);
      continue;
    }
    if (el.classList.contains(st)) continue;
    const fresh = htmlEl(card(s, it));
    if (!fresh) continue;
    for (const c of STATES) el.classList.toggle(c, c === st);
    el.setAttribute('aria-label', fresh.getAttribute('aria-label') ?? '');
    const foot = el.querySelector('.sp-foot');
    const ff = fresh.querySelector('.sp-foot');
    if (foot && ff) foot.innerHTML = ff.innerHTML;
    const art = el.querySelector('.sp-art');
    if (art) {
      art.querySelectorAll(':scope > .sp-rib, :scope > .sp-lockb, :scope > .sp-new').forEach((n) => n.remove());
      fresh.querySelectorAll('.sp-art > .sp-rib, .sp-art > .sp-lockb, .sp-art > .sp-new').forEach((n) => art.append(n));
    }
    if (it.id === boughtId && !app.reducedMotion()) {
      if (el.classList.contains('sp-flip')) {
        el.classList.remove('sp-flip');
        void el.offsetWidth;
      }
      el.classList.add('sp-flip');
    }
  }
}
/** the spent coins leave the wallet for the item; it pops, is stamped Owned, and a coin burst goes off */
function celebrateBuy(app: PluginHost): void {
  const wrap = app.root.querySelector('[data-sheet="shop"].sp-bought') as HTMLElement | null;
  const wallet = app.root.querySelector('.screen.shop:not(.leaving) .sp-wallet') as HTMLElement | null;
  const art = wrap?.querySelector('.sp-view') as HTMLElement | null;
  if (!wrap || !art || app.reducedMotion()) return;
  bump(wallet);
  coinFlight(app.root, wallet?.querySelector('.coin') ?? wallet, art, 6, (i) => {
    if (i === 0) burst(app.root, art, { n: 14, reach: 90, coins: true });
  });
}
registerAction('sp-equip', (app, [id]) => {
  const next = equip(app.data, id);
  if (next === app.data) return;
  app.data = next;
  app.persist();
  rerender(app);
  const wrap = app.root.querySelector('[data-sheet="shop"]') as HTMLElement | null;
  if (wrap) closeSheetAnimated(wrap, app.reducedMotion());
  app.toast(`${item(id)?.name} ${item(id)?.slot === 'sign' ? 'applied' : 'equipped'}. You will see it in your next rack.`);
});
registerAction('sp-studio', (app, [id]) => {
  app.go('studio');
  ACTIONS['st-pv']?.(app, [id]);
});
registerAction('sp-club', (app, [cat]) => {
  // the Club Locker opens on the same slot; its "more" row lists how each item is earned
  const host = app as PluginHost & { clubUi?: { tab: string; sel: string | null; filter: string } };
  if (host.clubUi) host.clubUi = { tab: 'locker', sel: null, filter: cat === 'extras' ? 'extras' : cat };
  app.go('club');
});

// ---------------------------------------------------------------- entry points
registerSlot('club-shop', (s) => {
  const n = affordable(s).length;
  return `<button class="card sp-entry" data-act="nav:shop"><span class="sp-entry-ico" aria-hidden="true">${icon('bag')}</span><span><b>Pro Shop</b><span>${n ? `<span class="tnum">${n}</span> item${n === 1 ? '' : 's'} you can buy now` : 'Cues, ball sets, cloth and table trim'} · ${coins(s.coins)}</span></span>${icon('right')}</button>`;
});
registerSlot('results-links', (s) => {
  const n = affordable(s).length;
  return n ? `<button class="btn btn-ghost btn-sm sp-res" data-act="nav:shop">${icon('bag')}Shop <span class="sp-n tnum">${n}</span></button>` : '';
});

/** the Club Locker: a loupe on the inlay of every cue tile, so a pattern reads at tile size */
function decorateLocker(app: PluginHost): void {
  const cues = new Map(ITEMS.filter((i) => i.slot === 'cue').map((i) => [i.name, i]));
  for (const tile of app.root.querySelectorAll<HTMLElement>('.screen:not(.leaving) .lk-item')) {
    const sw = tile.querySelector('.swatch');
    if (!sw || sw.querySelector('.sp-lp') || !sw.querySelector('.cue-art')) continue;
    const it = cues.get(tile.querySelector('.nm')?.textContent ?? '');
    if (it) sw.insertAdjacentHTML('beforeend', `<span class="sp-lp sm" style="--ac:${accentOf(it)}" aria-hidden="true">${cueLoupe(it, 'inlay')}</span>`);
  }
}

// a small dot on the Shop tab when something newly affordable is waiting
registerHook('screen-render', ({ app }: { app: PluginHost }) => {
  if (!app?.data) return;
  // V22: the spotlight timer stops when the Shop is left (it used to tick on, unseen, until its next slide)
  if (app.screen !== 'shop' && autoTimer) {
    window.clearInterval(autoTimer);
    autoTimer = 0;
  }
  if (app.screen === 'club') decorateLocker(app);
  const btn = app.root.querySelector('.screen:not(.leaving) .bottom-nav .nav-btn[data-act="nav:shop"]') as HTMLElement | null;
  if (!btn || app.screen === 'shop') return;
  const n = unseenDeals(app.data);
  if (n) {
    btn.insertAdjacentHTML('beforeend', `<i class="sp-dot" aria-hidden="true"></i>`);
    btn.setAttribute('aria-label', `Shop, ${n} new item${n === 1 ? '' : 's'} you can afford`);
  }
});

// test surface
export const __shop = { ui, shopScreen, sheetHtml, colSheetHtml, category, featured, CATS };
