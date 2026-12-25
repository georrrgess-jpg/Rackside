/** World Tour progression with real settlement on fresh and migrated saves. */
import { describe, it, expect } from 'vitest';
import { newSave, repair, liveOk, type LiveMatch, type SaveData, type Mode } from '../src/game/save';
import { settleRack, settleLesson, buy, isVenueOpen, openVenues, equip, LOW_LEVEL_COINS } from '../src/game/economy';
import { rival, VENUES, CUP_BALLS, cup, ITEMS } from '../src/game/data';
import { V8_VENUE_IDS } from '../src/game/chapters8';
import { newRack } from '../src/core/match';
import type { RackResult } from '../src/core/match';
import { pendingArrivals, arriveKey, nearbyObjective, aspirationalReward } from '../src/features/arrival';

let seq = 0;
function finished(mode: Mode, rivalId: string, win: boolean, extra: Partial<LiveMatch> = {}): LiveMatch {
  const core = newRack(extra.core?.id ?? `p${++seq}`, 99 + seq, extra.core?.rackNo ?? 0, 0);
  core.result = { winner: win ? 0 : 1, reason: '8-win', selfInflicted: false, breakAndRun: false } as RackResult;
  core.shotNo = 14;
  Object.assign(core.stats, { playerTurnsCompleted: 4, playerLegalStrokes: 8, playerPots: 5 });
  const { core: _c, ...rest } = extra;
  return { mode, rivalId, venueId: rival(rivalId).venue, cupId: null, pinAtStart: null, core, startedAt: 0, ...rest };
}
const settle = (s: SaveData, l: LiveMatch) => settleRack(s, l, 1000 + seq);

describe('World Tour gates on a fresh save', () => {
  it('Maple Rec opens at 80 XP after two standard eligible losses', () => {
    let s = newSave(0);
    const a = settle(s, finished('quick', 'mia', false));
    expect(isVenueOpen(a.save, 'maple-rec')).toBe(false);
    const b = settle(a.save, finished('quick', 'mia', false));
    s = b.save;
    expect(s.xp).toBe(80);
    expect(isVenueOpen(s, 'maple-rec')).toBe(true);
    expect(b.summary.venuesOpened).toEqual(['maple-rec']);
  });

  it('Maple Rec opens after one standard win and one first drill clear', () => {
    const a = settle(newSave(0), finished('career', 'mia', true));
    expect(a.save.xp).toBe(60);
    expect(isVenueOpen(a.save, 'maple-rec')).toBe(false);
    const b = settleLesson(a.save, 'straight-in', true, 'x1', 2000);
    expect(b.save.xp).toBe(85);
    expect(b.summary.venuesOpened).toEqual(['maple-rec']);
    // a repeat clear pays nothing more
    expect(settleLesson(b.save, 'straight-in', true, 'x2', 3000).save.xp).toBe(85);
  });

  it('two standard wins open Maple Rec, and a third affords Gym Maple (350; it was 200 and two wins before V17)', () => {
    let s = newSave(0);
    s = settle(s, finished('career', 'mia', true)).save;
    s = settle(s, finished('career', 'mia', true)).save;
    // V26: levels 2 and 3 pay LOW_LEVEL_COINS on the way
    expect(s.coins).toBe(250 + LOW_LEVEL_COINS[2]);
    expect(isVenueOpen(s, 'maple-rec')).toBe(true);
    expect(buy(s, 'cue-gym-maple').ok).toBe(false);
    s = settle(s, finished('career', 'mia', true)).save;
    expect(s.coins).toBe(375 + LOW_LEVEL_COINS[2] + LOW_LEVEL_COINS[3]);
    const r = buy(s, 'cue-gym-maple');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.save.coins).toBe(25 + LOW_LEVEL_COINS[2] + LOW_LEVEL_COINS[3]);
  });

  it('the late gates open Seabreak Ferry at 4550 and The Gilded Hotel at 5050', () => {
    const s = newSave(0);
    s.xp = 4500;
    const a = settle(s, finished('career', 'sloane', false));
    expect(a.save.xp).toBe(4540);
    expect(isVenueOpen(a.save, 'seabreak-ferry')).toBe(false);
    const b = settle(a.save, finished('career', 'sloane', false));
    expect(b.summary.venuesOpened).toEqual(['seabreak-ferry']);
    const c = newSave(0);
    c.xp = 5000;
    const d = settle(c, finished('career', 'lark', true));
    expect(d.save.xp).toBe(5060);
    expect(d.summary.venuesOpened).toEqual(['gilded-hotel']);
    // V10: six more venues follow the Gilded Hotel (5575-12200); V12 adds four more past level 30 (14675-20300)
    expect(openVenues(d.save.xp).length).toBe(VENUES.length - 10);
    expect(openVenues(12200).length).toBe(VENUES.length - 4);
    expect(openVenues(99999).length).toBe(VENUES.length);
  });

  it('a shared gate opens both venues and both get an arrival card', () => {
    const s = newSave(0);
    s.xp = 400;
    s.seen[arriveKey('maple-rec')] = true;
    const r = settle(s, finished('career', 'jo', true));
    expect(r.summary.venuesOpened?.sort()).toEqual(['bowling-annex', 'harbor']);
    expect(pendingArrivals(r.save).map((v) => v.id)).toEqual(['bowling-annex']);
  });
});

