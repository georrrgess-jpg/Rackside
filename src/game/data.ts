/**
 * Rackside content. Every venue, rival, lesson, item, goal and cup has a stable ID.
 * Add content by extending these tables; saves store IDs only.
 */
import type { AiProfile } from '../core/ai';
import { POCKETS, PHY } from '../core/table';
import WITNESSES from './witnesses.json';
import { CHAPTER_VENUES, CHAPTER_RIVALS, CHAPTER_ITEMS, CHAPTER_LESSONS, CHAPTER_CUPS, TRACKS, DECOR_SETS, LEVELS as V2_LEVELS } from './chapters';
import { V3_VENUES, V3_RIVALS, V3_CUES, V3_TRIMS, V3_LESSONS, V3_CUPS, V3_LEVELS, NIGHTS, NIGHT_TIERS, type Night, type Encounter } from './chapters3';
import { V8_LEVELS, V8_VENUES, V8_RIVALS, V8_ITEMS, V8_CUPS, TOURS as V8_TOURS, V8_ROOM as V8_ROOMS, CUP_BALLS as V8_CUP_BALLS, TOUR_PATCH_TIERS, bonusText, type Tour, type TourStop, type TourBonus } from './chapters8';
import { V8_LESSONS } from './drills8';
import { V10_LEVELS, V10_VENUES, V10_RIVALS, V10_ITEMS, V10_CUPS, V10_TOURS, V10_ROOM, V10_CUP_BALLS, V10_REMASTER } from './chapters10';
import { V10_LESSONS } from './drills10';
import { V11_ITEMS, V11_RIVALS } from './chapters-v11';
import { V12_ITEMS } from './chapters-v12';
import { V13_SHOP_ITEMS } from './chapters-v13-items';
import { V17_ITEMS } from './chapters-v17-items';
import { V20_ITEMS } from './chapters-v20-items';
import { V13_ITEMS } from './chapters-v13';
import { raisePrice, raiseAll, LEGACY_PRICE, PRICE_EXEMPT, PRICE_FINAL } from './prices';
import { V12_RANKED_ITEMS } from './chapters-v12-ranked';
import { V20_RANKED_ITEMS } from './chapters-v20-ranked';
import { V12_LEVELS, V12_VENUES, V12_RIVALS, V12_VENUE_ITEMS, V12_CUPS, V12_TOURS, V12_ROOM, V12_CUP_BALLS } from './chapters-v12-venues';
import { V12_LESSONS } from './drills12';
const LEVELS = [...V2_LEVELS, ...V3_LEVELS, ...V8_LEVELS, ...V10_LEVELS, ...V12_LEVELS];
/** District Tours: V8 (4) + V10 (3) + V12 (2) */
const TOURS: Tour[] = [...V8_TOURS, ...V10_TOURS, ...V12_TOURS];
/** room palettes for menus and arrival cards (V8 + V10 + V12). Also exported as V8_ROOM for older call sites. */
const ROOM = { ...V8_ROOMS, ...V10_ROOM, ...V12_ROOM };
/** cup ball set granted with a first title (V8 + V10 + V12) */
const CUP_BALLS: Record<string, string> = { ...V8_CUP_BALLS, ...V10_CUP_BALLS, ...V12_CUP_BALLS };
export { TRACKS, DECOR_SETS, LEVELS, NIGHTS, NIGHT_TIERS, TOURS, ROOM, ROOM as V8_ROOM, CUP_BALLS, TOUR_PATCH_TIERS, bonusText };
export type { Tour, TourStop, TourBonus };
export type { Night, Encounter };
export type { Track, DecorSet } from './chapters';

export const ECONOMY = {
  win: { coins: 125, xp: 60 },
  loss: { coins: 75, xp: 40 },
  academyFirst: { coins: 50, xp: 25 },
  cupFirstBonus: 180,
  /** a self-inflicted early loss pays only after this much participation */
  cutoffTurns: 2,
  cutoffStrokes: 4,
} as const;

export type VenueId = string;

export interface Venue {
  id: VenueId;
  name: string;
  xp: number;
  blurb: string;
  opens: string;
  art: string;
  rivals: string[];
  cup: string | null;
  accent?: string;
  /** decor set earned by completing this venue's ledger */
  decor?: string;
}

const LEGACY_VENUES: Venue[] = [
  {
    id: 'neighborhood',
    name: 'Neighborhood',
    xp: 0,
    blurb: 'The corner bar where everyone learned. Friendly tables, honest rails.',
    opens: 'Quick Rack, the straight-shot lessons, Mia and Jay, and the Wall Sign project.',
    art: 'venue_neighborhood',
    rivals: ['mia', 'jay'],
    cup: null,
  },
  {
    id: 'rooftop',
    name: 'Rooftop',
    xp: 160,
    blurb: 'String lights over the skyline. The players here leave you nothing.',
    opens: 'Noor the safety player, position and bank lessons, and the Rooftop Brass set.',
    art: 'venue_rooftop',
    rivals: ['noor'],
    cup: null,
  },
  {
    id: 'harbor',
    name: 'Harbor',
    xp: 420,
    blurb: 'Salt air, long tables and sharp bankers on the boardwalk.',
    opens: 'Dex and Ines, advanced lessons and the Harbor Cup.',
    art: 'venue_harbor',
    rivals: ['dex', 'ines'],
    cup: 'harbor-cup',
  },
  {
    id: 'championship',
    name: 'Championship',
    xp: 900,
    blurb: 'One spotlit table and the best players in the city.',
    opens: 'Vale and Rook, the Championship Invitational and the expanded trophy wall.',
    art: 'venue_championship',
    rivals: ['vale', 'rook'],
    cup: 'championship-cup',
  },
];

