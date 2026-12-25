// V20 ranked rewards: rank sets on every step, the Season Cache (once, closed seasons only, clock-safe), no double pay,
// nothing taken back on a derank, and the V20 screens and sheets.
import { ladderSheet } from '../src/features/ranked-v12';
import { describe, it, expect } from 'vitest';
import { newSave, repair, type SaveData, type LiveMatch, type ResultSummary } from '../src/game/save';
import { settleRack } from '../src/game/economy';
import { newRack, type RackResult } from '../src/core/match';
import { ITEMS, item, ECONOMY } from '../src/game/data';
import { RANKS, rankInfo } from '../src/game/rating';
import { profile } from '../src/game/ranked';
import { STEPS, STEP_TOTAL, THEMES } from '../src/game/chapters-v12-ranked';
import { V20_RANKED_ITEMS, V20_SET_ITEMS, V20_SEASON_ITEMS, RANK_SETS, CACHE, CACHE_MIN_RACKS, CACHE_DUP, seasonEmblemId, seasonFrameId } from '../src/game/chapters-v20-ranked';
import { claimCache, cachesDue, cacheFor, cachePreview, seasonHonours, healSetItems, syncSeason, v12BuyBlock, claimableCount, seedFromPeak, type SeasonRec } from '../src/game/v12';
import { ensurePending, __ranked } from '../src/features/ranked';
import { trackSheet, cacheSheet, cacheCard, ladderV12 } from '../src/features/ranked-v12';
import { demoteSheet } from '../src/features/ranked-reveal';
import type { PluginHost } from '../src/ui/plugins';

const NOW = Date.UTC(2026, 11, 15, 12, 0, 0);
const JAN = Date.UTC(2027, 0, 3, 12, 0, 0);
const host = (s: SaveData) => ({ data: s }) as unknown as PluginHost;

let seq = 0;
function live(s: SaveData, won: boolean): LiveMatch {
  const p = ensurePending(s, 4000 + seq++);
  const core = newRack(p.matchId, p.seed, 0, p.breaker);
  core.result = { reason: '8-win', selfInflicted: false, breakAndRun: false, winner: won ? 0 : 1 } as RackResult;
  core.shotNo = 12;
  Object.assign(core.stats, { playerTurnsCompleted: 3, playerLegalStrokes: 6, fouls: 1 });
  return { mode: 'ranked', rivalId: profile(p.profileId)!.rival, venueId: 'neighborhood', cupId: null, pinAtStart: null, core, startedAt: 0, ranked: { matchId: p.matchId, profileId: p.profileId, oppRating: p.oppRating } };
}
function play(s: SaveData, won: boolean, now = NOW) {
  const r = settleRack(s, live(s, won), now);
  return { s: r.save, r, k: r.summary.ranked! };
}
function placed(rating: number, seeded = true): SaveData {
  const s = newSave(NOW);
  s.stats.racks = 3;
  // V26: level baseline already marked, so cache totals measure the cache only (level pay: v26-progress)
  s.ext['v26lv'] = 17;
  Object.assign(s.ranked, { rating, peak: rating, placement: 5, games: 20, placedId: 'x', tiers: RANKS.filter((r) => r.min <= rating).map((r) => r.id) });
  s.ext['rk-reveal'] = 'x';
  if (seeded) seedFromPeak(s.v12, s.ranked, s.owned);
  return s;
}
const closed = (o: Partial<SeasonRec> = {}): SeasonRec => ({ id: '2026-11', pts: 300, racks: 12, wins: 7, claimed: [], bonus: 0, best: 3, peak: 1100, cache: 0, ...o });

