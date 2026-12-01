/**
 * Major update content: six venue chapters appended to the original four.
 * Everything here is declarative and keyed by stable IDs. A future chapter is
 * appended the same way (venue, three rivals, shelf cues, decor set, drills, cup).
 */
import type { Venue, Rival, Item, Lesson, Cup, Goal } from './data';
import { POCKETS } from '../core/table';

export function lineUp(ox: number, oy: number, p: number, dist: number, offset = 0): [number, number] {
  const P = POCKETS[p];
  const dx = P.ax - ox;
  const dy = P.ay - oy;
  const d = Math.hypot(dx, dy);
  const ux = dx / d;
  const uy = dy / d;
  return [ox - ux * dist - uy * offset, oy - uy * dist + ux * offset];
}

// ---------------------------------------------------------------- levels
/** Career level from lifetime XP. Level n starts at LEVELS[n-1]. */
export const LEVELS = [0, 80, 160, 280, 420, 640, 900, 1200, 1530, 1890, 2280, 2700, 3150];

// ---------------------------------------------------------------- venues
export const CHAPTER_VENUES: Venue[] = [
  {
    id: 'night-market',
    name: 'Night Market',
    xp: 1200,
    blurb: 'Lantern light, blue tile and a table squeezed between food stalls.',
    opens: 'Tessa, Cam and Jules, three new drills, the Market Open and the Market Tile Set.',
    art: 'venue_market',
    rivals: ['tessa', 'cam', 'jules'],
    cup: 'market-open',
    accent: '#ffb347',
    decor: 'decor-market',
  },
  {
    id: 'skyline-arcade',
    name: 'Skyline Arcade',
    xp: 1530,
    blurb: 'Cabinet glow and city reflections. Fast players, bold shots.',
    opens: 'Ellis, Remy and Kit, three new drills, the Arcade Double and the Skyline Set.',
    art: 'venue_arcade',
    rivals: ['ellis', 'remy', 'kit'],
    cup: 'arcade-double',
    accent: '#ff5fd2',
    decor: 'decor-skyline',
  },
  {
    id: 'rainline',
    name: 'Rainline Station',
    xp: 1890,
    blurb: 'Rain on the glass and enamel on the walls. Long tables, patient players.',
    opens: 'Beck, Sena and Mack, three new drills, the Rainline Classic and the Rainline Set.',
    art: 'venue_rainline',
    rivals: ['beck', 'sena', 'mack'],
    cup: 'rainline-classic',
    accent: '#9fc9c0',
    decor: 'decor-rainline',
  },
  {
    id: 'glasshouse',
    name: 'Glasshouse',
    xp: 2280,
    blurb: 'Ferns, mint glass and golden late light. Cue-ball control rules here.',
    opens: 'Ari, Lin and Cleo, three new drills, the Glasshouse Open and the Glasshouse Set.',
    art: 'venue_glasshouse',
    rivals: ['ari', 'lin', 'cleo'],
    cup: 'glasshouse-open',
    accent: '#8fe3b0',
    decor: 'decor-glasshouse',
  },
  {
    id: 'meridian',
    name: 'Meridian Hall',
    xp: 2700,
    blurb: 'A restored clock lounge in midnight blue and copper. Precise patterns.',
    opens: 'Niko, Avery and Sol, two new drills, the Meridian Masters and the Meridian Set.',
    art: 'venue_meridian',
    rivals: ['niko', 'avery', 'sol'],
    cup: 'meridian-masters',
    accent: '#d9925a',
    decor: 'decor-meridian',
  },
  {
    id: 'crown-room',
    name: 'Crown Room',
    xp: 3150,
    blurb: 'Black lacquer, burgundy and a single spotlight. The final room.',
    opens: 'Rowan, Imani and Cass, two new drills, the Crown Final and the Crown Set.',
    art: 'venue_crown',
    rivals: ['rowan', 'imani', 'cass'],
    cup: 'crown-final',
    accent: '#e0b04a',
    decor: 'decor-crown',
  },
];

// ---------------------------------------------------------------- rivals
type P = Rival['ai'];
const ai = (aim: number, o: Partial<P> = {}): P => ({ aim, psig: 0.05, brk: 0.7, look: 5, pos: 0.6, safe: 0.2, sTry: 8, bank: 0.8, spin: true, power: 1, ...o });

