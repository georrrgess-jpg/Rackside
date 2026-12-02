/**
 * Rating service: pure Elo maths with no storage or UI, so it can move behind a server for
 * multiplayer later without touching the game.
 */
export const RATING = {
  start: 800,
  floor: 450,
  kPlacement: 48,
  kEstablished: 24,
  placementRacks: 5,
} as const;

/** expected score of the player against an opponent */
export function expected(player: number, opponent: number): number {
  return 1 / (1 + Math.pow(10, (opponent - player) / 400));
}

/** settled update: K × (actual − expected), rounded to the nearest point, never below the floor */
export function updateRating(player: number, opponent: number, actual: 0 | 1, k: number): { rating: number; delta: number; expected: number } {
  const e = expected(player, opponent);
  const raw = player + k * (actual - e);
  const rating = Math.max(RATING.floor, Math.round(raw));
  return { rating, delta: rating - player, expected: e };
}

/** opponent rating that gives the player a target expected win probability */
export function ratingForOdds(player: number, p: number): number {
  return player - 400 * Math.log10(p / (1 - p));
}

export interface Tier {
  id: 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'master';
  name: string;
  min: number;
  /** first-promotion reward item ids */
  rewards: string[];
  color: string;
}
export const TIERS: Tier[] = [
  { id: 'bronze', name: 'Bronze', min: 450, rewards: ['emblem-bronze'], color: '#d08a4e' },
  { id: 'silver', name: 'Silver', min: 700, rewards: ['frame-brushed-silver'], color: '#c9d2dc' },
  { id: 'gold', name: 'Gold', min: 900, rewards: ['cue-gold-standard'], color: '#ffc45f' },
  { id: 'platinum', name: 'Platinum', min: 1100, rewards: ['trim-midnight-alloy'], color: '#8fe3d0' },
  { id: 'diamond', name: 'Diamond', min: 1300, rewards: ['cue-diamond-inlay'], color: '#9fd0ff' },
  { id: 'master', name: 'Master', min: 1500, rewards: ['emblem-master-crest', 'trophy-ranked-master'], color: '#e7b6ff' },
];
export function tierOf(rating: number): Tier {
  let t = TIERS[0];
  for (const x of TIERS) if (rating >= x.min) t = x;
  return t;
}
export function nextTier(rating: number): Tier | null {
  return TIERS.find((x) => x.min > rating) ?? null;
}

/** a short, stable difficulty cue for a matchup */
export function difficultyLabel(p: number): { label: string; cls: string } {
  if (p >= 0.7) return { label: 'Favourable', cls: 'fav' };
  if (p >= 0.58) return { label: 'Slight edge', cls: 'edge' };
  if (p >= 0.45) return { label: 'Even match', cls: 'even' };
  if (p >= 0.32) return { label: 'Tough match', cls: 'tough' };
  return { label: 'Very tough', cls: 'hard' };
}

/** Ranked Milestones: permanent, independent of rating */
export const MILESTONES: { steps: number; item: string }[] = [
  { steps: 5, item: 'emblem-chalkline' },
  { steps: 15, item: 'frame-dusk-circuit' },
  { steps: 35, item: 'cue-night-shift' },
  { steps: 65, item: 'trim-copper-crown' },
];
