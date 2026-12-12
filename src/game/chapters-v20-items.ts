/**
 * V20 content catalog (owner: Content): 56 new pieces in five themed collections, authored directly on the final
 * price scale (game/prices.ts: PRICE_FINAL, so no raise is applied) and spread along the venue ladder. Fifty are sold
 * for coins; six are earned at player levels (never priced).
 *
 * Collections and their colour stories (game/collections.ts):
 *  - Koi Garden   vermilion, ink blue, gold leaf and jade
 *  - Velvet Hour  black lacquer, champagne gold, emerald and oxblood (an art-deco supper club)
 *  - Mesa Bloom   terracotta, sand, sage and turquoise
 *  - Deep Orbit   midnight, chrome, nova pink and cyan
 *  - Tide Pool    coral, aqua, sea teal and pearl
 *
 * New render vocabulary, all drawn in code and baked once (no image files):
 *  - cue inlays koi, fan, kintsugi, bargello, nova, mesa, nautilus, skyline; butt materials malachite, damascus,
 *    birdseye, meteorite; wraps shagreen, rattan, quilted (render/cuemodel.ts: V20_CUE_PATTERNS / _MATS / _GRIPS)
 *  - ball finishes kintsugi, nacre, smoke, chrome, geode, scale (render/balls.ts: V20_FINISHES)
 *  - cloth weaves shippo, decofan, bargello, starfield, ripstop, waffle (render/table.ts: V20_WEAVES)
 *  - table-trim finishes verdigris, rattan, tufted, piano, mosaic, racing (render/table.ts: V20_TRIM_FINISHES)
 *  - card art: koi, fanfare, planet, mesa emblems and deco, kintsugi, orbit, stitch frames (ui/cardart.ts)
 */
import type { Item } from './data';

type C = Record<string, string>;
const col = (butt: string, wrap: string, shaft: string, accent: string, accent2: string): C => ({ butt, wrap, shaft, accent, accent2 });

type CX = Pick<Item, 'shaft' | 'points' | 'joint' | 'sleeve'>;
const cue = (id: string, name: string, price: number, venue: string, pattern: string, mat: string, grip: string, colors: C, desc: string, x: CX = {}): Item => ({ id: `v20-cue-${id}`, name, slot: 'cue', price, venue, desc, pattern, mat, grip, colors, ...x });
const felt = (id: string, name: string, price: number, venue: string, weave: string, f: string, dark: string, desc: string): Item => ({ id: `v20-felt-${id}`, name, slot: 'felt', price, venue, desc, pattern: weave, colors: { felt: f, dark } });
type BX = Pick<Item, 'cueBall' | 'numerals'>;
const balls = (id: string, name: string, price: number, venue: string, finish: string, colors: C, desc: string, x: BX = {}): Item => ({ id: `v20-balls-${id}`, name, slot: 'balls', price, venue, desc, pattern: finish, colors, ...x });
type TX = Pick<Item, 'sight' | 'cap'>;
const trim = (id: string, name: string, price: number, venue: string, finish: string, wood: string, wood2: string, metal: string, dia: string, desc: string, x: TX = {}): Item => ({ id: `v20-trim-${id}`, name, slot: 'trim', price, venue, desc, pattern: finish, colors: { wood, wood2, metal, dia }, ...x });
const chalk = (id: string, name: string, price: number, venue: string, tip: string, desc: string): Item => ({ id: `v20-chalk-${id}`, name, slot: 'chalk', price, venue, desc, colors: { tip } });
const ferrule = (id: string, name: string, price: number, venue: string, f: string, desc: string): Item => ({ id: `v20-ferrule-${id}`, name, slot: 'ferrule', price, venue, desc, colors: { ferrule: f } });
const card = (slot: 'emblem' | 'frame', id: string, name: string, price: number, venue: string, pattern: string, a: string, b: string, c: string, desc: string): Item => ({ id: `v20-${slot}-${id}`, name, slot, price, venue, desc, pattern, colors: { a, b, c } });
/** an item earned by reaching a player level (granted from saved XP, never priced) */
const lv = (level: number, tier: NonNullable<Item['tier']>, it: Item): Item => ({ ...it, price: -1, venue: 'neighborhood', tier, earn: { kind: 'level', id: String(level), text: `Reach level ${level}` } });

