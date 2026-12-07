/**
 * Rackside story: "Last Call". A campaign told in short beats across the whole Career ladder.
 *
 * Pure data and pure functions. Every trigger reads save facts that already exist (onboarding,
 * venue gates, rival wins, cups, Tours, Ranked, levels); nothing here grants coins, XP or items.
 * The only state the story owns is `s.ext.story` (which beats were shown, and a one-time recap
 * for saves that existed before the story did).
 */
import type { SaveData } from './save';
import { VENUES, RIVALS, CUPS, TOURS, rival, venue, cup, tour } from './data';
import { isVenueOpen, levelOf, recommendation } from './economy';

// ---------------------------------------------------------------- types
/** 'velvet', 'narrator', 'you', or a rival id */
export type Speaker = string;
export type Expr = 'intro' | 'good' | 'bad' | 'wave';

export type Trigger =
  | { k: 'start' }
  | { k: 'wins'; n: number }
  | { k: 'win'; rival: string }
  | { k: 'venue'; id: string }
  | { k: 'cup'; id: string }
  | { k: 'tour'; id: string }
  | { k: 'placed' }
  | { k: 'rank'; tier: string }
  | { k: 'level'; n: number }
  | { k: 'all'; of: Trigger[] };

export interface Line {
  who: Speaker;
  text: string;
  expr?: Expr;
}
export interface Beat {
  id: string;
  when: Trigger;
  lines: Line[];
  /** backdrop venue (defaults to the chapter's) */
  venue?: string;
  /** side beats (cups, Tours, Ranked) colour the story but do not gate chapter progress */
  side?: boolean;
  /** an arrival beat: Results holds it back so it plays when the player walks into the room */
  arrival?: boolean;
}
export interface Chapter {
  id: string;
  title: string;
  /** backdrop venue for the chapter card */
  venue: string;
  /** shown while locked */
  teaser: string;
  /** one-line summary once begun (Home card context and the recap scene) */
  recap: string;
  beats: Beat[];
}

// ---------------------------------------------------------------- the story
const V = (who: Speaker, text: string, expr?: Expr): Line => ({ who, text, expr });
const venueBeat = (id: string, lines: Line[]): Beat => ({ id: `arrive-${id}`, when: { k: 'venue', id }, lines, venue: id, arrival: true });
const winBeat = (id: string, r: string, lines: Line[], extra: Partial<Beat> = {}): Beat => ({ id, when: { k: 'win', rival: r }, lines, venue: rival(r).venue, ...extra });
const cupBeat = (id: string, c: string, lines: Line[], side = true): Beat => ({ id, when: { k: 'cup', id: c }, lines, venue: cup(c)?.venue, side });

