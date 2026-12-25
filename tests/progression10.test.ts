/** V10 "Pro Finish": level curve 18-30 (V12 extends it to 38), level rewards, Club Mastery, new venues, slots and saves. */
import { raisePrice } from '../src/game/prices';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { newSave, repair, LOADOUT_SLOTS, type LiveMatch, type SaveData, type Mode } from '../src/game/save';
import { settleRack, settleLesson, buy, equip, isVenueOpen, openVenues, levelOf, levelRewards, levelsReached, masteryStars, grantEarned, saveLoadout, applyLoadout, MAX_LEVEL } from '../src/game/economy';
import { rival, VENUES, ITEMS, LEVELS, LESSONS, CUPS, CUP_BALLS, TOURS, item, cup, tour, venue, tipColor, ferruleColor, DEFAULT_OWNED } from '../src/game/data';
import { V10_VENUE_IDS, V10_ITEMS, V10_LEVELS, V10_PRICES, LEVEL_COINS, MASTERY_XP, MASTERY_COINS } from '../src/game/chapters10';
import { V8_PRICES } from '../src/game/chapters8';
import { V12_ITEMS } from '../src/game/chapters-v12';
import { V12_RANKED_ITEMS } from '../src/game/chapters-v12-ranked';
import { V20_RANKED_ITEMS } from '../src/game/chapters-v20-ranked';
import { V13_ITEMS } from '../src/game/chapters-v13';
import { V13_SHOP_ITEMS } from '../src/game/chapters-v13-items';
import { V17_ITEMS } from '../src/game/chapters-v17-items';
import { V20_ITEMS } from '../src/game/chapters-v20-items';
import { V12_LEVELS } from '../src/game/chapters-v12-venues';
import { newRack, type RackResult } from '../src/core/match';
import { pendingArrivals } from '../src/features/arrival';
import { levelUpSheet } from '../src/features/levelup';

let seq = 0;
function finished(mode: Mode, rivalId: string, win: boolean): LiveMatch {
  const core = newRack(`v10-${++seq}`, 500 + seq, 0, 0);
  core.result = { winner: win ? 0 : 1, reason: '8-win', selfInflicted: false, breakAndRun: false } as RackResult;
  core.shotNo = 14;
  Object.assign(core.stats, { playerTurnsCompleted: 4, playerLegalStrokes: 8, playerPots: 5 });
  return { mode, rivalId, venueId: rival(rivalId).venue, cupId: null, pinAtStart: null, core, startedAt: 0 };
}
const settle = (s: SaveData, l: LiveMatch) => settleRack(s, l, 10_000 + seq);
const LEVEL_ITEM_IDS = ['frame-level-19', 'chalk-level-21', 'emblem-level-23', 'frame-level-25', 'ferrule-level-27', 'trim-level-29', 'cue-thirty', 'frame-level-30', 'chalk-level-32', 'ferrule-level-34', 'frame-level-36', 'trim-level-38', 'emblem-level-38'];

