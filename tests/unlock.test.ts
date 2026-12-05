/** Venue unlock moment (queue + once-only) and the Career venue picker (model + lock state). */
import { describe, it, expect } from 'vitest';
import { newSave, type SaveData, type ResultSummary } from '../src/game/save';
import { VENUES } from '../src/game/data';
import { pendingArrivals, arriveKey } from '../src/features/arrival';
import { resultUnlocks, markSeen, unlockSheet } from '../src/features/unlock';
import { pickerModel, pickerHtml, detailHtml } from '../src/features/venues';

const at = (xp: number): SaveData => ({ ...newSave(0), xp });
const result = (ids: string[]): ResultSummary => ({ venueOpened: ids[0] ?? null, venuesOpened: ids }) as unknown as ResultSummary;

describe('unlock queue', () => {
  it('a result lists only open, unseen venues it opened', () => {
    const s = at(80);
    expect(resultUnlocks(s, result(['maple-rec'])).map((v) => v.id)).toEqual(['maple-rec']);
    expect(resultUnlocks(s, result(['bowling-annex']))).toEqual([]); // not open at 80 XP
    expect(resultUnlocks(s, null)).toEqual([]);
    expect(resultUnlocks(s, result([]))).toEqual([]);
  });

  it('legacy venues (no World Tour room) can be shown from a result, but are never pending on Career', () => {
    const s = at(160);
    expect(resultUnlocks(s, result(['rooftop'])).map((v) => v.id)).toEqual(['rooftop']);
    expect(pendingArrivals(s).map((v) => v.id)).not.toContain('rooftop');
  });

  it('is shown once: marking a venue seen empties both the result and the Career queue', () => {
    const s = at(420);
    expect(pendingArrivals(s).map((v) => v.id)).toContain('bowling-annex');
    expect(markSeen(s, ['bowling-annex'])).toBe(true);
    expect(s.seen[arriveKey('bowling-annex')]).toBe(true);
    expect(markSeen(s, ['bowling-annex'])).toBe(false);
    expect(resultUnlocks(s, result(['harbor', 'bowling-annex'])).map((v) => v.id)).toEqual(['harbor']);
    expect(pendingArrivals(s).map((v) => v.id)).not.toContain('bowling-annex');
    // survives a save round trip (a reload does not bring it back)
    const back = JSON.parse(JSON.stringify(s)) as SaveData;
    expect(pendingArrivals(back).map((v) => v.id)).not.toContain('bowling-annex');
  });

  it('simultaneous venues are all queued, newest first on Career, with a pager and one scene each', () => {
    const s = at(420);
    s.seen[arriveKey('maple-rec')] = true;
    const list = pendingArrivals(s);
    expect(list.map((v) => v.id)).toEqual(['bowling-annex']);
    const both = [VENUES.find((v) => v.id === 'harbor')!, VENUES.find((v) => v.id === 'bowling-annex')!];
    const html = unlockSheet(s, both, false);
    expect(html.match(/class="vu-scene/g)).toHaveLength(2);
    expect(html).toContain('vu-pager');
    expect(html).toContain('data-act="vu-next"');
    expect(html).toContain('data-act="wt-visit:harbor"');
    expect(html).toContain('data-act="wt-visit:bowling-annex"');
    expect(html).toContain('data-ids="harbor,bowling-annex"');
  });

  it('a single venue has no pager; reduced motion renders the settled, ready state', () => {
    const s = at(80);
    const one = unlockSheet(s, [VENUES.find((v) => v.id === 'maple-rec')!], true);
    expect(one).not.toContain('vu-pager');
    expect(one).toContain('vu still ready');
    expect(one).toContain('data-act="vu-later"');
    const live = unlockSheet(s, [VENUES.find((v) => v.id === 'maple-rec')!], false);
    expect(live).toContain('vu play');
    expect(live).toContain('data-act="vu-skip"');
    expect(live).toContain('aria-label="Maple Rec unlocked"');
  });
});

describe('Career venue picker', () => {
  it('open venues are selectable and report rival and cup progress', () => {
    const s = at(1000);
    s.rivalWins = { nell: 2, benny: 1 };
    const m = pickerModel(s, 'maple-rec');
    const maple = m.cards.find((c) => c.id === 'maple-rec')!;
    expect(maple.selected).toBe(true);
    expect(maple.rivalsBeaten).toBe(2);
    expect(maple.rivalsTotal).toBe(3);
    expect(maple.cup).toBe('open');
    expect(m.cards.filter((c) => c.selected)).toHaveLength(1);
    expect(m.cards.every((c) => c.open)).toBe(true);
    s.cupsWon = ['rec-open'];
    expect(pickerModel(s, 'maple-rec').cards.find((c) => c.id === 'maple-rec')!.cup).toBe('won');
  });

  it('shows every open venue, then only the next one as a locked teaser with its XP', () => {
    const s = at(1000);
    const m = pickerModel(s, 'neighborhood');
    expect(m.cards.length + (m.next ? 1 : 0) + m.more).toBe(VENUES.length);
    const gate = VENUES.filter((v) => v.xp > 1000).sort((a, b) => a.xp - b.xp)[0];
    expect(m.next!.id).toBe(gate.id);
    expect(m.next!.open).toBe(false);
    expect(m.next!.toGo).toBe(gate.xp - 1000);
    expect(m.next!.pct).toBeCloseTo(1000 / gate.xp, 5);
    const html = pickerHtml(s, 'neighborhood');
    expect(html).toContain(`data-act="vp-peek:${gate.id}"`);
    expect(html).toContain(`${(gate.xp - 1000).toLocaleString()} XP to go`);
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('class="vp-card locked next"');
    // locked venues never carry a venue: route
    expect(html).not.toContain(`data-act="venue:${gate.id}"`);
    // only the open venues are selectable; exactly one is pressed
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toContain('data-act="venue:neighborhood"');
    expect(html).toContain(`+${m.more}`);
  });

  it('with every venue open there is no teaser and no tail', () => {
    const s = at(99999);
    const m = pickerModel(s, 'grand-arena');
    expect(m.next).toBeNull();
    expect(m.more).toBe(0);
    expect(m.cards).toHaveLength(VENUES.length);
    expect(pickerHtml(s, 'grand-arena')).not.toContain('locked');
  });

  it('cards carry an accessible label and the detail line keeps the ledger route', () => {
    const s = at(1000);
    const html = pickerHtml(s, 'maple-rec');
    expect(html).toMatch(/aria-label="Maple Rec\. 0 of 3 rivals beaten, cup to win\. Selected"/);
    expect(detailHtml(s, 'maple-rec')).toContain('data-act="ledger:maple-rec"');
  });
});
