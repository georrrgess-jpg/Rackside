/**
 * Pro Shop: one obvious place to buy cues, ball sets, cloths and table trim.
 *
 * Before this, buying lived inside Club's Cue Locker and Decor tabs, mixed with earned rewards, and a
 * purchase still had to be equipped in a second step. The shop is a bottom-bar tab (also reached from the
 * coin counter, Club and Results). Every card shows its price; tapping one opens a product sheet with a
 * large close-up (see shop-show.ts), a toggle for the player's own table and a single "Buy & equip" button.
 *
 * V13: filters and sort, collections (sets) with progress, a "New" badge for the V12 and V13 stock, clear lock
 * reasons, and a distinct frame (and no price, ever) for items that are earned rather than bought.
 */
import { registerScreen, registerAction, registerSlot, registerHook, ACTIONS, type PluginHost } from '../ui/plugins';
import { ITEMS, VENUES, item, venue, type Item } from '../game/data';
import { buy, equip, isVenueOpen, nextVenue } from '../game/economy';
import { v11BuyBlock } from '../game/v11';
import { LOADOUT_SLOTS, type SaveData, type LoadoutSlot } from '../game/save';
import { COLLECTIONS, collectionOf, collectionItems, collectionProgress, isNewStock, isNewest, type Collection } from '../game/collections';
import { bottomNav, esc, swatch, screenHeader } from '../ui/screens';
import { icon } from '../ui/icons';
import { paintBallSwatches, paintLook } from './studio';
import { showcaseHtml, cardBallsHtml, paintCardBalls, paintShowcase, cueLoupe } from './shop-show';
import { closeSheetAnimated, deferPastSwap } from '../ui/fx';
import { sfx } from '../audio/engine';
import './shop.css';

type Cat = 'featured' | 'cue' | 'balls' | 'felt' | 'trim' | 'extras';
const CATS: { id: Cat; name: string; tab: string; slots: Item['slot'][] }[] = [
  { id: 'featured', name: 'Featured', tab: 'Top', slots: [] },
  { id: 'cue', name: 'Cues', tab: 'Cues', slots: ['cue'] },
  { id: 'balls', name: 'Ball sets', tab: 'Balls', slots: ['balls'] },
  { id: 'felt', name: 'Cloth', tab: 'Cloth', slots: ['felt'] },
  { id: 'trim', name: 'Table trim', tab: 'Trim', slots: ['trim'] },
  { id: 'extras', name: 'Extras', tab: 'Extras', slots: ['ferrule', 'shelf', 'chalk', 'rail', 'sign', 'prop', 'emblem', 'frame'] },
];
const SLOT_NAME: Record<string, string> = { cue: 'Cue', balls: 'Ball set', felt: 'Cloth', trim: 'Table trim', ferrule: 'Ferrule', shelf: 'Lounge', chalk: 'Chalk', rail: 'Rails', sign: 'Lounge', prop: 'Lounge', emblem: 'Player card', frame: 'Player card' };
/** the Club Locker group an item lives in (its ids: cue, balls, felt, trim, card, room, extras) */
const LOCKER_OF: Record<string, string> = { cue: 'cue', balls: 'balls', felt: 'felt', trim: 'trim', emblem: 'card', frame: 'card', prop: 'room', sign: 'room', shelf: 'room' };

type Show = 'all' | 'new' | 'owned' | 'unowned';
type Sort = 'price' | 'priceDesc' | 'new' | 'name';
type TierFilter = 'all' | 'common' | 'rare' | 'epic' | 'legend';
const SHOWS: { id: Show; name: string }[] = [
  { id: 'all', name: 'All' },
  { id: 'new', name: 'New' },
  { id: 'owned', name: 'Owned' },
  { id: 'unowned', name: 'Not owned' },
];
const SORTS: { id: Sort; name: string }[] = [
  { id: 'price', name: 'Price: low to high' },
  { id: 'priceDesc', name: 'Price: high to low' },
  { id: 'new', name: 'Newest first' },
  { id: 'name', name: 'Name A to Z' },
];
const TIER_ORDER: TierFilter[] = ['all', 'common', 'rare', 'epic', 'legend'];

const ui: { cat: Cat; scroll: number; afford: boolean; show: Show; sort: Sort; tier: TierFilter; sets: boolean } = {
  cat: 'featured',
  scroll: 0,
  afford: false,
  show: 'all',
  sort: 'price',
  tier: 'all',
  sets: false,
};

