/**
 * Rackside V10 "Pro Finish" content: levels 18-30 with level rewards, six late venues, 18 rivals,
 * 37 cue finishes, 12 ball sets, 12 felts, 7 trims, chalk and ferrule lines, 6 card frames,
 * six cups and three District Tours. Declarative, keyed by stable IDs and appended to the shared
 * tables in data.ts exactly like chapters8.ts. Drills live in drills10.ts.
 *
 * Reward routes per venue (the V8 contract, all first-award, granted once from saved facts):
 *   shop: three cues, one ball set, one felt
 *   last rival's first eligible win: rival cue (Rival.reward)
 *   first cup title: cup cue + cup ball set (+ trophy)
 *   beat all three local rivals: earned felt
 *   complete the venue ledger (3 rivals, cup, 2 drills): trim
 *   District Tour stop at 2+ points: Tour cue
 * Level rewards (earn kind 'level', id = level) are granted from saved XP; every level from 18 on
 * also pays LEVEL_COINS once, and each MASTERY_XP past level 30 pays one Club Mastery star.
 */
import type { Venue, Rival, Item, Cup } from './data';
import type { AiProfile } from '../core/ai';
import { cupDef, tourPatches, type Tour } from './chapters8';

/** levels 18-30: LEVELS[n-1] = LEVELS[n-2] + 500 + 25(n-17), deltas 525 -> 825 */
export const V10_LEVELS = [5575, 6125, 6700, 7300, 7925, 8575, 9250, 9950, 10675, 11425, 12200, 13000, 13825];
/** one-time coins for reaching each level from 18 to 30 */
export const LEVEL_COINS = 200;
/** the first level that pays LEVEL_COINS (levels 1-17 never paid coins) */
export const FIRST_PAID_LEVEL = 18;
/** past the last level, every MASTERY_XP grants a Club Mastery star worth MASTERY_COINS */
export const MASTERY_XP = 1000;
export const MASTERY_COINS = 100;

export const V10_VENUE_IDS = ['lantern-library', 'rinkside-lounge', 'clocktower-loft', 'observatory', 'lighthouse-keep', 'grand-arena'] as const;

/** room palette for menus and arrival cards; never used for the playable felt */
export const V10_ROOM: Record<string, { bg: string; ink: string; accent: string; glow: string }> = {
  'lantern-library': { bg: '#1a2418', ink: '#f4ecd8', accent: '#3f8a5a', glow: '#e8c46a' },
  'rinkside-lounge': { bg: '#0e1c26', ink: '#eef8ff', accent: '#7fc8e8', glow: '#e84a4a' },
  'clocktower-loft': { bg: '#1e1610', ink: '#fff0d8', accent: '#d89a3a', glow: '#ffd27a' },
  observatory: { bg: '#0c1024', ink: '#e8ecff', accent: '#c88a5a', glow: '#9ab0ff' },
  'lighthouse-keep': { bg: '#16201e', ink: '#f2f4ee', accent: '#e8d27a', glow: '#fff4c0' },
  'grand-arena': { bg: '#0a0a10', ink: '#ffffff', accent: '#c8203a', glow: '#d8dce8' },
};

export const V10_VENUES: Venue[] = [
  { id: 'lantern-library', name: 'Lantern Library', xp: 5575, blurb: "Mahogany stacks, green banker's lamps and an oxblood reading room after closing.", opens: 'Wren, Theo and Margot, two drills, the Reading Room Cup and the Library shelf.', art: 'venue_library', rivals: ['wren', 'theo', 'margot'], cup: 'reading-room-cup', accent: '#3f8a5a' },
  { id: 'rinkside-lounge', name: 'Rinkside Lounge', xp: 6700, blurb: 'A glass-walled bar above the ice, with cold blue light and the red line under the floor.', opens: 'Bo, Freya and Kai, two drills, the Faceoff Classic and the Rinkside shelf.', art: 'venue_rink', rivals: ['bo', 'freya', 'kai'], cup: 'faceoff-classic', accent: '#7fc8e8' },
  { id: 'clocktower-loft', name: 'Clocktower Loft', xp: 7925, blurb: 'Under a backlit clock face, with iron gears and amber light through the numerals.', opens: 'Otto, Lena and Pax, two drills, Twelve Bells and the Clocktower shelf.', art: 'venue_clocktower', rivals: ['otto', 'lena', 'pax'], cup: 'twelve-bells', accent: '#d89a3a' },
  { id: 'observatory', name: 'Starlight Observatory', xp: 9250, blurb: 'A table under the dome, with star charts, a copper telescope and a slit of night sky.', opens: 'Ada, Idris and Selene, two drills, the Meridian Transit and the Observatory shelf.', art: 'venue_observatory', rivals: ['ada', 'idris', 'selene'], cup: 'meridian-transit', accent: '#c88a5a' },
  { id: 'lighthouse-keep', name: 'Lighthouse Keep', xp: 10675, blurb: "A round whitewashed room in the keeper's quarters, as the beam sweeps the storm.", opens: 'Finn, Maren and Gus, two drills, the Beacon Trophy and the Keep shelf.', art: 'venue_lighthouse', rivals: ['finn', 'maren', 'gus'], cup: 'beacon-trophy', accent: '#e8d27a' },
  { id: 'grand-arena', name: 'The Grand Arena', xp: 12200, blurb: 'The televised city final, with a black stage, broadcast rigs and one table in white light.', opens: 'Rio, Sterling and Ezra, two drills, the City Final and the Arena shelf.', art: 'venue_arena', rivals: ['rio', 'sterling', 'ezra'], cup: 'city-final', accent: '#d8dce8' },
];

const ai = (aim: number, o: Partial<AiProfile> = {}): AiProfile => ({ aim, psig: 0.06, brk: 0.8, look: 5, pos: 0.6, safe: 0.18, sTry: 8, bank: 0.8, spin: true, power: 1, ...o });

/**
 * Aim stays in a 0.024 -> 0.016 band (below about 0.02° aim no longer separates players), so the
 * late curve climbs through defence (safe, sTry), look-ahead, power control and pocket confidence.
 * Tags are Rival Files IDs and each one agrees with the profile numbers (see RIVAL_TAGS).
 */
