/**
 * Club Locker model (V14, V16): which slot group is open, how its items are grouped and ordered, what the
 * "Get more" shelf suggests, and the small bit of session state the picker keeps (the More sub-group, the grid's
 * scroll position).
 *
 * Pure: no DOM, no rendering. The markup lives in ui/screens.ts (locker), interaction and painting in
 * features/locker.ts.
 */
import { ITEMS, VENUES, item, type Item } from '../game/data';
import type { SaveData } from '../game/save';
import { isVenueOpen } from '../game/economy';
import { tierOfPrice } from '../game/prices';

export type LockerGroupId = 'cue' | 'balls' | 'felt' | 'trim' | 'card' | 'room' | 'extras';
export interface LockerGroup {
  id: LockerGroupId;
  name: string;
  /** the noun for one item ("cue", "ball set") */
  noun: string;
  slots: Item['slot'][];
  /** the Pro Shop category that sells this group (sp-cat) */
  shop: 'cue' | 'balls' | 'felt' | 'trim' | 'extras';
}
/** what the player changes, grouped the way they think about it; the first four are the big tabs, the rest live under More */
export const LOCKER_GROUPS: LockerGroup[] = [
  { id: 'cue', name: 'Cue', noun: 'cue', slots: ['cue'], shop: 'cue' },
  { id: 'balls', name: 'Balls', noun: 'ball set', slots: ['balls'], shop: 'balls' },
  { id: 'felt', name: 'Cloth', noun: 'cloth', slots: ['felt'], shop: 'felt' },
  { id: 'trim', name: 'Trim', noun: 'table trim', slots: ['trim'], shop: 'trim' },
  { id: 'card', name: 'Card', noun: 'card piece', slots: ['emblem', 'frame'], shop: 'extras' },
  { id: 'room', name: 'Room', noun: 'lounge piece', slots: ['prop', 'sign', 'shelf'], shop: 'extras' },
  { id: 'extras', name: 'Extras', noun: 'extra', slots: ['chalk', 'ferrule', 'rail'], shop: 'extras' },
];
export const MAIN_GROUPS: LockerGroupId[] = ['cue', 'balls', 'felt', 'trim'];
export const MORE_GROUPS: LockerGroupId[] = ['card', 'room', 'extras'];

export function lockerGroupById(id: string | null | undefined): LockerGroup | undefined {
  return LOCKER_GROUPS.find((g) => g.id === id);
}
/** the open group: the explicit filter, else the group of a selected item (Results "equip" links), else Cue */
export function resolveGroup(filter: string | null | undefined, sel: string | null | undefined): LockerGroup {
  const byFilter = lockerGroupById(filter);
  if (byFilter) return byFilter;
  const it = sel ? item(sel) : undefined;
  return (it && LOCKER_GROUPS.find((g) => g.slots.includes(it.slot))) || LOCKER_GROUPS[0];
}

// ---------------------------------------------------------------- tiers
export type TierKey = 'legend' | 'epic' | 'rare' | 'common' | 'earned';
export const TIER_ORDER: TierKey[] = ['legend', 'epic', 'rare', 'common', 'earned'];
/** the Shop's names for the price tiers (it calls the entry tier "Classic"), plus Earned for rewards */
export const TIER_LABEL: Record<TierKey, string> = { legend: 'Legendary', epic: 'Epic', rare: 'Rare', common: 'Classic', earned: 'Earned' };

/**
 * Which Locker section an item sits in. Rewards (never sold) are Earned; sold items use the Shop's tier
 * (explicit `tier`, else by price: see TIER_EDGE in game/prices.ts); free starters are Classic.
 */
export function lockerTier(it: Item): TierKey {
  if (it.price <= 0) return it.earn ? 'earned' : 'common';
  if (it.tier) return it.tier;
  return tierOfPrice(it.price);
}

// ---------------------------------------------------------------- sections
export type LockerView = 'owned' | 'all';
export const isOwnedItem = (s: SaveData, it: Item): boolean => s.owned.includes(it.id) || s.equipped[it.slot] === it.id;

export interface LockerSection {
  tier: TierKey;
  items: Item[];
  /** owned items in this tier (the whole tier, not only the ones shown) */
  owned: number;
  /** every item in this tier */
  total: number;
}
export interface LockerLayout {
  /** what is equipped in this group right now, shown first */
  lead: Item[];
  sections: LockerSection[];
  owned: number;
  total: number;
  /** items hidden by the Owned view (shown under All) */
  hidden: number;
}

