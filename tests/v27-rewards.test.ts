import { describe, it, expect } from 'vitest';
import { newSave, type ResultSummary } from '../src/game/save';
import { RANKS } from '../src/game/rating';
import { promoSheet, revealSheet, ladderPips, passAt, ROLL_FROM } from '../src/features/ranked-reveal';

/** a rated result that promoted Shark I to Phantom III */
function promo(): ResultSummary {
  return {
    id: 'r1', ranked: { matchId: 'm', profileId: 'p', oppRating: 1040, before: 1036, after: 1062, delta: 26, expected: 0.5, placement: false, placementDone: 5, placed: false, tierBefore: 'shark', tierAfter: 'phantom', promoted: ['phantom'], peak: 1062, stepsBefore: 1, stepsAfter: 2, milestones: [], rated: true, lossStreak: 0 },
  } as unknown as ResultSummary;
}

describe('V27 rank-up takeover (META-07)', () => {
  it('the promotion sheet carries the takeover: glow, two crest shards with a crack, a light sweep', () => {
    const h = promoSheet(promo(), false);
    expect(h).toContain('class="rk-tko"');
    expect(h).toMatch(/class="card sheet rk-rev tk rk-up/);
    expect(h).toContain('rk-shard l');
    expect(h).toContain('rk-shard r');
    expect(h).toContain('class="rk-crack"');
    expect(h).toContain('class="rk-sweep"');
    // the counter rolls from the old rating
    expect(h).toContain('data-from="1036"');
  });
  it('reduced motion marks the sheet and its backdrop still (the end state)', () => {
    const h = promoSheet(promo(), true);
    expect(h).toContain('rk-rev-wrap rk-promo still');
    expect(h).toMatch(/rk-rev tk rk-up still/);
    expect(h).not.toContain('data-act="rk-skip" aria-label');
  });
});

describe('V27 placement drumroll', () => {
  it('the reveal rolls the rating up from under the first rank, with the five-rank ladder', () => {
    const s = newSave();
    s.ranked.rating = 1012;
    s.ranked.placement = 5;
    const h = revealSheet(s, false);
    expect(h).toMatch(/rk-rev tk rk-pl/);
    expect(h).toContain(`data-from="${ROLL_FROM}"`);
    expect(ROLL_FROM).toBeLessThan(RANKS[0].min);
    expect(h).toContain('class="rk-lad"');
    // the mystery crest has no shards (it shakes, it does not crack)
    expect(h).not.toContain('rk-shard');
  });
  it('ladder pips are lit up to the placed rank, which is marked', () => {
    const h = ladderPips(1012);
    expect((h.match(/<i /g) ?? []).length).toBe(RANKS.length);
    expect((h.match(/class="on/g) ?? []).length).toBe(RANKS.filter((r) => r.min <= 1012).length);
    expect((h.match(/ me"/g) ?? []).length).toBe(1);
    expect(h).toContain('class="on me"');
  });
  it('passAt times each pip on the ease-out count (monotonic, inside the count)', () => {
    const t = RANKS.map((r) => passAt(400, 1012, r.min, 840)).filter((_, i) => RANKS[i].min <= 1012);
    for (let i = 1; i < t.length; i++) expect(t[i]).toBeGreaterThan(t[i - 1]);
    expect(t[0]).toBeGreaterThanOrEqual(0);
    expect(t[t.length - 1]).toBeLessThanOrEqual(840);
    expect(passAt(400, 1012, 1012, 840)).toBe(840);
    expect(passAt(500, 500, 450, 840)).toBe(0);
  });
});