export interface Rival {
  id: string;
  name: string;
  venue: VenueId;
  style: string;
  tag: string;
  portrait: string;
  color: string;
  ai: AiProfile;
  /** one or two tendencies shown on the rival card */
  traits?: string[];
  /** signature cue earned by the first eligible win over this rival */
  reward?: string;
  /** stable skill tags shared with Rival Files (V8 cast) */
  tags?: string[];
  /** V11: met only in an After Hours encounter; in no venue's career list, Rival Files or Ranked */
  encounterOnly?: boolean;
}

const LEGACY_RIVALS: Rival[] = [
  {
    id: 'mia',
    name: 'Mia',
    venue: 'neighborhood',
    tag: 'Steady',
    style: 'Plays simple position and leaves you conservative tables.',
    portrait: 'rival_mia',
    color: '#d94fbf',
    ai: { aim: 0.34, psig: 0.08, brk: 1.2, look: 3, pos: 0.5, safe: 0.1, sTry: 4, bank: 0.3, spin: false, power: 0.95 },
  },
  {
    id: 'jay',
    name: 'Jay',
    venue: 'neighborhood',
    tag: 'Gambler',
    style: 'Loves a bank shot and hits a little hard. Misses leave chances.',
    portrait: 'rival_jay',
    color: '#ff9f43',
    ai: { aim: 0.36, psig: 0.12, brk: 1.0, look: 3, pos: 0.25, safe: 0.04, sTry: 2, bank: 1.4, spin: false, power: 1.15 },
  },
  {
    id: 'noor',
    name: 'Noor',
    venue: 'rooftop',
    tag: 'Defender',
    style: 'Plays safe whenever a pot is doubtful. Hides the cue ball well.',
    portrait: 'rival_noor',
    color: '#7f8cff',
    ai: { aim: 0.22, psig: 0.06, brk: 0.9, look: 5, pos: 0.65, safe: 0.2, sTry: 10, bank: 0.6, spin: true, power: 0.95 },
  },
  {
    id: 'dex',
    name: 'Dex',
    venue: 'harbor',
    tag: 'Banker',
    style: 'Reads every rail on the table. Expect banks from anywhere.',
    portrait: 'rival_dex',
    color: '#49e4d2',
    ai: { aim: 0.19, psig: 0.06, brk: 0.8, look: 5, pos: 0.65, safe: 0.18, sTry: 6, bank: 1.6, spin: true, power: 1 },
  },
  {
    id: 'ines',
    name: 'Ines',
    venue: 'harbor',
    tag: 'Tactician',
    style: 'Patient safety play and tidy position. Punishes loose leaves.',
    portrait: 'rival_ines',
    color: '#5fd38d',
    ai: { aim: 0.17, psig: 0.05, brk: 0.8, look: 6, pos: 0.75, safe: 0.38, sTry: 12, bank: 0.8, spin: true, power: 0.95 },
  },
  {
    id: 'vale',
    name: 'Vale',
    venue: 'championship',
    tag: 'Shotmaker',
    style: 'Smooth stroke, long runs, rarely leaves a second chance.',
    portrait: 'rival_vale',
    color: '#ffc45f',
    ai: { aim: 0.12, psig: 0.04, brk: 0.6, look: 7, pos: 0.85, safe: 0.25, sTry: 10, bank: 1, spin: true, power: 1 },
  },
  {
    id: 'rook',
    name: 'Rook',
    venue: 'championship',
    tag: 'Champion',
    style: 'The city champion. Complete game, cold safeties.',
    portrait: 'rival_rook',
    color: '#c9c3ff',
    ai: { aim: 0.09, psig: 0.035, brk: 0.5, look: 8, pos: 0.95, safe: 0.3, sTry: 12, bank: 1.1, spin: true, power: 1 },
  },
];

/** ordered by XP gate: v3 venues slot into the ladder without moving any original gate */
export const VENUES: Venue[] = [...LEGACY_VENUES, ...CHAPTER_VENUES, ...V3_VENUES, ...V8_VENUES, ...V10_VENUES, ...V12_VENUES].sort((a, b) => a.xp - b.xp);
export const RIVALS: Rival[] = [...LEGACY_RIVALS, ...CHAPTER_RIVALS, ...V3_RIVALS, ...V8_RIVALS, ...V10_RIVALS, ...V11_RIVALS, ...V12_RIVALS];

export function rival(id: string): Rival {
  return RIVALS.find((r) => r.id === id) ?? RIVALS[0];
}
export function venue(id: string): Venue {
  return VENUES.find((v) => v.id === id) ?? VENUES[0];
}

// ---------- Academy ----------

export type Wall = 'top' | 'bottom' | 'left' | 'right';
export type LessonGoal =
  | { kind: 'pot'; ball: number; pocket: number; avoid?: Zone }
  | { kind: 'pot-zone'; ball: number; pocket: number; zone: Zone; cueRail?: boolean }
  | { kind: 'bank'; ball: number; pocket: number; zone?: Zone }
  | { kind: 'safety'; ball: number; zone: Zone; hideFrom?: number }
  | { kind: 'kick'; ball: number; wall?: Wall; zone?: Zone; rails?: number }
  | { kind: 'combo'; first: number; ball: number; pocket: number }
  | { kind: 'route'; ball: number; pocket: number; rails: number; zone: Zone }
  | { kind: 'call8'; pocket?: number }
  | { kind: 'pattern'; ball: number }
  /** pot the ball, the cue ball contacts the cluster and the open ball ends clear of its neighbours */
  | { kind: 'breakout'; ball: number; pocket: number; cluster: number[]; open: number }
  /** pot these balls on consecutive shots (any pocket), optionally then call and pot the 8; optional final leave */
  | { kind: 'sequence'; balls: number[]; eight?: boolean; zone?: Zone }
  /** sandbox shot with no objective (Turning Point retries): any legal stroke settles */
  | { kind: 'free' };

