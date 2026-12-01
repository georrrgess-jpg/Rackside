/**
 * Rackside v3 content: four venues (two inserted into the existing ladder, two after Crown Room),
 * twelve rivals, 24 cue finishes, Table Trim styles, eight Academy drills, four cups and eight
 * Club Nights. Declarative, keyed by stable IDs, appended to the shared tables in data.ts.
 */
import type { Venue, Rival, Item, Lesson, Cup } from './data';
import { lineUp } from './chapters';

export const V3_LEVELS = [3600, 4100];

export const V3_VENUES: Venue[] = [
  { id: 'corner-diner', name: 'Corner Diner', xp: 280, blurb: 'Late-night booths, terracotta mosaic and amber light. Coffee refills between racks.', opens: 'Mara, Leo and Dani, two drills, the Diner Open and the Diner shelf.', art: 'venue_diner', rivals: ['mara', 'leo', 'dani'], cup: 'diner-open', accent: '#e07a4f' },
  { id: 'vinyl-room', name: 'Vinyl Room', xp: 640, blurb: 'A record shop and listening lounge: mauve leather, blue walls, brass lamps.', opens: 'Jae, Robin and June, two drills, Vinyl Sessions and the Vinyl shelf.', art: 'venue_vinyl', rivals: ['jae', 'robin', 'june'], cup: 'vinyl-sessions', accent: '#c99ad6' },
  { id: 'ember-theater', name: 'Ember Theater', xp: 3600, blurb: 'A restored theater foyer in dark wood under a warm marquee glow.', opens: 'Quinn, Sasha and Dante, two drills, the Ember Invitational and the Ember shelf.', art: 'venue_ember', rivals: ['quinn', 'sasha', 'dante'], cup: 'ember-invitational', accent: '#ff8a4c' },
  { id: 'aurora-club', name: 'Aurora Club', xp: 4100, blurb: 'A midnight lounge under a cool skylight. Quiet violet and brushed nickel.', opens: 'Ren, Kira and Sloane, two drills, the Aurora Masters and the Aurora shelf.', art: 'venue_aurora', rivals: ['ren', 'kira', 'sloane'], cup: 'aurora-masters', accent: '#8fe3d0' },
];

type P = Rival['ai'];
const ai = (aim: number, o: Partial<P> = {}): P => ({ aim, psig: 0.06, brk: 0.8, look: 5, pos: 0.6, safe: 0.18, sTry: 8, bank: 0.8, spin: true, power: 1, ...o });

