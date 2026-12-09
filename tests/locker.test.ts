import { describe, it, expect } from 'vitest';
import { ITEMS, item, type Item } from '../src/game/data';
import { newSave } from '../src/game/save';
import { tierOf } from '../src/features/shop';
import { LOCKER_GROUPS, MAIN_GROUPS, MORE_GROUPS, TIER_ORDER, lockerGroupById, lockerLayout, lockerSuggest, lockerTier, resolveGroup, showcaseSlot } from '../src/ui/locker-model';
import { isVenueOpen } from '../src/game/economy';

const group = (id: string) => lockerGroupById(id)!;

describe('V14 Locker model', () => {
  it('groups cover every equippable slot exactly once, four main tabs and three under More', () => {
    const slots = LOCKER_GROUPS.flatMap((g) => g.slots);
    expect(new Set(slots).size).toBe(slots.length);
    for (const it of ITEMS) expect(slots).toContain(it.slot);
    expect(MAIN_GROUPS).toEqual(['cue', 'balls', 'felt', 'trim']);
    expect(MORE_GROUPS.every((id) => !!lockerGroupById(id))).toBe(true);
  });

  it('tiers match the Shop for every item sold, rewards are Earned and free starters are Classic', () => {
    for (const it of ITEMS) {
      const t = lockerTier(it);
      if (it.price > 0) expect(t).toBe(tierOf(it));
      else expect(t).toBe(it.earn ? 'earned' : 'common');
    }
    expect(lockerTier(item('cue-house')!)).toBe('common');
  });

  it('resolves the open group from the filter, then a selected item, then Cue', () => {
    expect(resolveGroup('felt', null).id).toBe('felt');
    expect(resolveGroup('all', 'balls-classic').id).toBe('balls');
    expect(resolveGroup('all', 'nope').id).toBe('cue');
    const emblem = ITEMS.find((i) => i.slot === 'emblem')!;
    expect(resolveGroup('decor', emblem.id).id).toBe('card');
  });

  it('Owned view: equipped first, then owned items in tier order, each sorted by name', () => {
    const s = newSave();
    const cues = ITEMS.filter((i) => i.slot === 'cue');
    const pick = [cues[3], cues[10], cues[40], cues[80], cues[120]].filter(Boolean) as Item[];
    s.owned = [...new Set([...s.owned, ...pick.map((i) => i.id)])];
    s.equipped.cue = pick[2].id;
    const L = lockerLayout(s, group('cue'), 'owned');
    expect(L.lead.map((i) => i.id)).toEqual([pick[2].id]);
    const shown = L.sections.flatMap((x) => x.items);
    // the equipped cue is not repeated in its section
    expect(shown.map((i) => i.id)).not.toContain(pick[2].id);
    expect(shown.every((i) => s.owned.includes(i.id))).toBe(true);
    expect(L.owned).toBe(shown.length + 1);
    // sections follow Legendary, Epic, Rare, Classic, Earned, and never come out empty
    const order = L.sections.map((x) => TIER_ORDER.indexOf(x.tier));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const sec of L.sections) {
      expect(sec.items.length).toBeGreaterThan(0);
      const names = sec.items.map((i) => i.name);
      expect([...names].sort((a, b) => a.localeCompare(b))).toEqual(names);
    }
    expect(L.hidden).toBe(L.total - L.owned);
  });

  it('All view: every item, owned before not owned, the cheapest still to buy first', () => {
    const s = newSave();
    const L = lockerLayout(s, group('cue'), 'all');
    const total = ITEMS.filter((i) => i.slot === 'cue').length;
    expect(L.lead.length + L.sections.reduce((n, x) => n + x.items.length, 0)).toBe(total);
    expect(L.hidden).toBe(0);
    for (const sec of L.sections) {
      expect(sec.total).toBe(ITEMS.filter((i) => i.slot === 'cue' && lockerTier(i) === sec.tier).length);
      const firstUnowned = sec.items.findIndex((i) => !s.owned.includes(i.id));
      if (firstUnowned >= 0) expect(sec.items.slice(firstUnowned).every((i) => !s.owned.includes(i.id))).toBe(true);
      const prices = sec.items.slice(Math.max(0, firstUnowned)).filter((i) => i.price > 0).map((i) => i.price);
      expect([...prices].sort((a, b) => a - b)).toEqual(prices);
    }
  });

  it('a fresh save shows its starters in Owned, and multi-slot groups lead with each equipped piece', () => {
    const s = newSave();
    const L = lockerLayout(s, group('balls'), 'owned');
    expect(L.lead.map((i) => i.id)).toEqual([s.equipped.balls]);
    const card = group('card');
    const emblem = ITEMS.find((i) => i.slot === 'emblem')!;
    const frame = ITEMS.find((i) => i.slot === 'frame')!;
    s.owned.push(emblem.id, frame.id);
    s.equipped.emblem = emblem.id;
    s.equipped.frame = frame.id;
    expect(lockerLayout(s, card, 'owned').lead.map((i) => i.id)).toEqual([emblem.id, frame.id]);
    expect(showcaseSlot(s, card)).toBe('emblem');
    expect(showcaseSlot(s, card, 'frame')).toBe('frame');
    expect(showcaseSlot(s, card, 'cue')).toBe('emblem');
  });
});

