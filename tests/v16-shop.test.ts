import { describe, it, expect, afterEach } from 'vitest';
import { ITEMS, item } from '../src/game/data';
import { newSave, type SaveData } from '../src/game/save';
import { isNewest } from '../src/game/collections';
import { TIER_LABEL } from '../src/ui/locker-model';
import {
  TIER_NAME,
  dayIndex,
  seeded,
  todaysPicks,
  spotlight,
  freshIn,
  newestShelf,
  newArrivals,
  catOf,
  fold,
  moneyAfter,
  shopState,
  isOwned,
  FOR_SALE,
  CATS,
} from '../src/ui/shop-model';
import { __shop } from '../src/features/shop';
import type { PluginHost } from '../src/ui/plugins';

const save = (xp: number, coins: number): SaveData => ({ ...newSave(), xp, coins });
const host = (s: SaveData) => ({ data: s }) as unknown as PluginHost;
const strip = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>/g, '');

afterEach(() => {
  __shop.ui.cat = 'featured';
  __shop.ui.show = 'all';
  __shop.ui.tier = 'all';
  __shop.ui.sets = false;
  __shop.ui.afford = false;
  __shop.ui.open.clear();
});

describe('V16 shop model: the daily storefront', () => {
  it('dayIndex advances once per local day and is stable within it', () => {
    const t = new Date(2026, 11, 9, 0, 5).getTime();
    expect(dayIndex(t)).toBe(dayIndex(new Date(2026, 11, 9, 23, 55).getTime()));
    expect(dayIndex(new Date(2026, 11, 10, 0, 5).getTime())).toBe(dayIndex(t) + 1);
  });
  it('the seeded generator repeats for a seed and stays in [0, 1)', () => {
    const a = seeded(42);
    const b = seeded(42);
    for (let i = 0; i < 50; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
  it("Today's picks are deterministic by date, change between days, and span several shelves", () => {
    const s = save(5000, 2000);
    const d = 20_000;
    const a = todaysPicks(s, d, 6).map((i) => i.id);
    expect(a).toHaveLength(6);
    expect(new Set(a).size).toBe(6);
    expect(todaysPicks(s, d, 6).map((i) => i.id)).toEqual(a);
    const week = new Set(Array.from({ length: 7 }, (_, k) => todaysPicks(s, d + k, 6).map((i) => i.id).join()));
    expect(week.size).toBeGreaterThan(3);
    expect(new Set(a.map((id) => catOf(item(id)!))).size).toBeGreaterThanOrEqual(4);
  });
  it('picks are open, unowned stock for sale at their catalogue price, and respect the exclude list', () => {
    const s = save(5000, 300);
    const before = new Map(ITEMS.map((i) => [i.id, i.price]));
    const picks = todaysPicks(s, 123, 6);
    for (const it of picks) {
      expect(it.price).toBeGreaterThan(0);
      expect(isOwned(s, it)).toBe(false);
      expect(['buy', 'short']).toContain(shopState(s, it));
      expect(it.price).toBe(before.get(it.id));
    }
    const ex = picks.slice(0, 3).map((i) => i.id);
    for (const it of todaysPicks(s, 123, 6, ex)) expect(ex).not.toContain(it.id);
  });
  it('a player who owns everything still gets a full row of picks (their own stock)', () => {
    const s = save(1e6, 1e6);
    s.owned = ITEMS.map((i) => i.id);
    expect(todaysPicks(s, 5, 6)).toHaveLength(6);
  });
});

describe('V16 shop model: spotlight', () => {
  it('holds 2 to 4 distinct slides for a fresh, a mid and a rich save', () => {
    for (const s of [save(0, 0), save(2400, 1260), save(5000, 1e6)]) {
      const sl = spotlight(s, 77);
      expect(sl.length).toBeGreaterThanOrEqual(2);
      expect(sl.length).toBeLessThanOrEqual(4);
      expect(new Set(sl.map((x) => x.it.id)).size).toBe(sl.length);
    }
  });
  it('leads with the best affordable item, and offers a goal when something is out of reach', () => {
    const s = save(2400, 1260);
    const sl = spotlight(s, 1);
    expect(sl[0].kind).toBe('best');
    expect(shopState(s, sl[0].it)).toBe('buy');
    const goal = sl.find((x) => x.kind === 'goal');
    expect(goal && shopState(s, goal.it)).toBe('short');
  });
  it('a player who owns it all sees pieces from their own locker', () => {
    const s = save(1e6, 1e6);
    s.owned = ITEMS.map((i) => i.id);
    const sl = spotlight(s, 3);
    expect(sl.length).toBeGreaterThanOrEqual(2);
    for (const x of sl) expect(x.kind).toBe('yours');
  });
});

describe('V16 shop model: tabs, folding, money', () => {
  it('a shelf shows the new-stock dot only while new stock is waiting', () => {
    const s = save(1e6, 1e6);
    const cue = CATS.find((c) => c.id === 'cue')!;
    expect(freshIn(s, cue.slots)).toBe(true);
    s.owned = [...s.owned, ...FOR_SALE().filter((i) => isNewest(i)).map((i) => i.id)];
    expect(freshIn(s, cue.slots)).toBe(false);
  });
  it('New arrivals "See all" opens the shelf with the most new stock', () => {
    const s = save(1e6, 1e6);
    const c = newestShelf(s);
    const n = (x: string) => newArrivals(s).filter((i) => catOf(i) === x).length;
    for (const x of ['cue', 'balls', 'felt', 'trim', 'extras']) expect(n(c)).toBeGreaterThanOrEqual(n(x));
  });
  it('long lists fold after 12 (never leaving just one or two behind)', () => {
    const list = Array.from({ length: 30 }, (_, i) => i);
    expect(fold(list, false)).toEqual({ shown: list.slice(0, 12), rest: 18 });
    expect(fold(list, true).rest).toBe(0);
    expect(fold(list.slice(0, 14), false).rest).toBe(0);
  });
  it('the price line is the catalogue price and the balance after buying', () => {
    const s = save(0, 5000);
    const it = FOR_SALE()[0];
    expect(moneyAfter(s, it)).toEqual({ price: it.price, after: 5000 - it.price });
  });
  it('tier names match the Club Locker, so both screens read as one system', () => {
    for (const k of ['common', 'rare', 'epic', 'legend'] as const) expect(TIER_NAME[k]).toBe(TIER_LABEL[k]);
  });
});

describe('V16 shop markup', () => {
  it('tabs carry no counts, at most one quiet dot each', () => {
    const html = __shop.shopScreen(host(save(1e6, 1e6)));
    const tabs = html.slice(html.indexOf('sp-tabs'), html.indexOf('sp-body'));
    expect(tabs).not.toContain('sp-n');
    for (const t of tabs.split('class="sp-tab').slice(1)) expect((t.match(/sp-fresh/g) ?? []).length).toBeLessThanOrEqual(1);
  });
  it('Top leads with the spotlight carousel and its page dots, then Today\'s picks', () => {
    const html = __shop.featured(save(2400, 1260));
    expect(html).toContain('aria-roledescription="carousel"');
    expect(html).toMatch(/data-act="sp-slide:1"/);
    expect(html.indexOf('sp-hero')).toBeLessThan(html.indexOf("Today's picks"));
  });
  it('every card has exactly one state chip', () => {
    const s = save(2400, 1260);
    for (const cat of ['cue', 'balls', 'felt', 'trim', 'extras'] as const) {
      const html = strip(__shop.category(s, cat));
      for (const c of html.split('<button class="sp-card').slice(1)) {
        const foot = c.slice(c.indexOf('sp-foot'));
        expect((foot.match(/class="sp-(price|tag)\b/g) ?? []).length).toBe(1);
      }
    }
  });
  it('the product sheet has one primary button and a close button', () => {
    const s = save(0, 5000);
    const buyable = FOR_SALE().find((i) => shopState(s, i) === 'buy')!;
    const html = __shop.sheetHtml(s, buyable);
    expect(html.match(/btn-primary/g)!.length).toBe(1);
    expect(html).toContain('data-act="sp-close"');
    expect(html).toContain('After buying');
    const done = __shop.sheetHtml(s, buyable, true);
    expect(done.match(/btn-primary/g)!.length).toBe(1);
    expect(done).toContain('Bought and equipped');
  });
  it('a long shelf folds into "Show N more", which sp-more unfolds', () => {
    const s = save(1e6, 1e6);
    __shop.ui.cat = 'cue';
    const html = __shop.category(s, 'cue');
    expect(html).toMatch(/data-act="sp-more:cue:sale"/);
    __shop.ui.open.add('cue:sale');
    expect(__shop.category(s, 'cue')).not.toMatch(/data-act="sp-more:cue:sale"/);
  });
});