export const V10_RIVALS: Rival[] = [
  // Lantern Library
  { id: 'wren', name: 'Wren', venue: 'lantern-library', tag: 'Quiet cutter', traits: ['Fine cuts', 'Tidy leaves'], tags: ['cuts', 'position'], style: 'Cuts balls in without a sound and leaves the cue ball exactly where she wants it.', portrait: 'rival_wren', color: '#8ab89a', ai: ai(0.024, { thin: 0.2, pos: 0.9, look: 7, safe: 0.24 }) },
  { id: 'theo', name: 'Theo', venue: 'lantern-library', tag: 'Annotator', traits: ['Plans every ball', 'Avoids banks'], tags: ['patterns', 'no-banks'], style: 'Reads the whole table before the first shot and never banks when a pattern will do.', portrait: 'rival_theo', color: '#c8a46a', ai: ai(0.023, { pos: 0.95, look: 8, bank: 0.4, safe: 0.26, sTry: 14 }) },
  { id: 'margot', name: 'Margot', venue: 'lantern-library', tag: 'Archivist', traits: ['Snookers', 'Sure closeouts'], tags: ['traps', 'closeouts'], style: 'Files you away behind a blocker, then closes the rack without a wasted stroke.', portrait: 'rival_margot', color: '#7a2a2a', reward: 'cue-margots-index', ai: ai(0.022, { safe: 0.4, sTry: 18, pos: 0.95, look: 8, psig: 0.032 }) },
  // Rinkside Lounge
  { id: 'bo', name: 'Bo', venue: 'rinkside-lounge', tag: 'Slapshot', traits: ['Hard breaks', 'Firm pace'], tags: ['firm-speed', 'break'], style: 'Breaks like a slapshot and fires every pot at full speed.', portrait: 'rival_bo', color: '#e84a4a', ai: ai(0.023, { power: 1.18, brk: 0.45, pos: 0.7, safe: 0.12 }) },
  { id: 'freya', name: 'Freya', venue: 'rinkside-lounge', tag: 'Board work', traits: ['Banks off the boards', 'Kick escapes'], tags: ['banks', 'kicks'], style: 'Plays the cushions like boards: banks, kicks and escapes from anywhere.', portrait: 'rival_freya', color: '#7fc8e8', ai: ai(0.022, { bank: 2.3, pos: 0.9, safe: 0.28 }) },
  { id: 'kai', name: 'Kai', venue: 'rinkside-lounge', tag: 'Two-line', traits: ['Combinations', 'Two-way shots'], tags: ['combos', 'breakouts', 'two-way'], style: 'Sees two lines at once: the combination and the safety behind it.', portrait: 'rival_kai', color: '#2a6ab8', reward: 'cue-kais-line', ai: ai(0.021, { combo: true, pos: 0.98, look: 8, safe: 0.3, sTry: 16 }) },
  // Clocktower Loft
  { id: 'otto', name: 'Otto', venue: 'clocktower-loft', tag: 'Metronome', traits: ['Even stun', 'Never rushed'], tags: ['stun', 'closeouts'], style: 'The same measured stroke every time. Stun position, tick after tick.', portrait: 'rival_otto', color: '#b8862e', ai: ai(0.021, { psig: 0.025, pos: 0.96, look: 8, power: 0.92 }) },
  { id: 'lena', name: 'Lena', venue: 'clocktower-loft', tag: 'Escapement', traits: ['Kicks out of traps', 'Patient defence'], tags: ['kicks', 'safeties'], style: 'Releases from every trap with a kick, then locks you up in return.', portrait: 'rival_lena', color: '#8a8478', ai: ai(0.02, { safe: 0.38, sTry: 18, bank: 1.6, pos: 0.9 }) },
  { id: 'pax', name: 'Pax', venue: 'clocktower-loft', tag: 'Timekeeper', traits: ['Full-table patterns', 'Cold two-way play'], tags: ['patterns', 'two-way', 'closeouts'], style: 'Runs the table to a schedule and hands back nothing when the run stops.', portrait: 'rival_pax', color: '#ffd27a', reward: 'cue-paxs-hour', ai: ai(0.019, { pos: 1, look: 8, safe: 0.3, sTry: 18, psig: 0.028, thin: 0.35 }) },
  // Starlight Observatory
  { id: 'ada', name: 'Ada', venue: 'observatory', tag: 'Plotter', traits: ['Charted runs', 'Straight lines'], tags: ['patterns', 'closeouts'], style: 'Plots every route like a star chart and rarely trusts a cushion.', portrait: 'rival_ada', color: '#9ab0ff', ai: ai(0.02, { pos: 1, look: 8, bank: 0.3, safe: 0.26, psig: 0.03 }) },
  { id: 'idris', name: 'Idris', venue: 'observatory', tag: 'Long glass', traits: ['Long cuts', 'Firm pace'], tags: ['cuts', 'firm-speed'], style: 'Takes on the longest cut on the table and drives it in firmly.', portrait: 'rival_idris', color: '#c88a5a', ai: ai(0.019, { thin: 0, power: 1.06, pos: 0.92, safe: 0.22 }) },
  { id: 'selene', name: 'Selene', venue: 'observatory', tag: 'Eclipse', traits: ['Total snookers', 'Combinations'], tags: ['traps', 'combos'], style: 'Puts the cue ball in total shadow, then finds the combination you missed.', portrait: 'rival_selene', color: '#e8ecff', reward: 'cue-selenes-orbit', ai: ai(0.018, { safe: 0.42, sTry: 20, pos: 0.98, look: 8, combo: true }) },
  // Lighthouse Keep
  { id: 'finn', name: 'Finn', venue: 'lighthouse-keep', tag: 'Weathered', traits: ['Cushion routes', 'Kick escapes'], tags: ['kicks', 'rail-position'], style: 'Has seen every storm the table can make. Uses the rails for everything.', portrait: 'rival_finn', color: '#4a6656', ai: ai(0.019, { bank: 1.9, safe: 0.3, sTry: 16, pos: 0.95 }) },
  { id: 'maren', name: 'Maren', venue: 'lighthouse-keep', tag: 'Tide reader', traits: ['Soft speed', 'Long patterns'], tags: ['soft-speed', 'patterns'], style: 'Rolls the balls in on the tide: soft pace, and always three balls ahead.', portrait: 'rival_maren', color: '#dcdad2', ai: ai(0.018, { pos: 1, look: 8, power: 0.88, safe: 0.3, psig: 0.028 }) },
  { id: 'gus', name: 'Gus', venue: 'lighthouse-keep', tag: 'Keeper', traits: ['Snookers', 'Kicks'], tags: ['traps', 'kicks'], style: 'The keeper of the hardest defence in the city. Every miss is a long night.', portrait: 'rival_gus', color: '#e8d27a', reward: 'cue-guss-beam', ai: ai(0.017, { safe: 0.45, sTry: 20, bank: 1.3, pos: 0.98, look: 8 }) },
  // The Grand Arena
  { id: 'rio', name: 'Rio', venue: 'grand-arena', tag: 'Showtime', traits: ['Power breaks', 'Combinations'], tags: ['break', 'combos', 'firm-speed'], style: 'Plays to the cameras: huge breaks, bold combinations, fast tables.', portrait: 'rival_rio', color: '#ff7a3c', ai: ai(0.018, { brk: 0.4, power: 1.08, combo: true, pos: 0.96, look: 8, safe: 0.24 }) },
  { id: 'sterling', name: 'Sterling', venue: 'grand-arena', tag: 'Broadcast pro', traits: ['Two-way shots', 'Sure closeouts'], tags: ['two-way', 'closeouts'], style: 'Polished for television. Every shot is a pot and a safety at once.', portrait: 'rival_sterling', color: '#d8dce8', ai: ai(0.017, { pos: 1, look: 8, safe: 0.34, sTry: 18, psig: 0.026 }) },
  { id: 'ezra', name: 'Ezra', venue: 'grand-arena', tag: 'Final boss', traits: ['Complete game', 'Never blinks'], tags: ['patterns', 'safeties', 'combos'], style: "The city's broadcast champion. Complete game, cold nerve, no second chances.", portrait: 'rival_ezra', color: '#c8203a', reward: 'cue-ezras-final', ai: ai(0.016, { pos: 1, look: 8, safe: 0.36, sTry: 20, bank: 1.2, combo: true, thin: 0.2, psig: 0.024, brk: 0.45 }) },
];

