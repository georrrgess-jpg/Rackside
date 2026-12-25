import { describe, it, expect } from 'vitest';
import { newSave, repair, type SaveData } from '../src/game/save';
import { VENUES, RIVALS, CUPS, TOURS, LEVELS } from '../src/game/data';
import { TIERS } from '../src/game/rating';
import { CHAPTERS, BEATS, met, readState, initState, stateOf, ensureStory, markSeen, clearRecap, pendingBeats, nextScene, replayScene, chapterProgress, currentChapter, nextObjective, validAct, chapterOf, type Trigger } from '../src/game/story';

const T0 = 1_700_000_000_000;
function fresh(): SaveData {
  const s = newSave(T0);
  s.onboarding.tutorial = 'done';
  s.onboarding.welcomed = true;
  return s;
}
function maxed(): SaveData {
  const s = fresh();
  s.xp = LEVELS[LEVELS.length - 1] + 1000;
  s.stats.racks = 400;
  s.stats.wins = 250;
  for (const r of RIVALS) s.rivalWins[r.id] = 3;
  s.cupsWon = CUPS.map((c) => c.id);
  for (const t of TOURS) s.tours[t.id] = [3, 3, 3];
  s.ranked.placement = 5;
  s.ranked.tiers = TIERS.map((t) => t.id);
  return s;
}
/** the smallest save that meets one trigger */
function meet(s: SaveData, t: Trigger): void {
  switch (t.k) {
    case 'start':
      s.onboarding.tutorial = 'done';
      return;
    case 'wins':
      s.stats.wins = Math.max(s.stats.wins, t.n);
      return;
    case 'win':
      s.rivalWins[t.rival] = 1;
      s.xp = Math.max(s.xp, VENUES.find((v) => v.id === RIVALS.find((r) => r.id === t.rival)!.venue)!.xp);
      return;
    case 'venue':
      s.xp = Math.max(s.xp, VENUES.find((v) => v.id === t.id)!.xp);
      return;
    case 'cup':
      s.cupsWon.push(t.id);
      return;
    case 'tour':
      s.tours[t.id] = [1, 1, 1];
      return;
    case 'placed':
      s.ranked.placement = 5;
      return;
    case 'rank':
      s.ranked.tiers.push(t.tier);
      return;
    case 'level':
      s.xp = Math.max(s.xp, LEVELS[t.n - 1]);
      return;
    case 'all':
      t.of.forEach((x) => meet(s, x));
  }
}
const blank = () => ({ v: 1, seen: [], recap: false, caught: 0 });
const strip = (s: SaveData) => {
  const c = JSON.parse(JSON.stringify(s));
  delete c.ext.story;
  return c;
};

describe('story data', () => {
  it('has unique beat ids, known speakers, and short lines', () => {
    const ids = BEATS.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    const rivals = new Set(RIVALS.map((r) => r.id));
    for (const b of BEATS) {
      expect(b.lines.length).toBeGreaterThan(0);
      for (const l of b.lines) {
        expect(['velvet', 'narrator', 'you'].includes(l.who) || rivals.has(l.who)).toBe(true);
        expect(l.text.length).toBeLessThanOrEqual(110);
      }
      if (b.venue) expect(VENUES.some((v) => v.id === b.venue)).toBe(true);
    }
    for (const c of CHAPTERS) {
      expect(c.beats[0].side).toBeFalsy();
      expect(VENUES.some((v) => v.id === c.venue)).toBe(true);
    }
  });

  it('every beat trigger is reachable from saved facts alone', () => {
    for (const b of BEATS) {
      const s = fresh();
      s.onboarding.tutorial = 'pending';
      if (b.when.k !== 'start') expect(met(s, b.when), b.id).toBe(false);
      meet(s, b.when);
      expect(met(s, b.when), b.id).toBe(true);
    }
    // and a save with everything done plays every beat
    const s = maxed();
    s.ext.story = blank();
    expect(pendingBeats(s).map((b) => b.id)).toEqual(BEATS.map((b) => b.id));
  });

  it('every venue in the ladder has a scene', () => {
    for (const v of VENUES) expect(BEATS.some((b) => b.when.k === 'venue' && b.when.id === v.id) || v.id === 'neighborhood', v.id).toBe(true);
  });
});

