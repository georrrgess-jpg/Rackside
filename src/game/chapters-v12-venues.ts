/**
 * Rackside V12 "Beyond the Final" venues (owner: Venues). Four rooms past the Grand Arena, eight
 * levels past 30 so they open one by one, 12 rivals, 24 cue finishes, 8 ball sets, 8 felts, 4 trims,
 * four cups and two District Tours. Declarative, keyed by stable IDs and appended to the shared
 * tables in data.ts exactly like chapters10.ts. Drills live in drills12.ts.
 *
 * Reward routes per venue (the V8 contract, all first-award, granted once from saved facts):
 *   shop: three cues, one ball set, one felt
 *   last rival's first eligible win: rival cue (Rival.reward)
 *   first cup title: cup cue + cup ball set (+ trophy)
 *   beat all three local rivals: earned felt
 *   complete the venue ledger (3 rivals, cup, 2 drills): trim
 *   District Tour stop at 2+ points: Tour cue
 * Levels 31-38 pay LEVEL_COINS once each like every level from 18 on (chapters10.ts); the four
 * even levels carry a cosmetic and the four odd levels open a room, so no level is empty.
 */
import type { Venue, Rival, Item, Cup } from './data';
import type { AiProfile } from '../core/ai';
import { cupDef, tourPatches, type Tour } from './chapters8';

/** levels 31-38: LEVELS[n-1] = LEVELS[n-2] + 500 + 25(n-17), deltas 850 -> 1025 */
export const V12_LEVELS = [14675, 15550, 16450, 17375, 18325, 19300, 20300, 21325];
/** the first level past the V10 curve */
export const V12_FIRST_LEVEL = 31;

export const V12_VENUE_IDS = ['monorail-lounge', 'sapphire-vault', 'caldera-lounge', 'pinnacle-hall'] as const;

/** room palette for menus and arrival cards; never used for the playable felt */
export const V12_ROOM: Record<string, { bg: string; ink: string; accent: string; glow: string }> = {
  'monorail-lounge': { bg: '#0a1e22', ink: '#e8fffa', accent: '#46d6c0', glow: '#ffb347' },
  'sapphire-vault': { bg: '#0a1428', ink: '#eaf1ff', accent: '#5a9aff', glow: '#ffd76a' },
  'caldera-lounge': { bg: '#1c0e0a', ink: '#fff0e4', accent: '#ff6a3a', glow: '#ffb070' },
  'pinnacle-hall': { bg: '#1a1624', ink: '#fffaf0', accent: '#f4d27a', glow: '#fff0c0' },
};

export const V12_VENUES: Venue[] = [
  { id: 'monorail-lounge', name: 'Monorail Lounge', xp: 14675, blurb: 'A night-train lounge car: mint glass, brass rails and the skyline streaking past.', opens: 'Vesper, Tarn and Ilse, two drills, the Last Train Classic and the Monorail shelf.', art: 'venue_monorail', rivals: ['vesper', 'tarn', 'ilse'], cup: 'last-train-classic', accent: '#46d6c0' },
  { id: 'sapphire-vault', name: 'Sapphire Vault', xp: 16450, blurb: 'A private club behind an open bank vault door: sapphire light, brass deposit boxes and one lamp.', opens: 'Corvin, Brigid and Halden, two drills, the Bullion Open and the Vault shelf.', art: 'venue_vault', rivals: ['corvin', 'brigid', 'halden'], cup: 'bullion-open', accent: '#5a9aff' },
  { id: 'caldera-lounge', name: 'Caldera Lounge', xp: 18325, blurb: 'A resort cut into black basalt, with lava-light under the glass floor and steam in the air.', opens: 'Ashe, Talon and Ysolde, two drills, the Caldera Classic and the Caldera shelf.', art: 'venue_caldera', rivals: ['ashe', 'talon', 'ysolde'], cup: 'caldera-classic', accent: '#ff6a3a' },
  { id: 'pinnacle-hall', name: 'The Pinnacle', xp: 20300, blurb: 'The world final above the clouds: white marble, a glass roof and one table in the last of the sun.', opens: 'Leander, Delphine and Octavia, two drills, the World Final and the Pinnacle shelf.', art: 'venue_pinnacle', rivals: ['leander', 'delphine', 'octavia'], cup: 'world-final', accent: '#f4d27a' },
];

