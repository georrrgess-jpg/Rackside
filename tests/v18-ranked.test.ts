/** V18 Ranked: rank floors, the comeback cushion, the faster climb, easier pairing after losses, the Rough patch card. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { newSave, repair, type SaveData, type LiveMatch } from '../src/game/save';
import { settleRack } from '../src/game/economy';
import { newRack, type RackResult } from '../src/core/match';
import { RATING, RANKS, rate, stakes, cushionOf, climbAt, topEase, rankFloor, rankInfo, expected } from '../src/game/rating';
import { PROFILES, pickOpponent, targetOdds, profile } from '../src/game/ranked';
import { seedFromPeak, POINTS } from '../src/game/v12';
import { ensurePending, __ranked } from '../src/features/ranked';
import type { PluginHost } from '../src/ui/plugins';

const NOW = Date.UTC(2026, 11, 15, 12, 0, 0);
const host = (s: SaveData) => ({ data: s }) as unknown as PluginHost;

let seq = 0;
function liveFor(s: SaveData, result: Partial<RackResult> & { winner: 0 | 1 }): LiveMatch {
  const p = ensurePending(s, 4000 + seq++);
  const core = newRack(p.matchId, p.seed, 0, p.breaker);
  core.result = { reason: '8-win', selfInflicted: false, breakAndRun: false, ...result };
  core.shotNo = 12;
  Object.assign(core.stats, { playerTurnsCompleted: 3, playerLegalStrokes: 6, fouls: 1 });
  return { mode: 'ranked', rivalId: profile(p.profileId)!.rival, venueId: 'neighborhood', cupId: null, pinAtStart: null, core, startedAt: 0, ranked: { matchId: p.matchId, profileId: p.profileId, oppRating: p.oppRating } };
}
type Kind = 'win' | 'loss' | 'concede';
function play(s: SaveData, kind: Kind) {
  const live = liveFor(s, kind === 'win' ? { winner: 0 } : kind === 'concede' ? { winner: 1, reason: 'conceded' } : { winner: 1 });
  const r = settleRack(s, live, NOW);
  return { s: r.save, r, k: r.summary.ranked!, live };
}
/** a placed ladder (reveal seen) with every rank up to `rating` held; `games` rated racks so far */
function placed(rating: number, games = 40): SaveData {
  const s = newSave(NOW);
  s.stats.racks = 3;
  Object.assign(s.ranked, { rating, peak: rating, placement: 5, games, placedId: 'x', tiers: RANKS.filter((r) => r.min <= rating).map((r) => r.id) });
  s.ranked.history = Array.from({ length: 6 }, (_, i) => ({ id: `h${i}`, opp: PROFILES[0].id, oppRating: 700, before: rating, after: rating, r: i % 2 ? ('W' as const) : ('L' as const), at: 0 }));
  s.ranked.lossStreak = 0;
  s.ext['rk-reveal'] = 'x';
  for (const r of RANKS) if (r.min <= rating) for (const it of r.rewards) if (!it.startsWith('trophy-') && !s.owned.includes(it)) s.owned.push(it);
  seedFromPeak(s.v12, s.ranked, s.owned);
  return s;
}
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

// V18.1 ships with rank floors off (ranks can be lost); this file keeps the floor machinery honest with the switch on
beforeAll(() => { (RATING as { rankFloors: boolean }).rankFloors = true; });
afterAll(() => { (RATING as { rankFloors: boolean }).rankFloors = false; });

