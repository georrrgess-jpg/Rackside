/**
 * V11 "After Hours" content: Leave Lines layouts, Midnight Board cards, Velvet's Comeback Racks and the
 * After Hours collection. Types are the shared interface (docs/V11_RUNBOOK.md). Table units: 880 x 440,
 * y = 0 is the top ("upper") cushion. Zones, strokes and rates come from scripts/solve-v11.ts; the proofs live
 * in tests/v11-content.test.ts. Pockets: 0 upper-left, 1 upper side, 2 upper-right, 3 lower-left, 4 lower side, 5 lower-right.
 */
import type { Strike } from '../core/physics';
import type { Zone, Wall, Item, Rival } from './data';

export type Medal = 0 | 1 | 2 | 3;

export interface LeaveLayout {
  id: string;
  name: string;
  /** 1..6, the recommended play order */
  order: number;
  kind: 'pot' | 'bank' | 'eight';
  ball: number;
  /** required pocket index */
  pocket: number;
  /** 'eight': the called pocket (the 8 is live) */
  call?: number;
  /** [n, x, y] object balls including blockers; the cue ball starts at `cue` */
  balls: [number, number, number][];
  cue: [number, number];
  /** Silver = outer, Gold = inner (circles, table units) */
  outer: Zone;
  inner: Zone;
  bankWall?: Wall;
  /** one short aiming/speed cue shown before the shot */
  tip: string;
  /** optional hint offered after two unsuccessful attempts */
  hint: string;
  /** lifetime totals: Bronze pays 15 coins / 10 XP, Silver pays the remainder */
  coins: number;
  xp: number;
  /** verified deterministic solutions (one stroke each) */
  gold: Strike[];
  silver: Strike;
}

export interface BoardCard {
  id: string;
  name: string;
  layouts: [string, string, string];
  coins: number;
  xp: number;
  item?: string;
}

/** a legal mid-rack table: [n, x, y] balls still up (the 8 included), the white, and the [player, Velvet] groups */
export interface Snapshot {
  cue: [number, number];
  balls: [number, number, number][];
  groups: ['solid' | 'stripe', 'solid' | 'stripe'];
}

export interface Encounter {
  id: string;
  name: string;
  /** rule: 'two-bronze' | previous encounter id */
  unlock: string;
  /** nearest calibrated Ranked profile rating: 650 | 800 | 950 */
  rating: 650 | 800 | 950;
  /** the calibrated Ranked profile that rating selects (650 mia-r1, 800 dex-r3, 950 vale-r5) */
  profile?: string;
  intro: string;
  win: string;
  coins: number;
  xp: number;
  item: string;
  /** the player shoots first from this table */
  snapshot: Snapshot;
}

const S = (ang: number, pow: number, b: number): Strike => ({ ang, pow, a: 0, b });
const Z = (x: number, y: number, r: number): Zone => ({ x, y, r });
const L = (
  id: string, name: string, order: number, kind: LeaveLayout['kind'], ball: number, pocket: number, balls: LeaveLayout['balls'], cue: [number, number],
  outer: Zone, inner: Zone, tip: string, hint: string, coins: number, xp: number, gold: Strike[], silver: Strike, x: { call?: number; bankWall?: Wall } = {},
): LeaveLayout => ({ id: `v11-leave-${id}`, name, order, kind, ball, pocket, ...x, balls, cue, outer, inner, tip, hint, coins, xp, gold, silver });

/**
 * Silver ~45% and Gold ~12% (Bronze 95-100%) over the solver's error grid around each witness:
 * aim +-0.6 deg, power +-10%, tip height +-0.15 (scripts/solve-v11.ts ERR).
 */