export const CHAPTER_RIVALS: Rival[] = [
  { id: 'tessa', name: 'Tessa', venue: 'night-market', tag: 'Direct', traits: ['Direct pots', 'Soft speed'], style: 'Takes the plain pot and rolls it in gently. Rarely scratches.', portrait: 'rival_tessa', color: '#ffb347', ai: ai(0.11, { power: 0.85, bank: 0.3, safe: 0.12, pos: 0.55 }) },
  { id: 'cam', name: 'Cam', venue: 'night-market', tag: 'Banker', traits: ['Early banks', 'Quick reads'], style: 'Looks for a one-rail bank before anything else.', portrait: 'rival_cam', color: '#5aa9ff', ai: ai(0.11, { bank: 1.8, pos: 0.5, safe: 0.12 }) },
  { id: 'jules', name: 'Jules', venue: 'night-market', tag: 'Planner', traits: ['Two-ball plans', 'Avoids thin cuts'], style: 'Plans two balls ahead and refuses thin cuts.', portrait: 'rival_jules', color: '#5fd3a0', reward: 'cue-market-mosaic', ai: ai(0.1, { pos: 0.9, look: 7, thin: 0.7, safe: 0.22 }) },
  { id: 'ellis', name: 'Ellis', venue: 'skyline-arcade', tag: 'Cutter', traits: ['Aggressive cuts', 'Loose leaves'], style: 'Cuts anything in, but the cue ball goes where it likes.', portrait: 'rival_ellis', color: '#ff5fd2', ai: ai(0.095, { pos: 0.2, safe: 0.04, power: 1.15, psig: 0.07 }) },
  { id: 'remy', name: 'Remy', venue: 'skyline-arcade', tag: 'Combo artist', traits: ['Combinations', 'Takes risks'], style: 'Sees combos everywhere and takes them when they are on.', portrait: 'rival_remy', color: '#59e0ff', ai: ai(0.1, { combo: true, safe: 0.05, pos: 0.45 }) },
  { id: 'kit', name: 'Kit', venue: 'skyline-arcade', tag: 'Positional', traits: ['Strong position', 'Deliberate pace'], style: 'Slow, deliberate and always on the next ball.', portrait: 'rival_kit', color: '#b88cff', reward: 'cue-circuit-break', ai: ai(0.09, { pos: 1, look: 8, power: 0.92, safe: 0.2 }) },
  { id: 'beck', name: 'Beck', venue: 'rainline', tag: 'Long shots', traits: ['Long straights', 'Controlled'], style: 'Comfortable from distance. Keeps the cue ball near the middle.', portrait: 'rival_beck', color: '#9fc9c0', ai: ai(0.085, { thin: 0.4, pos: 0.65 }) },
  { id: 'sena', name: 'Sena', venue: 'rainline', tag: 'Stun player', traits: ['Cut shots', 'Stun position'], style: 'Cuts with stun and stops the cue ball where she wants it.', portrait: 'rival_sena', color: '#ffd36a', ai: ai(0.08, { pos: 0.8, spin: true }) },
  { id: 'mack', name: 'Mack', venue: 'rainline', tag: 'Defender', traits: ['Defensive kicks', 'Safeties'], style: 'Plays safe at the first doubt and kicks out of every trap.', portrait: 'rival_mack', color: '#c0c6d8', reward: 'cue-signal-brass', ai: ai(0.08, { safe: 0.42, sTry: 14, pos: 0.7 }) },
  { id: 'ari', name: 'Ari', venue: 'glasshouse', tag: 'Soft touch', traits: ['Gentle leaves', 'Bump and hold'], style: 'Barely touches the balls and leaves you nothing easy.', portrait: 'rival_ari', color: '#8fe3b0', ai: ai(0.075, { power: 0.82, safe: 0.3, sTry: 12 }) },
  { id: 'lin', name: 'Lin', venue: 'glasshouse', tag: 'Draw specialist', traits: ['Accurate draw', 'Reads blockers'], style: 'Draws the cue ball back to the inch and reads every blocker.', portrait: 'rival_lin', color: '#e8f59c', ai: ai(0.07, { pos: 0.85, look: 7 }) },
  { id: 'cleo', name: 'Cleo', venue: 'glasshouse', tag: 'Two-way', traits: ['Two-way shots', 'Cue-ball control'], style: 'Pots and hides in the same shot. High cue-ball control.', portrait: 'rival_cleo', color: '#7ee0ff', reward: 'cue-glasswing', ai: ai(0.065, { pos: 0.95, safe: 0.28, look: 8 }) },
  { id: 'niko', name: 'Niko', venue: 'meridian', tag: 'Rail patterns', traits: ['Rail position', 'Patterns'], style: 'Uses the rails for position on purpose, every time.', portrait: 'rival_niko', color: '#d9925a', ai: ai(0.06, { pos: 0.9, bank: 1.1 }) },
  { id: 'avery', name: 'Avery', venue: 'meridian', tag: 'Trapper', traits: ['Safety traps', 'Reliable escapes'], style: 'Sets traps and gets out of yours.', portrait: 'rival_avery', color: '#8ab4ff', ai: ai(0.06, { safe: 0.4, sTry: 16, pos: 0.8 }) },
  { id: 'sol', name: 'Sol', venue: 'meridian', tag: 'Runner', traits: ['Two-rail leaves', 'Run-outs'], style: 'Two-rail position and clean run-outs from anywhere.', portrait: 'rival_sol', color: '#ffcf7a', reward: 'cue-meridian-inlay', ai: ai(0.05, { pos: 1, look: 8, safe: 0.22 }) },
  { id: 'rowan', name: 'Rowan', venue: 'crown-room', tag: 'Bank artist', traits: ['Position banks', 'Bold'], style: 'Plays hard banks when they leave the next shot.', portrait: 'rival_rowan', color: '#e05a6b', ai: ai(0.05, { bank: 1.7, pos: 0.85 }) },
  { id: 'imani', name: 'Imani', venue: 'crown-room', tag: 'Closer', traits: ['Tight safeties', 'Long pots'], style: 'Tight safeties and clean long pots. Very few mistakes.', portrait: 'rival_imani', color: '#f2c14e', ai: ai(0.045, { safe: 0.35, sTry: 16, thin: 0.3 }) },
  { id: 'cass', name: 'Cass', venue: 'crown-room', tag: 'Grandmaster', traits: ['Pattern awareness', 'Risk selection'], style: 'Best pattern awareness in the city. Chooses risk perfectly.', portrait: 'rival_cass', color: '#ffe08a', reward: 'cue-crown-standard', ai: ai(0.04, { pos: 1, look: 8, safe: 0.3, sTry: 16, bank: 1.1, psig: 0.035 }) },
];

