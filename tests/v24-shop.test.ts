import { describe, it, expect, afterEach } from 'vitest';
import { ITEMS, item } from '../src/game/data';
import { newSave, type SaveData } from '../src/game/save';
import { showcaseOf } from '../src/ui/locker-model';
import { __shop, hoursToReset } from '../src/features/shop';
import { equip } from '../src/game/economy';
import type { PluginHost } from '../src/ui/plugins';

const save = (xp: number, coins: number): SaveData => ({ ...newSave(), xp, coins });
const host = (s: SaveData) => ({ data: s }) as unknown as PluginHost;

afterEach(() => {
  __shop.ui.cat = 'featured';
});

describe('V24 storefront', () => {
  it('counts the hours to the next daily refresh (1 to 24, never 0)', () => {
    const d = new Date(2026, 11, 21, 23, 30).getTime();
    expect(hoursToReset(d)).toBe(1);
    expect(hoursToReset(new Date(2026, 11, 21, 0, 0, 1).getTime())).toBe(24);
    expect(hoursToReset(new Date(2026, 11, 21, 12, 0).getTime())).toBe(12);
  });

  it('Top leads with the featured hero, then a tile per shelf that opens it', () => {
    const h = __shop.shopScreen(host(save(4000, 2400)));
    expect(h).toContain('class="sp-hero-h"');
    expect(h.indexOf('sp-hero')).toBeLessThan(h.indexOf('sp-cts'));
    for (const c of ['cue', 'balls', 'felt', 'trim']) expect(h).toContain(`class="sp-ct c-${c}" data-act="sp-cat:${c}"`);
  });

  it('inside a shelf the cards name the rarity only; equipped and locked cards carry their overlay', () => {
    __shop.ui.cat = 'cue';
    const s = save(0, 0);
    const h = __shop.category(s, 'cue');
    // "Classic · Cue" is redundant on the cue shelf
    expect(h).not.toMatch(/sp-meta">[^<]*<i class="sp-tdot"[^>]*><\/i>Classic · Cue/);
    expect(h).toContain('class="sp-rib"');
    expect(h).toContain('class="sp-lockov"');
  });

  it('the product sheet shows rarity, type and where it is sold; the bought sheet drops the facts for the result', () => {
    const it = ITEMS.find((x) => x.slot === 'cue' && x.price > 0)!;
    const s = save(4000, 99999);
    const sheet = __shop.sheetHtml(s, it);
    expect(sheet).toContain('<dl class="sp-stats">');
    expect(sheet).toContain('<dt>Rarity</dt>');
    expect(sheet).toContain('<dt>Sold at</dt>');
    expect(sheet).toContain(`data-act="sp-buy:${it.id}"`);
    expect(__shop.sheetHtml(s, it, true)).not.toContain('sp-stats');
  });
});

describe('V24 Locker showroom nameplate', () => {
  it('names the equipped item of the open group, falling back to the starter the table shows', () => {
    const s = newSave();
    expect(showcaseOf(s, 'cue')?.name).toBe(item(s.equipped.cue ?? 'cue-house')!.name);
    expect(showcaseOf(s, 'felt')?.kicker).toBe('Cloth');
    const other = ITEMS.find((x) => x.slot === 'balls' && x.id !== (s.equipped.balls ?? 'balls-classic'))!;
    const next = equip({ ...s, owned: [...s.owned, other.id] }, other.id);
    expect(showcaseOf(next, 'balls')).toMatchObject({ name: other.name, id: other.id });
  });
  it('is empty for an unknown group', () => {
    expect(showcaseOf(newSave(), 'nope' as never)).toBeNull();
  });
});