/** tab icons (24 box, currentColor): one glyph per shelf */
const TAB_ICON: Record<Cat, string> = {
  featured: '<path d="M12 2.8l2.7 5.7 6.2.8-4.5 4.3 1.1 6.2L12 16.8l-5.5 3 1.1-6.2L3.1 9.3l6.2-.8Z" fill="currentColor"/>',
  cue: '<path d="M3.5 20.5 19 5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M3.5 20.5 8 16" stroke="currentColor" stroke-width="4.4" stroke-linecap="round"/><circle cx="20" cy="4" r="1.7" fill="currentColor"/>',
  balls: '<circle cx="12" cy="12" r="9" fill="currentColor"/><circle cx="12" cy="12" r="4.2" fill="#fff"/><path d="M8.2 7.2a6 6 0 0 1 3-1.4" stroke="#fff" stroke-width="1.6" stroke-linecap="round" fill="none" opacity=".7"/>',
  felt: '<rect x="3" y="5" width="18" height="14" rx="3" fill="currentColor" opacity=".35"/><rect x="3" y="5" width="18" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 9.5h12M6 14.5h12" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="16.5" cy="12" r="1.8" fill="currentColor"/>',
  trim: '<path d="M4 20V8a4 4 0 0 1 4-4h12" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/><path d="M9.5 20V12a2.5 2.5 0 0 1 2.5-2.5h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".6"/><circle cx="19" cy="19" r="1.6" fill="currentColor"/>',
  extras: '<rect x="4" y="9" width="16" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 9v11M4 13.5h16" stroke="currentColor" stroke-width="2"/><path d="M12 9c-2.6 0-4.5-1-4.5-2.6S9.5 4 12 9c2.5-5 4.5-3.6 4.5-2.6S14.6 9 12 9Z" fill="currentColor"/>',
};
const slotIcon = (slot: Item['slot']): string => TAB_ICON[slot === 'cue' ? 'cue' : slot === 'balls' ? 'balls' : slot === 'felt' ? 'felt' : slot === 'trim' ? 'trim' : 'extras'];

export type Tier = 'common' | 'rare' | 'epic' | 'legend';
const TIER_NAME: Record<Tier, string> = { common: 'Classic', rare: 'Rare', epic: 'Epic', legend: 'Legendary' };
/** how special an item feels, by price: it drives the card's glow and ribbon */
export function tierOf(it: Item): Tier {
  if (it.tier) return it.tier;
  const p = it.price > 0 ? it.price : 900;
  return p >= 1500 ? 'legend' : p >= 800 ? 'epic' : p >= 400 ? 'rare' : 'common';
}
const TIER_COL: Record<Tier, string> = { common: '#49e4d2', rare: '#6aa8ff', epic: '#b68cff', legend: '#ffc45f' };
/** the item's own colour, used to light its card */
function accentOf(it: Item): string {
  const c = (it.colors ?? {}) as Record<string, string | undefined>;
  const v = c.accent ?? c.felt ?? c.a ?? c.tip ?? c.metal ?? c.wood ?? TIER_COL[tierOf(it)];
  return /^#[0-9a-f]{3,8}$/i.test(v) ? v : TIER_COL[tierOf(it)];
}

/** short label for how an earned item is won (the ribbon on its frame) */
const EARN_LABEL: Record<string, string> = { rival: 'Rival', track: 'Season', ledger: 'Ledger', cup: 'Cup', night: 'Night', rivals: 'Rivals', drills: 'Drills', streak: 'Streak', rank: 'Ranked', milestone: 'Ranked', tour: 'Tour', level: 'Level', v11: 'After Hours' };
const earnLabel = (it: Item): string => EARN_LABEL[it.earn?.kind ?? ''] ?? 'Reward';
const isEarned = (it: Item): boolean => it.price <= 0 && !!it.earn;

/** everything sold for coins */
const FOR_SALE = (): Item[] => ITEMS.filter((it) => it.price > 0);

export type ShopState = 'equipped' | 'owned' | 'buy' | 'short' | 'locked' | 'earn';
export function shopState(s: SaveData, it: Item): ShopState {
  if (s.equipped[it.slot] === it.id) return 'equipped';
  if (s.owned.includes(it.id)) return 'owned';
  // an earn-only (or free default) item is never for sale: no price, no buy button
  if (it.price <= 0) return 'earn';
  if (v11BuyBlock(s, it.id) || !isVenueOpen(s, it.venue)) return 'locked';
  return s.coins >= it.price ? 'buy' : 'short';
}
/** items the player could buy right now */
export function affordable(s: SaveData): Item[] {
  return FOR_SALE().filter((it) => shopState(s, it) === 'buy');
}

/** why an item cannot be bought yet: a short tag for the card and the full sentence for title, label and sheet */
export function lockInfo(s: SaveData, it: Item): { short: string; long: string } {
  const block = v11BuyBlock(s, it.id);
  if (block) return { short: 'After Hours', long: block };
  const v = venue(it.venue);
  return { short: `${v.xp.toLocaleString()} XP`, long: `Sold once ${v.name} opens at ${v.xp.toLocaleString()} XP. You have ${s.xp.toLocaleString()} XP.` };
}

function coins(n: number, cls = ''): string {
  return `<span class="sp-coins tnum ${cls}"><i class="coin sm" aria-hidden="true"></i>${n.toLocaleString()}</span>`;
}

