/**
 * V17 content catalog (owner: Content): 44 new pieces in every slot, authored on the V17 price scale (game/prices.ts;
 * these ids are exempt from the legacy-price raise) and spread along the venue ladder, so there is something new to
 * buy at every stage. Thirty-seven are sold for coins; seven are earned at player levels (never priced).
 *
 * New render vocabulary, all drawn in code and baked once (no image files):
 *  - cue inlays: sunburst, knot, feather, constellation, filigree, ripple; butt materials amber, lapis, snakewood,
 *    obsidian; wraps python and ribbed (render/cuemodel.ts)
 *  - ball finishes: terrazzo, topo, vinyl, lattice, aurora (render/balls.ts)
 *  - cloth weaves: seigaiha, honeycomb, meander, sashiko, bamboo (render/table.ts)
 *  - table-trim finishes: burl, zebra, carbon, brushed, inlay, marble (render/table.ts; the trim's `pattern`)
 *  - card art: laurel, comet, rack, eclipse emblems and filigree, neonline, ticket, rope frames (ui/cardart.ts)
 * The rest of each slot combines older looks in new ways. Outfits (collections) live in game/collections.ts.
 */
import type { Item } from './data';

type C = Record<string, string>;
const col = (butt: string, wrap: string, shaft: string, accent: string, accent2: string): C => ({ butt, wrap, shaft, accent, accent2 });

type CX = Pick<Item, 'shaft' | 'points' | 'joint' | 'sleeve'>;
const cue = (id: string, name: string, price: number, venue: string, pattern: string, mat: string, grip: string, colors: C, desc: string, x: CX = {}): Item => ({ id: `v17-cue-${id}`, name, slot: 'cue', price, venue, desc, pattern, mat, grip, colors, ...x });
const felt = (id: string, name: string, price: number, venue: string, weave: string, f: string, dark: string, desc: string): Item => ({ id: `v17-felt-${id}`, name, slot: 'felt', price, venue, desc, pattern: weave, colors: { felt: f, dark } });
type BX = Pick<Item, 'cueBall' | 'numerals'>;
const balls = (id: string, name: string, price: number, venue: string, finish: string, colors: C, desc: string, x: BX = {}): Item => ({ id: `v17-balls-${id}`, name, slot: 'balls', price, venue, desc, pattern: finish, colors, ...x });
type TX = Pick<Item, 'sight' | 'cap'>;
const trim = (id: string, name: string, price: number, venue: string, finish: string, wood: string, wood2: string, metal: string, dia: string, desc: string, x: TX = {}): Item => ({ id: `v17-trim-${id}`, name, slot: 'trim', price, venue, desc, pattern: finish, colors: { wood, wood2, metal, dia }, ...x });
const chalk = (id: string, name: string, price: number, venue: string, tip: string, desc: string): Item => ({ id: `v17-chalk-${id}`, name, slot: 'chalk', price, venue, desc, colors: { tip } });
const ferrule = (id: string, name: string, price: number, venue: string, f: string, desc: string): Item => ({ id: `v17-ferrule-${id}`, name, slot: 'ferrule', price, venue, desc, colors: { ferrule: f } });
const card = (slot: 'emblem' | 'frame', id: string, name: string, price: number, venue: string, pattern: string, a: string, b: string, c: string, desc: string): Item => ({ id: `v17-${slot}-${id}`, name, slot, price, venue, desc, pattern, colors: { a, b, c } });
/** an item earned by reaching a player level (granted from saved XP, never priced) */
const lv = (level: number, tier: NonNullable<Item['tier']>, it: Item): Item => ({ ...it, price: -1, venue: 'neighborhood', tier, earn: { kind: 'level', id: String(level), text: `Reach level ${level}` } });

export const V17_CUES: Item[] = [
  cue('tideline', 'Tideline', 450, 'maple-rec', 'ripple', 'lacquer', 'nylon', col('#2e7aa0', '#10283a', '#f1dcae', '#e9fbff', '#7fe0e8'), 'Sea-blue lacquer with water rings spreading from a single drop.'),
  cue('rattler', 'Rattler', 850, 'vinyl-room', 'diamond', 'snakewood', 'python', col('#7a3a22', '#4e5e30', '#f1dcae', '#e8c880', '#3a1a0c'), 'Speckled snakewood with ivory diamonds over a scaled python wrap.'),
  cue('heather-knot', 'Heather Knot', 1050, 'glasshouse', 'knot', 'ash', 'ribbed', col('#3c5a46', '#17241c', '#f1dcae', '#b88ae0', '#e8d890'), 'Moss ash with a lilac and cream interlace, over a ribbed grip.'),
  cue('crane-feather', 'Crane Feather', 1650, 'ember-theater', 'feather', 'obsidian', 'braid', col('#0c0c14', '#151826', '#f1dcae', '#c7cff0', '#ffffff'), 'Volcanic glass with one silver plume down the forearm and an ivory collar.', { joint: 'ivory' }),
  cue('honey-scroll', 'Honey Scroll', 1950, 'lantern-library', 'filigree', 'amber', 'cork', col('#d98a1c', '#3a1c0a', '#f6e6c0', '#fff0c0', '#7a3a0a'), 'Lit honey amber with scrolling vines, a brass collar and a cork grip.', { joint: 'brass' }),
  cue('sunrise-deco', 'Sunrise Deco', 2650, 'clocktower-loft', 'sunburst', 'lacquer', 'leather', col('#0e4650', '#10242a', '#f6e6c0', '#f2c14e', '#ff9a4a'), 'Deep teal lacquer with a gold deco sunburst and a brass collar.', { joint: 'brass' }),
  cue('night-atlas', 'Night Atlas', 3400, 'lighthouse-keep', 'constellation', 'lapis', 'velvet', col('#1c2f86', '#0b1236', '#f6e6c0', '#ffe9a8', '#ffffff'), 'Lapis lazuli flecked with gold, a star chart in silver and gold, and a brass collar.', { joint: 'brass' }),
  lv(26, 'epic', cue('halo-opal', 'Halo Opal', 0, '', 'orbit', 'opal', 'braid', col('#34286a', '#120c2a', '#f1dcae', '#ffd27a', '#9ad8ff'), 'Opal-sheen violet with crossing orbits, six points and a checker sleeve.', { points: 6, joint: 'ivory', sleeve: 'checker' })),
];

