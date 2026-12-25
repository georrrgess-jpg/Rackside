/** V12 Ranked: ladder steps, Season Track, streak and Clutch bonuses, shield, migration, clock safety, fairness. */
import { ladderSheet } from '../src/features/ranked-v12';
import { describe, it, expect, beforeEach } from 'vitest';
import { newSave, repair, SAVE_VERSION, type SaveData, type LiveMatch } from '../src/game/save';
import { settleRack, buy } from '../src/game/economy';
import { newRack, type RackResult } from '../src/core/match';
import { ECONOMY, ITEMS, item } from '../src/game/data';
import { RATING, RANKS, rankInfo, rankOrder, ratingForOdds, expected } from '../src/game/rating';
import { PROFILES, pickOpponent, targetOdds, profile } from '../src/game/ranked';
import { V20_EARN } from '../src/game/chapters-v20-ranked';
import { V12_RANKED_ITEMS, V12_EARN, STEPS, STEP_TOTAL, TRACK, POOLS, DUP_COINS, SEASON_MAX, BONUS_COIN_CAP, THEMES } from '../src/game/chapters-v12-ranked';
import {
  newV12, repairV12, seedFromPeak, syncSeason, seasonId, seasonSpan, tierAt, scoreRack, winStreak, shieldClamp, shieldedLoss, stepsDue, paySteps, settleV12, collectSteps,
  claimTier, claimAll, trackReward, seasonView, claimableCount, v12Hooks, v12BuyBlock, ladderRows, POINTS, MAX_ARCHIVE, type RackFacts,
} from '../src/game/v12';
import { ensurePending, ranksHidden, __ranked } from '../src/features/ranked';
import { seasonBanner, trackCard, trackStrip, ladderV12, seasonResult, countdown } from '../src/features/ranked-v12';
import { FINISHES } from '../src/render/balls';
import type { PluginHost } from '../src/ui/plugins';

const NOW = Date.UTC(2026, 11, 15, 12, 0, 0); // 15 December 2026
const DEC = '2026-12';
const host = (s: SaveData) => ({ data: s }) as unknown as PluginHost;
const snap = (s: SaveData) => JSON.stringify({ ...s, live: null, lastResult: null });

let seq = 0;
function rankedLive(s: SaveData, result: Partial<RackResult> & { winner: 0 | 1 }, stats: Record<string, number> = {}): LiveMatch {
  const p = ensurePending(s, 1000 + seq++);
  const core = newRack(p.matchId, p.seed, 0, p.breaker);
  core.result = { reason: '8-win', selfInflicted: false, breakAndRun: false, ...result };
  core.shotNo = 12;
  Object.assign(core.stats, { playerTurnsCompleted: 3, playerLegalStrokes: 6, fouls: 1 }, stats);
  return { mode: 'ranked', rivalId: profile(p.profileId)!.rival, venueId: 'neighborhood', cupId: null, pinAtStart: null, core, startedAt: 0, ranked: { matchId: p.matchId, profileId: p.profileId, oppRating: p.oppRating } };
}
function play(s: SaveData, won: boolean, o: { stats?: Record<string, number>; result?: Partial<RackResult>; now?: number } = {}) {
  const r = settleRack(s, rankedLive(s, { winner: won ? 0 : 1, ...o.result }, o.stats), o.now ?? NOW);
  return { s: r.save, r, k: r.summary.ranked! };
}
const veteran = (): SaveData => {
  const s = newSave(NOW);
  s.stats.racks = 3;
  // V26: a save whose level baseline is already marked, so these totals measure Ranked pay only (level pay: v26-progress)
  s.ext['v26lv'] = 17;
  return s;
};
/** a placed ladder with the reveal seen; `seeded` marks every step inside the peak as already claimed (a migrated or long-running save) */
function placedSave(rating: number, seeded = true): SaveData {
  const s = veteran();
  Object.assign(s.ranked, { rating, peak: rating, placement: 5, games: 5, placedId: 'x', tiers: RANKS.filter((r) => r.min <= rating).map((r) => r.id) });
  s.ext['rk-reveal'] = 'x';
  for (const r of RANKS) if (r.min <= rating) for (const it of r.rewards) if (!it.startsWith('trophy-') && !s.owned.includes(it)) s.owned.push(it);
  if (seeded) seedFromPeak(s.v12, s.ranked, s.owned);
  return s;
}
const facts = (o: Partial<RackFacts> = {}): RackFacts => ({ win: true, scored: true, placement: false, streak: 1, fouls: 1, bestRun: 1, calledBanks: 0, deficit: 0, breakAndRun: false, expected: 0.5, ...o });

beforeEach(() => {
  v12Hooks.mid = undefined;
});