export const V20_CUES: Item[] = [
  cue('flame-stitch', 'Flame Stitch', 600, 'corner-diner', 'bargello', 'ash', 'rattan', col('#e8c99a', '#5a3a20', '#f1dcae', '#c4572e', '#3fb8a8'), 'Sand ash with a terracotta and turquoise flame stitch, over a woven cane grip.'),
  cue('koi-pond', 'Koi Pond', 750, 'harbor', 'koi', 'lacquer', 'shagreen', col('#14233a', '#0e1622', '#f1dcae', '#e8452c', '#fff1dc'), 'Two vermilion koi circle on ink-blue lacquer, above a pearly shagreen grip.'),
  cue('coral-shell', 'Coral Shell', 800, 'bowling-annex', 'nautilus', 'lacquer', 'quilted', col('#d8604e', '#2e1414', '#f1dcae', '#fff3e0', '#2ab8aa'), 'Coral lacquer with a pearl nautilus riding the tide, and a quilted grip.'),
  cue('mesa-dusk', 'Mesa Dusk', 950, 'vinyl-room', 'mesa', 'birdseye', 'rattan', col('#f0d6a8', '#4a2a18', '#f1dcae', '#c4572e', '#ffb347'), 'Birdseye maple with terracotta mesas and a setting sun mirrored in still water.'),
  cue('skyline-club', 'Skyline Club', 1050, 'brickworks', 'skyline', 'ebony', 'velvet', col('#0e1018', '#1a1418', '#f1dcae', '#1f6a4e', '#f2d48a'), 'An emerald skyline with champagne windows, inlaid in night-black ebony.'),
  cue('iron-meteor', 'Iron Meteor', 1200, 'skyline-arcade', 'rings', 'meteorite', 'quilted', col('#6a7080', '#16181e', '#18181c', '#49e4ff', '#c8d2e0'), 'Etched meteorite iron with cyan rings, a carbon shaft and a quilted grip.', { shaft: 'carbon' }),
  cue('turquoise-trail', 'Turquoise Trail', 1350, 'rainline', 'diamond', 'malachite', 'shagreen', col('#2fa59a', '#1c2a2a', '#f1dcae', '#e8c99a', '#c4572e'), 'Banded turquoise stone with sand diamonds and four terracotta points.', { points: 4 }),
  cue('fanfare', 'Fanfare', 1600, 'glasshouse', 'fan', 'malachite', 'leather', col('#1f6a4e', '#0e2a20', '#f6e6c0', '#f2d48a', '#0d2a20'), 'Emerald malachite with a frieze of champagne deco fans and a brass collar.', { joint: 'brass' }),
  cue('rip-current', 'Rip Current', 1750, 'meridian', 'wave', 'damascus', 'ribbed', col('#2a7f8a', '#0f3a4a', '#f1dcae', '#f3fffb', '#ff7a6a'), 'Sea-teal Damascus steel rippled like a current, with pearl and coral waves.'),
  cue('nova', 'Nova', 2100, 'ember-theater', 'nova', 'meteorite', 'ribbed', col('#0d1330', '#0a0e20', '#f1dcae', '#ff5aa8', '#49e4ff'), 'A pink star going nova across midnight meteorite, with a black collar.', { joint: 'black' }),
  cue('golden-seam', 'Golden Seam', 2400, 'gilded-hotel', 'kintsugi', 'ebony', 'quilted', col('#16141a', '#1c1a20', '#f6e6c0', '#f2c14e', '#fff1b8'), 'Black ebony broken and mended in gold, with a brass collar and quilted grip.', { joint: 'brass' }),
  cue('vermilion-fan', 'Vermilion Fan', 2700, 'lantern-library', 'fan', 'lacquer', 'braid', col('#b8321e', '#1a0e0c', '#f6e6c0', '#f2c14e', '#14233a'), 'Vermilion lacquer with gold and ink fans, four spliced points and a braid.', { points: 4, joint: 'brass' }),
  cue('champagne-damask', 'Champagne Damask', 3100, 'rinkside-lounge', 'deco', 'damascus', 'leather', col('#b8b2a6', '#121014', '#f6e6c0', '#f2d48a', '#121014'), 'Pale Damascus steel with a champagne deco inlay and a checker sleeve.', { joint: 'black', sleeve: 'checker' }),
  cue('event-horizon', 'Event Horizon', 3600, 'observatory', 'ripple', 'meteorite', 'shagreen', col('#1a1c26', '#0c0e14', '#18181c', '#c8d2e0', '#ff5aa8'), 'Dark meteorite with chrome rings falling inward, a carbon shaft and six points.', { shaft: 'carbon', joint: 'black', points: 6 }),
  lv(28, 'rare', cue('mesa-mirage', 'Mesa Mirage', 0, '', 'mesa', 'damascus', 'shagreen', col('#3a2a52', '#1a1226', '#f1dcae', '#ff8a4a', '#ffd27a'), 'Dusk-violet Damascus with orange mesas and a gold sun. A level reward.')),
  lv(35, 'epic', cue('jade-koi', 'Jade Koi', 0, '', 'koi', 'malachite', 'quilted', col('#2f8a6e', '#12302a', '#f6e6c0', '#f2c14e', '#fff1dc'), 'Golden koi on banded jade, an ivory collar and a quilted grip. A level reward.', { joint: 'ivory' })),
];

