/**
 * V10 Academy drills: two per V10 venue (12). Same contract as drills8.ts: an authored canonical
 * layout, a verified solution in witnesses.json (scripts/solve-drills.ts) and a declared practical
 * tolerance with near misses, replayed by tests/drills10.test.ts. Pockets: 0 top-left, 1 top-side,
 * 2 top-right, 3 bottom-left, 4 bottom-side, 5 bottom-right. Table 880 x 440.
 */
import type { Lesson } from './data';
import type { DrillCheck, NearMiss } from './drills8';
import { lineUp } from './chapters';

const ts = lineUp(620, 120, 2, 150);

export const V10_LESSONS: Lesson[] = [
  // Lantern Library: patterns and sequences
  { id: 'margin-note', name: 'Margin Note', skill: 'Patterns', cat: 'patterns', venue: 'lantern-library', goal: { kind: 'pattern', ball: 2 }, text: 'Pot the 2, then call and pot the 8 on your next shot.', hint: 'Soft on the 2 so the cue ball settles near the 8, like a note in the margin.', balls: [[0, 520, 260], [2, 360, 330], [8, 460, 150], [13, 120, 330]] },
  { id: 'card-catalog', name: 'Card Catalog', skill: 'Two in a visit', cat: 'patterns', venue: 'lantern-library', goal: { kind: 'sequence', balls: [1, 4] }, text: 'Pot the 1, then the 4, in one visit.', hint: 'A touch of draw on the 1 keeps the cue ball in the middle of the table for the 4.', balls: [[0, 380, 180], [1, 520, 120], [4, 640, 280], [10, 200, 350]] },
  // Rinkside Lounge: banks and kicks
  { id: 'off-the-boards', name: 'Off the Boards', skill: 'Banks', cat: 'cue', venue: 'rinkside-lounge', goal: { kind: 'bank', ball: 6, pocket: 0 }, text: 'Bank the 6 off a cushion into the top-left corner. It must touch the cushion before it drops.', hint: 'Play the 6 down into the bottom cushion so it rebounds up the left side, like a puck off the boards.', balls: [[0, 208, 214], [6, 180, 300], [9, 580, 90]] },
  { id: 'dump-and-chase', name: 'Dump and Chase', skill: 'Kicks', cat: 'defense', venue: 'rinkside-lounge', goal: { kind: 'kick', ball: 2, rails: 1 }, text: 'The 2 is screened. Go off a cushion first, hit the 2, then make a cushion or a pot.', hint: 'Mirror the 2 in a side cushion and aim at the reflection with medium pace.', balls: [[0, 660, 220], [2, 260, 220], [9, 460, 200], [10, 460, 240], [13, 432, 220]] },
  // Clocktower Loft: routes and the called 8
  { id: 'quarter-past', name: 'Quarter Past', skill: 'Two-rail route', cat: 'position', venue: 'clocktower-loft', goal: { kind: 'route', ball: 5, pocket: 0, rails: 2, zone: { x: 580, y: 300, r: 100 } }, text: 'Pot the 5 in the top-left corner and send the cue ball off two different cushions into the ring.', hint: 'A firm cut swings the cue ball around the table like a clock hand.', balls: [[0, 420, 250], [5, 190, 120], [9, 680, 90]] },
  { id: 'twelfth-chime', name: 'Twelfth Chime', skill: 'Calling the 8', cat: 'patterns', venue: 'clocktower-loft', guideMax: 'short', goal: { kind: 'call8', pocket: 3 }, text: 'Call the bottom-left corner and pot the 8 there, with the short guide at most.', hint: 'Choose the pocket before you aim. The short guide shows the first part of the path only.', balls: [[0, 450, 260], [8, 260, 330], [14, 120, 120], [15, 680, 90]] },
  // Starlight Observatory: combinations and breakouts
  { id: 'conjunction', name: 'Conjunction', skill: 'Combinations', cat: 'cue', venue: 'observatory', goal: { kind: 'combo', first: 6, ball: 14, pocket: 5 }, text: 'Hit the 6 into the 14 past the blocker. The 14 must drop in the bottom-right corner.', hint: 'The 6 and 14 already point at the corner. Pot the 6 into the 14 and keep clear of the 13.', balls: [[0, 430, 140], [6, 672, 266], [14, 700, 290], [13, 560, 240], [8, 250, 320]] },
  { id: 'star-cluster', name: 'Star Cluster', skill: 'Breakouts', cat: 'patterns', venue: 'observatory', goal: { kind: 'breakout', ball: 3, pocket: 5, cluster: [9, 10], open: 11 }, text: 'Pot the 3, then send the cue ball into the cluster so the 11 ends up clear of every other ball.', hint: 'Cut the 3 with a touch of draw so the cue ball glances up the table into the pack with pace to spare.', balls: [[0, 439, 341], [3, 620, 330], [9, 682, 172], [10, 656, 172], [11, 669, 150], [8, 180, 330]] },
  // Lighthouse Keep: safeties and two-rail kicks
  { id: 'lee-shore', name: 'Lee Shore', skill: 'Safeties', cat: 'defense', venue: 'lighthouse-keep', goal: { kind: 'safety', ball: 5, zone: { x: 180, y: 360, r: 80 }, hideFrom: 13 }, text: 'Hit the 5 first, pot nothing, send a ball to a cushion and hide the cue ball in the ring with no straight line to the 13.', hint: 'Thin and soft. Let the cue ball drift into the lee of the two blockers.', balls: [[0, 460, 220], [5, 320, 300], [9, 230, 330], [15, 208, 312], [13, 680, 100], [8, 120, 90]] },
  { id: 'two-rail-light', name: 'Two-Rail Light', skill: 'Two-rail kicks', cat: 'defense', venue: 'lighthouse-keep', goal: { kind: 'kick', ball: 4, rails: 2 }, text: 'Send the cue ball off two different cushions before it touches the 4.', hint: 'Trace the path around the blockers like a beam around the room. Medium pace keeps it true.', balls: [[0, 680, 220], [4, 240, 220], [9, 460, 205], [10, 460, 235], [11, 430, 190], [12, 430, 250]] },
  // The Grand Arena: the closing sequence and the final pattern
  { id: 'title-shot', name: 'Title Shot', skill: 'Closing out', cat: 'patterns', venue: 'grand-arena', guideMax: 'short', goal: { kind: 'sequence', balls: [3, 4], eight: true }, text: 'Clear the 3 and the 4, then call and pot the 8, all in one visit.', hint: 'Plan all three shots first. Each pot should leave an angle on the next ball, not a straight-in.', balls: [[0, ts[0], ts[1]], [3, 620, 120], [4, 520, 290], [8, 300, 190], [12, 760, 320]] },
  { id: 'final-frame', name: 'Final Frame', skill: 'Patterns', cat: 'patterns', venue: 'grand-arena', guideMax: 'short', goal: { kind: 'pattern', ball: 7 }, text: 'Pot the 7, then call and pot the 8 on your next shot, under the short guide.', hint: 'Soft on the 7 so the cue ball stays in the middle of the table, below the 8.', balls: [[0, 360, 210], [7, 520, 120], [8, 430, 300], [14, 760, 110]] },
];