// ---------------------------------------------------------------- cues
type C = Record<string, string>;
/** V10 extras on top of the V8 cue fields (see Item: shaft, points, joint, sleeve) */
type X = Pick<Item, 'shaft' | 'points' | 'joint' | 'sleeve'>;
const cue = (id: string, name: string, venue: string, price: number, pattern: string, mat: string, grip: string, colors: C, desc: string, x: X = {}, earn?: Item['earn']): Item => ({ id, name, slot: 'cue', price, venue, desc, pattern, mat, grip, colors, ...x, earn });
/** shelf prices continue the V8 curve (+50 per venue tier) */
const PRICES: Record<string, { cues: [number, number, number]; balls: number; felt: number }> = {
  'lantern-library': { cues: [725, 1025, 1425], balls: 1000, felt: 700 },
  'rinkside-lounge': { cues: [775, 1100, 1525], balls: 1075, felt: 750 },
  'clocktower-loft': { cues: [825, 1175, 1625], balls: 1150, felt: 800 },
  observatory: { cues: [875, 1250, 1725], balls: 1225, felt: 850 },
  'lighthouse-keep': { cues: [925, 1325, 1825], balls: 1300, felt: 900 },
  'grand-arena': { cues: [975, 1400, 1950], balls: 1400, felt: 950 },
};
export const V10_PRICES = PRICES;
const P = (v: string, i: number) => PRICES[v].cues[i];
const rv = (id: string, name: string): Item['earn'] => ({ kind: 'rival', id, text: `Win a rack against ${name}` });
const cp = (id: string, name: string): Item['earn'] => ({ kind: 'cup', id, text: `Win the ${name}` });
const tr = (tour: string, stop: number, tourName: string, venueName: string): Item['earn'] => ({ kind: 'tour', id: `${tour}:${stop}`, text: `Score 2+ points at the ${venueName} stop of ${tourName}` });
const lv = (n: number): Item['earn'] => ({ kind: 'level', id: String(n), text: `Reach level ${n}` });
const col = (butt: string, wrap: string, shaft: string, accent: string, accent2?: string): C => (accent2 ? { butt, wrap, shaft, accent, accent2 } : { butt, wrap, shaft, accent });

