/**
 * Rackside V8 "World Tour" content: eight venues, 24 rivals, 48 cue finishes, 16 ball sets, 16
 * felts, 8 table trims, 8 cups (with trophies) and four District Tours. Declarative, keyed by
 * stable IDs and appended to the shared tables in data.ts. Drills live in drills8.ts.
 *
 * Reward routes per venue (all first-award, granted once from saved facts):
 *   shop: three cues, one ball set, one felt
 *   last rival's first eligible win: rival cue (Rival.reward)
 *   first cup title: cup cue + cup ball set (+ trophy)
 *   beat all three local rivals: earned felt
 *   complete the venue ledger (3 rivals, cup, 2 drills): trim
 *   District Tour stop at 2+ points: Tour cue
 */
import type { Venue, Rival, Item, Cup } from './data';
import type { AiProfile } from '../core/ai';

/** two late gates past Aurora Club (4100): +450 and +500 */
export const V8_LEVELS = [4550, 5050];

export const V8_VENUE_IDS = ['maple-rec', 'bowling-annex', 'brickworks', 'sunset-motel', 'cedar-lodge', 'marble-gallery', 'seabreak-ferry', 'gilded-hotel'] as const;

/** room palette for menus and arrival cards; never used for the playable felt */
export const V8_ROOM: Record<string, { bg: string; ink: string; accent: string; glow: string }> = {
  'maple-rec': { bg: '#3a2414', ink: '#fff1dc', accent: '#e0a453', glow: '#ffcf8a' },
  'bowling-annex': { bg: '#3a1420', ink: '#ffe9e4', accent: '#d9584f', glow: '#ffb46a' },
  brickworks: { bg: '#2a1a2a', ink: '#ffe6d8', accent: '#c8643c', glow: '#7a86d8' },
  'sunset-motel': { bg: '#1c3440', ink: '#fff0e0', accent: '#ff9f6a', glow: '#ffd2a0' },
  'cedar-lodge': { bg: '#1c2a22', ink: '#f2ead8', accent: '#5f9a6a', glow: '#ffc47a' },
  'marble-gallery': { bg: '#1e1a2a', ink: '#f4f0ff', accent: '#a08ae0', glow: '#e8e2f6' },
  'seabreak-ferry': { bg: '#0f2236', ink: '#eaf4ff', accent: '#d6a84e', glow: '#7ac6e0' },
  'gilded-hotel': { bg: '#1e140c', ink: '#fff4e0', accent: '#e6c27a', glow: '#f6e2b0' },
};

export const V8_VENUES: Venue[] = [
  { id: 'maple-rec', name: 'Maple Rec', xp: 80, blurb: 'A community rec room: maple floors, faded pennants and amber window light.', opens: 'Nell, Benny and Jo, two drills, the Rec Open and the Maple shelf.', art: 'venue_maple', rivals: ['nell', 'benny', 'jo'], cup: 'rec-open', accent: '#e0a453' },
  { id: 'bowling-annex', name: 'Bowling Annex', xp: 420, blurb: 'Warm lane light through glass, vintage sign letters and burgundy benches.', opens: 'Kitra, Milo and Piper, two drills, the Annex Classic and the Annex shelf.', art: 'venue_annex', rivals: ['kitra', 'milo', 'piper'], cup: 'annex-classic', accent: '#d9584f' },
  { id: 'brickworks', name: 'Brickworks', xp: 900, blurb: 'A converted mill: terracotta walls, tall factory windows and indigo shadow.', opens: 'Rue, Cal and Vera, two drills, the Foundry Cup and the Brickworks shelf.', art: 'venue_brickworks', rivals: ['rue', 'cal', 'vera'], cup: 'foundry-cup', accent: '#c8643c' },
  { id: 'sunset-motel', name: 'Sunset Motel', xp: 1530, blurb: 'A mid-century rec room by the pool: apricot dusk, cream tile and petrol blue.', opens: 'Skye, Marcel and Tali, two drills, the Sunset Open and the Motel shelf.', art: 'venue_motel', rivals: ['skye', 'marcel', 'tali'], cup: 'sunset-open', accent: '#ff9f6a' },
  { id: 'cedar-lodge', name: 'Cedar Lodge', xp: 2280, blurb: 'A timber lodge: slate walls, warm lamp islands and forest-green trim.', opens: 'Rhea, Hollis and Anton, two drills, the Timber Invitational and the Lodge shelf.', art: 'venue_cedar', rivals: ['rhea', 'hollis', 'anton'], cup: 'timber-invitational', accent: '#5f9a6a' },
  { id: 'marble-gallery', name: 'Marble Gallery', xp: 3150, blurb: 'After hours in the gallery: pale stone, ink-black frames and a violet skylight.', opens: 'Dahlia, Ivo and Zuri, two drills, the Gallery Masters and the Gallery shelf.', art: 'venue_gallery', rivals: ['dahlia', 'ivo', 'zuri'], cup: 'gallery-masters', accent: '#a08ae0' },
  { id: 'seabreak-ferry', name: 'Seabreak Ferry', xp: 4550, blurb: 'A ferry lounge in brass and ink blue, with a smooth coastal horizon.', opens: 'Lark, Bram and Uma, two drills, the Seabreak Crossing and the Ferry shelf.', art: 'venue_ferry', rivals: ['lark', 'bram', 'uma'], cup: 'seabreak-crossing', accent: '#d6a84e' },
  { id: 'gilded-hotel', name: 'The Gilded Hotel', xp: 5050, blurb: 'An art deco billiards room: smoked glass, dark walnut and champagne detail.', opens: 'Celeste, Dorian and Esme, two drills, the Grand Suite Final and the Gilded shelf.', art: 'venue_gilded', rivals: ['celeste', 'dorian', 'esme'], cup: 'grand-suite-final', accent: '#e6c27a' },
];

const ai = (aim: number, o: Partial<AiProfile> = {}): AiProfile => ({ aim, psig: 0.06, brk: 0.8, look: 5, pos: 0.6, safe: 0.18, sTry: 8, bank: 0.8, spin: true, power: 1, ...o });

/**
 * Skill tags are stable IDs shared with Rival Files: each one corresponds to a profile field that
 * really drives the planner (see RIVAL_TAGS in rivalfiles), so the description matches decisions.
 */