describe('V20 rank sets', () => {
  it('adds 16 set pieces and 24 season cosmetics, all earned-only and blocked in the shop', () => {
    expect(V20_SET_ITEMS).toHaveLength(16);
    expect(V20_SEASON_ITEMS).toHaveLength(24);
    for (const it of V20_RANKED_ITEMS) {
      expect(it.price, it.id).toBe(-1);
      expect(ITEMS.filter((x) => x.id === it.id)).toHaveLength(1);
      expect(v12BuyBlock(it.id), it.id).toMatch(/Earned in Ranked/);
    }
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
  });
  it('every rank has a four-piece set (cue, balls, cloth, frame) of real items', () => {
    for (const r of RANKS) {
      const set = RANK_SETS[r.id].items.map((id) => item(id));
      expect(set.every(Boolean), r.id).toBe(true);
      expect(set.map((x) => x!.slot)).toEqual(['cue', 'balls', 'felt', 'frame']);
    }
  });
  it('every division and rank-up pays coins, XP and at least one cosmetic; every set piece rides on exactly one step of its rank', () => {
    for (const st of STEPS) {
      expect(st.coins, st.key).toBeGreaterThan(0);
      expect(st.xp, st.key).toBeGreaterThan(0);
      expect(st.items.length, st.key).toBeGreaterThan(0);
    }
    for (const r of RANKS) for (const id of RANK_SETS[r.id].items) expect(STEPS.filter((x) => x.items.includes(id)).map((x) => x.rank)).toEqual([r.id]);
    // payouts grow up the ladder
    for (let i = 1; i < STEPS.length; i++) if (STEPS[i].div === STEPS[i - 1].div) expect(STEPS[i].coins).toBeGreaterThanOrEqual(STEPS[i - 1].coins);
  });
  it('keeps the economy sane: the whole ladder is about 13 rack wins of coins, a cache at most 900', () => {
    expect(STEP_TOTAL).toEqual({ coins: 1680, xp: 890 });
    expect(STEP_TOTAL.coins).toBeLessThan(15 * ECONOMY.win.coins);
    expect(Math.max(...Object.values(CACHE).map((c) => c.coins)) + CACHE_DUP.emblem + CACHE_DUP.frame).toBeLessThan(10 * ECONOMY.win.coins);
    // a legendary shop cue still costs more than the whole ladder pays
    expect(Math.max(...ITEMS.filter((i) => i.slot === 'cue').map((i) => i.price))).toBeGreaterThan(STEP_TOTAL.coins);
  });
  it('season cosmetics follow the twelve season names', () => {
    THEMES.forEach((t, i) => {
      expect(item(seasonEmblemId(i))!.name).toBe(`${t.name} Laurel`);
      expect(item(seasonFrameId(i))!.name).toBe(`${t.name} Gilt`);
    });
  });
});

describe('V20 ladder pay: once, from the peak, never taken back', () => {
  it('a rank-up pays the new step table and its set pieces once; a derank keeps them and a re-climb pays nothing', () => {
    let s = placed(1040);
    s.ranked.pending = null;
    s.ranked.rating = 1046;
    for (let i = 0; i < 6 && !s.v12.claims.includes('rk:phantom'); i++) s = play(s, true).s;
    expect(s.v12.claims).toContain('rk:phantom');
    for (const id of STEPS.find((x) => x.key === 'rk:phantom')!.items) expect(s.owned).toContain(id);
    const owned = [...s.owned];
    // lose down below the rank
    for (let i = 0; i < 30 && s.ranked.rating >= 1050; i++) s = play(s, false).s;
    expect(s.ranked.rating).toBeLessThan(1050);
    for (const id of owned) expect(s.owned).toContain(id);
    // climb back: the step is never paid again
    const coins0 = s.coins;
    let paid = 0;
    for (let i = 0; i < 30 && s.ranked.rating < 1060; i++) {
      const r = play(s, true);
      paid += r.k.v12!.steps.filter((x) => x.key === 'rk:phantom').length;
      s = r.s;
    }
    expect(paid).toBe(0);
    expect(s.coins).toBeGreaterThan(coins0);
  });
  it('steps paid before V20 add their set pieces on load once, with no coins or XP', () => {
    const s = placed(980, false);
    s.v12.claims = STEPS.filter((x) => x.rating <= 980).map((x) => x.key);
    const before = { coins: s.coins, xp: s.xp };
    const back = repair(JSON.parse(JSON.stringify(s))).save;
    for (const x of STEPS.filter((x) => x.rating <= 980)) for (const id of x.items) expect(back.owned).toContain(id);
    expect(back.owned).not.toContain('v20-balls-phantom-glass');
    expect({ coins: back.coins, xp: back.xp }).toEqual(before);
    expect(healSetItems(back)).toEqual([]);
  });
});