/** each venue row: three shop cues, rival cue, cup cue, Tour cue (in that order) */
export const V10_CUES: Item[] = [
  // Lantern Library
  cue('cue-reading-lamp', 'Reading Lamp', 'lantern-library', P('lantern-library', 0), 'grain', 'walnut', 'linen', col('#4a2a1a', '#1c2a1c', '#f1dcae', '#3f8a5a'), "Oiled walnut with a banker's-lamp green ring and a brass joint.", { joint: 'brass' }),
  cue('cue-marginalia', 'Marginalia', 'lantern-library', P('lantern-library', 1), 'score', 'lacquer', 'leather', col('#efe6cf', '#3a1a1a', '#f1dcae', '#7a2a2a', '#3f8a5a'), 'Vellum lacquer ruled like a margin, over a checkered sleeve.', { sleeve: 'checker' }),
  cue('cue-gilt-spine', 'Gilt Spine', 'lantern-library', P('lantern-library', 2), 'bands', 'koa', 'stacked', col('#8a5a2a', '#3a1410', '#f1dcae', '#e8c46a', '#5a1a1a'), 'Golden koa with four gilt points, bound like an old spine.', { points: 4 }),
  cue('cue-margots-index', "Margot's Index", 'lantern-library', -1, 'sequence', 'ebony', 'velvet', col('#141018', '#3a1414', '#f1dcae', '#e8c46a', '#3f8a5a'), 'Signature cue of the Lantern Library.', { joint: 'ivory' }, rv('margot', 'Margot')),
  cue('cue-library-seal', 'Library Seal', 'lantern-library', -1, 'crest', 'burl', 'leather', col('#6a3a22', '#1c120a', '#f1dcae', '#e8c46a', '#2a4a32'), 'Reading Room Cup title cue.', { points: 6 }, cp('reading-room-cup', 'Reading Room Cup')),
  cue('cue-stacks', 'The Stacks', 'lantern-library', -1, 'frames', 'maple', 'wrapless', col('#c89a62', '#c89a62', '#f3e0b8', '#2a4a32'), 'Tour cue of the Lantern Library.', {}, tr('paper-and-ice', 0, 'Paper and Ice', 'Lantern Library')),
  // Rinkside Lounge
  cue('cue-blue-line', 'Blue Line', 'rinkside-lounge', P('rinkside-lounge', 0), 'stripe', 'ash', 'nylon', col('#e8f0f4', '#1c3a5a', '#f3e2bd', '#2a6ab8'), 'Ice-white ash with a single blue line.'),
  cue('cue-zamboni', 'Zamboni', 'rinkside-lounge', P('rinkside-lounge', 1), 'chevron', 'lacquer', 'woven', col('#9ec8dc', '#14283a', '#dfe8ec', '#ffffff', '#e84a4a'), 'Resurfaced-ice lacquer on a cool stained shaft.', { shaft: 'stained' }),
  cue('cue-penalty-box', 'Penalty Box', 'rinkside-lounge', P('rinkside-lounge', 2), 'slash', 'carbon', 'leather', col('#1a1c22', '#0a0c10', '#18181c', '#e84a4a', '#7fc8e8'), 'Carbon weave from shaft to butt with a red slash.', { shaft: 'carbon' }),
  cue('cue-kais-line', "Kai's Line", 'rinkside-lounge', -1, 'route', 'ebony', 'stacked', col('#0e1c26', '#08121a', '#f1dcae', '#7fc8e8', '#ffffff'), 'Signature cue of the Rinkside Lounge.', { points: 4 }, rv('kai', 'Kai')),
  cue('cue-faceoff', 'Faceoff', 'rinkside-lounge', -1, 'diamond', 'metal', 'leather', col('#c8d4dc', '#1c2430', '#f1dcae', '#e84a4a', '#2a6ab8'), 'Faceoff Classic title cue.', { joint: 'black' }, cp('faceoff-classic', 'Faceoff Classic')),
  cue('cue-overtime', 'Overtime', 'rinkside-lounge', -1, 'dots', 'glass', 'rope', col('#7fc8e8', '#0e1c26', '#f1dcae', '#ffffff', '#e84a4a'), 'Tour cue of the Rinkside Lounge.', {}, tr('paper-and-ice', 1, 'Paper and Ice', 'Rinkside Lounge')),
  // Clocktower Loft
  cue('cue-mainspring', 'Mainspring', 'clocktower-loft', P('clocktower-loft', 0), 'rings', 'teak', 'rope', col('#8a5a2a', '#2a1a0c', '#f1dcae', '#d89a3a'), 'Teak wound with mainspring rings and a brass joint.', { joint: 'brass' }),
  cue('cue-roman-dial', 'Roman Dial', 'clocktower-loft', P('clocktower-loft', 1), 'key', 'lacquer', 'linen', col('#f0e4c8', '#2a1a10', '#f1dcae', '#1e1610', '#d89a3a'), 'Clock-face enamel with a numeral inlay and a checkered sleeve.', { sleeve: 'checker' }),
  cue('cue-iron-hands', 'Iron Hands', 'clocktower-loft', P('clocktower-loft', 2), 'rivet', 'zebra', 'leather', col('#3a3a3e', '#141416', '#f1dcae', '#d89a3a', '#8a8478'), 'Zebrawood with six riveted points, like the clock hands.', { points: 6 }),
  cue('cue-paxs-hour', "Pax's Hour", 'clocktower-loft', -1, 'deco', 'ebony', 'wrapless', col('#1e1610', '#1e1610', '#f4e2bc', '#ffd27a', '#d89a3a'), 'Signature cue of the Clocktower Loft.', { joint: 'brass' }, rv('pax', 'Pax')),
  cue('cue-twelve-bells', 'Twelve Bells', 'clocktower-loft', -1, 'crown', 'metal', 'stacked', col('#d8a84a', '#2a1a0a', '#f4e2bc', '#1e1610', '#fff0c0'), 'Twelve Bells title cue.', { points: 4 }, cp('twelve-bells', 'Twelve Bells')),
  cue('cue-pendulum', 'Pendulum', 'clocktower-loft', -1, 'wave', 'walnut', 'woven', col('#4a2e1a', '#1c120a', '#f1dcae', '#d89a3a', '#ffd27a'), 'Tour cue of the Clocktower Loft.', {}, tr('midnight-mechanism', 0, 'Midnight Mechanism', 'Clocktower Loft')),
  // Starlight Observatory
  cue('cue-star-chart', 'Star Chart', 'observatory', P('observatory', 0), 'dots', 'lacquer', 'nylon', col('#141a3a', '#080c1c', '#f1dcae', '#e8ecff', '#9ab0ff'), 'Night-blue lacquer charted with pale stars.'),
  cue('cue-copper-lens', 'Copper Lens', 'observatory', P('observatory', 1), 'rings', 'metal', 'linen', col('#c88a5a', '#2a160a', '#f1dcae', '#0c1024', '#ffd0a0'), 'Burnished copper tube rings with a black joint.', { joint: 'black' }),
  cue('cue-dark-sky', 'Dark Sky', 'observatory', P('observatory', 2), 'mosaic', 'carbon', 'leather', col('#0c1024', '#05070f', '#18181c', '#9ab0ff', '#c88a5a'), 'Carbon from tip to butt, with six points of starlight.', { shaft: 'carbon', points: 6 }),
  cue('cue-selenes-orbit', "Selene's Orbit", 'observatory', -1, 'circuit', 'glass', 'velvet', col('#2a3070', '#0c1024', '#f1dcae', '#e8ecff', '#c88a5a'), 'Signature cue of the Starlight Observatory.', { joint: 'ivory' }, rv('selene', 'Selene')),
  cue('cue-transit-brass', 'Transit Brass', 'observatory', -1, 'diamond', 'burl', 'stacked', col('#7a4a2a', '#1c120a', '#f4e4c0', '#c88a5a', '#e8ecff'), 'Meridian Transit title cue.', { points: 4 }, cp('meridian-transit', 'Meridian Transit')),
  cue('cue-long-exposure', 'Long Exposure', 'observatory', -1, 'stripe', 'ebony', 'rope', col('#0c1024', '#05070f', '#2a2a30', '#9ab0ff'), 'Tour cue of the Starlight Observatory.', { shaft: 'stained' }, tr('midnight-mechanism', 1, 'Midnight Mechanism', 'Starlight Observatory')),
  // Lighthouse Keep
  cue('cue-whitewash', 'Whitewash', 'lighthouse-keep', P('lighthouse-keep', 0), 'grain', 'birch', 'rope', col('#f2efe6', '#2a3a36', '#f4e4c0', '#e8d27a'), 'Whitewashed birch with a rope grip and a lamp-yellow ring.'),
  cue('cue-gale-warning', 'Gale Warning', 'lighthouse-keep', P('lighthouse-keep', 1), 'flags', 'lacquer', 'woven', col('#e8e4dc', '#16201e', '#f1dcae', '#c8303a', '#e8d27a'), 'Storm-flag inlays over a checkered sleeve.', { sleeve: 'checker' }),
  cue('cue-keepers-log', "Keeper's Log", 'lighthouse-keep', P('lighthouse-keep', 2), 'growth', 'koa', 'leather', col('#8a6030', '#1c140a', '#f1dcae', '#e8d27a', '#16201e'), 'Golden koa with six points and a brass joint, logged night by night.', { points: 6, joint: 'brass' }),
  cue('cue-guss-beam', "Gus's Beam", 'lighthouse-keep', -1, 'sequence', 'stone', 'stacked', col('#dcdad2', '#16201e', '#f4e4c0', '#e8d27a', '#4a6656'), 'Signature cue of the Lighthouse Keep.', {}, rv('gus', 'Gus')),
  cue('cue-beacon', 'Beacon', 'lighthouse-keep', -1, 'crown', 'glass', 'leather', col('#fff4c0', '#16201e', '#f4e4c0', '#e8d27a', '#ffffff'), 'Beacon Trophy title cue.', { points: 4, joint: 'ivory' }, cp('beacon-trophy', 'Beacon Trophy')),
  cue('cue-storm-glass', 'Storm Glass', 'lighthouse-keep', -1, 'vein', 'stone', 'wrapless', col('#4a5a56', '#4a5a56', '#f1dcae', '#e8d27a', '#dcdad2'), 'Tour cue of the Lighthouse Keep.', {}, tr('final-light', 0, 'Final Light', 'Lighthouse Keep')),
  // The Grand Arena
  cue('cue-house-lights', 'House Lights', 'grand-arena', P('grand-arena', 0), 'marquee', 'maple', 'stacked', col('#d8b070', '#1c1418', '#f3e0b8', '#ffffff', '#c8203a'), 'Stage maple with marquee bulbs and stacked leather rings.'),
  cue('cue-broadcast', 'Broadcast', 'grand-arena', P('grand-arena', 1), 'circuit', 'lacquer', 'leather', col('#c8203a', '#140608', '#18181c', '#ffffff', '#d8dce8'), 'Broadcast crimson on a carbon shaft.', { shaft: 'carbon' }),
  cue('cue-center-stage', 'Center Stage', 'grand-arena', P('grand-arena', 2), 'deco', 'zebra', 'velvet', col('#2a2a2e', '#0a0a10', '#f4e2bc', '#d8dce8', '#c8203a'), 'Zebrawood with six silver points and a black joint.', { points: 6, joint: 'black' }),
  cue('cue-ezras-final', "Ezra's Final", 'grand-arena', -1, 'eight', 'carbon', 'stacked', col('#0a0a10', '#0a0a10', '#18181c', '#d8dce8', '#c8203a'), 'Signature cue of The Grand Arena.', { shaft: 'carbon', points: 4 }, rv('ezra', 'Ezra')),
  cue('cue-city-final', 'City Final', 'grand-arena', -1, 'crest', 'metal', 'wrapless', col('#d8dce8', '#d8dce8', '#f4e4c0', '#c8203a', '#0a0a10'), 'City Final title cue.', { points: 6, joint: 'ivory' }, cp('city-final', 'City Final')),
  cue('cue-encore-run', 'Encore Run', 'grand-arena', -1, 'bubbles', 'ebony', 'woven', col('#1a0a0e', '#0a0406', '#3a1418', '#c8203a', '#d8dce8'), 'Tour cue of The Grand Arena.', { shaft: 'stained' }, tr('final-light', 1, 'Final Light', 'The Grand Arena')),
];