export const V8_RIVALS: Rival[] = [
  // Maple Rec: forgiving, accessible to new players
  { id: 'nell', name: 'Nell', venue: 'maple-rec', tag: 'Straight shooter', traits: ['Obvious pots', 'Gentle speed'], tags: ['straight-pots', 'soft-speed'], style: 'Looks for the obvious straight pot and rolls it in gently.', portrait: 'rival_nell', color: '#e8b87a', ai: ai(0.37, { psig: 0.1, brk: 1.3, look: 3, pos: 0.3, safe: 0.05, sTry: 2, bank: 0.2, thin: 0.85, spin: false, power: 0.82 }) },
  { id: 'benny', name: 'Benny', venue: 'maple-rec', tag: 'Bank dreamer', traits: ['Wide banks', 'Loose position'], tags: ['banks', 'loose-leaves'], style: 'Loves a wide-angle bank but leaves the cue ball loose.', portrait: 'rival_benny', color: '#c8504a', ai: ai(0.35, { psig: 0.12, brk: 1.2, look: 3, pos: 0, safe: 0.03, sTry: 2, bank: 1.7, spin: false, power: 1.12 }) },
  { id: 'jo', name: 'Jo', venue: 'maple-rec', tag: 'Coach', traits: ['Follow shots', 'Two-shot leaves'], tags: ['follow', 'position'], style: 'Favors follow and simple two-shot leaves.', portrait: 'rival_jo', color: '#f2c14e', reward: 'cue-jos-follow', ai: ai(0.33, { psig: 0.08, brk: 1.1, look: 4, pos: 0.72, safe: 0.08, sTry: 4, bank: 0.5, spin: false, power: 0.95 }) },
  // Bowling Annex
  { id: 'kitra', name: 'Kitra', venue: 'bowling-annex', tag: 'Quick cutter', traits: ['Brisk cut shots', 'Firm pace'], tags: ['cuts', 'firm-speed'], style: 'Prefers brisk cut shots and fires them in firmly.', portrait: 'rival_kitra', color: '#ff6f61', ai: ai(0.215, { psig: 0.08, look: 4, pos: 0.35, safe: 0.06, sTry: 4, bank: 0.6, thin: 0, power: 1.14 }) },
  { id: 'milo', name: 'Milo', venue: 'bowling-annex', tag: 'Combo hunter', traits: ['Combinations', 'Plays the odds'], tags: ['combos'], style: 'Looks for makeable combinations before anything else.', portrait: 'rival_milo', color: '#7fb3ff', ai: ai(0.21, { look: 4, pos: 0.45, safe: 0.08, sTry: 4, bank: 0.6, combo: true }) },
  { id: 'piper', name: 'Piper', venue: 'bowling-annex', tag: 'Power breaker', traits: ['Hard breaks', 'Tight position'], tags: ['break', 'position'], style: 'Breaks hard, then plays tight position in open tables.', portrait: 'rival_piper', color: '#ff9a3c', reward: 'cue-piper-break', ai: ai(0.22, { brk: 0.5, look: 6, pos: 0.85, safe: 0.12, sTry: 6, power: 1.02 }) },
  // Brickworks
  { id: 'rue', name: 'Rue', venue: 'brickworks', tag: 'Rail reader', traits: ['One-rail banks', 'Medium pace'], tags: ['banks', 'soft-speed'], style: 'Takes medium-speed one-rail banks when the straight pot is hard.', portrait: 'rival_rue', color: '#c8643c', ai: ai(0.135, { pos: 0.55, safe: 0.12, bank: 2, power: 0.92 }) },
  { id: 'cal', name: 'Cal', venue: 'brickworks', tag: 'Stun player', traits: ['Stun leaves', 'Control'], tags: ['stun', 'position'], style: 'Chooses controlled stun leaves and keeps the cue ball central.', portrait: 'rival_cal', color: '#8a96d8', ai: ai(0.13, { pos: 0.82, look: 6, safe: 0.15, power: 0.9 }) },
  { id: 'vera', name: 'Vera', venue: 'brickworks', tag: 'Coverage', traits: ['Two-way shots', 'Cautious'], tags: ['safeties', 'two-way'], style: 'Plays cautious two-way shots with good coverage.', portrait: 'rival_vera', color: '#e8925a', reward: 'cue-veras-cover', ai: ai(0.125, { pos: 0.75, look: 6, safe: 0.36, sTry: 14 }) },
  // Sunset Motel
  { id: 'skye', name: 'Skye', venue: 'sunset-motel', tag: 'Soft draw', traits: ['Soft draw', 'Short leaves'], tags: ['draw', 'soft-speed'], style: 'Uses soft draw to keep the cue ball close.', portrait: 'rival_skye', color: '#ffb48a', ai: ai(0.1, { pos: 0.72, power: 0.84, safe: 0.15 }) },
  { id: 'marcel', name: 'Marcel', venue: 'sunset-motel', tag: 'Cushion planner', traits: ['Cushion returns', 'Next-pocket plans'], tags: ['rail-position', 'position'], style: 'Plans cushion returns toward the next pocket.', portrait: 'rival_marcel', color: '#3f8fa8', ai: ai(0.097, { pos: 0.88, look: 7, bank: 1.1, safe: 0.15 }) },
  { id: 'tali', name: 'Tali', venue: 'sunset-motel', tag: 'Long cutter', traits: ['Long cuts', 'Simple safeties'], tags: ['cuts', 'safeties'], style: 'Takes disciplined long cuts and simple safeties.', portrait: 'rival_tali', color: '#ff7a59', reward: 'cue-talis-cut', ai: ai(0.092, { thin: 0.15, pos: 0.7, safe: 0.36, sTry: 14 }) },
  // Cedar Lodge
  { id: 'rhea', name: 'Rhea', venue: 'cedar-lodge', tag: 'Trapper', traits: ['Snookers', 'Patient'], tags: ['safeties', 'traps'], style: 'Traps the cue ball behind blockers at the first doubt.', portrait: 'rival_rhea', color: '#6fae7a', ai: ai(0.075, { safe: 0.44, sTry: 18, pos: 0.7 }) },
  { id: 'hollis', name: 'Hollis', venue: 'cedar-lodge', tag: 'Kicker', traits: ['Measured kicks', 'Escapes'], tags: ['kicks', 'banks'], style: 'Escapes with measured kicks off the rail.', portrait: 'rival_hollis', color: '#b88a5a', ai: ai(0.072, { safe: 0.26, sTry: 12, bank: 2.2, pos: 0.75 }) },
  { id: 'anton', name: 'Anton', venue: 'cedar-lodge', tag: 'Pattern player', traits: ['Narrow leaves', 'Two-shot patterns'], tags: ['position', 'patterns'], style: 'Chooses narrow leaves for reliable two-shot patterns.', portrait: 'rival_anton', color: '#e0b04a', reward: 'cue-antons-line', ai: ai(0.068, { pos: 1, look: 8, thin: 0.5, safe: 0.22 }) },
  // Marble Gallery
  { id: 'dahlia', name: 'Dahlia', venue: 'marble-gallery', tag: 'Stop and draw', traits: ['Stop shots', 'Draw routes'], tags: ['draw', 'stun'], style: 'Takes deliberate stop and draw routes.', portrait: 'rival_dahlia', color: '#c86a9a', ai: ai(0.048, { pos: 0.9, look: 7, power: 0.9, safe: 0.2 }) },
  { id: 'ivo', name: 'Ivo', venue: 'marble-gallery', tag: 'Breakout', traits: ['Combinations', 'Controlled breakouts'], tags: ['combos', 'breakouts'], style: 'Weighs combinations and controlled breakouts.', portrait: 'rival_ivo', color: '#7a8ae0', ai: ai(0.046, { combo: true, pos: 0.82, look: 7, safe: 0.2, power: 1.05 }) },
  { id: 'zuri', name: 'Zuri', venue: 'marble-gallery', tag: 'Sequencer', traits: ['Three-ball patterns', 'Avoids banks'], tags: ['patterns', 'no-banks'], style: 'Reads three-ball patterns and avoids unnecessary banks.', portrait: 'rival_zuri', color: '#d8d0ff', reward: 'cue-zuris-sequence', ai: ai(0.043, { pos: 1, look: 8, bank: 0.2, safe: 0.24, sTry: 12 }) },
  // Seabreak Ferry
  { id: 'lark', name: 'Lark', venue: 'seabreak-ferry', tag: 'Route runner', traits: ['Rail routes', 'Position first'], tags: ['rail-position', 'position'], style: 'Plays position first, using the rails for every route.', portrait: 'rival_lark', color: '#7ac6e0', ai: ai(0.03, { pos: 0.96, look: 8, bank: 1.6, safe: 0.22 }) },
  { id: 'bram', name: 'Bram', venue: 'seabreak-ferry', tag: 'Escape artist', traits: ['Tight kicks', 'Defence'], tags: ['kicks', 'safeties'], style: 'Converts tight kick escapes and hands back hard tables.', portrait: 'rival_bram', color: '#b0a088', ai: ai(0.029, { safe: 0.34, sTry: 16, bank: 1.2, pos: 0.85 }) },
  { id: 'uma', name: 'Uma', venue: 'seabreak-ferry', tag: 'Closer', traits: ['Two-way patterns', 'Closeouts'], tags: ['two-way', 'closeouts'], style: 'Favors two-way patterns and recognises closeout chances.', portrait: 'rival_uma', color: '#d6a84e', reward: 'cue-umas-route', ai: ai(0.027, { pos: 0.98, look: 8, safe: 0.3, sTry: 16, psig: 0.035 }) },
  // The Gilded Hotel
  { id: 'celeste', name: 'Celeste', venue: 'gilded-hotel', tag: 'Percentage', traits: ['High-percentage runs', 'No thin cuts'], tags: ['straight-pots', 'position'], style: 'Plays high-percentage runs and refuses thin cuts.', portrait: 'rival_celeste', color: '#f6e2b0', ai: ai(0.026, { thin: 0.65, pos: 0.96, look: 8, safe: 0.25, sTry: 12, psig: 0.035 }) },
  { id: 'dorian', name: 'Dorian', venue: 'gilded-hotel', tag: 'Attacker', traits: ['Attacking banks', 'Sharp defence'], tags: ['banks', 'safeties'], style: 'Mixes attacking banks with sharp defence.', portrait: 'rival_dorian', color: '#9a4a5a', ai: ai(0.025, { bank: 2.2, safe: 0.33, sTry: 16, pos: 0.9, psig: 0.035 }) },
  { id: 'esme', name: 'Esme', venue: 'gilded-hotel', tag: 'All-rounder', traits: ['Adapts to the table', 'Complete game'], tags: ['patterns', 'safeties', 'combos'], style: 'Adapts to leaves, cover and traffic. The toughest all-round player in town.', portrait: 'rival_esme', color: '#e6c27a', reward: 'cue-esmes-eight', ai: ai(0.021, { pos: 1, look: 8, safe: 0.32, sTry: 18, bank: 1.15, combo: true, thin: 0.25, psig: 0.03, brk: 0.5 }) },
];

