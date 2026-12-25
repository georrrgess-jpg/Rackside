import { ladderSheet } from '../src/features/ranked-v12';
import { describe, it, expect } from 'vitest';
import { newSave, SaveData, LiveMatch, repair, SAVE_VERSION } from '../src/game/save';
import { settleRack } from '../src/game/economy';
import { newRack, RackResult } from '../src/core/match';
import { RATING, RANKS, TIERS, expected, updateRating, ratingForOdds, tierOf, nextTier, rankInfo, rankById, rankOrder, divisionMin, kFactor, rate, stakes, rankFloor, streakOf, MILESTONES, difficultyLabel, pairingCue } from '../src/game/rating';
import { PROFILES, pickOpponent, profile, targetOdds } from '../src/game/ranked';
import { item } from '../src/game/data';
import { ensurePending, pendingOk, rankedUnlocked, revealPending, ranksHidden, revealSheet, rankChip, rankEmblem, __ranked } from '../src/features/ranked';
import type { PluginHost } from '../src/ui/plugins';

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
/** a ladder that has finished placement and seen the reveal */
function placedSave(rating: number): SaveData {
  const s = veteran();
  s.ranked.rating = rating;
  s.ranked.peak = rating;
  s.ranked.placement = 5;
  s.ranked.games = 5;
  s.ranked.placedId = 'x';
  s.ext['rk-reveal'] = 'x';
  s.ranked.tiers = RANKS.filter((r) => r.min <= rating).map((r) => r.id);
  for (const r of RANKS) if (r.min <= rating) for (const it of r.rewards) if (!it.startsWith('trophy-') && !s.owned.includes(it)) s.owned.push(it);
  return s;
}
const host = (s: SaveData) => ({ data: s }) as unknown as PluginHost;

describe('rating service', () => {
  it('uses the logistic expected score and K × (actual − expected)', () => {
    expect(expected(800, 800)).toBeCloseTo(0.5);
    expect(expected(1000, 800)).toBeCloseTo(0.7597, 3);
    expect(updateRating(800, 800, 1, 48).delta).toBe(24);
    expect(updateRating(800, 800, 0, 24).rating).toBe(788);
  });
  it('never drops below the 450 floor', () => {
    expect(updateRating(460, 460, 0, 48).rating).toBe(450);
    expect(updateRating(450, 450, 0, 24).rating).toBe(450);
    expect(rate(450, 600, false, 3, ['L', 'L', 'L']).rating).toBe(450);
  });
  it('finds the opponent rating for target odds', () => {
    expect(expected(800, ratingForOdds(800, 0.58))).toBeCloseTo(0.58, 6);
  });
  it('K decays smoothly with games played toward a settled value', () => {
    let last = Infinity;
    for (let g = 0; g <= 120; g++) {
      const k = kFactor(g, [], true).k;
      expect(k).toBeLessThan(last);
      expect(k).toBeGreaterThan(RATING.kBase);
      last = k;
    }
    expect(kFactor(0, [], true).k).toBeCloseTo(RATING.kBase + RATING.kBoost, 6);
    expect(kFactor(200, [], true).k).toBeCloseTo(RATING.kBase, 1);
    // a new player moves several times faster than a settled one
    expect(kFactor(0, [], true).k / kFactor(80, [], true).k).toBeGreaterThan(3);
  });
  it('a win or loss streak adds a bounded momentum boost, only to a result that continues it', () => {
    expect(streakOf(['W', 'W', 'L', 'L', 'L'], false)).toBe(3);
    expect(streakOf(['W', 'W', 'L', 'C'], false)).toBe(2);
    expect(streakOf(['L', 'W', 'W'], false)).toBe(0);
    const base = kFactor(30, [], true).base;
    expect(kFactor(30, ['W'], true).boost).toBe(1);
    expect(kFactor(30, ['W', 'W'], true).boost).toBeCloseTo(1 + RATING.streakStep, 9);
    expect(kFactor(30, ['W', 'W', 'W'], true).k).toBeGreaterThan(kFactor(30, ['W', 'W'], true).k);
    expect(kFactor(30, ['W', 'W', 'W', 'W', 'W', 'W', 'W', 'W'], true).boost).toBeCloseTo(1 + RATING.streakCap, 9);
    expect(kFactor(30, ['W', 'W', 'W'], true).base).toBeCloseTo(base, 9);
    // a result that breaks the streak gets no boost
    expect(kFactor(30, ['W', 'W', 'W'], false).boost).toBe(1);
    // bounded for any inputs
    for (let g = 0; g < 200; g += 7) expect(kFactor(g, Array(12).fill('L'), false).k).toBeLessThanOrEqual((RATING.kBase + RATING.kBoost * Math.exp(-g / RATING.kTau)) * (1 + RATING.streakCap) + 1e-9);
  });
  it('V18: a losing run adds no momentum at all (it earns a cushion instead); a winning run still does', () => {
    const L = Array(8).fill('L');
    const W = Array(8).fill('W');
    expect(kFactor(30, ['L', 'L'], false).boost).toBe(1);
    expect(kFactor(30, L, false).boost).toBe(1);
    expect(kFactor(30, L, false).k).toBeCloseTo(kFactor(30, [], false).k, 9);
    expect(kFactor(30, W, true).boost).toBeCloseTo(1 + RATING.streakCap, 9);
  });
  it('V13.1 / V18: rated wins after placement carry the climb bonus; placement and losses do not', () => {
    // placement: plain Elo step
    const p = rate(800, 800, true, 2, []);
    expect(p.k).toBeCloseTo(kFactor(2, [], true).k, 9);
    // after placement: wins are scaled, losses are not
    const w = rate(900, 900, true, 40, ['L']);
    const l = rate(900, 900, false, 40, ['W']);
    expect(w.k).toBeCloseTo(kFactor(40, ['L'], true).k * RATING.climb, 9);
    expect(l.k).toBeCloseTo(kFactor(40, ['W'], false).k, 9);
    // whole points round, so compare the step sizes: an even win is worth a little more than an even loss costs
    expect(w.delta).toBeGreaterThanOrEqual(Math.abs(l.delta));
    expect(w.k / l.k).toBeGreaterThan(1);
    // V18: the bonus is x1.2 (it was x1.06) at a mid rating, and it fades out toward the top of the ladder
    expect(RATING.climb).toBe(1.2);
    expect(w.k / l.k).toBeCloseTo(1.2, 6);
  });
  it('is deterministic and settles whole points', () => {
    const a = rate(900, 1000, true, 7, ['L', 'W', 'W']);
    const b = rate(900, 1000, true, 7, ['L', 'W', 'W']);
    expect(a).toEqual(b);
    expect(Number.isInteger(a.rating)).toBe(true);
    const st = stakes(900, 1000, 7, ['L', 'W', 'W']);
    expect(st.win).toBe(a.delta);
    expect(st.lose).toBeLessThan(0);
    expect(st.win).toBeGreaterThan(Math.abs(st.lose));
  });
  it('maps difficulty labels', () => {
    expect(difficultyLabel(0.5).label).toBe('Even match');
    expect(difficultyLabel(0.6).label).toBe('Slight edge');
    expect(difficultyLabel(0.25).label).toBe('Very tough');
  });
});