describe('V16 Locker suggestions', () => {
  it('Get more: only Pro Shop items for the group that are not owned; affordable first (best first), then cheapest, then later venues', () => {
    const s = newSave();
    s.coins = 300;
    const sug = lockerSuggest(s, group('cue'), 6);
    expect(sug.length).toBe(6);
    for (const it of sug) {
      expect(it.slot).toBe('cue');
      expect(it.price).toBeGreaterThan(0);
      expect(it.earn).toBeFalsy();
      expect(s.owned).not.toContain(it.id);
    }
    const buyable = sug.filter((i) => isVenueOpen(s, i.venue) && i.price <= s.coins);
    // what the player can buy now comes first, the priciest of those first
    expect(sug.slice(0, buyable.length)).toEqual(buyable);
    expect(buyable.map((i) => i.price)).toEqual([...buyable.map((i) => i.price)].sort((a, b) => b - a));
    const rest = sug.slice(buyable.length).filter((i) => isVenueOpen(s, i.venue)).map((i) => i.price);
    expect(rest).toEqual([...rest].sort((a, b) => a - b));
    // owning everything leaves the shelf empty
    s.owned = ITEMS.map((i) => i.id);
    expect(lockerSuggest(s, group('cue'))).toEqual([]);
  });

  it('every group links to a Pro Shop category', () => {
    for (const g of LOCKER_GROUPS) expect(['cue', 'balls', 'felt', 'trim', 'extras']).toContain(g.shop);
  });
});

describe('V16 Locker screen', async () => {
  const { clubScreen } = await import('../src/ui/screens');
  const { ACTIONS } = await import('../src/ui/plugins');
  await import('../src/features');
  const third = () => {
    const s = newSave();
    s.owned = [...new Set([...s.owned, ...ITEMS.filter((_, i) => i % 3 === 0).map((i) => i.id)])];
    return s;
  };
  /** cards in one part of the picker: Your ... (lk-mine) runs up to Get more (lk-more), which runs up to Saved looks */
  const tiles = (html: string, part: 'lk-mine' | 'lk-more') => {
    const from = html.indexOf(`class="${part}"`);
    const to = html.indexOf(part === 'lk-mine' ? 'class="lk-more"' : 'class="lk-looks"');
    return html.slice(from, to).match(/class="lk-tile /g)?.length ?? 0;
  };

  it('renders the setup stage, five slot tabs with thumbnails, and registers its actions', () => {
    const s = third();
    const html = clubScreen(s, { tab: 'locker', sel: null, filter: 'balls' });
    expect(html).toContain('class="lk-stage"');
    expect(html).toContain(`canvas class="lk-st-balls" data-set="${s.equipped.balls}"`);
    expect(html).toContain('class="lk-st-cue"');
    for (const t of ['cue', 'balls', 'felt', 'trim', 'more']) expect(html).toContain(`data-act="lk-slot:${t}"`);
    expect(html.match(/role="tab" aria-selected="true" data-act="lk-slot:/g)?.length).toBe(1);
    expect(html).toContain('lk-slot s-balls on" role="tab" aria-selected="true"');
    expect(html).toContain('class="lk-th-ball"');
    // one path each: equip what you own, buy more (Shop shelf and category), try in the Studio
    expect(html.match(/data-act="nav:studio"/g)?.length).toBe(1);
    expect(html).toContain('data-act="lk-shop:balls"');
    expect(html).not.toContain('lk-view:');
    for (const a of ['lk-slot', 'lk-shop', 'lk-tap']) expect(typeof ACTIONS[a]).toBe('function');
  });

  it('Your cues lists only owned cards, the equipped one first; Get more shows shop cards with a price', () => {
    const s = third();
    const html = clubScreen(s, { tab: 'locker', sel: null, filter: 'cue' });
    // the equipped card leads its own tier group (no row of its own)
    const eq = item(s.equipped.cue!)!;
    const sec = html.slice(html.indexOf(`<h4 class="lk-h t-${lockerTier(eq)}"`));
    const first = /<button class="lk-tile[^"]*" data-id="([^"]+)"/.exec(sec)!;
    expect(first[1]).toBe(s.equipped.cue);
    expect(html.match(/class="lk-tile s-cue t-\w+ eq"/g)?.length).toBe(1);
    expect(html.indexOf('class="lk-tile')).toBeGreaterThan(html.indexOf('class="lk-h t-'));
    expect(tiles(html, 'lk-mine')).toBe(ITEMS.filter((i) => i.slot === 'cue' && s.owned.includes(i.id)).length);
    expect(tiles(html, 'lk-more')).toBe(lockerSuggest(s, group('cue')).length);
    expect(html).toContain('class="lk-price');
    // a long collection gets tier headers
    expect(html).toContain('class="lk-h t-');
  });

  it('a fresh save shows its one cue as a single equipped card, no tier headers, and a Save current look action', () => {
    const s = newSave();
    const html = clubScreen(s, { tab: 'locker', sel: null, filter: 'cue' });
    expect(tiles(html, 'lk-mine')).toBe(1);
    expect(html).not.toContain('class="lk-h t-');
    expect(html).toContain('data-act="st-lo-save:0"');
    expect(html).toContain('Save current look');
  });

  it('More opens Card, Room and Extras as a sub-choice', () => {
    const html = clubScreen(third(), { tab: 'locker', sel: null, filter: 'room' });
    expect(html).toContain('aria-selected="true" data-act="lk-slot:more"');
    expect(html).toContain('class="lk-sub"');
    expect(html).toContain('aria-selected="true" data-act="lk-slot:room"');
    expect(html).toContain('data-act="lk-shop:extras"');
  });

  it('Goals and Trophies render as before (no Locker pane)', () => {
    const g = clubScreen(third(), { tab: 'goals', sel: null, filter: 'all' });
    expect(g).not.toContain('lk-on');
    expect(g).toContain('goal-row');
    const t = clubScreen(third(), { tab: 'trophies', sel: null, filter: 'all' });
    expect(t).toContain('trophy-row');
  });
});