// ---------------------------------------------------------------- cues
type C = Record<string, string>;
/** cue finish: pattern + palette + material treatment (wood family and grip) for the cue renderer */
const cue = (id: string, name: string, venue: string, price: number, pattern: string, mat: string, grip: string, colors: C, desc: string, earn?: Item['earn']): Item => ({ id, name, slot: 'cue', price, venue, desc, pattern, mat, grip, colors, earn });
const PRICES: Record<string, { cues: [number, number, number]; balls: number; felt: number }> = {
  'maple-rec': { cues: [200, 325, 475], balls: 350, felt: 250 },
  'bowling-annex': { cues: [200, 325, 475], balls: 350, felt: 250 },
  brickworks: { cues: [350, 525, 750], balls: 550, felt: 375 },
  'sunset-motel': { cues: [350, 525, 750], balls: 550, felt: 375 },
  'cedar-lodge': { cues: [500, 750, 1000], balls: 750, felt: 500 },
  'marble-gallery': { cues: [500, 750, 1000], balls: 750, felt: 500 },
  'seabreak-ferry': { cues: [675, 950, 1300], balls: 950, felt: 650 },
  'gilded-hotel': { cues: [675, 950, 1300], balls: 950, felt: 650 },
};
export const V8_PRICES = PRICES;
const P = (v: string, i: number) => PRICES[v].cues[i];
const rv = (id: string, name: string): Item['earn'] => ({ kind: 'rival', id, text: `Win a rack against ${name}` });
const cp = (id: string, name: string): Item['earn'] => ({ kind: 'cup', id, text: `Win the ${name}` });
const tr = (tour: string, stop: number, tourName: string, venueName: string): Item['earn'] => ({ kind: 'tour', id: `${tour}:${stop}`, text: `Score 2+ points at the ${venueName} stop of ${tourName}` });

