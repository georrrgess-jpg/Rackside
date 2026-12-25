/** V26 Results (workstream D): the payout ledger, the timeline plans, the queue and the reward card. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { payoutLedger, compact, ledgerTimes, levelPlan, rackFacts } from '../src/features/results-v26';
import { ORDER, owedList, skipAllMarks, pickNext, pager, pagerPlace } from '../src/features/sheet-queue';
import { rewardCardHtml } from '../src/features/reward-stage';
import { markSettle, revealSettlesIn } from '../src/features/celebrate';
import { ITEMS } from '../src/game/data';
import type { ResultSummary, SaveData } from '../src/game/save';

const base = (over: Partial<ResultSummary>): ResultSummary =>
  ({ id: 'r1', kind: 'rack', mode: 'quick', outcome: 'win', coins: 125, xp: 120, xpBefore: 0, xpAfter: 120, cupBonus: 0, cup: null, earned: [], ...over }) as ResultSummary;

describe('payout ledger', () => {
  it('itemizes every source and the lines sum to the coin tile', () => {
    const r = base({
      coins: 125 + 200 + 180 + 150,
      cupBonus: 180,
      levelUp: { levels: [{ level: 19, coins: 200, items: [] }], stars: 0, starCoins: 0, starsTotal: 0, coins: 200 },
      ranked: { v12: { steps: [{ coins: 150, xp: 0, items: [], label: 'Shark III' }] } } as unknown as ResultSummary['ranked'],
    });
    const lines = payoutLedger(r);
    expect(lines.map((l) => l.label)).toEqual(['Rack win', 'Level 19', 'First title', 'Ladder step']);
    expect(lines.reduce((a, l) => a + l.coins, 0)).toBe(r.coins);
  });
  it('a plain rack is one line; a loss says so; never more than was paid', () => {
    expect(payoutLedger(base({ coins: 125 }))).toEqual([{ key: 'base', label: 'Rack win', coins: 125 }]);
    expect(payoutLedger(base({ outcome: 'loss', coins: 40 }))[0].label).toBe('Rack played');
    const odd = base({ coins: 100, cupBonus: 180 });
    expect(payoutLedger(odd).reduce((a, l) => a + l.coins, 0)).toBe(100);
    expect(payoutLedger(base({ coins: 0 }))).toEqual([]);
  });
  it('keeps big numbers inside a 320 px tile', () => {
    expect(compact(1250)).toBe('1,250');
    expect(compact(125000)).toBe('125k');
    expect(compact(2500000)).toBe('2.5M');
  });
});

describe('Results timeline', () => {
  it('counts ledger lines one after another, then ends', () => {
    const t = ledgerTimes(3);
    expect(t.at).toEqual([320, 620, 920]);
    expect(t.end).toBeGreaterThan(t.at[2]);
  });
  it('a level-up fills to the end, pops, then fills the rest', () => {
    const p = levelPlan(0.7, 0.2, true);
    expect(p.popAt).toBeGreaterThan(480);
    expect(p.end).toBeGreaterThan(p.popAt + p.restMs);
    expect(levelPlan(0.2, 0.5, false).popAt).toBe(-1);
  });
  it('the director waits for the settle point the timeline reports', () => {
    markSettle('res-x', 2000);
    expect(revealSettlesIn('res-x')).toBeGreaterThan(1900);
    markSettle('res-x', 0);
    expect(revealSettlesIn('res-x')).toBe(0);
  });
  it('reads the ball tally from the rack (group balls down per side)', () => {
    const balls = [1, 2, 3, 9, 10, 11, 12, 8, 0].map((n) => ({ n, on: ![1, 2, 3, 9].includes(n) }));
    const f = rackFacts({ core: { balls, rules: { groups: ['solid', 'stripe'] }, stats: { bestRun: 3, playerPots: 4, fouls: 1 } } } as never);
    expect(f).toEqual({ you: 3, them: 1, bestRun: 3, pots: 4, fouls: 1 });
  });
});

describe('Results director', () => {
  it('plays the Champion moment ahead of the level-up and the rank last', () => {
    expect(ORDER.indexOf('champion')).toBeLessThan(ORDER.indexOf('levelup'));
    expect(ORDER[ORDER.length - 1]).toBe('promo');
    expect(owedList({ promo: true, champion: true, unlock: true, levelup: true })).toEqual(['champion', 'levelup', 'unlock', 'promo']);
    expect(pickNext({ champion: true, levelup: true }, false)).toBe('champion');
  });
  it('Skip all marks the queue shown without paying anything (and never skips the placement reveal)', () => {
    const s = { coins: 500, xp: 2000, owned: [], ext: {}, seen: {}, ranked: { placedId: null } } as unknown as SaveData;
    const r = base({ id: 'rs', venuesOpened: [], venueOpened: null });
    const done = skipAllMarks(s, r, ['reveal', 'champion', 'levelup', 'promo']);
    expect(done).toEqual(['champion', 'levelup', 'promo']);
    expect(s.coins).toBe(500);
    expect(s.xp).toBe(2000);
    expect(s.ext['champ-shown']).toBe('rs');
    expect(s.ext['lvl-shown']).toBe('rs');
    // twice is the same: nothing more to mark, nothing granted
    skipAllMarks(s, r, ['champion']);
    expect(s.coins).toBe(500);
  });
});

describe('reward stage card', () => {
  const cue = ITEMS.find((i) => i.slot === 'cue' && i.price > 0)!;
  it('builds a rarity card with the in-place Equip act', () => {
    const s = { owned: [cue.id], equipped: { cue: 'cue-house' } } as unknown as SaveData;
    const html = rewardCardHtml(s, cue.id);
    expect(html).toMatch(/class="rs-card t-(legend|epic|rare|common|earned) s-cue"/);
    expect(html).toContain(`data-act="rs-equip:${cue.id}"`);
    expect(html).toContain('>Equip<');
  });
  it('shows Equipped for the item in use and no button when it is not owned', () => {
    expect(rewardCardHtml({ owned: [cue.id], equipped: { cue: cue.id } } as unknown as SaveData, cue.id)).toContain('Equipped');
    expect(rewardCardHtml({ owned: [], equipped: {} } as unknown as SaveData, cue.id)).not.toContain('rs-equip');
    expect(rewardCardHtml({ owned: [], equipped: {} } as unknown as SaveData, 'no-such-item')).toBe('');
  });
});

describe('sheets leave through dismissSheet', () => {
  it('no direct .sheet-wrap removal in the reward sheets', () => {
    for (const f of ['levelup', 'unlock', 'ranked-reveal', 'champion', 'sheet-queue']) {
      const src = readFileSync(`src/features/${f}.ts`, 'utf8');
      expect(src, f).not.toMatch(/\[data-sheet="[a-z-]+"\]'\)\?\.remove\(\)/);
      expect(src, f).not.toMatch(/wrap\.remove\(\)/);
    }
  });
});

describe('queue pager (fix pass)', () => {
  it('one counter on a multi-venue arrival, a footer row on panel sheets, nothing for a lone sheet', () => {
    expect(pagerPlace(false, false, 1, 1)).toBe('none');
    expect(pagerPlace(false, false, 1, 2)).toBe('panel');
    // the arrival keeps its own "1 of 2" venue pager: only Skip all joins it, and only when more sheets follow
    expect(pagerPlace(true, true, 1, 2)).toBe('vu-skip');
    expect(pagerPlace(true, true, 2, 2)).toBe('none');
    expect(pagerPlace(true, false, 2, 3)).toBe('vu-counter');
  });
  it('Skip all shows only while sheets remain after the one in front', () => {
    expect(pager(1, 3)).toContain('data-act="rq-skip-all"');
    expect(pager(3, 3)).not.toContain('rq-skip-all');
    expect(pager(2, 3)).toContain('2 of 3');
  });
  it('the pager is an in-flow footer: no absolute centring transform that its entrance keyframes could cancel', () => {
    const css = readFileSync('src/features/reward-stage.css', 'utf8');
    const rule = css.slice(css.indexOf('.rq-pager {'), css.indexOf('}', css.indexOf('.rq-pager {')));
    expect(rule).not.toMatch(/position:\s*absolute/);
    expect(rule).not.toMatch(/translateX\(-50%\)/);
  });
  it('the director re-checks while a story scene covers Results instead of stopping for good', () => {
    const src = readFileSync('src/features/sheet-queue.ts', 'utf8');
    const i = src.indexOf("document.querySelector('.st-scene')");
    expect(i).toBeGreaterThan(0);
    expect(src.slice(i, i + 160)).toMatch(/setTimeout\(\(\) => drain\(app\)/);
  });
  it('the level-up wallet chip starts before the level coins, so it only counts up', () => {
    const src = readFileSync('src/features/levelup.ts', 'utf8');
    expect(src).toMatch(/walletChipHtml\(Math\.max\(0, s\.coins - lu\.coins\)\)/);
  });
});