const ai = (aim: number, o: Partial<AiProfile> = {}): AiProfile => ({ aim, psig: 0.06, brk: 0.8, look: 5, pos: 0.6, safe: 0.18, sTry: 8, bank: 0.8, spin: true, power: 1, ...o });

/**
 * The curve continues from Ezra (aim 0.016, pace 0.024, safe 0.36, sTry 20). Aim error is already
 * below what separates players, so the late climb comes from tighter pace (psig 0.026 -> 0.014),
 * harder defence (safe, sTry), deeper look-ahead, sharper breaks and a still smaller aim error
 * (0.0158 -> 0.0085). Rivals rise inside each venue and every venue rises past the last. Tags are
 * Rival Files IDs and each agrees with the profile numbers (see RIVAL_TAGS); tests/v12-venues.test.ts
 * checks both the order and the agreement.
 */
export const V12_RIVALS: Rival[] = [
  // Monorail Lounge: rail routes, pace and timetables
  { id: 'vesper', name: 'Vesper', venue: 'monorail-lounge', tag: 'Window seat', traits: ['Rail routes', 'Safe exits'], tags: ['rail-position', 'two-way'], style: 'Rides the rails for every route and always keeps a safe way out of the shot.', portrait: 'rival_vesper', color: '#46d6c0', ai: ai(0.0158, { psig: 0.026, brk: 0.45, look: 8, pos: 1, safe: 0.3, sTry: 18, bank: 1.35 }) },
  { id: 'tarn', name: 'Tarn', venue: 'monorail-lounge', tag: 'Conductor', traits: ['Hard breaks', 'Firm pace'], tags: ['break', 'firm-speed'], style: 'Runs the table to the minute: a hard break, firm pace and no time wasted.', portrait: 'rival_tarn', color: '#ffb347', ai: ai(0.0154, { psig: 0.025, brk: 0.4, power: 1.1, look: 8, pos: 1, safe: 0.3, sTry: 18, bank: 1.1 }) },
  { id: 'ilse', name: 'Ilse', venue: 'monorail-lounge', tag: 'Station master', traits: ['Full-table patterns', 'Sure closeouts'], tags: ['patterns', 'closeouts'], style: 'Knows when every ball departs and closes the rack on the minute.', portrait: 'rival_ilse', color: '#7ad6c8', reward: 'cue-ilses-timetable', ai: ai(0.015, { psig: 0.022, brk: 0.45, look: 8, pos: 1, safe: 0.34, sTry: 20, bank: 1.2, combo: true, thin: 0.2 }) },
  // Sapphire Vault: combinations and locked-down defence
  { id: 'corvin', name: 'Corvin', venue: 'sapphire-vault', tag: 'Locksmith', traits: ['Combinations', 'Breakouts'], tags: ['combos', 'breakouts'], style: 'Picks the lock on a tied-up cluster with a combination nobody else sees.', portrait: 'rival_corvin', color: '#5a9aff', ai: ai(0.0145, { psig: 0.024, brk: 0.45, combo: true, look: 8, pos: 0.98, safe: 0.32, sTry: 18, bank: 1.1, thin: 0.1 }) },
  { id: 'brigid', name: 'Brigid', venue: 'sapphire-vault', tag: 'Teller', traits: ['Snookers', 'Kick escapes'], tags: ['traps', 'kicks'], style: 'Counts every ball twice, hides the cue ball behind a blocker and kicks out of whatever you leave.', portrait: 'rival_brigid', color: '#c8793a', ai: ai(0.014, { psig: 0.024, brk: 0.45, safe: 0.46, sTry: 22, bank: 1.5, pos: 1, look: 8 }) },
  { id: 'halden', name: 'Halden', venue: 'sapphire-vault', tag: 'Vault keeper', traits: ['Total defence', 'Cold closeouts'], tags: ['traps', 'closeouts', 'combos'], style: 'Locks the table behind him. Miss once and the door does not open again.', portrait: 'rival_halden', color: '#ffd76a', reward: 'cue-haldens-combination', ai: ai(0.0132, { psig: 0.02, brk: 0.42, look: 8, pos: 1, safe: 0.42, sTry: 22, bank: 1.3, combo: true, thin: 0.15 }) },
  // Caldera Lounge: soft touch, hard breaks and thin cuts
  { id: 'ashe', name: 'Ashe', venue: 'caldera-lounge', tag: 'Ash fall', traits: ['Stun leaves', 'Soft touch'], tags: ['stun', 'soft-speed'], style: 'Lays the cue ball down like ash: soft stun position and nothing wasted.', portrait: 'rival_ashe', color: '#ff8a5a', ai: ai(0.0125, { psig: 0.02, brk: 0.45, power: 0.9, look: 8, pos: 1, safe: 0.36, sTry: 20, bank: 1.2 }) },
  { id: 'talon', name: 'Talon', venue: 'caldera-lounge', tag: 'Eruption', traits: ['Power breaks', 'Firm combinations'], tags: ['break', 'firm-speed', 'combos'], style: 'Blows the rack apart, then drives the combination home at full pace.', portrait: 'rival_talon', color: '#ff6a3a', ai: ai(0.012, { psig: 0.022, brk: 0.35, power: 1.12, combo: true, look: 8, pos: 1, safe: 0.34, sTry: 20, bank: 1.3 }) },
  { id: 'ysolde', name: 'Ysolde', venue: 'caldera-lounge', tag: 'Caldera keeper', traits: ['Long cuts', 'Complete game'], tags: ['cuts', 'patterns', 'closeouts'], style: 'Rules the crater: thin cuts, deep patterns and a cold finish.', portrait: 'rival_ysolde', color: '#ffb070', reward: 'cue-ysoldes-glass', ai: ai(0.0112, { psig: 0.018, brk: 0.4, thin: 0, look: 8, pos: 1, safe: 0.4, sTry: 22, bank: 1.3, combo: true }) },
  // The Pinnacle: banks, whole-rack reading and the world champion
  { id: 'leander', name: 'Leander', venue: 'pinnacle-hall', tag: 'Summit climber', traits: ['Banks', 'Rail position'], tags: ['banks', 'rail-position'], style: 'Climbs straight up the cushions: banks from anywhere and cue-ball routes nobody else tries.', portrait: 'rival_leander', color: '#f4d27a', ai: ai(0.0105, { psig: 0.018, brk: 0.4, bank: 2, look: 8, pos: 1, safe: 0.38, sTry: 22, combo: true, thin: 0.1 }) },
  { id: 'delphine', name: 'Delphine', venue: 'pinnacle-hall', tag: 'Oracle', traits: ['Snookers', 'Two-way patterns'], tags: ['traps', 'two-way', 'patterns'], style: 'Reads the whole rack before the break and hands you the table only when it is already lost.', portrait: 'rival_delphine', color: '#fff0c0', ai: ai(0.0098, { psig: 0.016, brk: 0.4, safe: 0.46, sTry: 24, bank: 1.4, look: 8, pos: 1, combo: true, thin: 0.15 }) },
  { id: 'octavia', name: 'Octavia', venue: 'pinnacle-hall', tag: 'World champion', traits: ['Complete game', 'No weaknesses'], tags: ['patterns', 'safeties', 'combos'], style: 'The reigning world champion. No weakness in the numbers and no nerves in the stroke.', portrait: 'rival_octavia', color: '#ffe08a', reward: 'cue-octavias-crown', ai: ai(0.0085, { psig: 0.014, brk: 0.35, safe: 0.48, sTry: 24, bank: 1.5, look: 8, pos: 1, combo: true, thin: 0 }) },
];