// ---------------------------------------------------------------- cues and decor
type C = Record<string, string>;
const cue = (id: string, name: string, venue: string, price: number, pattern: string, colors: C, desc: string, earn?: Item['earn']): Item => ({
  id,
  name,
  slot: 'cue',
  price,
  venue,
  desc,
  pattern,
  colors,
  earn,
});

export const CHAPTER_ITEMS: Item[] = [
  // Night Market shelf
  cue('cue-lantern-ash', 'Lantern Ash', 'night-market', 325, 'bands', { butt: '#c9a36b', wrap: '#3a2414', shaft: '#f3dfb6', accent: '#ffb347' }, 'Pale ash with lantern-amber rings.'),
  cue('cue-mint-tile', 'Mint Tile', 'night-market', 500, 'mosaic', { butt: '#1f8a6e', wrap: '#0f3a33', shaft: '#f0dcae', accent: '#9fe8cf' }, 'Glazed mint tile inlay.'),
  cue('cue-afterhours-rose', 'Afterhours Rose', 'night-market', 700, 'leaf', { butt: '#8a2a4f', wrap: '#2a0f1c', shaft: '#f4dcbc', accent: '#ff9fb8' }, 'Rose lacquer with petal inlays.'),
  cue('cue-market-mosaic', 'Market Mosaic', 'night-market', -1, 'mosaic', { butt: '#2457a8', wrap: '#15213d', shaft: '#f1dcae', accent: '#ffb347', accent2: '#1f8a6e' }, 'Signature cue of the Night Market.', { kind: 'rival', id: 'jules', text: 'Win a rack against Jules' }),
  // Skyline Arcade shelf
  cue('cue-violet-circuit', 'Violet Circuit', 'skyline-arcade', 400, 'circuit', { butt: '#4b2a8a', wrap: '#1b1033', shaft: '#efdbb0', accent: '#b88cff' }, 'Violet with traced circuit lines.'),
  cue('cue-arc-jade', 'Arc Jade', 'skyline-arcade', 600, 'chevron', { butt: '#0f7a64', wrap: '#06302a', shaft: '#f0dcb0', accent: '#59e0ff' }, 'Jade body with cyan chevrons.'),
  cue('cue-high-score', 'High Score', 'skyline-arcade', 825, 'dots', { butt: '#1a1a2e', wrap: '#ff5fd2', shaft: '#f2deb4', accent: '#ffe066' }, 'Cabinet black with pixel-bright dots.'),
  cue('cue-circuit-break', 'Circuit Break', 'skyline-arcade', -1, 'circuit', { butt: '#101836', wrap: '#ff5fd2', shaft: '#f2deb4', accent: '#59e0ff', accent2: '#ff5fd2' }, 'Signature cue of the Skyline Arcade.', { kind: 'rival', id: 'kit', text: 'Win a rack against Kit' }),
  // Rainline Station shelf
  cue('cue-enamel-line', 'Enamel Line', 'rainline', 475, 'stripe', { butt: '#e9e3cf', wrap: '#1f5a4e', shaft: '#f3e0b8', accent: '#1f5a4e' }, 'Cream enamel with a green line.'),
  cue('cue-platform-walnut', 'Platform Walnut', 'rainline', 700, 'bands', { butt: '#5b3a22', wrap: '#231409', shaft: '#efd8ab', accent: '#c9a36b' }, 'Oiled walnut with brass platform bands.'),
  cue('cue-midnight-signal', 'Midnight Signal', 'rainline', 950, 'chevron', { butt: '#1b2438', wrap: '#0b0f1a', shaft: '#eed8aa', accent: '#ff6b4a' }, 'Night blue with a red signal chevron.'),
  cue('cue-signal-brass', 'Signal Brass', 'rainline', -1, 'rings', { butt: '#2b3a2f', wrap: '#141b16', shaft: '#f1dcae', accent: '#d9b36a', accent2: '#ff6b4a' }, 'Signature cue of Rainline Station.', { kind: 'rival', id: 'mack', text: 'Win a rack against Mack' }),
  // Glasshouse shelf
  cue('cue-fern-inlay', 'Fern Inlay', 'glasshouse', 550, 'leaf', { butt: '#2f5d3a', wrap: '#13261a', shaft: '#f1deb2', accent: '#a5e08a' }, 'Pressed-fern inlay under clear lacquer.'),
  cue('cue-greenhouse-pearl', 'Greenhouse Pearl', 'glasshouse', 800, 'dots', { butt: '#dfeee6', wrap: '#3c6b55', shaft: '#f3e2bd', accent: '#8fe3b0' }, 'Pearl white with mint dewdrops.'),
  cue('cue-honeyglass', 'Honeyglass', 'glasshouse', 1075, 'wave', { butt: '#d99a2b', wrap: '#5a3a0c', shaft: '#f5e3bb', accent: '#ffe08a' }, 'Amber resin that glows like honey.'),
  cue('cue-glasswing', 'Glasswing', 'glasshouse', -1, 'leaf', { butt: '#bfeee0', wrap: '#2f5d3a', shaft: '#f4e4c0', accent: '#ffd36a', accent2: '#7ee0ff' }, 'Signature cue of the Glasshouse.', { kind: 'rival', id: 'cleo', text: 'Win a rack against Cleo' }),
  // Meridian Hall shelf
  cue('cue-compass-oak', 'Compass Oak', 'meridian', 625, 'diamond', { butt: '#8a5a2b', wrap: '#2c1a0b', shaft: '#f1dbac', accent: '#e8c27a' }, 'Quarter-sawn oak with compass points.'),
  cue('cue-blue-meridian', 'Blue Meridian', 'meridian', 900, 'stripe', { butt: '#1d4f8f', wrap: '#0b1d3a', shaft: '#efdaae', accent: '#d9925a' }, 'Midnight blue with a copper meridian line.'),
  cue('cue-copper-chime', 'Copper Chime', 'meridian', 1200, 'rings', { butt: '#b86a35', wrap: '#3a1d0a', shaft: '#f3dfb6', accent: '#ffd0a0' }, 'Burnished copper with chime rings.'),
  cue('cue-meridian-inlay', 'Meridian Inlay', 'meridian', -1, 'diamond', { butt: '#0f2a52', wrap: '#081429', shaft: '#f1dcae', accent: '#d9925a', accent2: '#ffd0a0' }, 'Signature cue of Meridian Hall.', { kind: 'rival', id: 'sol', text: 'Win a rack against Sol' }),
  // Crown Room shelf
  cue('cue-satin-onyx', 'Satin Onyx', 'crown-room', 700, 'plain', { butt: '#141218', wrap: '#2a2630', shaft: '#efd9ab', accent: '#8d8798' }, 'Satin black onyx, nothing else.'),
  cue('cue-palace-thread', 'Palace Thread', 'crown-room', 1000, 'wave', { butt: '#5a1424', wrap: '#22070e', shaft: '#f2dcb0', accent: '#e0b04a' }, 'Burgundy with gold thread work.'),
  cue('cue-crown-pearl', 'Crown Pearl', 'crown-room', 1350, 'crown', { butt: '#f1ece2', wrap: '#2a2630', shaft: '#f4e2bc', accent: '#e0b04a' }, 'Mother-of-pearl with crown points.'),
  cue('cue-crown-standard', 'Crown Standard', 'crown-room', -1, 'crown', { butt: '#22070e', wrap: '#0d0a10', shaft: '#f4e2bc', accent: '#ffe08a', accent2: '#e05a6b' }, 'Signature cue of the Crown Room.', { kind: 'rival', id: 'cass', text: 'Win a rack against Cass' }),
  // Technique finishes (mastery tracks, gold tier)
  cue('cue-brass-angle', 'Brass Angle', 'neighborhood', -1, 'chevron', { butt: '#3a2a12', wrap: '#1b1206', shaft: '#f2dcae', accent: '#d9b36a' }, 'Gold finish for Called Banks.', { kind: 'track', id: 'banks', text: 'Reach Gold in Called Banks' }),
  cue('cue-six-string', 'Six String', 'neighborhood', -1, 'stripe', { butt: '#2a1d45', wrap: '#120c22', shaft: '#f1dbae', accent: '#49e4d2' }, 'Gold finish for Clean Run.', { kind: 'track', id: 'clean-run', text: 'Reach Gold in Clean Run' }),
  cue('cue-soft-lock', 'Soft Lock', 'neighborhood', -1, 'rings', { butt: '#4f3b72', wrap: '#1c1430', shaft: '#f1dbae', accent: '#c9bde6' }, 'Gold finish for Safety Craft.', { kind: 'track', id: 'safety', text: 'Reach Gold in Safety Craft' }),
  cue('cue-rail-runner', 'Rail Runner', 'neighborhood', -1, 'bands', { butt: '#5c2c2e', wrap: '#25100f', shaft: '#f1dbae', accent: '#f4e3c3' }, 'Gold finish for Cushion Escape.', { kind: 'track', id: 'escape', text: 'Reach Gold in Cushion Escape' }),
  cue('cue-relay-stripe', 'Relay Stripe', 'neighborhood', -1, 'stripe', { butt: '#f5c400', wrap: '#1f4fc8', shaft: '#f1dbae', accent: '#e0302a' }, 'Gold finish for Combo Pot.', { kind: 'track', id: 'combo', text: 'Reach Gold in Combo Pot' }),
  cue('cue-last-light', 'Last Light', 'neighborhood', -1, 'wave', { butt: '#151319', wrap: '#2e214b', shaft: '#f1dbae', accent: '#ffc45f' }, 'Gold finish for Closeout.', { kind: 'track', id: 'closeout', text: 'Reach Gold in Closeout' }),
  // Decor sets: felts and room props (venue completion rewards)
  { id: 'felt-market-jade', name: 'Market Jade', slot: 'felt', price: -1, venue: 'night-market', desc: 'Part of the Market Tile Set.', colors: { felt: '#1d8466', dark: '#135c47' }, earn: { kind: 'ledger', id: 'night-market', text: 'Complete the Night Market' } },
  { id: 'felt-arcade-indigo', name: 'Arcade Indigo', slot: 'felt', price: -1, venue: 'skyline-arcade', desc: 'Part of the Skyline Set.', colors: { felt: '#38408f', dark: '#272d66' }, earn: { kind: 'ledger', id: 'skyline-arcade', text: 'Complete the Skyline Arcade' } },
  { id: 'felt-station-teal', name: 'Station Teal', slot: 'felt', price: -1, venue: 'rainline', desc: 'Part of the Rainline Set.', colors: { felt: '#1a7480', dark: '#11525b' }, earn: { kind: 'ledger', id: 'rainline', text: 'Complete Rainline Station' } },
  { id: 'felt-canopy-green', name: 'Canopy Green', slot: 'felt', price: -1, venue: 'glasshouse', desc: 'Part of the Glasshouse Set.', colors: { felt: '#2c7339', dark: '#1e5228' }, earn: { kind: 'ledger', id: 'glasshouse', text: 'Complete the Glasshouse' } },
  { id: 'felt-meridian-blue', name: 'Meridian Blue', slot: 'felt', price: -1, venue: 'meridian', desc: 'Part of the Meridian Set.', colors: { felt: '#1e4c86', dark: '#143660' }, earn: { kind: 'ledger', id: 'meridian', text: 'Complete Meridian Hall' } },
  { id: 'felt-crown-burgundy', name: 'Crown Burgundy', slot: 'felt', price: -1, venue: 'crown-room', desc: 'Part of the Crown Set.', colors: { felt: '#6a2a3a', dark: '#4a1c28' }, earn: { kind: 'ledger', id: 'crown-room', text: 'Complete the Crown Room' } },
  { id: 'prop-market-plaque', name: 'Tile Wall Plaque', slot: 'prop', price: -1, venue: 'night-market', desc: 'Part of the Market Tile Set.', art: 'prop_market', earn: { kind: 'ledger', id: 'night-market', text: 'Complete the Night Market' } },
  { id: 'prop-arcade-sign', name: 'Backlit Geometric Sign', slot: 'prop', price: -1, venue: 'skyline-arcade', desc: 'Part of the Skyline Set.', art: 'prop_arcade', earn: { kind: 'ledger', id: 'skyline-arcade', text: 'Complete the Skyline Arcade' } },
  { id: 'prop-rainline-clock', name: 'Enamel Station Clock', slot: 'prop', price: -1, venue: 'rainline', desc: 'Part of the Rainline Set.', art: 'prop_rainline', earn: { kind: 'ledger', id: 'rainline', text: 'Complete Rainline Station' } },
  { id: 'prop-glasshouse-panel', name: 'Botanical Wall Panel', slot: 'prop', price: -1, venue: 'glasshouse', desc: 'Part of the Glasshouse Set.', art: 'prop_glasshouse', earn: { kind: 'ledger', id: 'glasshouse', text: 'Complete the Glasshouse' } },
  { id: 'prop-meridian-plaque', name: 'Copper Instrument Plaque', slot: 'prop', price: -1, venue: 'meridian', desc: 'Part of the Meridian Set.', art: 'prop_meridian', earn: { kind: 'ledger', id: 'meridian', text: 'Complete Meridian Hall' } },
  { id: 'prop-crown-surround', name: 'Lacquer Trophy Surround', slot: 'prop', price: -1, venue: 'crown-room', desc: 'Part of the Crown Set.', art: 'prop_crown', earn: { kind: 'ledger', id: 'crown-room', text: 'Complete the Crown Room' } },
];