/** each venue row: three shop cues, rival cue, cup cue, Tour cue (in that order) */
export const V8_CUES: Item[] = [
  // Maple Rec
  cue('cue-gym-maple', 'Gym Maple', 'maple-rec', P('maple-rec', 0), 'grain', 'maple', 'nylon', { butt: '#d8a868', wrap: '#2a1a0e', shaft: '#f3e0b8', accent: '#b8743a' }, 'Blond gym-floor maple with a plain nylon wrap.'),
  cue('cue-scorecard', 'Scorecard', 'maple-rec', P('maple-rec', 1), 'score', 'maple', 'linen', { butt: '#e9dcc0', wrap: '#2a3a5a', shaft: '#f3e0b8', accent: '#c8504a', accent2: '#2a3a5a' }, 'Cream lacquer ruled like a league scorecard.'),
  cue('cue-birch-relay', 'Birch Relay', 'maple-rec', P('maple-rec', 2), 'relay', 'birch', 'leather', { butt: '#efe4cc', wrap: '#3a2a1a', shaft: '#f4e4c0', accent: '#e0a453', accent2: '#5f9a6a' }, 'Pale birch with relay-baton color bands.'),
  cue('cue-jos-follow', "Jo's Follow", 'maple-rec', -1, 'pennant', 'maple', 'linen', { butt: '#f2c14e', wrap: '#1c1a14', shaft: '#f3e0b8', accent: '#1c1a14', accent2: '#ffffff' }, 'Signature cue of Maple Rec.', rv('jo', 'Jo')),
  cue('cue-maple-pennant', 'Maple Pennant', 'maple-rec', -1, 'pennant', 'maple', 'leather', { butt: '#8a3a2a', wrap: '#2a1208', shaft: '#f3e0b8', accent: '#e0a453', accent2: '#fff1dc' }, 'Rec Open title cue.', cp('rec-open', 'Rec Open')),
  cue('cue-recreation-line', 'Recreation Line', 'maple-rec', -1, 'stripe', 'maple', 'woven', { butt: '#5f9a6a', wrap: '#1a2a1c', shaft: '#f3e0b8', accent: '#e0a453' }, 'Tour cue of Maple Rec.', tr('neighborhood-hop', 0, 'Neighborhood Hop', 'Maple Rec')),
  // Bowling Annex
  cue('cue-lane-ash', 'Lane Ash', 'bowling-annex', P('bowling-annex', 0), 'grain', 'ash', 'nylon', { butt: '#e2c89a', wrap: '#4a1420', shaft: '#f3e0b8', accent: '#d9584f' }, 'Straight-grain ash like a lane board.'),
  cue('cue-split-pin', 'Split Pin', 'bowling-annex', P('bowling-annex', 1), 'pin', 'lacquer', 'leather', { butt: '#f4efe6', wrap: '#5a1a24', shaft: '#f3e0b8', accent: '#d9584f', accent2: '#1c1c22' }, 'White pin lacquer with twin red neck stripes.'),
  cue('cue-marquee-stripe', 'Marquee Stripe', 'bowling-annex', P('bowling-annex', 2), 'marquee', 'walnut', 'woven', { butt: '#4a1420', wrap: '#1c0a10', shaft: '#f3e0b8', accent: '#ffb46a', accent2: '#ffe9c0' }, 'Burgundy walnut with marquee bulb dots.'),
  cue('cue-piper-break', 'Piper Break', 'bowling-annex', -1, 'chevron', 'lacquer', 'leather', { butt: '#ff9a3c', wrap: '#2a1206', shaft: '#f3e0b8', accent: '#1c1c22', accent2: '#ffe9c0' }, 'Signature cue of the Bowling Annex.', rv('piper', 'Piper')),
  cue('cue-tenth-frame', 'Tenth Frame', 'bowling-annex', -1, 'frames', 'ebony', 'leather', { butt: '#1c1418', wrap: '#4a1420', shaft: '#f3e0b8', accent: '#d9584f', accent2: '#ffd8a0' }, 'Annex Classic title cue.', cp('annex-classic', 'Annex Classic')),
  cue('cue-alley-lights', 'Alley Lights', 'bowling-annex', -1, 'dots', 'lacquer', 'woven', { butt: '#2a1a3a', wrap: '#140a1c', shaft: '#f3e0b8', accent: '#ffb46a', accent2: '#ff6f61' }, 'Tour cue of the Bowling Annex.', tr('neighborhood-hop', 1, 'Neighborhood Hop', 'Bowling Annex')),
  // Brickworks
  cue('cue-iron-ash', 'Iron Ash', 'brickworks', P('brickworks', 0), 'grain', 'ash', 'rope', { butt: '#8a8478', wrap: '#2a2a30', shaft: '#f1dcae', accent: '#4a4a52' }, 'Smoked ash with an iron-grey collar.'),
  cue('cue-kiln-stripe', 'Kiln Stripe', 'brickworks', P('brickworks', 1), 'kiln', 'lacquer', 'linen', { butt: '#c8643c', wrap: '#2a120a', shaft: '#f1dcae', accent: '#ffd0a0', accent2: '#7a2a14' }, 'Fired terracotta with glazed kiln bands.'),
  cue('cue-rivet-walnut', 'Rivet Walnut', 'brickworks', P('brickworks', 2), 'rivet', 'walnut', 'leather', { butt: '#5a3422', wrap: '#1c120c', shaft: '#f1dcae', accent: '#c9a27a', accent2: '#8a96d8' }, 'Dark walnut set with copper rivet points.'),
  cue('cue-veras-cover', "Vera's Cover", 'brickworks', -1, 'shield', 'ebony', 'leather', { butt: '#2a1a2a', wrap: '#120a12', shaft: '#f1dcae', accent: '#e8925a', accent2: '#ffd0a0' }, 'Signature cue of the Brickworks.', rv('vera', 'Vera')),
  cue('cue-foundry-brass', 'Foundry Brass', 'brickworks', -1, 'rings', 'metal', 'woven', { butt: '#b88a3a', wrap: '#2a1a0a', shaft: '#f1dcae', accent: '#ffe08a', accent2: '#5a3422' }, 'Foundry Cup title cue.', cp('foundry-cup', 'Foundry Cup')),
  cue('cue-shift-bell', 'Shift Bell', 'brickworks', -1, 'bands', 'lacquer', 'rope', { butt: '#3a4070', wrap: '#141830', shaft: '#f1dcae', accent: '#c8643c', accent2: '#ffd0a0' }, 'Tour cue of the Brickworks.', tr('west-side-loop', 0, 'West Side Loop', 'Brickworks')),
  // Sunset Motel
  cue('cue-pool-tile', 'Pool Tile', 'sunset-motel', P('sunset-motel', 0), 'tile', 'lacquer', 'nylon', { butt: '#f2ead8', wrap: '#1c3440', shaft: '#f3e0b8', accent: '#3f8fa8', accent2: '#ffffff' }, 'Cream lacquer with a petrol-blue pool tile grid.'),
  cue('cue-apricot-key', 'Apricot Key', 'sunset-motel', P('sunset-motel', 1), 'key', 'maple', 'leather', { butt: '#ff9f6a', wrap: '#3a1a0c', shaft: '#f3e0b8', accent: '#fff0e0', accent2: '#c8643c' }, 'Apricot maple with a motel key-tag inlay.'),
  cue('cue-postcard-blue', 'Postcard Blue', 'sunset-motel', P('sunset-motel', 2), 'postcard', 'lacquer', 'woven', { butt: '#2a6a8a', wrap: '#0c2230', shaft: '#f3e0b8', accent: '#ffd2a0', accent2: '#ff7a59' }, 'Postcard-blue lacquer with a sunset stamp.'),
  cue('cue-talis-cut', "Tali's Cut", 'sunset-motel', -1, 'slash', 'ebony', 'leather', { butt: '#1c1418', wrap: '#ff7a59', shaft: '#f3e0b8', accent: '#ff7a59', accent2: '#ffd2a0' }, 'Signature cue of the Sunset Motel.', rv('tali', 'Tali')),
  cue('cue-vacancy-gold', 'Vacancy Gold', 'sunset-motel', -1, 'marquee', 'metal', 'leather', { butt: '#d8a84a', wrap: '#2a1a0a', shaft: '#f3e0b8', accent: '#ff7a59', accent2: '#fff0c0' }, 'Sunset Open title cue.', cp('sunset-open', 'Sunset Open')),
  cue('cue-coast-road', 'Coast Road', 'sunset-motel', -1, 'wave', 'lacquer', 'rope', { butt: '#1c3440', wrap: '#0c1820', shaft: '#f3e0b8', accent: '#ff9f6a', accent2: '#7ac6e0' }, 'Tour cue of the Sunset Motel.', tr('west-side-loop', 1, 'West Side Loop', 'Sunset Motel')),
  // Cedar Lodge
  cue('cue-cedar-grain', 'Cedar Grain', 'cedar-lodge', P('cedar-lodge', 0), 'grain', 'cedar', 'linen', { butt: '#a8603a', wrap: '#2a1a10', shaft: '#f1dcae', accent: '#5f9a6a' }, 'Red cedar with a bold open grain.'),
  cue('cue-slate-wrap', 'Slate Wrap', 'cedar-lodge', P('cedar-lodge', 1), 'slate', 'ebony', 'woven', { butt: '#4a5058', wrap: '#22262c', shaft: '#f1dcae', accent: '#8a9aa0', accent2: '#5f9a6a' }, 'Slate-grey lacquer over a woven grip.'),
  cue('cue-timber-rings', 'Timber Rings', 'cedar-lodge', P('cedar-lodge', 2), 'growth', 'walnut', 'leather', { butt: '#6a4a2a', wrap: '#1c140c', shaft: '#f1dcae', accent: '#e0b04a', accent2: '#3a2414' }, 'Walnut inlaid with growth-ring arcs.'),
  cue('cue-antons-line', "Anton's Line", 'cedar-lodge', -1, 'stripe', 'ebony', 'leather', { butt: '#1c2a22', wrap: '#0c140f', shaft: '#f1dcae', accent: '#e0b04a' }, 'Signature cue of Cedar Lodge.', rv('anton', 'Anton')),
  cue('cue-lodge-crest', 'Lodge Crest', 'cedar-lodge', -1, 'crest', 'walnut', 'leather', { butt: '#2a4a32', wrap: '#14241a', shaft: '#f1dcae', accent: '#e0b04a', accent2: '#fff0c8' }, 'Timber Invitational title cue.', cp('timber-invitational', 'Timber Invitational')),
  cue('cue-lantern-trail', 'Lantern Trail', 'cedar-lodge', -1, 'dots', 'cedar', 'rope', { butt: '#3a2414', wrap: '#1c120a', shaft: '#f1dcae', accent: '#ffc47a', accent2: '#5f9a6a' }, 'Tour cue of Cedar Lodge.', tr('the-quiet-rooms', 0, 'The Quiet Rooms', 'Cedar Lodge')),
  // Marble Gallery
  cue('cue-frame-black', 'Frame Black', 'marble-gallery', P('marble-gallery', 0), 'frames', 'ebony', 'nylon', { butt: '#141218', wrap: '#08080c', shaft: '#f1dcae', accent: '#e8e2f6' }, 'Ink-black lacquer ruled with thin white frames.'),
  cue('cue-plinth-ash', 'Plinth Ash', 'marble-gallery', P('marble-gallery', 1), 'grain', 'ash', 'linen', { butt: '#e8e2d8', wrap: '#3a3640', shaft: '#f4e4c0', accent: '#a08ae0' }, 'Bleached ash pale as a gallery plinth.'),
  cue('cue-violet-vein', 'Violet Vein', 'marble-gallery', P('marble-gallery', 2), 'vein', 'stone', 'leather', { butt: '#ece8f4', wrap: '#2a2040', shaft: '#f4e4c0', accent: '#a08ae0', accent2: '#5a4a8a' }, 'Marble-white with violet veining.'),
  cue('cue-zuris-sequence', "Zuri's Sequence", 'marble-gallery', -1, 'sequence', 'ebony', 'leather', { butt: '#1e1a2a', wrap: '#0c0a14', shaft: '#f4e4c0', accent: '#d8d0ff', accent2: '#a08ae0' }, 'Signature cue of the Marble Gallery.', rv('zuri', 'Zuri')),
  cue('cue-gallery-proof', 'Gallery Proof', 'marble-gallery', -1, 'diamond', 'stone', 'leather', { butt: '#d8d2c8', wrap: '#1e1a2a', shaft: '#f4e4c0', accent: '#141218', accent2: '#e6c27a' }, 'Gallery Masters title cue.', cp('gallery-masters', 'Gallery Masters')),
  cue('cue-open-edition', 'Open Edition', 'marble-gallery', -1, 'mosaic', 'lacquer', 'woven', { butt: '#5a4a8a', wrap: '#1e1a2a', shaft: '#f4e4c0', accent: '#e8e2f6', accent2: '#c86a9a' }, 'Tour cue of the Marble Gallery.', tr('the-quiet-rooms', 1, 'The Quiet Rooms', 'Marble Gallery')),
  // Seabreak Ferry
  cue('cue-deck-teak', 'Deck Teak', 'seabreak-ferry', P('seabreak-ferry', 0), 'deck', 'teak', 'rope', { butt: '#9a6a3a', wrap: '#2a1a0c', shaft: '#f1dcae', accent: '#e9e0cf', accent2: '#3a2414' }, 'Oiled teak laid like a ship deck.'),
  cue('cue-tideglass', 'Tideglass', 'seabreak-ferry', P('seabreak-ferry', 1), 'wave', 'glass', 'leather', { butt: '#3a8aa0', wrap: '#0c2230', shaft: '#f1dcae', accent: '#bfeef0', accent2: '#ffffff' }, 'Sea-glass teal with a tide line.'),
  cue('cue-signal-rope', 'Signal Rope', 'seabreak-ferry', P('seabreak-ferry', 2), 'flags', 'walnut', 'rope', { butt: '#1c2a40', wrap: '#e9e0cf', shaft: '#f1dcae', accent: '#d6584a', accent2: '#e6c27a' }, 'Navy walnut with signal-flag inlays and a rope grip.'),
  cue('cue-umas-route', "Uma's Route", 'seabreak-ferry', -1, 'route', 'ebony', 'leather', { butt: '#0f2236', wrap: '#08121e', shaft: '#f1dcae', accent: '#d6a84e', accent2: '#7ac6e0' }, 'Signature cue of the Seabreak Ferry.', rv('uma', 'Uma')),
  cue('cue-bridge-brass', 'Bridge Brass', 'seabreak-ferry', -1, 'rings', 'metal', 'leather', { butt: '#c8963e', wrap: '#1c140a', shaft: '#f1dcae', accent: '#0f2236', accent2: '#ffe8a0' }, 'Seabreak Crossing title cue.', cp('seabreak-crossing', 'Seabreak Crossing')),
  cue('cue-crossing-line', 'Crossing Line', 'seabreak-ferry', -1, 'chevron', 'lacquer', 'woven', { butt: '#e9e0cf', wrap: '#0f2236', shaft: '#f1dcae', accent: '#0f2236', accent2: '#d6a84e' }, 'Tour cue of the Seabreak Ferry.', tr('last-light-circuit', 0, 'Last Light Circuit', 'Seabreak Ferry')),
  // The Gilded Hotel
  cue('cue-lobby-walnut', 'Lobby Walnut', 'gilded-hotel', P('gilded-hotel', 0), 'grain', 'walnut', 'leather', { butt: '#4a2e1a', wrap: '#1c120a', shaft: '#f4e2bc', accent: '#e6c27a' }, 'Polished lobby walnut with champagne rings.'),
  cue('cue-velvet-sleeve', 'Velvet Sleeve', 'gilded-hotel', P('gilded-hotel', 1), 'velvet', 'ebony', 'velvet', { butt: '#1e140c', wrap: '#6a1a2a', shaft: '#f4e2bc', accent: '#e6c27a', accent2: '#9a4a5a' }, 'Black ebony with a burgundy velvet sleeve.'),
  cue('cue-deco-marquetry', 'Deco Marquetry', 'gilded-hotel', P('gilded-hotel', 2), 'deco', 'walnut', 'leather', { butt: '#2a1a0e', wrap: '#140c06', shaft: '#f4e2bc', accent: '#f6e2b0', accent2: '#141218' }, 'Art deco sunburst marquetry in walnut and holly.'),
  cue('cue-esmes-eight', "Esme's Eight", 'gilded-hotel', -1, 'eight', 'ebony', 'leather', { butt: '#0c0a08', wrap: '#1e140c', shaft: '#f4e2bc', accent: '#e6c27a', accent2: '#ffffff' }, 'Signature cue of the Gilded Hotel.', rv('esme', 'Esme')),
  cue('cue-grand-key', 'Grand Key', 'gilded-hotel', -1, 'key', 'metal', 'leather', { butt: '#e6c27a', wrap: '#2a1a0e', shaft: '#f4e2bc', accent: '#1e140c', accent2: '#fff4d8' }, 'Grand Suite Final title cue.', cp('grand-suite-final', 'Grand Suite Final')),
  cue('cue-champagne-hour', 'Champagne Hour', 'gilded-hotel', -1, 'bubbles', 'lacquer', 'velvet', { butt: '#f6e2b0', wrap: '#2a1a0e', shaft: '#f4e2bc', accent: '#c89a4a', accent2: '#ffffff' }, 'Tour cue of the Gilded Hotel.', tr('last-light-circuit', 1, 'Last Light Circuit', 'The Gilded Hotel')),
];