describe('V18 rank floors', () => {
  it('rankFloor is the first rating of the highest rank held', () => {
    expect(rankFloor([])).toBe(0);
    expect(rankFloor(['chalk', 'hustler'])).toBe(650);
    expect(rankFloor(['chalk', 'hustler', 'shark'])).toBe(850);
    expect(rankFloor(['legend', 'chalk'])).toBe(1200);
    // pre-ladder ids are mapped before they reach here; an unknown id holds nothing
    expect(rankFloor(['gold'])).toBe(0);
  });
  it('a loss is clamped at the floor: it costs 0 at the floor, and only the part above it when close', () => {
    const atFloor = rate(850, 900, false, 40, ['W'], { floor: 850 });
    expect(atFloor.rating).toBe(850);
    expect(atFloor.delta).toBe(0);
    expect(atFloor.floorHeld).toBe(true);
    const near = rate(856, 900, false, 40, ['W'], { floor: 850 });
    expect(near.rating).toBe(850);
    expect(near.delta).toBe(-6);
    expect(near.floorHeld).toBe(true);
    const clear = rate(900, 900, false, 40, ['W'], { floor: 850 });
    expect(clear.floorHeld).toBe(false);
    expect(clear.rating).toBeGreaterThan(850);
    // a win is never touched by the floor
    expect(rate(850, 900, true, 40, ['L'], { floor: 850 }).delta).toBeGreaterThan(0);
    // the 450 rating floor still holds with no rank floor
    expect(rate(455, 455, false, 40, [], {}).rating).toBeGreaterThanOrEqual(RATING.floor);
  });
  it('settlement says so: a loss at the floor costs nothing and is marked "floor held"', () => {
    const s = placed(850);
    const r = play(s, 'loss');
    expect(r.k.after).toBe(850);
    expect(r.k.delta).toBe(0);
    expect(r.k.floorHeld).toBe(true);
    expect(r.k.floor).toBe(850);
    // the Milestone step and the season points still pay as before
    expect(r.k.stepsAfter).toBe(r.k.stepsBefore + 1);
    expect(r.k.v12!.gained).toBeGreaterThanOrEqual(POINTS.loss);
    // the promotion shield was not spent by the floor
    expect(r.s.v12.shield).toBe(s.v12.shield);
  });
  it('the rating never falls below the highest rank held, across 200 random losing runs', () => {
    const rand = rng(18);
    for (let run = 0; run < 200; run++) {
      const start = 460 + Math.floor(rand() * 820);
      let s = placed(start, 20 + Math.floor(rand() * 40));
      const floor = rankFloor(s.ranked.tiers);
      const len = 3 + Math.floor(rand() * 14);
      for (let i = 0; i < len; i++) {
        s.ranked.pending = null;
        const r = play(s, rand() < 0.15 ? 'concede' : 'loss');
        s = r.s;
        expect(s.ranked.rating).toBeGreaterThanOrEqual(Math.max(floor, RATING.floor));
        expect(rankInfo(s.ranked.rating).rank.min).toBeGreaterThanOrEqual(rankInfo(floor || 450).rank.min);
        // never a rank lost
        expect(s.ranked.tiers.length).toBeGreaterThanOrEqual(RANKS.filter((t) => t.min <= start).length);
      }
    }
  });
  it('placement racks are untouched: no floor, no cushion, no climb bonus', () => {
    const s = newSave(NOW);
    s.stats.racks = 3;
    for (let i = 0; i < 5; i++) {
      s.ranked.pending = null;
      const g = s.ranked.games;
      const form = s.ranked.history.map((h) => h.r);
      const opp = ensurePending(s, 700 + i).oppRating;
      const before = s.ranked.rating;
      const win = i % 2 === 0;
      const r = play(s, win ? 'win' : 'loss');
      const plain = rate(before, opp, win, g, form, {});
      expect(r.k.after).toBe(plain.rating);
      expect(r.k.cushion).toBeUndefined();
      expect(r.k.floorHeld).toBeUndefined();
      expect(cushionOf(g, form).mult).toBe(1);
      expect(plain.k).toBeCloseTo(RATING.kBase + RATING.kBoost * Math.exp(-g / RATING.kTau), 6);
      Object.assign(s, r.s);
    }
  });
  it('the old-ladder restore: a veteran below a rank they hold is lifted to its floor once, deterministically', () => {
    const base = placed(900);
    const old = JSON.parse(JSON.stringify(base));
    old.ranked.rating = 610;
    old.ranked.peak = 920;
    const a = repair(old, NOW).save;
    expect(a.ranked.rating).toBe(850);
    expect(a.ext['rk-restore']).toEqual({ from: 610, to: 850, seen: 0 });
    // idempotent: loading the repaired save again changes nothing
    const b = repair(JSON.parse(JSON.stringify(a)), NOW).save;
    expect(b.ranked).toEqual(a.ranked);
    expect(b.ext['rk-restore']).toEqual(a.ext['rk-restore']);
    // a dismissed note stays dismissed
    a.ext['rk-restore'] = { from: 610, to: 850, seen: 1 };
    expect(repair(JSON.parse(JSON.stringify(a)), NOW).save.ext['rk-restore']).toEqual({ from: 610, to: 850, seen: 1 });
    // no restore for a save already at or above its floor, or still placing
    const fine = repair(JSON.parse(JSON.stringify(base)), NOW).save;
    expect(fine.ranked.rating).toBe(900);
    expect(fine.ext['rk-restore']).toBeUndefined();
    const placing = JSON.parse(JSON.stringify(base));
    placing.ranked.placement = 3;
    placing.ranked.rating = 600;
    expect(repair(placing, NOW).save.ranked.rating).toBe(600);
  });
  it('the restored player then plays on from the floor with the same rules (no payment twice)', () => {
    const old = JSON.parse(JSON.stringify(placed(900)));
    old.ranked.rating = 610;
    const s = repair(old, NOW).save;
    const owned = s.owned.length;
    const r = play(s, 'loss');
    expect(r.k.before).toBe(850);
    expect(r.k.after).toBe(850);
    expect(r.k.promoted).toEqual([]);
    expect(r.s.owned.length).toBe(owned);
  });
});