// ---------------------------------------------------------------- filters and sort
const isOwned = (s: SaveData, it: Item): boolean => s.owned.includes(it.id) || s.equipped[it.slot] === it.id;
const effPrice = (it: Item): number => (it.price > 0 ? it.price : 1e9);
const newRank = (it: Item): number => (isNewest(it) ? 0 : isNewStock(it) ? 1 : 2);
const byPrice = (a: Item, b: Item) => effPrice(a) - effPrice(b) || a.name.localeCompare(b.name);
const byPriceDesc = (a: Item, b: Item) => b.price - a.price || a.name.localeCompare(b.name);
function sorter(): (a: Item, b: Item) => number {
  switch (ui.sort) {
    case 'priceDesc':
      return (a, b) => (b.price > 0 ? b.price : -1) - (a.price > 0 ? a.price : -1) || a.name.localeCompare(b.name);
    case 'new':
      return (a, b) => newRank(a) - newRank(b) || byPrice(a, b);
    case 'name':
      return (a, b) => a.name.localeCompare(b.name);
    default:
      return byPrice;
  }
}
function passes(s: SaveData, it: Item): boolean {
  if (ui.tier !== 'all' && tierOf(it) !== ui.tier) return false;
  if (ui.show === 'new') return isNewStock(it);
  if (ui.show === 'owned') return isOwned(s, it);
  if (ui.show === 'unowned') return !isOwned(s, it);
  return true;
}
const filtering = (): boolean => ui.show !== 'all' || ui.tier !== 'all';

// ---------------------------------------------------------------- cards
/** a card's art: a rack strip for ball sets, a zoomed cue with an inlay loupe, the item swatch otherwise */
function cardArt(it: Item): string {
  if (it.slot === 'balls') return cardBallsHtml(it);
  if (it.slot === 'cue') return `<span class="sp-ico s-cue">${swatch(it)}</span><span class="sp-lp" aria-hidden="true">${cueLoupe(it, 'inlay')}</span>`;
  return `<span class="sp-ico s-${it.slot}">${swatch(it)}</span>`;
}

function footTag(s: SaveData, it: Item, st: ShopState): string {
  if (st === 'equipped') return `<span class="sp-tag eq">${icon('check')}In use</span>`;
  if (st === 'owned') return `<span class="sp-tag own">Owned · equip</span>`;
  if (st === 'locked') {
    const l = lockInfo(s, it);
    return `<span class="sp-tag lock" title="${esc(l.long)}">${icon('lock')}${esc(l.short)}</span>`;
  }
  if (st === 'earn') {
    const why = it.earn?.text ?? 'Earned by playing';
    return `<span class="sp-tag earn" title="${esc(why)}">${icon('trophy')}<span>${esc(why)}</span></span>`;
  }
  return `<span class="sp-price${st === 'buy' ? ' can' : ''}">${coins(it.price)}</span>`;
}

function card(s: SaveData, it: Item, big = false): string {
  const st = shopState(s, it);
  const tier = tierOf(it);
  const earned = isEarned(it);
  const label = `${it.name}, ${earned ? `${earnLabel(it)} reward` : TIER_NAME[tier]} ${SLOT_NAME[it.slot] ?? it.slot}. ${
    st === 'equipped' ? 'In use' : st === 'owned' ? 'Owned' : st === 'locked' ? lockInfo(s, it).long : st === 'earn' ? `Earned, not bought: ${it.earn?.text ?? 'play to earn it'}` : `${it.price} coins${st === 'short' ? `, ${it.price - s.coins} more needed` : ''}`
  }${isNewStock(it) ? '. New' : ''}`;
  const owned = st === 'equipped' || st === 'owned';
  const ribbon = earned
    ? `<span class="sp-rar rw">${icon('trophy')}${esc(earnLabel(it))}</span>`
    : tier !== 'common' && !owned
      ? `<span class="sp-rar">${TIER_NAME[tier]}</span>`
      : '';
  const badge = isNewStock(it) && !owned ? `<span class="sp-new${isNewest(it) ? ' v13' : ''}" aria-hidden="true">New</span>` : '';
  return `<button class="sp-card t-${tier} ${st}${earned ? ' earned' : ''}${it.slot === 'cue' ? ' is-cue' : ''}${big ? ' big' : ''}" style="--ac:${accentOf(it)}" data-act="sp-open:${it.id}" aria-label="${esc(label)}">
    <span class="sp-art"><i class="sp-spot" aria-hidden="true"></i>${cardArt(it)}<i class="sp-spark" aria-hidden="true"></i><i class="sp-floor" aria-hidden="true"></i>${ribbon}${badge}</span>
    <span class="sp-nm">${esc(it.name)}</span>
    <span class="sp-kind">${esc(SLOT_NAME[it.slot] ?? it.slot)}</span>
    ${footTag(s, it, st)}
  </button>`;
}

function rail(title: string, sub: string, list: Item[], s: SaveData): string {
  if (!list.length) return '';
  return `<section class="sp-sec"><h2 class="section-h">${title}${sub ? ` <small>${sub}</small>` : ''}</h2><div class="sp-rail">${list.map((it) => card(s, it)).join('')}</div></section>`;
}
function grid(title: string, sub: string, list: Item[], s: SaveData, extra = ''): string {
  if (!list.length) return '';
  // V10: long grids show 12 and fold the rest, so new stock never turns a tab into a wall
  const head = list.slice(0, 12);
  const rest = list.slice(12);
  const more = rest.length
    ? `<details class="more-locked sp-more"><summary class="row-btn collapsed"><span class="rb-ico" aria-hidden="true">${icon('bag')}</span><span><b class="tnum">Show ${rest.length} more</b><small>${esc(title)}</small></span>${icon('right')}</summary><div class="sp-grid">${rest.map((it) => card(s, it)).join('')}</div></details>`
    : '';
  return `<section class="sp-sec"><h2 class="section-h">${title}${sub ? ` <small>${sub}</small>` : ''}</h2>${extra}<div class="sp-grid">${head.map((it) => card(s, it)).join('')}</div>${more}</section>`;
}