// ---------------------------------------------------------------- ball sets
/** a complete 16-ball appearance. `pattern` is the material finish the renderer draws. */
const balls = (id: string, name: string, venue: string, price: number, finish: string, colors: C, desc: string, earn?: Item['earn']): Item => ({ id, name, slot: 'balls', price, venue, desc, pattern: finish, colors, earn });
export const DEFAULT_BALLS = balls('balls-classic', 'Classic', 'neighborhood', 0, 'classic', {}, 'The house set: bright resin with crisp numbers.');
export const V8_BALLS: Item[] = [
  balls('balls-recreation-gloss', 'Recreation Gloss', 'maple-rec', PRICES['maple-rec'].balls, 'gloss', { band: '#ffffff' }, 'Bright, hard gloss with a sharp window highlight.'),
  balls('balls-league-enamel', 'League Enamel', 'maple-rec', -1, 'enamel', { band: '#fff4e0' }, 'Rec Open set: flat league enamel with a warm cream band.', cp('rec-open', 'Rec Open')),
  balls('balls-pinstripe-lacquer', 'Pinstripe Lacquer', 'bowling-annex', PRICES['bowling-annex'].balls, 'lacquer', { band: '#ffffff', pin: '#1c1c22' }, 'Deep lacquer with a fine pinstripe edge on every band.'),
  balls('balls-alley-pearls', 'Alley Pearls', 'bowling-annex', -1, 'pearl', { band: '#fff8f0' }, 'Annex Classic set: pearlescent swirl under clear coat.', cp('annex-classic', 'Annex Classic')),
  balls('balls-porcelain-works', 'Porcelain Works', 'brickworks', PRICES.brickworks.balls, 'porcelain', { band: '#fbf8f2' }, 'Soft porcelain with a broad, gentle highlight.'),
  balls('balls-kiln-marbled', 'Kiln Marbled', 'brickworks', -1, 'marbled', { band: '#f6efe4' }, 'Foundry Cup set: kiln-fired marbling in each color.', cp('foundry-cup', 'Foundry Cup')),
  balls('balls-postcard-gloss', 'Postcard Gloss', 'sunset-motel', PRICES['sunset-motel'].balls, 'sunset', { band: '#fffaf2' }, 'Warm gloss that catches an apricot rim light.'),
  balls('balls-poolside-ceramic', 'Poolside Ceramic', 'sunset-motel', -1, 'ceramic', { band: '#f4fbff' }, 'Sunset Open set: glazed ceramic with a fine crackle.', cp('sunset-open', 'Sunset Open')),
  balls('balls-lodge-satin', 'Lodge Satin', 'cedar-lodge', PRICES['cedar-lodge'].balls, 'satin', { band: '#f4efe4' }, 'Low-sheen satin that reads calmly under lamp light.'),
  balls('balls-campfire-resin', 'Campfire Resin', 'cedar-lodge', -1, 'resin', { band: '#fff2dc' }, 'Timber Invitational set: deep resin with an ember glow.', cp('timber-invitational', 'Timber Invitational')),
  balls('balls-gallery-porcelain', 'Gallery Porcelain', 'marble-gallery', PRICES['marble-gallery'].balls, 'porcelain', { band: '#ffffff', edge: '#141218' }, 'Museum porcelain with an ink-fine band edge.'),
  balls('balls-framed-agate', 'Framed Agate', 'marble-gallery', -1, 'agate', { band: '#f8f4ff' }, 'Gallery Masters set: banded agate layers.', cp('gallery-masters', 'Gallery Masters')),
  balls('balls-signal-enamel', 'Signal Enamel', 'seabreak-ferry', PRICES['seabreak-ferry'].balls, 'enamel', { band: '#ffffff', edge: '#0f2236' }, 'Navy-edged signal enamel.'),
  balls('balls-sea-glass-gloss', 'Sea Glass Gloss', 'seabreak-ferry', -1, 'glass', { band: '#f2fbfb' }, 'Seabreak Crossing set: frosted sea-glass depth.', cp('seabreak-crossing', 'Seabreak Crossing')),
  balls('balls-deco-satin', 'Deco Satin', 'gilded-hotel', PRICES['gilded-hotel'].balls, 'deco', { band: '#fff8e8', edge: '#c89a4a' }, 'Satin with a champagne deco band edge.'),
  balls('balls-grand-opal', 'Grand Opal', 'gilded-hotel', -1, 'opal', { band: '#fffaf4' }, 'Grand Suite Final set: opal fire under deep gloss.', cp('grand-suite-final', 'Grand Suite Final')),
];