export interface Zone {
  x: number;
  y: number;
  r: number;
}

export interface Lesson {
  id: string;
  name: string;
  skill: string;
  venue: VenueId;
  goal: LessonGoal;
  text: string;
  hint: string;
  balls: [number, number, number][];
  /** practice drills tie into the matching Practice setup */
  grantsPart?: string;
  /** Academy grouping: cue skills, position, defense, patterns */
  cat?: 'cue' | 'position' | 'defense' | 'patterns';
  /** optional expert restriction on the aim guide */
  guideMax?: 'full' | 'short' | 'pro';
  /** the cue ball starts in hand (kitchen = behind the head string) */
  place?: 'kitchen' | 'anywhere';
  /** verified solution: one stroke per required shot */
  witness?: { ang: number; pow: number; a: number; b: number; place?: [number, number]; call?: number }[];
  /** touch-friendly or a clear precision label */
  precision?: 'relaxed' | 'precise';
}

/** Put a cue ball `dist` behind object ball (ox,oy) on the line to pocket p (straight-in setups). */
function lineUp(ox: number, oy: number, p: number, dist: number, offset = 0): [number, number] {
  const P = POCKETS[p];
  const dx = P.ax - ox;
  const dy = P.ay - oy;
  const d = Math.hypot(dx, dy);
  const ux = dx / d;
  const uy = dy / d;
  return [ox - ux * dist - uy * offset, oy - uy * dist + ux * offset];
}

const L1cue = lineUp(700, 320, 5, 190);
const L3cue = lineUp(640, 300, 5, 170);
const L4cue = lineUp(300, 320, 3, 170);

const LEGACY_LESSONS: Lesson[] = [
  {
    id: 'straight-in',
    name: 'Straight In',
    skill: 'Aim and power',
    venue: 'neighborhood',
    goal: { kind: 'pot', ball: 1, pocket: 5 },
    text: 'Pot the 1 ball in the marked corner.',
    hint: 'Drag on the table to aim through the 1. Pull the power strip down about a third and let go.',
    balls: [
      [0, L1cue[0], L1cue[1]],
      [1, 700, 320],
      [9, 380, 90],
      [8, 250, 360],
    ],
  },
  {
    id: 'the-cut',
    name: 'The Cut',
    skill: 'Cut angles',
    venue: 'neighborhood',
    goal: { kind: 'pot', ball: 2, pocket: 1 },
    text: 'Cut the 2 into the top side pocket.',
    hint: 'Aim the ghost ball, not the object ball. The guide shows where the 2 will travel.',
    balls: [
      [0, 300, 300],
      [2, 440, 110],
      [12, 640, 260],
    ],
  },
  {
    id: 'draw-back',
    name: 'Draw Back',
    skill: 'Position play',
    venue: 'rooftop',
    goal: { kind: 'pot-zone', ball: 3, pocket: 5, zone: { x: 0, y: 0, r: 70 } },
    text: 'Pot the 3 and draw the cue ball back into the ring.',
    hint: 'Set spin low on the cue ball for draw. A medium stroke brings it back.',
    balls: [
      [0, L3cue[0], L3cue[1]],
      [3, 640, 300],
      [11, 300, 80],
    ],
  },
  {
    id: 'follow-through',
    name: 'Follow Through',
    skill: 'Position play',
    venue: 'rooftop',
    goal: { kind: 'pot-zone', ball: 4, pocket: 3, zone: { x: 150, y: 360, r: 75 } },
    text: 'Pot the 4 and roll the cue ball on into the ring.',
    hint: 'Set spin high for follow. The cue ball keeps rolling after contact.',
    balls: [
      [0, L4cue[0], L4cue[1]],
      [4, 300, 320],
      [14, 700, 120],
    ],
  },
  {
    id: 'one-rail-bank',
    name: 'Bank Shot',
    skill: 'Banks',
    venue: 'rooftop',
    goal: { kind: 'bank', ball: 5, pocket: 4 },
    text: 'Bank the 5 off the top rail into the bottom side pocket.',
    hint: 'Angle in equals angle out. Aim the 5 at the mirror image of the pocket.',
    grantsPart: 'brass-chalk',
    balls: [
      [0, 360, 330],
      [5, 420, 110],
      [8, 700, 330],
    ],
  },
  {
    id: 'safety-leave',
    name: 'Safety Leave',
    skill: 'Safeties',
    venue: 'harbor',
    goal: { kind: 'safety', ball: 6, zone: { x: 760, y: 80, r: 70 } },
    text: 'Touch the 6 first, pot nothing, and leave the cue ball in the ring behind the blockers.',
    hint: 'Soft and thin. You only need a cushion after contact, not a pot.',
    balls: [
      [0, 420, 220],
      [6, 620, 150],
      [10, 700, 120],
      [13, 690, 160],
      [8, 300, 380],
    ],
  },
  {
    id: 'kick-around',
    name: 'Kick Around',
    skill: 'Kicks',
    venue: 'harbor',
    goal: { kind: 'kick', ball: 7 },
    text: 'The 7 is hidden. Go off a rail first and contact the 7 cleanly.',
    hint: 'Pick a rail, find the mirror image of the 7 and aim there.',
    balls: [
      [0, 200, 220],
      [7, 640, 220],
      [9, 420, 205],
      [10, 420, 235],
      [11, 450, 190],
      [12, 450, 250],
    ],
  },
  {
    id: 'combination',
    name: 'Combination',
    skill: 'Combos',
    venue: 'championship',
    goal: { kind: 'combo', first: 1, ball: 9, pocket: 2 },
    text: 'Hit the 1 first and drive it into the 9 to pot the 9 in the top-right corner.',
    hint: 'Line the two balls up with the pocket, then pot the first ball into the second.',
    balls: [
      [0, 420, 330],
      [1, 680, 135],
      [9, 760, 70],
      [8, 300, 120],
    ],
  },
];
// draw-back ring sits behind the cue ball's start
(LEGACY_LESSONS[2].goal as { zone: Zone }).zone = { x: L3cue[0] - 60, y: L3cue[1] - 40, r: 75 };