export const LEAVE_LAYOUTS: LeaveLayout[] = [
  L('stop-line', 'Stop Line', 1, 'pot', 3, 1, [[3, 440, 195]], [435, 375], Z(442, 242, 35), Z(442, 242, 21),
    'Firm stroke, a touch of draw: the white stops dead near center.', 'Line the 3 up with the side pocket. If the white rolls on, add a little draw or ease the power.', 30, 20,
    [S(-1.54226, 0.6, -0.25), S(-1.54726, 0.576, -0.25)], S(-1.53926, 0.672, -0.05)),
  L('back-in-frame', 'Back in Frame', 2, 'pot', 4, 1, [[4, 445, 120]], [440, 290], Z(452, 297, 48), Z(452, 297, 26),
    'Spin dot low, medium stroke: draw the white back down the table.', 'Set the spin dot low for draw. Too short, add power. Too far, ease the stroke.', 35, 25,
    [S(-1.53806, 0.27, -1), S(-1.54056, 0.259, -1)], S(-1.54506, 0.281, -0.9)),
  L('follow-through', 'Follow Through', 3, 'pot', 5, 1, [[5, 470, 175]], [480, 315], Z(494, 87, 57), Z(494, 87, 17),
    'Spin dot a little high: the white follows on, then stops short.', 'Set the spin dot above center. More power follows further. Keep it out of the side pocket.', 40, 30,
    [S(-1.63298, 0.34, 0.3), S(-1.63698, 0.326, 0.3)], S(-1.63498, 0.408, 0.2)),
  L('thread-the-gap', 'Thread the Gap', 4, 'pot', 6, 0, [[6, 200, 130], [11, 176, 262], [13, 296, 262]], [280, 160], Z(232, 257, 31), Z(232, 257, 15),
    'Cut the 6 into the corner; a soft draw settles the white in the gap.', 'Aim the ghost ball at the corner. A soft stroke with the spin dot low keeps the white between the balls.', 50, 35,
    [S(-2.85527, 0.27, -0.6), S(-2.86527, 0.259, -0.6)], S(-2.86077, 0.281, -0.6)),
  L('night-switch', 'Night Switch', 5, 'bank', 7, 1, [[7, 560, 300]], [585, 235], Z(371, 341, 54), Z(371, 341, 18),
    'Bank the 7 off the bottom cushion. Soft stroke, a touch of follow.', 'The 7 should meet the bottom cushion left of itself, then rise to the side pocket. Keep the speed soft.', 55, 40,
    [S(2.03997, 0.27, 0.3), S(2.03947, 0.259, 0.3)], S(2.03297, 0.259, 0.3), { bankWall: 'bottom' }),
  L('last-order', 'Last Order', 6, 'eight', 8, 2, [[8, 700, 130], [9, 300, 340]], [640, 200], Z(674, 268, 56), Z(674, 268, 20),
    'Call the upper-right pocket. Smooth follow keeps the white off rail.', 'Tap the upper-right pocket to call it. A little follow and an even stroke keep the white in the open.', 70, 50,
    [S(-0.94839, 0.34, 0.6), S(-0.95739, 0.326, 0.6)], S(-0.94789, 0.354, 0.5), { call: 2 }),
];

const C = (id: string, name: string, layouts: [string, string, string], coins: number, xp: number, item?: string): BoardCard => ({
  id: `v11-board-${id}`, name, layouts: layouts.map((l) => `v11-leave-${l}`) as [string, string, string], coins, xp, ...(item ? { item } : {}),
});
export const BOARD_CARDS: BoardCard[] = [
  C('vinyl-warmup', 'Vinyl Warmup', ['stop-line', 'back-in-frame', 'follow-through'], 55, 35),
  C('rooftop-angles', 'Rooftop Angles', ['stop-line', 'thread-the-gap', 'night-switch'], 65, 40),
  C('night-market-run', 'Night Market Run', ['back-in-frame', 'thread-the-gap', 'last-order'], 75, 45),
  C('last-call', 'Last Call', ['follow-through', 'night-switch', 'last-order'], 85, 50, 'v11-emblem-last-call'),
];

const E = (id: string, name: string, unlock: string, rating: Encounter['rating'], profile: string, intro: string, win: string, coins: number, xp: number, item: string, snapshot: Snapshot): Encounter => ({
  id: `v11-velvet-${id}`, name, unlock: unlock === 'two-bronze' ? unlock : `v11-velvet-${unlock}`, rating, profile, intro, win, coins, xp, item, snapshot,
});
export const ENCOUNTERS: Encounter[] = [
  E('one-visit', 'One Visit', 'two-bronze', 650, 'mia-r1', 'Where are you leaving the white?', "That's one visit I'd pay to watch again.", 75, 50, 'v11-cue-needle-drop',
    { cue: [285, 215], balls: [[2, 205, 115], [4, 520, 310], [7, 690, 150], [14, 610, 370], [8, 440, 95]], groups: ['solid', 'stripe'] }),
  E('rail-locked', 'Rail Locked', 'one-visit', 800, 'dex-r3', 'You can make the hard ball. You can also make me take the hard shot.', 'You made the table play your game.', 100, 65, 'v11-felt-blue-hour',
    { cue: [274, 414], balls: [[3, 652, 275], [6, 619, 320], [12, 673, 124], [8, 710, 177]], groups: ['solid', 'stripe'] }),
  E('final-side', 'Final Side', 'rail-locked', 950, 'vale-r5', "Call your pocket. I'll wait.", "Table's yours. Turn the lights out when you're done.", 125, 85, 'v11-frame-house-lights',
    { cue: [644, 352], balls: [[8, 700, 310]], groups: ['solid', 'stripe'] }),
];

