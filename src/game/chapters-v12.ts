/**
 * V12 shop catalog (owner: Catalog): 16 cues, 12 felts and 12 ball sets, all sold for coins from the first venue
 * (`neighborhood`, always open), spread over the four shop tiers (tierOf in features/shop.ts: common < 400,
 * rare >= 400, epic >= 800, legendary >= 1500).
 *
 * New render vocabulary, all drawn in code and baked once (no per-frame work):
 *  - cue inlays (`pattern`): harlequin, lightning, scales, ladder, orbit, barcode, pixel, helix
 *  - cue butt materials (`mat`): flame, rosewood; cue wraps (`grip`): cork, braid
 *  - felt weaves (`pattern`): check, pinstripe, cord, houndstooth, argyle, basket, chevron, tartan, quilt, denim, velour, moire
 *  - ball finishes (`pattern`): galaxy, hex, pinline, split, glow, checker, carrara, swirl, weave, camo, halftone, plaid
 */
import type { Item } from './data';

type C = Record<string, string>;
const VENUE = 'neighborhood';

type CX = Pick<Item, 'shaft' | 'points' | 'joint' | 'sleeve'>;
const cue = (id: string, name: string, price: number, pattern: string, mat: string, grip: string, colors: C, desc: string, x: CX = {}): Item => ({ id: `v12-cue-${id}`, name, slot: 'cue', price, venue: VENUE, desc, pattern, mat, grip, colors, ...x });
const col = (butt: string, wrap: string, shaft: string, accent: string, accent2: string): C => ({ butt, wrap, shaft, accent, accent2 });

const felt = (id: string, name: string, price: number, weave: string, f: string, dark: string, desc: string): Item => ({ id: `v12-felt-${id}`, name, slot: 'felt', price, venue: VENUE, desc, pattern: weave, colors: { felt: f, dark } });

type BX = Pick<Item, 'cueBall' | 'numerals'>;
const balls = (id: string, name: string, price: number, finish: string, colors: C, desc: string, x: BX = {}): Item => ({ id: `v12-balls-${id}`, name, slot: 'balls', price, venue: VENUE, desc, pattern: finish, colors, ...x });