export const CHAPTERS: Chapter[] = [
  {
    id: 'last-call',
    title: 'Last Call',
    venue: 'neighborhood',
    teaser: 'A corner bar at closing time, and one table still lit.',
    recap: 'You walked into Velvet’s corner bar at closing time and never really left.',
    beats: [
      {
        id: 'prologue',
        when: { k: 'start' },
        lines: [
          V('narrator', 'Rain on the window. A corner bar at closing time, and one table still lit.'),
          V('velvet', '{name}, right? Nobody walks in this late unless they want a game.', 'wave'),
          V('velvet', 'New in the city? Good. The city’s best rooms are up there. You start down here.'),
          V('velvet', 'Beat Mia. Then Jay. Then we’ll talk.'),
        ],
      },
      { id: 'first-win', when: { k: 'wins', n: 1 }, lines: [V('velvet', 'First win in the city. Don’t frame it. There’s a lot more wall to fill.')] },
      winBeat('beat-mia', 'mia', [V('mia', 'Fine. Velvet said you’d be trouble. She’s never wrong.', 'bad')]),
      winBeat('beat-jay', 'jay', [V('jay', 'Every bank I tried, you’d already seen. Who taught you that?', 'bad'), V('velvet', 'Nobody, yet.')]),
      {
        id: 'gold-card',
        when: { k: 'all', of: [{ k: 'win', rival: 'mia' }, { k: 'win', rival: 'jay' }] },
        lines: [
          V('narrator', 'Behind the bar, a gold card is tucked into the mirror. It reads: LAST CALL. THE GILDED HOTEL.'),
          V('you', 'What’s the Gilded Hotel?'),
          V('velvet', 'An old invitation. Ignore it. Earn your XP and the city opens up, one room at a time.'),
        ],
      },
    ],
  },
  {
    id: 'small-rooms',
    title: 'Small Rooms',
    venue: 'maple-rec',
    teaser: 'Rec rooms, rooftops and late-night coffee. The city starts to notice.',
    recap: 'Maple Rec, the Rooftop and the Diner learned your name.',
    beats: [
      venueBeat('maple-rec', [V('velvet', 'Maple Rec. Squeaky floors, faded pennants, the best coffee urn in town.'), V('jo', 'Velvet’s student? I’ll go easy. For one rack.')]),
      winBeat('beat-jo', 'jo', [V('jo', 'Coach to coach: she picked well. Tell her I said so.')]),
      venueBeat('rooftop', [V('narrator', 'String lights, a skyline, and a long drop to the street.'), V('noor', 'I play safe. You’re going to hate it.', 'intro')]),
      venueBeat('corner-diner', [V('velvet', 'Mara’s diner. Bottomless coffee and bottomless patience. Bring both.')]),
      winBeat('beat-noor', 'noor', [V('noor', 'Huh. You waited me out. Nobody waits me out.', 'bad'), V('velvet', 'The harbor’s next. Bring a jacket.')]),
      cupBeat('cup-rec-open', 'rec-open', [V('jo', 'Rec Open cup. It’s only tin, but we polish it every Sunday.')]),
      cupBeat('cup-diner-open', 'diner-open', [V('dani', 'Diner Cup’s yours. Coffee’s on the house for a month.')]),
    ],
  },
  {
    id: 'salt-and-lanes',
    title: 'Salt and Lanes',
    venue: 'harbor',
    teaser: 'Long tables on the boardwalk, and someone who knew Velvet before.',
    recap: 'On the Harbor you heard it for the first time: Velvet used to be the city.',
    beats: [
      venueBeat('harbor', [V('velvet', 'Harbor tables run long, and the bankers run longer.'), V('dex', 'Every rail’s a road, newcomer. I know all the roads.', 'intro')]),
      venueBeat('bowling-annex', [V('piper', 'Lanes on one side, felt on the other. Break hard or go home.')]),
      winBeat('beat-dex', 'dex', [V('dex', 'Okay. You know a couple of roads too.', 'bad')]),
      winBeat('beat-ines', 'ines', [
        V('ines', 'You play like her. The pauses. The little nod before the stroke.', 'good'),
        V('you', 'Like who?'),
        V('ines', 'Velvet. She won the Harbor Cup every spring, back when she still played.'),
      ]),
      venueBeat('vinyl-room', [V('june', 'Measured stroke, measured talk. Let’s play a slow song.', 'intro')]),
      cupBeat('cup-harbor', 'harbor-cup', [V('velvet', 'The Harbor Cup. I used to keep mine on the bar. Keep yours somewhere better.')]),
      cupBeat('cup-annex', 'annex-classic', [V('piper', 'Annex Classic champion. Your name goes up in sign letters.')]),
    ],
  },
  {
    id: 'the-champion',
    title: 'The Champion',
    venue: 'championship',
    teaser: 'One spotlit table, and the player the whole city measures itself against.',
    recap: 'Rook, the city champion, warned you: there is always the Gilded.',
    beats: [
      venueBeat('championship', [V('narrator', 'One spotlit table. Rook doesn’t look up.'), V('rook', 'Velvet’s new project. She sent you to me?'), V('velvet', 'I sent them to learn.')]),
      venueBeat('brickworks', [V('vera', 'The mill is honest. Thick walls, slow rails, no excuses.')]),
      winBeat('beat-vale', 'vale', [V('vale', 'Long runs only matter if you get a turn. You took mine.', 'bad')]),
      winBeat('beat-rook', 'rook', [
        V('rook', 'City champion. The title means less than people think.'),
        V('rook', 'There’s always the Gilded. There’s always Esme.'),
        V('velvet', 'Don’t start, Rook.'),
      ]),
      venueBeat('night-market', [V('tessa', 'Lanterns, noodles, one cramped table. Mind the stalls on your backswing.')]),
      cupBeat('cup-championship', 'championship-cup', [V('velvet', 'That trophy had my name on it once. It looks better with yours.')]),
    ],
  },
  {
    id: 'neon-and-dusk',
    title: 'Neon and Dusk',
    venue: 'sunset-motel',
    teaser: 'Arcade glow, a poolside motel and a second gold card with your name on it.',
    recap: 'A gold card found you at the motel, and Velvet finally told you about Esme.',
    beats: [
      venueBeat('skyline-arcade', [V('kit', 'Arcade players shoot fast. I don’t.', 'intro')]),
      venueBeat('sunset-motel', [
        V('skye', 'Pool’s warm, table’s warmer. Oh, and the desk has mail for you.'),
        V('narrator', 'Another gold card. LAST CALL. THE GILDED HOTEL. This time, your name is on it.'),
        V('velvet', 'Esme. Of course it’s Esme.'),
        V('you', 'Who’s Esme?'),
        V('velvet', 'Ask me after Rainline.'),
      ]),
      venueBeat('rainline', [V('velvet', 'Rainline Station. I learned patience here, waiting out the last train.')]),
      winBeat('beat-mack', 'mack', [
        V('velvet', 'All right. Esme was my doubles partner. We were the best pair in the city.'),
        V('velvet', 'Then we split, and she beat me in the Grand Suite Final. One bank shot.'),
        V('velvet', 'I haven’t played a match since. I teach. It’s quieter.'),
      ]),
      cupBeat('cup-rainline', 'rainline-classic', [V('mack', 'Rainline Classic. Sit with it a while. The rain’s not going anywhere.')]),
      { id: 'tour-hop', when: { k: 'tour', id: 'neighborhood-hop' }, lines: [V('velvet', 'A whole Tour in one evening. Now you know the city’s map by heart.')], venue: 'bowling-annex', side: true },
      { id: 'ranked-placed', when: { k: 'placed' }, lines: [V('velvet', 'Ranked tables, strangers from every room. Your number is honest now. Keep it climbing.')], venue: 'neighborhood', side: true },
    ],
  },
  {
    id: 'quiet-rooms',
    title: 'Quiet Rooms',
    venue: 'glasshouse',
    teaser: 'Glass, timber and copper clocks: the rooms where Velvet used to teach.',
    recap: 'In the quiet rooms you started beating players Velvet once lost to.',
    beats: [
      venueBeat('glasshouse', [V('cleo', 'In here, the cue ball is the only one that matters.', 'intro')]),
      venueBeat('cedar-lodge', [V('hollis', 'Lamp islands and slate walls. Kick your way out, or freeze.')]),
      winBeat('beat-cleo', 'cleo', [V('cleo', 'Velvet’s drills. I can always tell. She used to teach right here.', 'bad')]),
      venueBeat('meridian', [V('sol', 'A clock lounge. Every tick is a rail. Keep up.')]),
      winBeat('beat-sol', 'sol', [V('velvet', 'You’re beating players I used to lose to. Not sure how I feel about that.'), V('velvet', 'Proud. That’s how.', 'wave')]),
      cupBeat('cup-glasshouse', 'glasshouse-open', [V('cleo', 'Glasshouse Open. Don’t let it go to your head. Or do. It’s a good head.', 'good')]),
      { id: 'tour-west', when: { k: 'tour', id: 'west-side-loop' }, lines: [V('velvet', 'Mill, motel, rooftop. You played my old Saturday route.')], venue: 'brickworks', side: true },
    ],
  },
  {
    id: 'the-crown',
    title: 'The Crown',
    venue: 'crown-room',
    teaser: 'The room that used to be the end of the road.',
    recap: 'Cass, the Grandmaster, told you to finish what Velvet started.',
    beats: [
      venueBeat('crown-room', [V('cass', 'This was the final room. Then the Gilded reopened, and Esme moved in.', 'intro')]),
      venueBeat('marble-gallery', [V('zuri', 'Stone, frames, silence. Three balls ahead, or none at all.')]),
      winBeat('beat-cass', 'cass', [V('cass', 'Grandmaster, they call me. Esme calls me practice.', 'bad'), V('cass', 'Go finish what Velvet started.')]),
      venueBeat('ember-theater', [V('dante', 'The marquee’s lit. Leave me a shot and the curtain comes down.')]),
      cupBeat('cup-crown', 'crown-final', [V('velvet', 'The Crown Cup. Ten years ago, this is where I stopped. You kept going.')]),
      cupBeat('cup-gallery', 'gallery-masters', [V('zuri', 'Gallery Masters. They’ll hang your name next to the good paintings.')]),
      { id: 'rank-gold', when: { k: 'rank', tier: 'shark' }, lines: [V('velvet', 'Shark on the ladder. Strangers say your name in rooms you’ve never visited.')], venue: 'crown-room', side: true },
    ],
  },
  {
    id: 'after-midnight',
    title: 'After Midnight',
    venue: 'seabreak-ferry',
    teaser: 'A midnight lounge, a night ferry, and a woman in gold at the rail.',
    recap: 'On the night ferry, Esme asked for you by name, and asked you to bring Velvet.',
    beats: [
      venueBeat('aurora-club', [V('sloane', 'Esme came by last night. She asked about you. By name.', 'intro')]),
      winBeat('beat-sloane', 'sloane', [V('sloane', 'Precision isn’t everything. Apparently.', 'bad')]),
      venueBeat('seabreak-ferry', [
        V('narrator', 'Night crossing. A woman in gold stands at the ferry rail, watching your table.'),
        V('esme', 'So you’re the one Velvet’s been teaching.'),
        V('esme', 'The Gilded opens to you soon. Come to the Grand Suite. And bring her.'),
      ]),
      winBeat('beat-uma', 'uma', [V('velvet', 'She asked for me? After ten years?'), V('velvet', 'I’ll think about it. Go win something while I do.')]),
      cupBeat('cup-aurora', 'aurora-masters', [V('sloane', 'Aurora Masters. I adapt. You adapted faster.', 'good')]),
      cupBeat('cup-seabreak', 'seabreak-crossing', [V('uma', 'Seabreak Crossing. Captain rings the bell for every winner.')]),
    ],
  },
  {
    id: 'the-gilded',
    title: 'The Gilded Hotel',
    venue: 'gilded-hotel',
    teaser: 'Smoked glass, walnut and champagne light. The last room in the city.',
    recap: 'You reached the Gilded Hotel, and Velvet came with you.',
    beats: [
      venueBeat('gilded-hotel', [
        V('narrator', 'Smoked glass, walnut, champagne light. The last room in the city.'),
        V('velvet', 'I came. Don’t make a thing of it.'),
        V('esme', 'Velvet. You look exactly the same. Annoying.'),
      ]),
      winBeat('beat-celeste', 'celeste', [V('celeste', 'Esme hasn’t lost the Grand Suite in ten years. Just so you know.')]),
      winBeat('beat-dorian', 'dorian', [V('dorian', 'Attack, defend, attack. You do both. She’ll like that.')]),
      winBeat('beat-esme', 'esme', [V('esme', 'Good rack. One rack.'), V('esme', 'The Grand Suite Final is three. Then we talk.')]),
      cupBeat(
        'grand-suite',
        'grand-suite-final',
        [
          V('narrator', 'The last 8 drops. The room is very quiet, then very loud.'),
          V('esme', 'Ten years I waited for someone she’d teach.'),
          V('esme', 'Every gold card was for her, you know. Not you.'),
          V('velvet', 'I know. I kept them all.'),
        ],
        false,
      ),
      { id: 'tour-last-light', when: { k: 'tour', id: 'last-light-circuit' }, lines: [V('esme', 'Ferry, hotel, Aurora. The Last Light Circuit suits you.')], venue: 'gilded-hotel', side: true },
    ],
  },
  {
    id: 'house-lights',
    title: 'House Lights',
    venue: 'neighborhood',
    teaser: 'After the last rack, everyone goes home. Almost everyone.',
    recap: 'Back at the corner bar: same rain, same table, one new trophy.',
    beats: [
      {
        id: 'epilogue',
        when: { k: 'cup', id: 'grand-suite-final' },
        lines: [
          V('narrator', 'Back at the corner bar. Same rain, same table, one new trophy on the shelf.'),
          V('velvet', 'Esme’s coming Thursday. Doubles. You’re on my side.', 'wave'),
          V('velvet', 'Last call, {name}. Nobody leaves.'),
        ],
      },
      { id: 'rank-master', when: { k: 'rank', tier: 'legend' }, lines: [V('esme', 'Legend on the ladder. Thursday doubles just got interesting.')], venue: 'gilded-hotel', side: true },
    ],
  },
  // V10: six rooms past the Gilded and a televised final. Velvet still coaches; Ezra is the city's champion.
  {
    id: 'encore',
    title: 'Encore',
    venue: 'grand-arena',
    teaser: 'The city has a few more rooms, and one of them is on television.',
    recap: 'After the Grand Suite the city kept going: six more rooms, and a final under the cameras.',
    beats: [
      venueBeat('lantern-library', [
        V('narrator', 'A library after closing. Green lamps, and one table where the reading desks used to be.'),
        V('velvet', 'Esme says the city has more rooms for you. Then a television.'),
        V('margot', 'Rack quietly. I keep a record of everyone who plays here.', 'intro'),
      ]),
      winBeat('beat-margot', 'margot', [V('margot', 'Filed under: dangerous. I will be writing about that rack.', 'bad')]),
      venueBeat('rinkside-lounge', [
        V('narrator', 'Glass walls above the ice. The red line glows under the floor.'),
        V('kai', 'Two lines on every table, {name}. You see one. I see both.', 'intro'),
      ]),
      winBeat('beat-kai', 'kai', [V('kai', 'Both lines. Fine. Next time I draw a third.', 'bad')]),
      venueBeat('clocktower-loft', [
        V('narrator', 'Behind the great clock face, the gears turn and the numerals glow amber.'),
        V('pax', 'You are four minutes late. The table is not.', 'intro'),
      ]),
      winBeat('beat-pax', 'pax', [V('pax', 'Off schedule. Mine, not yours.', 'bad'), V('velvet', 'Pax used to time Ezra’s matches. Ezra plays on television now.')]),
      venueBeat('observatory', [
        V('narrator', 'A table under the dome. A slit of night sky, and the stars very still.'),
        V('selene', 'Ezra comes here to think. You are standing in his light.', 'intro'),
      ]),
      winBeat('beat-selene', 'selene', [V('selene', 'Every eclipse ends. That is the point of one.', 'bad')]),
      venueBeat('lighthouse-keep', [
        V('narrator', 'A round white room at the top of the stairs. The beam sweeps through the storm.'),
        V('gus', 'Storm nights, nobody climbs up here. Except the ones who mean it.', 'intro'),
      ]),
      winBeat('beat-gus', 'gus', [V('gus', 'Keep the light on for me, then.', 'good'), V('velvet', 'One room left. The one with cameras.')]),
      venueBeat('grand-arena', [
        V('narrator', 'Black stage, broadcast rigs, one table in a cone of white light.'),
        V('ezra', 'So you’re Velvet’s. The whole city is watching tonight. No pressure.', 'intro'),
        V('velvet', 'Ignore the cameras. Play the table.'),
      ]),
      winBeat('beat-ezra', 'ezra', [V('ezra', 'One rack on television means nothing. The City Final is best of five.', 'bad')]),
      cupBeat(
        'city-final',
        'city-final',
        [
          V('narrator', 'The last 8 drops under the lights. Somewhere a director cuts to the crowd.'),
          V('ezra', 'Champion of the city. Enjoy it. The cameras will want a rematch.', 'good'),
          V('velvet', 'Last call was a long time ago, {name}. This is the encore.', 'wave'),
        ],
        false,
      ),
      cupBeat('cup-reading-room', 'reading-room-cup', [V('margot', 'The Reading Room Cup. I have written your name in ink, not pencil.', 'good')]),
      cupBeat('cup-faceoff', 'faceoff-classic', [V('kai', 'Faceoff Classic. They will put your rack on the replay board.', 'good')]),
      cupBeat('cup-twelve-bells', 'twelve-bells', [V('pax', 'Twelve Bells, rung on time. I approve.', 'good')]),
      cupBeat('cup-transit', 'meridian-transit', [V('selene', 'Meridian Transit. You crossed the whole sky in one evening.', 'good')]),
      cupBeat('cup-beacon', 'beacon-trophy', [V('gus', 'Beacon Trophy. Ships will steer by you now.', 'good')]),
      { id: 'tour-paper-ice', when: { k: 'tour', id: 'paper-and-ice' }, lines: [V('velvet', 'Library, rink, Vinyl Room. Quiet, cold, then loud. Good evening.')], venue: 'rinkside-lounge', side: true },
      { id: 'tour-mechanism', when: { k: 'tour', id: 'midnight-mechanism' }, lines: [V('velvet', 'Clock, dome and the old theater. You ran the whole mechanism.')], venue: 'clocktower-loft', side: true },
      { id: 'tour-final-light', when: { k: 'tour', id: 'final-light' }, lines: [V('esme', 'The keep, the arena and my hotel. Final Light suits you too.')], venue: 'grand-arena', side: true },
      { id: 'level-thirty', when: { k: 'level', n: 30 }, lines: [V('velvet', 'Level thirty. They had to make a new cue just for you.', 'wave')], venue: 'neighborhood', side: true },
    ],
  },
  // V12: four rooms past the televised final. Velvet kept them back until the city had seen you win.
  {
    id: 'beyond-the-final',
    title: 'Beyond the Final',
    venue: 'monorail-lounge',
    teaser: 'The cameras are off. The city kept four more rooms from you.',
    recap: 'After the City Final, Velvet opened four more rooms: a night train, a vault, a crater and the summit.',
    beats: [
      venueBeat('monorail-lounge', [
        V('narrator', 'A lounge car on the last train of the night. The skyline streaks past the glass.'),
        V('velvet', 'The cameras are off. The city kept four more rooms from you, {name}.'),
        V('vesper', 'Take the window seat. Every route on this table follows the rails.', 'intro'),
      ]),
      winBeat('beat-ilse', 'ilse', [V('ilse', 'Right on time. Unfortunately for me.', 'bad'), V('velvet', 'Next stop is a vault. Bring your best combinations.')]),
      venueBeat('sapphire-vault', [
        V('narrator', 'Behind an open bank vault door: a private club, one lamp and one table.'),
        V('corvin', 'Every lock opens for somebody. Let us see if this table opens for you.', 'intro'),
      ]),
      winBeat('beat-halden', 'halden', [V('halden', 'The vault is open. Do not mistake that for a welcome.', 'bad')]),
      venueBeat('caldera-lounge', [
        V('narrator', 'Black basalt, drifting steam and lava-light glowing under the glass floor.'),
        V('ashe', 'Quiet in here. The mountain does the loud part.', 'intro'),
      ]),
      winBeat('beat-ysolde', 'ysolde', [V('ysolde', 'The crater remembers everyone who beats it. Briefly.', 'bad'), V('velvet', 'One room left. Higher than anything in this city.')]),
      venueBeat('pinnacle-hall', [
        V('narrator', 'A glass roof above the clouds, and one table in the last of the sun.'),
        V('octavia', 'So this is the room Velvet kept hidden. Welcome to the top of the world.', 'intro'),
        V('velvet', 'Everything you have learned, {name}. Use all of it.'),
      ]),
      winBeat('beat-octavia', 'octavia', [V('octavia', 'One rack proves nothing. The World Final is best of five.', 'bad')]),
      cupBeat(
        'world-final',
        'world-final',
        [
          V('narrator', 'The last 8 drops in the last light, far above the city.'),
          V('octavia', 'World champion. Wear it well. The table will remember.', 'good'),
          V('velvet', 'Last call was a long time ago, {name}. This is the sunrise.', 'wave'),
        ],
        false,
      ),
      cupBeat('cup-last-train', 'last-train-classic', [V('ilse', 'Last Train Classic. Your name is on the timetable now.', 'good')]),
      cupBeat('cup-bullion', 'bullion-open', [V('halden', 'Bullion Open. Keep what is yours. Nobody ever has.', 'good')]),
      cupBeat('cup-caldera', 'caldera-classic', [V('ysolde', 'Caldera Classic. The crater will remember you.', 'good')]),
      { id: 'tour-night-express', when: { k: 'tour', id: 'night-express' }, lines: [V('velvet', 'Monorail, vault and the dome. You rode the Night Express end to end.')], venue: 'sapphire-vault', side: true },
      { id: 'tour-summit-series', when: { k: 'tour', id: 'summit-series' }, lines: [V('velvet', 'Lava-light, the summit and the arena for the encore. That is a series.')], venue: 'pinnacle-hall', side: true },
      { id: 'level-thirty-eight', when: { k: 'level', n: 38 }, lines: [V('velvet', 'Level thirty-eight. I am running out of cues to give you.', 'wave')], venue: 'neighborhood', side: true },
    ],
  },
];

