import { describe, it, expect } from 'vitest';
import { newSave, SaveData, LiveMatch, repair, SAVE_VERSION } from '../src/game/save';
import { settleRack } from '../src/game/economy';
import { newRack, RackResult } from '../src/core/match';
import { RATING, expected, updateRating, ratingForOdds, tierOf, nextTier, TIERS, MILESTONES, difficultyLabel } from '../src/game/rating';
import { PROFILES, pickOpponent, profile, targetOdds } from '../src/game/ranked';
import { ensurePending, pendingOk, rankedUnlocked } from '../src/features/ranked';

let seq = 0;
function rankedLive(s: SaveData, result: Partial<RackResult> & { winner: 0 | 1 }, stats: Partial<LiveMatch['core']['stats']> = {}): LiveMatch {
  const p = ensurePending(s, 1000 + seq++);
  const core = newRack(p.matchId, p.seed, 0, p.breaker);
  core.result = { reason: '8-win', selfInflicted: false, breakAndRun: false, ...result };
  core.shotNo = 12;
  Object.assign(core.stats, { playerTurnsCompleted: 3, playerLegalStrokes: 6 }, stats);
  return { mode: 'ranked', rivalId: profile(p.profileId)!.rival, venueId: 'neighborhood', cupId: null, pinAtStart: null, core, startedAt: 0, ranked: { matchId: p.matchId, profileId: p.profileId, oppRating: p.oppRating } };
}
function play(s: SaveData, won: boolean, extra: Partial<RackResult> = {}): { s: SaveData; r: ReturnType<typeof settleRack> } {
  const r = settleRack(s, rankedLive(s, { winner: won ? 0 : 1, ...extra }));
  return { s: r.save, r };
}
function veteran(): SaveData {
  const s = newSave();
  s.stats.racks = 3;
  return s;
}

describe('rating service', () => {
  it('uses the logistic expected score and K × (actual − expected)', () => {
    expect(expected(800, 800)).toBeCloseTo(0.5);
    expect(expected(1000, 800)).toBeCloseTo(0.7597, 3);
    const u = updateRating(800, 800, 1, 48);
    expect(u.delta).toBe(24);
    expect(updateRating(800, 800, 0, 24).rating).toBe(788);
  });
  it('never drops below the 450 floor', () => {
    expect(updateRating(460, 460, 0, 48).rating).toBe(450);
    expect(updateRating(450, 450, 0, 24).rating).toBe(450);
  });
  it('finds the opponent rating for target odds', () => {
    const r = ratingForOdds(800, 0.58);
    expect(expected(800, r)).toBeCloseTo(0.58, 6);
  });
  it('maps tiers and difficulty labels', () => {
    expect(tierOf(450).id).toBe('bronze');
    expect(tierOf(699).id).toBe('bronze');
    expect(tierOf(700).id).toBe('silver');
    expect(tierOf(1520).id).toBe('master');
    expect(nextTier(899)!.id).toBe('gold');
    expect(nextTier(1600)).toBeNull();
    expect(difficultyLabel(0.5).label).toBe('Even match');
    expect(difficultyLabel(0.6).label).toBe('Slight edge');
  });
});

describe('matchmaking', () => {
  it('has a calibrated profile for every roster entry, spanning the ladder', () => {
    expect(PROFILES.length).toBeGreaterThanOrEqual(20);
    const rs = PROFILES.map((p) => p.rating);
    expect(Math.min(...rs)).toBeLessThan(700);
    expect(Math.max(...rs)).toBeGreaterThan(1100);
    for (const p of PROFILES) expect(p.ai.aim).toBeGreaterThan(0);
  });
  it('picks within 120 of the target odds rating when the band has profiles', () => {
    for (const rating of [700, 800, 950, 1100, 1250]) {
      for (let seed = 1; seed < 40; seed++) {
        const o = pickOpponent(rating, 30, [], seed);
        const target = ratingForOdds(rating, targetOdds(30));
        if (!o.outOfBand) expect(Math.abs(o.profile.rating - target)).toBeLessThanOrEqual(120);
      }
    }
  });
  it('is deterministic for a seed and rotates away from recent rivals', () => {
    const a = pickOpponent(800, 0, [], 77);
    const b = pickOpponent(800, 0, [], 77);
    expect(a.profile.id).toBe(b.profile.id);
    const c = pickOpponent(800, 0, [a.profile.rival], 77);
    const band = PROFILES.filter((p) => Math.abs(p.rating - ratingForOdds(800, targetOdds(0))) <= 120);
    if (band.length > 1) expect(c.profile.rival).not.toBe(a.profile.rival);
  });
  it('falls back to the nearest profile out of band and reports true odds', () => {
    const o = pickOpponent(3000, 50, [], 3);
    expect(o.outOfBand).toBe(true);
    expect(o.expected).toBeCloseTo(expected(3000, o.profile.rating), 9);
    expect(o.label).toBe('Favourable');
  });
  it('commits a pairing that is stable across reloads', () => {
    const s = veteran();
    const p = ensurePending(s, 123456);
    const json = JSON.parse(JSON.stringify(s));
    const back = repair(json).save;
    expect(back.ranked.pending).toEqual(p);
    expect(ensurePending(back, 999999)).toEqual(p);
  });
});

