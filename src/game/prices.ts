/**
 * V17 price scale (owner: Content). One central, pure place for the Club's prices.
 *
 * Every catalog file still states its price as authored ("legacy" prices). When ITEMS is assembled (game/data.ts)
 * each coin item is raised once, in place, by `raisePrice`: a multiplier that grows with the item's shelf tier, so
 * the cheap starter pieces stay close to where they were and the legendary pieces cost the most.
 *
 *   tier         legacy price   multiplier
 *   Classic      under 400      x1.38
 *   Rare         400 - 799      x1.45
 *   Epic         800 - 1499     x1.52
 *   Legendary    1500 and up    x1.60
 *
 * The result is rounded to the nearest 25 coins below 1,000 and the nearest 50 above. The mapping is monotone,
 * so an item never changes shelf: the tier bands (and the cue material bands) move to `TIER_EDGE` / `CUE_EDGE`,
 * which are the same function applied to the old band edges. Earned items (price -1) and free defaults (0) are
 * never touched, and the V17 catalog is authored directly on the new scale (it skips the tier-scaled step: see PRICE_EXEMPT).
 *
 * V17.1: every coin item (V17 catalog included) then gets one more x1.25 (`raiseAll`), rounded the same way, so the
 * table above is the intermediate step. The shelf-tier edges are run through the same two steps, so no item moves shelf.
 */

/** legacy shelf bands: Rare from 400, Epic from 800, Legendary from 1500 */
const LEGACY_EDGE = { rare: 400, epic: 800, legend: 1500 } as const;
/** legacy cue material bands: standard from 300, premium from 600, legendary from 1000 */
const LEGACY_CUE_EDGE = { standard: 300, premium: 600, legendary: 1000 } as const;

/** the multiplier for a legacy price, by the shelf tier it sat in */
export function raiseFactor(legacy: number): number {
  return legacy >= LEGACY_EDGE.legend ? 1.6 : legacy >= LEGACY_EDGE.epic ? 1.52 : legacy >= LEGACY_EDGE.rare ? 1.45 : 1.38;
}

/** V17.1: one more raise on top, for every coin item including the V17 catalog */
export const ALL_RAISE = 1.25;

/** round to the nearest 25 coins below 1,000 and the nearest 50 above, and never less than `from` + 25 */
function snap(raw: number, from: number): number {
  const step = raw >= 1000 ? 50 : 25;
  return Math.max(from + 25, Math.round(raw / step) * step);
}

/** the across-the-board raise applied to any coin price (0 and -1 pass through) */
export function raiseAll(price: number): number {
  if (price <= 0) return price;
  return snap(price * ALL_RAISE, price);
}

/** a legacy price on the new scale: the tier-scaled V17 raise, then the across-the-board raise (coin items only; 0 and -1 pass through) */
export function raisePrice(legacy: number): number {
  if (legacy <= 0) return legacy;
  return raiseAll(snap(legacy * raiseFactor(legacy), legacy));
}

/** shelf tier edges on the new scale: price >= rare is Rare, and so on */
export const TIER_EDGE = { rare: raisePrice(LEGACY_EDGE.rare), epic: raisePrice(LEGACY_EDGE.epic), legend: raisePrice(LEGACY_EDGE.legend) } as const;
/** cue material edges on the new scale (cueTier in render/cuemodel.ts) */
export const CUE_EDGE = { standard: raisePrice(LEGACY_CUE_EDGE.standard), premium: raisePrice(LEGACY_CUE_EDGE.premium), legendary: raisePrice(LEGACY_CUE_EDGE.legendary) } as const;

/** the shelf tier of a coin price on the new scale */
export function tierOfPrice(price: number): 'common' | 'rare' | 'epic' | 'legend' {
  return price >= TIER_EDGE.legend ? 'legend' : price >= TIER_EDGE.epic ? 'epic' : price >= TIER_EDGE.rare ? 'rare' : 'common';
}

/** legacy price of every item that was raised (id -> price as authored); filled by data.ts, read by tests and the docs */
export const LEGACY_PRICE = new Map<string, number>();

/** the V17 catalog is written directly on the first new scale, so it only gets the across-the-board raise (`raiseAll`), not the tier-scaled one */
export const PRICE_EXEMPT = (id: string): boolean => id.startsWith('v17-');

/** V20: the V20 shop catalog (game/chapters-v20-items.ts) is authored on the final scale, so it skips both raises */
export const PRICE_FINAL = (id: string): boolean => /^v20-(cue|felt|balls|trim|chalk|ferrule|emblem|frame)-/.test(id);

/** the starter pieces (legacy price up to 250) must stay within reach of the first few racks: this is their new ceiling */
export const STARTER_LEGACY_MAX = 250;
export const STARTER_CAP = 450;