export const BEATS: Beat[] = CHAPTERS.flatMap((c) => c.beats);
const BEAT_CHAPTER: Record<string, Chapter> = Object.fromEntries(CHAPTERS.flatMap((c) => c.beats.map((b) => [b.id, c] as const)));
export function chapterOf(beatId: string): Chapter | undefined {
  return BEAT_CHAPTER[beatId];
}
export function beat(id: string): Beat | undefined {
  return BEATS.find((b) => b.id === id);
}
const mainBeats = (c: Chapter) => c.beats.filter((b) => !b.side);

// ---------------------------------------------------------------- triggers
export function met(s: SaveData, t: Trigger): boolean {
  switch (t.k) {
    case 'start':
      return s.onboarding.tutorial !== 'pending';
    case 'wins':
      return s.stats.wins >= t.n;
    case 'win':
      return (s.rivalWins[t.rival] ?? 0) > 0;
    case 'venue':
      return isVenueOpen(s, t.id);
    case 'cup':
      return s.cupsWon.includes(t.id) || s.trophies.includes(cup(t.id)?.trophy ?? '\u0000');
    case 'tour': {
      const b = s.tours[t.id];
      return Array.isArray(b) && b.length === 3 && b.every((x) => x > 0);
    }
    case 'placed':
      return s.ranked.placement >= 5;
    case 'rank':
      return s.ranked.tiers.includes(t.tier);
    case 'level':
      return levelOf(s.xp) >= t.n;
    case 'all':
      return t.of.every((x) => met(s, x));
  }
}

