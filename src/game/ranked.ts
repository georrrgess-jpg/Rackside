/**
 * Ranked Rivals: the opponent roster, matchmaking and ladder state.
 *
 * Each ranked opponent is a real cast member's play style (look-ahead, position weight, safeties,
 * banks, spin, power, thin-cut and combo habits) at a fixed skill level (aim/power precision).
 * Ratings come from offline self-play calibration (scripts/calibrate-ranked.ts →
 * ranked-ratings.json) and never change once a rack begins. Every shot uses the ordinary simulator
 * and adjudicator: no artificial misses, boosts or forced outcomes.
 */
import type { AiProfile } from '../core/ai';
import { rival } from './data';
import CALIBRATED from './ranked-ratings.json';
import { RATING, expected, ratingForOdds, difficultyLabel } from './rating';

/** precision by skill level; style comes from the character */
const LEVELS: { aim: number; psig: number; brk: number; lookCap: number }[] = [
  { aim: 0.8, psig: 0.16, brk: 1.6, lookCap: 3 },
  { aim: 0.58, psig: 0.13, brk: 1.3, lookCap: 3 },
  { aim: 0.43, psig: 0.11, brk: 1.1, lookCap: 4 },
  { aim: 0.33, psig: 0.09, brk: 0.95, lookCap: 4 },
  { aim: 0.25, psig: 0.075, brk: 0.85, lookCap: 5 },
  { aim: 0.18, psig: 0.065, brk: 0.8, lookCap: 6 },
  { aim: 0.13, psig: 0.055, brk: 0.75, lookCap: 7 },
  { aim: 0.092, psig: 0.048, brk: 0.7, lookCap: 8 },
  { aim: 0.066, psig: 0.042, brk: 0.65, lookCap: 8 },
  { aim: 0.047, psig: 0.036, brk: 0.6, lookCap: 8 },
  { aim: 0.033, psig: 0.03, brk: 0.55, lookCap: 8 },
];

export interface RankedProfile {
  id: string;
  rival: string;
  level: number;
  /** calibrated rating (fixed) */
  rating: number;
  ai: AiProfile;
  /** one-line style shown before play */
  style: string;
}

const ROSTER: [string, number, string][] = [
  ['jay', 0, 'Big swings, few safeties'],
  ['leo', 0, 'Hits hard, leaves it loose'],
  ['mia', 1, 'Steady, simple pots'],
  ['dani', 1, 'Easygoing, tries the odd bank'],
  ['noor', 2, 'Safety-minded, careful leaves'],
  ['robin', 2, 'Hunts combinations'],
  ['dex', 3, 'Banks from anywhere'],
  ['mara', 3, 'Patient, soft speed'],
  ['ines', 4, 'Plays safe when in doubt'],
  ['jae', 4, 'Smooth follow and position'],
  ['june', 5, 'Stun routes, two balls ahead'],
  ['vale', 5, 'Clean patterns, few risks'],
  ['jules', 6, 'Avoids thin cuts, plans ahead'],
  ['kit', 6, 'Deep planner, punishing leaves'],
  ['sena', 7, 'Position first, pots second'],
  ['cleo', 7, 'Safeties that leave nothing'],
  ['rook', 8, 'Rarely misses, plays the long game'],
  ['sol', 8, 'Run-out machine'],
  ['cass', 9, 'Cold closer under pressure'],
  ['dante', 9, 'Punishes every leave'],
  ['kira', 10, 'Two-way shots, careful breakouts'],
  ['sloane', 10, 'Precision with smart risk'],
];

function build(rid: string, level: number): AiProfile {
  const base = rival(rid).ai;
  const L = LEVELS[level];
  return {
    ...base,
    aim: L.aim,
    psig: L.psig,
    brk: L.brk,
    look: Math.min(base.look, L.lookCap),
    // beginners rarely think defensively; experts keep their own habits
    safe: level < 2 ? Math.min(base.safe, 0.06) : base.safe,
    sTry: level < 2 ? Math.min(base.sTry, 6) : base.sTry,
  };
}

