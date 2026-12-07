/**
 * V13 Quests cosmetics (owner: Quests). Ten earned-only items, all drawn by the existing renderers (cue inlays,
 * felt weaves, ball finishes, card patterns); nothing here needs a new render path.
 *
 *  - Streak rungs: a felt for the 14-day rung and a legendary cue for the 30-day rung. They are granted by
 *    game/v12-quests.claimMilestone, once, together with the rung's coins (never retroactively).
 *  - Daily chest pool: eight small cosmetics the chest can drop (game/v12-quests.settleChest). At most one drop
 *    a day, never an item the player already owns, a guaranteed drop after four dry chests.
 */
import type { Item } from './data';

type C = Record<string, string>;
const VENUE = 'neighborhood';
const col = (butt: string, wrap: string, shaft: string, accent: string, accent2: string): C => ({ butt, wrap, shaft, accent, accent2 });

const base = (id: string, name: string, slot: Item['slot'], tier: NonNullable<Item['tier']>, desc: string, earn: { id: string; text: string }, x: Partial<Item>): Item => ({
  id: `v13-${id}`,
  name,
  slot,
  price: -1,
  venue: VENUE,
  desc,
  tier,
  earn: { kind: 'streak', ...earn },
  ...x,
});

const chest = { id: 'chest', text: 'Found in the Daily chest' };

/** the two new streak-ladder rewards (14 and 30 days) */
export const V13_STREAK_ITEMS: Item[] = [
  base('felt-fortnight-ember', 'Fortnight Ember', 'felt', 'epic', 'Banked-coal quilting for two weeks of showing up: warm red cloth that keeps every ball sharp.', { id: '14', text: 'Reach a 14-day Daily Table streak' }, { pattern: 'quilt', colors: { felt: '#5c2a24', dark: '#3f1b17' } }),
  base('cue-thirty-strong', 'Thirty Strong', 'cue', 'legend', 'Ebony with a row of lit marquee bulbs, six brass points and a checker sleeve. Thirty days running.', { id: '30', text: 'Reach a 30-day Daily Table streak' }, {
    pattern: 'marquee',
    mat: 'ebony',
    grip: 'braid',
    points: 6,
    joint: 'brass',
    sleeve: 'checker',
    colors: col('#1c1208', '#0c0804', '#f6e8c0', '#ffd04a', '#fff3b0'),
  }),
];

/** the Daily chest's cosmetic pool: four common, three rare, one epic */
export const V13_CHEST_ITEMS: Item[] = [
  base('felt-nightcap-herringbone', 'Nightcap Herringbone', 'felt', 'common', 'Ink-blue herringbone for the last rack of the night.', chest, { pattern: 'herringbone', colors: { felt: '#2f3c5a', dark: '#212b44' } }),
  base('felt-lantern-wool', 'Lantern Wool', 'felt', 'common', 'Olive wool in warm lantern light.', chest, { pattern: 'wool', colors: { felt: '#566038', dark: '#3b4326' } }),
  base('balls-hearth-crackle', 'Hearth Crackle', 'balls', 'common', 'Crackle-glaze balls with an amber edge.', chest, { pattern: 'crackle', colors: { band: '#fff6e4', edge: '#c98a4a' } }),
  base('emblem-lucky-pip', 'Lucky Pip', 'emblem', 'common', 'A turquoise pip on a deep teal card.', chest, { pattern: 'patch', colors: { a: '#49e4d2', b: '#173a40', c: '#e9fffb' } }),
  base('balls-glacier-ice', 'Glacier', 'balls', 'rare', 'Frosted balls with an ice-blue edge and a ring-marked cue ball.', chest, { pattern: 'ice', cueBall: 'ring', colors: { band: '#f2fbff', edge: '#7cc8ff', spot: '#3a9ee0' } }),
  base('frame-daybreak', 'Daybreak', 'frame', 'rare', 'A brushed apricot card frame over deep violet.', chest, { pattern: 'brushed', colors: { a: '#ffb36b', b: '#3a1d52', c: '#fff0d0' } }),
  base('cue-late-shift', 'Late Shift', 'cue', 'rare', 'Navy birch with a pennant run in orange and cream, and a woven grip.', chest, { pattern: 'pennant', mat: 'birch', grip: 'woven', colors: col('#1c2a4a', '#0c1426', '#f3e4bd', '#ff8a3c', '#fff0d2') }),
  base('cue-jackpot-fan', 'Jackpot Fan', 'cue', 'epic', 'Golden koa under a deco sunburst, four brass points and an ivory collar.', chest, { pattern: 'deco', mat: 'koa', grip: 'leather', points: 4, joint: 'brass', colors: col('#8a5a1c', '#1c1006', '#f6e6bc', '#f2c14e', '#7a1f2a') }),
];

export const V13_ITEMS: Item[] = [...V13_STREAK_ITEMS, ...V13_CHEST_ITEMS];
/** chest drop pool, in a fixed order (the roll indexes it) */
export const CHEST_POOL: string[] = V13_CHEST_ITEMS.map((i) => i.id);
/** relative chance of each pool item by tier */
export const CHEST_WEIGHT: Record<NonNullable<Item['tier']>, number> = { common: 3, rare: 2, epic: 1, legend: 1 };
export const CHEST_TIER: Record<string, NonNullable<Item['tier']>> = Object.fromEntries([...V13_CHEST_ITEMS, ...V13_STREAK_ITEMS].map((i) => [i.id, i.tier!]));