// ---------------------------------------------------------------- state (ext.story)
export interface StoryState {
  v: 1;
  /** beat ids already shown (or caught up on migration) */
  seen: string[];
  /** a one-time recap scene is waiting (saves that existed before the story) */
  recap: boolean;
  /** how many beats were caught up on migration */
  caught: number;
}
const BEAT_IDS = new Set(BEATS.map((b) => b.id));

/** validated story state, or null when missing or junk */
export function readState(raw: unknown): StoryState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (o.v !== 1 || !Array.isArray(o.seen) || typeof o.recap !== 'boolean') return null;
  const seen = [...new Set(o.seen.filter((x): x is string => typeof x === 'string' && BEAT_IDS.has(x)))];
  const caught = typeof o.caught === 'number' && Number.isFinite(o.caught) ? Math.max(0, Math.min(BEATS.length, Math.round(o.caught))) : 0;
  return { v: 1, seen, recap: o.recap, caught };
}

/** a save with progress before the story existed */
export function isVeteran(s: SaveData): boolean {
  return s.stats.racks > 0 || s.xp > 0;
}

/** beats whose trigger is met, in story order, given a set already shown */
function due(s: SaveData, seen: Set<string>): Beat[] {
  const out: Beat[] = [];
  const done = new Set(seen);
  for (const c of CHAPTERS) {
    const first = c.beats[0];
    for (const b of c.beats) {
      // a chapter opens with its first beat: nothing else in it plays before that
      if (b !== first && !done.has(first.id)) continue;
      if (done.has(b.id) || !met(s, b.when)) continue;
      out.push(b);
      done.add(b.id);
    }
  }
  return out;
}