export const V3_RIVALS: Rival[] = [
  { id: 'mara', name: 'Mara', venue: 'corner-diner', tag: 'Patient', traits: ['Direct pots', 'Soft speed'], style: 'Takes the plain pot every time and rolls it in softly.', portrait: 'rival_mara', color: '#e07a4f', ai: ai(0.25, { power: 0.84, bank: 0.3, safe: 0.08, pos: 0.5, look: 4 }) },
  { id: 'leo', name: 'Leo', venue: 'corner-diner', tag: 'Live wire', traits: ['Straight shots', 'Loose leaves'], style: 'Hits everything hard and straight. The cue ball goes anywhere.', portrait: 'rival_leo', color: '#ff6b5a', ai: ai(0.24, { power: 1.2, pos: 0.15, safe: 0.03, psig: 0.1, thin: 0.5, look: 3 }) },
  { id: 'dani', name: 'Dani', venue: 'corner-diner', tag: 'Easygoing', traits: ['Simple leaves', 'Occasional banks'], style: 'Keeps it simple and will try a one-rail bank now and then.', portrait: 'rival_dani', color: '#f2c14e', reward: 'cue-copper-corner', ai: ai(0.23, { bank: 1.15, pos: 0.55, safe: 0.12, look: 4 }) },
  { id: 'jae', name: 'Jae', venue: 'vinyl-room', tag: 'Smooth', traits: ['Clean follow', 'Easy position'], style: 'Rolls the cue ball forward into easy next shots.', portrait: 'rival_jae', color: '#7fa7d9', ai: ai(0.165, { pos: 0.75, look: 6 }) },
  { id: 'robin', name: 'Robin', venue: 'vinyl-room', tag: 'Opportunist', traits: ['Combinations', 'Takes risks'], style: 'Spots combinations and goes for them, even when it is risky.', portrait: 'rival_robin', color: '#e46aa8', ai: ai(0.16, { combo: true, safe: 0.04, pos: 0.4, power: 1.05 }) },
  { id: 'june', name: 'June', venue: 'vinyl-room', tag: 'Measured', traits: ['Stun routes', 'Two-ball plans'], style: 'Measured stun position and always two balls ahead.', portrait: 'rival_june', color: '#c99ad6', reward: 'cue-groove-line', ai: ai(0.15, { pos: 0.9, look: 7, thin: 0.4, safe: 0.2 }) },
  { id: 'quinn', name: 'Quinn', venue: 'ember-theater', tag: 'Bank stager', traits: ['Banks that leave a shot', 'Bold'], style: 'Plays banks when the leave sets up the next ball.', portrait: 'rival_quinn', color: '#ff8a4c', ai: ai(0.038, { bank: 1.6, pos: 0.9, look: 7 }) },
  { id: 'sasha', name: 'Sasha', venue: 'ember-theater', tag: 'Escape artist', traits: ['Cue-ball control', 'Escapes'], style: 'Defensive control and a way out of every trap.', portrait: 'rival_sasha', color: '#d24a6a', ai: ai(0.036, { safe: 0.38, sTry: 16, pos: 0.85 }) },
  { id: 'dante', name: 'Dante', venue: 'ember-theater', tag: 'Closer', traits: ['Run-out planning', 'Punishes leaves'], style: 'Leave him a shot and he runs the table.', portrait: 'rival_dante', color: '#ffc45f', reward: 'cue-stagecraft', ai: ai(0.033, { pos: 1, look: 8, safe: 0.22, psig: 0.035 }) },
  { id: 'ren', name: 'Ren', venue: 'aurora-club', tag: 'Recovery', traits: ['Strong kicks', 'Recovery'], style: 'Kicks out of anything and recovers bad tables.', portrait: 'rival_ren', color: '#8fe3d0', ai: ai(0.031, { safe: 0.3, sTry: 14, pos: 0.85, bank: 1.1 }) },
  { id: 'kira', name: 'Kira', venue: 'aurora-club', tag: 'Two-way', traits: ['Two-way choices', 'Careful breakouts'], style: 'Every shot is a pot and a safety at once.', portrait: 'rival_kira', color: '#b8a6ff', ai: ai(0.028, { safe: 0.32, pos: 0.95, look: 8, sTry: 16 }) },
  { id: 'sloane', name: 'Sloane', venue: 'aurora-club', tag: 'Precision', traits: ['Bank and position', 'Risk selection'], style: 'Adaptable precision. Chooses risk better than anyone.', portrait: 'rival_sloane', color: '#e8f0ff', reward: 'cue-northern-mark', ai: ai(0.025, { bank: 1.2, pos: 1, look: 8, safe: 0.3, sTry: 16, psig: 0.03 }) },
];

type C = Record<string, string>;
const cue = (id: string, name: string, venue: string, price: number, pattern: string, colors: C, desc: string, earn?: Item['earn']): Item => ({ id, name, slot: 'cue', price, venue, desc, pattern, colors, earn });