// ---------------------------------------------------------------- cues
type C = Record<string, string>;
type X = Pick<Item, 'shaft' | 'points' | 'joint' | 'sleeve'>;
const cue = (id: string, name: string, venue: string, price: number, pattern: string, mat: string, grip: string, colors: C, desc: string, x: X = {}, earn?: Item['earn']): Item => ({ id, name, slot: 'cue', price, venue, desc, pattern, mat, grip, colors, ...x, earn });
/** shelf prices continue the V10 curve (+50 per venue tier) */
const PRICES: Record<string, { cues: [number, number, number]; balls: number; felt: number }> = {
  'monorail-lounge': { cues: [1025, 1475, 2050], balls: 1475, felt: 1000 },
  'sapphire-vault': { cues: [1075, 1550, 2150], balls: 1550, felt: 1050 },
  'caldera-lounge': { cues: [1125, 1625, 2250], balls: 1625, felt: 1100 },
  'pinnacle-hall': { cues: [1175, 1700, 2350], balls: 1700, felt: 1150 },
};
export const V12_PRICES = PRICES;
const P = (v: string, i: number) => PRICES[v].cues[i];
const rv = (id: string, name: string): Item['earn'] => ({ kind: 'rival', id, text: `Win a rack against ${name}` });
const cp = (id: string, name: string): Item['earn'] => ({ kind: 'cup', id, text: `Win the ${name}` });
const tr = (tour: string, stop: number, tourName: string, venueName: string): Item['earn'] => ({ kind: 'tour', id: `${tour}:${stop}`, text: `Score 2+ points at the ${venueName} stop of ${tourName}` });
const lv = (n: number): Item['earn'] => ({ kind: 'level', id: String(n), text: `Reach level ${n}` });
const col = (butt: string, wrap: string, shaft: string, accent: string, accent2?: string): C => (accent2 ? { butt, wrap, shaft, accent, accent2 } : { butt, wrap, shaft, accent });