// ---------------------------------------------------------------- catalog
describe('V12 ranked items', () => {
  it('ships fourteen earned-only items with prefixed ids, tiers and a ranked earn route', () => {
    expect(V12_RANKED_ITEMS).toHaveLength(14);
    expect(new Set(V12_RANKED_ITEMS.map((i) => i.id)).size).toBe(14);
    for (const i of V12_RANKED_ITEMS) {
      expect(i.id.startsWith('v12-'), i.id).toBe(true);
      expect(i.price).toBe(-1);
      expect(item(i.id)).toBe(i);
      expect(['rare', 'epic', 'legend']).toContain(i.tier);
      expect(i.earn?.kind).toBe('rank');
      expect(i.earn?.text.length).toBeGreaterThan(5);
      expect(V12_EARN[i.id]).toBe(i.earn!.id);
    }
    const by = (slot: string) => V12_RANKED_ITEMS.filter((i) => i.slot === slot).length;
    expect([by('cue'), by('felt'), by('balls'), by('emblem'), by('frame')]).toEqual([4, 2, 3, 4, 1]);
  });
  it('is only buyable through the ranked routes: the shop gate refuses every one', () => {
    const s = { ...newSave(0), xp: 99_999, coins: 99_999 };
    for (const i of V12_RANKED_ITEMS) {
      const r = buy(s, i.id);
      expect(r.ok, i.id).toBe(false);
      expect(v12BuyBlock(i.id)).toContain('Earned in Ranked');
    }
    expect(v12BuyBlock('cue-house')).toBeNull();
  });
  it('every ladder item is held by exactly one step and every track item by exactly one pool slot', () => {
    const stepItems = STEPS.flatMap((x) => x.items);
    const poolItems = Object.values(POOLS).flat();
    // V20: the steps also carry the 16 new rank-set pieces (their route lives in V20_EARN)
    const earn = { ...V12_EARN, ...V20_EARN };
    expect(new Set([...stepItems, ...poolItems]).size).toBe(14 + 16);
    expect(stepItems.length + poolItems.length).toBe(14 + 16);
    for (const id of stepItems) expect(earn[id]).toMatch(/^(dv:[a-z]+:[12]|rk:[a-z]+)$/);
    for (const id of poolItems) expect(earn[id]).toBe('tr');
    for (const x of STEPS) expect(x.items.every((id) => earn[id] === x.key)).toBe(true);
  });
  it('uses only looks the renderers already draw and keeps every cue look unique', () => {
    const cues = ITEMS.filter((i) => i.slot === 'cue');
    const keys = V12_RANKED_ITEMS.filter((i) => i.slot === 'cue').map((c) => `${c.pattern}|${c.mat}|${c.grip}|${c.shaft ?? 'maple'}|${c.points ?? 0}`);
    for (const k of keys) expect(cues.filter((c) => `${c.pattern ?? 'plain'}|${c.mat}|${c.grip}|${c.shaft ?? 'maple'}|${c.points ?? 0}` === k)).toHaveLength(1);
    for (const c of V12_RANKED_ITEMS.filter((i) => i.slot === 'cue')) expect(c.colors?.butt && c.colors.shaft && c.colors.accent && c.colors.wrap, c.id).toBeTruthy();
    for (const b of V12_RANKED_ITEMS.filter((i) => i.slot === 'balls')) expect(FINISHES[b.pattern!], b.id).toBeTruthy();
    for (const f of V12_RANKED_ITEMS.filter((i) => i.slot === 'felt')) expect(['plain', 'twill', 'herringbone', 'fine', 'wool', 'baize', 'tweed', 'speed']).toContain(f.pattern);
    for (const c of V12_RANKED_ITEMS.filter((i) => i.slot === 'emblem' || i.slot === 'frame')) expect(Object.keys(c.colors!).sort()).toEqual(['a', 'b', 'c']);
  });
  it('keeps felts inside the shipped lightness range and balls and numbers readable', () => {
    const lin = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    const lum = (h: string) => {
      const n = parseInt(h.slice(1), 16);
      return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
    };
    const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    const L = (h: string) => {
      const n = parseInt(h.slice(1), 16);
      const v = [n >> 16, (n >> 8) & 255, n & 255].map((x) => x / 255);
      return (Math.max(...v) + Math.min(...v)) / 2;
    };
    for (const f of V12_RANKED_ITEMS.filter((i) => i.slot === 'felt')) {
      const c = f.colors!.felt;
      expect(L(c), f.id).toBeGreaterThanOrEqual(0.17);
      expect(L(c), f.id).toBeLessThanOrEqual(0.42);
      expect(ratio('#ffffff', c), f.id).toBeGreaterThanOrEqual(4.5);
      expect(ratio('#f5ecd8', c), f.id).toBeGreaterThanOrEqual(3.5);
    }
    for (const b of V12_RANKED_ITEMS.filter((i) => i.slot === 'balls')) {
      const band = b.colors!.band;
      const n = parseInt(band.slice(1), 16);
      expect(Math.min(n >> 16, (n >> 8) & 255, n & 255), b.id).toBeGreaterThanOrEqual(0xd8);
    }
  });
});

// ---------------------------------------------------------------- tables and the per-season maximum
describe('reward tables and the economy', () => {
  it('has 20 increasing tiers with cosmetics at 4, 8, 12, 16 and 20', () => {
    expect(TRACK).toHaveLength(20);
    for (let i = 1; i < TRACK.length; i++) expect(TRACK[i].at).toBeGreaterThan(TRACK[i - 1].at);
    expect(TRACK.filter((t) => t.cosmetic).map((t) => [t.n, t.cosmetic])).toEqual([[4, 'rare'], [8, 'rare'], [12, 'epic'], [16, 'epic'], [20, 'legend']]);
    expect(tierAt(0)).toBe(0);
    expect(tierAt(TRACK[0].at - 1)).toBe(0);
    expect(tierAt(TRACK[0].at)).toBe(1);
    expect(tierAt(1e6)).toBe(20);
  });
  it('keeps the maximum per season modest and documented', () => {
    expect(SEASON_MAX).toEqual({ trackCoins: 905, dupCoins: 380, bonusCoins: BONUS_COIN_CAP, coins: 905 + 380 + 300, xp: 525 });
    expect(STEP_TOTAL).toEqual({ coins: 1680, xp: 890 }); // V20 (was 555 / 335)
    // one season of a very active month (about 120 rated racks, win 125 + loss 75 coins each) dwarfs the track
    expect(SEASON_MAX.coins).toBeLessThan(120 * ECONOMY.loss.coins * 0.2);
    // claiming the whole track as a collector (every cosmetic a duplicate) never exceeds the documented maximum
    const s = newSave(NOW);
    s.owned.push(...Object.values(POOLS).flat());
    s.v12.season.pts = 99_999;
    const rw = claimAll(s, NOW);
    expect(rw.coins).toBe(SEASON_MAX.trackCoins + SEASON_MAX.dupCoins);
    expect(rw.xp).toBe(SEASON_MAX.xp);
    expect(rw.dups).toBe(5);
    expect(rw.items).toEqual([]);
  });
  it('pays cosmetics once and a duplicate as coins, with a stable rotation by month', () => {
    const t4 = TRACK[3];
    const owned = { owned: [] as string[] };
    const a = trackReward(owned, '2026-12', 4);
    expect(a.item).toBeTruthy();
    expect(a.coins).toBe(t4.coins);
    const b = trackReward({ owned: [a.item!] }, '2026-12', 4);
    expect(b).toMatchObject({ item: null, dup: true, coins: t4.coins + DUP_COINS.rare });
    // tiers 4 and 8 hold different items in a season, and the pool rotates the next month
    expect(trackReward(owned, '2026-12', 8).item).not.toBe(a.item);
    expect(trackReward(owned, '2027-01', 4).item).not.toBe(a.item);
    expect(trackReward(owned, '2026-12', 20).item).toBeTruthy();
    expect(trackReward(owned, '2026-12', 5).item).toBeNull();
  });
  it('names twelve seasons', () => {
    expect(THEMES).toHaveLength(12);
    expect(new Set(THEMES.map((t) => t.name)).size).toBe(12);
  });
});