describe('ranks and divisions', () => {
  it('has five ranks whose bands tile the rating range', () => {
    expect(RANKS.map((r) => r.id)).toEqual(['chalk', 'hustler', 'shark', 'phantom', 'legend']);
    expect(TIERS).toBe(RANKS);
    for (let i = 0; i < RANKS.length - 1; i++) expect(RANKS[i].max).toBe(RANKS[i + 1].min);
    expect(RANKS[0].min).toBe(RATING.floor);
    expect(RANKS.at(-1)!.max).toBeNull();
  });
  it('every rank is reachable with the calibrated opponents, and the top sits above the best of them', () => {
    const best = Math.max(...PROFILES.map((p) => p.rating));
    const worst = Math.min(...PROFILES.map((p) => p.rating));
    expect(RANKS.at(-1)!.min).toBeGreaterThan(best);
    expect(RANKS.at(-1)!.min - best).toBeLessThan(100);
    expect(worst).toBeGreaterThanOrEqual(RATING.floor);
    // each non-top rank spans opponents (so beating them is what moves you through it)
    for (const r of RANKS.slice(0, -1)) expect(PROFILES.filter((p) => p.rating >= r.min && p.rating < r.max!).length).toBeGreaterThanOrEqual(3);
    // a new player's start (800) lands inside a divided rank
    expect(rankInfo(RATING.start).div).not.toBe(0);
  });
  it('maps ratings to ranks and keeps the older helpers working', () => {
    expect(tierOf(450).id).toBe('chalk');
    expect(tierOf(649).id).toBe('chalk');
    expect(tierOf(650).id).toBe('hustler');
    expect(tierOf(1199).id).toBe('phantom');
    expect(tierOf(1200).id).toBe('legend');
    expect(tierOf(4000).id).toBe('legend');
    expect(nextTier(849)!.id).toBe('shark');
    expect(nextTier(1600)).toBeNull();
  });
  it('each divided rank has three divisions III, II, I in order', () => {
    for (const r of RANKS.slice(0, -1)) {
      const w = r.max! - r.min;
      expect(rankInfo(r.min).div).toBe(3);
      expect(rankInfo(r.min).label).toBe(`${r.name} III`);
      expect(rankInfo(divisionMin(r, 2)).label).toBe(`${r.name} II`);
      expect(rankInfo(divisionMin(r, 1)).label).toBe(`${r.name} I`);
      expect(rankInfo(r.max! - 1).label).toBe(`${r.name} I`);
      expect(divisionMin(r, 2) - r.min).toBeGreaterThan(w / 3 - 1);
      expect(divisionMin(r, 1)).toBeGreaterThan(divisionMin(r, 2));
    }
  });
  it('reports progress and what comes next', () => {
    const a = rankInfo(850);
    expect(a.label).toBe('Shark III');
    expect(a.pct).toBe(0);
    expect(a.next).toEqual({ label: 'Shark II', isRank: false });
    expect(a.toNext).toBe(divisionMin(rankById('shark'), 2) - 850);
    const b = rankInfo(1049);
    expect(b.label).toBe('Shark I');
    expect(b.next).toEqual({ label: 'Phantom III', isRank: true });
    expect(b.toNext).toBe(1);
    expect(b.pct).toBeGreaterThan(90);
    const top = rankInfo(1337);
    expect(top).toMatchObject({ label: 'Legend', div: 0, toNext: null, next: null, pct: 100 });
    expect(rankInfo(1120).pct).toBeGreaterThan(0);
  });
  it('orders ladder steps', () => {
    expect(rankOrder(449)).toBe(0);
    expect(rankOrder(1200)).toBeGreaterThan(rankOrder(1199));
    expect(rankOrder(divisionMin(RANKS[1], 2))).toBeGreaterThan(rankOrder(RANKS[1].min));
  });
  it('maps the old ids onto the new ranks', () => {
    expect(rankById('bronze').id).toBe('chalk');
    expect(rankById('gold').id).toBe('shark');
    expect(rankById('diamond').id).toBe('phantom');
    expect(rankById('master').id).toBe('legend');
    expect(rankById('nope').id).toBe('chalk');
  });
  it('every first-promotion reward exists, and every earlier reward is still reachable', () => {
    const all = RANKS.flatMap((r) => r.rewards);
    for (const id of all) if (!id.startsWith('trophy-')) expect(item(id), id).toBeTruthy();
    for (const old of ['emblem-bronze', 'frame-brushed-silver', 'cue-gold-standard', 'trim-midnight-alloy', 'cue-diamond-inlay', 'emblem-master-crest', 'trophy-ranked-master']) expect(all).toContain(old);
    expect(new Set(all).size).toBe(all.length);
  });
  it('renders an emblem for every rank and the mystery crest, with unique gradient ids', () => {
    const marks = [...RANKS.map((r) => rankEmblem(r.id, 64)), rankEmblem('?', 64, { label: '' })];
    for (const m of marks) expect(m).toMatch(/^<svg[\s\S]*<\/svg>$/);
    const ids = marks.flatMap((m) => [...m.matchAll(/id="(rk\d+[a-z])"/g)].map((x) => x[1]));
    expect(new Set(ids).size).toBe(ids.length);
    expect(rankEmblem('gold', 40)).toContain('Shark rank emblem');
    expect(rankEmblem('?', 40, { label: '' })).toContain('aria-hidden');
    expect(Math.max(...marks.map((m) => m.length))).toBeLessThan(6000);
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
  it('placement targets even odds, then a small edge, then 52%', () => {
    for (let g = 0; g < RATING.placementRacks; g++) expect(targetOdds(g)).toBe(0.5);
    expect(targetOdds(5)).toBeGreaterThan(0.5);
    expect(targetOdds(40)).toBe(0.52);
  });
  it('picks within the band of the target odds rating when it has profiles', () => {
    for (const rating of [700, 800, 950, 1100, 1250]) {
      for (const games of [0, 3, 30]) {
        for (let seed = 1; seed < 30; seed++) {
          const o = pickOpponent(rating, games, [], seed);
          const target = ratingForOdds(rating, targetOdds(games));
          if (!o.outOfBand) expect(Math.abs(o.profile.rating - target)).toBeLessThanOrEqual(games < RATING.placementRacks ? 95 : 120);
        }
      }
    }
  });
  it('placement racks sit near 50% against the provisional rating', () => {
    for (const rating of [600, 800, 1000]) for (let seed = 1; seed < 30; seed++) expect(Math.abs(pickOpponent(rating, 1, [], seed).expected - 0.5)).toBeLessThan(0.15);
  });
  it('is deterministic for a seed and rotates away from recent rivals', () => {
    const a = pickOpponent(800, 0, [], 77);
    const b = pickOpponent(800, 0, [], 77);
    expect(a.profile.id).toBe(b.profile.id);
    const c = pickOpponent(800, 0, [a.profile.rival], 77);
    const band = PROFILES.filter((p) => Math.abs(p.rating - ratingForOdds(800, targetOdds(0))) <= 95);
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
    const back = repair(JSON.parse(JSON.stringify(s))).save;
    expect(back.ranked.pending).toEqual(p);
    expect(ensurePending(back, 999999)).toEqual(p);
  });
});

describe('ranked settlement', () => {
  it('unlocks after the first eligible rack', () => {
    expect(rankedUnlocked(newSave())).toBe(false);
    expect(rankedUnlocked(veteran())).toBe(true);
  });
  it('settles with the dynamic step: games played and recent form', () => {
    let s = veteran();
    for (let i = 0; i < 8; i++) {
      const before = s.ranked.rating;
      const form = s.ranked.history.map((h) => h.r);
      const games = s.ranked.games;
      const s0 = s;
      const opp = ensurePending(s, 5000 + i).oppRating;
      const won = i % 3 !== 0;
      const r = play(s, won);
      s = r.s;
      // V18: after placement a loss is cushioned and stopped at the highest rank held
      const want = rate(before, opp, won, games, form, { floor: games >= RATING.placementRacks ? rankFloor(s0.ranked.tiers) : 0 });
      // V12: after placement a promotion shield may stop one loss at the division floor (never during placement)
      const held = r.r.summary.ranked!.v12?.shield === 'held';
      expect(held && i < RATING.placementRacks).toBe(false);
      const wantRating = held ? rankInfo(before).from : want.rating;
      expect(s.ranked.rating).toBe(wantRating);
      expect(r.r.summary.ranked!.delta).toBe(wantRating - before);
      expect(r.r.summary.ranked!.k).toBeCloseTo(want.k, 0);
    }
    expect(s.ranked.placement).toBe(5);
    expect(s.ranked.games).toBe(8);
  });
  it('placement ends after five racks and records the placing rack', () => {
    let s = veteran();
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      ids.push(ensurePending(s, 4000 + i).matchId);
      expect(s.ranked.placedId).toBe('');
      ({ s } = play(s, i % 2 === 0));
    }
    expect(s.ranked.placement).toBe(5);
    expect(s.ranked.placedId).toBe(ids[4]);
    expect(ensurePending(s, 7).placement).toBe(false);
  });
  it('credits every rank up to the placed rank once, at the end of placement', () => {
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
    const want = RANKS.filter((t) => t.min <= s.ranked.rating).map((t) => t.id);
    expect(s.ranked.tiers).toEqual(want);
    expect(k.promoted).toEqual(want);
    for (const t of RANKS.filter((t) => t.min <= s.ranked.rating)) for (const it of t.rewards) if (!it.startsWith('trophy-')) expect(s.owned).toContain(it);
    expect(s.ranked.peak).toBe(s.ranked.rating);
  });
  it('first promotion rewards once; a drop and re-promotion credits nothing again', () => {
    let s = placedSave(645);
    s.ranked.steps = 100;
    s.ranked.stepRewards = MILESTONES.map((m) => m.steps);
    s.owned = s.owned.filter((x) => x !== 'frame-brushed-silver');
    let guard = 0;
    while (s.ranked.rating < 650 && guard++ < 10) ({ s } = play(s, true));
    expect(s.ranked.tiers).toContain('hustler');
    expect(s.owned.filter((x) => x === 'frame-brushed-silver').length).toBe(1);
    const peak = s.ranked.peak;
    guard = 0;
    // V18.1: ranks can be lost again (no rank floors), so a long losing run drops the rating out of the rank
    while (guard++ < 12) ({ s } = play(s, false));
    expect(s.ranked.rating).toBeLessThan(650);
    // the rewards and peak stay, and nothing is paid again on the way back
    expect(s.owned).toContain('frame-brushed-silver');
    expect(s.ranked.peak).toBe(peak);
    const before = s.owned.length;
    guard = 0;
    let promo: string[] = [];
    while (s.ranked.rating < 650 && guard++ < 12) {
      const r = play(s, true);
      s = r.s;
      promo = promo.concat(r.r.summary.ranked!.promoted);
    }
    expect(promo).not.toContain('hustler');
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
    expect(b.save.ranked.games).toBe(a.save.ranked.games);
    expect(b.save.coins).toBe(a.save.coins);
  });
  it('a confirmed concession is a rated loss with zero Milestone progress and no coins', () => {
    const { s: s2, r } = play(veteran(), false, { reason: 'conceded', selfInflicted: true });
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
    const { s: s2, r } = play(veteran(), true);
    expect([r.summary.coins, r.summary.xp]).toEqual([125, 60]);
    expect(Object.keys(s2.rivalWins).length).toBe(0);
  });
  it('keeps the last 20 results and the loss streak, and never rates below the floor', () => {
    let s = veteran();
    for (let i = 0; i < 40; i++) ({ s } = play(s, false));
    expect(s.ranked.history.length).toBe(20);
    expect(s.ranked.lossStreak).toBe(40);
    expect(s.ranked.rating).toBeGreaterThanOrEqual(RATING.floor);
    ({ s } = play(s, true));
    expect(s.ranked.lossStreak).toBe(0);
  });
});

describe('placement stays hidden, then the rank is revealed once', () => {
  function placing(n: number, rating = 937): SaveData {
    const s = veteran();
    s.ranked.rating = rating;
    s.ranked.peak = rating;
    for (let i = 0; i < n; i++) {
      ensurePending(s, 100 + i);
      s.ranked.placement++;
      s.ranked.games++;
      s.ranked.history.push({ id: `m${i}`, opp: PROFILES[i].id, oppRating: 641 + i, before: rating - 17, after: rating, r: i % 2 ? 'L' : 'W', at: i });
      s.ranked.pending = null;
    }
    s.ranked.rating = rating;
    return s;
  }
  const forbidden = (raw: string, rating: number, opp: number) => {
    // blob: URLs carry a random UUID that can contain the rating's digits by chance
    const html = raw.replace(/blob:[^"' )]+/g, 'blob:');
    expect(html).not.toMatch(new RegExp(`(?<![\\d.])${rating}(?![\\d.])`));
    expect(html).not.toMatch(new RegExp(`(?<![\\d.])${opp}(?![\\d.])`));
    expect(html).not.toMatch(/\d+\s*%\s*win/i);
    expect(html).not.toMatch(/win chance/i);
    expect(html).not.toMatch(/Rated \d/);
    expect(html).not.toMatch(/(?<!Milestones )\b\d+ → \d+/);
    expect(html).not.toMatch(/(Chalk|Hustler|Shark|Phantom|Legend) (I|II|III)\b/);
  };
  it('the Ranked screen never shows the rating, opponent rating, odds or deltas during placement', () => {
    for (const n of [0, 1, 3, 4]) {
      const s = placing(n);
      expect(ranksHidden(s)).toBe(true);
      const p = ensurePending(s, 555);
      expect(p.placement).toBe(true);
      const html = __ranked.rankedScreen(host(s));
      forbidden(html, s.ranked.rating, p.oppRating);
      expect(html).toContain('Placement');
      expect(html).toContain('Unranked');
      expect(html).toContain('rk-svg');
      expect(html).toMatch(/Even match|Slight edge|Tough match|Favourable|Very tough/);
      expect(html).toContain(`Placement rack ${n + 1} of 5`);
      expect(html).not.toContain('rk-delta');
    }
  });
  it('the Home chip and tile show progress only', () => {
    const s = placing(2);
    const chip = rankChip(s);
    expect(chip.hidden).toBe(true);
    expect(chip.label).toBe('Unranked');
    expect(chip.sub).toBe('Placement 2/5');
    forbidden(chip.emblem + chip.label + chip.sub, 937, 641);
  });
  it('the placement result card hides rating, opponent rating and before → after', () => {
    let s = veteran();
    s.ranked.rating = 937;
    s.ranked.peak = 937;
    const opp = ensurePending(s, 77).oppRating;
    const r = play(s, true);
    s = r.s;
    const k = r.r.summary.ranked!;
    expect(k.placement).toBe(true);
    expect(k.placed).toBe(false);
    const html = __ranked.rankedResult(s, r.r.summary);
    forbidden(html, 937, opp);
    expect(html).not.toContain(String(k.after));
    expect(html).toContain('Rack 1 of 5');
    expect(html).not.toContain('rk-delta');
    expect(html).toContain('Rank reveal after 4 more racks');
  });
  it('after the fifth rack the rank is held back until the reveal has been seen', () => {
    let s = veteran();
    let last: ReturnType<typeof play> | null = null;
    for (let i = 0; i < 5; i++) {
      last = play(s, i !== 1);
      s = last.s;
    }
    const k = last!.r.summary.ranked!;
    expect(k.placed).toBe(true);
    expect(s.ranked.placedId).toBe(k.matchId);
    expect(revealPending(s)).toBe(true);
    expect(ranksHidden(s)).toBe(true);
    const rating = s.ranked.rating;
    // nothing numeric leaks before the reveal: results card, ranked screen, home chip
    const card = __ranked.rankedResult(s, last!.r.summary);
    expect(card).not.toMatch(new RegExp(`(?<![\\d.])${rating}(?![\\d.])`));
    expect(card).toContain('Reveal my rank');
    expect(__ranked.rankedScreen(host(s))).not.toMatch(new RegExp(`(?<![\\d.])${rating}(?![\\d.])`));
    expect(rankChip(s).ready).toBe(true);
    expect(rankChip(s).label).toBe('Rank ready');
    // the reveal sheet is the first place the numbers appear
    const sheet = revealSheet(s, false);
    expect(sheet).toContain(`>${rating}<`);
    expect(sheet).toContain(rankInfo(rating).rank.name);
    expect(sheet).toContain('data-sheet="rk-reveal"');
    expect(sheet).not.toContain('still');
    expect(revealSheet(s, true)).toContain('still');
    // rewards listed up to the placed rank
    for (const r of RANKS.filter((r) => r.min <= rating)) for (const id of r.rewards) if (!id.startsWith('trophy-')) expect(sheet).toContain(item(id)!.name);
  });
  it('a reload mid-flow keeps the reveal pending until it is dismissed, then never again', () => {
    let s = veteran();
    for (let i = 0; i < 5; i++) ({ s } = play(s, true));
    const id = s.ranked.placedId;
    let back = repair(JSON.parse(JSON.stringify(s))).save;
    expect(back.ranked.placedId).toBe(id);
    expect(revealPending(back)).toBe(true);
    expect(ranksHidden(back)).toBe(true);
    // dismissing stores the shown-state in ext; it survives a reload
    back.ext['rk-reveal'] = id;
    back = repair(JSON.parse(JSON.stringify(back))).save;
    expect(revealPending(back)).toBe(false);
    expect(ranksHidden(back)).toBe(false);
    const html = __ranked.rankedScreen(host(back));
    expect(html).toContain(`>${back.ranked.rating}<`);
    // V26: the ladder (with your rung marked) lives in the View ladder sheet
    expect(html).toContain('data-act="rk-ladder"');
    expect(ladderSheet(back, false)).toContain('aria-current="step"');
    expect(html).toMatch(/to (Hustler|Shark|Phantom|Legend)/);
    const card = __ranked.rankedResult(back, back.lastResult!);
    expect(card).toContain('Placed');
    expect(card).not.toMatch(/(?<!Milestones )\b\d+ → \d+/);
  });
  it('ladders placed before the reveal existed are never hidden', () => {
    const s = veteran();
    s.ranked.placement = 5;
    s.ranked.games = 9;
    s.ranked.rating = 1010;
    expect(s.ranked.placedId).toBe('');
    expect(ranksHidden(s)).toBe(false);
    expect(revealPending(s)).toBe(false);
  });
  it('established screen shows rank, division, progress, stakes and odds', () => {
    const s = placedSave(953);
    const p = ensurePending(s, 3);
    const html = __ranked.rankedScreen(host(s));
    expect(html).toContain('Shark');
    expect(html).toContain('>953<');
    expect(html).toContain(`Rated ${p.oppRating}`);
    expect(html).toMatch(/\d+% win chance/);
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('View ladder');
    expect((ladderSheet(s, false).match(/<li class="rk-rung/g) ?? []).length).toBe(RANKS.length);
    expect(html).toContain('sticky-cta');
    expect(html).toContain('Play ranked rack');
  });
  it('the top rank shows the raw rating', () => {
    const s = placedSave(1264);
    ensurePending(s, 3);
    const html = __ranked.rankedScreen(host(s));
    expect(html).toContain('>1264<');
    expect(html).toContain('Top rank');
    expect(rankChip(s).label).toBe('Legend');
  });
  it('the cast intro cue is qualitative during placement', () => {
    expect(pairingCue(800, 790, true).sub).toBe('Ranked · placement');
    expect(pairingCue(800, 790, false).sub).toBe('Ranked · rated 790');
    expect(pairingCue(800, 790, true).label).toBe('Even match');
  });
  it('a rank promotion shows a bigger result card than a division promotion', () => {
    const s = placedSave(1040);
    ensurePending(s, 9);
    const r = play(s, true);
    const k = { ...r.r.summary.ranked!, before: 1040, after: 1060 };
    const div = { ...r.r.summary, ranked: { ...k, before: 860, after: 1000 } };
    const rank = { ...r.r.summary, ranked: k };
    const a = __ranked.rankedResult(r.s, rank);
    const b = __ranked.rankedResult(r.s, div);
    expect(a).toContain('Rank up');
    expect(a).toContain('promo');
    expect(b).toContain('Division up');
    expect(b).not.toContain('rk-ribbon');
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
    expect(r.save.ranked.placedId).toBe('');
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
  it('old Bronze…Master saves keep rating, peak, history and rewards, mapped onto the new ranks', () => {
    const s = JSON.parse(JSON.stringify(veteran()));
    s.ranked.rating = 1140;
    s.ranked.peak = 1210;
    s.ranked.games = 31;
    s.ranked.placement = 5;
    s.ranked.tiers = ['bronze', 'silver', 'gold', 'platinum'];
    s.ranked.history = [{ id: 'a', opp: 'mia-r1', oppRating: 644, before: 1100, after: 1112, r: 'W', at: 1 }];
    s.owned = [...s.owned, 'emblem-bronze', 'frame-brushed-silver', 'cue-gold-standard', 'trim-midnight-alloy'];
    const r = repair(s).save;
    expect(r.ranked.rating).toBe(1140);
    expect(r.ranked.peak).toBe(1210);
    expect(r.ranked.games).toBe(31);
    expect(r.ranked.history.length).toBe(1);
    expect(r.ranked.tiers).toEqual(['chalk', 'hustler', 'shark', 'phantom']);
    expect(r.ranked.placedId).toBe('');
    for (const id of ['emblem-bronze', 'frame-brushed-silver', 'cue-gold-standard', 'trim-midnight-alloy']) expect(r.owned).toContain(id);
    expect(ranksHidden(r)).toBe(false);
    expect(rankInfo(r.ranked.rating).label).toBe('Phantom II');
    // repairing again changes nothing
    expect(repair(JSON.parse(JSON.stringify(r))).save.ranked.tiers).toEqual(r.ranked.tiers);
  });
  it('maps every old id and drops unknown ones', () => {
    const s = JSON.parse(JSON.stringify(veteran()));
    s.ranked.tiers = ['master', 'diamond', 'bronze', 'bogus', 'bronze', 'chalk'];
    expect(repair(s).save.ranked.tiers).toEqual(['chalk', 'phantom', 'legend']);
  });
  it('rewards of a migrated rank that were never paid arrive once, with the next rated rack', () => {
    // old Platinum paid Midnight Alloy but not Diamond Inlay; the new Phantom rank carries both
    const old = JSON.parse(JSON.stringify(veteran()));
    old.ranked.rating = 1120;
    old.ranked.peak = 1120;
    old.ranked.games = 40;
    old.ranked.placement = 5;
    old.ranked.tiers = ['bronze', 'silver', 'gold', 'platinum'];
    old.owned = [...old.owned, 'emblem-bronze', 'frame-brushed-silver', 'cue-gold-standard', 'trim-midnight-alloy'];
    old.ranked.steps = 100;
    old.ranked.stepRewards = MILESTONES.map((m) => m.steps);
    let s: SaveData = repair(old).save;
    expect(s.owned).not.toContain('cue-diamond-inlay');
    const r1 = play(s, true);
    s = r1.s;
    expect(s.owned).toContain('cue-diamond-inlay');
    expect(s.owned.filter((x) => x === 'cue-diamond-inlay').length).toBe(1);
    expect(s.owned.filter((x) => x === 'trim-midnight-alloy').length).toBe(1);
    const n = s.owned.length;
    ({ s } = play(s, false));
    ({ s } = play(s, true));
    expect(s.owned.length).toBe(n);
  });
  it('an old result summary still renders without hidden-number leaks or crashes', () => {
    const s = placedSave(1010);
    const r = play(s, true);
    const old = { ...r.r.summary, ranked: { ...r.r.summary.ranked!, tierBefore: 'gold', tierAfter: 'gold', promoted: ['gold'], k: undefined } };
    expect(() => __ranked.rankedResult(r.s, old)).not.toThrow();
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
  function simulate(trueSkill: (g: number) => number, games: number, seed: number, flat = false) {
    const rand = rng(seed);
    let rating: number = RATING.start;
    const recent: string[] = [];
    const form: string[] = [];
    let wins = 0;
    const exps: number[] = [];
    const at: number[] = [];
    for (let g = 0; g < games; g++) {
      const o = pickOpponent(rating, g, recent, seed * 1000 + g);
      exps.push(o.expected);
      const won = rand() < expected(trueSkill(g), o.profile.rating);
      if (won) wins++;
      rating = flat ? updateRating(rating, o.profile.rating, won ? 1 : 0, g < RATING.placementRacks ? 48 : 24).rating : rate(rating, o.profile.rating, won, g, form).rating;
      form.push(won ? 'W' : 'L');
      recent.push(o.profile.rival);
      at.push(rating);
    }
    return { rating, at, winRate: wins / games, meanExpected: exps.reduce((a, b) => a + b, 0) / exps.length };
  }
  const avg = (f: (seed: number) => number) => {
    let t = 0;
    for (let i = 1; i <= 24; i++) t += f(i);
    return t / 24;
  };
  it('beginner, intermediate and expert settle near their true strength', () => {
    for (const truth of [600, 900, 1350]) {
      const mean = avg((sd) => simulate(() => truth, 80, sd).rating);
      // V18: the ladder is deliberately generous (climb bonus, comeback cushion): a settled player sits a little above their true strength, never far below
      expect(mean - truth).toBeGreaterThan(-60);
      expect(mean - truth).toBeLessThan(140);
    }
  });
  it('a misplaced player converges faster than with a flat step', () => {
    // V18: the low case (620) is left out: the generous ladder settles it above its true strength, so distance to truth no longer measures speed
    for (const truth of [1100, 1300]) {
      const err = (flat: boolean) => avg((sd) => Math.abs(simulate(() => truth, 24, sd, flat).at[19] - truth));
      expect(err(false)).toBeLessThan(err(true));
    }
  });
  it('an improving player is tracked upward', () => {
    const mean = avg((sd) => simulate((g) => 650 + g * 5, 80, sd).rating);
    expect(mean).toBeGreaterThan(860);
    expect(1045 - mean).toBeLessThan(180);
  });
  it('a settled player is steady: late ratings wobble less than early ones', () => {
    const sd = (xs: number[]) => {
      const m = xs.reduce((a, b) => a + b, 0) / xs.length;
      return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
    };
    const runs = Array.from({ length: 24 }, (_, i) => simulate(() => 900, 90, i + 1).at);
    const early = avg((i) => Math.abs(runs[i - 1][7] - runs[i - 1][8]));
    const late = avg((i) => Math.abs(runs[i - 1][88] - runs[i - 1][89]));
    expect(late).toBeLessThan(early);
    expect(sd(runs.map((r) => r[89]))).toBeLessThan(75);
  });
  it('placement racks are offered near even odds and later racks stay in the 45-66% band', () => {
    const place = avg((sd) => {
      const r = simulate(() => 950, 5, sd);
      return r.meanExpected;
    });
    expect(Math.abs(place - 0.5)).toBeLessThan(0.07);
    const e = avg((sd) => simulate(() => 950, 60, sd).meanExpected);
    expect(e).toBeGreaterThan(0.45);
    expect(e).toBeLessThan(0.66);
  });
  it('a player who keeps losing is never rated below the floor', () => {
    const r = simulate(() => 300, 120, 5);
    expect(Math.min(...r.at)).toBeGreaterThanOrEqual(RATING.floor);
  });
});

describe('V13 Ranked polish', () => {
  it('draws division pips and a shine layer on the emblem, and keeps gradient ids letters-only', () => {
    const e = rankEmblem('gold', 64, { shine: true, pips: 2 });
    expect(e).toContain('rk-shine');
    expect(e.match(/id="([^"]+)"/g)!.every((x) => /^id="[A-Za-z]+"$/.test(x))).toBe(true);
    expect(rankEmblem('legend', 64, { pips: 2 })).not.toMatch(/cartouche|rk-pips/);
    expect(rankEmblem('?', 64, { label: '', pips: 2 })).not.toMatch(/<rect x="-?\d+" y="-?\d+" width="\d+" height="\d+" rx="4.5"/);
  });
  it('promotion sheet: rank-up copy, paid rewards, Continue in its own control, skippable unless motion is reduced', () => {
    const k = { rated: true, placement: false, before: 1040, after: 1061, promoted: ['gold'], v12: { steps: [{ label: 'Rank up', coins: 100, xp: 60, items: [] }], shield: 'gained' } };
    const r = { id: 'x1', ranked: k } as unknown as Parameters<typeof __ranked.promoSheet>[0];
    const html = __ranked.promoSheet(r, false);
    expect(html).toContain('data-sheet="rk-promo"');
    expect(html).toContain('Rank up');
    expect(html).toContain('rk-rv-go');
    expect(html).toContain('data-act="rk-skip"');
    expect(html).not.toMatch(/\bstill\b/);
    const calm = __ranked.promoSheet(r, true);
    expect(calm).toContain('still');
    expect(calm).not.toContain('class="rk-skip"');
  });
  it('the reveal sheet keeps Continue outside the scrolling body and never prints a rating before it is earned', () => {
    const s = veteran();
    for (let i = 0; i < 4; i++) ({ s: Object.assign(s, play(s, true).s) });
    ensurePending(s, 77);
    const hiddenCard = __ranked.rankedScreen(host(s));
    expect(hiddenCard).not.toMatch(/rating<|\b\d{3,4} rating/);
    expect(hiddenCard).toContain('data-act="rk-play"');
  });
  it('ranked screen sticky stack is only the Play button', () => {
    const s = placedSave(953);
    ensurePending(s, 78);
    const html = __ranked.rankedScreen(host(s));
    expect((html.match(/sticky-cta/g) ?? []).length).toBe(1);
    expect(html).not.toContain('rk-strip');
  });
});