/** first-read state: veterans are caught up on everything already earned and get one recap */
export function initState(s: SaveData): StoryState {
  if (!isVeteran(s)) return { v: 1, seen: [], recap: false, caught: 0 };
  const seen = due(s, new Set()).map((b) => b.id);
  return { v: 1, seen, recap: seen.length > 0, caught: seen.length };
}

export function stateOf(s: SaveData): StoryState {
  return readState(s.ext.story) ?? initState(s);
}

/** make sure ext.story holds valid state (touches nothing else). Returns it. */
export function ensureStory(s: SaveData): StoryState {
  const st = stateOf(s);
  s.ext.story = st;
  return st;
}

/** record beats as shown (touches only ext.story) */
export function markSeen(s: SaveData, ids: string[]): void {
  const st = stateOf(s);
  const seen = new Set(st.seen);
  for (const id of ids) if (BEAT_IDS.has(id)) seen.add(id);
  s.ext.story = { ...st, seen: BEATS.filter((b) => seen.has(b.id)).map((b) => b.id) };
}
export function clearRecap(s: SaveData): void {
  s.ext.story = { ...stateOf(s), recap: false };
}

// ---------------------------------------------------------------- queries
/** beats waiting to be shown, in story order (empty while the tutorial is pending) */
export function pendingBeats(s: SaveData): Beat[] {
  return due(s, new Set(stateOf(s).seen));
}