export const V3_CUES: Item[] = [
  cue('cue-sugar-maple', 'Sugar Maple', 'corner-diner', 275, 'bands', { butt: '#c48d52', wrap: '#3a2414', shaft: '#f3dfb6', accent: '#f2c14e' }, 'Blond maple with butterscotch rings.'),
  cue('cue-amber-check', 'Amber Check', 'corner-diner', 425, 'mosaic', { butt: '#8a4a22', wrap: '#2a160a', shaft: '#f1dcae', accent: '#ffb347', accent2: '#f4e3c3' }, 'Diner-floor check inlay in amber.'),
  cue('cue-last-order', 'Last Order', 'corner-diner', 625, 'stripe', { butt: '#5a1f1a', wrap: '#1c0a08', shaft: '#f2dcb0', accent: '#e07a4f' }, 'Oxblood lacquer with a terracotta line.'),
  cue('cue-copper-corner', 'Copper Corner', 'corner-diner', -1, 'diamond', { butt: '#7a3a1e', wrap: '#22100a', shaft: '#f3dfb6', accent: '#e8925a', accent2: '#ffd0a0' }, 'Signature cue of the Corner Diner.', { kind: 'rival', id: 'dani', text: 'Win a rack against Dani' }),
  cue('cue-booth-eight', 'Booth Eight', 'corner-diner', -1, 'rings', { butt: '#151319', wrap: '#5a1f1a', shaft: '#f2dcb0', accent: '#f4e3c3', accent2: '#e07a4f' }, 'Diner Open title cue.', { kind: 'cup', id: 'diner-open', text: 'Win the Diner Open' }),
  cue('cue-walnut-groove', 'Walnut Groove', 'vinyl-room', 400, 'rings', { butt: '#5b3a22', wrap: '#231409', shaft: '#efd8ab', accent: '#c99ad6' }, 'Walnut cut with record-groove rings.'),
  cue('cue-ruby-label', 'Ruby Label', 'vinyl-room', 600, 'dots', { butt: '#8a1f3a', wrap: '#1e0a12', shaft: '#f1dcae', accent: '#f4e3c3', accent2: '#ffb3c8' }, 'Ruby lacquer with label-dot inlays.'),
  cue('cue-brass-needle', 'Brass Needle', 'vinyl-room', 825, 'chevron', { butt: '#2b2a3a', wrap: '#14131c', shaft: '#f1dcae', accent: '#d9b36a' }, 'Graphite with brass needle chevrons.'),
  cue('cue-groove-line', 'Groove Line', 'vinyl-room', -1, 'wave', { butt: '#4b3a6e', wrap: '#1c1430', shaft: '#f3e0b8', accent: '#c99ad6', accent2: '#7fa7d9' }, 'Signature cue of the Vinyl Room.', { kind: 'rival', id: 'june', text: 'Win a rack against June' }),
  cue('cue-side-b', 'Side B', 'vinyl-room', -1, 'circuit', { butt: '#1d2a4a', wrap: '#0b1222', shaft: '#f1dcae', accent: '#c99ad6', accent2: '#d9b36a' }, 'Vinyl Sessions title cue.', { kind: 'cup', id: 'vinyl-sessions', text: 'Win Vinyl Sessions' }),
  cue('cue-stage-walnut', 'Stage Walnut', 'ember-theater', 625, 'bands', { butt: '#4a2a18', wrap: '#1a0d06', shaft: '#f0d9ab', accent: '#ff8a4c' }, 'Stage-floor walnut with ember rings.'),
  cue('cue-velvet-inlay', 'Velvet Inlay', 'ember-theater', 900, 'leaf', { butt: '#6a1428', wrap: '#22060e', shaft: '#f3dfb6', accent: '#e0b04a', accent2: '#d24a6a' }, 'Crimson velvet with gilt leaves.'),
  cue('cue-encore-ember', 'Encore Ember', 'ember-theater', 1200, 'wave', { butt: '#2a120a', wrap: '#120604', shaft: '#f4e2bc', accent: '#ff8a4c', accent2: '#ffc45f' }, 'Smouldering lacquer with a flame wave.'),
  cue('cue-stagecraft', 'Stagecraft', 'ember-theater', -1, 'crown', { butt: '#1a0d06', wrap: '#6a1428', shaft: '#f4e2bc', accent: '#ffc45f', accent2: '#ff8a4c' }, 'Signature cue of the Ember Theater.', { kind: 'rival', id: 'dante', text: 'Win a rack against Dante' }),
  cue('cue-marquee-ash', 'Marquee Ash', 'ember-theater', -1, 'dots', { butt: '#e9e0cf', wrap: '#2a120a', shaft: '#f3e0b8', accent: '#ffc45f', accent2: '#ff8a4c' }, 'Ember Invitational title cue.', { kind: 'cup', id: 'ember-invitational', text: 'Win the Ember Invitational' }),
  cue('cue-frost-ash', 'Frost Ash', 'aurora-club', 750, 'stripe', { butt: '#dfe8ee', wrap: '#2a3a4a', shaft: '#f3e2bd', accent: '#8fe3d0' }, 'Frosted ash with an aurora line.'),
  cue('cue-halo-silver', 'Halo Silver', 'aurora-club', 1050, 'rings', { butt: '#9aa6b8', wrap: '#2a3040', shaft: '#f1dcae', accent: '#e8f0ff' }, 'Brushed nickel with halo rings.'),
  cue('cue-midnight-aurora', 'Midnight Aurora', 'aurora-club', 1400, 'wave', { butt: '#141a36', wrap: '#080c1c', shaft: '#f1dcae', accent: '#8fe3d0', accent2: '#b8a6ff' }, 'Midnight blue with an aurora ribbon.'),
  cue('cue-northern-mark', 'Northern Mark', 'aurora-club', -1, 'chevron', { butt: '#1c2440', wrap: '#0a0e1e', shaft: '#f4e4c0', accent: '#8fe3d0', accent2: '#e8f0ff' }, 'Signature cue of the Aurora Club.', { kind: 'rival', id: 'sloane', text: 'Win a rack against Sloane' }),
  cue('cue-polar-brass', 'Polar Brass', 'aurora-club', -1, 'diamond', { butt: '#e8f0ff', wrap: '#2a3040', shaft: '#f4e4c0', accent: '#d9b36a', accent2: '#8fe3d0' }, 'Aurora Masters title cue.', { kind: 'cup', id: 'aurora-masters', text: 'Win the Aurora Masters' }),
  cue('cue-counter-light', 'Counter Light', 'corner-diner', -1, 'bands', { butt: '#f4e3c3', wrap: '#5a1f1a', shaft: '#f3dfb6', accent: '#e07a4f' }, 'Gold prize of the Closing Shift Night.', { kind: 'night', id: 'closing-shift', text: 'Earn Gold at Closing Shift' }),
  cue('cue-warm-press', 'Warm Press', 'vinyl-room', -1, 'mosaic', { butt: '#3a2a4e', wrap: '#14101c', shaft: '#f1dcae', accent: '#c99ad6', accent2: '#e0b04a' }, 'Gold prize of the Needle Drop Night.', { kind: 'night', id: 'needle-drop', text: 'Earn Gold at Needle Drop' }),
  cue('cue-exit-velvet', 'Exit Velvet', 'ember-theater', -1, 'leaf', { butt: '#22060e', wrap: '#6a1428', shaft: '#f4e2bc', accent: '#ff8a4c', accent2: '#e0b04a' }, 'Gold prize of the After the Encore Night.', { kind: 'night', id: 'after-the-encore', text: 'Earn Gold at After the Encore' }),
  cue('cue-prism-cap', 'Prism Cap', 'aurora-club', -1, 'crown', { butt: '#0a0e1e', wrap: '#1c2440', shaft: '#f4e4c0', accent: '#8fe3d0', accent2: '#ff9fd8' }, 'Gold prize of the Last Light Trials Night.', { kind: 'night', id: 'last-light-trials', text: 'Earn Gold at Last Light Trials' }),
];