describe('V18 comeback cushion', () => {
  it('shrinks the loss: x0.85, x0.70, x0.50 and then x0.30 for the 4th loss and beyond', () => {
    expect(RATING.cushion).toEqual([0.85, 0.7, 0.5, 0.3]);
    const L = (n: number) => Array(n).fill('L');
    expect([0, 1, 2, 3, 4, 9].map((n) => cushionOf(40, ['W', ...L(n)]).mult)).toEqual([0.85, 0.7, 0.5, 0.3, 0.3, 0.3]);
    expect(cushionOf(40, ['W', ...L(2)]).n).toBe(3);
    // the same opponent: each loss in a run costs the share of the plain loss
    const plain = rate(900, 900, false, 40, ['W'], {}).k * expected(900, 900);
    [0.85, 0.7, 0.5, 0.3].forEach((m, i) => {
      const r = rate(900, 900, false, 40, ['W', ...L(i)], {});
      expect(r.cushion).toBe(m);
      expect(Math.abs(r.delta)).toBe(Math.round(plain * m));
      expect(Math.abs(r.raw)).toBe(Math.round(plain));
    });
  });
  it('a win resets the run; placement racks never count toward it', () => {
    expect(cushionOf(40, ['L', 'L', 'L', 'W']).mult).toBe(0.85);
    expect(cushionOf(5, ['L', 'L', 'L', 'L', 'L']).mult).toBe(0.85);
    expect(cushionOf(6, ['L', 'L', 'L', 'L', 'L', 'L']).n).toBe(2);
    expect(cushionOf(3, ['L', 'L', 'L']).mult).toBe(1);
  });
  it('a concession counts toward the run but gets no cushion', () => {
    expect(cushionOf(40, ['W', 'L', 'L'], true).mult).toBe(1);
    expect(cushionOf(40, ['W', 'C', 'C']).n).toBe(3);
    const c = rate(900, 900, false, 40, ['W', 'L', 'L'], { conceded: true });
    const l = rate(900, 900, false, 40, ['W', 'L', 'L'], {});
    expect(c.cushion).toBe(1);
    expect(Math.abs(c.delta)).toBeGreaterThan(Math.abs(l.delta));
    expect(c.delta).toBe(c.raw);
    // through settlement: the conceded rack is a rated loss with the full cost, and the result carries no cushion line
    const s = placed(1000);
    s.ranked.history = ['W', 'L', 'L'].map((r, i) => ({ id: `q${i}`, opp: PROFILES[0].id, oppRating: 900, before: 1000, after: 1000, r: r as 'W' | 'L', at: 0 }));
    s.ranked.lossStreak = 2;
    const r = play(s, 'concede');
    expect(r.k.cushion).toBeUndefined();
    expect(r.k.delta).toBeLessThan(0);
    expect(r.k.rated).toBe(true);
  });
  it('fades toward the top of the ladder, together with the climb bonus and the step', () => {
    expect(topEase(1000)).toBe(0);
    expect(topEase(1125)).toBeCloseTo(0.5, 9);
    expect(topEase(1300)).toBe(1);
    expect(climbAt(900)).toBeCloseTo(1.2, 9);
    expect(climbAt(1200)).toBe(1);
    expect(rate(1250, 1100, false, 40, ['W'], {}).cushion).toBeGreaterThan(rate(900, 900, false, 40, ['W'], {}).cushion);
  });
  it('a long losing run is cheap and never costs a rank: 5 losses at most ~45 points, 10 at most ~75', () => {
    for (const start of [700, 900, 1000, 1100, 1250]) {
      let s = placed(start);
      const floor = rankFloor(s.ranked.tiers);
      const drops: number[] = [];
      for (let i = 0; i < 10; i++) {
        s.ranked.pending = null;
        s = play(s, 'loss').s;
        drops.push(start - s.ranked.rating);
      }
      expect(drops[4]).toBeLessThanOrEqual(45);
      expect(drops[9]).toBeLessThanOrEqual(75);
      expect(s.ranked.rating).toBeGreaterThanOrEqual(floor);
      expect(rankInfo(s.ranked.rating).index).toBe(rankInfo(start).index);
    }
  });
  it('the stakes card shows what a loss really costs, cushion and floor included, and matches settlement', () => {
    for (const [rating, form] of [
      [1000, ['W']],
      [1000, ['W', 'L', 'L']],
      [852, ['W', 'L']],
      [850, ['W']],
    ] as [number, string[]][]) {
      const opp = 930;
      const floor = rankFloor(RANKS.filter((r) => r.min <= rating).map((r) => r.id));
      const st = stakes(rating, opp, 40, form, { floor });
      const r = rate(rating, opp, false, 40, form, { floor });
      expect(st.lose).toBe(r.delta);
      expect(st.cushion).toBe(r.cushion);
      expect(st.raw).toBe(r.raw);
    }
    expect(stakes(850, 930, 40, ['W'], { floor: 850 })).toMatchObject({ lose: 0, floorHeld: true });
    expect(stakes(1000, 930, 40, ['W', 'L', 'L'], { floor: 850 }).lose).toBeGreaterThan(stakes(1000, 930, 40, ['W'], { floor: 850 }).lose);
  });
});