/** the spotlight: the best thing you can buy right now, or how close you are to the nearest goal */
function hero(s: SaveData, pick?: Item, goal?: Item): string {
  const it = pick ?? goal;
  if (!it) return '';
  const tier = tierOf(it);
  const can = !!pick;
  const pct = Math.max(4, Math.min(100, Math.round((s.coins / it.price) * 100)));
  return `<button class="sp-hero t-${tier}" style="--ac:${accentOf(it)}" data-act="sp-open:${it.id}" aria-label="${esc(`${can ? 'Spotlight' : 'Next goal'}: ${it.name}, ${it.price} coins`)}">
    <span class="sp-hero-art"><i class="sp-spot" aria-hidden="true"></i>${cardArt(it)}<i class="sp-spark" aria-hidden="true"></i><i class="sp-floor" aria-hidden="true"></i></span>
    <span class="sp-hero-t">
      <span class="sp-hero-k">${can ? 'Spotlight' : 'Next goal'} · ${TIER_NAME[tier]}</span>
      <b>${esc(it.name)}</b>
      <span class="sp-hero-d">${esc(SLOT_NAME[it.slot] ?? it.slot)} · ${esc(venue(it.venue).name)}</span>
      ${can ? `<span class="sp-hero-go">${coins(it.price)}<span class="sp-hero-cta">Buy &amp; equip ${icon('right')}</span></span>` : `<span class="sp-hero-bar" aria-hidden="true"><i style="width:${pct}%"></i></span><span class="sp-hero-d tnum">${s.coins.toLocaleString()} of ${it.price.toLocaleString()} coins</span>`}
    </span>
  </button>`;
}

// ---------------------------------------------------------------- collections
function colCard(s: SaveData, col: Collection): string {
  const p = collectionProgress(col, s.owned);
  const dots = collectionItems(col)
    .map((it) => `<i class="sp-cdot${isOwned(s, it) ? ' own' : ''}" style="--ac:${accentOf(it)}"><svg viewBox="0 0 24 24" aria-hidden="true">${slotIcon(it.slot)}</svg></i>`)
    .join('');
  const pct = p.total ? Math.round((p.owned / p.total) * 100) : 0;
  const newest = collectionItems(col).some(isNewest);
  return `<button class="sp-col${p.done ? ' done' : ''}" data-act="sp-col:${col.id}" aria-label="${esc(`${col.name} collection, ${p.owned} of ${p.total} owned${p.done ? ', complete' : ''}`)}">
    <span class="sp-col-dots">${dots}${newest ? '<span class="sp-new v13" aria-hidden="true">New</span>' : ''}</span>
    <b>${esc(col.name)}</b>
    <span class="sp-col-p tnum">${p.done ? `${icon('check')}Complete` : `${p.owned} of ${p.total} owned`}</span>
    <span class="sp-col-bar" aria-hidden="true"><i style="width:${pct}%"></i></span>
  </button>`;
}
/** collections the player has started come first, then untouched ones, then finished ones */
function sortedCollections(s: SaveData): Collection[] {
  const rank = (c: Collection): number => {
    const p = collectionProgress(c, s.owned);
    return p.done ? 2 : p.owned ? 0 : 1;
  };
  return COLLECTIONS.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map((x) => x.c);
}
function colRail(s: SaveData): string {
  return `<section class="sp-sec"><h2 class="section-h">Collections <small><span class="tnum">${COLLECTIONS.length}</span> sets · own them all</small></h2><div class="sp-rail sp-colrail">${sortedCollections(s).map((c) => colCard(s, c)).join('')}</div></section>`;
}
/** a collection's header inside a category tab: name, blurb, progress, and a button to open the set */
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
      return `<button class="sp-crow ${st}" style="--ac:${accentOf(it)}" data-act="sp-open:${it.id}" aria-label="${esc(`${it.name}, ${SLOT_NAME[it.slot] ?? it.slot}`)}"><span class="sp-crow-art s-${it.slot}">${it.slot === 'cue' ? cueLoupe(it, 'inlay') : swatch(it)}</span><span class="sp-crow-t"><b>${esc(it.name)}</b><small>${esc(SLOT_NAME[it.slot] ?? it.slot)} · ${TIER_NAME[tierOf(it)]}</small></span>${footTag(s, it, st)}</button>`;
    })
    .join('');
  return `<div class="sheet-wrap" data-sheet="shop"><div class="card sheet sp-sheet sp-colsheet" role="dialog" aria-modal="true" aria-labelledby="sp-h">
    <span class="kicker">Collection · <span class="tnum">${p.owned} of ${p.total}</span> owned</span>
    <h2 id="sp-h">${esc(col.name)}</h2>
    <p class="muted small sp-desc">${esc(col.blurb)}</p>
    <div class="bar" role="progressbar" aria-label="Collection progress" aria-valuenow="${p.owned}" aria-valuemax="${p.total}"><i style="width:${pct}%"></i></div>
    <div class="sp-crows">${rows}</div>
    <p class="muted small sp-desc tnum">${p.done ? 'Collection complete. Equip the whole outfit from the Club Locker.' : `${coins(p.cost)} buys the missing ${p.total - p.owned === 1 ? 'piece' : 'pieces'}.`}</p>
    <button class="btn btn-ghost btn-sm" data-act="close-sheet">Close</button>
  </div></div>`;
}