export interface DecorSet {
  id: string;
  name: string;
  venue: string;
  felt: string;
  prop: string;
}

export const DECOR_SETS: DecorSet[] = [
  { id: 'decor-market', name: 'Market Tile Set', venue: 'night-market', felt: 'felt-market-jade', prop: 'prop-market-plaque' },
  { id: 'decor-skyline', name: 'Skyline Set', venue: 'skyline-arcade', felt: 'felt-arcade-indigo', prop: 'prop-arcade-sign' },
  { id: 'decor-rainline', name: 'Rainline Set', venue: 'rainline', felt: 'felt-station-teal', prop: 'prop-rainline-clock' },
  { id: 'decor-glasshouse', name: 'Glasshouse Set', venue: 'glasshouse', felt: 'felt-canopy-green', prop: 'prop-glasshouse-panel' },
  { id: 'decor-meridian', name: 'Meridian Set', venue: 'meridian', felt: 'felt-meridian-blue', prop: 'prop-meridian-plaque' },
  { id: 'decor-crown', name: 'Crown Set', venue: 'crown-room', felt: 'felt-crown-burgundy', prop: 'prop-crown-surround' },
];

// ---------------------------------------------------------------- mastery tracks
export interface Track {
  id: string;
  name: string;
  tiers: [number, number, number];
  cue: string;
  record: boolean;
  desc: string;
  /** legacy badge ids that already stand for tiers of this track */
  badges: [string, string, string];
}

