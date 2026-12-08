/**
 * Club Locker model (V14): which slot group is open, how its items are grouped and ordered, and the small bit of
 * session state the picker keeps (Owned/All view, the More sub-group, the grid's scroll position).
 *
 * Pure: no DOM, no rendering. The markup lives in ui/screens.ts (locker), interaction and painting in
 * features/locker.ts.
 */
import { ITEMS, item, type Item } from '../game/data';
import type { SaveData } from '../game/save';

export type LockerGroupId = 'cue' | 'balls' | 'felt' | 'trim' | 'card' | 'room' | 'extras';
export interface LockerGroup {
  id: LockerGroupId;
  name: string;
  /** the noun for one item ("cue", "ball set") */
  noun: string;
  slots: Item['slot'][];
  /** grid columns on a phone: long cues read best two-up, round or square art three-up */
  cols: 2 | 3;
}
/** what the player changes, grouped the way they think about it; the first four are the big tabs, the rest live under More */
export const LOCKER_GROUPS: LockerGroup[] = [
  { id: 'cue', name: 'Cue', noun: 'cue', slots: ['cue'], cols: 2 },
  { id: 'balls', name: 'Balls', noun: 'ball set', slots: ['balls'], cols: 3 },
  { id: 'felt', name: 'Felt', noun: 'cloth', slots: ['felt'], cols: 3 },
  { id: 'trim', name: 'Trim', noun: 'table trim', slots: ['trim'], cols: 2 },
  { id: 'card', name: 'Card', noun: 'card piece', slots: ['emblem', 'frame'], cols: 3 },
  { id: 'room', name: 'Room', noun: 'lounge piece', slots: ['prop', 'sign', 'shelf'], cols: 3 },
  { id: 'extras', name: 'Extras', noun: 'extra', slots: ['chalk', 'ferrule', 'rail'], cols: 3 },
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
 * (explicit `tier`, else by price: rare from 400, epic from 800, legendary from 1500); free starters are Classic.
 */
export function lockerTier(it: Item): TierKey {
  if (it.price <= 0) return it.earn ? 'earned' : 'common';
  if (it.tier) return it.tier;
  return it.price >= 1500 ? 'legend' : it.price >= 800 ? 'epic' : it.price >= 400 ? 'rare' : 'common';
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

/** the slot the showcase presents: the one last tapped in this group, else the first with something equipped */
export function showcaseSlot(s: SaveData, g: LockerGroup, picked?: Item['slot']): Item['slot'] {
  if (picked && g.slots.includes(picked)) return picked;
  return g.slots.find((sl) => !!s.equipped[sl]) ?? g.slots[0];
}

// ---------------------------------------------------------------- session state
export const lockerUi: {
  view: LockerView;
  /** the More tab's open group */
  more: LockerGroupId;
  /** per group: the slot the showcase follows (multi-slot groups) */
  pick: Partial<Record<LockerGroupId, Item['slot']>>;
  /** grid scroll position per group and view, so a re-render (a purchase, a loadout) keeps the player's place */
  scroll: Record<string, number>;
} = { view: 'owned', more: 'card', pick: {}, scroll: {} };
export const scrollKey = (g: LockerGroupId, view: LockerView): string => `${g}|${view}`;