describe('V10 level curve', () => {
  it('extends to 30 levels with deltas 525 -> 825, strictly increasing (V12 continues to 38)', () => {
    expect(LEVELS.length).toBe(38);
    expect(LEVELS.slice(17, 30)).toEqual(V10_LEVELS);
    expect(LEVELS.slice(30)).toEqual(V12_LEVELS);
    for (let n = 18; n <= 38; n++) expect(LEVELS[n - 1] - LEVELS[n - 2], `level ${n}`).toBe(500 + 25 * (n - 17));
    for (let i = 1; i < LEVELS.length; i++) expect(LEVELS[i]).toBeGreaterThan(LEVELS[i - 1]);
    // late deltas never shrink
    for (let i = 17; i < LEVELS.length; i++) expect(LEVELS[i] - LEVELS[i - 1]).toBeGreaterThanOrEqual(LEVELS[i - 1] - LEVELS[i - 2]);
    expect(MAX_LEVEL).toBe(38);
    expect(levelOf(13825)).toBe(30);
    expect(levelOf(13824)).toBe(29);
    expect(levelOf(21325)).toBe(38);
  });
  it('every new level has a reward and pays 200 coins once', () => {
    // V26: levels 2-17 pay 50-150 coins (never level 1); from 18 on, LEVEL_COINS
    expect(levelRewards(1).coins).toBe(0);
    for (let l = 2; l <= 17; l++) expect(levelRewards(l).coins, `level ${l}`).toBeGreaterThanOrEqual(50), expect(levelRewards(l).coins).toBeLessThanOrEqual(150);
    for (let l = 18; l <= 38; l++) expect(levelRewards(l).coins, `level ${l}`).toBe(LEVEL_COINS);
    expect(levelRewards(19).items).toEqual(['frame-level-19']);
    expect(levelRewards(21).items).toEqual(['chalk-level-21']);
    expect(levelRewards(23).items).toEqual(['emblem-level-23']);
    expect(levelRewards(25).items).toEqual(['frame-level-25']);
    expect(levelRewards(27).items).toEqual(['ferrule-level-27']);
    expect(levelRewards(29).items).toEqual(['trim-level-29']);
    expect(levelRewards(30).items.sort()).toEqual(['cue-thirty', 'frame-level-30']);
    expect(levelRewards(32).items).toEqual(['chalk-level-32']);
    expect(levelRewards(34).items).toEqual(['ferrule-level-34']);
    expect(levelRewards(36).items).toEqual(['frame-level-36']);
    expect(levelRewards(38).items.sort()).toEqual(['emblem-level-38', 'trim-level-38']);
    // every non-venue level from 19 on carries a cosmetic; venue levels open a room
    for (let l = 18; l <= 38; l++) {
      const venueLevel = VENUES.some((v) => v.xp === LEVELS[l - 1]);
      expect(venueLevel || levelRewards(l).items.length > 0, `level ${l}`).toBe(true);
    }
    expect(levelsReached(5050, 6200)).toEqual([18, 19]);
    expect(levelsReached(6200, 6200)).toEqual([]);
  });
});

describe('V10 venue gates', () => {
  it('Lantern Library opens at 5,575 and The Grand Arena at 12,200', () => {
    const s = newSave(0);
    s.xp = 5520;
    const a = settle(s, finished('career', 'celeste', true));
    expect(a.save.xp).toBe(5580);
    expect(a.summary.venuesOpened).toEqual(['lantern-library']);
    expect(isVenueOpen(a.save, 'lantern-library')).toBe(true);
    expect(isVenueOpen(a.save, 'rinkside-lounge')).toBe(false);
    expect(pendingArrivals(a.save).map((v) => v.id)).toContain('lantern-library');
    const b = newSave(0);
    b.xp = 12140;
    const c = settle(b, finished('career', 'gus', true));
    expect(c.summary.venuesOpened).toEqual(['grand-arena']);
    expect(openVenues(c.save.xp).length).toBe(VENUES.length - 4); // the four V12 venues open past level 30
    expect(V10_VENUE_IDS.map((id) => venue(id).xp)).toEqual([5575, 6700, 7925, 9250, 10675, 12200]);
  });
  it('new shelves continue the price curve', () => {
    const lastV8 = V8_PRICES['gilded-hotel'];
    let prev = { cues: lastV8.cues, balls: lastV8.balls, felt: lastV8.felt };
    for (const id of V10_VENUE_IDS) {
      const p = V10_PRICES[id];
      for (let i = 0; i < 3; i++) expect(p.cues[i], `${id} cue ${i}`).toBeGreaterThan(prev.cues[i]);
      expect(p.balls).toBeGreaterThan(prev.balls);
      expect(p.felt).toBeGreaterThan(prev.felt);
      prev = p;
    }
  });
});