/** each venue row: three shop cues, rival cue, cup cue, Tour cue (in that order) */
export const V12_CUES: Item[] = [
  // Monorail Lounge
  cue('cue-platform-edge', 'Platform Edge', 'monorail-lounge', P('monorail-lounge', 0), 'bands', 'teak', 'nylon', col('#1c6a64', '#08201e', '#f3e0b8', '#46d6c0'), 'Mint-lacquered teak with a platform-edge safety band.'),
  cue('cue-transit-pass', 'Transit Pass', 'monorail-lounge', P('monorail-lounge', 1), 'tile', 'glass', 'woven', col('#2a4a4c', '#0a1a1c', '#f1dcae', '#ffb347', '#46d6c0'), 'Smoked glass punched like a transit pass, with a woven grip.', { joint: 'brass' }),
  cue('cue-third-rail', 'Third Rail', 'monorail-lounge', P('monorail-lounge', 2), 'rivet', 'carbon', 'stacked', col('#12181a', '#080c0e', '#18181c', '#46d6c0', '#ffb347'), 'Carbon from tip to butt with six mint points and riveted rings.', { shaft: 'carbon', points: 6 }),
  cue('cue-ilses-timetable', "Ilse's Timetable", 'monorail-lounge', -1, 'sequence', 'zebra', 'velvet', col('#2a2a2e', '#0c1416', '#f4e2bc', '#7ad6c8', '#ffb347'), 'Signature cue of the Monorail Lounge.', { joint: 'ivory' }, rv('ilse', 'Ilse')),
  cue('cue-last-train', 'Last Train', 'monorail-lounge', -1, 'marquee', 'koa', 'stacked', col('#8a5a2a', '#1c120a', '#f4e2bc', '#ffb347', '#e8fffa'), 'Last Train Classic title cue.', { points: 4 }, cp('last-train-classic', 'Last Train Classic')),
  cue('cue-express-whistle', 'Express Whistle', 'monorail-lounge', -1, 'wave', 'lacquer', 'nylon', col('#0a1e22', '#050e10', '#f3e0b8', '#46d6c0', '#e8fffa'), 'Tour cue of the Monorail Lounge.', {}, tr('night-express', 0, 'Night Express', 'Monorail Lounge')),
  // Sapphire Vault
  cue('cue-brass-box', 'Brass Box', 'sapphire-vault', P('sapphire-vault', 0), 'frames', 'metal', 'nylon', col('#b88a3a', '#1c140a', '#f1dcae', '#2a4a8a', '#ffd76a'), 'Brushed brass ruled with deposit-box frames.'),
  cue('cue-combination-dial', 'Combination Dial', 'sapphire-vault', P('sapphire-vault', 1), 'rings', 'lacquer', 'velvet', col('#14285a', '#08102a', '#f4e2bc', '#ffd76a', '#5a9aff'), 'Sapphire lacquer with dial rings and an ivory joint.', { joint: 'ivory' }),
  cue('cue-sapphire-seal', 'Sapphire Seal', 'sapphire-vault', P('sapphire-vault', 2), 'crest', 'stone', 'woven', col('#d8dcec', '#14203a', '#f4e4c0', '#2a4a9a', '#ffd76a'), 'Pale vault stone with a sapphire seal and four gold points.', { points: 4 }),
  cue('cue-haldens-combination', "Halden's Combination", 'sapphire-vault', -1, 'diamond', 'ebony', 'woven', col('#0a1020', '#050810', '#f1dcae', '#ffd76a', '#5a9aff'), 'Signature cue of the Sapphire Vault.', { points: 6 }, rv('halden', 'Halden')),
  cue('cue-bullion-bar', 'Bullion Bar', 'sapphire-vault', -1, 'deco', 'metal', 'rope', col('#e0b858', '#1c1408', '#f4e4c0', '#0a1428', '#fff0b0'), 'Bullion Open title cue.', { joint: 'black' }, cp('bullion-open', 'Bullion Open')),
  cue('cue-night-deposit', 'Night Deposit', 'sapphire-vault', -1, 'dots', 'ebony', 'nylon', col('#101a30', '#080c18', '#f1dcae', '#5a9aff', '#ffd76a'), 'Tour cue of the Sapphire Vault.', {}, tr('night-express', 1, 'Night Express', 'Sapphire Vault')),
  // Caldera Lounge
  cue('cue-basalt-column', 'Basalt Column', 'caldera-lounge', P('caldera-lounge', 0), 'slate', 'stone', 'rope', col('#3a3e44', '#16181c', '#f1dcae', '#ff6a3a'), 'Hexagonal basalt grey with a single ember ring.'),
  cue('cue-lava-vein', 'Lava Vein', 'caldera-lounge', P('caldera-lounge', 1), 'vein', 'ebony', 'linen', col('#1a1210', '#0a0606', '#f1dcae', '#ff6a3a', '#ffb070'), 'Black ebony cracked with glowing lava veins.'),
  cue('cue-obsidian-edge', 'Obsidian Edge', 'caldera-lounge', P('caldera-lounge', 2), 'chevron', 'carbon', 'woven', col('#0c0c10', '#050507', '#18181c', '#ff6a3a', '#ffb070'), 'Volcanic-glass carbon with ember chevrons and four points.', { shaft: 'carbon', points: 4 }),
  cue('cue-ysoldes-glass', "Ysolde's Glass", 'caldera-lounge', -1, 'route', 'glass', 'velvet', col('#4a1a10', '#1a0a06', '#f4e2bc', '#ffb070', '#ff6a3a'), 'Signature cue of the Caldera Lounge.', { joint: 'brass' }, rv('ysolde', 'Ysolde')),
  cue('cue-caldera-crown', 'Caldera Crown', 'caldera-lounge', -1, 'crown', 'koa', 'wrapless', col('#7a3a1a', '#7a3a1a', '#f4e4c0', '#ff6a3a', '#ffe0b0'), 'Caldera Classic title cue.', { points: 6 }, cp('caldera-classic', 'Caldera Classic')),
  cue('cue-steam-line', 'Steam Line', 'caldera-lounge', -1, 'bubbles', 'lacquer', 'linen', col('#2a1a18', '#120a08', '#f1dcae', '#ffb070', '#e8e0d8'), 'Tour cue of the Caldera Lounge.', {}, tr('summit-series', 0, 'Summit Series', 'Caldera Lounge')),
  // The Pinnacle
  cue('cue-sunlit-ash', 'Sunlit Ash', 'pinnacle-hall', P('pinnacle-hall', 0), 'grain', 'ash', 'stacked', col('#f0e2c0', '#3a2a14', '#f4e4c0', '#f4d27a'), 'Sun-bleached ash with stacked leather rings.'),
  cue('cue-cloud-line', 'Cloud Line', 'pinnacle-hall', P('pinnacle-hall', 1), 'stripe', 'glass', 'velvet', col('#e8f0fa', '#2a3248', '#f4e4c0', '#f4d27a', '#ffffff'), 'Cloud-white glass with a gold horizon line.'),
  cue('cue-marble-peak', 'Marble Peak', 'pinnacle-hall', P('pinnacle-hall', 2), 'vein', 'stone', 'stacked', col('#f4efe6', '#2a2430', '#f4e4c0', '#c8a040', '#8a7a9a'), 'White marble veined in gold, with six spliced points.', { points: 6 }),
  cue('cue-octavias-crown', "Octavia's Crown", 'pinnacle-hall', -1, 'crest', 'metal', 'velvet', col('#f4d27a', '#1a1624', '#f4e4c0', '#1a1624', '#fffaf0'), 'Signature cue of the Pinnacle.', { joint: 'ivory', points: 4 }, rv('octavia', 'Octavia')),
  cue('cue-world-final', 'World Final', 'pinnacle-hall', -1, 'eight', 'metal', 'leather', col('#fffaf0', '#1a1624', '#f4e4c0', '#f4d27a', '#1a1624'), 'World Final title cue.', { points: 6, joint: 'brass' }, cp('world-final', 'World Final')),
  cue('cue-summit-flag', 'Summit Flag', 'pinnacle-hall', -1, 'flags', 'birch', 'woven', col('#efe6d0', '#2a2438', '#f4e4c0', '#c8303a', '#f4d27a'), 'Tour cue of the Pinnacle.', {}, tr('summit-series', 1, 'Summit Series', 'The Pinnacle')),
];

