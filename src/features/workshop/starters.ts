/**
 * Six starter challenges. Each stored solution was found with the live simulator (centre of the
 * success window) and is replayed by tests/workshop.test.ts, so every starter is provably solvable.
 */
import type { WTable } from './model';

export interface Starter extends WTable {
  id: string;
  blurb: string;
}

export const STARTERS: Starter[] = [
  {
    id: 'st-straight',
    blurb: 'Dead straight into the corner. Find the line and a smooth stroke.',
    name: 'Straight In',
    kind: 'pot',
    target: 1,
    pocket: 5,
    balls: [[0, 476, 205], [1, 640, 300], [9, 300, 120]],
    sol: [{ ang: 0.52784, pow: 0.3, a: 0, b: 0, call: -1 }],
  },
  {
    id: 'st-cut',
    blurb: 'A thin cut along the top cushion into the side pocket.',
    name: 'The Cut',
    kind: 'pot',
    target: 2,
    pocket: 1,
    balls: [[0, 320, 262], [2, 470, 110], [10, 690, 320]],
    sol: [{ ang: -0.69682, pow: 0.3, a: 0, b: 0, call: -1 }],
  },
  {
    id: 'st-bank',
    blurb: 'Send the 3 off the far cushion and back into the near side pocket.',
    name: 'One-Rail Bank',
    kind: 'bank',
    target: 3,
    pocket: 4,
    balls: [[0, 360, 330], [3, 420, 110], [11, 700, 330]],
    sol: [{ ang: -1.42774, pow: 0.3, a: 0, b: 0, call: -1 }],
  },
  {
    id: 'st-soft',
    blurb: 'Pot the 4 softly and let the cue ball die in the ring.',
    name: 'Soft Leave',
    kind: 'leave',
    target: 4,
    pocket: 5,
    balls: [[0, 510, 239], [4, 660, 320], [12, 280, 110]],
    zone: { x: 625, y: 301, r: 45 },
    sol: [{ ang: 0.49673, pow: 0.3, a: 0, b: 0, call: -1 }],
  },
  {
    id: 'st-draw',
    blurb: 'Pot the 5 and draw the cue ball back into the ring behind you.',
    name: 'Draw Leave',
    kind: 'leave',
    target: 5,
    pocket: 0,
    balls: [[0, 454, 211], [5, 300, 140], [13, 700, 330]],
    zone: { x: 563, y: 262, r: 55 },
    sol: [{ ang: -2.7092, pow: 0.5, a: 0, b: -0.6, call: -1 }],
  },
  {
    id: 'st-closeout',
    blurb: 'Your last solid, then call and sink the 8. Two shots, no slips.',
    name: 'Closeout',
    kind: 'finish',
    target: 6,
    pocket: -1,
    balls: [[0, 360, 230], [6, 520, 320], [8, 430, 140], [14, 760, 330]],
    sol: [
      { ang: 0.54339, pow: 0.3, a: 0, b: 0, call: -1 },
      { ang: -1.89507, pow: 0.3, a: 0, b: 0, call: 1 },
    ],
  },
];