const LEGACY_CATS: Record<string, Lesson['cat']> = {
  'straight-in': 'cue',
  'the-cut': 'cue',
  'draw-back': 'position',
  'follow-through': 'position',
  'one-rail-bank': 'cue',
  'safety-leave': 'defense',
  'kick-around': 'defense',
  combination: 'cue',
};
for (const l of LEGACY_LESSONS) l.cat = LEGACY_CATS[l.id];
export const LESSONS: Lesson[] = [...LEGACY_LESSONS, ...CHAPTER_LESSONS, ...V3_LESSONS, ...V8_LESSONS, ...V10_LESSONS, ...V12_LESSONS];
// verified solutions written by scripts/solve-drills.ts
for (const l of LESSONS) {
  const w = (WITNESSES as unknown as Record<string, { witness: Lesson['witness']; precision: Lesson['precision'] }>)[l.id];
  if (w) {
    l.witness = w.witness;
    l.precision = w.precision;
  }
}

/** the ball a drill wants contacted first on its opening shot */
export function lessonTarget(l: Lesson, step = 0): number {
  const g = l.goal;
  if (g.kind === 'combo') return g.first;
  if (g.kind === 'call8') return 8;
  if (g.kind === 'pattern') return step === 0 ? g.ball : 8;
  if (g.kind === 'sequence') return step < g.balls.length ? g.balls[step] : 8;
  if (g.kind === 'free') return -1;
  return g.ball;
}
/** shots a drill needs */
export function lessonSteps(l: Lesson): number {
  const g = l.goal;
  if (g.kind === 'pattern') return 2;
  if (g.kind === 'sequence') return g.balls.length + (g.eight ? 1 : 0);
  return 1;
}
/** the shot needs a called pocket for the 8 */
export function lessonOn8(l: Lesson, step: number): boolean {
  return lessonTarget(l, step) === 8;
}

export function lesson(id: string): Lesson | undefined {
  return LESSONS.find((l) => l.id === id);
}

// ---------- Items ----------

export type Slot = 'cue' | 'felt' | 'ferrule' | 'chalk' | 'rail' | 'sign' | 'shelf' | 'prop' | 'trim' | 'emblem' | 'frame' | 'balls';

export interface Item {
  id: string;
  name: string;
  slot: Slot;
  /** coins; 0 = default/free, -1 = earned only */
  price: number;
  venue: VenueId;
  set?: string;
  desc: string;
  colors?: Record<string, string>;
  /** cue inlay pattern, ball-set finish or felt weave, drawn in code */
  pattern?: string;
  /** cue material family (maple, ash, birch, cedar, teak, walnut, ebony, lacquer, metal, stone, glass; V10: burl, zebra, koa, carbon) */
  mat?: string;
  /** cue grip (nylon, linen, leather, woven, rope, velvet; V10: wrapless = butt material runs through, stacked = leather rings) */
  grip?: string;

  // ---- V10 cue generator params (audit-content 3.4). All optional: absent = the V9 render. ----
  /** cue shaft: 'maple' (default, cream), 'carbon' (#18181c with a 45° weave and an accent band at the joint), 'stained' (uses colors.shaft as given, dark allowed) */
  shaft?: 'maple' | 'carbon' | 'stained';
  /** spliced points from the joint collar back into the forearm: 0 (default), 4 or 6. Fill = colors.accent, veneer = colors.accent2 */
  points?: 0 | 4 | 6;
  /** joint collar fill: 'steel' (default, the metal gradient), 'brass', 'ivory', 'black' */
  joint?: 'steel' | 'brass' | 'ivory' | 'black';
  /** butt sleeve: 'plain' (default), 'checker' (accent/butt checker), 'stack' (stacked leather rings) */
  sleeve?: 'plain' | 'checker' | 'stack';

  // ---- V10 ball set params (audit-content 3.6). `pattern` is the finish; colors.spot = cue-ball mark colour (default #d62834). ----
  /** cue-ball marking: 'measle' (default), 'dot' (one red spot on each pole), 'ring' (thin equator ring in colors.spot) */
  cueBall?: 'measle' | 'dot' | 'ring';
  /** number font: 'sans' (default, DM Sans 900) or 'condensed' (Barlow Condensed 800). Never decorative or serif. */
  numerals?: 'sans' | 'condensed';