// ---------------------------------------------------------------- ball sets
type BX = Pick<Item, 'cueBall' | 'numerals'>;
const balls = (id: string, name: string, venue: string, price: number, finish: string, colors: C, desc: string, x: BX = {}, earn?: Item['earn']): Item => ({ id, name, slot: 'balls', price, venue, desc, pattern: finish, colors, ...x, earn });
export const V12_BALLS: Item[] = [
  balls('balls-night-window', 'Night Window', 'monorail-lounge', PRICES['monorail-lounge'].balls, 'lacquer', { band: '#f2fffb', edge: '#46d6c0', spot: '#46d6c0' }, 'Deep lacquer with a mint band edge and a ringed cue ball.', { cueBall: 'ring', numerals: 'condensed' }),
  balls('balls-last-train-glass', 'Last Train Glass', 'monorail-lounge', -1, 'glass', { band: '#f2fffc', edge: '#ffb347' }, 'Last Train Classic set: frosted glass with a headlamp-amber edge.', { cueBall: 'dot' }, cp('last-train-classic', 'Last Train Classic')),
  balls('balls-deposit-satin', 'Deposit Satin', 'sapphire-vault', PRICES['sapphire-vault'].balls, 'satin', { band: '#f6f2e6', edge: '#ffd76a', pin: '#1b3f7a' }, 'Low-sheen satin with a gold edge and a sapphire pinstripe.', { numerals: 'condensed' }),
  balls('balls-sapphire-cut', 'Sapphire Cut', 'sapphire-vault', -1, 'crystal', { band: '#eef4ff', spot: '#5a9aff' }, 'Bullion Open set: cut crystal facets with sapphire cue-ball marks.', { cueBall: 'ring' }, cp('bullion-open', 'Bullion Open')),
  balls('balls-basalt-chip', 'Basalt Chip', 'caldera-lounge', PRICES['caldera-lounge'].balls, 'seastone', { band: '#f4f0ea', edge: '#ff6a3a' }, 'Fine volcanic grain with an ember band edge.'),
  balls('balls-lava-agate', 'Lava Agate', 'caldera-lounge', -1, 'agate', { band: '#fff4ea', spot: '#ff6a3a' }, 'Caldera Classic set: banded agate with ember cue-ball dots.', { cueBall: 'dot' }, cp('caldera-classic', 'Caldera Classic')),
  balls('balls-summit-enamel', 'Summit Enamel', 'pinnacle-hall', PRICES['pinnacle-hall'].balls, 'enamel', { band: '#fffdf6', edge: '#f4d27a' }, 'Bright enamel with a gold band edge and condensed numerals.', { numerals: 'condensed' }),
  balls('balls-world-gold', 'World Gold', 'pinnacle-hall', -1, 'goldleaf', { band: '#fffaf0', pin: '#1a1624', spot: '#c8203a' }, 'World Final set: gold leaf with a midnight pinstripe and a red-ringed cue ball.', { cueBall: 'ring', numerals: 'condensed' }, cp('world-final', 'World Final')),
];
/** cup ball sets granted with the first title */
export const V12_CUP_BALLS: Record<string, string> = Object.fromEntries(V12_BALLS.filter((b) => b.earn?.kind === 'cup').map((b) => [b.earn!.id, b.id]));