describe('level rewards settle once', () => {
  it('crossing level 18 pays +200 once, then never again', () => {
    const s = newSave(0);
    s.xp = 5520;
    const a = settle(s, finished('career', 'celeste', true));
    expect(a.summary.levelBefore).toBe(17);
    expect(a.summary.levelAfter).toBe(18);
    expect(a.summary.levelUp?.levels).toEqual([{ level: 18, coins: 200, items: [] }]);
    expect(a.summary.coins).toBe(125 + 200);
    expect(a.save.coins).toBe(325);
    const b = settle(a.save, finished('career', 'celeste', true));
    expect(b.summary.levelUp).toBeUndefined();
    expect(b.save.coins).toBe(325 + 125);
    // a replayed settlement of the same rack pays nothing
    const live = finished('career', 'celeste', true);
    const c = settle(b.save, live);
    const d = settleRack(c.save, live, 99_999);
    expect(d.duplicate).toBe(true);
    expect(d.save.coins).toBe(c.save.coins);
  });
  it('the climb to 38 grants every level item and 21 x 200 coins exactly once', () => {
    let s = newSave(0);
    s.xp = 5520;
    let levelCoins = 0;
    const got = new Set<number>();
    for (let guard = 0; guard < 800 && levelOf(s.xp) < 38; guard++) {
      const r = settle(s, finished('career', 'celeste', true));
      for (const l of r.summary.levelUp?.levels ?? []) {
        expect(got.has(l.level), `level ${l.level} paid twice`).toBe(false);
        got.add(l.level);
        levelCoins += l.coins;
      }
      s = r.save;
    }
    expect([...got].sort((a, b) => a - b)).toEqual(Array.from({ length: 21 }, (_, i) => 18 + i));
    expect(levelCoins).toBe(21 * LEVEL_COINS);
    for (const id of LEVEL_ITEM_IDS) expect(s.owned.filter((x) => x === id).length, id).toBe(1);
    // the level-30 cue equips like any cue
    expect(equip(s, 'cue-thirty').equipped.cue).toBe('cue-thirty');
  });
  it('a drill clear that crosses a level pays it too', () => {
    const s = newSave(0);
    s.xp = 6100;
    s.ext.levels = 18;
    const r = settleLesson(s, 'straight-in', true, 'lv', 5);
    expect(r.save.xp).toBe(6125);
    expect(r.summary.levelUp?.levels.map((l) => l.level)).toEqual([19]);
    expect(r.save.owned).toContain('frame-level-19');
    expect(r.summary.coins).toBe(50 + 200);
  });
  it('Club Mastery: one star per 1,000 XP past the last level (38), paid once', () => {
    const TOP = LEVELS[LEVELS.length - 1];
    expect(masteryStars(13825)).toBe(0);
    expect(masteryStars(TOP)).toBe(0);
    expect(masteryStars(TOP + MASTERY_XP - 1)).toBe(0);
    expect(masteryStars(TOP + MASTERY_XP)).toBe(1);
    const s = newSave(0);
    s.xp = TOP + MASTERY_XP - 30;
    s.ext.levels = MAX_LEVEL;
    const a = settle(s, finished('career', 'ezra', true));
    expect(a.summary.levelUp?.stars).toBe(1);
    expect(a.summary.levelUp?.starCoins).toBe(MASTERY_COINS);
    expect(a.save.ext.mastery).toBe(1);
    expect(a.summary.coins).toBe(125 + MASTERY_COINS);
    const b = settle(a.save, finished('career', 'ezra', true));
    expect(b.summary.levelUp).toBeUndefined();
  });
  it('the level-up sheet renders for a result that levelled up', () => {
    const s = newSave(0);
    s.xp = 6080;
    s.ext.levels = 18;
    const r = settle(s, finished('career', 'celeste', true));
    const html = levelUpSheet(r.summary, r.save.xp);
    expect(html).toContain('lvl-sheet');
    expect(html).toContain('Level 19');
    expect(html).toContain('Brass Rule');
    expect(levelUpSheet({ ...r.summary, levelUp: undefined }, r.save.xp)).toBe('');
  });
});