/** the level-30 legendary cue */
export const CUE_THIRTY: Item = cue('cue-thirty', 'Thirty', 'neighborhood', -1, 'crown', 'burl', 'stacked', col('#5a2a14', '#1c0a06', '#f6e8c8', '#ffd76a', '#fff1b8'), 'Burl, gold and six points: the house cue for players who reached level 30.', { points: 6, joint: 'brass', shaft: 'stained' }, lv(30));

// ---------------------------------------------------------------- ball sets
type BX = Pick<Item, 'cueBall' | 'numerals'>;
const balls = (id: string, name: string, venue: string, price: number, finish: string, colors: C, desc: string, x: BX = {}, earn?: Item['earn']): Item => ({ id, name, slot: 'balls', price, venue, desc, pattern: finish, colors, ...x, earn });
export const V10_BALLS: Item[] = [
  balls('balls-vellum-reading', 'Vellum Reading', 'lantern-library', PRICES['lantern-library'].balls, 'vellum', { band: '#f6efdc' }, 'Warm matte vellum with condensed reading-room numerals.', { numerals: 'condensed' }),
  balls('balls-tortoise-library', 'Tortoiseshell', 'lantern-library', -1, 'tortoise', { band: '#f8f0dc' }, 'Reading Room Cup set: amber tortoiseshell flecks under gloss.', {}, cp('reading-room-cup', 'Reading Room Cup')),
  balls('balls-frosted-puck', 'Frosted', 'rinkside-lounge', PRICES['rinkside-lounge'].balls, 'frost', { band: '#f4faff' }, 'Etched frost with a cool rim and a dot-marked cue ball.', { cueBall: 'dot' }),
  balls('balls-black-ice', 'Black Ice', 'rinkside-lounge', -1, 'crystal', { band: '#f2f8ff', spot: '#7fc8e8' }, 'Faceoff Classic set: sparkling crystal facets with ice-blue cue-ball marks.', {}, cp('faceoff-classic', 'Faceoff Classic')),
  balls('balls-brass-patina', 'Brass Patina', 'clocktower-loft', PRICES['clocktower-loft'].balls, 'patina', { band: '#fff4dc', edge: '#b8862e' }, 'Warm brass-tinted highlights and a patina band edge.'),
  balls('balls-mainspring-terrazzo', 'Mainspring Terrazzo', 'clocktower-loft', -1, 'speckle', { band: '#f6f0e4' }, 'Twelve Bells set: terrazzo flecks set in every color.', {}, cp('twelve-bells', 'Twelve Bells')),
  balls('balls-nightglass', 'Nightglass', 'observatory', PRICES.observatory.balls, 'nightglass', { band: '#ffffff', spot: '#9ab0ff' }, 'Deep night gloss with a ringed cue ball.', { cueBall: 'ring' }),
  balls('balls-nebula', 'Nebula', 'observatory', -1, 'nebula', { band: '#f4f4ff' }, 'Meridian Transit set: soft cloud bands with star glints.', {}, cp('meridian-transit', 'Meridian Transit')),
  balls('balls-seastone', 'Seastone', 'lighthouse-keep', PRICES['lighthouse-keep'].balls, 'seastone', { band: '#f4f4ee' }, 'Low, even sea-stone grain that reads calmly in any light.'),
  balls('balls-abalone-keep', 'Abalone', 'lighthouse-keep', -1, 'abalone', { band: '#fbfaf2', edge: '#e8d27a' }, 'Beacon Trophy set: hue-shifting abalone swirl with a lamp-gold edge.', {}, cp('beacon-trophy', 'Beacon Trophy')),
  balls('balls-broadcast-gloss', 'Broadcast Gloss', 'grand-arena', PRICES['grand-arena'].balls, 'broadcast', { band: '#ffffff', pin: '#d8dce8' }, 'Tournament high gloss with condensed TV numerals and a silver pinstripe.', { numerals: 'condensed' }),
  balls('balls-city-gold', 'City Gold', 'grand-arena', -1, 'goldleaf', { band: '#fffaf0' }, 'City Final set: gold leaf on the bands and caps, dot-marked cue ball.', { cueBall: 'dot' }, cp('city-final', 'City Final')),
];
/** thin legacy venues get a shop ball set each (V10 finishes with a distinct edge) */
export const V10_BACKFILL_BALLS: Item[] = [
  balls('balls-string-lights', 'String Lights', 'rooftop', 400, 'gloss', { band: '#ffffff', edge: '#ffc45f' }, 'Bright gloss edged in string-light amber.'),
  balls('balls-harbor-enamel', 'Harbor Frost', 'harbor', 500, 'frost', { band: '#f4fbfa', edge: '#137d73' }, 'Etched frost with a sea-glass teal edge.'),
  balls('balls-spotlight', 'Spotlight', 'championship', 700, 'broadcast', { band: '#ffffff', edge: '#ffd76a' }, 'Championship high gloss with a gold spotlight edge.'),
];
/** cup ball sets granted with the first title */
export const V10_CUP_BALLS: Record<string, string> = Object.fromEntries(V10_BALLS.filter((b) => b.earn?.kind === 'cup').map((b) => [b.earn!.id, b.id]));

// ---------------------------------------------------------------- felts and trims
const felt = (id: string, name: string, venue: string, price: number, f: string, dark: string, weave: string, desc: string, earn?: Item['earn']): Item => ({ id, name, slot: 'felt', price, venue, desc, pattern: weave, colors: { felt: f, dark }, earn });
const all3 = (v: string, name: string): Item['earn'] => ({ kind: 'rivals', id: v, text: `Beat all three ${name} rivals` });
/**
 * Felt lightness stays inside the existing 0.17-0.42 range. Rust Tweed and Signal Ochre were pulled
 * down in saturation from the audit hexes (#6a3c26, #7a5a22): at full chroma they sat on the hue of
 * the 1, 5, 9 and 13 and flattened their edges, so they keep their colour family at lower chroma.
 */