// ---------------------------------------------------------------- Table Trim
const trim = (id: string, name: string, venue: string, price: number, colors: C, desc: string, earn?: Item['earn']): Item => ({ id, name, slot: 'trim', price, venue, desc, colors, earn });
export const V3_TRIMS: Item[] = [
  trim('trim-classic', 'Classic', 'neighborhood', 0, { wood: '#7a3e3a', wood2: '#4a2026', metal: '#c9a27a', dia: '#f4e3c3' }, 'The house rail: dark wood and warm caps.'),
  trim('trim-satin-cherry', 'Satin Cherry', 'neighborhood', 225, { wood: '#9a3a32', wood2: '#5a1a18', metal: '#d8b48a', dia: '#fff2d8' }, 'Satin cherry with soft gold caps.'),
  trim('trim-copper-dot', 'Copper Dot', 'corner-diner', 375, { wood: '#5a3424', wood2: '#2e1a12', metal: '#d9884e', dia: '#e8925a' }, 'Dark oak with copper dot sights.'),
  trim('trim-warm-walnut', 'Warm Walnut', 'vinyl-room', 525, { wood: '#6b4a2e', wood2: '#3a2414', metal: '#c9a27a', dia: '#f4e3c3' }, 'Honey walnut with brass caps.'),
  trim('trim-blue-enamel', 'Blue Enamel', 'rainline', 650, { wood: '#2a4a6e', wood2: '#14263e', metal: '#e9e3cf', dia: '#e9e3cf' }, 'Station-blue enamel with cream caps.'),
  trim('trim-ember-lacquer', 'Ember Lacquer', 'ember-theater', 900, { wood: '#4a1410', wood2: '#200806', metal: '#ff9a5a', dia: '#ffc45f' }, 'Deep ember lacquer with glowing sights.'),
  trim('trim-midnight-nickel', 'Midnight Nickel', 'aurora-club', 1150, { wood: '#1c2238', wood2: '#0c1020', metal: '#aab4c4', dia: '#e8f0ff' }, 'Midnight lacquer with brushed nickel.'),
  trim('trim-copperline', 'Copperline', 'corner-diner', -1, { wood: '#4e2c1c', wood2: '#24140c', metal: '#e8925a', dia: '#ffd0a0' }, 'Burnished copper banding.', { kind: 'rivals', id: 'corner-diner', text: 'Beat all three Corner Diner rivals' }),
  trim('trim-soft-brass', 'Soft Brass', 'vinyl-room', -1, { wood: '#3a2a4e', wood2: '#1c1430', metal: '#d9b36a', dia: '#f3d58f' }, 'Plum lacquer with soft brass.', { kind: 'drills', id: 'vinyl-room', text: 'Clear both Vinyl Room drills' }),
  trim('trim-harbor-pearl', 'Harbor Pearl', 'harbor', -1, { wood: '#e6e0d4', wood2: '#a89f90', metal: '#7fb8c8', dia: '#2a4a6e' }, 'Pearl white with harbor-teal caps.', { kind: 'night', id: 'harbor-verses', text: 'Earn Gold at Harbor Verses' }),
  trim('trim-velvet-edge', 'Velvet Edge', 'ember-theater', -1, { wood: '#5a1024', wood2: '#2a0610', metal: '#e0b04a', dia: '#ffe08a' }, 'Crimson velvet edge with gilt caps.', { kind: 'cup', id: 'ember-invitational', text: 'Win the Ember Invitational' }),
  trim('trim-frostline', 'Frostline', 'aurora-club', -1, { wood: '#c8d8e4', wood2: '#7890a4', metal: '#e8f0ff', dia: '#1c2440' }, 'Frosted rail with a white line.', { kind: 'night', id: 'last-light-trials', text: 'Earn Gold at Last Light Trials' }),
  trim('trim-northern-chrome', 'Northern Chrome', 'aurora-club', -1, { wood: '#20283e', wood2: '#0e1222', metal: '#e8f0ff', dia: '#8fe3d0' }, 'Polished chrome over midnight.', { kind: 'ledger', id: 'aurora-club', text: 'Complete the Aurora Club' }),
];

