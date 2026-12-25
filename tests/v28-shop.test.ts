import { describe, it, expect } from 'vitest';
import { ITEMS } from '../src/game/data';
import { newSave, type SaveData } from '../src/game/save';
import { __shop } from '../src/features/shop';
import { showcaseSkeleton, showcaseHtml } from '../src/features/shop-show';

const save = (coins: number): SaveData => ({ ...newSave(), xp: 999999, coins });
const cue = ITEMS.find((i) => i.slot === 'cue' && i.price > 0)!;
const felt = ITEMS.find((i) => i.slot === 'felt' && i.price > 0)!;

describe('V28 shop sheet skeleton (MOT-16)', () => {
  it('the skeleton has the close-up frame and boxes but no art and no looping fx', () => {
    const sk = showcaseSkeleton(cue, '#49e4d2');
    expect(sk).toContain('sp-show-cue');
    expect(sk).toContain('sp-ph');
    expect(sk.match(/class="sp-loupe /g)?.length).toBe(3);
    expect(sk).not.toContain('cue-art');
    expect(sk).not.toContain('sp-sheen');
    expect(sk).not.toContain('<img');
    expect(showcaseHtml(cue, '#49e4d2')).not.toContain('sp-ph');
  });
  it('a sheet built as a skeleton keeps every fact and action, and only the art waits', () => {
    const s = save(cue.price + 10);
    const full = __shop.sheetHtml(s, cue);
    const lazy = __shop.sheetHtml(s, cue, false, s.coins, true);
    expect(lazy).toContain('sp-ph');
    expect(full).not.toContain('sp-ph');
    for (const bit of [`data-act="sp-buy:${cue.id}"`, 'sp-stats', 'sp-money', 'id="sp-h"']) {
      expect(full).toContain(bit);
      expect(lazy).toContain(bit);
    }
    expect(__shop.sheetHtml(s, felt, false, s.coins, true)).toContain('sp-show-felt sp-ph');
  });
  it('the bought sheet is stamped Owned and leads with the next step', () => {
    const s = save(5000);
    const html = __shop.sheetHtml(s, cue, true, 6000);
    expect(html).toContain('sp-stamp');
    expect(html).toContain('sp-bought');
    expect(html).toContain('data-act="quick"');
    expect(html).toContain('data-from="6000"');
  });
});