describe('a V9 save loads into V10', () => {
  function v9Save(xp: number): Record<string, unknown> {
    const s = newSave(0) as unknown as SaveData;
    s.xp = xp;
    s.coins = 3200;
    s.owned = ['cue-house', 'felt-teal', 'trim-classic', 'balls-classic', 'cue-esmes-eight', 'balls-grand-opal', 'felt-midnight-cabernet', 'trim-gilded-inlay', 'brass-ferrule', 'brass-chalk', 'frame-brushed-silver'];
    s.equipped = { ...s.equipped, cue: 'cue-esmes-eight', balls: 'balls-grand-opal', felt: 'felt-midnight-cabernet', trim: 'trim-gilded-inlay', ferrule: 'brass-ferrule', chalk: 'brass-chalk', frame: 'frame-brushed-silver' };
    s.loadouts = [{ name: 'Gilded', eq: { cue: 'cue-esmes-eight', balls: 'balls-grand-opal', felt: 'felt-midnight-cabernet', trim: 'trim-gilded-inlay' } }];
    const raw = JSON.parse(JSON.stringify(s));
    // V9 never wrote the V10 starter items or the level marks
    raw.owned = raw.owned.filter((x: string) => x !== 'chalk-classic-blue' && x !== 'ferrule-ivory');
    delete raw.ext.levels;
    delete raw.ext.mastery;
    return raw;
  }
  it('keeps every item, equipment and loadout, and adds the starter chalk and ferrule', () => {
    const raw = v9Save(5200);
    const { save } = repair(raw, 10);
    for (const id of raw.owned as string[]) expect(save.owned).toContain(id);
    for (const id of DEFAULT_OWNED) expect(save.owned).toContain(id);
    expect(save.coins).toBe(3200);
    expect(save.equipped.cue).toBe('cue-esmes-eight');
    expect(save.equipped.chalk).toBe('brass-chalk');
    expect(save.equipped.ferrule).toBe('brass-ferrule');
    expect(save.equipped.frame).toBe('frame-brushed-silver');
    expect(save.loadouts[0].eq).toEqual({ cue: 'cue-esmes-eight', balls: 'balls-grand-opal', felt: 'felt-midnight-cabernet', trim: 'trim-gilded-inlay' });
    // a pre-V10 loadout has no chalk or ferrule: applying it keeps what is equipped
    const ap = applyLoadout(save, 0);
    expect(ap.fellBack).toEqual([]);
    expect(ap.save.equipped.chalk).toBe('brass-chalk');
    expect(ap.save.equipped.ferrule).toBe('brass-ferrule');
  });
  it('new loadouts carry chalk and ferrule', () => {
    expect(LOADOUT_SLOTS).toContain('chalk');
    expect(LOADOUT_SLOTS).toContain('ferrule');
    let s = repair(v9Save(5200), 10).save;
    s = saveLoadout(s, 1, 'Ivory');
    expect(s.loadouts[1].eq.chalk).toBe('brass-chalk');
    s = equip(equip(s, 'chalk-classic-blue'), 'ferrule-ivory');
    s = applyLoadout(s, 1).save;
    expect(s.equipped.chalk).toBe('brass-chalk');
    expect(s.equipped.ferrule).toBe('brass-ferrule');
  });
  it('a save already past 5,575 XP is paid for its levels once on its first settlement', () => {
    const { save } = repair(v9Save(20_000), 10);
    expect(levelOf(save.xp)).toBe(36);
    const r = settle(save, finished('career', 'celeste', true));
    expect(r.summary.levelUp?.levels.map((l) => l.level)).toEqual(Array.from({ length: 19 }, (_, i) => 18 + i));
    expect(r.summary.levelUp?.stars).toBe(masteryStars(20_060));
    expect(r.save.coins).toBe(3200 + 125 + 19 * LEVEL_COINS + masteryStars(20_060) * MASTERY_COINS);
    for (const id of LEVEL_ITEM_IDS.filter((id) => !['trim-level-38', 'emblem-level-38'].includes(id))) expect(r.save.owned).toContain(id);
    const again = settle(r.save, finished('career', 'celeste', true));
    expect(again.summary.levelUp).toBeUndefined();
  });
});

describe('chalk and ferrule are real slots', () => {
  it('equipped items render their own colors, with no brass special case', () => {
    expect(tipColor('cue-house', null)).toBe('#3f78c8');
    expect(ferruleColor('cue-house', null)).toBe('#f4efe4');
    expect(tipColor('cue-house', 'brass-chalk')).toBe('#d9a441');
    expect(ferruleColor('cue-house', 'brass-ferrule')).toBe('#d9b36a');
    for (const it of ITEMS.filter((i) => i.slot === 'chalk')) expect(tipColor('cue-house', it.id), it.id).toBe(it.colors!.tip);
    for (const it of ITEMS.filter((i) => i.slot === 'ferrule')) expect(ferruleColor('cue-house', it.id), it.id).toBe(it.colors!.ferrule);
    const src = readFileSync('src/game/controller.ts', 'utf8');
    expect(src).not.toMatch(/===\s*'brass-(chalk|ferrule)'/);
    expect(src).toContain('tipColor(');
    expect(src).toContain('ferruleColor(');
  });
  it('the shop sells chalk, ferrules and nothing earned-only', () => {
    const s = newSave(0);
    s.xp = 13825;
    s.coins = 99_999;
    for (const id of ['chalk-tour-green', 'chalk-red-line', 'chalk-graphite', 'ferrule-silver', 'ferrule-carbon']) {
      const r = buy(s, id);
      expect(r.ok, id).toBe(true);
    }
    for (const id of ['chalk-level-21', 'ferrule-level-27', 'frame-level-19', 'chalk-library-oxblood']) expect(buy(s, id).ok, id).toBe(false);
  });
});