// ---------------------------------------------------------------- scoring: streaks and Clutch
describe('season points, streak and Clutch', () => {
  it('scores a win and a loss and nothing for an unscored rack', () => {
    expect(scoreRack(facts({ fouls: 1 })).pts).toBe(POINTS.win);
    expect(scoreRack(facts({ win: false, streak: 0, fouls: 1 })).pts).toBe(POINTS.loss);
    expect(scoreRack(facts({ scored: false })).pts).toBe(0);
  });
  it('adds the streak ladder 2, 4, 6, 8 and caps it at five wins', () => {
    const at = (n: number) => scoreRack(facts({ streak: n })).parts.find((p) => p.k === 'streak')?.pts ?? 0;
    expect([1, 2, 3, 4, 5, 6, 12].map(at)).toEqual([0, 2, 4, 6, 8, 8, 8]);
    expect(scoreRack(facts({ streak: 3 })).coins).toBe(5);
    expect(scoreRack(facts({ streak: 4 })).coins).toBe(8);
    expect(scoreRack(facts({ streak: 9 })).coins).toBe(12);
    // a loss never carries a streak bonus
    expect(scoreRack(facts({ win: false, streak: 0 })).parts.map((p) => p.k)).toEqual(['loss']);
  });
  it('rewards a Comeback only after a deficit of three balls or more, a run out and an Upset', () => {
    const k = (o: Partial<RackFacts>) => scoreRack(facts(o)).parts.map((p) => p.k);
    expect(k({ deficit: 2 })).not.toContain('comeback');
    expect(k({ deficit: 3 })).toContain('comeback');
    expect(scoreRack(facts({ deficit: 4 })).coins).toBe(10);
    expect(k({ breakAndRun: true, deficit: 5 })).toEqual(expect.arrayContaining(['runout']));
    expect(k({ breakAndRun: true, deficit: 5 })).not.toContain('comeback');
    expect(k({ expected: 0.4 })).toContain('upset');
    expect(k({ expected: 0.41 })).not.toContain('upset');
    // no odds-based bonus while ranks are hidden
    expect(k({ expected: 0.2, placement: true })).not.toContain('upset');
    // a comeback needs a win
    expect(k({ win: false, streak: 0, deficit: 6 })).not.toContain('comeback');
  });
  it('limits quality bonuses to two and bounds one rack', () => {
    const q = scoreRack(facts({ fouls: 0, bestRun: 6, calledBanks: 2 }));
    expect(q.parts.filter((p) => ['clean', 'run', 'bank'].includes(p.k))).toHaveLength(2);
    const best = scoreRack(facts({ streak: 9, deficit: 6, expected: 0.2, fouls: 0, bestRun: 7, calledBanks: 1 }));
    expect(best.pts).toBe(POINTS.win + 8 + POINTS.comeback + POINTS.upset + 2 * POINTS.quality);
    expect(best.pts).toBeLessThanOrEqual(36);
    expect(best.coins).toBeLessThanOrEqual(25);
  });
  it('counts a win streak from the rated history (a concession breaks it)', () => {
    expect(winStreak([])).toBe(0);
    expect(winStreak([{ r: 'L' }, { r: 'W' }, { r: 'W' }])).toBe(2);
    expect(winStreak([{ r: 'W' }, { r: 'C' }])).toBe(0);
  });
  it('builds a streak through real settlements and pays its points and coins', () => {
    let s = placedSave(900);
    const got: number[] = [];
    for (let i = 0; i < 5; i++) {
      const r = play(s, true, { stats: { fouls: 3, bestRun: 1 } });
      s = r.s;
      got.push(r.k.v12!.gained);
      expect(r.k.v12!.streak).toBe(i + 1);
    }
    expect(got).toEqual([12, 14, 16, 18, 20]);
    expect(s.v12.season.pts).toBe(80);
    expect(s.v12.season.best).toBe(5);
    expect(s.v12.best).toBe(5);
    // streak coins 5 + 8 + 12 are in the result total
    expect(s.v12.season.bonus).toBe(5 + 8 + 12);
    const lost = play(s, false);
    expect(lost.k.v12!.streak).toBe(0);
    expect(lost.k.v12!.gained).toBe(POINTS.loss);
  });
  it('pays a Comeback through the rack stats the core now records', () => {
    const s = placedSave(900);
    const r = play(s, true, { stats: { fouls: 2, deficit: 4 } });
    expect(r.k.v12!.tags).toContain('comeback');
    expect(r.k.v12!.parts.some((p) => p.k === 'comeback')).toBe(true);
    expect(r.k.v12!.bonusCoins).toBe(10);
    expect(r.r.summary.coins).toBe(ECONOMY.win.coins + 10 + r.k.v12!.steps.reduce((a, x) => a + x.coins, 0));
  });
  it('caps streak and Clutch coins per season and never negative', () => {
    let s = placedSave(900);
    s.v12.season.bonus = BONUS_COIN_CAP - 4;
    const r = play(s, true, { stats: { fouls: 2, deficit: 5 } });
    expect(r.k.v12!.bonusCoins).toBe(4);
    expect(r.s.v12.season.bonus).toBe(BONUS_COIN_CAP);
    s = r.s;
    expect(play(s, true, { stats: { deficit: 5 } }).k.v12!.bonusCoins).toBe(0);
  });
  it('scores nothing for a concession or an early-8 below the participation cut-off', () => {
    const s = placedSave(900);
    const c = play(s, false, { result: { reason: 'conceded', selfInflicted: true } });
    expect(c.k.v12!.gained).toBe(0);
    expect(c.k.rated).toBe(true);
    const early = play(placedSave(900), false, { result: { reason: 'early-8', selfInflicted: true }, stats: { playerTurnsCompleted: 0, playerLegalStrokes: 0 } });
    expect(early.k.v12!.gained).toBe(0);
  });
});