// ---------------------------------------------------------------- felts and trims
const felt = (id: string, name: string, venue: string, price: number, f: string, dark: string, weave: string, desc: string, earn?: Item['earn']): Item => ({ id, name, slot: 'felt', price, venue, desc, pattern: weave, colors: { felt: f, dark }, earn });
const all3 = (v: string, name: string): Item['earn'] => ({ kind: 'rivals', id: v, text: `Beat all three ${name} rivals` });
/** felt lightness stays inside the shipped 0.17-0.42 range (tests/v12-venues.test.ts) */
export const V12_FELTS: Item[] = [
  felt('felt-night-line', 'Night Line', 'monorail-lounge', PRICES['monorail-lounge'].felt, '#1c5f66', '#134349', 'speed', 'Deep teal speed cloth, the color of the window glass at night.'),
  felt('felt-platform-mint', 'Platform Mint', 'monorail-lounge', -1, '#2a6a58', '#1d4c3f', 'fine', 'Cool mint tournament cloth.', all3('monorail-lounge', 'Monorail Lounge')),
  felt('felt-deposit-blue', 'Deposit Blue', 'sapphire-vault', PRICES['sapphire-vault'].felt, '#1b3f7a', '#122c58', 'tweed', 'Sapphire tweed from behind the vault door.'),
  felt('felt-bullion-green', 'Bullion Green', 'sapphire-vault', -1, '#2a5a3a', '#1d4128', 'baize', 'Banker-green baize.', all3('sapphire-vault', 'Sapphire Vault')),
  felt('felt-basalt-grey', 'Basalt Grey', 'caldera-lounge', PRICES['caldera-lounge'].felt, '#3e464c', '#2a3035', 'twill', 'Cool basalt twill that lets every ball stand out.'),
  felt('felt-hot-spring-teal', 'Hot Spring Teal', 'caldera-lounge', -1, '#1f6a6e', '#154d50', 'wool', 'Mineral-pool teal wool.', all3('caldera-lounge', 'Caldera Lounge')),
  felt('felt-cloud-blue', 'Cloud Blue', 'pinnacle-hall', PRICES['pinnacle-hall'].felt, '#2c5f9a', '#1f4673', 'fine', 'Open-sky blue, tournament fine.'),
  felt('felt-sunlit-jade', 'Sunlit Jade', 'pinnacle-hall', -1, '#237a5e', '#195844', 'herringbone', 'Warm jade herringbone for the last table in the city.', all3('pinnacle-hall', 'The Pinnacle')),
];
type TX = Pick<Item, 'sight' | 'cap'>;
const trim = (id: string, name: string, venue: string, colors: C, desc: string, vname: string, x: TX = {}): Item => ({ id, name, slot: 'trim', price: -1, venue, desc, colors, ...x, earn: { kind: 'ledger', id: venue, text: `Complete ${vname}` } });
export const V12_TRIMS: Item[] = [
  trim('trim-monorail-glass', 'Monorail Glass', 'monorail-lounge', { wood: '#1c6a64', wood2: '#0e3a36', metal: '#d8b070', dia: '#46d6c0' }, 'Mint lacquer with brass caps and bar sights.', 'the Monorail Lounge', { sight: 'bar', cap: 'square' }),
  trim('trim-vault-steel', 'Vault Steel', 'sapphire-vault', { wood: '#8a96a8', wood2: '#4a5262', metal: '#ffd76a', dia: '#5a9aff' }, 'Brushed vault steel with gold caps and sapphire sights.', 'the Sapphire Vault', { sight: 'diamond' }),
  trim('trim-basalt-ember', 'Basalt Ember', 'caldera-lounge', { wood: '#2a2a2e', wood2: '#121214', metal: '#ff6a3a', dia: '#ffb070' }, 'Black basalt rail with ember square caps and dot sights.', 'the Caldera Lounge', { sight: 'dot', cap: 'square' }),
  trim('trim-pinnacle-ivory', 'Pinnacle Ivory', 'pinnacle-hall', { wood: '#f0e8d8', wood2: '#b8ac94', metal: '#f4d27a', dia: '#1a1624' }, 'Ivory rail with gold caps and midnight star sights.', 'The Pinnacle', { sight: 'star' }),
];