// ---------------------------------------------------------------- screens
function featured(s: SaveData): string {
  const sale = FOR_SALE();
  const can = sale.filter((it) => shopState(s, it) === 'buy').sort(byPriceDesc);
  const saving = sale
    .filter((it) => shopState(s, it) === 'short')
    .sort(byPrice)
    .slice(0, 8);
  // the newest open venue's stock: what just arrived in the shop
  const open = VENUES.filter((v) => isVenueOpen(s, v.id));
  const newest = open[open.length - 1];
  const fresh = newest ? sale.filter((it) => it.venue === newest.id && !isOwned(s, it) && !isNewStock(it)).sort(byPrice) : [];
  const arrivals = sale.filter((it) => isNewest(it) && !isOwned(s, it)).sort((a, b) => Number(shopState(s, a) === 'locked') - Number(shopState(s, b) === 'locked') || byPrice(a, b));
  const nv = nextVenue(s.xp);
  const soon = nv ? sale.filter((it) => it.venue === nv.id && !isOwned(s, it)).sort(byPrice) : [];
  const pick = (slot: Item['slot']) => can.find((it) => it.slot === slot);
  const deals = (['cue', 'balls', 'felt', 'trim'] as const).map(pick).filter((x): x is Item => !!x);
  return `${hero(s, can[0], saving[0])}
    ${rail('Ready to buy', can.length ? `<span class="tnum">${can.length}</span> you can afford` : '', deals.length >= 2 ? [...deals, ...can.filter((x) => !deals.includes(x))].slice(0, 10) : can.slice(0, 10), s)}
    ${can.length ? '' : `<div class="card sp-empty"><b>Nothing you can afford yet</b><span class="muted small">Win a rack to earn coins. The cheapest item here is ${coins(saving[0]?.price ?? 0)}.</span><button class="btn btn-primary btn-sm" data-act="quick">${icon('play')}Play a rack</button></div>`}
    ${rail('New arrivals', 'fresh looks, built to read at table size', arrivals.slice(0, 12), s)}
    ${colRail(s)}
    ${rail('Saving up', 'closest first', saving, s)}
    ${newest ? rail(`More at ${esc(newest.name)}`, '', fresh.slice(0, 10), s) : ''}
    ${nv ? rail(`Coming with ${esc(nv.name)}`, `opens at <span class="tnum">${nv.xp.toLocaleString()}</span> XP`, soon.slice(0, 10), s) : ''}`;
}

function chipsHtml(cat: Cat): string {
  const sort = SORTS.find((x) => x.id === ui.sort)!;
  const tierName = ui.tier === 'all' ? 'Any tier' : TIER_NAME[ui.tier];
  const showChips = SHOWS.map((x) => `<button class="sp-chip${ui.show === x.id ? ' on' : ''}" data-act="sp-show:${x.id}" aria-pressed="${ui.show === x.id}">${x.name}</button>`).join('');
  const sets = ['cue', 'balls', 'felt'].includes(cat) ? `<button class="sp-chip${ui.sets ? ' on' : ''}" data-act="sp-sets" aria-pressed="${ui.sets}">${icon('shelf')}Sets</button>` : '';
  return `<div class="sp-chips" role="group" aria-label="Filter and sort">${showChips}<i class="sp-chip-sep" aria-hidden="true"></i>${sets}<button class="sp-chip${ui.tier !== 'all' ? ' on' : ''}" data-act="sp-tier" aria-label="Tier: ${esc(tierName)}. Tap to change">${esc(tierName)}</button><button class="sp-chip" data-act="sp-sort" aria-label="Sort: ${esc(sort.name)}. Tap to change"><span class="sp-chip-k">Sort</span>${esc(sort.name.replace('Price: ', '').replace('low to high', '↑').replace('high to low', '↓').replace('Newest first', 'Newest').replace('Name A to Z', 'A–Z'))}</button></div>`;
}