  // ---- V10 trim params (audit-content 3.6). Felt weave stays in `pattern` (V10 adds 'baize', 'tweed', 'speed'). ----
  /** rail sight shape: 'diamond' (default), 'dot', 'bar', 'star' */
  sight?: 'diamond' | 'dot' | 'bar' | 'star';
  /** corner/pocket cap shape: 'round' (default), 'square', 'none' */
  cap?: 'round' | 'square' | 'none';

  /** art file for room props */
  art?: string;
  /** earned (not bought): rival win, technique track gold, venue ledger, or (V10) a level reward (id = level number) */
  /** V11: shelf tier for earned items (price -1); priced items derive it from the price */
  tier?: 'common' | 'rare' | 'epic' | 'legend';
  earn?: { kind: 'rival' | 'track' | 'ledger' | 'cup' | 'night' | 'rivals' | 'drills' | 'streak' | 'rank' | 'milestone' | 'tour' | 'level' | 'v11'; id: string; text: string };
}

const LEGACY_ITEMS: Item[] = [
  { id: 'cue-house', name: 'House Maple', slot: 'cue', price: 0, venue: 'neighborhood', desc: 'The trusty bar cue.', colors: { butt: '#5a3420', wrap: '#2a1810', shaft: '#e9c98f', accent: '#c48a4a' } },
  { id: 'cue-club-colors', name: 'Club Colors', slot: 'cue', price: 200, venue: 'neighborhood', desc: 'Plum and turquoise club finish.', colors: { butt: '#4f3b72', wrap: '#171127', shaft: '#f0d9a8', accent: '#49e4d2' } },
  { id: 'cue-dusk-stripe', name: 'Dusk Stripe', slot: 'cue', price: 350, venue: 'rooftop', desc: 'Sunset gradient with amber bands.', colors: { butt: '#c2457a', wrap: '#2e214b', shaft: '#f4dcb0', accent: '#ffc45f' } },
  { id: 'cue-harbor-teal', name: 'Harbor Teal', slot: 'cue', price: 450, venue: 'harbor', desc: 'Sea-glass teal with brass rings.', colors: { butt: '#137d73', wrap: '#0b2e2b', shaft: '#eed6a6', accent: '#d9b36a' } },
  { id: 'cue-midnight', name: 'Midnight Ebony', slot: 'cue', price: 600, venue: 'harbor', desc: 'Black ebony with silver inlay.', colors: { butt: '#14121c', wrap: '#2d2a3a', shaft: '#e8d3a8', accent: '#c9c3ff' } },
  { id: 'cue-crown', name: 'Championship Gold', slot: 'cue', price: 800, venue: 'championship', desc: 'Gold leaf crown finish.', colors: { butt: '#7a5410', wrap: '#2b1d05', shaft: '#f6e2b5', accent: '#ffd76a' } },
  { id: 'felt-teal', name: 'Classic Teal', slot: 'felt', price: 0, venue: 'neighborhood', desc: 'The house cloth.', colors: { felt: '#137d73', dark: '#0d5c55' } },
  { id: 'felt-plum', name: 'Dusk Plum', slot: 'felt', price: 250, venue: 'neighborhood', desc: 'Deep plum cloth. All balls stay readable.', colors: { felt: '#5a3d7a', dark: '#3f2a58' } },
  { id: 'felt-midnight', name: 'Harbor Night', slot: 'felt', price: 350, venue: 'harbor', desc: 'Midnight blue tournament cloth.', colors: { felt: '#1f4f8a', dark: '#163a66' } },
  { id: 'brass-ferrule', name: 'Brass Ferrule', slot: 'ferrule', price: 240, venue: 'rooftop', set: 'rooftop-brass', desc: 'A polished brass ferrule for any cue.' },
  { id: 'brass-chalk', name: 'Brass Chalk', slot: 'chalk', price: -1, venue: 'rooftop', set: 'rooftop-brass', desc: 'Earned by clearing the Bank Shot lesson.' },
  { id: 'brass-rail', name: 'Brass Rail Trim', slot: 'rail', price: -1, venue: 'rooftop', set: 'rooftop-brass', desc: 'Earned with three eligible racks while the set is pinned.' },
  { id: 'wall-sign', name: 'Wall Sign', slot: 'sign', price: -1, venue: 'neighborhood', desc: 'Your club sign. Earned with two eligible racks while pinned.' },
  { id: 'trophy-shelf', name: 'Trophy Shelf', slot: 'shelf', price: 300, venue: 'neighborhood', desc: 'Shows your trophies and badges in the club.' },
];