// ---------------------------------------------------------------- cups
export const V3_CUPS: Cup[] = [
  { id: 'diner-open', name: 'Diner Open', venue: 'corner-diner', stages: [{ rival: 'dani', wins: 2 }], guideMax: 'full', clock: 0, winnerBreaks: false, trophy: 'trophy-diner-cup', trophyName: 'Diner Cup', conditions: 'Best of three racks against Dani. Any guide, no shot clock.', reward: 'cue-booth-eight' },
  { id: 'vinyl-sessions', name: 'Vinyl Sessions', venue: 'vinyl-room', stages: [{ rival: 'robin', wins: 1 }, { rival: 'june', wins: 2 }], guideMax: 'short', clock: 0, winnerBreaks: false, trophy: 'trophy-vinyl-cup', trophyName: 'Vinyl Cup', conditions: 'One rack against Robin, then best of three against June. Short guide at most, no shot clock.', reward: 'cue-side-b' },
  { id: 'ember-invitational', name: 'Ember Invitational', venue: 'ember-theater', stages: [{ rival: 'sasha', wins: 1 }, { rival: 'dante', wins: 2 }], guideMax: 'short', clock: 60, winnerBreaks: false, trophy: 'trophy-ember-cup', trophyName: 'Ember Cup', conditions: 'One rack against Sasha, then best of three against Dante. Short guide at most and a 60 second shot clock.', reward: 'cue-marquee-ash' },
  { id: 'aurora-masters', name: 'Aurora Masters', venue: 'aurora-club', stages: [{ rival: 'sloane', wins: 3 }], guideMax: 'pro', clock: 45, winnerBreaks: false, trophy: 'trophy-aurora-cup', trophyName: 'Aurora Cup', conditions: 'Best of five racks against Sloane. Pro guide (aim line only) and a 45 second shot clock.', reward: 'cue-polar-brass' },
];