function category(s: SaveData, cat: Cat): string {
  const def = CATS.find((c) => c.id === cat)!;
  const cmp = sorter();
  const all = ITEMS.filter((it) => def.slots.includes(it.slot));
  const f = all.filter((it) => passes(s, it));
  const sale = f.filter((it) => it.price > 0);
  const buyable = (it: Item): boolean => shopState(s, it) === 'buy' || shopState(s, it) === 'short';
  const now = sale.filter((it) => (ui.afford ? shopState(s, it) === 'buy' : buyable(it))).sort(cmp);
  const mine = f.filter((it) => isOwned(s, it)).sort((a, b) => Number(s.equipped[b.slot] === b.id) - Number(s.equipped[a.slot] === a.id) || cmp(a, b));
  const later = sale.filter((it) => shopState(s, it) === 'locked').sort((a, b) => (ui.sort === 'price' ? venue(a.venue).xp - venue(b.venue).xp : 0) || cmp(a, b));
  const earnList = f.filter((it) => shopState(s, it) === 'earn').sort(cmp);
  const earnedAll = all.filter((it) => shopState(s, it) === 'earn').length;
  const earnNote = earnedAll
    ? `<button class="card sp-earned" data-act="sp-club:${cat}">${icon('trophy')}<span><b><span class="tnum">${earnedAll}</span> more ${esc(def.name.toLowerCase())} are earned, not bought</b><span class="muted small">Rivals, cups, tours, Ranked and goals award them. Your Locker shows how each one is earned.</span></span>${icon('right')}</button>`
    : '';
  const earnSec = grid('Earned, not bought', `<span class="tnum">${earnList.length}</span> reward${earnList.length === 1 ? '' : 's'} · no price`, earnList, s);

  let body: string;
  if (ui.sets && ['cue', 'balls', 'felt'].includes(cat)) {
    // grouped by collection, every state in one place so a set reads as a set
    const shown = f.filter((it) => it.price > 0 || isOwned(s, it));
    const groups = COLLECTIONS.map((col) => ({ col, list: shown.filter((it) => collectionOf(it)?.id === col.id).sort(cmp) })).filter((g) => g.list.length);
    const single = shown.filter((it) => !collectionOf(it)).sort(cmp);
    body =
      groups.map((g) => grid(esc(g.col.name), '', g.list, s, colHead(s, g.col))).join('') +
      grid('Singles', 'not part of a set', single, s);
  } else {
    body = `${grid('For sale', now.length ? `<span class="tnum">${now.filter((it) => s.coins >= it.price).length}</span> you can afford` : '', now, s)}
    ${grid('Yours', '', mine, s)}
    ${grid('Opens later', later.length > 8 ? `next <span class="tnum">8</span> of <span class="tnum">${later.length}</span> · reach the venue to buy` : 'reach the venue to buy', later.slice(0, 8), s)}`;
  }
  const empty = !now.length && !mine.length && !later.length && !earnList.length && !(ui.sets && f.length);
  const none = empty
    ? `<p class="muted small sp-none">${filtering() ? 'Nothing here matches these filters.' : ui.afford ? 'Nothing here is within your coins yet. Turn off "Can afford" to see what to save for.' : 'You own every item here that is for sale.'}${filtering() || ui.afford ? ' <button class="sp-link" data-act="sp-reset">Clear filters</button>' : ''}</p>`
    : !now.length && !ui.sets && !filtering()
      ? `<p class="muted small sp-none">${ui.afford ? 'Nothing here is within your coins yet. Turn off "Can afford" to see what to save for.' : later.length ? 'Everything open to you here is bought. More stock arrives as new venues open.' : 'You own every item here that is for sale.'}</p>`
      : '';
  return `${none}${body}${ui.sets ? '' : earnSec}${ui.sets ? earnSec : ''}${earnNote}`;
}

function shopScreen(app: PluginHost): string {
  const s = app.data;
  const can = affordable(s).length;
  const tabs = CATS.map((c) => {
    const n = c.id === 'featured' ? can : FOR_SALE().filter((it) => c.slots.includes(it.slot) && shopState(s, it) === 'buy').length;
    if (c.id === 'extras' && !ITEMS.some((it) => c.slots.includes(it.slot) && it.price > 0)) return '';
    const on = ui.cat === c.id;
    return `<button class="sp-tab${on ? ' on' : ''}" role="tab" aria-selected="${on}" data-act="sp-cat:${c.id}"><span class="sp-tab-ico" aria-hidden="true"><svg viewBox="0 0 24 24">${TAB_ICON[c.id]}</svg>${n ? `<span class="sp-n tnum" aria-label="${n} affordable">${n}</span>` : ''}</span><span class="sp-tab-nm">${c.tab}</span></button>`;
  }).join('');
  const filter =
    ui.cat === 'featured'
      ? ''
      : `<button class="sp-filter${ui.afford ? ' on' : ''}" role="switch" aria-checked="${ui.afford}" data-act="sp-afford">${icon('check')}Can afford</button>`;
  return `<div class="screen has-nav shop"><div class="column">
    ${screenHeader({ title: 'Pro Shop', right: 'wallet', coins: s.coins, walletStatic: true })}
    <div class="sp-top">
      <div class="sp-tabs" role="tablist" aria-label="Shop sections">${tabs}</div>
    </div>
    <div class="sp-strip"><span class="sp-strip-t">${can ? `<b class="tnum">${can}</b> you can buy` : 'Win racks to earn coins'}</span>${filter}<button class="sp-earn" data-act="quick">${icon('play')}Earn</button></div>
    ${ui.cat === 'featured' ? '' : chipsHtml(ui.cat)}
    <div class="sp-body">${ui.cat === 'featured' ? featured(s) : category(s, ui.cat)}</div>
  </div>${bottomNav('shop')}</div>`;
}

// ---------------------------------------------------------------- product sheet
const STAGE_SLOTS = LOADOUT_SLOTS as readonly string[];