export const V20_FELTS: Item[] = [
  felt('sage-waffle', 'Sage Waffle', 500, 'rooftop', 'waffle', '#56704a', '#3c5234', 'Desert-sage cloth in a soft waffle weave of recessed squares.'),
  felt('shippo-jade', 'Shippo Jade', 625, 'harbor', 'shippo', '#2b725e', '#1e5446', 'Jade cloth printed with interlocking shippo circles, the seven treasures.'),
  felt('lagoon-ripstop', 'Lagoon Ripstop', 750, 'championship', 'ripstop', '#1f6f78', '#154e56', 'Lagoon-blue cloth in a fine weave crossed by a reinforced grid.'),
  felt('rust-bargello', 'Rust Bargello', 900, 'night-market', 'bargello', '#8a4a32', '#613222', 'Terracotta cloth worked in a stepped flame stitch.'),
  felt('emerald-fan', 'Emerald Fan', 1100, 'sunset-motel', 'decofan', '#1d6048', '#134232', 'Emerald cloth patterned with rows of art-deco fans.'),
  felt('navy-starfield', 'Navy Starfield', 1300, 'cedar-lodge', 'starfield', '#1f2f5a', '#152040', 'Midnight navy cloth with a sparse scatter of four-point stars.'),
  felt('oxblood-waffle', 'Oxblood Waffle', 1650, 'crown-room', 'waffle', '#6a2a30', '#4a1c22', 'Deep oxblood cloth in a supper-club waffle weave.'),
  felt('plum-nebula', 'Plum Nebula', 2000, 'aurora-club', 'starfield', '#4a2e6a', '#33204c', 'Nebula-plum cloth sprinkled with distant stars.'),
  felt('tidewater-stitch', 'Tidewater Stitch', 2300, 'seabreak-ferry', 'bargello', '#2a6a7a', '#1c4a56', 'Sea-teal cloth in a flame stitch that rolls like a swell.'),
  lv(24, 'rare', felt('graphite-fan', 'Graphite Fan', 0, '', 'decofan', '#3e4250', '#2a2d38', 'Graphite cloth with quiet deco fans. A level reward.')),
];

