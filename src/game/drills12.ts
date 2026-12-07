/**
 * V12 Academy drills (owner: Venues): two per V12 venue (8). Same contract as drills10.ts: an authored
 * canonical layout, a verified solution in witnesses.json (scripts/solve-drills.ts) and a declared
 * practical tolerance with near misses, replayed by tests/v12-venues.test.ts. Pockets: 0 top-left,
 * 1 top-side, 2 top-right, 3 bottom-left, 4 bottom-side, 5 bottom-right. Table 880 x 440.
 *
 * Each layout is a mirrored (or half-turned) variant of a proven V10 drill, so the geometry is known
 * to be playable, with the ball numbers, pockets and wording changed for the new room. Mirroring
 * keeps every distance and angle, so the difficulty is the V10 late tier; the checks below tighten
 * from there (never looser than the last V10 drill, which the test enforces).
 */
import type { Lesson } from './data';
import type { DrillCheck, NearMiss } from './drills8';
import { V10_LESSONS } from './drills10';

type Ball = [number, number, number];
const W = 880;
const H = 440;
const src = (id: string): Ball[] => V10_LESSONS.find((l) => l.id === id)!.balls as Ball[];
/** h: left-right mirror, v: top-bottom mirror, r: half turn; `ren` renumbers balls */
const flip = (id: string, how: 'h' | 'v' | 'r', ren: Record<number, number> = {}): Ball[] =>
  src(id).map(([n, x, y]) => [ren[n] ?? n, how === 'v' ? x : W - x, how === 'h' ? y : H - y] as Ball);
const r1 = (b: Ball[]): Ball[] => b.map(([n, x, y]) => [n, Math.round(x * 10) / 10, Math.round(y * 10) / 10]);

export const V12_LESSONS: Lesson[] = [
  // Monorail Lounge: a two-ball run and a rail bank
  { id: 'express-line', name: 'Express Line', skill: 'Two in a visit', cat: 'patterns', venue: 'monorail-lounge', goal: { kind: 'sequence', balls: [2, 5] }, text: 'Pot the 2, then the 5, in one visit.', hint: 'A touch of draw on the 2 keeps the cue ball in the middle of the table for the 5, like a train holding its line.', balls: r1(flip('card-catalog', 'h', { 1: 2, 4: 5 })) },
  { id: 'switchback', name: 'Switchback', skill: 'Banks', cat: 'cue', venue: 'monorail-lounge', goal: { kind: 'bank', ball: 3, pocket: 3 }, text: 'Bank the 3 off the top cushion into the bottom-left corner. It must touch the cushion before it drops.', hint: 'Play the 3 up into the top cushion so it doubles back down the left side, like a switchback on the line.', balls: r1(flip('off-the-boards', 'v', { 6: 3 })) },
  // Sapphire Vault: a combination and a locked-down safety
  { id: 'combination-lock', name: 'Combination Lock', skill: 'Combinations', cat: 'cue', venue: 'sapphire-vault', goal: { kind: 'combo', first: 6, ball: 14, pocket: 3 }, text: 'Hit the 6 into the 14 past the blocker. The 14 must drop in the bottom-left corner.', hint: 'The 6 and 14 already point at the corner. Pot the 6 into the 14 and keep clear of the 13, like turning a dial one click at a time.', balls: r1(flip('conjunction', 'h')) },
  { id: 'deposit-box', name: 'Deposit Box', skill: 'Safeties', cat: 'defense', venue: 'sapphire-vault', goal: { kind: 'safety', ball: 5, zone: { x: 700, y: 80, r: 80 }, hideFrom: 13 }, text: 'Hit the 5 first, pot nothing, send a ball to a cushion and hide the cue ball in the ring with no straight line to the 13.', hint: 'Thin and soft. Slip the cue ball behind the two blockers and lock it away.', balls: r1(flip('lee-shore', 'r')) },
  // Caldera Lounge: a two-rail route and a breakout
  { id: 'hot-spring', name: 'Hot Spring', skill: 'Two-rail route', cat: 'position', venue: 'caldera-lounge', goal: { kind: 'route', ball: 5, pocket: 3, rails: 2, zone: { x: 580, y: 140, r: 100 } }, text: 'Pot the 5 in the bottom-left corner and send the cue ball off two different cushions into the ring.', hint: 'A firm cut sends the cue ball around the table like steam rising off the water.', balls: r1(flip('quarter-past', 'v')) },
  { id: 'magma-break', name: 'Magma Break', skill: 'Breakouts', cat: 'patterns', venue: 'caldera-lounge', goal: { kind: 'breakout', ball: 3, pocket: 3, cluster: [9, 10], open: 11 }, text: 'Pot the 3, then send the cue ball into the cluster so the 11 ends up clear of every other ball.', hint: 'Cut the 3 with a touch of draw so the cue ball glances up the table into the pack with pace to spare.', balls: r1(flip('star-cluster', 'h')) },
  // The Pinnacle: the closing sequence and the called 8
  { id: 'summit-run', name: 'Summit Run', skill: 'Closing out', cat: 'patterns', venue: 'pinnacle-hall', guideMax: 'short', goal: { kind: 'sequence', balls: [3, 4], eight: true }, text: 'Clear the 3 and the 4, then call and pot the 8, all in one visit.', hint: 'Plan all three shots first. Each pot should leave an angle on the next ball, not a straight-in.', balls: r1(flip('title-shot', 'v')) },
  { id: 'top-of-the-world', name: 'Top of the World', skill: 'Calling the 8', cat: 'patterns', venue: 'pinnacle-hall', guideMax: 'short', goal: { kind: 'call8', pocket: 5 }, text: 'Call the bottom-right corner and pot the 8 there, with the short guide at most.', hint: 'Choose the pocket before you aim. The short guide shows the first part of the path only.', balls: r1(flip('twelfth-chime', 'h')) },
];

const ANY = [0, -0.5, 0.5, -1, 1];
const miss = (...extra: NearMiss[]): NearMiss[] => [{ aim: -2 }, { aim: 2 }, ...extra];
const T6 = { aim: 0.1, pow: 0.05 };
const T7 = { aim: 0.09, pow: 0.045 };
const T8 = { aim: 0.08, pow: 0.04 };
const T9 = { aim: 0.07, pow: 0.035 };

/** the checks tighten venue by venue from the last V10 tier (aim 0.1, pace 5%) */
export const V12_DRILL_CHECKS: Record<string, DrillCheck> = {
  'express-line': { ...T6, spin: ANY, nearMiss: miss({ pow: 0.15, step: 1 }) },
  switchback: { ...T6, spin: ANY, nearMiss: miss({ pow: 0.4 }) },
  'combination-lock': { ...T7, spin: [0], nearMiss: miss({ pow: 0.15 }) },
  'deposit-box': { ...T7, spin: ANY, nearMiss: miss({ pow: 0.4 }, { pow: 2.2 }) },
  'hot-spring': { ...T8, spin: ANY, nearMiss: miss({ pow: 0.4 }, { pow: 1.5 }) },
  'magma-break': { ...T8, spin: ANY, nearMiss: miss({ pow: 0.4 }) },
  'summit-run': { ...T9, spin: ANY, nearMiss: miss({ pow: 0.15, step: 2 }) },
  'top-of-the-world': { ...T9, spin: ANY, nearMiss: miss({ pow: 0.15 }) },
};