export const V10_FELTS: Item[] = [
  felt('felt-reading-green', 'Reading Green', 'lantern-library', PRICES['lantern-library'].felt, '#2e5e3c', '#1f4229', 'baize', "Banker's-lamp green with a classic baize nap."),
  felt('felt-oxblood-study', 'Oxblood Study', 'lantern-library', -1, '#5c2328', '#40171b', 'tweed', 'Oxblood tweed from the reading room.', all3('lantern-library', 'Lantern Library')),
  felt('felt-glacier-grey', 'Glacier Grey', 'rinkside-lounge', PRICES['rinkside-lounge'].felt, '#55666f', '#3c4a52', 'speed', 'Cold glacier grey, fast speed cloth.'),
  felt('felt-northern-spruce', 'Northern Spruce', 'rinkside-lounge', -1, '#234a3e', '#18342b', 'fine', 'Deep spruce, tournament fine.', all3('rinkside-lounge', 'Rinkside Lounge')),
  felt('felt-iron-slate', 'Iron Slate', 'clocktower-loft', PRICES['clocktower-loft'].felt, '#3c4650', '#2a3138', 'tweed', 'Iron-grey tweed under the clock face.'),
  felt('felt-rust-tweed', 'Rust Tweed', 'clocktower-loft', -1, '#5a3a2e', '#3e281f', 'tweed', 'Muted rust tweed, toned down so orange balls keep their edges.', all3('clocktower-loft', 'Clocktower Loft')),
  felt('felt-dome-midnight', 'Dome Midnight', 'observatory', PRICES.observatory.felt, '#1e2a4e', '#141d38', 'speed', 'Midnight under the dome, fast speed cloth.'),
  felt('felt-nebula-plum', 'Nebula Plum', 'observatory', -1, '#4a2a5e', '#331d42', 'wool', 'Plum wool the color of a nebula.', all3('observatory', 'Starlight Observatory')),
  felt('felt-storm-sage', 'Storm Sage', 'lighthouse-keep', PRICES['lighthouse-keep'].felt, '#4a6656', '#33483c', 'baize', 'Storm-sage baize from the keeper\'s room.'),
  felt('felt-signal-ochre', 'Signal Ochre', 'lighthouse-keep', -1, '#5c5232', '#403922', 'twill', 'Weathered ochre twill, toned down so yellow balls stay readable.', all3('lighthouse-keep', 'Lighthouse Keep')),
  felt('felt-broadcast-blue', 'Broadcast Blue', 'grand-arena', PRICES['grand-arena'].felt, '#1d4fa0', '#143a76', 'speed', 'Television blue speed cloth.'),
  felt('felt-title-green', 'Title Green', 'grand-arena', -1, '#1f6e3a', '#164f29', 'fine', 'Championship green for the final.', all3('grand-arena', 'The Grand Arena')),
];
type TX = Pick<Item, 'sight' | 'cap'>;
const trim = (id: string, name: string, venue: string, colors: C, desc: string, vname: string, x: TX = {}): Item => ({ id, name, slot: 'trim', price: -1, venue, desc, colors, ...x, earn: { kind: 'ledger', id: venue, text: `Complete ${vname}` } });
export const V10_TRIMS: Item[] = [
  trim('trim-library-mahogany', 'Library Mahogany', 'lantern-library', { wood: '#5a2418', wood2: '#2e120c', metal: '#e8c46a', dia: '#f4ecd8' }, 'Reading-room mahogany with brass caps and dot sights.', 'the Lantern Library', { sight: 'dot' }),
  trim('trim-rink-boards', 'Rink Boards', 'rinkside-lounge', { wood: '#e8f0f4', wood2: '#a8b8c4', metal: '#c8303a', dia: '#2a6ab8' }, 'White boards, red square caps and blue line sights.', 'the Rinkside Lounge', { sight: 'bar', cap: 'square' }),
  trim('trim-clock-iron', 'Clock Iron', 'clocktower-loft', { wood: '#2a2a2e', wood2: '#141416', metal: '#d89a3a', dia: '#ffd27a' }, 'Blackened iron with amber square caps.', 'the Clocktower Loft', { sight: 'diamond', cap: 'square' }),
  trim('trim-observatory-copper', 'Observatory Copper', 'observatory', { wood: '#141a3a', wood2: '#080c1c', metal: '#c88a5a', dia: '#e8ecff' }, 'Night-blue rail with copper caps and star sights.', 'the Starlight Observatory', { sight: 'star' }),
  trim('trim-lighthouse-white', 'Lighthouse White', 'lighthouse-keep', { wood: '#e6e2d8', wood2: '#a8a298', metal: '#e8d27a', dia: '#16201e' }, 'Whitewashed rail with lamp-gold caps and dot sights.', 'the Lighthouse Keep', { sight: 'dot' }),
  trim('trim-arena-black', 'Arena Black', 'grand-arena', { wood: '#121216', wood2: '#050507', metal: '#d8dce8', dia: '#c8203a' }, 'Stage-black rail with silver caps and crimson bar sights.', 'The Grand Arena', { sight: 'bar' }),
];