describe('a progressed V7 save migrates into the World Tour', () => {
  function v7Save(): Record<string, unknown> {
    const s = newSave(0) as unknown as Record<string, unknown> & SaveData;
    s.xp = 3500;
    s.coins = 1400;
    s.owned = ['cue-house', 'felt-teal', 'trim-classic', 'cue-club-colors', 'felt-plum', 'felt-midnight', 'trophy-shelf', 'cue-northern-mark'].filter((id) => ITEMS.some((i) => i.id === id));
    s.equipped = { ...s.equipped, cue: 'cue-club-colors', felt: 'felt-plum', shelf: 'trophy-shelf' };
    s.rivalWins = { mia: 4, vale: 2 };
    s.cupsWon = ['harbor-cup'];
    s.lastRival = 'vale';
    const core = newRack('v7live', 4242, 0, 0);
    core.shotNo = 6;
    s.live = { mode: 'career', rivalId: 'vale', venueId: rival('vale').venue, cupId: null, pinAtStart: null, core, startedAt: 5 };
    const raw = JSON.parse(JSON.stringify(s));
    // a V7 build never wrote the default ball set
    raw.owned = raw.owned.filter((x: string) => x !== 'balls-classic');
    delete raw.equipped.balls;
    return raw;
  }

  it('keeps ownership, equipment and the suspended rack, and sees the newly opened venues', () => {
    const raw = v7Save();
    const { save } = repair(raw, 10);
    for (const id of raw.owned as string[]) expect(save.owned).toContain(id);
    expect(save.owned).toContain('balls-classic');
    expect(save.equipped.cue).toBe('cue-club-colors');
    expect(save.equipped.felt).toBe('felt-plum');
    expect(save.equipped.shelf).toBe('trophy-shelf');
    expect(save.equipped.balls).toBe('balls-classic');
    expect(save.live).not.toBeNull();
    expect(liveOk(save.live)).toBe(true);
    expect(save.live!.core.id).toBe('v7live');
    expect(save.live!.core.shotNo).toBe(6);
    expect(save.coins).toBe(1400);
    const opened = V8_VENUE_IDS.filter((id) => isVenueOpen(save, id));
    expect(opened).toEqual(['maple-rec', 'bowling-annex', 'brickworks', 'sunset-motel', 'cedar-lodge', 'marble-gallery']);
    expect(pendingArrivals(save).map((v) => v.id).sort()).toEqual([...opened].sort());
    // the shelves are open straight away
    expect(buy(save, 'cue-lane-ash').ok).toBe(true);
    // Home suggests something nearby and something to aim for
    expect(nearbyObjective(save)).not.toBeNull();
    expect(aspirationalReward(save)).not.toBeNull();
  });

  it('the resumed V7 rack settles normally after migration', () => {
    const { save } = repair(v7Save(), 10);
    const live = save.live!;
    live.core.result = { winner: 0, reason: '8-win', selfInflicted: false, breakAndRun: false };
    Object.assign(live.core.stats, { playerTurnsCompleted: 3, playerLegalStrokes: 7 });
    const r = settleRack(save, live, 20);
    expect(r.save.live).toBeNull();
    expect(r.save.xp).toBe(3560);
    expect(r.save.rivalWins.vale).toBe(3);
    expect(r.save.equipped.cue).toBe('cue-club-colors');
  });
});