describe('V18 faster climb', () => {
  it('a rated win after placement carries the x1.2 climb bonus, placement and losses do not', () => {
    expect(RATING.climb).toBe(1.2);
    const p = rate(800, 800, true, 2, [], {});
    const w = rate(800, 800, true, 40, ['L'], {});
    const l = rate(800, 800, false, 40, ['W'], {});
    expect(p.k).toBeCloseTo(RATING.kBase + RATING.kBoost * Math.exp(-2 / RATING.kTau), 6);
    expect(w.k / l.k).toBeCloseTo(1.2, 6);
    expect(w.delta).toBeGreaterThan(Math.abs(l.delta));
    // the win-streak momentum is unchanged (+0.2 a step, capped at +0.6)
    expect(rate(800, 800, true, 40, ['W', 'W', 'W'], {}).k / w.k).toBeCloseTo(1.4, 6);
  });
});

describe('V18 matchmaking ease', () => {
  it('placement stays exactly at 50%, whatever the runs', () => {
    for (let g = 0; g < RATING.placementRacks; g++) for (const [l, w] of [[0, 0], [4, 0], [0, 4], [9, 9]]) expect(targetOdds(g, l, w)).toBe(0.5);
  });
  it('keeps the base: 54% for racks 6 to 15 and 52% later', () => {
    expect(targetOdds(5)).toBe(0.54);
    expect(targetOdds(14)).toBe(0.54);
    expect(targetOdds(15)).toBe(0.52);
    expect(targetOdds(80, 1, 2)).toBe(0.52);
  });
  it('eases +4 points per loss from the second in a row, up to +12', () => {
    [[1, 0], [2, 0.04], [3, 0.08], [4, 0.12], [5, 0.12], [12, 0.12]].forEach(([n, add]) => expect(targetOdds(40, n)).toBeCloseTo(0.52 + add, 9));
    expect(targetOdds(10, 3)).toBeCloseTo(0.54 + 0.08, 9);
  });
  it('nudges back down after a win streak of 3 or more, never below 50%', () => {
    expect(targetOdds(40, 0, 2)).toBe(0.52);
    expect(targetOdds(40, 0, 3)).toBeCloseTo(0.5, 9);
    expect(targetOdds(40, 0, 9)).toBeGreaterThanOrEqual(0.5);
    expect(targetOdds(10, 0, 3)).toBeCloseTo(0.52, 9);
    expect(targetOdds(10, 0, 3)).toBeLessThan(targetOdds(10));
    expect(targetOdds(40, 0, 3)).toBeGreaterThanOrEqual(0.5);
  });
  it('a run after placement counts from the first rated rack only', () => {
    expect(targetOdds(6, 5)).toBe(0.54);
    expect(targetOdds(7, 5)).toBeCloseTo(0.54 + 0.04, 9);
  });
  it('pairing eases for real, stays deterministic and keeps rotating styles', () => {
    let easier = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const a = pickOpponent(1000, 30, [], seed, 0);
      const b = pickOpponent(1000, 30, [], seed, 4);
      expect(pickOpponent(1000, 30, [], seed, 4).profile.id).toBe(b.profile.id);
      easier += b.expected - a.expected;
    }
    expect(easier / 80).toBeGreaterThan(0.05);
    const names = new Set<string>();
    for (let seed = 1; seed <= 80; seed++) names.add(pickOpponent(1000, 30, ['kit'], seed, 3).profile.rival);
    expect(names.size).toBeGreaterThan(2);
  });
});

