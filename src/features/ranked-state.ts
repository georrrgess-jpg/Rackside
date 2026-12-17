/**
 * Ranked visibility rules, shared by the ladder screen, the reveal sheets and the results card.
 * The rating, rank and every number tied to them stay hidden through placement and until the reveal
 * has been seen (shown-state: s.ext['rk-reveal'] = the placing rack's id).
 */
import type { SaveData } from '../game/save';
import { RATING, tierOf } from '../game/rating';

/** ext keys: the placing rack whose reveal was seen, and the last result whose promotion sheet ran */
export const REVEAL_KEY = 'rk-reveal';
export const TOAST_KEY = 'rk-toast';

export function rankedUnlocked(s: SaveData): boolean {
  return s.stats.racks >= 1 || s.ranked.games > 0;
}

export function placed(s: SaveData): boolean {
  return s.ranked.placement >= RATING.placementRacks;
}

/** placement is done but the player has not yet seen the reveal for it */
export function revealPending(s: SaveData): boolean {
  return placed(s) && !!s.ranked.placedId && s.ext[REVEAL_KEY] !== s.ranked.placedId;
}

/**
 * The rating, rank and every number tied to them stay hidden through placement and until the
 * reveal has been seen. Older ladders that were placed before the reveal existed are never hidden.
 */
export function ranksHidden(s: SaveData): boolean {
  return !placed(s) || revealPending(s);
}

/** V23: the arena look for the player's Ranked racks: their rank's colour, or a neutral one while the rank is hidden */
export function arenaKey(s: SaveData): string {
  return ranksHidden(s) ? 'hidden' : tierOf(s.ranked.rating).id;
}