export const V17_FELTS: Item[] = [
  felt('bamboo-grove', 'Bamboo Grove', 400, 'bowling-annex', 'bamboo', '#53744a', '#3a5434', 'Cut green canes lie end to end across the cloth, a node ring on each.'),
  felt('sashiko-indigo', 'Sashiko Indigo', 550, 'harbor', 'sashiko', '#2f4170', '#1f2c52', 'Indigo cloth with hand-stitched dashes and a cross in every square.'),
  felt('wave-crest', 'Wave Crest', 800, 'sunset-motel', 'seigaiha', '#2e6a76', '#204c54', 'Rows of overlapping Japanese wave arcs in sea teal.'),
  felt('wax-cell', 'Wax Cell', 950, 'rainline', 'honeycomb', '#74632e', '#4e411d', 'Beeswax gold cloth set with a lattice of six-sided cells.'),
  felt('meander-teal', 'Meander Teal', 1350, 'crown-room', 'meander', '#176052', '#0f4036', 'Deep teal with a Greek key running unbroken across the table.'),
  felt('petrol-moire', 'Petrol Moire', 1600, 'aurora-club', 'moire', '#1c4f5c', '#12363f', 'Watered silk in oil-slick petrol blue.'),
  felt('claret-herringbone', 'Claret Herringbone', 2500, 'rinkside-lounge', 'herringbone', '#6a2e3e', '#4a1f2b', 'Claret wool cut in a close herringbone.'),
  lv(24, 'rare', felt('fog-velour', 'Fog Velour', 0, '', 'velour', '#566678', '#38465a', 'Soft grey-blue velour with a lit nap. A level reward.')),
];

export const V17_BALLS: Item[] = [
  balls('terrazzo-plaza', 'Terrazzo Plaza', 500, 'corner-diner', 'terrazzo', { band: '#fbf6ea' }, 'Poured stone: chips of cream, deep and bright aggregate through every ball. Dot cue ball.', { cueBall: 'dot' }),
  balls('topo-trail', 'Topo Trail', 800, 'night-market', 'topo', { band: '#fffdf4', edge: '#2a2a2a', spot: '#d62834' }, 'Contour lines wander over each ball like a trail map. Ringed cue ball.', { cueBall: 'ring' }),
  balls('record-shop', 'Record Shop', 950, 'skyline-arcade', 'vinyl', { band: '#ffffff', edge: '#ffd66a', spot: '#e8b84a' }, 'Pressed-vinyl grooves ring each number disc, with a gold label edge. Ringed cue ball.', { cueBall: 'ring', numerals: 'condensed' }),
  balls('tortoise-brass', 'Tortoise and Brass', 1300, 'cedar-lodge', 'tortoise', { band: '#fff6e4', edge: '#c9a35a', spot: '#9a6a2a' }, 'Amber tortoiseshell resin with brass band edges. Dot cue ball.', { cueBall: 'dot' }),
  balls('opaline-tide', 'Opaline Tide', 1750, 'seabreak-ferry', 'abalone', { band: '#f3fffb', edge: '#3ad0c0', spot: '#3ad0c0' }, 'Shifting abalone shell with a teal band edge and condensed numerals. Ringed cue ball.', { cueBall: 'ring', numerals: 'condensed' }),
  balls('gilt-lattice', 'Gilt Lattice', 2100, 'gilded-hotel', 'lattice', { band: '#fff8e8', edge: '#e6b84a', spot: '#c8962a' }, 'Quilted diamonds picked out in gold line, a stud at every crossing. Dot cue ball.', { cueBall: 'dot' }),
  balls('aurora-veil', 'Aurora Veil', 3000, 'observatory', 'aurora', { band: '#f4fffd', edge: '#40e0c8', spot: '#40e0c8' }, 'Curtains of teal, violet and rose light drift over a mirror gloss. Ringed cue ball.', { cueBall: 'ring' }),
  lv(33, 'epic', balls('obsidian-gold', 'Obsidian Gold', 0, '', 'nightglass', { band: '#fff4d8', edge: '#e0b04a', spot: '#e0b04a' }, 'Deep night glass with gold band edges and condensed numerals. A level reward.', { cueBall: 'ring', numerals: 'condensed' })),
];