// ---------------------------------------------------------------- drills
const pw = lineUp(500, 300, 4, 170);
const nil = lineUp(620, 120, 2, 170);
const sa = lineUp(560, 300, 5, 160);
export const V3_LESSONS: Lesson[] = [
  { id: 'pocket-weight', name: 'Pocket Weight', skill: 'Speed control', cat: 'position', venue: 'corner-diner', goal: { kind: 'pot-zone', ball: 2, pocket: 4, zone: { x: 480, y: 290, r: 80 } }, text: 'Pot the 2 in the side and stop the cue ball inside the wide ring.', hint: 'Medium pace with no spin stops the cue ball near the contact point.', balls: [[0, pw[0], pw[1]], [2, 500, 300], [10, 250, 100]] },
  { id: 'next-in-line', name: 'Next in Line', skill: 'Position', cat: 'position', venue: 'corner-diner', goal: { kind: 'pot-zone', ball: 1, pocket: 2, zone: { x: 560, y: 230, r: 70 } }, text: 'Pot the 1 and finish in the ring for an easy shot on the 3.', hint: 'Think about the next ball before you hit this one.', balls: [[0, nil[0], nil[1]], [1, 620, 120], [3, 470, 320], [12, 250, 330]] },
  { id: 'cut-and-settle', name: 'Cut and Settle', skill: 'Cut and stop', cat: 'cue', venue: 'vinyl-room', goal: { kind: 'pot-zone', ball: 4, pocket: 2, zone: { x: 610, y: 210, r: 105 } }, text: 'Cut the 4 into the top-right corner and stop before the right rail.', hint: 'A touch of draw takes the speed off the cue ball after a cut.', balls: [[0, 480, 260], [4, 700, 140], [11, 260, 330]] },
  { id: 'two-beat-combo', name: 'Two-Beat Combo', skill: 'Combinations', cat: 'cue', venue: 'vinyl-room', goal: { kind: 'combo', first: 5, ball: 13, pocket: 3 }, text: 'Hit the 5 into the 13 and drop the 13 in the bottom-left corner.', hint: 'The 5 and 13 line up on the pocket. Pot the 5 into the 13.', balls: [[0, 430, 250], [5, 176, 335], [13, 150, 350], [8, 600, 120]] },
  { id: 'rail-breakout', name: 'Rail Breakout', skill: 'Breakouts', cat: 'patterns', venue: 'ember-theater', goal: { kind: 'breakout', ball: 1, pocket: 5, cluster: [9, 10], open: 11 }, text: 'Pot the 1, send the cue ball off a cushion into the cluster and open a lane for the 11.', hint: 'Follow the cue ball off the cushion and into the pack with medium pace.', balls: [[0, sa[0], sa[1]], [1, 560, 300], [9, 700, 120], [10, 725, 120], [11, 712.5, 142], [8, 300, 120]] },
  { id: 'cover-shot', name: 'Cover Shot', skill: 'Safeties', cat: 'defense', venue: 'ember-theater', goal: { kind: 'safety', ball: 6, zone: { x: 230, y: 330, r: 75 }, hideFrom: 14 }, text: 'Touch the 6, pot nothing, and hide the cue ball in the ring with no line to the 14.', hint: 'Thin the 6 softly and let the cue ball roll behind the blockers.', balls: [[0, 430, 220], [6, 560, 140], [12, 240, 268], [15, 266, 262], [14, 160, 60], [8, 720, 340]] },
  { id: 'long-route', name: 'Long Route', skill: 'Route planning', cat: 'position', venue: 'aurora-club', goal: { kind: 'route', ball: 7, pocket: 2, rails: 2, zone: { x: 300, y: 300, r: 100 } }, text: 'Pot the 7 and send the cue ball off two different cushions into the ring.', hint: 'Firm pace with a cut sends the cue ball around the table.', balls: [[0, 480, 250], [7, 690, 120], [9, 200, 90]] },
  { id: 'stay-for-the-eight', name: 'Stay for the Eight', skill: 'Closing out', cat: 'patterns', venue: 'aurora-club', goal: { kind: 'pattern', ball: 3 }, text: 'Pot the 3, then call and pot the 8 on your next shot.', hint: 'Soft on the 3 so the cue ball stays near the 8.', balls: [[0, 360, 260], [3, 520, 330], [8, 420, 150], [12, 760, 330]] },
];

// ---------------------------------------------------------------- Club Nights
export type NightGoal = Lesson['goal'];
export interface Encounter {
  id: string;
  text: string;
  goal: NightGoal;
  shots: number;
  balls: [number, number, number][];
  witness?: Lesson['witness'];
}
export interface Night {
  id: string;
  name: string;
  xp: number;
  guideMax: 'full' | 'short' | 'pro';
  theme: string;
  encounters: Encounter[];
  /** Gold cosmetics */
  gold: string[];
}

const e = (id: string, text: string, goal: NightGoal, shots: number, balls: [number, number, number][]): Encounter => ({ id, text, goal, shots, balls });
const L = (x: number, y: number, p: number, d: number) => lineUp(x, y, p, d);

const nd2 = L(680, 320, 5, 26);
const nd3 = L(580, 150, 2, 120);