describe('V18 settlement safety', () => {
  it('is deterministic: the same save and result settle to the same rating, result and save', () => {
    const a = placed(1000);
    const b = JSON.parse(JSON.stringify(a)) as SaveData;
    const la = liveFor(a, { winner: 1 });
    const lb = JSON.parse(JSON.stringify(la)) as LiveMatch;
    const ra = settleRack(a, la, NOW);
    const rb = settleRack(b, lb, NOW);
    expect(ra.save.ranked).toEqual(rb.save.ranked);
    expect(ra.summary.ranked).toEqual(rb.summary.ranked);
  });
  it('does not apply twice on a duplicate result id', () => {
    const s = placed(850);
    const live = liveFor(s, { winner: 1 });
    const first = settleRack(s, live, NOW);
    const again = settleRack(first.save, live, NOW);
    expect(again.duplicate).toBe(true);
    expect(again.save.ranked).toEqual(first.save.ranked);
    expect(again.save.ranked.games).toBe(first.save.ranked.games);
    expect(again.summary.ranked!.floorHeld).toBe(first.summary.ranked!.floorHeld);
  });
  it('the promotion shield still works above the floor and is not spent by it', () => {
    let s = placed(912);
    const up = play(s, 'win');
    s = up.s;
    expect(up.k.v12!.shield).toBe('gained');
    const divFloor = rankInfo(up.k.after).from;
    expect(divFloor).toBeGreaterThan(850);
    s.ranked.rating = divFloor + 2;
    s.ranked.pending = null;
    const l = play(s, 'loss');
    expect(l.k.v12!.shield).toBe('held');
    expect(l.k.after).toBe(divFloor);
    expect(l.s.v12.shield).toBe(0);
  });
});