describe('V10 cue looks', () => {
  it('new cue params are part of the sprite cache key', () => {
    const src = readFileSync('src/render/scene.ts', 'utf8');
    const key = src.split('\n').find((l) => l.includes('const key = `${look.butt}'));
    expect(key, 'scene.ts cue sprite key').toBeTruthy();
    for (const p of ['shaft', 'points', 'joint', 'sleeve']) expect(key, p).toContain(`build.${p}`);
  });
  it('effective cue looks are unique across the whole catalogue', () => {
    const cues = ITEMS.filter((i) => i.slot === 'cue');
    expect(cues.filter((c) => !V12_ITEMS.includes(c) && !V12_RANKED_ITEMS.includes(c) && !V20_RANKED_ITEMS.includes(c) && !V13_ITEMS.includes(c) && !V13_SHOP_ITEMS.includes(c) && !V17_ITEMS.includes(c) && !V20_ITEMS.includes(c)).length).toBe(175); // V10 content + the 24 V12 venue finishes
    for (const c of cues) expect(c.mat && c.grip, `${c.id} has an explicit material and grip`).toBeTruthy();
    const keys = cues.map((c) => `${c.pattern ?? 'plain'}|${c.mat}|${c.grip}|${c.shaft ?? 'maple'}|${c.points ?? 0}`);
    expect(new Set(keys).size).toBe(cues.length);
  });
  it('remastered legacy cues match their names; IDs are untouched and prices are the legacy ones on the V17 scale', () => {
    expect(item('cue-midnight')).toMatchObject({ mat: 'ebony', price: raisePrice(600) });
    expect(item('cue-halo-silver')).toMatchObject({ mat: 'metal', price: raisePrice(1050) });
    expect(item('cue-glasswing')).toMatchObject({ mat: 'glass', price: -1 });
    expect(item('cue-signal-brass')).toMatchObject({ mat: 'metal', grip: 'rope' });
    expect(item('cue-walnut-groove')).toMatchObject({ mat: 'walnut', price: raisePrice(400) });
    expect(item('cue-crown')).toMatchObject({ mat: 'walnut', points: 6, price: raisePrice(800) });
  });
});

describe('every V10 item resolves and is reachable', () => {
  it('is sold at an open venue or earned by a defined source', () => {
    const maxed = newSave(0);
    maxed.xp = 14_000;
    for (const r of VENUES.flatMap((v) => v.rivals)) maxed.rivalWins[r] = 1;
    maxed.cupsWon = CUPS.map((c) => c.id);
    for (const t of TOURS) maxed.tours[t.id] = [3, 3, 3];
    for (const l of LESSONS) maxed.lessons[l.id] = { cleared: true, tries: 1, clears: 1 };
    grantEarned(maxed);
    for (const it of V10_ITEMS) {
      expect(item(it.id), it.id).toBe(it);
      expect(VENUES.some((v) => v.id === it.venue), `${it.id} venue`).toBe(true);
      if (it.price > 0) {
        const s = { ...newSave(0), xp: 14_000, coins: 99_999 };
        expect(buy(s, it.id).ok, `${it.id} purchasable`).toBe(true);
        continue;
      }
      if (it.price === 0) {
        expect(DEFAULT_OWNED, `${it.id} free starter`).toContain(it.id);
        continue;
      }
      const e = it.earn!;
      expect(e, `${it.id} has an earn route`).toBeTruthy();
      switch (e.kind) {
        case 'rival':
          expect(rival(e.id).reward, it.id).toBe(it.id);
          break;
        case 'cup':
          expect(cup(e.id)?.reward === it.id || CUP_BALLS[e.id] === it.id, it.id).toBe(true);
          expect(maxed.owned, it.id).toContain(it.id);
          break;
        case 'tour': {
          const [tid, k] = e.id.split(':');
          const t = tour(tid)!;
          expect(t, it.id).toBeTruthy();
          if (!['patch', 'silver', 'gold'].includes(k)) expect(t.stops[Number(k)].guest, it.id).toBe(false);
          expect(maxed.owned, it.id).toContain(it.id);
          break;
        }
        case 'level':
          expect(Number(e.id)).toBeGreaterThanOrEqual(18);
          expect(Number(e.id)).toBeLessThanOrEqual(38);
          expect(maxed.owned, it.id).toContain(it.id);
          break;
        default:
          // rivals, drills, ledger: saved-fact grants
          expect(['rivals', 'drills', 'ledger'], it.id).toContain(e.kind);
          expect(maxed.owned, it.id).toContain(it.id);
      }
    }
  });
});