export interface Scene {
  kind: 'beats' | 'recap';
  chapter: Chapter;
  beats: Beat[];
  lines: { beat: string | null; venue: string; line: Line }[];
}

/**
 * The next scene to play: the recap if one is waiting, else up to `max` pending beats from the
 * earliest chapter that has any. `arrivals: false` holds back room-arrival beats (Results).
 */
export function nextScene(s: SaveData, opts: { arrivals?: boolean; max?: number } = {}): Scene | null {
  const st = stateOf(s);
  if (st.recap) return recapScene(s);
  let list = pendingBeats(s);
  if (opts.arrivals === false) {
    // stop at the first arrival so nothing plays ahead of the room it belongs to
    const i = list.findIndex((b) => b.arrival);
    if (i >= 0) list = list.slice(0, i);
  }
  if (!list.length) return null;
  const ch = chapterOf(list[0].id)!;
  const beats = list.filter((b) => chapterOf(b.id) === ch).slice(0, opts.max ?? 4);
  return { kind: 'beats', chapter: ch, beats, lines: beats.flatMap((b) => b.lines.map((line) => ({ beat: b.id, venue: b.venue ?? ch.venue, line }))) };
}

/** one scene that sums up everything a returning save already lived through */
export function recapScene(s: SaveData): Scene {
  const st = stateOf(s);
  const begun = CHAPTERS.filter((c) => st.seen.includes(c.beats[0].id));
  const cur = currentChapter(s);
  const lines: Scene['lines'] = [{ beat: null, venue: 'neighborhood', line: V('narrator', 'Previously, in Rackside…') }];
  for (const c of begun.slice(-4)) lines.push({ beat: null, venue: c.venue, line: V('narrator', c.recap) });
  const obj = playObjective(s);
  lines.push({ beat: null, venue: cur.venue, line: V('velvet', `Where were we? Right. ${obj.label}.`, 'wave') });
  return { kind: 'recap', chapter: cur, beats: [], lines };
}