/** the three money figures as separate, non-wrapping cells so no word is ever left alone on a line */
function moneyRow(s: SaveData, it: Item): string {
  return `<dl class="sp-money tnum"><div><dt>Price</dt><dd>${coins(it.price)}</dd></div><div><dt>You have</dt><dd>${coins(s.coins)}</dd></div><div><dt>After buying</dt><dd>${coins(s.coins - it.price)}</dd></div></dl>`;
}

function sheetHtml(s: SaveData, it: Item, done = false): string {
  const st = shopState(s, it);
  const v = venue(it.venue);
  const stage = STAGE_SLOTS.includes(it.slot);
  const tier = tierOf(it);
  const earned = isEarned(it) || st === 'earn';
  const col = collectionOf(it);
  const view = done && stage ? 'table' : 'show';
  const accent = accentOf(it);
  const art = stage
    ? `<div class="sp-view" data-view="${view}"><div class="sp-pane sp-pane-show"${view === 'show' ? '' : ' hidden'}>${showcaseHtml(it, accent)}</div><div class="sp-pane sp-pane-table"${view === 'table' ? '' : ' hidden'}><div class="sp-stage"><canvas class="sp-stage-cv" aria-hidden="true"></canvas></div><p class="sp-cap">${done ? 'Your table now' : st === 'equipped' ? 'On your table' : 'Preview on your table'}</p></div>
      <div class="sp-seg" role="group" aria-label="Preview"><button class="${view === 'show' ? 'on' : ''}" aria-pressed="${view === 'show'}" data-act="sp-view:show">Close-up</button><button class="${view === 'table' ? 'on' : ''}" aria-pressed="${view === 'table'}" data-act="sp-view:table">On your table</button></div></div>`
    : `<div class="sp-view" data-view="show"><div class="sp-pane sp-pane-show">${showcaseHtml(it, accent)}</div></div>`;
  let main = '';
  let sub = '';
  let money = '';
  if (done) {
    main = `<div class="sp-done" role="status">${icon('check')}<span><b>Bought and ${it.slot === 'sign' ? 'applied' : 'equipped'}</b><span class="muted small">You will see it in your next rack.</span></span></div>
      <button class="btn btn-primary" data-act="quick">${icon('play')}Play a rack</button>
      <button class="btn btn-ghost" data-act="close-sheet">Keep shopping</button>`;
  } else if (st === 'buy') {
    money = moneyRow(s, it);
    main = `<button class="btn btn-primary sp-buy" data-act="sp-buy:${it.id}">${icon('bag')}Buy &amp; equip · ${it.price.toLocaleString()}</button>`;
  } else if (st === 'short') {
    const pct = Math.max(4, Math.min(100, Math.round((s.coins / it.price) * 100)));
    money = `<div class="sp-save"><p class="tnum">${coins(s.coins)} of ${coins(it.price)} saved</p><div class="bar" role="progressbar" aria-valuenow="${s.coins}" aria-valuemax="${it.price}"><i style="width:${pct}%"></i></div></div>`;
    main = `<button class="btn btn-ghost sp-buy" aria-disabled="true" data-act="noop">Need ${(it.price - s.coins).toLocaleString()} more coins</button>`;
    sub = `<button class="btn btn-secondary" data-act="quick">${icon('play')}Play a rack to earn coins</button>`;
  } else if (st === 'owned') {
    main = `<button class="btn btn-primary sp-buy" data-act="sp-equip:${it.id}">${icon('check')}${it.slot === 'sign' ? 'Apply' : 'Equip'}</button>`;
  } else if (st === 'equipped') {
    main = `<button class="btn btn-ghost sp-buy" aria-disabled="true" data-act="noop">${icon('check')}In use</button>`;
  } else if (st === 'earn') {
    // never a price and never a buy button: this one is a reward
    main = `<button class="btn btn-ghost sp-buy" aria-disabled="true" data-act="noop">${icon('trophy')}Earned, not sold</button>`;
    sub = `<p class="sp-earn-how"><b>How to earn it</b><span>${esc(it.earn?.text ?? 'Awarded for play. Check the Club Locker for how.')}</span></p><button class="btn btn-secondary" data-act="sp-club:${LOCKER_OF[it.slot] ?? 'extras'}">${icon('trophy')}See it in the Club Locker</button>`;
  } else if (v11BuyBlock(s, it.id)) {
    main = `<button class="btn btn-ghost sp-buy" aria-disabled="true" data-act="noop">${icon('lock')}Locked</button>`;
    sub = `<p class="muted small sp-lock-note">${esc(v11BuyBlock(s, it.id)!)}</p><button class="btn btn-secondary" data-act="nav:afterhours">${icon('star')}Open After Hours</button>`;
  } else {
    main = `<button class="btn btn-ghost sp-buy" aria-disabled="true" data-act="noop">${icon('lock')}Unlocks at ${v.xp.toLocaleString()} XP</button>`;
    sub = `<p class="muted small sp-lock-note">${esc(lockInfo(s, it).long)} Every rack you play earns more.</p>`;
  }
  const studio = stage && !done && st !== 'earn' ? `<button class="btn btn-ghost btn-sm" data-act="sp-studio:${it.id}">${icon('brush')}Compare in the Studio</button>` : '';
  const setLine = col && !done ? (() => {
    const p = collectionProgress(col, s.owned);
    return `<button class="sp-setline" data-act="sp-col:${col.id}"><span><b>${esc(col.name)}</b><small class="tnum">${p.done ? 'Complete' : `${p.owned} of ${p.total} owned`}</small></span>${icon('right')}</button>`;
  })() : '';
  const pill = earned ? `<span class="sp-pill rw">${esc(earnLabel(it))} reward</span>` : `<span class="sp-pill t-${tier}">${TIER_NAME[tier]}</span>`;
  const newTag = isNewStock(it) ? ` <span class="sp-pill nw">New</span>` : '';
  return `<div class="sheet-wrap" data-sheet="shop" data-item="${it.id}"><div class="card sheet sp-sheet t-${tier}${done ? ' done' : ''}${earned ? ' earned' : ''}" style="--ac:${accent}" role="dialog" aria-modal="true" aria-labelledby="sp-h">
    ${art}
    <span class="kicker">${pill}${newTag} ${esc(SLOT_NAME[it.slot] ?? it.slot)} · ${esc(v.name)}</span>
    <h2 id="sp-h">${esc(it.name)}</h2>
    <p class="muted small sp-desc">${esc(it.desc)}</p>
    ${setLine}${money}${main}${sub}${studio}
    ${done ? '' : `<button class="btn btn-ghost btn-sm" data-act="close-sheet">Close</button>`}
  </div></div>`;
}