export const TRACKS: Track[] = [
  { id: 'banks', name: 'Called Banks', tiers: [2, 5, 10], cue: 'cue-brass-angle', record: false, desc: 'Call a bank and pot it legally off a real rail.', badges: ['badge-bank-bronze', 'badge-bank-silver', 'badge-bank-gold'] },
  { id: 'clean-run', name: 'Clean Run', tiers: [2, 4, 6], cue: 'cue-six-string', record: true, desc: 'Best run of legal scoring shots in one visit (break excluded).', badges: ['badge-run-bronze', 'badge-run-silver', 'badge-run-gold'] },
  { id: 'safety', name: 'Safety Craft', tiers: [3, 8, 16], cue: 'cue-soft-lock', record: false, desc: 'A called no-pot safety that forces a kick or a foul.', badges: ['badge-safety-bronze', 'badge-safety-silver', 'badge-safety-gold'] },
  { id: 'escape', name: 'Cushion Escape', tiers: [3, 8, 16], cue: 'cue-rail-runner', record: false, desc: 'Go off a cushion first and still make a legal shot.', badges: ['badge-escape-bronze', 'badge-escape-silver', 'badge-escape-gold'] },
  { id: 'combo', name: 'Combo Pot', tiers: [3, 7, 14], cue: 'cue-relay-stripe', record: false, desc: 'Pot your ball with a legal combination.', badges: ['badge-combo-bronze', 'badge-combo-silver', 'badge-combo-gold'] },
  { id: 'closeout', name: 'Closeout', tiers: [3, 10, 25], cue: 'cue-last-light', record: false, desc: 'Win a rack on a legal called 8 (not a golden break).', badges: ['badge-closeout-bronze', 'badge-closeout-silver', 'badge-closeout-gold'] },
];