export const V20_BALLS: Item[] = [
  balls('koi-scale', 'Koi Scale', 700, 'bowling-annex', 'scale', { band: '#fffaf0', edge: '#f2c14e', spot: '#e8452c' }, 'Rows of koi scales, each edged in a gold line. Dot cue ball.', { cueBall: 'dot' }),
  balls('comet-smoke', 'Comet Smoke', 850, 'vinyl-room', 'smoke', { band: '#fbfbf7', edge: '#c8d2e0', spot: '#49e4ff' }, 'Pale smoke drifts through every ball like a comet tail. Ringed cue ball.', { cueBall: 'ring' }),
  balls('desert-geode', 'Desert Geode', 1000, 'brickworks', 'geode', { band: '#fffaf0', edge: '#3fb8a8', spot: '#c4572e' }, 'Cut geodes: agate bands ringing sparkling crystal hearts. Dot cue ball.', { cueBall: 'dot' }),
  balls('pearl-diver', 'Pearl Diver', 1250, 'rainline', 'nacre', { band: '#fbfffd', edge: '#ff9a8a', spot: '#ff7a6a' }, 'Mother of pearl flakes shimmer in pastel over every colour. Ringed cue ball.', { cueBall: 'ring', numerals: 'condensed' }),
  balls('champagne-chrome', 'Champagne Chrome', 1500, 'meridian', 'chrome', { band: '#fffcf2', edge: '#f2d48a', spot: '#c89a3a' }, 'Turned metal finish with two polished champagne rings. Ringed cue ball.', { cueBall: 'ring' }),
  balls('golden-mend', 'Golden Mend', 2000, 'ember-theater', 'kintsugi', { band: '#fffaf0', edge: '#f2c14e', spot: '#e8452c' }, 'Every ball cracked and mended in gold, kintsugi style. Dot cue ball.', { cueBall: 'dot' }),
  balls('satellite', 'Satellite', 2300, 'aurora-club', 'chrome', { band: '#ffffff', edge: '#d6e2f0', spot: '#49e4ff' }, 'Chrome satellite rings on a turned, anodised finish. Ringed cue ball.', { cueBall: 'ring', numerals: 'condensed' }),
  balls('sea-foam', 'Sea Foam', 2600, 'seabreak-ferry', 'smoke', { band: '#f6fffd', edge: '#3ad0c0', spot: '#ff7a6a' }, 'Foam wisps curl over a deep glossy body. Dot cue ball.', { cueBall: 'dot' }),
  balls('amethyst-geode', 'Amethyst Geode', 3200, 'rinkside-lounge', 'geode', { band: '#fdfaff', edge: '#b88ae0', spot: '#9a5ad0' }, 'Violet-rinded geodes with crystal hearts, condensed numerals. Ringed cue ball.', { cueBall: 'ring', numerals: 'condensed' }),
  lv(37, 'legend', balls('platinum-mend', 'Platinum Mend', 0, '', 'kintsugi', { band: '#ffffff', edge: '#e6ecf4', spot: '#7a8aa0' }, 'Cracks mended in platinum on every ball. A level reward.', { cueBall: 'ring', numerals: 'condensed' })),
];

export const V20_TRIMS: Item[] = [
  trim('rattan-cane', 'Rattan Cane', 875, 'night-market', 'rattan', '#b8864a', '#6a4420', '#f2e2b8', '#3fb8a8', 'Honey rattan woven in the open octagon of a cafe chair, with turquoise sights.', { sight: 'dot' }),
  trim('sea-copper', 'Sea Copper', 1150, 'sunset-motel', 'verdigris', '#b06a3a', '#5a2e18', '#f0d2ae', '#6ad8c0', 'Copper rails weathered to a sea-green patina, bright where hands have worn them.'),
  trim('turquoise-mosaic', 'Turquoise Mosaic', 1400, 'glasshouse', 'mosaic', '#2a7a74', '#164844', '#e8c99a', '#fff2d8', 'Turquoise tesserae set in pale grout, flecked with sandstone tiles.', { cap: 'square' }),
  trim('launch-stripe', 'Launch Stripe', 1800, 'marble-gallery', 'racing', '#20263a', '#0c1020', '#49e4ff', '#ffffff', 'Midnight rails with twin cyan racing stripes and chequered corners.', { sight: 'bar', cap: 'square' }),
  trim('oxblood-tufted', 'Oxblood Tufted', 2400, 'gilded-hotel', 'tufted', '#6a1e24', '#3a0e12', '#f2d48a', '#fff0c8', 'Buttoned oxblood leather in the Chesterfield style, champagne buttons and star sights.', { sight: 'star' }),
  trim('vermilion-lacquer', 'Vermilion Lacquer', 3300, 'clocktower-loft', 'piano', '#a82a1a', '#4a0e08', '#f2c14e', '#fff1dc', 'Mirror-gloss vermilion lacquer, gold caps and gold sights.', { sight: 'dot' }),
];