describe('V18 Rough patch, floor marker and notes', () => {
  const run = (s: SaveData, n: number) => {
    for (let i = 0; i < n; i++) {
      s.ranked.pending = null;
      s = play(s, 'loss').s;
    }
    return s;
  };
  it('shows the Rough patch card after three losses in a row, kindly, with the floor and a Practice / Break Lab tap', () => {
    let s = placed(900);
    s = run(s, 2);
    expect(__ranked.rankedScreen(host(s))).not.toContain('Rough patch');
    s = run(s, 1);
    ensurePending(s, 77);
    const html = __ranked.rankedScreen(host(s));
    expect(html).toContain('Rough patch');
    expect(html).toContain("Your rank is safe: you can't drop below Shark III. Losses are now cushioned.");
    expect(html).toContain('data-act="practice"');
    expect(html).toContain('data-act="nav:breaklab"');
    // Play stays available
    expect(html).toContain('data-act="rk-play"');
  });
  it('the Results card carries the same card, and the floor and cushion lines', () => {
    let s = placed(900);
    s = run(s, 2);
    s.ranked.pending = null;
    const r = play(s, 'loss');
    const html = __ranked.rankedResult(r.s, { ...r.r.summary });
    expect(html).toContain('Comeback cushion');
    expect(html).toMatch(/you lost \d+ instead of \d+/);
    // at the floor: "Rank floor held"
    const f = placed(850);
    const fr = play(f, 'loss');
    const fh = __ranked.rankedResult(fr.s, { ...fr.r.summary });
    expect(fh).toContain('Rank floor held');
    expect(fh).toContain('Shark III');
  });
  it('shows the floor marker and "Safe at" on the rank card, and the cushion on the stakes card', () => {
    const s = placed(1000);
    s.ranked.history = ['W', 'L', 'L'].map((r, i) => ({ id: `z${i}`, opp: PROFILES[0].id, oppRating: 900, before: 1000, after: 1000, r: r as 'W' | 'L', at: 0 }));
    s.ranked.lossStreak = 2;
    ensurePending(s, 99);
    const html = __ranked.rankedScreen(host(s));
    expect(html).toContain('Safe at');
    expect(html).toContain('Shark III');
    expect(html).toContain('rk-floor-tick');
    expect(html).toContain('Cushioned');
  });
  it('shows nothing about floors or cushions while placing', () => {
    const s = newSave(NOW);
    s.stats.racks = 3;
    s.ranked.games = 3;
    s.ranked.placement = 3;
    s.ranked.lossStreak = 3;
    ensurePending(s, 5);
    const html = __ranked.rankedScreen(host(s));
    expect(html).not.toContain('Rough patch');
    expect(html).not.toContain('Safe at');
    expect(html).not.toContain('Cushioned');
  });
  it('shows the one-time "Rank restored" note until it is dismissed', () => {
    const old = JSON.parse(JSON.stringify(placed(900)));
    old.ranked.rating = 600;
    const s = repair(old, NOW).save;
    ensurePending(s, 11);
    expect(__ranked.rankedScreen(host(s))).toContain('Rank restored');
    (s.ext['rk-restore'] as { seen: number }).seen = 1;
    expect(__ranked.rankedScreen(host(s))).not.toContain('Rank restored');
  });
});

describe('V18.1 ranks can be lost', () => {
  beforeAll(() => { (RATING as { rankFloors: boolean }).rankFloors = false; });
  afterAll(() => { (RATING as { rankFloors: boolean }).rankFloors = true; });
  it('rankFloor is 0 while the floors are off', () => {
    expect(rankFloor(['chalk', 'hustler', 'shark'])).toBe(0);
  });
  it('a long losing run takes the rating out of the rank, softened by the cushion', () => {
    let s = repair(newSave()).save;
    s.ranked.games = 30; s.ranked.placement = RATING.placementRacks; s.ranked.rating = 860; s.ranked.peak = 860;
    s.ranked.tiers = ['chalk', 'hustler', 'shark']; s.ranked.placedId = 'shark';
    const start = s.ranked.rating;
    for (let i = 0; i < 6; i++) s = play(s, 'loss').s;
    expect(s.ranked.rating).toBeLessThan(850);
    expect(start - s.ranked.rating).toBeLessThanOrEqual(60);
  });
  it('a veteran saved below a rank they hold is not lifted on load', () => {
    const s0 = repair(newSave()).save;
    s0.ranked.games = 30; s0.ranked.placement = RATING.placementRacks; s0.ranked.rating = 700; s0.ranked.peak = 900;
    s0.ranked.tiers = ['chalk', 'hustler', 'shark'];
    const s = repair(JSON.parse(JSON.stringify(s0))).save;
    expect(s.ranked.rating).toBe(700);
    expect(s.ext['rk-restore']).toBeUndefined();
  });
});