const CAL = CALIBRATED as unknown as Record<string, number>;
export const PROFILES: RankedProfile[] = ROSTER.map(([rid, level, style]) => {
  const id = `${rid}-r${level}`;
  return { id, rival: rid, level, rating: CAL[id] ?? 520 + level * 120, ai: build(rid, level), style };
}).sort((a, b) => a.rating - b.rating);

export function profile(id: string): RankedProfile | undefined {
  return PROFILES.find((p) => p.id === id);
}

/**
 * Target odds: placement racks sit at an honest 50% (so five racks measure skill instead of
 * rewarding a newcomer edge); the next ten rated racks keep a small encouraging edge, then 52%.
 * V18, after placement only: from the second loss in a row the pairing eases by 4 points of win chance per loss
 * beyond the first (at most 12), so a bad night does not snowball; after three or more wins in a row it nudges
 * back down by 2 points (never below 50%), so progress is earned. Runs are counted from the first rated rack.
 */
export function targetOdds(games: number, lossStreak = 0, winStreak = 0): number {
  if (games < RATING.placementRacks) return 0.5;
  const base = games < 15 ? 0.54 : 0.52;
  const post = games - RATING.placementRacks;
  const ls = Math.min(lossStreak, post);
  if (ls >= 2) return base + RATING.easeStep * Math.min(RATING.easeMax, ls - 1);
  return Math.min(winStreak, post) >= 3 ? Math.max(0.5, base - RATING.winNudge) : base;
}

/**
 * Pick the next opponent: eligible profiles within 120 points (95 during placement) of the target rating, weighted toward
 * the target odds, rotating styles away from the last few opponents. If the band is empty, the
 * nearest calibrated profile is used and the real difficulty is shown. Deterministic for a seed.
 * V12 (after placement only): rivals met four to six racks ago count at 60% weight so the ladder
 * keeps rotating through the whole roster instead of settling on two or three names.
 */
export function pickOpponent(rating: number, games: number, recentRivals: string[], seed: number, lossStreak = 0, winStreak = 0): { profile: RankedProfile; expected: number; label: string; cls: string; outOfBand: boolean } {
  const target = ratingForOdds(rating, targetOdds(games, lossStreak, winStreak));
  // placement stays close to the provisional rating, so each rack measures the same level
  const reach = games < RATING.placementRacks ? 95 : 120;
  let band = PROFILES.filter((p) => Math.abs(p.rating - target) <= reach);
  const outOfBand = band.length === 0;
  if (outOfBand) {
    const best = PROFILES.reduce((a, b) => (Math.abs(b.rating - target) < Math.abs(a.rating - target) ? b : a));
    band = [best];
  }
  const fresh = band.filter((p) => !recentRivals.slice(-3).includes(p.rival));
  const pool = fresh.length ? fresh : band;
  const older = games >= RATING.placementRacks ? recentRivals.slice(-6, -3) : [];
  const weights = pool.map((p) => Math.exp(-Math.pow((p.rating - target) / 70, 2)) * (older.includes(p.rival) ? 0.6 : 1));
  const total = weights.reduce((a, b) => a + b, 0);
  // seeded pick (mulberry-style hash) so a committed pairing is reproducible
  let h = (seed ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  let r = ((h ^ (h >>> 16)) >>> 0) / 4294967296 * total;
  let pick = pool[0];
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) {
      pick = pool[i];
      break;
    }
  }
  const e = expected(rating, pick.rating);
  const d = difficultyLabel(e);
  return { profile: pick, expected: e, label: d.label, cls: d.cls, outOfBand };
}

export { RATING };

// ---------------------------------------------------------------- V23 competitive rules (Ranked racks only)
/** seconds on the shot clock for each of the player's turns (never on the break) */
export const RANKED_CLOCK = 45;
/** the clock turns red and ticks from here */
export const RANKED_CLOCK_WARN = 10;

/** the shot clock for a player turn in a Ranked rack: off for the opening break, else RANKED_CLOCK seconds */
export function rankedClock(isBreak: boolean): number {
  return isBreak ? -1 : RANKED_CLOCK;
}

/** the aim guide in Ranked: capped at Short (Full draws as Short, Short and Pro are unchanged); the saved setting is never touched */
export function rankedGuide<G extends 'full' | 'short' | 'pro'>(g: G): 'short' | 'pro' {
  return g === 'pro' ? 'pro' : 'short';
}
