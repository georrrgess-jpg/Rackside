/**
 * V13 shop catalog (owner: Shop/Catalog): four themed outfits of a cue, a cloth and a ball set, twelve items in all,
 * each sold for coins from the first venue (`neighborhood`, always open). Every one introduces a render look the
 * game did not have, all drawn in code and baked once:
 *  - cue inlays (`pattern`): rose (rose window), chain (interlocked links), piano (ivory and ebony keys), compass (compass rose)
 *  - cue butt material `opal` (mother-of-pearl sheen) and wrap `gator`
 *  - felt weaves: brocade, scallop, seersucker, trellis
 *  - ball finishes: stained (leadlight panes), magma (cracked crust), zigzag (chevron bands), tessera (mosaic tiles)
 * The outfits themselves (set grouping and completion) live in game/collections.ts.
 */
import type { Item } from './data';

type C = Record<string, string>;
const VENUE = 'neighborhood';

type CX = Pick<Item, 'shaft' | 'points' | 'joint' | 'sleeve'>;
const cue = (id: string, name: string, price: number, pattern: string, mat: string, grip: string, colors: C, desc: string, x: CX = {}): Item => ({ id: `v13-cue-${id}`, name, slot: 'cue', price, venue: VENUE, desc, pattern, mat, grip, colors, ...x });
const col = (butt: string, wrap: string, shaft: string, accent: string, accent2: string): C => ({ butt, wrap, shaft, accent, accent2 });
const felt = (id: string, name: string, price: number, weave: string, f: string, dark: string, desc: string): Item => ({ id: `v13-felt-${id}`, name, slot: 'felt', price, venue: VENUE, desc, pattern: weave, colors: { felt: f, dark } });
type BX = Pick<Item, 'cueBall' | 'numerals'>;
const balls = (id: string, name: string, price: number, finish: string, colors: C, desc: string, x: BX = {}): Item => ({ id: `v13-balls-${id}`, name, slot: 'balls', price, venue: VENUE, desc, pattern: finish, colors, ...x });

export const V13_CUES: Item[] = [
  cue('ragtime-keys', 'Ragtime Keys', 420, 'piano', 'ebony', 'velvet', col('#14121c', '#4a1c28', '#f1dcae', '#f6f0e0', '#0c0a10'), 'Ebony with a run of ivory piano keys and their black sharps, over a red velvet wrap.', { joint: 'ivory' }),
  cue('link-chain', 'Link Chain', 760, 'chain', 'metal', 'gator', col('#6a7078', '#1c2a26', '#f1dcae', '#e8eef6', '#c8702a'), 'Brushed steel with interlocked links in silver and copper, and a scaled gator wrap.', { joint: 'black' }),
  cue('rose-window', 'Rose Window', 1320, 'rose', 'opal', 'velvet', col('#2a2f5a', '#14183a', '#f1dcae', '#ffd27a', '#ff7ab0'), 'Opal-sheen sapphire with a gold rose window, petal beads and a brass joint.', { joint: 'brass', points: 4 }),
  cue('compass-rose', 'Compass Rose', 1850, 'compass', 'teak', 'stacked', col('#7a5028', '#16303c', '#f6e6c0', '#f0cd7a', '#49e4d2'), 'Teak with a gold-and-teal compass rose, a graduated scale and six brass points.', { joint: 'brass', points: 6 }),
];

export const V13_FELTS: Item[] = [
  felt('parlor-seersucker', 'Parlor Seersucker', 300, 'seersucker', '#4f6b8a', '#3a5069', 'Washed-blue seersucker: raised, puckered bands between flat fine checks.'),
  felt('cinder-scallop', 'Cinder Scallop', 540, 'scallop', '#4a5046', '#343a31', 'Charcoal-olive cloth worked in overlapping fish-scale arcs.'),
  felt('vestry-brocade', 'Vestry Brocade', 960, 'brocade', '#3d4a6a', '#2a3450', 'Slate-indigo damask: a diamond medallion with a four-petal bloom, repeated across the table.'),
  felt('chart-trellis', 'Chart Trellis', 1100, 'trellis', '#5a6a52', '#424f3c', 'Sage cloth in woven diagonal slats, a bright rivet at every crossing.'),
];

export const V13_BALLS: Item[] = [
  balls('tessera-atlas', 'Tessera Atlas', 380, 'tessera', { band: '#fbf6ea' }, 'Mosaic tiles in a ring-and-row grid, each its own shade, light grout between. Dot cue ball.', { cueBall: 'dot' }),
  balls('deco-zigzag', 'Deco Zigzag', 480, 'zigzag', { band: '#fffaf0', edge: '#d9a21c', spot: '#1a1a22' }, 'Bold chevron bands wrap every ball, with gold band edges and condensed numerals. Ringed cue ball.', { cueBall: 'ring', numerals: 'condensed' }),
  balls('magma-core', 'Magma Core', 1240, 'magma', { band: '#fff4e8', edge: '#ff7a2a', spot: '#ff5a1a' }, 'Cooled basalt crust split by glowing cracks. Ember-dotted cue ball.', { cueBall: 'dot' }),
  balls('leadlight-glass', 'Leadlight Glass', 1680, 'stained', { band: '#fff8f0', edge: '#2a2a38', spot: '#4a7aff' }, 'Stained-glass panes in jewel tones, joined by dark lead lines. Sapphire-ringed cue ball.', { cueBall: 'ring' }),
];

export const V13_SHOP_ITEMS: Item[] = [...V13_CUES, ...V13_FELTS, ...V13_BALLS];
