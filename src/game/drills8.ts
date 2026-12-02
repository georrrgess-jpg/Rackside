/**
 * V8 Academy drills: two per World Tour venue (16). Each has an authored canonical layout and a
 * verified solution in witnesses.json (scripts/solve-drills.ts), replayed by the tests together
 * with near-miss checks. Pockets: 0 top-left, 1 top-side, 2 top-right, 3 bottom-left,
 * 4 bottom-side, 5 bottom-right. Table 880 x 440.
 */
import type { Lesson } from './data';
import { lineUp } from './chapters';

const hc = lineUp(600, 300, 5, 170, 20);
const fl = lineUp(560, 140, 2, 150, 28);
const sl = lineUp(150, 115, 0, 140);
const sr = lineUp(520, 300, 4, 200, 30);
const de = lineUp(720, 320, 5, 120);

export const V8_LESSONS: Lesson[] = [
  // Maple Rec
  { id: 'home-corner', name: 'Home Corner', skill: 'Pot and leave', cat: 'cue', venue: 'maple-rec', goal: { kind: 'pot-zone', ball: 1, pocket: 5, zone: { x: 560, y: 260, r: 110 } }, text: 'Pot the 1 in the bottom-right corner and leave the cue ball in the wide ring.', hint: 'Hit the middle of the cue ball with a smooth medium stroke. It drifts only a little after the 1.', balls: [[0, hc[0], hc[1]], [1, 600, 300], [10, 240, 120]] },
  { id: 'follow-lane', name: 'Follow Lane', skill: 'Follow', cat: 'position', venue: 'maple-rec', goal: { kind: 'pot-zone', ball: 2, pocket: 2, zone: { x: 700, y: 210, r: 95 } }, text: 'Cut the 2 into the top-right corner and roll the cue ball forward into the ring.', hint: 'Set a little top spin so the cue ball keeps rolling after contact.', balls: [[0, fl[0], fl[1]], [2, 560, 140], [12, 260, 320]] },
  // Bowling Annex
  { id: 'split-lane', name: 'Split Lane', skill: 'Combinations', cat: 'cue', venue: 'bowling-annex', goal: { kind: 'combo', first: 3, ball: 11, pocket: 0 }, text: 'Hit the 3 first and drive it into the 11 to pot the 11 in the top-left corner.', hint: 'The 3 and 11 point at the corner. Pot the 3 into the 11.', balls: [[0, sl[0], sl[1]], [3, 150, 115], [11, 110, 85], [8, 600, 330]] },
  { id: 'headpin-leave', name: 'Headpin Leave', skill: 'Soft position', cat: 'position', venue: 'bowling-annex', goal: { kind: 'pot-zone', ball: 4, pocket: 4, zone: { x: 600, y: 360, r: 95 }, cueRail: true }, text: 'Pot the 4 softly in the bottom side pocket, then let the cue ball come back off a cushion into the wide ring.', hint: 'Soft pace. The cue ball glances off the 4, touches the bottom cushion and rolls back up.', balls: [[0, 560, 250], [4, 480, 400], [13, 700, 120]] },
  // Brickworks
  { id: 'corner-iron', name: 'Corner Iron', skill: 'Banks', cat: 'cue', venue: 'brickworks', goal: { kind: 'bank', ball: 5, pocket: 2 }, text: 'Bank the 5 off a cushion into the top-right corner. It must touch the cushion before it drops.', hint: 'Send the 5 down into the bottom cushion so it rebounds up the right side.', balls: [[0, 672, 214], [5, 700, 300], [9, 300, 90]] },
  { id: 'short-rail-stop', name: 'Short Rail Stop', skill: 'Stun', cat: 'position', venue: 'brickworks', goal: { kind: 'pot-zone', ball: 6, pocket: 4, zone: { x: 565, y: 347, r: 40 } }, text: 'Pot the 6 in the bottom side and stun the cue ball into the small ring.', hint: 'Medium pace dead centre: stun sends the cue ball off the 6 at a right angle and it stops quickly. Too hard and it runs to the cushion.', balls: [[0, sr[0], sr[1]], [6, 520, 300], [14, 200, 110]] },
  // Sunset Motel
  { id: 'deep-end', name: 'Deep End', skill: 'Draw', cat: 'position', venue: 'sunset-motel', goal: { kind: 'pot-zone', ball: 7, pocket: 5, zone: { x: 570, y: 250, r: 70 } }, text: 'The 7 sits near the corner and the cue ball wants to follow it in. Pot the 7 and draw back into the ring.', hint: 'Low on the cue ball. Draw pulls it back away from the pocket.', balls: [[0, de[0], de[1]], [7, 720, 320], [10, 300, 100]] },
  { id: 'postcard-route', name: 'Postcard Route', skill: 'One-rail position', cat: 'position', venue: 'sunset-motel', goal: { kind: 'route', ball: 1, pocket: 1, rails: 1, zone: { x: 300, y: 300, r: 100 } }, text: 'Pot the 1 in the top side pocket and send the cue ball off a cushion into the ring.', hint: 'Low on the cue ball: draw pulls it back off the bottom cushion and up into the ring.', balls: [[0, 360, 250], [1, 420, 110], [11, 700, 330]] },
  // Cedar Lodge
  { id: 'shelter', name: 'Shelter', skill: 'Safeties', cat: 'defense', venue: 'cedar-lodge', goal: { kind: 'safety', ball: 2, zone: { x: 700, y: 360, r: 80 }, hideFrom: 12 }, text: 'Hit the 2 first, pot nothing, send a ball to a cushion and hide the cue ball in the ring with no straight line to the 12.', hint: 'Thin and soft. Let the cue ball drift behind the two blockers.', balls: [[0, 420, 220], [2, 560, 300], [9, 650, 330], [15, 672, 312], [12, 200, 100], [8, 760, 90]] },
  { id: 'cabin-escape', name: 'Cabin Escape', skill: 'Kicks', cat: 'defense', venue: 'cedar-lodge', goal: { kind: 'kick', ball: 3, rails: 1 }, text: 'The 3 is blocked. Go off a cushion first, hit the 3, then make a cushion or a pot.', hint: 'Find the mirror image of the 3 in a cushion and aim there with medium pace.', balls: [[0, 220, 220], [3, 620, 220], [9, 420, 200], [10, 420, 240], [13, 448, 220]] },
  // Marble Gallery
  { id: 'traffic-study', name: 'Traffic Study', skill: 'Breakouts', cat: 'patterns', venue: 'marble-gallery', goal: { kind: 'breakout', ball: 4, pocket: 3, cluster: [12, 13], open: 14 }, text: 'Pot the 4, then send the cue ball into the cluster so the 14 ends up clear of every other ball.', hint: 'Cut the 4 with a touch of draw so the cue ball glances up the table into the pack with pace to spare.', balls: [[0, 441, 341], [4, 260, 330], [12, 198, 172], [13, 224, 172], [14, 211, 150], [8, 700, 330]] },
  { id: 'clean-frame', name: 'Clean Frame', skill: 'Two in a visit', cat: 'patterns', venue: 'marble-gallery', goal: { kind: 'sequence', balls: [5, 6] }, text: 'Pot the 5, then the 6, in one visit.', hint: 'A touch of draw on the 5 holds the cue ball in the middle of the table for the 6.', balls: [[0, 380, 260], [5, 520, 320], [6, 640, 160], [11, 200, 90]] },
  // Seabreak Ferry
  { id: 'twin-wake', name: 'Twin Wake', skill: 'Two-rail route', cat: 'position', venue: 'seabreak-ferry', goal: { kind: 'route', ball: 7, pocket: 2, rails: 2, zone: { x: 330, y: 300, r: 100 } }, text: 'Pot the 7 and send the cue ball off at least two different cushions into the ring.', hint: 'Firm pace and top spin carry the cue ball around the table.', balls: [[0, 500, 260], [7, 700, 120], [10, 220, 90]] },
  { id: 'docking-angle', name: 'Docking Angle', skill: 'Bank and leave', cat: 'cue', venue: 'seabreak-ferry', goal: { kind: 'bank', ball: 1, pocket: 3, zone: { x: 440, y: 220, r: 110 } }, text: 'Bank the 1 off the top cushion into the bottom-left corner and leave the cue ball in the marked ring.', hint: 'Medium pace. Aim at the mirror pocket above the table and keep the cue ball central.', balls: [[0, 360, 300], [1, 250, 130], [12, 700, 330]] },
  // The Gilded Hotel
  { id: 'private-room', name: 'Private Room', skill: 'Group run', cat: 'patterns', venue: 'gilded-hotel', goal: { kind: 'sequence', balls: [2, 3], zone: { x: 440, y: 220, r: 110 } }, text: 'Pot the 2, then the 3, in one visit, and leave the cue ball in the ring.', hint: 'Plan the second shot before the first. Draw on the 2 keeps the cue ball in the middle for the 3.', balls: [[0, 400, 300], [2, 560, 340], [3, 260, 110], [13, 720, 120]] },
  { id: 'grand-closeout', name: 'Grand Closeout', skill: 'Closing out', cat: 'patterns', venue: 'gilded-hotel', guideMax: 'short', goal: { kind: 'sequence', balls: [4], eight: true }, text: 'Pot your last group ball, the 4, then call and pot the 8 in one visit.', hint: 'A centred stroke on the 4 leaves the cue ball below the 8. Then call the pocket the 8 points at.', balls: [[0, 380, 240], [4, 540, 320], [8, 460, 150], [14, 760, 330]] },
];