// ---------------------------------------------------------------- level rewards, chalk, ferrules, frames
const card = (id: string, name: string, slot: 'frame' | 'emblem', pattern: string, a: string, b: string, c: string, desc: string, earn: Item['earn']): Item => ({ id, name, slot, price: -1, venue: 'neighborhood', desc, pattern, colors: { a, b, c }, earn });
export const LEVEL_ITEMS: Item[] = [
  card('frame-level-19', 'Brass Rule', 'frame', 'brushed', '#e8c46a', '#5a3a14', '#fff1c8', 'Player-card frame for reaching level 19.', lv(19)),
  { id: 'chalk-level-21', name: 'Signal Green', slot: 'chalk', price: -1, venue: 'neighborhood', desc: 'Green tour chalk for reaching level 21. Colors your cue tip.', colors: { tip: '#2fa865' }, earn: lv(21) },
  card('emblem-level-23', 'Cue Ball Crest', 'emblem', 'crest', '#f6f2e8', '#1c1a22', '#d62834', 'Player-card emblem for reaching level 23.', lv(23)),
  card('frame-level-25', 'Night Circuit', 'frame', 'circuit', '#7fc8e8', '#0c1024', '#c88a5a', 'Player-card frame for reaching level 25.', lv(25)),
  { id: 'ferrule-level-27', name: 'Black Horn', slot: 'ferrule', price: -1, venue: 'neighborhood', desc: 'A polished black horn ferrule for reaching level 27.', colors: { ferrule: '#1e1b1a' }, earn: lv(27) },
  { id: 'trim-level-29', name: 'Thirty Rails', slot: 'trim', price: -1, venue: 'neighborhood', desc: 'Dark walnut with gold caps and star sights, for reaching level 29.', colors: { wood: '#3a1f14', wood2: '#1c0e08', metal: '#ffd76a', dia: '#fff1b8' }, sight: 'star', earn: lv(29) },
  CUE_THIRTY,
  card('frame-level-30', 'House Legend', 'frame', 'brushed', '#ffd76a', '#1c0a06', '#fff1b8', 'Player-card frame for reaching level 30.', lv(30)),
];
/** chalk colors the cue tip in the match (Item.colors.tip); it wins over the cue's own tip */
const chalk = (id: string, name: string, venue: string, price: number, tip: string, desc: string, earn?: Item['earn']): Item => ({ id, name, slot: 'chalk', price, venue, desc, colors: { tip }, earn });
const drills = (v: string, name: string): Item['earn'] => ({ kind: 'drills', id: v, text: `Clear both ${name} drills` });
export const V10_CHALK: Item[] = [
  chalk('chalk-classic-blue', 'Classic Blue', 'neighborhood', 0, '#3f78c8', 'The house chalk. Every player owns it.'),
  chalk('chalk-tour-green', 'Tour Green', 'neighborhood', 150, '#2f8a5a', 'Tournament green chalk for your cue tip.'),
  chalk('chalk-red-line', 'Red Line', 'rooftop', 150, '#d23a3a', 'Bright red chalk that shows every stroke.'),
  chalk('chalk-graphite', 'Graphite', 'championship', 200, '#4a4e58', 'Graphite grey chalk for a quiet tip.'),
  chalk('chalk-library-oxblood', 'Oxblood', 'lantern-library', -1, '#7a2a2a', 'Reading-room oxblood chalk.', drills('lantern-library', 'Lantern Library')),
  chalk('chalk-observatory-violet', 'Nightfall Violet', 'observatory', -1, '#6a5ad0', 'Violet chalk the color of the dome at dusk.', drills('observatory', 'Starlight Observatory')),
  chalk('chalk-arena-silver', 'Spotlight Silver', 'grand-arena', -1, '#c8ccd8', 'Silver chalk that catches the arena lights.', drills('grand-arena', 'The Grand Arena')),
];
/** ferrules color the band behind the tip (Item.colors.ferrule); they win over the cue's own ferrule */
const ferrule = (id: string, name: string, venue: string, price: number, c: string, desc: string): Item => ({ id, name, slot: 'ferrule', price, venue, desc, colors: { ferrule: c } });
export const V10_FERRULES: Item[] = [
  ferrule('ferrule-ivory', 'Ivory', 'neighborhood', 0, '#f4efe4', 'The standard ivory-white ferrule. Every player owns it.'),
  ferrule('ferrule-silver', 'Silver Band', 'harbor', 300, '#c8ccd4', 'A brushed silver ferrule for any cue.'),
  ferrule('ferrule-carbon', 'Carbon', 'championship', 400, '#26282e', 'A matte carbon ferrule for any cue.'),
];

// ---------------------------------------------------------------- cups
const N = Object.fromEntries(V10_RIVALS.map((r) => [r.id, r.name]));
export const V10_CUPS: Cup[] = [
  cupDef('reading-room-cup', 'Reading Room Cup', 'lantern-library', [['margot', 2]], 'short', 60, 'Reading Room Cup', 'cue-library-seal', N),
  cupDef('faceoff-classic', 'Faceoff Classic', 'rinkside-lounge', [['freya', 1], ['kai', 2]], 'short', 45, 'Faceoff Cup', 'cue-faceoff', N),
  cupDef('twelve-bells', 'Twelve Bells', 'clocktower-loft', [['pax', 3]], 'pro', 60, 'Twelve Bells Trophy', 'cue-twelve-bells', N),
  cupDef('meridian-transit', 'Meridian Transit', 'observatory', [['idris', 1], ['selene', 2]], 'pro', 45, 'Transit Cup', 'cue-transit-brass', N),
  cupDef('beacon-trophy', 'Beacon Trophy', 'lighthouse-keep', [['gus', 3]], 'pro', 45, 'Beacon Trophy', 'cue-beacon', N),
  cupDef('city-final', 'City Final', 'grand-arena', [['sterling', 2], ['ezra', 3]], 'pro', 45, 'City Final Trophy', 'cue-city-final', N),
];

// ---------------------------------------------------------------- District Tours
export const V10_TOURS: Tour[] = [
  {
    id: 'paper-and-ice',
    name: 'Paper and Ice',
    opensWith: ['lantern-library', 'rinkside-lounge'],
    guideMax: 'short',
    blurb: 'The reading room, the rink bar and a late set at the Vinyl Room.',
    stops: [
      { venue: 'lantern-library', rival: 'theo', bonus: { kind: 'run', n: 3 }, guest: false },
      { venue: 'rinkside-lounge', rival: 'freya', bonus: { kind: 'bank' }, guest: false },
      { venue: 'vinyl-room', rival: 'june', bonus: { kind: 'eight' }, guest: true },
    ],
  },
  {
    id: 'midnight-mechanism',
    name: 'Midnight Mechanism',
    opensWith: ['clocktower-loft', 'observatory'],
    guideMax: 'short',
    blurb: 'Gears, glass and the theater after the encore.',
    stops: [
      { venue: 'clocktower-loft', rival: 'lena', bonus: { kind: 'escape' }, guest: false },
      { venue: 'observatory', rival: 'ada', bonus: { kind: 'combo' }, guest: false },
      { venue: 'ember-theater', rival: 'sasha', bonus: { kind: 'safety' }, guest: true },
    ],
  },
  {
    id: 'final-light',
    name: 'Final Light',
    opensWith: ['lighthouse-keep', 'grand-arena'],
    guideMax: 'short',
    blurb: 'The keep, the arena and one last rack at the Gilded Hotel.',
    stops: [
      { venue: 'lighthouse-keep', rival: 'maren', bonus: { kind: 'safety' }, guest: false },
      { venue: 'grand-arena', rival: 'rio', bonus: { kind: 'run', n: 4 }, guest: false },
      { venue: 'gilded-hotel', rival: 'celeste', bonus: { kind: 'eight' }, guest: true },
    ],
  },
];
const V10_PATCH_COLORS: Record<string, [string, string]> = {
  'paper-and-ice': ['#7fc8e8', '#1a2418'],
  'midnight-mechanism': ['#d89a3a', '#0c1024'],
  'final-light': ['#e8d27a', '#0a0a10'],
};
export const V10_TOUR_PATCHES: Item[] = tourPatches(V10_TOURS, V10_PATCH_COLORS);
/** one card frame per new Tour, earned with its Gold patch */
export const V10_TOUR_FRAMES: Item[] = V10_TOURS.map((t) => {
  const [a, b] = V10_PATCH_COLORS[t.id];
  return { id: `frame-tour-${t.id}`, name: `${t.name} Frame`, slot: 'frame' as const, price: -1, venue: t.opensWith[0], desc: `Player-card frame earned with the ${t.name} Gold patch.`, pattern: t.id === 'midnight-mechanism' ? 'circuit' : 'brushed', colors: { a, b, c: '#fff4e0' }, earn: { kind: 'tour' as const, id: `${t.id}:gold`, text: `Earn the ${t.name} Gold patch` } };
});