describe('V20 Season Cache', () => {
  it('records the season peak only once placed, including the rating carried into the rack', () => {
    const s = placed(1000);
    s.ranked.pending = null;
    const r = play(s, false);
    expect(r.s.v12.season.peak).toBe(1000);
    const p = newSave(NOW);
    p.stats.racks = 3;
    const q = play(p, true);
    expect(q.s.v12.season.peak).toBe(0);
  });
  it('pays by the peak rank, once, and only for a closed season with enough racks', () => {
    const s = placed(900);
    s.v12.archive = [closed()];
    expect(cachesDue(s, NOW).map((c) => c.id)).toEqual(['2026-11']);
    expect(claimableCount(s, NOW)).toBeGreaterThanOrEqual(1);
    const c0 = s.coins;
    const rw = claimCache(s, '2026-11', NOW);
    expect(rw.cache!.rank).toBe('phantom');
    expect(rw.coins).toBe(CACHE.phantom.coins);
    expect(s.coins - c0).toBe(CACHE.phantom.coins);
    expect(s.owned).toContain(seasonEmblemId(10));
    expect(s.owned).toContain(seasonFrameId(10));
    expect(s.v12.archive[0].cache).toBe(1);
    // a second claim pays nothing
    const c1 = s.coins;
    const again = claimCache(s, '2026-11', NOW);
    expect(again.cache).toBeNull();
    expect(s.coins).toBe(c1);
    expect(cachesDue(s, NOW)).toEqual([]);
    expect(seasonHonours(s)[0].label).toBe('Phantom · Shadow League 2026');
  });
  it('sizes the cache by rank: Chalk is coins only, Hustler adds the emblem, Phantom the frame; duplicates pay coins', () => {
    const s = placed(900);
    expect(cacheFor(s, { id: '2026-03', peak: 600 })).toMatchObject({ rank: 'chalk', coins: CACHE.chalk.coins, items: [] });
    expect(cacheFor(s, { id: '2026-03', peak: 700 })!.items).toEqual([seasonEmblemId(2)]);
    expect(cacheFor(s, { id: '2026-03', peak: 1250 })!.items).toEqual([seasonEmblemId(2), seasonFrameId(2)]);
    s.owned.push(seasonEmblemId(2));
    const d = cacheFor(s, { id: '2026-03', peak: 1250 })!;
    expect(d.items).toEqual([seasonFrameId(2)]);
    expect(d.coins).toBe(CACHE.legend.coins + CACHE_DUP.emblem);
  });
  it('never pays a short season, an unplaced season or the open season', () => {
    const s = placed(900);
    s.v12.archive = [closed({ id: '2026-09', racks: CACHE_MIN_RACKS - 1 }), closed({ id: '2026-10', peak: 0 })];
    expect(cachesDue(s, NOW)).toEqual([]);
    expect(claimCache(s, '2026-09', NOW).cache).toBeNull();
    expect(claimCache(s, '2026-10', NOW).cache).toBeNull();
    s.v12.season.racks = 20;
    s.v12.season.peak = 1300;
    expect(claimCache(s, s.v12.season.id, NOW).cache).toBeNull();
    expect(cachePreview(s, NOW)).toMatchObject({ need: 0, peakLabel: 'Legend' });
  });
  it('is clock safe: winding the clock back neither reopens nor repays a season, and a rollover makes the old one claimable', () => {
    const s = placed(900);
    s.v12.season = { ...s.v12.season, racks: 8, pts: 120, peak: 960 };
    // the month ends
    expect(cachesDue(s, JAN).map((c) => c.id)).toEqual(['2026-12']);
    const rw = claimCache(s, '2026-12', JAN);
    expect(rw.cache!.rank).toBe('shark');
    expect(s.v12.season.id).toBe('2027-01');
    // back to December: the season stays closed and the cache stays opened
    const c = s.coins;
    syncSeason(s.v12, NOW);
    expect(s.v12.season.id).toBe('2027-01');
    expect(claimCache(s, '2026-12', NOW).cache).toBeNull();
    expect(cachesDue(s, NOW)).toEqual([]);
    expect(s.coins).toBe(c);
    // the flag survives a reload
    const back = repair(JSON.parse(JSON.stringify(s)), NOW).save;
    expect(back.v12.archive.find((x) => x.id === '2026-12')!.cache).toBe(1);
  });
  it('repair keeps peak and cache valid', () => {
    const s = placed(900);
    s.v12.archive = [closed({ peak: -5 as number, cache: 7 as number })];
    const back = repair(JSON.parse(JSON.stringify(s)), NOW).save;
    expect(back.v12.archive[0].cache).toBe(0);
    expect(back.v12.archive[0].peak).toBeGreaterThanOrEqual(450);
  });
});