const T5 = { aim: 0.1, pow: 0.05 };
const ANY = [0, -0.5, 0.5, -1, 1];
const miss = (...extra: NearMiss[]): NearMiss[] => [{ aim: -2 }, { aim: 2 }, ...extra];

/** the late-game tier continues the V8 Gilded tolerance (no looser than the last V8 drills) */
export const V10_DRILL_CHECKS: Record<string, DrillCheck> = {
  'margin-note': { ...T5, spin: ANY, nearMiss: miss({ pow: 0.15, step: 1 }) },
  'card-catalog': { ...T5, spin: ANY, nearMiss: miss({ pow: 0.15, step: 1 }) },
  'off-the-boards': { ...T5, spin: ANY, nearMiss: miss({ pow: 0.4 }) },
  'dump-and-chase': { ...T5, spin: [0, -0.5, 0.5], nearMiss: [{ aim: -6 }, { aim: 6 }, { pow: 0.4 }] },
  'quarter-past': { ...T5, spin: ANY, nearMiss: miss({ pow: 0.4 }, { pow: 1.5 }) },
  'twelfth-chime': { ...T5, spin: ANY, nearMiss: miss({ pow: 0.15 }) },
  conjunction: { ...T5, spin: [0], nearMiss: miss({ pow: 0.15 }) },
  'star-cluster': { ...T5, spin: ANY, nearMiss: miss({ pow: 0.4 }) },
  'lee-shore': { ...T5, spin: ANY, nearMiss: miss({ pow: 0.4 }, { pow: 2.2 }) },
  'two-rail-light': { ...T5, spin: [0, -0.5, 0.5], nearMiss: [{ aim: -4 }, { aim: 4 }, { pow: 0.4 }] },
  'title-shot': { ...T5, spin: ANY, nearMiss: miss({ pow: 0.15, step: 2 }) },
  'final-frame': { ...T5, spin: ANY, nearMiss: miss({ pow: 0.15, step: 1 }) },
};