// ---------------------------------------------------------------- Velvet, encounter-only
/** Velvet as a rival: her Vinyl Room portrait and tag; she is in no venue's career list, Rival Files or Ranked */
export const V11_RIVALS: Rival[] = [
  {
    id: 'v11-velvet-after-hours', name: 'Velvet', venue: 'vinyl-room', tag: 'The house coach who never leaves an easy out.',
    style: 'Patient and exact. Plays safe the moment a pot is doubtful and hides the white well.', portrait: 'coach_velvet', color: '#c99ad6', encounterOnly: true,
    ai: { aim: 0.14, psig: 0.05, brk: 0.7, look: 6, pos: 0.8, safe: 0.42, sTry: 12, bank: 0.9, spin: true, power: 0.96, thin: 0.3 },
  },
];

// ---------------------------------------------------------------- After Hours collection
/** item id -> claim key (v11.claims) whose presence earns it: Progression pays these through grantEarned ('v11' earn kind) */
export const V11_EARN: Record<string, string> = {
  'v11-cue-needle-drop': 'vw:v11-velvet-one-visit',
  'v11-felt-blue-hour': 'vw:v11-velvet-rail-locked',
  'v11-frame-house-lights': 'vw:v11-velvet-final-side',
  'v11-emblem-last-call': 'bd:v11-board-last-call',
};
const earn = (id: string, text: string): Item['earn'] => ({ kind: 'v11', id: V11_EARN[id], text });
const base = (id: string, name: string, slot: Item['slot'], price: number, desc: string, x: Partial<Item>): Item => ({ id, name, slot, price, venue: 'neighborhood', desc, ...x });
export const V11_ITEMS: Item[] = [
  base('v11-cue-needle-drop', 'Needle Drop', 'cue', -1, 'Dark maple with a fine turquoise grip ring.', {
    pattern: 'rings', mat: 'maple', grip: 'leather', tier: 'rare', colors: { butt: '#3b2417', wrap: '#150f0b', shaft: '#f1dcae', accent: '#49e4d2', accent2: '#8fe3d0' }, earn: earn('v11-cue-needle-drop', 'Win One Visit against Velvet'),
  }),
  base('v11-felt-blue-hour', 'Blue Hour', 'felt', -1, 'Deep indigo cloth. Every ball keeps its edge.', {
    pattern: 'speed', tier: 'epic', colors: { felt: '#2a2570', dark: '#1d1952' }, earn: earn('v11-felt-blue-hour', 'Win Rail Locked against Velvet'),
  }),
  base('v11-frame-house-lights', 'House Lights', 'frame', -1, 'Ink-purple card frame with a thin amber border.', {
    pattern: 'brushed', tier: 'legend', colors: { a: '#2b1d4a', b: '#4a3478', c: '#e8a838' }, earn: earn('v11-frame-house-lights', 'Win Final Side against Velvet'),
  }),
  base('v11-emblem-last-call', 'Last Call', 'emblem', -1, 'A crescent over a side pocket: the Last Call card emblem.', {
    pattern: 'crescent', tier: 'epic', colors: { a: '#e8a838', b: '#2a1850', c: '#fff3d0' }, earn: earn('v11-emblem-last-call', 'Complete the Last Call board card'),
  }),
  base('v11-chalk-pocket-mint', 'Pocket Mint', 'chalk', 280, 'Mint chalk in a cream wrapper. Colors your cue tip.', { colors: { tip: '#7fe0b8' } }),
  base('v11-cue-corner-tape', 'Corner Tape', 'cue', 480, 'Matte plum with a cream tape band.', {
    pattern: 'bands', mat: 'birch', grip: 'linen', colors: { butt: '#4a2a55', wrap: '#efe3c6', shaft: '#f2dfb4', accent: '#f4ead0' },
  }),
  base('v11-trim-vinyl-edge', 'Vinyl Edge', 'trim', 950, 'Dark rails with engraved grooves.', {
    sight: 'bar', colors: { wood: '#1b1620', wood2: '#09070d', metal: '#7d6a96', dia: '#b49ad6' },
  }),
  base('v11-balls-midnight-ivory', 'Midnight Ivory', 'balls', 1650, 'Warm ivory stripe panels and big, clear numbers.', {
    pattern: 'porcelain', numerals: 'condensed', cueBall: 'dot', colors: { band: '#f5ecd8', edge: '#c9a35a', spot: '#b5832c' },
  }),
];
