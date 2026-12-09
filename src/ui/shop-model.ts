/**
 * Pro Shop model (V16): item states, tiers, filtering and sorting, and what the storefront features today.
 *
 * Pure: no DOM, no rendering. The markup and actions live in features/shop.ts (which re-exports the public
 * helpers below, so older imports keep working).
 *
 * Today's picks and the spotlight rotate by calendar day, deterministically from the date: no save field, no
 * price change and no discount. The same save on the same day always sees the same storefront.
 */
import { ITEMS, venue, type Item } from '../game/data';
import { isVenueOpen, nextVenue } from '../game/economy';
import { v11BuyBlock } from '../game/v11';
import type { SaveData } from '../game/save';
import { COLLECTIONS, collectionProgress, isNewStock, isNewest, type Collection } from '../game/collections';

// ---------------------------------------------------------------- shelves
export type Cat = 'featured' | 'cue' | 'balls' | 'felt' | 'trim' | 'extras';
export const CATS: { id: Cat; name: string; tab: string; slots: Item['slot'][] }[] = [
  { id: 'featured', name: 'Featured', tab: 'Top', slots: [] },
  { id: 'cue', name: 'Cues', tab: 'Cues', slots: ['cue'] },
  { id: 'balls', name: 'Ball sets', tab: 'Balls', slots: ['balls'] },
  { id: 'felt', name: 'Cloth', tab: 'Cloth', slots: ['felt'] },
  { id: 'trim', name: 'Table trim', tab: 'Trim', slots: ['trim'] },
  { id: 'extras', name: 'Extras', tab: 'Extras', slots: ['ferrule', 'shelf', 'chalk', 'rail', 'sign', 'prop', 'emblem', 'frame'] },
];
/** the shelf an item is sold on */
export function catOf(it: Item): Cat {
  return CATS.find((c) => c.id !== 'featured' && c.slots.includes(it.slot))?.id ?? 'extras';
}

// ---------------------------------------------------------------- tiers (shared names and colours with the Locker)
export type Tier = 'common' | 'rare' | 'epic' | 'legend';
/** the same names the Club Locker uses (TIER_LABEL in ui/locker-model.ts) */
export const TIER_NAME: Record<Tier, string> = { common: 'Classic', rare: 'Rare', epic: 'Epic', legend: 'Legendary' };
export const TIER_COL: Record<Tier, string> = { common: '#49e4d2', rare: '#6aa8ff', epic: '#b68cff', legend: '#ffc45f' };
/** how special an item feels, by price: it drives the card's frame and glow */
export function tierOf(it: Item): Tier {
  if (it.tier) return it.tier;
  const p = it.price > 0 ? it.price : 900;
  return p >= 1500 ? 'legend' : p >= 800 ? 'epic' : p >= 400 ? 'rare' : 'common';
}
/** a reward: never sold, never priced */
export const isEarned = (it: Item): boolean => it.price <= 0 && !!it.earn;

// ---------------------------------------------------------------- states
/** everything sold for coins */
export const FOR_SALE = (): Item[] => ITEMS.filter((it) => it.price > 0);
export const isOwned = (s: SaveData, it: Item): boolean => s.owned.includes(it.id) || s.equipped[it.slot] === it.id;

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

// ---------------------------------------------------------------- filters and sort
export type Show = 'all' | 'new' | 'owned' | 'unowned';
export type Sort = 'price' | 'priceDesc' | 'new' | 'name';
export type TierFilter = 'all' | Tier;
export const SHOWS: { id: Show; name: string }[] = [
  { id: 'all', name: 'All' },
  { id: 'new', name: 'New' },
  { id: 'owned', name: 'Owned' },
  { id: 'unowned', name: 'Not owned' },
];
export const SORTS: { id: Sort; name: string; short: string }[] = [
  { id: 'price', name: 'Price: low to high', short: 'Price ↑' },
  { id: 'priceDesc', name: 'Price: high to low', short: 'Price ↓' },
  { id: 'new', name: 'Newest first', short: 'Newest' },
  { id: 'name', name: 'Name A to Z', short: 'A–Z' },
];
export const TIER_ORDER: TierFilter[] = ['all', 'common', 'rare', 'epic', 'legend'];