/** Daily Table: the seven-day streak cue */
const DAILY_ITEMS: Item[] = [
  { id: 'cue-hot-streak', name: 'Hot Streak', slot: 'cue', price: -1, venue: 'neighborhood', desc: 'Only for players who come back seven days running.', pattern: 'wave', colors: { butt: '#2a0d12', wrap: '#120406', shaft: '#f6e2b8', accent: '#ff5a2a', accent2: '#ffc45f' }, earn: { kind: 'streak', id: '7', text: 'Reach a seven-day Daily Table streak' } },
];
/** Ranked Rivals: first-promotion tier rewards and the permanent Ranked Milestones track */
const RANKED_ITEMS: Item[] = [
  { id: 'emblem-bronze', name: 'Chalk Emblem', slot: 'emblem', price: -1, venue: 'neighborhood', desc: 'Player-card emblem for placing in Ranked: the Chalk reward.', colors: { a: '#d08a4e', b: '#6b3a1c', c: '#ffd3a8' }, pattern: 'shield', earn: { kind: 'rank', id: 'chalk', text: 'Finish Ranked placement' } },
  { id: 'frame-brushed-silver', name: 'Brushed Silver', slot: 'frame', price: -1, venue: 'neighborhood', desc: 'Player-card frame for reaching Hustler in Ranked.', colors: { a: '#e3e9f0', b: '#8a96a6', c: '#ffffff' }, pattern: 'brushed', earn: { kind: 'rank', id: 'hustler', text: 'Reach Hustler in Ranked' } },
  { id: 'cue-gold-standard', name: 'Gold Standard', slot: 'cue', price: -1, venue: 'neighborhood', desc: 'Ranked Shark reward: gold leaf over black lacquer.', pattern: 'crown', colors: { butt: '#14110c', wrap: '#2a2214', shaft: '#f4e4bc', accent: '#ffcf5a', accent2: '#fff1b8' }, earn: { kind: 'rank', id: 'shark', text: 'Reach Shark in Ranked' } },
  { id: 'trim-midnight-alloy', name: 'Midnight Alloy', slot: 'trim', price: -1, venue: 'neighborhood', desc: 'Ranked Phantom reward: dark alloy rail with platinum caps.', colors: { wood: '#1a1f2e', wood2: '#0a0d16', metal: '#d8e6f0', dia: '#8fe3d0' }, earn: { kind: 'rank', id: 'phantom', text: 'Reach Phantom in Ranked' } },
  { id: 'cue-diamond-inlay', name: 'Diamond Inlay', slot: 'cue', price: -1, venue: 'neighborhood', desc: 'Ranked Phantom reward: ice-blue lacquer with diamond inlays.', pattern: 'diamond', colors: { butt: '#0d1f33', wrap: '#081220', shaft: '#f4e6c4', accent: '#9fd0ff', accent2: '#ffffff' }, earn: { kind: 'rank', id: 'phantom', text: 'Reach Phantom in Ranked' } },
  { id: 'emblem-master-crest', name: 'Legend Crest', slot: 'emblem', price: -1, venue: 'neighborhood', desc: 'The Ranked Legend crest. Comes with a Club display trophy.', colors: { a: '#e7b6ff', b: '#4a1f6b', c: '#ffd76a' }, pattern: 'crest', earn: { kind: 'rank', id: 'legend', text: 'Reach Legend in Ranked' } },
  { id: 'emblem-chalkline', name: 'Chalkline', slot: 'emblem', price: -1, venue: 'neighborhood', desc: 'Ranked Milestones: 5 steps.', colors: { a: '#49e4d2', b: '#1a4b5a', c: '#e9fffb' }, pattern: 'chalk', earn: { kind: 'milestone', id: '5', text: 'Reach 5 Ranked Milestone steps' } },
  { id: 'frame-dusk-circuit', name: 'Dusk Circuit', slot: 'frame', price: -1, venue: 'neighborhood', desc: 'Ranked Milestones: 15 steps.', colors: { a: '#ff8ac2', b: '#4b2a7a', c: '#ffc45f' }, pattern: 'circuit', earn: { kind: 'milestone', id: '15', text: 'Reach 15 Ranked Milestone steps' } },
  { id: 'cue-night-shift', name: 'Night Shift', slot: 'cue', price: -1, venue: 'neighborhood', desc: 'Ranked Milestones: 35 steps.', pattern: 'circuit', colors: { butt: '#1c1430', wrap: '#0c0818', shaft: '#f2dfb4', accent: '#b68cff', accent2: '#49e4d2' }, earn: { kind: 'milestone', id: '35', text: 'Reach 35 Ranked Milestone steps' } },
  { id: 'trim-copper-crown', name: 'Copper Crown', slot: 'trim', price: -1, venue: 'neighborhood', desc: 'Ranked Milestones: 65 steps.', colors: { wood: '#3a1f14', wood2: '#1c0e08', metal: '#e8925a', dia: '#ffd76a' }, earn: { kind: 'milestone', id: '65', text: 'Reach 65 Ranked Milestone steps' } },
];
export const ITEMS: Item[] = [...LEGACY_ITEMS, ...CHAPTER_ITEMS, ...V3_CUES, ...V3_TRIMS, ...DAILY_ITEMS, ...RANKED_ITEMS, ...V8_ITEMS, ...V10_ITEMS, ...V11_ITEMS, ...V12_VENUE_ITEMS, ...V12_ITEMS, ...V12_RANKED_ITEMS, ...V20_RANKED_ITEMS, ...V13_ITEMS, ...V13_SHOP_ITEMS, ...V17_ITEMS, ...V20_ITEMS];
const ITEM_MAP = new Map(ITEMS.map((i) => [i.id, i]));
// V10 legacy remaster: looks only (material, grip, weave, part colors); IDs, prices and routes are untouched
for (const [id, look] of Object.entries(V10_REMASTER)) {
  const it = ITEM_MAP.get(id);
  if (!it) continue;
  const { colors, ...rest } = look;
  Object.assign(it, rest);
  if (colors) it.colors = { ...(it.colors ?? {}), ...colors };
}
// V17 prices: every coin item authored before V17 is raised once, in place, by the tier-scaled rule in prices.ts
// (earned items and free defaults are untouched; V17 items are authored on the new scale). Goals below read the new prices.
for (const it of ITEMS) {
  if (it.price <= 0 || LEGACY_PRICE.has(it.id) || PRICE_FINAL(it.id)) continue;
  LEGACY_PRICE.set(it.id, it.price);
  it.price = PRICE_EXEMPT(it.id) ? raiseAll(it.price) : raisePrice(it.price);
}