// ---------------------------------------------------------------- felts and trims
/** cloth color + restrained weave; never geometry, grip or rebound */
const felt = (id: string, name: string, venue: string, price: number, f: string, dark: string, weave: string, desc: string, earn?: Item['earn']): Item => ({ id, name, slot: 'felt', price, venue, desc, pattern: weave, colors: { felt: f, dark }, earn });
const all3 = (v: string, name: string): Item['earn'] => ({ kind: 'rivals', id: v, text: `Beat all three ${name} rivals` });
export const V8_FELTS: Item[] = [
  felt('felt-classic-fern', 'Classic Fern', 'maple-rec', PRICES['maple-rec'].felt, '#2f7a3e', '#21582c', 'twill', 'Traditional fern-green cloth.'),
  felt('felt-schoolhouse-blue', 'Schoolhouse Blue', 'maple-rec', -1, '#2a5a8a', '#1c4064', 'plain', 'Chalkboard blue with a plain weave.', all3('maple-rec', 'Maple Rec')),
  felt('felt-lane-plum', 'Lane Plum', 'bowling-annex', PRICES['bowling-annex'].felt, '#6a3058', '#4a1f3e', 'twill', 'Plum cloth with a fine twill.'),
  felt('felt-midnight-spruce', 'Midnight Spruce', 'bowling-annex', -1, '#1a4a46', '#103432', 'fine', 'Deep spruce, tournament fine.', all3('bowling-annex', 'Bowling Annex')),
  felt('felt-mill-olive', 'Mill Olive', 'brickworks', PRICES.brickworks.felt, '#5a6a2e', '#3e4a1e', 'herringbone', 'Olive mill cloth with a soft herringbone.'),
  felt('felt-cinder-blue', 'Cinder Blue', 'brickworks', -1, '#34447a', '#232f58', 'twill', 'Cinder blue under indigo shadow.', all3('brickworks', 'Brickworks')),
  felt('felt-deep-petrol', 'Deep Petrol', 'sunset-motel', PRICES['sunset-motel'].felt, '#1c5a68', '#123e4a', 'fine', 'Petrol-blue motel cloth.'),
  felt('felt-roadside-slate', 'Roadside Slate', 'sunset-motel', -1, '#4a5a64', '#334048', 'plain', 'Cool roadside slate grey.', all3('sunset-motel', 'Sunset Motel')),
  felt('felt-pine-moss', 'Pine Moss', 'cedar-lodge', PRICES['cedar-lodge'].felt, '#3a6a3a', '#284a28', 'wool', 'Mossy pine wool.'),
  felt('felt-lodge-denim', 'Lodge Denim', 'cedar-lodge', -1, '#2e4a74', '#203452', 'herringbone', 'Washed denim blue.', all3('cedar-lodge', 'Cedar Lodge')),
  felt('felt-museum-navy', 'Museum Navy', 'marble-gallery', PRICES['marble-gallery'].felt, '#1f2f5a', '#152140', 'fine', 'Quiet museum navy.'),
  felt('felt-gallery-violet', 'Gallery Violet', 'marble-gallery', -1, '#4e3a7a', '#362858', 'twill', 'Violet skylight cloth.', all3('marble-gallery', 'Marble Gallery')),
  felt('felt-channel-teal', 'Channel Teal', 'seabreak-ferry', PRICES['seabreak-ferry'].felt, '#1a6a6a', '#114a4a', 'fine', 'Channel-water teal.'),
  felt('felt-storm-indigo', 'Storm Indigo', 'seabreak-ferry', -1, '#2c3470', '#1e2450', 'wool', 'Storm-cloud indigo wool.', all3('seabreak-ferry', 'Seabreak Ferry')),
  felt('felt-peacock-wool', 'Peacock Wool', 'gilded-hotel', PRICES['gilded-hotel'].felt, '#145a5e', '#0e4044', 'wool', 'Peacock blue-green wool.'),
  felt('felt-midnight-cabernet', 'Midnight Cabernet', 'gilded-hotel', -1, '#5a1e2e', '#3e1420', 'fine', 'Cabernet cloth for late play.', all3('gilded-hotel', 'The Gilded Hotel')),
];
const trim = (id: string, name: string, venue: string, colors: C, desc: string, vname: string): Item => ({ id, name, slot: 'trim', price: -1, venue, desc, colors, earn: { kind: 'ledger', id: venue, text: `Complete ${vname}` } });
export const V8_TRIMS: Item[] = [
  trim('trim-maple-corner', 'Maple Corner', 'maple-rec', { wood: '#c8925a', wood2: '#8a5a32', metal: '#e0a453', dia: '#fff1dc' }, 'Honey maple with amber corner caps.', 'Maple Rec'),
  trim('trim-brushed-lane', 'Brushed Lane', 'bowling-annex', { wood: '#e2c89a', wood2: '#a8865a', metal: '#d9584f', dia: '#ffe9e4' }, 'Lane maple with brushed red caps.', 'the Bowling Annex'),
  trim('trim-rivet-copper', 'Rivet Copper', 'brickworks', { wood: '#5a3422', wood2: '#2e1a10', metal: '#d9884e', dia: '#ffd0a0' }, 'Dark mill timber with copper rivets.', 'the Brickworks'),
  trim('trim-motel-chrome', 'Motel Chrome', 'sunset-motel', { wood: '#2a5a6a', wood2: '#163440', metal: '#e8eef2', dia: '#ff9f6a' }, 'Petrol lacquer with mid-century chrome.', 'the Sunset Motel'),
  trim('trim-cedar-inset', 'Cedar Inset', 'cedar-lodge', { wood: '#8a4a2a', wood2: '#4a2414', metal: '#5f9a6a', dia: '#ffc47a' }, 'Cedar rail with forest-green insets.', 'Cedar Lodge'),
  trim('trim-marble-edge', 'Marble Edge', 'marble-gallery', { wood: '#e6e2da', wood2: '#a8a29a', metal: '#141218', dia: '#a08ae0' }, 'Pale stone edge with ink caps.', 'the Marble Gallery'),
  trim('trim-deck-brass', 'Deck Brass', 'seabreak-ferry', { wood: '#9a6a3a', wood2: '#5a3a1c', metal: '#d6a84e', dia: '#0f2236' }, 'Teak decking with brass fittings.', 'the Seabreak Ferry'),
  trim('trim-gilded-inlay', 'Gilded Inlay', 'gilded-hotel', { wood: '#3a2414', wood2: '#1c120a', metal: '#e6c27a', dia: '#f6e2b0' }, 'Dark walnut with gilded inlay.', 'the Gilded Hotel'),
];