// ---------------------------------------------------------------- level rewards (levels 31-38)
const card = (id: string, name: string, slot: 'frame' | 'emblem', pattern: string, a: string, b: string, c: string, desc: string, earn: Item['earn']): Item => ({ id, name, slot, price: -1, venue: 'neighborhood', desc, pattern, colors: { a, b, c }, earn });
export const V12_LEVEL_ITEMS: Item[] = [
  { id: 'chalk-level-32', name: 'Platinum Dust', slot: 'chalk', price: -1, venue: 'neighborhood', desc: 'Pale platinum chalk for reaching level 32. Colors your cue tip.', colors: { tip: '#d8e4f0' }, earn: lv(32) },
  { id: 'ferrule-level-34', name: 'Moonstone', slot: 'ferrule', price: -1, venue: 'neighborhood', desc: 'A pale moonstone ferrule for reaching level 34.', colors: { ferrule: '#e6e2f2' }, earn: lv(34) },
  card('frame-level-36', 'Summit Line', 'frame', 'brushed', '#f4d27a', '#1a1624', '#fffaf0', 'Player-card frame for reaching level 36.', lv(36)),
  { id: 'trim-level-38', name: 'Summit Rails', slot: 'trim', price: -1, venue: 'neighborhood', desc: 'Midnight rails with gold caps and dot sights, for reaching level 38.', colors: { wood: '#1a1624', wood2: '#0a0812', metal: '#f4d27a', dia: '#fffaf0' }, sight: 'dot', cap: 'square', earn: lv(38) },
  card('emblem-level-38', 'Pinnacle Crest', 'emblem', 'crest', '#fffaf0', '#1a1624', '#f4d27a', 'Player-card emblem for reaching level 38.', lv(38)),
];