export const V20_CHALKS: Item[] = [
  chalk('turquoise', 'Turquoise Chalk', 375, 'rooftop', '#3fd8c8', 'Desert-turquoise chalk for a tip that matches the sky.'),
  chalk('nova-pink', 'Nova Pink', 450, 'skyline-arcade', '#ff5aa8', 'A hot pink chalk that glows on the tip.'),
  chalk('vermilion', 'Vermilion Chalk', 525, 'lantern-library', '#ff5a3a', 'Lacquer-red chalk for the koi garden.'),
];

export const V20_FERRULES: Item[] = [
  ferrule('coral', 'Coral Ferrule', 500, 'bowling-annex', '#ff8a7a', 'A polished coral-pink ferrule for any cue.'),
  ferrule('champagne', 'Champagne Ferrule', 575, 'crown-room', '#f2d48a', 'A champagne-gold ferrule for any cue.'),
  ferrule('ink', 'Ink Ferrule', 675, 'observatory', '#3a3a46', 'A deep ink-black ferrule for a sharp, dark finish.'),
];

export const V20_EMBLEMS: Item[] = [
  card('emblem', 'koi', 'Koi Circle', 800, 'harbor', 'koi', '#ff6a3a', '#14233a', '#fff1dc', 'Two koi chasing round a pond, nose to tail.'),
  card('emblem', 'mesa', 'Mesa Sunset', 850, 'cedar-lodge', 'mesa', '#ff9a4a', '#3a1a12', '#ffe0a0', 'A striped sun sinking behind desert mesas.'),
  card('emblem', 'fanfare', 'Fanfare', 950, 'crown-room', 'fanfare', '#f2d48a', '#10241c', '#fff6d8', 'An art-deco sunrise fan in champagne and emerald.'),
  lv(22, 'rare', card('emblem', 'planet', 'Ringed Planet', 0, '', 'planet', '#49e4ff', '#0d1330', '#ff9ad0', 'A ringed planet and its moon. A level reward.')),
];

export const V20_FRAMES: Item[] = [
  card('frame', 'stitch', 'Flame Stitch', 950, 'night-market', 'stitch', '#ff8a4a', '#3a1a12', '#3fd8c8', 'A stepped flame-stitch border in terracotta and turquoise.'),
  card('frame', 'deco', 'Deco Gate', 1150, 'gilded-hotel', 'deco', '#f2d48a', '#12241c', '#fff6d8', 'Stepped art-deco corners with a sunburst crest.'),
  card('frame', 'kintsugi', 'Golden Seam', 1250, 'lantern-library', 'kintsugi', '#f2c14e', '#16141a', '#fff1b8', 'A black lacquer border mended in gold.'),
  lv(31, 'epic', card('frame', 'orbit', 'Orbit Line', 0, '', 'orbit', '#49e4ff', '#0d1330', '#ff9ad0', 'Two orbits round the card with a planet on each. A level reward.')),
];

export const V20_ITEMS: Item[] = [...V20_CUES, ...V20_FELTS, ...V20_BALLS, ...V20_TRIMS, ...V20_CHALKS, ...V20_FERRULES, ...V20_EMBLEMS, ...V20_FRAMES];