// ---------------------------------------------------------------- cups
const guideText = { full: 'Any guide', short: 'Short guide at most', pro: 'Pro guide (aim line only)' } as const;
export function cupDef(id: string, name: string, venue: string, stages: [string, number][], guideMax: 'full' | 'short' | 'pro', clock: number, trophyName: string, reward: string, names: Record<string, string>): Cup {
  const st = stages.map(([rival, wins]) => ({ rival, wins }));
  const fmt = st.length === 2 ? `One rack against ${names[st[0].rival]}, then best of ${st[1].wins * 2 - 1} against ${names[st[1].rival]}.` : `Best of ${st[0].wins * 2 - 1} racks against ${names[st[0].rival]}.`;
  const clk = clock ? `a ${clock} second shot clock` : 'no shot clock';
  return { id, name, venue, stages: st, guideMax, clock, winnerBreaks: false, trophy: `trophy-${id}`, trophyName, conditions: `${fmt} Alternating break. ${guideText[guideMax]}, ${clk}.`, reward };
}
const N = Object.fromEntries(V8_RIVALS.map((r) => [r.id, r.name]));
export const V8_CUPS: Cup[] = [
  cupDef('rec-open', 'Rec Open', 'maple-rec', [['jo', 2]], 'full', 0, 'Rec Open Cup', 'cue-maple-pennant', N),
  cupDef('annex-classic', 'Annex Classic', 'bowling-annex', [['milo', 1], ['piper', 2]], 'full', 0, 'Annex Classic Cup', 'cue-tenth-frame', N),
  cupDef('foundry-cup', 'Foundry Cup', 'brickworks', [['vera', 2]], 'short', 0, 'Foundry Cup', 'cue-foundry-brass', N),
  cupDef('sunset-open', 'Sunset Open', 'sunset-motel', [['marcel', 1], ['tali', 2]], 'short', 0, 'Sunset Open Cup', 'cue-vacancy-gold', N),
  cupDef('timber-invitational', 'Timber Invitational', 'cedar-lodge', [['anton', 2]], 'short', 60, 'Timber Cup', 'cue-lodge-crest', N),
  cupDef('gallery-masters', 'Gallery Masters', 'marble-gallery', [['ivo', 1], ['zuri', 2]], 'short', 60, 'Gallery Masters Cup', 'cue-gallery-proof', N),
  cupDef('seabreak-crossing', 'Seabreak Crossing', 'seabreak-ferry', [['uma', 2]], 'short', 45, 'Crossing Cup', 'cue-bridge-brass', N),
  cupDef('grand-suite-final', 'Grand Suite Final', 'gilded-hotel', [['esme', 3]], 'pro', 45, 'Grand Suite Trophy', 'cue-grand-key', N),
];
/** cup ball set granted with the first title (listed beside the cue on the cup card) */
export const CUP_BALLS: Record<string, string> = Object.fromEntries(V8_BALLS.filter((b) => b.earn?.kind === 'cup').map((b) => [b.earn!.id, b.id]));