// ---------------------------------------------------------------- cups
export const CHAPTER_CUPS: Cup[] = [
  { id: 'market-open', name: 'Market Open', venue: 'night-market', stages: [{ rival: 'jules', wins: 2 }], guideMax: 'full', clock: 0, winnerBreaks: false, trophy: 'trophy-market-cup', trophyName: 'Market Cup', conditions: 'Best of three racks against Jules. Any guide, no shot clock.' },
  { id: 'arcade-double', name: 'Arcade Double', venue: 'skyline-arcade', stages: [{ rival: 'remy', wins: 1 }, { rival: 'kit', wins: 2 }], guideMax: 'short', clock: 0, winnerBreaks: false, trophy: 'trophy-skyline-cup', trophyName: 'Skyline Cup', conditions: 'One-rack semifinal against Remy, then a best-of-three final against Kit. Short guide at most, no shot clock.' },
  { id: 'rainline-classic', name: 'Rainline Classic', venue: 'rainline', stages: [{ rival: 'mack', wins: 2 }], guideMax: 'short', clock: 60, winnerBreaks: false, trophy: 'trophy-rail-cup', trophyName: 'Rail Cup', conditions: 'Best of three racks against Mack. Short guide at most and a 60 second shot clock.' },
  { id: 'glasshouse-open', name: 'Glasshouse Open', venue: 'glasshouse', stages: [{ rival: 'lin', wins: 1 }, { rival: 'cleo', wins: 2 }], guideMax: 'short', clock: 0, winnerBreaks: false, trophy: 'trophy-glasshouse-cup', trophyName: 'Glasshouse Cup', conditions: 'One-rack semifinal against Lin, then a best-of-three final against Cleo. Short guide at most, no shot clock.' },
  { id: 'meridian-masters', name: 'Meridian Masters', venue: 'meridian', stages: [{ rival: 'avery', wins: 1 }, { rival: 'sol', wins: 2 }], guideMax: 'short', clock: 45, winnerBreaks: false, trophy: 'trophy-meridian-cup', trophyName: 'Meridian Cup', conditions: 'One-rack semifinal against Avery, then a best-of-three final against Sol. Short guide at most and a 45 second shot clock.' },
  { id: 'crown-final', name: 'Crown Final', venue: 'crown-room', stages: [{ rival: 'cass', wins: 3 }], guideMax: 'pro', clock: 45, winnerBreaks: false, trophy: 'trophy-crown-cup', trophyName: 'Crown Cup', conditions: 'Best of five racks against Cass. Pro guide (aim line only) and a 45 second shot clock.' },
];

