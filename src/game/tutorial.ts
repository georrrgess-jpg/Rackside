/**
 * Velvet's first lesson: three short tables that teach aim, power, a cut and calling the 8.
 * Each is lesson-shaped so the shared judge, controller and solver work unchanged; the solver
 * stores a verified solution for every step and tests replay it.
 */
import type { Lesson } from './data';
import { lineUp } from './chapters';
import WITNESSES from './witnesses.json';

const t1 = lineUp(770, 360, 5, 130);
export const TUTORIAL: Lesson[] = [
  {
    id: 'tut-1',
    name: 'Straight in',
    skill: 'Aim and power',
    venue: 'neighborhood',
    goal: { kind: 'pot', ball: 1, pocket: 5 },
    text: 'Aim at the 1 and pot it in the glowing corner.',
    hint: 'Tap the 1 to aim at its middle. The white line from it should run into the pocket.',
    balls: [[0, t1[0], t1[1]], [1, 770, 360]],
    guideMax: 'full',
  },
  {
    id: 'tut-2',
    name: 'The cut',
    skill: 'Cut shots',
    venue: 'neighborhood',
    goal: { kind: 'pot', ball: 2, pocket: 2 },
    text: 'Cut the 2 into the glowing corner. Watch the ghost ball.',
    hint: 'Nudge with ‹ › until the white line from the 2 runs into the glowing pocket.',
    balls: [[0, 660, 170], [2, 790, 85]],
    guideMax: 'full',
  },
  {
    id: 'tut-3',
    name: 'Call the 8',
    skill: 'Closing on the 8',
    venue: 'neighborhood',
    goal: { kind: 'call8' },
    text: 'Tap a pocket to call it, then sink the 8 there.',
    hint: 'The pocket you tap glows. Sink the 8 there.',
    balls: [[0, 640, 300], [8, 785, 375]],
    guideMax: 'full',
  },
];
for (const l of TUTORIAL) {
  const w = (WITNESSES as unknown as Record<string, { witness: Lesson['witness']; precision: Lesson['precision'] }>)[l.id];
  if (w) {
    l.witness = w.witness;
    l.precision = w.precision;
  }
}