/** A clear miss that must fail: aim offset in degrees and/or a power multiplier (capped at full power). */
export interface NearMiss {
  aim?: number;
  pow?: number;
  /** which shot of a multi-shot drill to spoil (default: every shot) */
  step?: number;
}

/**
 * Practical tolerance of a V8 drill: every shot of the stored witness must still succeed with the
 * aim moved up to `aim` degrees either way and the power scaled by 1 ± `pow`, and every near miss
 * must fail. Relaxed at the first venues, tighter later. `spin` lists the top/back spin values the
 * solver may use, so the stored solution shows the technique the drill teaches.
 */
export interface DrillCheck {
  aim: number;
  pow: number;
  spin: number[];
  nearMiss: NearMiss[];
}

const T1 = { aim: 0.4, pow: 0.15 };
const T2 = { aim: 0.25, pow: 0.1 };
const T3 = { aim: 0.15, pow: 0.07 };
const T4 = { aim: 0.1, pow: 0.05 };
const ANY = [0, -0.5, 0.5, -1, 1];
const miss = (...extra: NearMiss[]): NearMiss[] => [{ aim: -2 }, { aim: 2 }, ...extra];

export const V8_DRILL_CHECKS: Record<string, DrillCheck> = {
  'home-corner': { ...T1, spin: [0], nearMiss: miss({ pow: 0.3 }, { pow: 2.2 }) },
  'follow-lane': { ...T1, spin: [0.5, 1], nearMiss: miss({ pow: 0.4 }, { pow: 2.2 }) },
  'split-lane': { ...T1, spin: [0], nearMiss: miss({ pow: 0.15 }) },
  'headpin-leave': { ...T1, spin: ANY, nearMiss: miss({ pow: 0.4 }, { pow: 2.2 }) },
  'corner-iron': { ...T2, spin: ANY, nearMiss: miss({ pow: 0.4 }) },
  'short-rail-stop': { ...T2, spin: [0], nearMiss: miss({ pow: 0.4 }, { pow: 2.2 }) },
  'deep-end': { ...T2, spin: [-0.5, -1], nearMiss: miss({ pow: 0.4 }, { pow: 2.2 }) },
  'postcard-route': { ...T2, spin: ANY, nearMiss: miss({ pow: 0.4 }, { pow: 2.2 }) },
  shelter: { ...T3, spin: ANY, nearMiss: miss({ pow: 0.4 }, { pow: 2.2 }) },
  'cabin-escape': { ...T3, spin: [0, -0.5, 0.5], nearMiss: [{ aim: -4 }, { aim: 4 }, { pow: 0.4 }] },
  'traffic-study': { ...T3, spin: ANY, nearMiss: miss({ pow: 0.4 }) },
  'clean-frame': { ...T3, spin: ANY, nearMiss: miss({ pow: 0.15, step: 1 }) },
  'twin-wake': { ...T4, spin: ANY, nearMiss: miss({ pow: 0.4 }, { pow: 2.2 }) },
  'docking-angle': { ...T4, spin: ANY, nearMiss: miss({ pow: 0.4 }, { pow: 2.2 }) },
  'private-room': { ...T4, spin: ANY, nearMiss: miss({ pow: 0.4, step: 1 }, { pow: 2.2, step: 1 }) },
  'grand-closeout': { ...T4, spin: ANY, nearMiss: miss({ pow: 0.15, step: 1 }) },
};