/** wire a freshly inserted sheet wrapper: tap outside closes, paint what is visible */
function wireSheet(app: PluginHost, wrap: HTMLElement): void {
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap) closeSheetAnimated(wrap, app.reducedMotion());
  });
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

function openSheet(app: PluginHost, id: string, done = false): void {
  const it = item(id);
  if (!it) return;
  app.root.querySelector('[data-sheet="shop"]')?.remove();
  app.root.insertAdjacentHTML('beforeend', sheetHtml(app.data, it, done));
  const wrap = app.root.querySelector('[data-sheet="shop"]') as HTMLElement | null;
  if (!wrap) return;
  wireSheet(app, wrap);
  const view = (wrap.querySelector('.sp-view') as HTMLElement | null)?.dataset.view === 'table' ? 'table' : 'show';
  paintView(app, wrap, it, view);
  (wrap.querySelector('.sp-buy:not([aria-disabled]), .sp-done ~ .btn-primary, .btn-primary') as HTMLElement | null)?.focus({ preventScroll: true });
}

function openCollection(app: PluginHost, id: string): void {
  const col = COLLECTIONS.find((c) => c.id === id);
  if (!col) return;
  app.root.querySelector('[data-sheet="shop"]')?.remove();
  app.root.insertAdjacentHTML('beforeend', colSheetHtml(app.data, col));
  const wrap = app.root.querySelector('[data-sheet="shop"]') as HTMLElement | null;
  if (wrap) wireSheet(app, wrap);
}

function rememberScroll(app: PluginHost): void {
  const sc = app.root.querySelector('.screen.shop:not(.leaving)') as HTMLElement | null;
  if (sc) ui.scroll = sc.scrollTop;
}
function rerender(app: PluginHost): void {
  rememberScroll(app);
  app.render();
  const sc = app.root.querySelector('.screen.shop:not(.leaving)') as HTMLElement | null;
  if (sc) sc.scrollTop = ui.scroll;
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
    // the cached card stills are ~100 ms of canvas draws at 4x throttle: let the tab's first frame out first
    deferPastSwap(() => paintCardBalls(app.root));
  },
});

registerAction('sp-cat', (app, [c]) => {
  if (!CATS.some((x) => x.id === c)) return;
  ui.cat = c as Cat;
  app.render();
  const sc = app.root.querySelector('.screen.shop:not(.leaving)') as HTMLElement | null;
  const tabs = sc?.querySelector('.sp-tabs') as HTMLElement | null;
  const top = sc?.querySelector('.sp-top') as HTMLElement | null;
  // keep the tabs in view, and the chosen tab visible inside the scrolling row
  if (sc && top && sc.scrollTop > top.offsetTop - 8) sc.scrollTop = Math.max(0, top.offsetTop - 8);
  (tabs?.querySelector('.sp-tab.on') as HTMLElement | null)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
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
registerAction('sp-open', (app, [id]) => openSheet(app, id));
registerAction('sp-col', (app, [id]) => openCollection(app, id));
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
registerAction('sp-buy', (app, [id]) => {
  const it = item(id);
  if (!it || it.price <= 0) {
    app.toast('This one is earned, not bought.');
    return;
  }
  const r = buy(app.data, id);
  if (!r.ok) {
    app.toast(r.reason);
    return;
  }
  app.data = equip(r.save, id);
  app.persist();
  sfx.chime();
  rerender(app);
  openSheet(app, id, true);
});
registerAction('sp-equip', (app, [id]) => {
  const next = equip(app.data, id);
  if (next === app.data) return;
  app.data = next;
  app.persist();
  rerender(app);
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