describe('ranked settlement', () => {
  it('unlocks after the first eligible rack', () => {
    expect(rankedUnlocked(newSave())).toBe(false);
    expect(rankedUnlocked(veteran())).toBe(true);
  });
  it('places after five racks with K 48, then uses K 24', () => {
    let s = veteran();
    const deltas: number[] = [];
    for (let i = 0; i < 6; i++) {
      const before = s.ranked.rating;
      const opp = ensurePending(s, 5000 + i).oppRating;
      ({ s } = play(s, true));
      const k = i < 5 ? 48 : 24;
      expect(s.ranked.rating - before).toBe(updateRating(before, opp, 1, k).delta);
      deltas.push(s.ranked.rating - before);
    }
    expect(s.ranked.placement).toBe(5);
    expect(s.ranked.games).toBe(6);
  });
  it('credits every tier up to the placed rank once, at the end of placement', () => {
    let s = veteran();
    s.ranked.rating = 1180;
    s.ranked.peak = 1180;
    for (let i = 0; i < 4; i++) {
      ({ s } = play(s, true));
      expect(s.ranked.tiers).toEqual([]);
    }
    const last = play(s, true);
    s = last.s;
    const k = last.r.summary.ranked!;
    expect(k.placed).toBe(true);
    const want = TIERS.filter((t) => t.min <= s.ranked.rating).map((t) => t.id);
    expect(s.ranked.tiers).toEqual(want);
    for (const t of TIERS.filter((t) => t.min <= s.ranked.rating)) for (const it of t.rewards) if (!it.startsWith('trophy-')) expect(s.owned).toContain(it);
    expect(s.ranked.peak).toBe(s.ranked.rating);
  });
  it('first promotion rewards once; a drop and re-promotion credits nothing again', () => {
    let s = veteran();
    s.ranked.placement = 5;
    s.ranked.games = 5;
    s.ranked.tiers = ['bronze'];
    s.owned.push('emblem-bronze');
    s.ranked.rating = 695;
    s.ranked.peak = 695;
    // Milestones already complete, so only tier rewards can change what is owned
    s.ranked.steps = 100;
    s.ranked.stepRewards = MILESTONES.map((m) => m.steps);
    // win into Silver
    let guard = 0;
    while (s.ranked.rating < 700 && guard++ < 10) ({ s } = play(s, true));
    expect(s.ranked.tiers).toContain('silver');
    expect(s.owned.filter((x) => x === 'frame-brushed-silver').length).toBe(1);
    const peak = s.ranked.peak;
    // drop back to Bronze, then return
    guard = 0;
    while (s.ranked.rating >= 700 && guard++ < 10) ({ s } = play(s, false));
    expect(s.ranked.rating).toBeLessThan(700);
    expect(s.owned).toContain('frame-brushed-silver');
    expect(s.ranked.peak).toBe(peak);
    const before = s.owned.length;
    guard = 0;
    let promo: string[] = [];
    while (s.ranked.rating < 700 && guard++ < 10) {
      const r = play(s, true);
      s = r.s;
      promo = promo.concat(r.r.summary.ranked!.promoted);
    }
    expect(promo).not.toContain('silver');
    expect(s.owned.length).toBe(before);
  });
  it('never credits the same result twice', () => {
    const s = veteran();
    const lv = rankedLive(s, { winner: 0 });
    const a = settleRack(s, lv);
    const b = settleRack(a.save, lv);
    expect(b.duplicate).toBe(true);
    expect(b.save.ranked.rating).toBe(a.save.ranked.rating);
    expect(b.save.ranked.steps).toBe(a.save.ranked.steps);
    expect(b.save.coins).toBe(a.save.coins);
  });
  it('a confirmed concession is a rated loss with zero Milestone progress and no coins', () => {
    const s = veteran();
    const { s: s2, r } = play(s, false, { reason: 'conceded', selfInflicted: true });
    expect(s2.ranked.rating).toBeLessThan(800);
    expect(s2.ranked.steps).toBe(0);
    expect(s2.ranked.history.at(-1)!.r).toBe('C');
    expect(r.summary.coins).toBe(0);
    expect(s2.ranked.pending).toBeNull();
  });
  it('Milestones: win +2, eligible loss +1, ineligible early-8 loss +0, rewards at 5/15/35/65', () => {
    let s = veteran();
    ({ s } = play(s, true));
    expect(s.ranked.steps).toBe(2);
    ({ s } = play(s, false));
    expect(s.ranked.steps).toBe(3);
    // early self-inflicted loss before the cutoff is ineligible: rated, but no step
    const lv = rankedLive(s, { winner: 1, reason: 'early-8', selfInflicted: true }, { playerTurnsCompleted: 0, playerLegalStrokes: 0 });
    const r = settleRack(s, lv);
    expect(r.summary.eligible).toBe(false);
    expect(r.save.ranked.steps).toBe(3);
    expect(r.save.ranked.games).toBe(s.ranked.games + 1);
    s = r.save;
    ({ s } = play(s, true));
    expect(s.ranked.steps).toBe(5);
    expect(s.owned).toContain(MILESTONES[0].item);
    expect(s.ranked.stepRewards).toEqual([5]);
  });
  it('pays standard coins and XP and keeps Ranked out of Career rival progress', () => {
    const s = veteran();
    const { s: s2, r } = play(s, true);
    expect([r.summary.coins, r.summary.xp]).toEqual([125, 60]);
    expect(Object.keys(s2.rivalWins).length).toBe(0);
  });
  it('keeps the last 20 results and the loss streak', () => {
    let s = veteran();
    for (let i = 0; i < 24; i++) ({ s } = play(s, false));
    expect(s.ranked.history.length).toBe(20);
    expect(s.ranked.lossStreak).toBe(24);
    ({ s } = play(s, true));
    expect(s.ranked.lossStreak).toBe(0);
  });
});