export const NIGHTS: Night[] = [
  {
    id: 'early-table', name: 'Early Table', xp: 0, guideMax: 'full', theme: 'Clean pots to open the evening.', gold: [],
    encounters: [
      e('et-1', 'Pot the 1 in the marked corner.', { kind: 'pot', ball: 1, pocket: 5 }, 1, [[0, ...L(640, 320, 5, 180)], [1, 640, 320], [9, 300, 120]]),
      e('et-2', 'Cut the 2 into the top side pocket.', { kind: 'pot', ball: 2, pocket: 1 }, 1, [[0, 320, 260], [2, 470, 110], [10, 680, 320]]),
      e('et-3', 'Pot the 3 and leave the cue ball in the ring. Two shots.', { kind: 'pot-zone', ball: 3, pocket: 0, zone: { x: 260, y: 140, r: 90 } }, 2, [[0, ...L(240, 150, 0, 200)], [3, 240, 150], [11, 600, 330]]),
    ],
  },
  {
    id: 'closing-shift', name: 'Closing Shift', xp: 280, guideMax: 'full', theme: 'Soft speed and a clean close.', gold: ['cue-counter-light'],
    encounters: [
      e('cs-1', 'Roll the 4 softly into the bottom-left corner.', { kind: 'pot', ball: 4, pocket: 3 }, 1, [[0, ...L(180, 360, 3, 150)], [4, 180, 360], [12, 600, 120]]),
      e('cs-2', 'Pot the 5 and bring the cue ball off a cushion into the big ring.', { kind: 'pot-zone', ball: 5, pocket: 2, zone: { x: 620, y: 260, r: 120 }, cueRail: true }, 1, [[0, 520, 200], [5, 700, 110], [13, 250, 330]]),
      e('cs-3', 'Pot the 6, then call and pot the 8. Two shots.', { kind: 'pattern', ball: 6 }, 2, [[0, 360, 230], [6, 520, 320], [8, 430, 140], [14, 760, 330]]),
    ],
  },
  {
    id: 'harbor-verses', name: 'Harbor Verses', xp: 420, guideMax: 'full', theme: 'Rails and rhythm.', gold: ['trim-harbor-pearl'],
    encounters: [
      e('hv-1', 'Bank the 9 off the top cushion into the bottom side pocket.', { kind: 'bank', ball: 9, pocket: 4 }, 1, [[0, 360, 330], [9, 420, 110], [3, 700, 330]]),
      e('hv-2', 'Go off a cushion first, then contact the 10 legally.', { kind: 'kick', ball: 10 }, 1, [[0, 220, 220], [10, 640, 220], [1, 420, 205], [2, 420, 235], [3, 450, 190], [4, 450, 250]]),
      e('hv-3', 'Pot the 11 and the 12 on consecutive shots. Two shots.', { kind: 'sequence', balls: [11, 12] }, 2, [[0, ...L(640, 300, 5, 160)], [11, 640, 300], [12, 520, 160], [8, 260, 300]]),
    ],
  },
  {
    id: 'needle-drop', name: 'Needle Drop', xp: 640, guideMax: 'short', theme: 'Touch shots and spin.', gold: ['cue-warm-press'],
    encounters: [
      e('nd-1', 'Hit the 1 into the 9 and pot the 9 in the top-right corner.', { kind: 'combo', first: 1, ball: 9, pocket: 2 }, 1, [[0, 440, 290], [1, 672, 174], [9, 700, 150], [8, 260, 110]]),
      e('nd-2', 'Pot the 2 and stop the cue ball in the small ring.', { kind: 'pot-zone', ball: 2, pocket: 5, zone: { x: nd2[0], y: nd2[1], r: 42 } }, 1, [[0, ...L(680, 320, 5, 140)], [2, 680, 320], [12, 260, 110]]),
      e('nd-3', 'Pot the 3 and draw the cue ball back into the ring.', { kind: 'pot-zone', ball: 3, pocket: 2, zone: { x: nd3[0], y: nd3[1], r: 70 } }, 1, [[0, ...L(580, 150, 2, 170)], [3, 580, 150], [13, 250, 330]]),
    ],
  },
  {
    id: 'market-after-dark', name: 'Market After Dark', xp: 1200, guideMax: 'short', theme: 'Defense under lantern light.', gold: [],
    encounters: [
      e('md-1', 'Touch the 4, pot nothing and hide the cue ball in the ring.', { kind: 'safety', ball: 4, zone: { x: 760, y: 90, r: 75 } }, 1, [[0, 420, 220], [4, 620, 150], [12, 700, 120], [13, 690, 160], [8, 300, 380]]),
      e('md-2', 'Escape: go off a cushion first and contact the 5 legally.', { kind: 'kick', ball: 5 }, 1, [[0, 200, 220], [5, 650, 230], [9, 420, 205], [10, 420, 235], [11, 445, 190], [14, 445, 250]]),
      e('md-3', 'Call and bank the 8 off the top cushion into the bottom side pocket.', { kind: 'bank', ball: 8, pocket: 4 }, 1, [[0, 360, 330], [8, 420, 110], [15, 700, 330]]),
    ],
  },
  {
    id: 'green-room', name: 'Green Room', xp: 2280, guideMax: 'short', theme: 'Follow, breakouts and a planned visit.', gold: [],
    encounters: [
      e('gr-1', 'Pot the 6 and follow the cue ball into the band.', { kind: 'pot-zone', ball: 6, pocket: 0, zone: { x: 228, y: 109, r: 46 } }, 1, [[0, ...L(300, 140, 0, 160)], [6, 300, 140], [11, 650, 300]]),
      e('gr-2', 'Cut the 7 into the bottom-left corner, then break the cluster to open the 13.', { kind: 'breakout', ball: 7, pocket: 3, cluster: [9, 10], open: 13 }, 1, [[0, 420, 230], [7, 250, 330], [9, 160, 110], [10, 185, 110], [13, 172.5, 132], [8, 600, 320]]),
      e('gr-3', 'Pot the 1 and the 2 in one visit and leave the cue ball in the ring for the 3. Two shots.', { kind: 'sequence', balls: [1, 2], zone: { x: 470, y: 260, r: 110 } }, 2, [[0, ...L(640, 320, 5, 150)], [1, 640, 320], [2, 560, 140], [3, 300, 300]]),
    ],
  },
  {
    id: 'after-the-encore', name: 'After the Encore', xp: 3600, guideMax: 'short', theme: 'Banks, routes and a finish.', gold: ['cue-exit-velvet'],
    encounters: [
      e('ae-1', 'Bank the 9 into the bottom side pocket and keep the cue ball in the ring.', { kind: 'bank', ball: 9, pocket: 4, zone: { x: 440, y: 200, r: 150 } }, 1, [[0, 360, 330], [9, 420, 110], [2, 700, 330]]),
      e('ae-2', 'Pot the 5 and send the cue ball off two different cushions into the ring.', { kind: 'route', ball: 5, pocket: 5, rails: 2, zone: { x: 330, y: 220, r: 110 } }, 1, [[0, 520, 180], [5, 700, 330], [9, 200, 80]]),
      e('ae-3', 'Clear the 3 and the 4, then call and pot the 8. Three shots.', { kind: 'sequence', balls: [3, 4], eight: true }, 3, [[0, ...L(620, 320, 5, 150)], [3, 620, 320], [4, 520, 150], [8, 300, 250], [12, 760, 120]]),
    ],
  },
  {
    id: 'last-light-trials', name: 'Last Light Trials', xp: 4100, guideMax: 'pro', theme: 'The hardest table in town. Aim line only.', gold: ['cue-prism-cap', 'trim-frostline'],
    encounters: [
      e('ll-1', 'Hit two different cushions with the cue ball before contacting the 7.', { kind: 'kick', ball: 7, rails: 2 }, 1, [[0, 200, 220], [7, 640, 220], [9, 420, 205], [10, 420, 235], [11, 450, 190], [12, 450, 250]]),
      e('ll-2', 'Combo the 2 into the 10 past the blocker. The 10 must drop in the top-right corner.', { kind: 'combo', first: 2, ball: 10, pocket: 2 }, 1, [[0, 430, 300], [2, 672, 174], [10, 700, 150], [13, 560, 200], [8, 250, 120]]),
      e('ll-3', 'Clear the 5 and the 6 from a tight start, then call and pot the 8. Three shots.', { kind: 'sequence', balls: [5, 6], eight: true }, 3, [[0, 300, 220], [5, 520, 300], [6, 620, 140], [8, 420, 330], [14, 330, 260], [15, 760, 220]]),
    ],
  },
];

export const NIGHT_TIERS = [
  { coins: 35, xp: 10 },
  { coins: 60, xp: 15 },
  { coins: 90, xp: 25 },
];