// ---------------------------------------------------------------- District Tours
export type TourBonus =
  | { kind: 'run'; n: number }
  | { kind: 'bank' }
  | { kind: 'eight' }
  | { kind: 'escape' }
  | { kind: 'safety' }
  | { kind: 'combo' };
export interface TourStop {
  venue: string;
  rival: string;
  bonus: TourBonus;
  /** a familiar room: never unlocks a new venue reward */
  guest: boolean;
}
export interface Tour {
  id: string;
  name: string;
  /** opens once both of these venues are open */
  opensWith: [string, string];
  guideMax: 'full' | 'short';
  stops: [TourStop, TourStop, TourStop];
  blurb: string;
}
export const TOURS: Tour[] = [
  {
    id: 'neighborhood-hop',
    name: 'Neighborhood Hop',
    opensWith: ['maple-rec', 'bowling-annex'],
    guideMax: 'full',
    blurb: 'Rec room, lanes and the old corner bar, all in one evening.',
    stops: [
      { venue: 'maple-rec', rival: 'benny', bonus: { kind: 'run', n: 2 }, guest: false },
      { venue: 'bowling-annex', rival: 'piper', bonus: { kind: 'bank' }, guest: false },
      { venue: 'neighborhood', rival: 'mia', bonus: { kind: 'eight' }, guest: true },
    ],
  },
  {
    id: 'west-side-loop',
    name: 'West Side Loop',
    opensWith: ['brickworks', 'sunset-motel'],
    guideMax: 'full',
    blurb: 'The mill, the motel and a nightcap on the roof.',
    stops: [
      { venue: 'brickworks', rival: 'cal', bonus: { kind: 'bank' }, guest: false },
      { venue: 'sunset-motel', rival: 'tali', bonus: { kind: 'run', n: 3 }, guest: false },
      { venue: 'rooftop', rival: 'noor', bonus: { kind: 'escape' }, guest: true },
    ],
  },
  {
    id: 'the-quiet-rooms',
    name: 'The Quiet Rooms',
    opensWith: ['cedar-lodge', 'marble-gallery'],
    guideMax: 'short',
    blurb: 'Lodge, gallery and the harbor: patient tables for patient players.',
    stops: [
      { venue: 'cedar-lodge', rival: 'hollis', bonus: { kind: 'safety' }, guest: false },
      { venue: 'marble-gallery', rival: 'zuri', bonus: { kind: 'combo' }, guest: false },
      { venue: 'harbor', rival: 'ines', bonus: { kind: 'bank' }, guest: true },
    ],
  },
  {
    id: 'last-light-circuit',
    name: 'Last Light Circuit',
    opensWith: ['seabreak-ferry', 'gilded-hotel'],
    guideMax: 'short',
    blurb: 'The ferry, the grand hotel and a last rack at Aurora.',
    stops: [
      { venue: 'seabreak-ferry', rival: 'uma', bonus: { kind: 'escape' }, guest: false },
      { venue: 'gilded-hotel', rival: 'esme', bonus: { kind: 'run', n: 4 }, guest: false },
      { venue: 'aurora-club', rival: 'sloane', bonus: { kind: 'eight' }, guest: true },
    ],
  },
];
/** plain-language bonus rule, aligned with the authoritative rack stats the check reads */
export function bonusText(b: TourBonus): string {
  switch (b.kind) {
    case 'run':
      return `win with ${b.n} scoring shots in one visit (break excluded)`;
    case 'bank':
      return 'win and pot a called bank legally';
    case 'eight':
      return 'win on a legally called 8';
    case 'escape':
      return 'win and make a legal cushion-first escape (cue ball off a cushion first, then a legal hit)';
    case 'safety':
      return 'win and play a called safety that forces a kick or a foul on the rival’s next visit';
    case 'combo':
      return 'win and pot your ball with a legal combination';
  }
}
export const TOUR_PATCH_TIERS = { silver: 5, gold: 8 } as const;
const patchColors: Record<string, [string, string]> = {
  'neighborhood-hop': ['#e0a453', '#3a2414'],
  'west-side-loop': ['#ff9f6a', '#1c3440'],
  'the-quiet-rooms': ['#a08ae0', '#1c2a22'],
  'last-light-circuit': ['#e6c27a', '#0f2236'],
};
/** three patches per Tour (player-card emblems): complete all three stops, 5 points, 8 points */
export function tourPatches(tours: Tour[], colors: Record<string, [string, string]>): Item[] {
  return tours.flatMap((t) => {
    const [a, b] = colors[t.id];
    return [
      { id: `emblem-tour-${t.id}`, name: `${t.name} Patch`, slot: 'emblem' as const, price: -1, venue: t.opensWith[0], desc: `Tour patch for completing every stop of ${t.name}.`, pattern: 'patch', colors: { a, b, c: '#fff4e0' }, earn: { kind: 'tour' as const, id: `${t.id}:patch`, text: `Score at all three stops of ${t.name}` } },
      { id: `emblem-tour-${t.id}-silver`, name: `${t.name} Silver`, slot: 'emblem' as const, price: -1, venue: t.opensWith[0], desc: `Silver patch: ${TOUR_PATCH_TIERS.silver} total points on ${t.name}.`, pattern: 'patch', colors: { a: '#e3e9f0', b, c: a }, earn: { kind: 'tour' as const, id: `${t.id}:silver`, text: `${TOUR_PATCH_TIERS.silver}+ total points on ${t.name}, all stops scored` } },
      { id: `emblem-tour-${t.id}-gold`, name: `${t.name} Gold`, slot: 'emblem' as const, price: -1, venue: t.opensWith[0], desc: `Gold patch: ${TOUR_PATCH_TIERS.gold} total points on ${t.name}.`, pattern: 'patch', colors: { a: '#ffcf5a', b, c: '#fff1b8' }, earn: { kind: 'tour' as const, id: `${t.id}:gold`, text: `${TOUR_PATCH_TIERS.gold}+ total points on ${t.name}, all stops scored` } },
    ];
  });
}
export const TOUR_PATCHES: Item[] = tourPatches(TOURS, patchColors);

export const V8_ITEMS: Item[] = [...V8_CUES, DEFAULT_BALLS, ...V8_BALLS, ...V8_FELTS, ...V8_TRIMS, ...TOUR_PATCHES];
