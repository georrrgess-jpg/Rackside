import { describe, it, expect } from 'vitest';
import { newSave, type SaveData } from '../src/game/save';
import { ITEMS, VENUES, item } from '../src/game/data';
import { buy, equip } from '../src/game/economy';
import { shopState, affordable, unseenDeals, __shop } from '../src/features/shop';
import type { PluginHost } from '../src/ui/plugins';

const save = (xp: number, coins: number): SaveData => ({ ...newSave(), xp, coins });
const host = (s: SaveData) => ({ data: s }) as unknown as PluginHost;
const cheapest = (s: SaveData) => ITEMS.filter((it) => it.price > 0 && shopState(s, it) !== 'locked').sort((a, b) => a.price - b.price)[0];

describe('Pro Shop: item states', () => {
  it('a brand-new save can see stock but not afford it', () => {
    const s = save(0, 0);
    const it = cheapest(s);
    expect(it).toBeTruthy();
    expect(shopState(s, it)).toBe('short');
    expect(affordable(s)).toHaveLength(0);
  });
  it('items from venues not yet open are locked, whatever the coins', () => {
    const s = save(0, 99_999);
    const later = ITEMS.find((it) => it.price > 0 && VENUES.find((v) => v.id === it.venue)!.xp > 0)!;
    expect(shopState(s, later)).toBe('locked');
  });
  it('buy, owned and equipped follow the save', () => {
    let s = save(0, 1000);
    const it = cheapest(s);
    expect(shopState(s, it)).toBe('buy');
    const r = buy(s, it.id);
    if (!r.ok) throw new Error(r.reason);
    s = r.save;
    expect(shopState(s, it)).toBe('owned');
    s = equip(s, it.id);
    expect(shopState(s, it)).toBe('equipped');
  });
  it('only sells items with a coin price (earned items stay in Club)', () => {
    const s = save(1e6, 1e6);
    for (const it of affordable(s)) expect(it.price).toBeGreaterThan(0);
    expect(affordable(s).some((it) => it.earn)).toBe(false);
  });
});

describe('Pro Shop: screen and sheet', () => {
  it('every category renders, and the sheet offers one-tap Buy & equip when affordable', () => {
    const s = save(5000, 5000);
    for (const c of __shop.CATS) {
      __shop.ui.cat = c.id;
      const html = __shop.shopScreen(host(s));
      expect(html).toContain('Pro Shop');
      expect(html).toContain('data-act="nav:shop"'); // the Shop tab in the bottom bar
    }
    __shop.ui.cat = 'featured';
    const it = cheapest(s);
    expect(__shop.sheetHtml(s, it)).toContain(`data-act="sp-buy:${it.id}"`);
    expect(__shop.sheetHtml(s, it)).toContain('Buy &amp; equip');
  });
  it('a short wallet says exactly how many coins are missing', () => {
    const s = save(0, 50);
    const it = cheapest(s);
    const html = __shop.sheetHtml(s, it);
    expect(html).toContain(`Need ${it.price - 50} more coins`);
    expect(html).not.toContain('sp-buy:');
  });
  it('the bought state confirms the item is in use', () => {
    const s = save(0, 1000);
    const it = cheapest(s);
    expect(__shop.sheetHtml(s, it, true)).toContain('Bought and equipped');
  });
});

describe('Pro Shop: new-deal dot', () => {
  it('counts affordable items the player has not seen in the shop yet', () => {
    const s = save(0, 1000);
    const n = affordable(s).length;
    expect(unseenDeals(s)).toBe(n);
    s.ext['shop-seen'] = affordable(s).map((it) => it.id);
    expect(unseenDeals(s)).toBe(0);
  });
  it('item ids in the shop all resolve', () => {
    for (const it of affordable(save(1e6, 1e6))) expect(item(it.id)).toBe(it);
  });
});