export const V17_TRIMS: Item[] = [
  trim('walnut-burl', 'Walnut Burl', 700, 'brickworks', 'burl', '#6a3c1c', '#2c160a', '#d9a85a', '#ffe2a8', 'Swirled burl rails with brass caps and dot sights.', { sight: 'dot' }),
  trim('zebra-row', 'Zebra Row', 1000, 'skyline-arcade', 'zebra', '#8a5a2a', '#3a2210', '#e8d8b0', '#fff2d0', 'Bold dark zebrawood stripes run across every rail. Bar sights, ivory caps.', { sight: 'bar' }),
  trim('stealth-carbon', 'Stealth Carbon', 1300, 'meridian', 'carbon', '#2a2c34', '#101116', '#8a94a6', '#49e4d2', 'Matte carbon-twill rails with steel square caps and teal sights.', { cap: 'square' }),
  trim('steel-brush', 'Steel Brush', 2000, 'rinkside-lounge', 'brushed', '#8a94a2', '#4a5260', '#e8eef6', '#2a3a52', 'Brushed steel rails, square polished caps and bar sights.', { cap: 'square', sight: 'bar' }),
  trim('gilded-inlay', 'Gilded Inlay', 1700, 'gilded-hotel', 'inlay', '#4a2a18', '#1c0e08', '#ffd76a', '#fff1b8', 'Dark rosewood with a gold marquetry line round the rail, a diamond at each corner and star sights.', { sight: 'star' }),
  trim('verde-marble', 'Verde Marble', 2500, 'sapphire-vault', 'marble', '#4a8068', '#214a3a', '#e8d8a0', '#ffffff', 'Polished green marble rails veined in white, with brass caps.', { sight: 'dot' }),
];

export const V17_CHALKS: Item[] = [
  chalk('violet-dust', 'Violet Dust', 300, 'neighborhood', '#9b6bff', 'A soft violet chalk that tints the tip.'),
  chalk('rose-quartz', 'Rose Quartz', 350, 'harbor', '#ff8fb8', 'Rose-pink chalk with a quartz glow on the tip.'),
  chalk('citrus-pop', 'Citrus Pop', 400, 'championship', '#d8f03a', 'Bright citrus-lime chalk for a tip you can find at a glance.'),
  chalk('gold-dust', 'Gold Dust', 600, 'crown-room', '#ffd25a', 'Warm gold chalk dust on the tip.'),
];

export const V17_FERRULES: Item[] = [
  ferrule('ember-copper', 'Ember Copper', 400, 'rooftop', '#d98a5a', 'A burnished copper ferrule for any cue.'),
  ferrule('jade', 'Jade Ferrule', 550, 'meridian', '#5fd0a0', 'A polished jade-green ferrule for any cue.'),
];

export const V17_EMBLEMS: Item[] = [
  card('emblem', 'laurel', 'Laurel Eight', 750, 'championship', 'laurel', '#e8c060', '#2a1c08', '#fff0b8', 'A gold laurel wreath around the eight ball.'),
  card('emblem', 'rack', 'Full Rack', 600, 'harbor', 'rack', '#5ad0c0', '#0f2a30', '#e9fffb', 'A racked triangle of ten balls in teal.'),
  lv(20, 'rare', card('emblem', 'comet', 'Comet Run', 0, '', 'comet', '#8ac8ff', '#101a3a', '#ffffff', 'A bright comet crossing a night card. A level reward.')),
  lv(31, 'epic', card('emblem', 'eclipse', 'Total Eclipse', 0, '', 'eclipse', '#ffb347', '#120a1e', '#fff0c8', 'A black disc ringed with a golden corona. A level reward.')),
];

export const V17_FRAMES: Item[] = [
  card('frame', 'filigree', 'Gilt Filigree', 900, 'gilded-hotel', 'filigree', '#e8c060', '#3a2410', '#fff0b8', 'A gold card frame with scrolled corners.'),
  card('frame', 'neonline', 'Neon Line', 700, 'skyline-arcade', 'neonline', '#ff4fd8', '#150a2a', '#9ff4ff', 'A double neon outline with corner brackets.'),
  lv(22, 'rare', card('frame', 'ticket', 'Ticket Stub', 0, '', 'ticket', '#ff9a6a', '#2a1030', '#ffe8c8', 'A punched ticket stub with a stitched edge. A level reward.')),
  lv(28, 'epic', card('frame', 'rope', 'Rope Line', 0, '', 'rope', '#d8b078', '#3a2410', '#fff0d0', 'A twisted rope border knotted at the corners. A level reward.')),
];

export const V17_ITEMS: Item[] = [...V17_CUES, ...V17_FELTS, ...V17_BALLS, ...V17_TRIMS, ...V17_CHALKS, ...V17_FERRULES, ...V17_EMBLEMS, ...V17_FRAMES];