describe('V20 screens and sheets', () => {
  it('the ranked screen has the hero with the next reward, the season cache line, and folded ladder ranks with their sets', () => {
    const s = placed(930);
    s.v12.archive = [closed()];
    ensurePending(s, 3);
    const html = __ranked.rankedScreen(host(s));
    // V26: a compact hero; the next ladder reward and the folded ranks live in the View ladder sheet
    expect(html).toContain('rk26-hero');
    expect(html).toContain('Season Cache');
    expect(html).toContain('Season Cache ready');
    expect(html).toContain('data-act="rk-ladder"');
    const sheet = ladderSheet(s, false);
    expect((sheet.match(/<details/g) ?? []).length).toBe(RANKS.length);
    expect((sheet.match(/<details open/g) ?? []).length).toBe(1);
    expect(sheet).toContain('data-act="rk-track-from-ladder"');
  });
  it('hides every rank number of the cache and track while the rank is hidden', () => {
    const s = newSave(NOW);
    s.stats.racks = 3;
    s.ranked.placement = 5;
    s.ranked.games = 5;
    s.ranked.placedId = 'p';
    s.ranked.rating = 1111;
    s.v12.season.peak = 1111;
    s.v12.archive = [closed({ peak: 1111 })];
    ensurePending(s, 4);
    const html = __ranked.rankedScreen(host(s));
    expect(html).not.toContain('Season Cache ready');
    expect(html).not.toContain('1111');
    expect(trackSheet(s, true)).not.toContain('rk-tk got');
    expect(ladderV12(s, true)).not.toContain(' on"');
  });
  it('the rewards track lists every step and the five cache tiers', () => {
    const s = placed(930);
    const t = trackSheet(s, false);
    expect((t.match(/class="rk-tk[ "]/g) ?? []).length).toBe(STEPS.length);
    expect((t.match(/class="rk-ct[ "]/g) ?? []).length).toBe(RANKS.length);
    expect(t).toContain('rk-tk next');
  });
  it('the cache sheet is closed until claimed, then lists coins, cosmetics and the honour', () => {
    const s = placed(900);
    const c = cacheFor(s, closed())!;
    const shut = cacheSheet(s, c, false, false);
    expect(shut).toContain('rk-cache-claim:2026-11');
    expect(shut).not.toContain('rk-cache-items');
    const open = cacheSheet(s, c, true, true);
    expect(open).toContain('Shadow League Laurel');
    expect(open).toContain('still');
    expect(open).toContain('Phantom · Shadow League 2026');
    expect(cacheCard(s)).toBe('');
  });
  it('the demotion sheet is kind: what stays, how far back, and the cushion', () => {
    const s = placed(838);
    s.ranked.peak = 900;
    s.ranked.lossStreak = 1;
    s.ranked.history = [{ id: 'a', opp: 'mia-r1', oppRating: 850, before: 856, after: 838, r: 'L', at: 1 }];
    const r = { id: 'd1', ranked: { rated: true, placement: false, before: 856, after: 838, promoted: [] } } as unknown as ResultSummary;
    const html = demoteSheet(s, r, false);
    expect(html).toContain('New rank');
    expect(html).toContain(rankInfo(838).label);
    expect(html).toContain('12</b> rating back to Shark III');
    expect(html).toContain('Comeback cushion');
    expect(html).toContain('stay yours');
    expect(html.replace(/<[^>]+>/g, ' ')).not.toMatch(/demot/i);
  });
});