// ---------------------------------------------------------------- ladder steps: paid once from the saved peak
describe('division-up and rank-up rewards', () => {
  it('defines a step for every division and rank-up with rewards that total the documented amounts', () => {
    expect(STEPS.map((x) => x.key)).toEqual(['dv:chalk:2', 'dv:chalk:1', 'rk:hustler', 'dv:hustler:2', 'dv:hustler:1', 'rk:shark', 'dv:shark:2', 'dv:shark:1', 'rk:phantom', 'dv:phantom:2', 'dv:phantom:1', 'rk:legend']);
    for (let i = 1; i < STEPS.length; i++) expect(STEPS[i].rating).toBeGreaterThan(STEPS[i - 1].rating);
    for (const x of STEPS) {
      const r = rankInfo(x.rating);
      expect(r.rank.id).toBe(x.rank);
      expect(x.div === 0 ? r.div === 3 || r.div === 0 : r.div).toBe(x.div === 0 ? true : x.div);
      expect(rankOrder(x.rating)).toBeGreaterThan(rankOrder(x.rating - 1));
    }
  });
  it('pays a promotion once, even when the rating falls and climbs again', () => {
    let s = placedSave(846);
    const base = { coins: s.coins, xp: s.xp };
    s.ranked.pending = null;
    const up = play(s, true);
    s = up.s;
    expect(up.k.after).toBeGreaterThanOrEqual(850);
    expect(up.k.v12!.steps.map((x) => x.key)).toContain('rk:shark');
    expect(s.v12.claims).toContain('rk:shark');
    expect(s.owned).toContain('v12-balls-shark-fin');
    const stepCoins = up.k.v12!.steps.reduce((a, x) => a + x.coins, 0);
    expect(stepCoins).toBeGreaterThanOrEqual(75);
    expect(up.r.summary.coins).toBe(ECONOMY.win.coins + stepCoins + up.k.v12!.bonusCoins);
    expect(s.coins - base.coins).toBe(up.r.summary.coins);
    // drop below Shark and climb again: nothing more is paid for it
    s.ranked.rating = 830;
    s.ranked.pending = null;
    s.v12.shield = 0;
    const l = play(s, false);
    expect(l.k.after).toBeLessThan(850);
    s = l.s;
    s.ranked.rating = 846;
    s.ranked.pending = null;
    const again = play(s, true);
    expect(again.k.v12!.steps).toEqual([]);
    expect(again.r.summary.coins).toBe(ECONOMY.win.coins + again.k.v12!.bonusCoins);
    expect(again.s.owned.filter((i) => i === 'v12-balls-shark-fin')).toHaveLength(1);
  });
  it('pays every step the peak covers when it jumps more than one division', () => {
    const s = placedSave(660);
    s.v12.claims = s.v12.claims.filter((k) => k === 'dv:chalk:2' || k === 'dv:chalk:1' || k === 'rk:hustler');
    s.ranked.peak = 1210;
    s.ranked.rating = 1210;
    s.ranked.pending = null;
    const r = play(s, true);
    expect(r.k.v12!.steps.map((x) => x.key)).toEqual(['dv:hustler:2', 'dv:hustler:1', 'rk:shark', 'dv:shark:2', 'dv:shark:1', 'rk:phantom', 'dv:phantom:2', 'dv:phantom:1', 'rk:legend']);
    expect(r.s.owned).toEqual(expect.arrayContaining(['v12-balls-shark-fin', 'v12-cue-phantom-lace', 'v12-emblem-peak-seal', 'v12-frame-legend-gilt']));
    expect(r.s.v12.claims).toHaveLength(STEPS.length);
    expect(paySteps(r.s)).toMatchObject({ coins: 0, xp: 0, steps: [] });
  });
  it('never pays the ladder before placement completes, and pays the placing rack at the reveal', () => {
    let s = veteran();
    const wallet = (x: SaveData) => [x.coins, x.xp];
    for (let i = 0; i < 5; i++) {
      const w0 = wallet(s);
      const r = play(s, true);
      s = r.s;
      expect(r.k.v12!.steps).toEqual([]);
      expect(r.k.v12!.shield).toBe('');
      // the rack pays what any win pays, plus streak coins only
      expect(s.coins - w0[0]).toBe(ECONOMY.win.coins + r.k.v12!.bonusCoins);
      expect(s.xp - w0[1]).toBe(ECONOMY.win.xp);
    }
    expect(s.ranked.placement).toBe(5);
    expect(s.v12.claims).toEqual([]);
    expect(stepsDue(s).length).toBeGreaterThan(0);
    // collecting pays exactly what the saved peak earned, once
    const due = stepsDue(s);
    const w = [s.coins, s.xp];
    const rw = collectSteps(s, NOW);
    expect(rw.steps.map((x) => x.key)).toEqual(due.map((x) => x.key));
    expect(s.coins - w[0]).toBe(due.reduce((a, x) => a + x.coins, 0));
    expect(s.xp).toBeGreaterThanOrEqual(w[1] + due.reduce((a, x) => a + x.xp, 0));
    expect(s.v12.claims).toEqual(due.map((x) => x.key));
    expect(collectSteps(s, NOW).steps).toEqual([]);
    expect(stepsDue(s)).toEqual([]);
  });
  it('shows every step in the ladder view as paid, due or next', () => {
    const s = placedSave(870);
    const rows = ladderRows(s);
    expect(rows.filter((x) => x.got).map((x) => x.step.key)).toContain('rk:shark');
    expect(rows.find((x) => x.next)?.step.key).toBe('dv:shark:2'.replace('2', '1') === '' ? '' : rows.find((x) => !x.got && x.step.rating > 870)!.step.key);
    expect(rows.filter((x) => x.due)).toEqual([]);
    const unpaid = placedSave(870, false);
    expect(ladderRows(unpaid).filter((x) => x.due).length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------- seasons: rollover, archive, clock reversal
describe('seasons', () => {
  it('derives the season from the UTC calendar month', () => {
    expect(seasonId(Date.UTC(2026, 11, 31, 23, 59, 59))).toBe('2026-12');
    expect(seasonId(Date.UTC(2027, 0, 1, 0, 0, 0))).toBe('2027-01');
    expect(seasonSpan('2026-02')).toEqual({ start: Date.UTC(2026, 1, 1), end: Date.UTC(2026, 2, 1) });
    expect(seasonSpan('2026-12').end).toBe(Date.UTC(2027, 0, 1));
    expect(countdown(5 * 86_400_000)).toBe('5 days left');
    expect(countdown(5 * 3_600_000 + 7 * 60_000)).toBe('5h 7m left');
    expect(countdown(30_000)).toBe('1m left');
  });
  it('rolls over at the month boundary and archives a season that holds points or claims', () => {
    const v = newV12(NOW);
    v.season.pts = 130;
    v.season.claimed = [1, 2];
    expect(syncSeason(v, Date.UTC(2026, 11, 31, 23, 59, 59))).toBe(false);
    expect(syncSeason(v, Date.UTC(2027, 0, 1, 0, 0, 1))).toBe(true);
    expect(v.season).toMatchObject({ id: '2027-01', pts: 0, claimed: [] });
    expect(v.archive.map((a) => [a.id, a.pts, a.claimed])).toEqual([['2026-12', 130, [1, 2]]]);
    // an untouched season is not archived, and skipped months do not create empty seasons
    expect(syncSeason(v, Date.UTC(2027, 5, 10))).toBe(true);
    expect(v.season.id).toBe('2027-06');
    expect(v.archive.map((a) => a.id)).toEqual(['2026-12']);
    for (let m = 0; m < 20; m++) {
      v.season.pts = 25;
      syncSeason(v, Date.UTC(2027, 6 + m, 2));
    }
    expect(v.archive.length).toBe(MAX_ARCHIVE);
  });
  it('is safe against a clock set backwards: no old season returns and nothing pays twice', () => {
    const s = placedSave(900);
    const jan = Date.UTC(2027, 0, 5);
    const a = play(s, true, { now: jan });
    expect(a.s.v12.season.id).toBe('2027-01');
    expect(a.s.v12.season.pts).toBeGreaterThan(0);
    // the clock goes back to December: the January season keeps counting, December is not reopened
    a.s.ranked.pending = null;
    const b = play(a.s, true, { now: NOW });
    expect(b.s.v12.season.id).toBe('2027-01');
    expect(b.s.v12.season.pts).toBeGreaterThan(a.s.v12.season.pts);
    expect(b.s.v12.clock).toBe(jan);
    expect(b.s.v12.archive.find((x) => x.id === DEC)).toBeUndefined();
    // claiming with a rewound clock cannot reach a season that was never earned either
    b.s.v12.season.pts = 200;
    const first = claimTier(b.s, '2027-01', 3, NOW);
    expect(first.claimed).toEqual(['tr:2027-01:3']);
    expect(claimTier(b.s, '2027-01', 3, NOW).claimed).toEqual([]);
    expect(claimTier(b.s, DEC, 3, NOW).claimed).toEqual([]);
    expect(seasonView(b.s, NOW).id).toBe('2027-01');
    expect(seasonView(b.s, NOW).msLeft).toBeLessThanOrEqual(seasonSpan('2027-01').end - jan);
  });
  it('keeps claimed rewards in the archive and leaves earned tiers claimable once', () => {
    const s = newSave(NOW);
    s.v12.season.pts = 300;
    const first = claimTier(s, DEC, 2, NOW);
    expect(first.claimed).toEqual(['tr:2026-12:2']);
    const feb = Date.UTC(2027, 1, 3);
    syncSeason(s.v12, feb);
    expect(s.v12.season.id).toBe('2027-02');
    expect(s.v12.archive[0]).toMatchObject({ id: DEC, pts: 300, claimed: [2] });
    const v = seasonView(s, feb);
    expect(v.past).toEqual([{ id: DEC, claimable: [1, 3, 4, 5, 6, 7] }]);
    expect(claimableCount(s, feb)).toBe(6);
    // the archived claim stays claimed; unclaimed tiers can still be taken
    expect(claimTier(s, DEC, 2, feb).claimed).toEqual([]);
    expect(claimTier(s, DEC, 5, feb).claimed).toEqual(['tr:2026-12:5']);
    const all = claimAll(s, feb);
    expect(all.claimed).toEqual(['tr:2026-12:1', 'tr:2026-12:3', 'tr:2026-12:4', 'tr:2026-12:6', 'tr:2026-12:7']);
    expect(claimableCount(s, feb)).toBe(0);
    expect(s.v12.archive[0].claimed).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it('shows the season banner, a countdown and the track for a fresh save', () => {
    const s = newSave(NOW);
    const html = seasonBanner(s, seasonView(s, NOW));
    expect(html).toContain(THEMES[11].name);
    expect(html).toContain('days left');
    expect(trackCard(s, seasonView(s, NOW))).toContain('Season Track');
  });
});

// ---------------------------------------------------------------- track claims
describe('Season Track claims', () => {
  it('claims a tier directly, in any order, once', () => {
    const s = newSave(NOW);
    s.v12.season.pts = 1000;
    const w = [s.coins, s.xp];
    const a = claimTier(s, DEC, 9, NOW);
    expect(a.claimed).toEqual(['tr:2026-12:9']);
    expect(a.coins).toBe(TRACK[8].coins);
    expect(s.coins - w[0]).toBe(TRACK[8].coins);
    const b = claimTier(s, DEC, 3, NOW);
    expect(b.claimed).toEqual(['tr:2026-12:3']);
    expect(s.v12.season.claimed).toEqual([3, 9]);
    // a repeat, an unreached tier and nonsense pay nothing
    const before = snap(s);
    for (const n of [9, 3, 15, 21, 0, -1, 2.5, NaN]) expect(claimTier(s, DEC, n as number, NOW).claimed, String(n)).toEqual([]);
    expect(snap(s)).toBe(before);
    expect(claimTier(s, 'junk', 1, NOW).claimed).toEqual([]);
  });
  it('grants the cosmetic of a cosmetic tier and refuses to grant it twice', () => {
    const s = newSave(NOW);
    s.v12.season.pts = 400;
    const want = trackReward(s, DEC, 8);
    const rw = claimTier(s, DEC, 8, NOW);
    expect(rw.items).toEqual([want.item]);
    expect(s.owned).toContain(want.item);
    expect(rw.dups).toBe(0);
    // the same item from another tier or season pays coins instead
    const s2 = newSave(NOW);
    s2.v12.season.pts = 400;
    s2.owned.push(want.item!);
    const dup = claimTier(s2, DEC, 8, NOW);
    expect(dup.items).toEqual([]);
    expect(dup.dups).toBe(1);
    expect(dup.coins).toBe(TRACK[7].coins + DUP_COINS.rare);
    expect(s2.owned.filter((i) => i === want.item)).toHaveLength(1);
  });
  it('claims everything waiting in one commit and settles levels from the XP it paid', () => {
    const s = newSave(NOW);
    s.v12.season.pts = 99_999;
    const w = [s.coins, s.xp];
    const rw = claimAll(s, NOW);
    expect(rw.claimed).toHaveLength(20);
    expect(rw.xp).toBe(SEASON_MAX.xp);
    expect(s.xp - w[1]).toBe(SEASON_MAX.xp);
    expect(s.coins - w[0]).toBeGreaterThanOrEqual(SEASON_MAX.trackCoins);
    expect(rw.items).toHaveLength(5);
    for (const id of rw.items) expect(item(id)).toBeTruthy();
    expect(claimAll(s, NOW).claimed).toEqual([]);
    expect(s.v12.season.claimed).toHaveLength(20);
  });
  it('is atomic: a failure mid-commit leaves the save untouched', () => {
    const s = newSave(NOW);
    s.v12.season.pts = 1000;
    const before = snap(s);
    v12Hooks.mid = () => {
      throw new Error('boom');
    };
    expect(() => claimTier(s, DEC, 4, NOW)).toThrow('boom');
    expect(() => claimAll(s, NOW)).toThrow('boom');
    expect(snap(s)).toBe(before);
    v12Hooks.mid = undefined;
    expect(claimTier(s, DEC, 4, NOW).claimed).toHaveLength(1);
  });
  it('shows the next reward in the focus card and the claim state on every rail node', () => {
    const s = newSave(NOW);
    s.ranked.pending = null;
    expect(trackStrip(s, seasonView(s, NOW))).toContain('pts to go');
    s.v12.season.pts = 130;
    const v = seasonView(s, NOW);
    expect(v.tier).toBe(4);
    expect(v.claimable).toEqual([1, 2, 3, 4]);
    expect(trackStrip(s, v)).toContain('Claim 4');
    const card = trackCard(s, v);
    expect((card.match(/class="rk-n[^"]*ready/g) ?? []).length).toBe(4);
    expect(card).toContain('rk-rail');
    expect(card).toContain('rk-focus');
    s.v12.season.pts = 5000;
    expect(trackStrip(s, seasonView(s, NOW))).toContain('Season Track complete');
  });
});

// ---------------------------------------------------------------- duplicate results
describe('duplicate and replayed results', () => {
  it('settles a rack once: the same result id pays nothing and scores nothing the second time', () => {
    const s = placedSave(900);
    const live = rankedLive(s, { winner: 0 }, { fouls: 0 });
    const first = settleRack(s, live, NOW);
    const second = settleRack(first.save, live, NOW);
    expect(second.duplicate).toBe(true);
    expect(second.save).toBe(first.save);
    expect(first.save.v12.season.pts).toBe(first.summary.ranked!.v12!.ptsAfter);
    expect(second.summary).toBe(first.summary);
    // a later result replaced lastResult and the old rack is replayed: still nothing
    const next = play(first.save, true).s;
    const replay = settleRack(next, live, NOW);
    expect(replay.duplicate).toBe(true);
    expect(replay.summary.coins).toBe(0);
    expect(replay.summary.ranked).toBeUndefined();
    expect(replay.save.v12.season.pts).toBe(next.v12.season.pts);
    expect(replay.save.coins).toBe(next.coins);
  });
  it('also refuses a rack id the season already counted', () => {
    const s = placedSave(900);
    const base = (): Parameters<typeof settleV12>[1] => ({ matchId: 'rk-a', now: NOW, rated: true, paySteps: false, before: 900, after: 915, shieldHeld: false, placement: false, facts: facts() });
    const one = settleV12(s, base());
    expect(one.gained).toBe(POINTS.win);
    const two = settleV12(s, base());
    expect(two.dup).toBe(true);
    expect(two.gained).toBe(0);
    expect(s.v12.season.pts).toBe(POINTS.win);
    expect(s.v12.counted).toEqual(['rk-a']);
    // an unrated restart scores nothing
    expect(settleV12(s, { ...base(), matchId: 'rk-b', rated: false }).gained).toBe(0);
  });
});

// ---------------------------------------------------------------- migration
describe('save version 9 migration', () => {
  const v8 = (patch: Record<string, unknown> = {}) => {
    const old = JSON.parse(JSON.stringify(newSave(5))) as Record<string, unknown>;
    delete old.v12;
    Object.assign(old, { v: 8, coins: 321, xp: 700 }, patch);
    return old;
  };
  it('is version 9 and a fresh save carries an empty namespace', () => {
    expect(SAVE_VERSION).toBe(9);
    const s = newSave(NOW);
    expect(s.v).toBe(9);
    expect(s.v12).toMatchObject({ clock: NOW, claims: [], archive: [], shield: 0, best: 0, log: [], counted: [] });
    expect(s.v12.season).toMatchObject({ id: DEC, pts: 0, claimed: [] });
  });
  it('pays nothing retroactively: coins and XP stay put, steps inside the peak are marked claimed, their cosmetics are added once', () => {
    const rk = { ...newSave(0).ranked, rating: 1100, peak: 1130, games: 40, placement: 5, placedId: 'x', tiers: ['chalk', 'hustler', 'shark', 'phantom'] };
    const r = repair(v8({ ranked: rk, owned: ['cue-house'] }), NOW);
    const s = r.save;
    expect(s.v).toBe(9);
    expect(r.repaired).toBe(true);
    expect([s.coins, s.xp]).toEqual([321, 700]);
    expect(s.v12.claims).toEqual(STEPS.filter((x) => x.rating <= 1130).map((x) => x.key));
    expect(s.v12.claims).toContain('rk:phantom');
    expect(s.v12.claims).not.toContain('dv:phantom:1');
    expect(s.v12.claims).not.toContain('rk:legend');
    expect(s.owned).toEqual(expect.arrayContaining(['v12-emblem-dust-mark', 'v12-felt-pewter-baize', 'v12-balls-shark-fin', 'v12-cue-phantom-lace']));
    expect(s.owned).not.toContain('v12-emblem-peak-seal');
    expect(stepsDue(s)).toEqual([]);
    // and the next rack pays only what is genuinely new
    s.ranked.rating = 1148;
    s.ranked.peak = 1148;
    s.ranked.pending = null;
    const p = play(s, true);
    expect(p.k.v12!.steps.map((x) => x.key)).toEqual(['dv:phantom:1']);
    // loading it again changes nothing
    const again = repair(JSON.parse(JSON.stringify(p.s)), NOW).save;
    expect(again.v12.claims).toEqual(p.s.v12.claims);
    expect(again.owned).toEqual(p.s.owned);
  });
  it('seeds nothing for a ladder that has not finished placement', () => {
    const rk = { ...newSave(0).ranked, rating: 900, peak: 900, games: 3, placement: 3 };
    const s = repair(v8({ ranked: rk }), NOW).save;
    expect(s.v12.claims).toEqual([]);
    expect(s.owned.some((i) => i.startsWith('v12-'))).toBe(false);
    expect(repair(v8(), NOW).save.v12.claims).toEqual([]);
  });
  it('starts the season empty and clean for an established save', () => {
    const s = repair(v8({ stats: { racks: 400, wins: 250, losses: 150, pots: 1, banks: 0, combos: 0, breakAndRuns: 0, goldenBreaks: 0, fouls: 0 } }), NOW).save;
    expect(s.v12.season).toEqual({ id: DEC, pts: 0, racks: 0, wins: 0, claimed: [], bonus: 0, best: 0, peak: 0, cache: 0 });
    expect(s.v12.archive).toEqual([]);
    expect(claimableCount(s, NOW)).toBe(0);
  });
  it('repairs any garbage into a valid namespace and never throws', () => {
    for (const junk of [null, 7, 'x', [], {}, { season: 5, archive: 'a', claims: 9 }, { clock: -5, season: { id: '2026-13', pts: 'a' } }, { season: { id: '1999-01' } }]) {
      const v = repairV12(junk, NOW);
      expect(v.season.id).toMatch(/^2\d{3}-(0[1-9]|1[0-2])$/);
      expect(Array.isArray(v.claims) && Array.isArray(v.archive) && Array.isArray(v.log)).toBe(true);
      expect(v.clock).toBeGreaterThan(0);
    }
    const bad = repairV12(
      {
        clock: NOW,
        season: { id: DEC, pts: 130, claimed: [1, 1, 2, 9, 99, 'x', 3.5], racks: 4, wins: 3, bonus: 9999, best: 2 },
        archive: [{ id: '2026-11', pts: 25, claimed: [1] }, { id: '2026-11', pts: 99 }, { id: '2027-03', pts: 5 }, { id: 'bad' }],
        claims: ['rk:shark', 'rk:shark', 'rk:nope', 4, 'dv:shark:2'],
        shield: 7,
        log: [{ id: 'a', pts: 500, tags: ['streak', '<b>'] }, { id: 3 }],
        counted: ['a', 'a', 5],
      },
      NOW,
    );
    expect(bad.season.claimed).toEqual([1, 2]);
    expect(bad.season.bonus).toBe(BONUS_COIN_CAP);
    expect(bad.archive.map((a) => a.id)).toEqual(['2026-11']);
    expect(bad.claims).toEqual(['rk:shark', 'dv:shark:2']);
    expect(bad.shield).toBe(0);
    expect(bad.log).toEqual([{ id: 'a', pts: 99, tags: ['streak'] }]);
    expect(bad.counted).toEqual(['a']);
    expect(repair({ v: 9, v12: 'garbage', coins: 5 }, NOW).save.v12.season.id).toBe(DEC);
  });
  it('round-trips through JSON without change', () => {
    let s = placedSave(900);
    s = play(s, true, { stats: { fouls: 0, deficit: 3 } }).s;
    const back = repair(JSON.parse(JSON.stringify(s)), NOW).save;
    expect(back.v12).toEqual(s.v12);
  });
});

// ---------------------------------------------------------------- the promotion shield
describe('promotion shield', () => {
  it('is earned by a promotion, stops one loss at the division floor and is then spent', () => {
    // V18: the rank floor sits at the first division of a rank, so the shield is tested from Shark III up (division II)
    let s = placedSave(912);
    s.ranked.pending = null;
    const up = play(s, true);
    s = up.s;
    expect(up.k.v12!.shield).toBe('gained');
    expect(s.v12.shield).toBe(1);
    const floor = rankInfo(up.k.after).from;
    // force the next loss to be a big one: it stops at the floor
    s.ranked.rating = floor + 2;
    s.ranked.pending = null;
    const l = play(s, false);
    expect(l.k.v12!.shield).toBe('held');
    expect(l.k.after).toBe(floor);
    expect(l.k.after).toBeGreaterThanOrEqual(l.k.before - 40);
    expect(l.s.v12.shield).toBe(0);
    // the next loss is not shielded
    l.s.ranked.pending = null;
    l.s.ranked.rating = floor + 1;
    const l2 = play(l.s, false);
    expect(l2.k.after).toBeLessThan(floor);
    expect(l2.k.v12!.shield).toBe('');
  });
  it('does not apply during placement, to a win, to a concession or when no division is lost', () => {
    const s = placedSave(900);
    s.v12.shield = 1;
    expect(shieldClamp(s, 905, 850, { win: false, conceded: false, placement: true })).toEqual({ after: 850, held: false });
    expect(shieldClamp(s, 905, 850, { win: true, conceded: false, placement: false }).held).toBe(false);
    expect(shieldClamp(s, 905, 850, { win: false, conceded: true, placement: false }).held).toBe(false);
    expect(s.v12.shield).toBe(1);
    const f = rankInfo(905).from;
    expect(shieldClamp(s, 905, f + 1, { win: false, conceded: false, placement: false }).held).toBe(false);
    expect(s.v12.shield).toBe(1);
    expect(shieldClamp(s, 905, f - 9, { win: false, conceded: false, placement: false })).toEqual({ after: f, held: true });
    expect(s.v12.shield).toBe(0);
    expect(shieldClamp(s, 905, f - 9, { win: false, conceded: false, placement: false }).held).toBe(false);
  });
  it('shows the shielded loss on the stakes and never lowers the rating floor', () => {
    const s = placedSave(900);
    const f = rankInfo(900).from;
    expect(shieldedLoss(s, 900, -40)).toBe(-40);
    s.v12.shield = 1;
    expect(shieldedLoss(s, 900, -40)).toBe(Math.max(-40, f - 900));
    expect(shieldedLoss(s, 900, 10)).toBe(10);
    s.v12.shield = 1;
    const out = shieldClamp(s, 455, 440, { win: false, conceded: false, placement: false });
    expect(out.after).toBeGreaterThanOrEqual(RATING.floor);
  });
});

// ---------------------------------------------------------------- fairness: matchmaking and hidden placement
/** the pairing rule exactly as shipped before V12 (the reference the placement path must still equal) */
function legacyPick(rating: number, games: number, recentRivals: string[], seed: number): string {
  const odds = games < RATING.placementRacks ? 0.5 : games < 15 ? 0.54 : 0.52;
  const target = ratingForOdds(rating, odds);
  const reach = games < RATING.placementRacks ? 95 : 120;
  let band = PROFILES.filter((p) => Math.abs(p.rating - target) <= reach);
  if (band.length === 0) band = [PROFILES.reduce((a, b) => (Math.abs(b.rating - target) < Math.abs(a.rating - target) ? b : a))];
  const fresh = band.filter((p) => !recentRivals.slice(-3).includes(p.rival));
  const pool = fresh.length ? fresh : band;
  const weights = pool.map((p) => Math.exp(-Math.pow((p.rating - target) / 70, 2)));
  const total = weights.reduce((a, b) => a + b, 0);
  let h = (seed ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  let r = (((h ^ (h >>> 16)) >>> 0) / 4294967296) * total;
  let pick = pool[0];
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) {
      pick = pool[i];
      break;
    }
  }
  return pick.id;
}
describe('fairness and the hidden placement', () => {
  it('pairs placement racks exactly as before, whatever the loss streak or recent opponents', () => {
    const names = [...new Set(PROFILES.map((p) => p.rival))];
    for (let rating = 500; rating <= 1300; rating += 50) {
      for (let games = 0; games < RATING.placementRacks; games++) {
        for (let seed = 1; seed <= 12; seed++) {
          const recent = names.slice(seed % 5, (seed % 5) + Math.min(games, 4));
          const want = legacyPick(rating, games, recent, seed);
          expect(pickOpponent(rating, games, recent, seed).profile.id).toBe(want);
          expect(pickOpponent(rating, games, recent, seed, 7).profile.id).toBe(want);
        }
      }
    }
    for (let g = 0; g < RATING.placementRacks; g++) expect(targetOdds(g, 9)).toBe(0.5);
  });
  it('leaves rated pairings unchanged without a loss streak or older recent opponents', () => {
    const names = [...new Set(PROFILES.map((p) => p.rival))];
    for (let rating = 500; rating <= 1300; rating += 60) {
      for (const games of [5, 9, 14, 15, 60]) {
        for (let seed = 1; seed <= 10; seed++) {
          const recent = names.slice(seed % 7, (seed % 7) + 3);
          expect(pickOpponent(rating, games, recent, seed).profile.id).toBe(legacyPick(rating, games, recent, seed));
          expect(pickOpponent(rating, games, recent, seed, 1).profile.id).toBe(legacyPick(rating, games, recent, seed));
        }
      }
    }
  });
  it('V18: eases the next pairing from the second loss in a row (+4 points a loss, at most +12), within bounds', () => {
    expect(targetOdds(20, 1)).toBe(0.52);
    expect(targetOdds(20, 2)).toBeCloseTo(0.56, 9);
    expect(targetOdds(20, 3)).toBeCloseTo(0.6, 9);
    expect(targetOdds(20, 4)).toBeCloseTo(0.64, 9);
    expect(targetOdds(20, 30)).toBeCloseTo(0.64, 9);
    // placement racks never count toward a run: at rack 8 only three rated racks were played, so a 4-loss run counts as 3
    expect(targetOdds(8, 4)).toBeCloseTo(0.62, 9);
    expect(targetOdds(5, 4)).toBe(0.54);
    let easier = 0;
    let n = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const a = pickOpponent(1000, 30, [], seed);
      const b = pickOpponent(1000, 30, [], seed, 5);
      expect(b.expected).toBeGreaterThan(0.3);
      expect(b.expected).toBeLessThan(0.8);
      easier += b.expected - a.expected;
      n++;
    }
    expect(easier / n).toBeGreaterThan(0);
  });
  it('keeps rotating through the roster: rivals met four to six racks ago are less likely', () => {
    const rating = 1000;
    const base = pickOpponent(rating, 30, [], 1);
    const target = ratingForOdds(rating, targetOdds(30));
    const band = PROFILES.filter((p) => Math.abs(p.rating - target) <= 120);
    expect(band.length).toBeGreaterThan(3);
    const older = band.slice(0, 2).map((p) => p.rival);
    const hits = (recent: string[]) => {
      let c = 0;
      for (let seed = 1; seed <= 400; seed++) if (older.includes(pickOpponent(rating, 30, recent, seed).profile.rival)) c++;
      return c;
    };
    expect(hits(['x', 'y', 'z', ...older].reverse().slice(0, 0).concat(older, ['x', 'y', 'z']))).toBeLessThan(hits([]));
    expect(base.profile).toBeTruthy();
  });
  it('rates placement racks with pure Elo (no shield, no clamp) and pays no ladder reward until the reveal', () => {
    let s = veteran();
    const results = [true, false, false, true, false];
    for (const won of results) {
      const r = play(s, won);
      s = r.s;
      expect(r.k.v12!.shield).toBe('');
      expect(r.k.v12!.steps).toEqual([]);
      expect(r.k.placement).toBe(true);
    }
    expect(s.v12.shield).toBe(0);
    expect(s.v12.claims).toEqual([]);
  });
  it('shows nothing about the rank, the rating, the ladder state or the shield while placing', () => {
    const s = veteran();
    s.ranked.rating = 777;
    s.ranked.peak = 777;
    s.ranked.games = 3;
    s.ranked.placement = 3;
    s.v12.shield = 1;
    s.v12.claims = ['rk:hustler'];
    ensurePending(s, 42);
    expect(ranksHidden(s)).toBe(true);
    const html = __ranked.rankedScreen(host(s));
    expect(html).not.toContain('777');
    expect(html).not.toContain('Shield');
    expect(html).not.toContain(`Peak ${rankInfo(777).rank.name}`);
    expect(html).not.toContain('Settling in');
    expect(html).not.toContain('rk-st got');
    expect(html).toContain('Season Track');
    const lad = ladderV12(s, true);
    expect(lad).not.toContain('aria-current');
    expect(lad).not.toContain('Shield ready');
    expect(lad).not.toContain(' got');
    // a placement result shows season points and no rank
    const r = play(s, true);
    const card = __ranked.rankedResult(r.s, r.r.summary);
    expect(card).toContain('season points');
    expect(card).not.toContain('Division');
    expect(card).not.toContain('Shield');
    expect(card).not.toMatch(/\bUpset\b/);
  });
  it('explains calibration only after the reveal, and only while the rating is still settling', () => {
    const s = placedSave(850);
    s.ranked.games = 7;
    s.ranked.pending = null;
    ensurePending(s, 9);
    const html = __ranked.rankedScreen(host(s));
    expect(html).toContain('Settling in · 7 of 15 racks');
    s.ranked.games = 15;
    expect(__ranked.rankedScreen(host(s))).not.toContain('Settling in');
  });
  it('keeps the rating maths untouched: the same inputs give the same delta as the shipped rating service', () => {
    const e = expected(900, 950);
    expect(e).toBeCloseTo(0.4285, 3);
    expect(rankOrder(1049)).toBeLessThan(rankOrder(1050));
  });
});

// ---------------------------------------------------------------- screens
describe('Ranked screens', () => {
  it('renders the ladder with earned and upcoming rewards, the season banner and the next-reward focus above Play', () => {
    const s = placedSave(900);
    s.v12.season.pts = 60;
    s.ranked.pending = null;
    const played = play(s, true).s;
    ensurePending(played, 7);
    const html = __ranked.rankedScreen(host(played));
    expect(html).toContain('Ranked season');
    // V26: one season card with one tier strip (the next tier lit); Play sits with the opponent, above the season
    expect(html).toContain('rk26-season');
    expect(html).toContain('rk-n next');
    expect(html).not.toContain('rk-strip');
    expect(html.indexOf('rk-play')).toBeLessThan(html.indexOf('rk26-season'));
    expect(html.match(/class="sticky-cta rk-cta"/g)).toHaveLength(1);
    expect(ladderSheet(played, false)).toContain('Division II');
    expect(html).toContain('Recent racks');
    const lad = ladderV12(s, false);
    expect((lad.match(/class="rk-st got/g) ?? []).length).toBeGreaterThanOrEqual(5);
    expect(lad).toContain('rk-st next');
    expect(lad).toContain('Shark Fin');
  });
  it('shows what a rated rack earned: parts, streak, Clutch, bonus coins, tier unlock and ladder steps', () => {
    const s = placedSave(846);
    s.ranked.pending = null;
    const r = play(s, true, { stats: { fouls: 0, deficit: 4, bestRun: 5 } });
    const html = __ranked.rankedResult(r.s, r.r.summary);
    expect(html).toContain('season points');
    expect(html).toContain('Comeback');
    expect(html).toContain('Clutch');
    expect(html).toContain('Clean rack');
    expect(html).toContain('bonus coins');
    expect(html).toContain('Shark');
    expect(seasonResult(r.k.v12, false)).toContain('pts to tier');
    expect(seasonResult(undefined, false)).toBe('');
  });
});