/** V20 Cue Studio: forged player designs (ids cs-1..cs-8) resolve through item() without joining ITEMS */
const CUSTOM_ITEMS = new Map<string, Item>();
export function setCustomItems(list: readonly Item[]): void {
  CUSTOM_ITEMS.clear();
  for (const it of list) CUSTOM_ITEMS.set(it.id, it);
}

export function item(id: string): Item | undefined {
  return ITEM_MAP.get(id) ?? CUSTOM_ITEMS.get(id);
}

/** cue tip color in the match: the equipped chalk wins, then the cue's own colors.tip, then the house blue */
export function tipColor(cueId: string | null | undefined, chalkId: string | null | undefined): string {
  return (chalkId ? ITEM_MAP.get(chalkId)?.colors?.tip : undefined) ?? (cueId ? item(cueId)?.colors?.tip : undefined) ?? '#3f78c8';
}
/** ferrule color in the match: the equipped ferrule wins, then the cue's own colors.ferrule, then ivory */
export function ferruleColor(cueId: string | null | undefined, ferruleId: string | null | undefined): string {
  return (ferruleId ? ITEM_MAP.get(ferruleId)?.colors?.ferrule : undefined) ?? (cueId ? item(cueId)?.colors?.ferrule : undefined) ?? '#f4efe4';
}

/** V10: the house chalk and ivory ferrule are owned by every save (equipping them is optional) */
export const DEFAULT_OWNED = ['cue-house', 'felt-teal', 'trim-classic', 'balls-classic', 'chalk-classic-blue', 'ferrule-ivory'];
export const DEFAULT_EQUIPPED: Record<Slot, string | null> = {
  cue: 'cue-house',
  felt: 'felt-teal',
  ferrule: null,
  chalk: null,
  rail: null,
  sign: null,
  shelf: null,
  prop: null,
  trim: 'trim-classic',
  emblem: null,
  frame: null,
  balls: 'balls-classic',
};

// ---------- Goals (one can be pinned) ----------

export type GoalKind = 'racks' | 'coins' | 'set' | 'badge' | 'ledger' | 'track' | 'tour';
export interface Goal {
  id: string;
  name: string;
  kind: GoalKind;
  need: number;
  venue: VenueId;
  reward: string;
  desc: string;
}

const LEGACY_GOALS: Goal[] = [
  { id: 'wall-sign', name: 'Wall Sign', kind: 'racks', need: 2, venue: 'neighborhood', reward: 'wall-sign', desc: 'Complete two eligible racks while pinned. Wins or losses both count.' },
  { id: 'club-colors', name: 'Club Colors Cue', kind: 'coins', need: ITEM_MAP.get('cue-club-colors')!.price, venue: 'neighborhood', reward: 'cue-club-colors', desc: `Save ${ITEM_MAP.get('cue-club-colors')!.price} coins, then buy and equip it in the Club.` },
  { id: 'trophy-shelf', name: 'Trophy Shelf', kind: 'coins', need: ITEM_MAP.get('trophy-shelf')!.price, venue: 'neighborhood', reward: 'trophy-shelf', desc: `Save ${ITEM_MAP.get('trophy-shelf')!.price} coins for a shelf that shows trophies and badges.` },
  { id: 'rooftop-brass', name: 'Rooftop Brass', kind: 'set', need: 3, venue: 'rooftop', reward: 'brass-rail', desc: `Ferrule: ${ITEM_MAP.get('brass-ferrule')!.price} coins. Chalk: clear Bank Shot. Rail: three eligible racks while pinned.` },
  { id: 'bank-mastery', name: 'Bank Mastery', kind: 'badge', need: 2, venue: 'neighborhood', reward: 'badge-bank-bronze', desc: 'Call a bank and pot it legally in Career, Quick Rack or Cup play.' },
];

export const GOALS: Goal[] = [
  ...LEGACY_GOALS,
  ...TRACKS.filter((t) => t.id !== 'banks').map((t): Goal => ({ id: `track-${t.id}`, name: t.name, kind: 'track', need: t.tiers[2], venue: 'neighborhood', reward: t.cue, desc: t.desc })),
  ...[...LEGACY_VENUES, ...CHAPTER_VENUES].map((v): Goal => ({ id: `ledger-${v.id}`, name: `Complete ${v.name}`, kind: 'ledger', need: 0, venue: v.id, reward: v.decor ?? '', desc: 'Beat each rival once, win the venue cup and clear its drills.' })),
  // V8: venue ledgers (trim reward), Tours (Gold patch) and any coin item on the World Tour shelves
  ...V8_VENUES.map((v): Goal => ({ id: `ledger-${v.id}`, name: `Complete ${v.name}`, kind: 'ledger', need: 0, venue: v.id, reward: V8_ITEMS.find((i) => i.slot === 'trim' && i.venue === v.id)?.id ?? '', desc: 'Beat each rival once, win the venue cup and clear both drills.' })),
  ...TOURS.map((t): Goal => ({ id: `tour-${t.id}`, name: t.name, kind: 'tour', need: TOUR_PATCH_TIERS.gold, venue: t.opensWith[1], reward: `emblem-tour-${t.id}-gold`, desc: 'Score at all three stops. Bests add up: 3 points per stop at most.' })),
  ...V8_ITEMS.filter((i) => i.price > 0).map((i): Goal => ({ id: `item-${i.id}`, name: i.name, kind: 'coins', need: i.price, venue: i.venue, reward: i.id, desc: `Save ${i.price} coins, then buy it in the Club.` })),
  // V10: venue ledgers and every new coin item (the three new Tours are in TOURS above)
  ...V10_VENUES.map((v): Goal => ({ id: `ledger-${v.id}`, name: `Complete ${v.name}`, kind: 'ledger', need: 0, venue: v.id, reward: V10_ITEMS.find((i) => i.slot === 'trim' && i.venue === v.id && i.earn?.kind === 'ledger')?.id ?? '', desc: 'Beat each rival once, win the venue cup and clear both drills.' })),
  ...V10_ITEMS.filter((i) => i.price > 0).map((i): Goal => ({ id: `item-${i.id}`, name: i.name, kind: 'coins', need: i.price, venue: i.venue, reward: i.id, desc: `Save ${i.price} coins, then buy it in the Club.` })),
  // V12: venue ledgers and every new coin item (the two new Tours are in TOURS above)
  ...V12_VENUES.map((v): Goal => ({ id: `ledger-${v.id}`, name: `Complete ${v.name}`, kind: 'ledger', need: 0, venue: v.id, reward: V12_VENUE_ITEMS.find((i) => i.slot === 'trim' && i.venue === v.id && i.earn?.kind === 'ledger')?.id ?? '', desc: 'Beat each rival once, win the venue cup and clear both drills.' })),
  ...V12_VENUE_ITEMS.filter((i) => i.price > 0).map((i): Goal => ({ id: `item-${i.id}`, name: i.name, kind: 'coins', need: i.price, venue: i.venue, reward: i.id, desc: `Save ${i.price} coins, then buy it in the Club.` })),
];