// ---------------------------------------------------------------- goals
export const CHAPTER_GOALS: Goal[] = [];

// ---------------------------------------------------------------- drills
const a = lineUp;
const pace = a(600, 300, 5, 200);
const pocketChoice = a(700, 120, 2, 190);
const stop = a(700, 330, 5, 150);
const kitchen = a(330, 300, 4, 200);
const drawW = a(560, 140, 2, 170);
const followW = a(300, 140, 0, 160);
const patternCue = a(600, 300, 5, 150);
const tapFirst: [number, number] = [672, 174];

export const CHAPTER_LESSONS: Lesson[] = [
  {
    id: 'pace-check', name: 'Pace Check', skill: 'Distance control', cat: 'position', venue: 'night-market',
    goal: { kind: 'pot-zone', ball: 1, pocket: 5, zone: { x: 600, y: 300, r: 85 } },
    text: 'Pot the 1 and leave the cue ball inside the wide box.',
    hint: 'A medium stroke with a little stun stops the cue ball near where the 1 was.',
    balls: [[0, pace[0], pace[1]], [1, 600, 300], [12, 300, 120]],
  },
  {
    id: 'cushion-first', name: 'Cushion First', skill: 'Escape angles', cat: 'defense', venue: 'night-market',
    goal: { kind: 'kick', ball: 2, wall: 'top' },
    text: 'Hit the top cushion with the cue ball first, then contact the 2 legally.',
    hint: 'Mirror the 2 across the top cushion and aim at the reflection.',
    balls: [[0, 220, 300], [2, 640, 300], [9, 430, 295], [10, 430, 322], [11, 455, 280]],
  },
  {
    id: 'pocket-choice', name: 'Pocket Choice', skill: 'Calling the 8', cat: 'patterns', venue: 'night-market',
    goal: { kind: 'call8', pocket: 2 },
    text: 'Call the top-right corner and pot the 8 there.',
    hint: 'Tap the pocket to call it. The ring shows your call.',
    balls: [[0, pocketChoice[0], pocketChoice[1]], [8, 700, 120], [13, 300, 330]],
  },
  {
    id: 'corner-cut', name: 'Corner Cut', skill: 'Cut shots', cat: 'cue', venue: 'skyline-arcade',
    goal: { kind: 'pot', ball: 4, pocket: 0, avoid: { x: 440, y: 40, r: 70 } },
    text: 'Cut the 4 into the top-left corner. Keep the cue ball out of the red ring.',
    hint: 'A touch of draw holds the cue ball away from the side pocket.',
    balls: [[0, 380, 250], [4, 190, 140], [14, 600, 330]],
  },
  {
    id: 'double-tap', name: 'Double Tap', skill: 'Combinations', cat: 'cue', venue: 'skyline-arcade',
    goal: { kind: 'combo', first: 3, ball: 11, pocket: 2 },
    text: 'Hit the 3 into the 11 and pot the 11 in the top-right corner.',
    hint: 'The two balls already point at the pocket. Pot the 3 into the 11.',
    balls: [[0, 430, 300], [3, tapFirst[0], tapFirst[1]], [11, 700, 150], [8, 250, 120]],
  },
  {
    id: 'stop-line', name: 'Stop Line', skill: 'Stun', cat: 'position', venue: 'skyline-arcade',
    goal: { kind: 'pot-zone', ball: 5, pocket: 5, zone: { x: 0, y: 0, r: 40 } },
    text: 'Pot the 5 and stop the cue ball inside the small ring.',
    hint: 'Hit the cue ball dead center with a firm stroke: it stops on contact.',
    balls: [[0, stop[0], stop[1]], [5, 700, 330], [10, 260, 110]],
  },
  {
    id: 'kitchen-start', name: 'Kitchen Start', skill: 'Ball in hand', cat: 'cue', venue: 'rainline', place: 'kitchen',
    goal: { kind: 'pot', ball: 6, pocket: 4 },
    text: 'Place the cue ball behind the line, then pot the 6 in the bottom side pocket.',
    hint: 'Drag the cue ball until it lines up straight behind the 6.',
    balls: [[0, 120, 220], [6, 330, 300], [15, 650, 130]],
  },
  {
    id: 'long-bank', name: 'Long Bank', skill: 'Banks', cat: 'cue', venue: 'rainline',
    goal: { kind: 'bank', ball: 9, pocket: 3 },
    text: 'Bank the 9 off the top cushion into the bottom-left corner.',
    hint: 'Jaws do not count. The 9 must touch the cushion before it drops.',
    balls: [[0, 720, 250], [9, 520, 120], [2, 300, 330]],
  },
  {
    id: 'hide-behind', name: 'Hide Behind', skill: 'Safeties', cat: 'defense', venue: 'rainline',
    goal: { kind: 'safety', ball: 10, zone: { x: 300, y: 330, r: 75 }, hideFrom: 12 },
    text: 'Touch the 10, pot nothing, and hide the cue ball in the ring so it has no straight line to the 12.',
    hint: 'Thin and soft: the 10 only needs to reach a cushion.',
    balls: [[0, 440, 200], [10, 560, 150], [13, 300, 270], [14, 325, 262], [12, 250, 60], [8, 720, 330]],
  },
  {
    id: 'draw-window', name: 'Draw Window', skill: 'Draw', cat: 'position', venue: 'glasshouse',
    goal: { kind: 'pot-zone', ball: 7, pocket: 2, zone: { x: 0, y: 0, r: 70 } },
    text: 'Pot the 7 and draw the cue ball back into the ring.',
    hint: 'Set spin low and hit with medium pace.',
    balls: [[0, drawW[0], drawW[1]], [7, 560, 140], [12, 250, 330]],
  },
  {
    id: 'follow-window', name: 'Follow Window', skill: 'Follow', cat: 'position', venue: 'glasshouse',
    goal: { kind: 'pot-zone', ball: 2, pocket: 0, zone: { x: 228, y: 109, r: 42 } },
    text: 'Pot the 2 and follow the cue ball forward into the ring.',
    hint: 'Set spin high and use soft pace so it does not follow into the pocket.',
    balls: [[0, followW[0], followW[1]], [2, 300, 140], [13, 650, 300]],
  },
  {
    id: 'two-rail-route', name: 'Two-Rail Route', skill: 'Route planning', cat: 'position', venue: 'glasshouse',
    goal: { kind: 'route', ball: 5, pocket: 5, rails: 2, zone: { x: 330, y: 220, r: 100 } },
    text: 'Pot the 5 and send the cue ball off two different cushions into the ring.',
    hint: 'A firm cut sends the cue ball around the table. Follow adds distance.',
    balls: [[0, 520, 180], [5, 700, 330], [9, 200, 80]],
  },
  {
    id: 'english-exit', name: 'English Exit', skill: 'Side spin', cat: 'position', venue: 'meridian',
    goal: { kind: 'pot-zone', ball: 3, pocket: 4, zone: { x: 560, y: 260, r: 85 }, cueRail: true },
    text: 'Pot the 3 in the side, take the cue ball off a cushion and into the ring.',
    hint: 'Side spin opens or narrows the cue ball angle off the cushion.',
    balls: [[0, 300, 200], [3, 390, 340], [11, 720, 110]],
  },
  {
    id: 'kick-and-leave', name: 'Kick and Leave', skill: 'Kicks', cat: 'defense', venue: 'meridian',
    goal: { kind: 'kick', ball: 7, zone: { x: 620, y: 220, r: 110 } },
    text: 'Kick off a cushion to hit the 7, then leave the cue ball inside the ring.',
    hint: 'Kick with medium pace. Too hard and the cue ball runs away.',
    balls: [[0, 200, 220], [7, 640, 220], [9, 420, 205], [10, 420, 235], [11, 450, 190], [12, 450, 250]],
  },
  {
    id: 'two-ball-pattern', name: 'Two-Ball Pattern', skill: 'Patterns', cat: 'patterns', venue: 'crown-room',
    goal: { kind: 'pattern', ball: 6 },
    text: 'Pot the 6, then call and pot the 8 on your next shot.',
    hint: 'Pot the 6 softly so the cue ball stays near the 8.',
    balls: [[0, patternCue[0], patternCue[1]], [6, 600, 300], [8, 470, 200]],
  },
  {
    id: 'pressure-finish', name: 'Pressure Finish', skill: 'Pressure', cat: 'patterns', venue: 'crown-room', guideMax: 'pro',
    goal: { kind: 'call8' },
    text: 'Call a pocket and pot the 8 with only the aim line to help.',
    hint: 'Pick the pocket with the easiest angle before you aim.',
    balls: [[0, 430, 260], [8, 620, 330], [14, 760, 120], [15, 200, 90]],
  },
];
// zones that follow their computed cue positions
const set = (id: string, z: { x: number; y: number }) => {
  const l = CHAPTER_LESSONS.find((x) => x.id === id)!;
  Object.assign((l.goal as { zone: { x: number; y: number } }).zone, z);
};
set('stop-line', { x: 700 - ((POCKETS[5].ax - 700) / Math.hypot(POCKETS[5].ax - 700, POCKETS[5].ay - 330)) * 30, y: 330 - ((POCKETS[5].ay - 330) / Math.hypot(POCKETS[5].ax - 700, POCKETS[5].ay - 330)) * 30 });
set('draw-window', { x: drawW[0] - 70, y: drawW[1] + 50 });
void kitchen;