export const V12_CUES: Item[] = [
  // common
  cue('pixel-run', 'Pixel Run', 280, 'pixel', 'maple', 'nylon', col('#26325c', '#12172e', '#f1dcae', '#7dff7a', '#ff5fa2'), 'Navy maple with an eight-bit sprite row in lime and pink.'),
  cue('ladder-back', 'Ladder Back', 340, 'ladder', 'ash', 'rope', col('#d8c9a8', '#3a2a1c', '#f1dcae', '#b5483a', '#e9d8a6'), 'Pale ash with a rung-and-rail inlay and a rope wrap.'),
  cue('scale-model', 'Scale Model', 380, 'scales', 'birch', 'woven', col('#cfe3d8', '#1c3a3a', '#f3e2bd', '#2a8a8a', '#7fd6c8'), 'Birch with overlapping teal fish scales.'),
  // rare
  cue('bar-code', 'Bar Code', 450, 'barcode', 'carbon', 'leather', col('#1a1c22', '#0c0d12', '#18181c', '#f2f2f2', '#e63946'), 'Matte carbon scanned with a white bar code and a red guard bar.', { shaft: 'carbon' }),
  cue('joker-lattice', 'Joker Lattice', 520, 'harlequin', 'lacquer', 'velvet', col('#7a1f3a', '#1c0c14', '#f1dcae', '#f2c14e', '#1f1f2a'), 'Wine lacquer with a gold and ink harlequin diamond run.'),
  cue('tiger-maple', 'Tiger Maple', 600, 'grain', 'flame', 'cork', col('#b8782e', '#5a3a1c', '#f3e0b8', '#e8c46a', '#7a4a1c'), 'Flamed maple that shimmers like tiger stripes, over a cork grip.', { points: 4 }),
  cue('bolt-line', 'Bolt Line', 680, 'lightning', 'lacquer', 'nylon', col('#1b1f3a', '#0a0c1c', '#e8dcc0', '#ffe14a', '#4ad1ff'), 'Midnight lacquer split by a yellow bolt with a cyan arc.', { shaft: 'stained' }),
  cue('copper-braid', 'Copper Braid', 740, 'helix', 'metal', 'braid', col('#b8683a', '#2a1810', '#f1dcae', '#ffd2a0', '#5a2a14'), 'Brushed copper with a twin-strand helix and a braided wrap.'),
  // epic
  cue('rosewood-orbit', 'Rosewood Orbit', 850, 'orbit', 'rosewood', 'leather', col('#5a2018', '#1c0c08', '#f1dcae', '#f0d090', '#c8a060'), 'Deep rosewood ringed by crossing orbits and a brass joint.', { joint: 'brass', points: 4 }),
  cue('scale-armor', 'Scale Armor', 980, 'scales', 'metal', 'stacked', col('#4a5260', '#14171c', '#f1dcae', '#e8eef6', '#8ea0b4'), 'Gunmetal plate scales on a stacked leather grip.', { joint: 'black', points: 6 }),
  cue('voltage', 'Voltage', 1150, 'lightning', 'carbon', 'velvet', col('#101216', '#08090c', '#18181c', '#49e4d2', '#f2f2f2'), 'Carbon with a teal bolt, an ivory joint and a checkered sleeve.', { shaft: 'carbon', joint: 'ivory', sleeve: 'checker' }),
  cue('arcade-glass', 'Arcade Glass', 1250, 'pixel', 'glass', 'braid', col('#5a2a8a', '#14082a', '#f1dcae', '#ff5fd2', '#49e4d2'), 'Violet glass with a neon sprite row and a checkered sleeve.', { sleeve: 'checker' }),
  cue('flame-harlequin', 'Flame Harlequin', 1380, 'harlequin', 'flame', 'leather', col('#c8782e', '#3a1a0c', '#f3e0b8', '#1c1410', '#ffd27a'), 'Flame maple, six brass points and a harlequin diamond run.', { joint: 'brass', points: 6 }),
  // legendary
  cue('twin-orbit', 'Twin Orbit', 1600, 'orbit', 'ebony', 'velvet', col('#0e0c14', '#08060c', '#2a2a30', '#e8c46a', '#c9c3ff'), 'Ebony with gold and lilac orbits, six gold points and a brass joint.', { shaft: 'stained', joint: 'brass', points: 6 }),
  cue('auction-lot', 'Auction Lot', 1780, 'barcode', 'burl', 'stacked', col('#6a3a1c', '#1c0e06', '#f6e8c8', '#ffd76a', '#fff1b8'), 'Burl and gold-bar lot tag, a brass joint and four gold points.', { joint: 'brass', points: 4 }),
  cue('obsidian-helix', 'Obsidian Helix', 1950, 'helix', 'ebony', 'braid', col('#07070a', '#0a0a10', '#18181c', '#b68cff', '#49e4d2'), 'Obsidian with a double helix in violet and teal over a stacked sleeve.', { shaft: 'carbon', joint: 'ivory', sleeve: 'stack' }),
];