const effPrice = (it: Item): number => (it.price > 0 ? it.price : 1e9);
const newRank = (it: Item): number => (isNewest(it) ? 0 : isNewStock(it) ? 1 : 2);
export const byPrice = (a: Item, b: Item): number => effPrice(a) - effPrice(b) || a.name.localeCompare(b.name);
export const byPriceDesc = (a: Item, b: Item): number => b.price - a.price || a.name.localeCompare(b.name);
export function sorter(sort: Sort): (a: Item, b: Item) => number {
  switch (sort) {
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
export function passes(s: SaveData, it: Item, f: { show: Show; tier: TierFilter }): boolean {
  if (f.tier !== 'all' && tierOf(it) !== f.tier) return false;
  if (f.show === 'new') return isNewStock(it);
  if (f.show === 'owned') return isOwned(s, it);
  if (f.show === 'unowned') return !isOwned(s, it);
  return true;
}

// ---------------------------------------------------------------- the storefront
/** the local calendar day as a number (it advances at local midnight) */
export function dayIndex(now: number = Date.now()): number {
  const off = new Date(now).getTimezoneOffset() * 60_000;
  return Math.floor((now - off) / 86_400_000);
}
/** a small seeded generator (mulberry32): the same day always gives the same order */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled<T>(list: readonly T[], rnd: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** stock the player could own soon: open, for sale, not owned */
const openStock = (s: SaveData): Item[] => FOR_SALE().filter((it) => !isOwned(s, it) && (shopState(s, it) === 'buy' || shopState(s, it) === 'short'));

/**
 * Today's picks: `n` items from open, unowned stock, a different shelf in turn (cue, balls, cloth, trim, extras),
 * shuffled by the date. Falls back to owned stock for a player who has bought everything. Prices are untouched.
 */
export function todaysPicks(s: SaveData, day: number, n = 6, exclude: readonly string[] = []): Item[] {
  const rnd = seeded(day * 2654435761 + 7);
  let pool = openStock(s).filter((it) => !exclude.includes(it.id));
  if (pool.length < n) pool = [...pool, ...FOR_SALE().filter((it) => isOwned(s, it) && !exclude.includes(it.id) && !pool.includes(it))];
  pool.sort((a, b) => a.id.localeCompare(b.id));
  const shelves = shuffled(['cue', 'balls', 'felt', 'trim', 'extras'] as Cat[], rnd).map((c) => shuffled(pool.filter((it) => catOf(it) === c), rnd));
  const out: Item[] = [];
  while (out.length < n && shelves.some((l) => l.length)) for (const l of shelves) if (l.length && out.length < n) out.push(l.shift()!);
  return out;
}

/** the newest stock the player does not own, buyable first, then by price */
export function newArrivals(s: SaveData): Item[] {
  return FOR_SALE()
    .filter((it) => isNewest(it) && !isOwned(s, it))
    .sort((a, b) => Number(shopState(s, a) === 'locked') - Number(shopState(s, b) === 'locked') || byPrice(a, b));
}

export type SlideKind = 'best' | 'new' | 'goal' | 'soon' | 'yours';
export const SLIDE_LABEL: Record<SlideKind, string> = { best: 'Spotlight', new: 'New arrival', goal: 'Next goal', soon: 'Coming soon', yours: 'In your locker' };
export interface Slide {
  kind: SlideKind;
  it: Item;
}
/**
 * The spotlight carousel (2 to 4 slides): the best thing you can buy now, a new arrival (rotating by day), the
 * nearest thing to save for, and the pick of the next venue. A player who owns everything sees their best pieces.
 */
export function spotlight(s: SaveData, day: number): Slide[] {
  const out: Slide[] = [];
  const add = (kind: SlideKind, it: Item | undefined): void => {
    if (it && !out.some((x) => x.it.id === it.id)) out.push({ kind, it });
  };
  const sale = FOR_SALE();
  add('best', sale.filter((it) => shopState(s, it) === 'buy').sort(byPriceDesc)[0]);
  const fresh = newArrivals(s).filter((it) => shopState(s, it) !== 'locked');
  add('new', fresh.length ? fresh[((day % fresh.length) + fresh.length) % fresh.length] : undefined);
  add('goal', sale.filter((it) => shopState(s, it) === 'short').sort(byPrice)[0]);
  const nv = nextVenue(s.xp);
  if (nv) add('soon', sale.filter((it) => it.venue === nv.id && !isOwned(s, it)).sort(byPriceDesc)[0]);
  if (out.length < 2) {
    const mine = sale.filter((it) => isOwned(s, it) && tierOf(it) === 'legend').sort((a, b) => a.id.localeCompare(b.id));
    const rnd = seeded(day * 97 + 3);
    for (const it of shuffled(mine, rnd).slice(0, 3)) add('yours', it);
  }
  return out.slice(0, 4);
}

/** a shelf has new stock waiting (V13 stock the player could buy and does not own): the tab's one quiet dot */
export function freshIn(s: SaveData, slots: readonly Item['slot'][]): boolean {
  return FOR_SALE().some((it) => slots.includes(it.slot) && isNewest(it) && !isOwned(s, it) && shopState(s, it) !== 'locked');
}
/** the shelf with the most new stock to see (New arrivals' "See all") */
export function newestShelf(s: SaveData): Cat {
  const n = (c: Cat): number => newArrivals(s).filter((it) => catOf(it) === c).length;
  return (['cue', 'balls', 'felt', 'trim', 'extras'] as Cat[]).reduce((best, c) => (n(c) > n(best) ? c : best), 'cue' as Cat);
}

/** collections the player has started come first, then untouched ones, then finished ones */
export function sortedCollections(s: SaveData, list: readonly Collection[] = COLLECTIONS): Collection[] {
  const rank = (c: Collection): number => {
    const p = collectionProgress(c, s.owned);
    return p.done ? 2 : p.owned ? 0 : 1;
  };
  return list.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map((x) => x.c);
}

/** the next venue's stock (Coming soon), cheapest first */
export function comingSoon(s: SaveData): { name: string; xp: number; items: Item[] } | null {
  const nv = nextVenue(s.xp);
  if (!nv) return null;
  const items = FOR_SALE().filter((it) => it.venue === nv.id && !isOwned(s, it)).sort(byPrice);
  return items.length ? { name: nv.name, xp: nv.xp, items } : null;
}

/** "1,950 · you'll have 4,050": the price and the balance after buying */
export function moneyAfter(s: SaveData, it: Item): { price: number; after: number } {
  return { price: it.price, after: s.coins - it.price };
}

/** how many cards a long section shows before "Show more" */
export const FOLD = 12;
export function fold<T>(list: readonly T[], open: boolean, n: number = FOLD): { shown: T[]; rest: number } {
  return open || list.length <= n + 2 ? { shown: [...list], rest: 0 } : { shown: list.slice(0, n), rest: list.length - n };
}