/** a seen chapter's lines, for replay from the journal */
export function replayScene(s: SaveData, chapterId: string): Scene | null {
  const ch = CHAPTERS.find((c) => c.id === chapterId);
  if (!ch) return null;
  const seen = new Set(stateOf(s).seen);
  const beats = ch.beats.filter((b) => seen.has(b.id));
  if (!beats.length) return null;
  return { kind: 'beats', chapter: ch, beats, lines: beats.flatMap((b) => b.lines.map((line) => ({ beat: b.id, venue: b.venue ?? ch.venue, line }))) };
}

export interface ChapterView {
  chapter: Chapter;
  index: number;
  /** main beats shown / main beats total */
  seen: number;
  total: number;
  /** side beats shown / total */
  sideSeen: number;
  sideTotal: number;
  state: 'locked' | 'open' | 'done';
  /** what opens a locked chapter */
  unlock: string;
}

export function chapterProgress(s: SaveData): ChapterView[] {
  const seen = new Set(stateOf(s).seen);
  return CHAPTERS.map((c, index) => {
    const main = mainBeats(c);
    const side = c.beats.filter((b) => b.side);
    const n = main.filter((b) => seen.has(b.id)).length;
    const open = seen.has(c.beats[0].id);
    return { chapter: c, index, seen: n, total: main.length, sideSeen: side.filter((b) => seen.has(b.id)).length, sideTotal: side.length, state: !open ? 'locked' : n === main.length ? 'done' : 'open', unlock: triggerText(s, c.beats[0].when) };
  });
}

/** the chapter the player is living in: the latest one begun (the first one before anything) */
export function currentChapter(s: SaveData): Chapter {
  const seen = new Set(stateOf(s).seen);
  let cur = CHAPTERS[0];
  for (const c of CHAPTERS) if (seen.has(c.beats[0].id)) cur = c;
  return cur;
}

// ---------------------------------------------------------------- objectives
export interface Objective {
  /** a data-act action string */
  act: string;
  /** short imperative, e.g. "Beat Dex at the Harbor" */
  label: string;
  detail: string;
}

function rivalAt(r: string): string {
  return `${rival(r).name} at ${venue(rival(r).venue).name.replace(/^The /, 'the ')}`;
}

/** plain-language description of what meets a trigger */
export function triggerText(s: SaveData, t: Trigger): string {
  switch (t.k) {
    case 'start':
      return 'Finish Velvet’s first lesson';
    case 'wins':
      return t.n === 1 ? 'Win your first rack' : `Win ${t.n} racks`;
    case 'win':
      return `Beat ${rivalAt(t.rival)}`;
    case 'venue': {
      const v = venue(t.id);
      return isVenueOpen(s, v.id) ? `Visit ${v.name}` : `Reach ${v.xp.toLocaleString('en-US')} XP to open ${v.name}`;
    }
    case 'cup':
      return `Win the ${cup(t.id)?.name ?? 'cup'}`;
    case 'tour':
      return `Play every stop of the ${tour(t.id)?.name ?? 'Tour'}`;
    case 'placed':
      return 'Finish your Ranked placement racks';
    case 'rank':
      return `Reach ${t.tier[0].toUpperCase()}${t.tier.slice(1)} in Ranked`;
    case 'level':
      return `Reach level ${t.n}`;
    case 'all': {
      const next = t.of.find((x) => !met(s, x)) ?? t.of[t.of.length - 1];
      return triggerText(s, next);
    }
  }
}