describe('ranked save migration and recovery', () => {
  it('a v5 save gains a fresh ladder', () => {
    const old = JSON.parse(JSON.stringify(newSave()));
    old.v = 5;
    delete old.ranked;
    const r = repair(old);
    expect(r.save.v).toBe(SAVE_VERSION);
    expect(r.save.ranked.rating).toBe(RATING.start);
    expect(r.save.ranked.pending).toBeNull();
  });
  it('repairs a damaged ladder without losing valid fields', () => {
    const s = JSON.parse(JSON.stringify(veteran()));
    s.ranked.rating = 'x';
    s.ranked.history = [{ bad: true }, { id: 'a', opp: 'mia-r1', oppRating: 700, before: 800, after: 812, r: 'W', at: 1 }];
    s.ranked.steps = 9;
    const r = repair(s).save;
    expect(r.ranked.rating).toBe(RATING.start);
    expect(r.ranked.steps).toBe(9);
    expect(r.ranked.history.length).toBe(1);
  });
  it('flags a pairing whose profile no longer exists', () => {
    const s = veteran();
    const p = ensurePending(s, 42);
    expect(pendingOk(p)).toBe(true);
    expect(pendingOk({ ...p, profileId: 'gone-r99' })).toBe(false);
  });
});

describe('rating convergence (simulated players vs calibrated profiles)', () => {
  function rng(seed: number) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function simulate(trueSkill: (g: number) => number, games: number, seed: number) {
    const rand = rng(seed);
    let rating: number = RATING.start;
    const recent: string[] = [];
    let wins = 0;
    const exps: number[] = [];
    for (let g = 0; g < games; g++) {
      const o = pickOpponent(rating, g, recent, seed * 1000 + g);
      exps.push(o.expected);
      const pTrue = expected(trueSkill(g), o.profile.rating);
      const won = rand() < pTrue;
      if (won) wins++;
      rating = updateRating(rating, o.profile.rating, won ? 1 : 0, g < RATING.placementRacks ? RATING.kPlacement : RATING.kEstablished).rating;
      recent.push(o.profile.rival);
    }
    return { rating, winRate: wins / games, meanExpected: exps.reduce((a, b) => a + b, 0) / exps.length };
  }
  const avg = (f: (seed: number) => number) => {
    let t = 0;
    for (let i = 1; i <= 24; i++) t += f(i);
    return t / 24;
  };
  it('beginner, intermediate and expert settle near their true strength', () => {
    for (const truth of [600, 900, 1350]) {
      const mean = avg((sd) => simulate(() => truth, 80, sd).rating);
      expect(Math.abs(mean - truth)).toBeLessThan(110);
    }
  });
  it('an improving player is tracked upward', () => {
    // true strength climbs 650 → 1045; the rating should follow within a couple of rated racks' lag
    const mean = avg((sd) => simulate((g) => 650 + g * 5, 80, sd).rating);
    expect(mean).toBeGreaterThan(860);
    expect(1045 - mean).toBeLessThan(180);
  });
  it('established players see offered odds near the 50-60% target band', () => {
    const e = avg((sd) => simulate(() => 950, 60, sd).meanExpected);
    expect(e).toBeGreaterThan(0.45);
    expect(e).toBeLessThan(0.66);
  });
});