describe('beats fire in order and once', () => {
  it('a full climb shows each beat exactly once, chapters opening first', () => {
    const s = fresh();
    s.ext.story = blank();
    const shown: string[] = [];
    const play = () => {
      for (let guard = 0; guard < 50; guard++) {
        const sc = nextScene(s);
        if (!sc) return;
        expect(sc.kind).toBe('beats');
        expect(sc.beats.length).toBeLessThanOrEqual(4);
        for (const b of sc.beats) expect(chapterOf(b.id)).toBe(sc.chapter);
        markSeen(s, sc.beats.map((b) => b.id));
        shown.push(...sc.beats.map((b) => b.id));
      }
    };
    play();
    expect(shown).toEqual(['prologue']);
    // climb the ladder venue by venue, beating every rival and winning every cup on the way
    for (const v of [...VENUES].sort((a, b) => a.xp - b.xp)) {
      s.xp = Math.max(s.xp, v.xp);
      play();
      for (const r of v.rivals) {
        s.rivalWins[r] = 1;
        s.stats.wins++;
        play();
      }
      if (v.cup) {
        s.cupsWon.push(v.cup);
        play();
      }
    }
    for (const t of TOURS) s.tours[t.id] = [2, 2, 2];
    // V10: the level-30 side beat needs the top of the level curve, past the last venue gate
    s.xp = Math.max(s.xp, LEVELS[LEVELS.length - 1]);
    s.ranked.placement = 5;
    s.ranked.tiers = TIERS.map((t) => t.id);
    play();
    expect(new Set(shown).size).toBe(shown.length);
    expect([...shown].sort()).toEqual(BEATS.map((b) => b.id).sort());
    // a chapter's opening beat comes before anything else in it
    for (const c of CHAPTERS) {
      const first = shown.indexOf(c.beats[0].id);
      for (const b of c.beats) expect(shown.indexOf(b.id)).toBeGreaterThanOrEqual(first);
    }
    expect(pendingBeats(s)).toEqual([]);
    expect(chapterProgress(s).every((v) => v.state === 'done')).toBe(true);
    expect(currentChapter(s).id).toBe('beyond-the-final'); // V12 chapter 12 follows Encore
  });

  it('nothing plays while the tutorial is pending', () => {
    const s = newSave(T0);
    s.ext.story = blank();
    expect(pendingBeats(s)).toEqual([]);
    expect(nextScene(s)).toBeNull();
  });

  it('Results holds arrival beats back for the room itself', () => {
    const s = fresh();
    s.ext.story = blank();
    markSeen(s, ['prologue']);
    s.xp = 100; // Maple Rec opens
    expect(nextScene(s, { arrivals: false })).toBeNull();
    expect(nextScene(s)!.beats[0].id).toBe('arrive-maple-rec');
  });

  it('replay only shows seen beats and records nothing', () => {
    const s = fresh();
    s.ext.story = blank();
    expect(replayScene(s, 'last-call')).toBeNull();
    markSeen(s, ['prologue']);
    const before = JSON.stringify(s);
    const r = replayScene(s, 'last-call')!;
    expect(r.beats.map((b) => b.id)).toEqual(['prologue']);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('nextObjective', () => {
  const check = (s: SaveData) => {
    const o = nextObjective(s);
    expect(validAct(o.act), `${o.act} (${o.label})`).toBe(true);
    expect(o.label.length).toBeGreaterThan(3);
    return o;
  };
  it('fresh, mid and veteran saves all get a valid action', () => {
    const pending = newSave(T0);
    expect(check(pending).act).toBe('tutorial-replay');
    const f = fresh();
    f.ext.story = blank();
    expect(check(f).act).toBe('st-play');
    markSeen(f, ['prologue']);
    expect(check(f).act).toMatch(/^career-rival:/);

    const mid = fresh();
    mid.xp = 1000;
    mid.stats.racks = 20;
    mid.stats.wins = 12;
    for (const r of ['mia', 'jay', 'jo', 'noor', 'dex']) mid.rivalWins[r] = 1;
    ensureStory(mid);
    expect(check(mid).act).toBe('st-play'); // the recap first
    clearRecap(mid);
    check(mid);

    const vet = maxed();
    ensureStory(vet);
    clearRecap(vet);
    check(vet);

    const live = fresh();
    live.live = { mode: 'career', rivalId: 'mia', venueId: 'neighborhood' } as SaveData['live'];
    expect(check(live).act).toBe('resume');
  });

  it('every step of a climb points somewhere playable', () => {
    const s = fresh();
    s.ext.story = blank();
    for (const v of [...VENUES].sort((a, b) => a.xp - b.xp)) {
      s.xp = Math.max(s.xp, v.xp);
      for (const r of v.rivals) {
        const o = check(s);
        if (o.act === 'st-play') markSeen(s, nextScene(s)!.beats.map((b) => b.id));
        s.rivalWins[r] = 1;
        s.stats.wins++;
        check(s);
      }
      if (v.cup) s.cupsWon.push(v.cup);
      let o = check(s);
      while (o.act === 'st-play') {
        markSeen(s, nextScene(s)!.beats.map((b) => b.id));
        o = check(s);
      }
    }
  });

  it('asks for XP with the venue named when the next room is closed', () => {
    const s = fresh();
    s.ext.story = blank();
    s.rivalWins = { mia: 1, jay: 1 };
    s.stats.wins = 2;
    s.xp = 40;
    while (nextScene(s)) markSeen(s, nextScene(s)!.beats.map((b) => b.id));
    const o = nextObjective(s);
    expect(o.label).toContain('Maple Rec');
    expect(validAct(o.act)).toBe(true);
  });
});

describe('ext.story state', () => {
  it('rejects junk and filters unknown beats', () => {
    for (const junk of [null, 1, 'x', [], {}, { v: 2, seen: [], recap: false }, { v: 1, seen: 'a', recap: false }, { v: 1, seen: [], recap: 'no' }]) expect(readState(junk)).toBeNull();
    const st = readState({ v: 1, seen: ['prologue', 'prologue', 'nope', 7, null], recap: true, caught: 1e9 })!;
    expect(st.seen).toEqual(['prologue']);
    expect(st.caught).toBe(BEATS.length);
    // junk is replaced on ensure, and survives a save repair round trip when valid
    const s = fresh();
    s.ext.story = { garbage: true };
    ensureStory(s);
    expect(readState(s.ext.story)).not.toBeNull();
    markSeen(s, ['prologue']);
    const back = repair(JSON.parse(JSON.stringify(s)), T0).save;
    expect(stateOf(back).seen).toEqual(['prologue']);
  });

  it('never changes coins, XP, items or anything outside ext.story', () => {
    const s = maxed();
    s.coins = 1234;
    const before = strip(s);
    ensureStory(s);
    pendingBeats(s);
    nextObjective(s);
    chapterProgress(s);
    markSeen(s, BEATS.map((b) => b.id));
    clearRecap(s);
    nextScene(s);
    replayScene(s, 'the-gilded');
    expect(strip(s)).toEqual(before);
    expect(JSON.stringify(s.ext.story).length).toBeLessThan(64_000);
  });

  it('migrating a veteran save catches up silently and offers a single recap', () => {
    const s = maxed();
    delete s.ext.story;
    const st = initState(s);
    expect(st.seen.length).toBe(BEATS.length);
    expect(st.recap).toBe(true);
    expect(st.caught).toBe(BEATS.length);
    ensureStory(s);
    const sc = nextScene(s)!;
    expect(sc.kind).toBe('recap');
    expect(sc.lines.length).toBeLessThanOrEqual(6);
    clearRecap(s);
    expect(nextScene(s)).toBeNull();

    // a mid-career save: caught up to where it is, new beats still arrive afterwards
    const m = fresh();
    m.xp = 450;
    m.stats.racks = 10;
    m.rivalWins = { mia: 1, jay: 1 };
    m.stats.wins = 2;
    ensureStory(m);
    expect(stateOf(m).recap).toBe(true);
    clearRecap(m);
    expect(nextScene(m)).toBeNull();
    m.rivalWins.dex = 1;
    expect(nextScene(m)!.beats.map((b) => b.id)).toEqual(['beat-dex']);

    // a brand-new player gets the prologue, not a recap
    const n = fresh();
    ensureStory(n);
    expect(stateOf(n).recap).toBe(false);
    expect(nextScene(n)!.beats[0].id).toBe('prologue');
  });
});

// ---------------------------------------------------------------- V26 (ONB-3): scenes never cover Results
import { autoPlayDelay } from '../src/features/story';
describe('V26 story timing', () => {
  it('no scene auto-plays on the Results screen; it waits for the next Home visit', () => {
    expect(autoPlayDelay('results', false)).toBeNull();
    expect(autoPlayDelay('results', true)).toBeNull();
    expect(autoPlayDelay('match', false)).toBeNull();
    expect(autoPlayDelay('home', false)).toBeGreaterThan(0);
    expect(autoPlayDelay('home', true)).toBeLessThan(autoPlayDelay('home', false)!);
  });
  it('after the tutorial folds the prologue into its done sheet, the first win vs Mia is one short scene', () => {
    const s = newSave(1);
    s.onboarding.tutorial = 'done';
    ensureStory(s);
    markSeen(s, ['prologue']);
    s.stats.wins = 1;
    s.stats.racks = 1;
    s.rivalWins = { ...s.rivalWins, mia: 1 };
    const sc = nextScene(s)!;
    expect(sc).toBeTruthy();
    expect(sc.beats.map((b) => b.id)).toEqual(['first-win', 'beat-mia']);
    expect(sc.lines.length).toBe(2);
  });
});