export const V10_ITEMS: Item[] = [...V10_CUES, ...V10_BALLS, ...V10_BACKFILL_BALLS, ...V10_FELTS, ...V10_TRIMS, ...LEVEL_ITEMS, ...V10_CHALK, ...V10_FERRULES, ...V10_TOUR_PATCHES, ...V10_TOUR_FRAMES];

// ---------------------------------------------------------------- legacy look remaster
/**
 * Looks only: IDs, names, prices and earn routes never change. Legacy cues get an explicit material
 * and grip that matches their name (they used to take a price-tier default), and a few get V10
 * params so the catalogue has no two identical `pattern|mat|grip|shaft|points` looks. Pre-V8 felts
 * get a weave, and the brass ferrule and chalk carry their colors as data instead of a hard-coded
 * check in the controller.
 */
export const V10_REMASTER: Record<string, Partial<Item>> = {
  // legacy and Daily/Ranked cues
  'cue-house': { mat: 'maple', grip: 'nylon' },
  'cue-club-colors': { mat: 'lacquer', grip: 'linen' },
  'cue-dusk-stripe': { mat: 'lacquer', grip: 'nylon' },
  'cue-harbor-teal': { mat: 'lacquer', grip: 'rope' },
  'cue-midnight': { mat: 'ebony', grip: 'leather' },
  'cue-crown': { mat: 'walnut', grip: 'leather', points: 6 },
  'cue-hot-streak': { mat: 'ebony', grip: 'leather' },
  'cue-gold-standard': { mat: 'lacquer', grip: 'stacked', joint: 'brass' },
  'cue-diamond-inlay': { mat: 'lacquer', grip: 'leather', joint: 'ivory' },
  'cue-night-shift': { mat: 'carbon', grip: 'leather', shaft: 'carbon' },
  // V2 chapters
  'cue-lantern-ash': { mat: 'ash', grip: 'linen' },
  'cue-mint-tile': { mat: 'lacquer', grip: 'nylon' },
  'cue-afterhours-rose': { mat: 'lacquer', grip: 'leather' },
  'cue-market-mosaic': { mat: 'lacquer', grip: 'leather' },
  'cue-violet-circuit': { mat: 'lacquer', grip: 'nylon' },
  'cue-arc-jade': { mat: 'lacquer', grip: 'woven', points: 4 },
  'cue-high-score': { mat: 'lacquer', grip: 'leather' },
  'cue-circuit-break': { mat: 'carbon', grip: 'leather' },
  'cue-enamel-line': { mat: 'lacquer', grip: 'linen' },
  'cue-platform-walnut': { mat: 'walnut', grip: 'linen', joint: 'brass' },
  'cue-midnight-signal': { mat: 'lacquer', grip: 'rope' },
  'cue-signal-brass': { mat: 'metal', grip: 'rope' },
  'cue-fern-inlay': { mat: 'lacquer', grip: 'linen' },
  'cue-greenhouse-pearl': { mat: 'lacquer', grip: 'velvet' },
  'cue-honeyglass': { mat: 'glass', grip: 'linen' },
  'cue-glasswing': { mat: 'glass', grip: 'leather' },
  'cue-compass-oak': { mat: 'walnut', grip: 'linen', points: 4 },
  'cue-blue-meridian': { mat: 'lacquer', grip: 'leather' },
  'cue-copper-chime': { mat: 'metal', grip: 'stacked' },
  'cue-meridian-inlay': { mat: 'ebony', grip: 'leather', joint: 'brass' },
  'cue-satin-onyx': { mat: 'ebony', grip: 'linen' },
  'cue-palace-thread': { mat: 'lacquer', grip: 'woven' },
  'cue-crown-pearl': { mat: 'lacquer', grip: 'leather', joint: 'ivory' },
  'cue-crown-standard': { mat: 'ebony', grip: 'velvet', points: 4 },
  'cue-brass-angle': { mat: 'metal', grip: 'leather', points: 4 },
  'cue-six-string': { mat: 'maple', grip: 'stacked' },
  'cue-soft-lock': { mat: 'lacquer', grip: 'woven' },
  'cue-rail-runner': { mat: 'walnut', grip: 'rope' },
  'cue-relay-stripe': { mat: 'lacquer', grip: 'nylon', sleeve: 'checker' },
  'cue-last-light': { mat: 'ebony', grip: 'woven' },
  // V3
  'cue-sugar-maple': { mat: 'maple', grip: 'linen' },
  'cue-amber-check': { mat: 'walnut', grip: 'linen', sleeve: 'checker' },
  'cue-last-order': { mat: 'lacquer', grip: 'velvet' },
  'cue-copper-corner': { mat: 'metal', grip: 'linen' },
  'cue-booth-eight': { mat: 'ebony', grip: 'linen' },
  'cue-walnut-groove': { mat: 'walnut', grip: 'woven' },
  'cue-ruby-label': { mat: 'lacquer', grip: 'linen' },
  'cue-brass-needle': { mat: 'metal', grip: 'woven' },
  'cue-groove-line': { mat: 'lacquer', grip: 'velvet' },
  'cue-side-b': { mat: 'ebony', grip: 'woven' },
  'cue-stage-walnut': { mat: 'walnut', grip: 'leather' },
  'cue-velvet-inlay': { mat: 'ebony', grip: 'velvet' },
  'cue-encore-ember': { mat: 'lacquer', grip: 'stacked' },
  'cue-stagecraft': { mat: 'ebony', grip: 'leather', points: 6 },
  'cue-marquee-ash': { mat: 'ash', grip: 'woven' },
  'cue-frost-ash': { mat: 'ash', grip: 'linen' },
  'cue-halo-silver': { mat: 'metal', grip: 'nylon' },
  'cue-midnight-aurora': { mat: 'lacquer', grip: 'leather' },
  'cue-northern-mark': { mat: 'glass', grip: 'leather', shaft: 'carbon' },
  'cue-polar-brass': { mat: 'metal', grip: 'stacked' },
  'cue-counter-light': { mat: 'lacquer', grip: 'nylon' },
  'cue-warm-press': { mat: 'walnut', grip: 'woven' },
  'cue-exit-velvet': { mat: 'lacquer', grip: 'velvet', joint: 'brass' },
  'cue-prism-cap': { mat: 'glass', grip: 'velvet' },
  // P2 collisions inside the V8 rows (looks only)
  'cue-rivet-walnut': { joint: 'brass' },
  'cue-tenth-frame': { sleeve: 'checker' },
  // pre-V8 felts get a weave
  'felt-teal': { pattern: 'plain' },
  'felt-plum': { pattern: 'twill' },
  'felt-midnight': { pattern: 'fine' },
  'felt-market-jade': { pattern: 'twill' },
  'felt-arcade-indigo': { pattern: 'speed' },
  'felt-station-teal': { pattern: 'fine' },
  'felt-canopy-green': { pattern: 'baize' },
  'felt-meridian-blue': { pattern: 'herringbone' },
  'felt-crown-burgundy': { pattern: 'wool' },
  // the brass parts carry their colors as data
  'brass-ferrule': { colors: { ferrule: '#d9b36a' } },
  'brass-chalk': { colors: { tip: '#d9a441' } },
};