/** the action that moves a trigger forward */
function triggerAct(s: SaveData, t: Trigger): Objective {
  const label = triggerText(s, t);
  switch (t.k) {
    case 'start':
      return { act: 'tutorial-replay', label, detail: 'Three shots with Velvet' };
    case 'wins':
      return { act: 'career-rival:mia', label, detail: 'Mia at the Neighborhood is a friendly start' };
    case 'win': {
      const r = rival(t.rival);
      if (!isVenueOpen(s, r.venue)) return triggerAct(s, { k: 'venue', id: r.venue });
      return { act: `career-rival:${r.id}`, label, detail: `${r.tag}${r.traits?.[0] ? ` · ${r.traits[0]}` : ''}` };
    }
    case 'venue': {
      const v = venue(t.id);
      if (isVenueOpen(s, v.id)) return { act: `visit:${v.id}`, label, detail: v.blurb };
      const rec = recommendation(s);
      const act = rec && rec.act.startsWith('career-rival:') ? rec.act : 'nav:career';
      return { act, label, detail: `${(v.xp - s.xp).toLocaleString('en-US')} XP to go · every finished rack pays XP${rec && act === rec.act ? ` · try ${rec.title.replace(/^Take on /, '')}` : ''}` };
    }
    case 'cup': {
      const c = cup(t.id);
      if (c && !isVenueOpen(s, c.venue)) return triggerAct(s, { k: 'venue', id: c.venue });
      return { act: `cup:${t.id}`, label, detail: c ? `${venue(c.venue).name} · ${c.stages.map((x) => rival(x.rival).name).join(' then ')}` : '' };
    }
    case 'tour': {
      const tr = tour(t.id);
      const shut = tr?.opensWith.find((v) => !isVenueOpen(s, v));
      if (shut) return triggerAct(s, { k: 'venue', id: shut });
      return { act: `tr-open:${t.id}`, label, detail: 'Three free racks across the city' };
    }
    case 'placed':
    case 'rank':
      return { act: 'nav:ranked', label, detail: 'Rated racks against the whole city' };
    case 'level':
      return { act: 'nav:career', label, detail: 'Every finished rack pays XP' };
    case 'all': {
      const next = t.of.find((x) => !met(s, x)) ?? t.of[t.of.length - 1];
      return triggerAct(s, next);
    }
  }
}

/** what the player should do next, as a routable action */
export function nextObjective(s: SaveData): Objective {
  if (s.onboarding.tutorial === 'pending') return triggerAct(s, { k: 'start' });
  if (s.live) return { act: 'resume', label: `Finish your rack against ${rival(s.live.rivalId).name}`, detail: 'Your rack is saved where you left it' };
  if (s.cupRun) {
    const c = cup(s.cupRun.cupId);
    if (c) return { act: `cup:${c.id}`, label: `Finish the ${c.name}`, detail: `${s.cupRun.wins}–${s.cupRun.losses} so far` };
  }
  if (stateOf(s).recap || pendingBeats(s).length) {
    const sc = nextScene(s)!;
    return { act: 'st-play', label: sc.kind === 'recap' ? 'Catch up with Velvet' : `Watch: ${sc.chapter.title}`, detail: 'A new story scene is waiting' };
  }
  return playObjective(s);
}

/** the next thing to do at the table (ignores waiting scenes) */
function playObjective(s: SaveData): Objective {
  const seen = new Set(stateOf(s).seen);
  const cur = currentChapter(s);
  const ci = CHAPTERS.indexOf(cur);
  // the current chapter's next unmet main beat, else the next chapter's opening
  const todo = mainBeats(cur).find((b) => !seen.has(b.id) && !met(s, b.when));
  if (todo) return triggerAct(s, todo.when);
  const nextCh = CHAPTERS[ci + 1];
  if (nextCh && !seen.has(nextCh.beats[0].id)) return triggerAct(s, nextCh.beats[0].when);
  // story finished: any side beat left, then the general recommendation
  for (const c of CHAPTERS) {
    const b = c.beats.find((x) => x.side && !seen.has(x.id) && !met(s, x.when));
    if (b) return triggerAct(s, b.when);
  }
  const rec = recommendation(s);
  if (rec) return { act: rec.act, label: rec.title, detail: rec.detail };
  return { act: 'nav:ranked', label: 'Climb the Ranked ladder', detail: 'Rated racks against the whole city' };
}

// ---------------------------------------------------------------- action validation (tests, journal)
const NAV = ['home', 'career', 'academy', 'club', 'story', 'ranked', 'tours', 'nights', 'settings'];
export function validAct(act: string): boolean {
  const [a, b] = act.split(':');
  switch (a) {
    case 'career-rival':
      return RIVALS.some((r) => r.id === b);
    case 'visit':
      return VENUES.some((v) => v.id === b);
    case 'cup':
      return CUPS.some((c) => c.id === b);
    case 'tr-open':
      return TOURS.some((t) => t.id === b);
    case 'nav':
      return NAV.includes(b);
    case 'lesson':
      return !!b;
    case 'resume':
    case 'st-play':
    case 'tutorial-replay':
    case 'continue':
    case 'quick':
      return true;
  }
  return false;
}