export function goal(id: string): Goal | undefined {
  return GOALS.find((g) => g.id === id);
}

export const BRASS_RAIL_RACKS = 3;

export interface Badge {
  id: string;
  name: string;
  need: number;
  next: string | null;
  desc: string;
}
export const BANK_BADGES: Badge[] = [
  { id: 'badge-bank-bronze', name: 'Bronze Bank', need: 2, next: 'badge-bank-silver', desc: 'Two legal called-bank pots.' },
  { id: 'badge-bank-silver', name: 'Silver Bank', need: 5, next: 'badge-bank-gold', desc: 'Five legal called-bank pots.' },
  { id: 'badge-bank-gold', name: 'Gold Bank', need: 10, next: null, desc: 'Ten legal called-bank pots.' },
];

// ---------- Cups ----------

export interface CupStage {
  rival: string;
  /** rack wins needed to take this stage (first to N) */
  wins: number;
}
export interface Cup {
  id: string;
  name: string;
  venue: VenueId;
  stages: CupStage[];
  guideMax: 'full' | 'short' | 'pro';
  clock: number;
  winnerBreaks: boolean;
  trophy: string;
  trophyName: string;
  conditions: string;
  /** cue finish granted with the first title */
  reward?: string;
}

const LEGACY_CUPS: Cup[] = [
  {
    id: 'harbor-cup',
    name: 'Harbor Cup',
    venue: 'harbor',
    stages: [{ rival: 'ines', wins: 2 }],
    trophyName: 'Harbor Cup',
    guideMax: 'full',
    clock: 0,
    winnerBreaks: false,
    trophy: 'trophy-harbor-cup',
    conditions: 'Best of three racks against Ines. Alternating break. Any guide, no shot clock.',
  },
  {
    id: 'championship-cup',
    name: 'Championship Invitational',
    venue: 'championship',
    stages: [{ rival: 'rook', wins: 2 }],
    trophyName: 'Championship Trophy',
    guideMax: 'short',
    clock: 45,
    winnerBreaks: false,
    trophy: 'trophy-championship-cup',
    conditions: 'Best of three racks against Rook. Alternating break. Short guide at most and a 45 second shot clock.',
  },
];
export const CUPS: Cup[] = [...LEGACY_CUPS, ...CHAPTER_CUPS, ...V3_CUPS, ...V8_CUPS, ...V10_CUPS, ...V12_CUPS];

/** the rival faced at a cup stage */
export function cupRival(c: Cup, stage: number): string {
  return c.stages[Math.min(stage, c.stages.length - 1)].rival;
}

export function cup(id: string): Cup | undefined {
  return CUPS.find((c) => c.id === id);
}

// ---------- Club Nights ----------
export function night(id: string): Night | undefined {
  return NIGHTS.find((n) => n.id === id);
}
const NIGHT_LESSONS = new Map<string, Lesson>();
/** an encounter as a lesson-shaped scenario for the shared judge, controller and solver */
export function encounterLesson(n: Night, i: number): Lesson {
  const e: Encounter = n.encounters[i];
  let l = NIGHT_LESSONS.get(e.id);
  if (!l) {
    const w = (WITNESSES as unknown as Record<string, { witness: Lesson['witness']; precision: Lesson['precision'] }>)[e.id];
    l = { id: e.id, name: `${n.name} ${i + 1}`, skill: n.name, venue: 'neighborhood', goal: e.goal, text: e.text, hint: n.theme, balls: e.balls, guideMax: n.guideMax, witness: w?.witness ?? e.witness, precision: w?.precision };
    NIGHT_LESSONS.set(e.id, l);
  }
  return l;
}
export function encounterById(id: string): { night: Night; index: number; lesson: Lesson } | null {
  for (const n of NIGHTS) {
    const i = n.encounters.findIndex((e) => e.id === id);
    if (i >= 0) return { night: n, index: i, lesson: encounterLesson(n, i) };
  }
  return null;
}

export const CANONICAL = { W: PHY.W, H: PHY.H };

export function tour(id: string): Tour | undefined {
  return TOURS.find((t) => t.id === id);
}