const byName = (a: Item, b: Item): number => a.name.localeCompare(b.name);
/** owned first (A to Z), then what is still to get, cheapest first, rewards by name */
function order(s: SaveData) {
  return (a: Item, b: Item): number => {
    const oa = isOwnedItem(s, a);
    const ob = isOwnedItem(s, b);
    if (oa !== ob) return oa ? -1 : 1;
    if (!oa && a.price > 0 && b.price > 0 && a.price !== b.price) return a.price - b.price;
    return byName(a, b);
  };
}

/** the picker's content for one group: equipped first, then tier sections (Legendary to Classic, then Earned) */
export function lockerLayout(s: SaveData, g: LockerGroup, view: LockerView, items: readonly Item[] = ITEMS): LockerLayout {
  const all = items.filter((i) => g.slots.includes(i.slot));
  const lead = g.slots.map((sl) => all.find((i) => s.equipped[sl] === i.id)).filter((i): i is Item => !!i);
  const ownedAll = all.filter((i) => isOwnedItem(s, i));
  const sections: LockerSection[] = [];
  for (const tier of TIER_ORDER) {
    const inTier = all.filter((i) => lockerTier(i) === tier);
    const shown = inTier.filter((i) => !lead.includes(i) && (view === 'all' || isOwnedItem(s, i))).sort(order(s));
    if (shown.length) sections.push({ tier, items: shown, owned: inTier.filter((i) => isOwnedItem(s, i)).length, total: inTier.length });
  }
  return { lead, sections, owned: ownedAll.length, total: all.length, hidden: view === 'all' ? 0 : all.length - ownedAll.length };
}

/** a group's items in plain words ("cues", "ball sets", "cloths") */
export const pluralOf = (g: LockerGroup): string => (g.id === 'felt' ? 'cloths' : g.noun.endsWith('s') ? g.noun : `${g.noun}s`);

/**
 * The "Get more" shelf: a few Pro Shop items for this group that the player does not own (never rewards, which
 * are earned, not sold). What they can buy right now comes first, best first; then what is open but needs more
 * coins, cheapest first; then items at venues still to open, nearest venue first.
 */
export function lockerSuggest(s: SaveData, g: LockerGroup, n = 6, items: readonly Item[] = ITEMS): Item[] {
  const open = (it: Item): boolean => isVenueOpen(s, it.venue);
  const xpOf = (it: Item): number => VENUES.find((x) => x.id === it.venue)?.xp ?? 0;
  const rank = (it: Item): number => (!open(it) ? 2 : s.coins >= it.price ? 0 : 1);
  return items
    .filter((it) => g.slots.includes(it.slot) && it.price > 0 && !it.earn && !isOwnedItem(s, it))
    .sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? b.price - a.price : rank(a) === 2 ? xpOf(a) - xpOf(b) || a.price - b.price : a.price - b.price) || byName(a, b))
    .slice(0, n);
}

/** the slot the showcase presents: the one last tapped in this group, else the first with something equipped */
export function showcaseSlot(s: SaveData, g: LockerGroup, picked?: Item['slot']): Item['slot'] {
  if (picked && g.slots.includes(picked)) return picked;
  return g.slots.find((sl) => !!s.equipped[sl]) ?? g.slots[0];
}

// ---------------------------------------------------------------- session state
export const lockerUi: {
  /** the Owned/All choice (V14). V16 shows Owned plus the Get more shelf; kept for the model and older callers */
  view: LockerView;
  /** the More tab's open group */
  more: LockerGroupId;
  /** per group: the slot the showcase follows (multi-slot groups) */
  pick: Partial<Record<LockerGroupId, Item['slot']>>;
  /** grid scroll position per group and view, so a re-render (a purchase, a loadout) keeps the player's place */
  scroll: Record<string, number>;
} = { view: 'owned', more: 'card', pick: {}, scroll: {} };
export const scrollKey = (g: LockerGroupId, view: LockerView): string => `${g}|${view}`;

// ---------------------------------------------------------------- V24 showroom nameplate
/** fallbacks the table uses when a slot has nothing equipped */
const STARTER: Partial<Record<Item['slot'], string>> = { cue: 'cue-house', balls: 'balls-classic', felt: 'felt-teal', trim: 'trim-classic' };
/**
 * What the stage's nameplate shows for the open group: the group's equipped item (its first equipped slot, or the
 * starter the table falls back to), its tier, and a short label for screen readers. Null when nothing applies.
 */
export function showcaseOf(s: SaveData, id: LockerGroupId): { kicker: string; name: string; tier: TierKey; id: string } | null {
  const g = lockerGroupById(id);
  if (!g) return null;
  for (const slot of g.slots) {
    const it = item(s.equipped[slot] ?? STARTER[slot] ?? '');
    if (it) return { kicker: g.name, name: it.name, tier: lockerTier(it), id: it.id };
  }
  return null;
}