describe('World Tour first awards', () => {
  function mapleSave(): SaveData {
    const s = newSave(0);
    s.xp = 100;
    return s;
  }

  it('a V8 rival signature cue on the first eligible win, never twice', () => {
    let s = mapleSave();
    const loss = settle(s, finished('career', 'jo', false));
    expect(loss.save.owned).not.toContain('cue-jos-follow');
    const a = settle(loss.save, finished('career', 'jo', true));
    expect(a.summary.earned).toContain('cue-jos-follow');
    expect(a.summary.rivalFirstWin).toBe(true);
    s = settle(a.save, finished('quick', 'jo', true)).save;
    expect(s.owned.filter((x) => x === 'cue-jos-follow').length).toBe(1);
    expect(s.lastResult?.earned).not.toContain('cue-jos-follow');
  });

  it('the cup cue and cup ball set arrive with the first title only', () => {
    const c = cup('rec-open')!;
    const balls = CUP_BALLS['rec-open'];
    expect(balls).toBe('balls-league-enamel');
    const runCup = (s0: SaveData, matchId: string) => {
      let s = s0;
      s.cupRun = { cupId: c.id, stage: 0, wins: 0, losses: 0, rackNo: 0, matchId, seed: 7 };
      let last;
      for (let i = 0; i < c.stages[0].wins; i++) {
        last = settle(s, finished('cup', c.stages[0].rival, true, { cupId: c.id, core: { id: matchId, rackNo: i } as never }));
        s = last.save;
      }
      return last!;
    };
    const first = runCup(mapleSave(), 'cupA');
    expect(first.summary.cup?.won).toBe(true);
    expect(first.summary.earned).toEqual(expect.arrayContaining([c.reward!, balls]));
    expect(first.summary.cupBonus).toBe(180);
    const again = runCup(first.save, 'cupB');
    expect(again.summary.cup?.won).toBe(true);
    expect(again.summary.earned).not.toContain(c.reward);
    expect(again.summary.earned).not.toContain(balls);
    expect(again.summary.cupBonus).toBe(0);
    for (const id of [c.reward!, balls]) expect(again.save.owned.filter((x) => x === id).length).toBe(1);
  });

  it('beating all three rivals earns the venue felt; completing the venue earns its trim, once each', () => {
    let s = mapleSave();
    s = settle(s, finished('career', 'nell', true)).save;
    s = settle(s, finished('career', 'benny', true)).save;
    expect(s.owned).not.toContain('felt-schoolhouse-blue');
    const third = settle(s, finished('career', 'jo', true));
    expect(third.summary.earned).toContain('felt-schoolhouse-blue');
    s = third.save;
    s = settleLesson(s, 'home-corner', true, 'd1', 5).save;
    expect(s.owned).not.toContain('trim-maple-corner');
    // cup title
    const c = cup('rec-open')!;
    s.cupRun = { cupId: c.id, stage: 0, wins: 0, losses: 0, rackNo: 0, matchId: 'cupC', seed: 3 };
    for (let i = 0; i < c.stages[0].wins; i++) s = settle(s, finished('cup', c.stages[0].rival, true, { cupId: c.id, core: { id: 'cupC', rackNo: i } as never })).save;
    expect(s.owned).not.toContain('trim-maple-corner');
    const last = settleLesson(s, 'follow-lane', true, 'd2', 6);
    expect(last.summary.earned).toContain('trim-maple-corner');
    const after = settle(last.save, finished('career', 'nell', true));
    expect(after.summary.earned).not.toContain('trim-maple-corner');
    expect(after.summary.earned).not.toContain('felt-schoolhouse-blue');
    expect(after.save.owned.filter((x) => x === 'trim-maple-corner').length).toBe(1);
    // earned items can be equipped straight away
    expect(equip(after.save, 'trim-maple-corner').equipped.trim).toBe('trim-maple-corner');
  });
});