// ---------------------------------------------------------------- cups
const N = Object.fromEntries(V12_RIVALS.map((r) => [r.id, r.name]));
export const V12_CUPS: Cup[] = [
  cupDef('last-train-classic', 'Last Train Classic', 'monorail-lounge', [['tarn', 1], ['ilse', 2]], 'pro', 60, 'Last Train Cup', 'cue-last-train', N),
  cupDef('bullion-open', 'Bullion Open', 'sapphire-vault', [['brigid', 1], ['halden', 3]], 'pro', 45, 'Bullion Cup', 'cue-bullion-bar', N),
  cupDef('caldera-classic', 'Caldera Classic', 'caldera-lounge', [['talon', 1], ['ysolde', 3]], 'pro', 45, 'Caldera Cup', 'cue-caldera-crown', N),
  cupDef('world-final', 'World Final', 'pinnacle-hall', [['delphine', 2], ['octavia', 3]], 'pro', 45, 'World Final Trophy', 'cue-world-final', N),
];

// ---------------------------------------------------------------- District Tours
export const V12_TOURS: Tour[] = [
  {
    id: 'night-express',
    name: 'Night Express',
    opensWith: ['monorail-lounge', 'sapphire-vault'],
    guideMax: 'short',
    blurb: 'The monorail, the vault and one more rack under the dome.',
    stops: [
      { venue: 'monorail-lounge', rival: 'vesper', bonus: { kind: 'escape' }, guest: false },
      { venue: 'sapphire-vault', rival: 'corvin', bonus: { kind: 'combo' }, guest: false },
      { venue: 'observatory', rival: 'ada', bonus: { kind: 'eight' }, guest: true },
    ],
  },
  {
    id: 'summit-series',
    name: 'Summit Series',
    opensWith: ['caldera-lounge', 'pinnacle-hall'],
    guideMax: 'short',
    blurb: 'Lava-light, then the top of the world, with the arena to finish.',
    stops: [
      { venue: 'caldera-lounge', rival: 'ashe', bonus: { kind: 'safety' }, guest: false },
      { venue: 'pinnacle-hall', rival: 'leander', bonus: { kind: 'bank' }, guest: false },
      { venue: 'grand-arena', rival: 'rio', bonus: { kind: 'eight' }, guest: true },
    ],
  },
];
const V12_PATCH_COLORS: Record<string, [string, string]> = {
  'night-express': ['#46d6c0', '#0a1428'],
  'summit-series': ['#f4d27a', '#1c0e0a'],
};
export const V12_TOUR_PATCHES: Item[] = tourPatches(V12_TOURS, V12_PATCH_COLORS);
/** one card frame per new Tour, earned with its Gold patch */
export const V12_TOUR_FRAMES: Item[] = V12_TOURS.map((t) => {
  const [a, b] = V12_PATCH_COLORS[t.id];
  return { id: `frame-tour-${t.id}`, name: `${t.name} Frame`, slot: 'frame' as const, price: -1, venue: t.opensWith[0], desc: `Player-card frame earned with the ${t.name} Gold patch.`, pattern: t.id === 'night-express' ? 'circuit' : 'brushed', colors: { a, b, c: '#fff4e0' }, earn: { kind: 'tour' as const, id: `${t.id}:gold`, text: `Earn the ${t.name} Gold patch` } };
});

/** every item V12 venues add (wired into ITEMS in data.ts) */
export const V12_VENUE_ITEMS: Item[] = [...V12_CUES, ...V12_BALLS, ...V12_FELTS, ...V12_TRIMS, ...V12_LEVEL_ITEMS, ...V12_TOUR_PATCHES, ...V12_TOUR_FRAMES];