export const V12_FELTS: Item[] = [
  felt('graphite-check', 'Graphite Check', 260, 'check', '#444850', '#2f3238', 'Graphite cloth with a soft gingham check.'),
  felt('fir-pinstripe', 'Fir Pinstripe', 320, 'pinstripe', '#2a5a4a', '#1c3f33', 'Fir green with a tailor pinstripe down the table.'),
  felt('cocoa-cord', 'Cocoa Cord', 380, 'cord', '#5a4636', '#3e2f24', 'Cocoa corduroy: fine wales along the cloth.'),
  felt('steel-houndstooth', 'Steel Houndstooth', 450, 'houndstooth', '#46586a', '#324150', 'Cool steel in a small houndstooth.'),
  felt('aubergine-argyle', 'Aubergine Argyle', 560, 'argyle', '#43294f', '#2f1b38', 'Aubergine with a diamond argyle lattice.'),
  felt('moss-basket', 'Moss Basket', 640, 'basket', '#4a5a38', '#364328', 'Moss green woven over-under like a basket.'),
  felt('pewter-chevron', 'Pewter Chevron', 740, 'chevron', '#5b6670', '#424b53', 'Pewter cloth with stepped chevrons.'),
  felt('hearth-tartan', 'Hearth Tartan', 880, 'tartan', '#33452f', '#22301f', 'Forest tartan, bands crossing in the firelight.'),
  felt('ink-quilt', 'Ink Quilt', 1000, 'quilt', '#344a5a', '#243542', 'Ink-blue cloth puffed into quilted diamonds.'),
  felt('denim-slub', 'Denim Slub', 1200, 'denim', '#3a5272', '#283a54', 'Raw denim twill with uneven slubs.'),
  felt('mulberry-velour', 'Mulberry Velour', 1500, 'velour', '#582a4e', '#3e1c37', 'Mulberry velour with a soft, lit nap.'),
  felt('lagoon-moire', 'Lagoon Moire', 1800, 'moire', '#2d5c66', '#1e414a', 'Watered-silk moire in deep lagoon teal.'),
];

export const V12_BALLS: Item[] = [
  balls('checker-break', 'Checker Break', 320, 'checker', { band: '#ffffff' }, 'Checkerboard cells around every ball, with a dot cue ball.', { cueBall: 'dot' }),
  balls('camo-hustle', 'Camo Hustle', 380, 'camo', { band: '#f2f1e6' }, 'Tonal camouflage blotches in each ball\'s own color.'),
  balls('candy-twist', 'Candy Twist', 450, 'swirl', { band: '#fff6fa', spot: '#e5386a' }, 'Twisted candy ribbons spiral round each ball. Ringed cue ball.', { cueBall: 'ring' }),
  balls('halftone-pop', 'Halftone Pop', 520, 'halftone', { band: '#ffffff', edge: '#1c1a24' }, 'Comic halftone dots with an inked band edge.'),
  balls('plaid-parlor', 'Plaid Parlor', 640, 'plaid', { band: '#fbf4e4' }, 'Tartan ribbons crossing on every ball, with condensed numerals.', { numerals: 'condensed' }),
  balls('pin-meridian', 'Pin Meridian', 760, 'pinline', { band: '#ffffff', pin: '#c9a35a' }, 'Hair-fine pinstripes from pole to pole and a gold inner pinstripe.'),
  balls('football-panel', 'Football Panel', 850, 'hex', { band: '#fff8e0', edge: '#d9a21c' }, 'Pentagon and hexagon panels, stitched with amber seams.'),
  balls('carbon-weave', 'Carbon Weave', 980, 'weave', { band: '#f0f2f5', edge: '#8a9099' }, 'Satin carbon twill with a steel band edge and condensed numerals.', { numerals: 'condensed' }),
  balls('split-decision', 'Split Decision', 1150, 'split', { band: '#ffffff' }, 'Each ball split into a lit half and a deep half. Dot cue ball.', { cueBall: 'dot' }),
  balls('carrara-hall', 'Carrara Hall', 1400, 'carrara', { band: '#fbf9f4', edge: '#8a8478' }, 'Polished stone with broad and hair veins and a pewter band edge.'),
  balls('neon-edge', 'Neon Edge', 1550, 'glow', { band: '#f5ffff', edge: '#31f0d0', spot: '#31f0d0' }, 'A neon halo rings every number and band edge. Ringed cue ball.', { cueBall: 'ring' }),
  balls('deep-field', 'Deep Field', 1900, 'galaxy', { band: '#f1f0ff', edge: '#8a7cff', spot: '#8a7cff' }, 'Spiral galaxies and star dust on every ball. Dot cue ball.', { cueBall: 'dot' }),
];

export const V12_ITEMS: Item[] = [...V12_CUES, ...V12_FELTS, ...V12_BALLS];
