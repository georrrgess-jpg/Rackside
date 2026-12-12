import { describe, it, expect, beforeAll } from 'vitest';
import { ITEMS, VENUES, item, type Item } from '../src/game/data';
import { V13_SHOP_ITEMS, V13_CUES, V13_FELTS, V13_BALLS } from '../src/game/chapters-v13-items';
import { V17_ITEMS } from '../src/game/chapters-v17-items';
import { V12_ITEMS } from '../src/game/chapters-v12';
import { COLLECTIONS, collectionOf, collectionItems, collectionProgress, isNewStock, isNewest } from '../src/game/collections';
import { BALL_COLORS, BallPainter, FINISHES, V13_FINISHES, ballSpec } from '../src/render/balls';
import { WEAVES, V13_WEAVES } from '../src/render/table';
import { CUE_PATTERNS, V13_CUE_PATTERNS, V13_CUE_MATS, V13_CUE_GRIPS, cueMarkup, cueTier, cueBuildOf } from '../src/render/cuemodel';
import { newSave, type SaveData } from '../src/game/save';
import { shopState, tierOf, lockInfo, __shop } from '../src/features/shop';
import type { PluginHost } from '../src/ui/plugins';

const save = (xp: number, coins: number): SaveData => ({ ...newSave(), xp, coins });
const host = (s: SaveData) => ({ data: s }) as unknown as PluginHost;

const lin = (v: number) => {
  v /= 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const rgb = (h: string): [number, number, number] => {
  const v = parseInt(h.slice(1, 7), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
const lum = ([r, g, b]: number[]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a: string | number[], b: string | number[]) => {
  const x = lum(typeof a === 'string' ? rgb(a) : a);
  const y = lum(typeof b === 'string' ? rgb(b) : b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
const luma = (c: ArrayLike<number>) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];

describe('V13 catalog: ids, slots, tiers', () => {
  it('ships 4 cues, 4 cloths and 4 ball sets with stable v13- ids, wired into ITEMS', () => {
    expect(V13_CUES.length).toBe(4);
    expect(V13_FELTS.length).toBe(4);
    expect(V13_BALLS.length).toBe(4);
    expect(V13_SHOP_ITEMS.length).toBe(12);
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    for (const i of V13_SHOP_ITEMS) {
      expect(i.id.startsWith('v13-'), i.id).toBe(true);
      expect(item(i.id), i.id).toBe(i);
      expect(ITEMS.filter((o) => o.slot !== 'chalk' && o.name === i.name).length, i.name).toBe(1);
    }
  });
  it('sells every item for coins from an always-open venue, cheapest first inside each slot', () => {
    for (const i of V13_SHOP_ITEMS) {
      expect(i.price, i.id).toBeGreaterThan(0);
      expect(i.earn, i.id).toBeUndefined();
      expect(VENUES.find((v) => v.id === i.venue)?.xp, i.id).toBe(0);
      expect(i.desc.length, i.id).toBeGreaterThan(20);
    }
    for (const list of [V13_CUES, V13_FELTS, V13_BALLS]) expect(list.map((i) => i.price)).toEqual([...list.map((i) => i.price)].sort((a, b) => a - b));
  });
  it('spreads each slot across the price tiers', () => {
    for (const list of [V13_CUES, V13_FELTS, V13_BALLS]) expect(new Set(list.map(tierOf)).size).toBeGreaterThanOrEqual(3);
  });
});

describe('V13 catalog: render vocabulary', () => {
  it('uses only looks the renderers draw, and introduces each new one', () => {
    for (const p of V13_CUE_PATTERNS) {
      expect(CUE_PATTERNS as readonly string[], p).toContain(p);
      expect(V13_CUES.some((c) => c.pattern === p), p).toBe(true);
    }
    expect(V13_CUES.some((c) => c.mat === V13_CUE_MATS[0])).toBe(true);
    expect(V13_CUES.some((c) => c.grip === V13_CUE_GRIPS[0])).toBe(true);
    for (const f of V13_FELTS) {
      expect(WEAVES as readonly string[], f.id).toContain(f.pattern);
      expect(f.colors?.felt, f.id).toMatch(/^#[0-9a-f]{6}$/);
      expect(f.colors?.dark, f.id).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(new Set(V13_FELTS.map((f) => f.pattern))).toEqual(new Set(V13_WEAVES));
    for (const b of V13_BALLS) {
      expect(FINISHES[b.pattern!], b.id).toBeTruthy();
      expect(V13_FINISHES as readonly string[], b.id).toContain(b.pattern);
      expect(ballSpec(b).finish).toBe(b.pattern);
    }
    expect(new Set(V13_BALLS.map((b) => b.pattern))).toEqual(new Set(V13_FINISHES));
  });
  it('gives every V13 cue a look no other cue has', () => {
    const key = (c: Item) => [c.pattern, c.mat, c.grip, c.shaft ?? '', c.points ?? 0, c.joint ?? '', c.sleeve ?? ''].join('|');
    const seen = new Map<string, string>();
    for (const c of ITEMS.filter((i) => i.slot === 'cue')) {
      const k = key(c);
      if (c.id.startsWith('v13-')) expect(seen.get(k), `${c.id} repeats ${seen.get(k)}`).toBeUndefined();
      seen.set(k, c.id);
    }
  });
  it('draws every V13 cue with its own inlay, without NaN, and bolder at match scale', () => {
    const geo = (buttHalf: number) => ({ len: 400, tipHalf: 3.6, buttHalf, pad: 3 });
    for (const c of V13_CUES) {
      const col = c.colors as never;
      const build = cueBuildOf(c);
      const full = cueMarkup(col, c.pattern, geo(11), 'tf', cueTier(c), build).body;
      const plain = cueMarkup(col, 'bands', geo(11), 'tp', cueTier(c), build).body;
      expect(full, c.id).not.toContain('NaN');
      expect(full, c.id).not.toBe(plain);
      // the in-match sprite is thin: the inlay still draws, with an ink underlay so it reads against the butt
      const small = cueMarkup(col, c.pattern, geo(7.2), 'ts', cueTier(c), build).body;
      expect(small, c.id).not.toContain('NaN');
      expect(small, c.id).toContain('#07050a');
    }
  });
});

describe('V13 catalog: legibility', () => {
  const felts = ITEMS.filter((i) => i.slot === 'felt');
  const pre = felts.filter((i) => !i.id.startsWith('v12-') && !i.id.startsWith('v13-'));
  const sets = ITEMS.filter((i) => i.slot === 'balls');
  const body = (n: number, finish: string) => {
    const f = FINISHES[finish] ?? FINISHES.classic;
    const c = rgb(BALL_COLORS[n]);
    const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    return c.map((v) => Math.max(0, Math.min(255, (l + (v - l) * f.sat) * f.depth)));
  };
  it('keeps the new cloths in the shipped lightness range, darker at the edge', () => {
    const L = pre.map((f) => ratio('#000000', f.colors!.felt));
    for (const f of V13_FELTS) {
      const r = ratio('#000000', f.colors!.felt);
      expect(r, f.id).toBeGreaterThan(Math.min(...L) * 0.9);
      expect(r, f.id).toBeLessThan(Math.max(...L) * 1.1);
      expect(lum(rgb(f.colors!.dark)), f.id).toBeLessThan(lum(rgb(f.colors!.felt)));
    }
  });
  it('keeps white parts and the 8 readable on every new cloth, with every new finish', () => {
    const floor8 = Math.min(...pre.map((f) => ratio(BALL_COLORS[8], f.colors!.felt)));
    for (const f of V13_FELTS) {
      expect(ratio(BALL_COLORS[8], f.colors!.felt), `8 on ${f.id}`).toBeGreaterThanOrEqual(floor8);
      for (const s of sets) expect(ratio(ballSpec(s).band ?? '#fcfbf6', f.colors!.felt), `${s.id} band on ${f.id}`).toBeGreaterThanOrEqual(4.5);
    }
    // a new body colour is never lost against a shipped cloth
    const shipped = sets.filter((s) => !s.id.startsWith('v12-') && !s.id.startsWith('v13-'));
    for (const b of V13_BALLS)
      for (const n of [1, 2, 3, 4, 5, 6, 7])
        for (const f of V13_FELTS) {
          const floor = Math.min(...shipped.map((s) => ratio(body(n, s.pattern ?? 'classic'), pre[0].colors!.felt)));
          expect(ratio(body(n, b.pattern!), f.colors!.felt), `${b.id} ${n} on ${f.id}`).toBeGreaterThanOrEqual(Math.min(floor, 1.2) * 0.9);
        }
  });
  it('prints numerals in ink on a bright disc on every new set', () => {
    for (const b of V13_BALLS) {
      const band = rgb(b.colors!.band);
      expect(luma(band), `${b.id} disc luminance`).toBeGreaterThanOrEqual(236);
      expect(ratio(band, [16, 14, 22]), `${b.id} numeral`).toBeGreaterThanOrEqual(14);
    }
  });

  const stats = new Map<string, { col: number[][]; white: number[][] }>();
  beforeAll(() => {
    const g = globalThis as unknown as { document?: unknown };
    if (!g.document) g.document = { createElement: () => ({ getContext: () => ({}), width: 0, height: 0 }) };
    for (const b of V13_BALLS) {
      for (const det of [0, 1]) {
        const p = new BallPainter() as unknown as { setSet(s: unknown): void; texRes: number; detail: number; buildTex(s: { n: number }): Uint8Array };
        p.setSet(ballSpec(b));
        p.texRes = 32;
        p.detail = det;
        for (let n = 1; n <= 15; n++) {
          const t = p.buildTex({ n });
          const col: number[][] = [];
          const white: number[][] = [];
          for (let o = 0; o < t.length; o += 6) {
            col.push([t[o], t[o + 1], t[o + 2]]);
            white.push([t[o + 3], t[o + 4], t[o + 5]]);
          }
          stats.set(`${b.id}|${det}|${n}`, { col, white });
        }
      }
    }
  });
  const mean = (px: number[][], f: (c: number[]) => number) => px.reduce((a, c) => a + f(c), 0) / px.length;
  it('keeps the 8 ball clearly black under every new finish, at match and close-up detail', () => {
    for (const b of V13_BALLS)
      for (const det of [0, 1]) {
        const { col } = stats.get(`${b.id}|${det}|8`)!;
        expect(mean(col, luma), `${b.id} mean`).toBeLessThan(45);
        expect(Math.max(...col.map(luma)), `${b.id} peak`).toBeLessThan(75);
      }
  });
  it('keeps stripes distinct from solids and every ball nameable, at match and close-up detail', () => {
    for (const b of V13_BALLS)
      for (const det of [0, 1])
        for (let n = 1; n <= 15; n++) {
          if (n === 8) continue;
          const { col, white } = stats.get(`${b.id}|${det}|${n}`)!;
          const wm = mean(white, luma);
          const cm = mean(col, luma);
          const tag = `${b.id} ball ${n} detail ${det}`;
          expect(wm, `${tag} white`).toBeGreaterThanOrEqual(206);
          expect(Math.min(...white.map(luma)), `${tag} darkest white`).toBeGreaterThanOrEqual(150);
          expect(ratio([cm, cm, cm], [wm, wm, wm]), `${tag} colour vs white`).toBeGreaterThanOrEqual(n === 1 || n === 9 ? 1.2 : 1.9);
          const mc = [0, 1, 2].map((k) => mean(col, (c) => c[k]));
          expect(Math.max(...mc) - Math.min(...mc), `${tag} chroma`).toBeGreaterThanOrEqual(n === 7 || n === 15 ? 25 : 60);
        }
  });
});

describe('Shop collections', () => {
  it('lists each item in at most one collection, and every id resolves to a priced item', () => {
    const seen = new Set<string>();
    for (const col of COLLECTIONS) {
      expect(col.ids.length, col.id).toBeGreaterThanOrEqual(3);
      expect(collectionItems(col).length, col.id).toBe(col.ids.length);
      for (const id of col.ids) {
        expect(seen.has(id), id).toBe(false);
        seen.add(id);
        const it = item(id)!;
        expect(it.price, id).toBeGreaterThan(0);
        expect(collectionOf(it)?.id).toBe(col.id);
      }
    }
  });
  it('groups every V13 item and every V12 item', () => {
    for (const i of [...V13_SHOP_ITEMS, ...V12_ITEMS]) expect(collectionOf(i), i.id).toBeTruthy();
  });
  it('counts progress from the owned list and prices the missing pieces', () => {
    const col = COLLECTIONS[0];
    const list = collectionItems(col);
    expect(collectionProgress(col, [])).toMatchObject({ owned: 0, total: list.length, done: false, cost: list.reduce((a, i) => a + i.price, 0) });
    const p = collectionProgress(col, [list[0].id]);
    expect(p.owned).toBe(1);
    expect(p.cost).toBe(list.slice(1).reduce((a, i) => a + i.price, 0));
    expect(collectionProgress(col, list.map((i) => i.id))).toMatchObject({ done: true, cost: 0 });
  });
  it('marks V12, V13 and V17 stock as new (V20 is now the newest)', () => {
    for (const i of V12_ITEMS) expect(isNewStock(i), i.id).toBe(true);
    for (const i of V13_SHOP_ITEMS) expect(isNewStock(i), i.id).toBe(true);
    for (const i of V17_ITEMS) expect(isNewStock(i), i.id).toBe(true);
    expect(isNewest(V17_ITEMS[0])).toBe(false);
    expect(isNewStock(item('cue-house')!)).toBe(false);
    expect(isNewest(V12_ITEMS[0])).toBe(false);
    expect(isNewest(V13_SHOP_ITEMS[0])).toBe(false);
  });
});

describe('Pro Shop: V13 states, guard and presentation', () => {
  const earned = ITEMS.find((i) => i.price < 0 && i.slot === 'cue' && i.earn)!;
  it('an earn-only item is state "earn", never buyable, and its sheet shows no price or buy button (audit #17)', () => {
    const s = save(1e6, 1e6);
    expect(shopState(s, earned)).toBe('earn');
    const html = __shop.sheetHtml(s, earned).replace(/<svg[\s\S]*?<\/svg>/g, '');
    expect(html).not.toContain('Buy &amp; equip');
    expect(html).not.toMatch(/[>\s·]-1[<\s]/);
    expect(html).not.toContain('sp-buy:');
    expect(html).toContain('Earned, not sold');
    expect(html).toContain(earned.earn!.text.replace(/&/g, '&amp;'));
  });
  it('earned cards get their own frame and no price', () => {
    const s = save(1e6, 1e6);
    __shop.ui.cat = 'cue';
    __shop.ui.show = 'all';
    __shop.ui.tier = 'all';
    __shop.ui.sets = false;
    const html = __shop.category(s, 'cue');
    expect(html).toContain('sp-card');
    expect(html).toMatch(/sp-card[^"]* earned/);
    expect(html).toContain('Earned, not bought');
    expect(html).not.toMatch(/sp-coins[^>]*>[^<]*<i[^>]*><\/i>-1/);
  });
  it('a locked card tag carries a title with the full reason (audit #19), and says how far off the unlock is', () => {
    const s = save(0, 99_999);
    const later = ITEMS.find((i) => i.price > 0 && VENUES.find((v) => v.id === i.venue)!.xp > 0)!;
    expect(shopState(s, later)).toBe('locked');
    const info = lockInfo(s, later);
    expect(info.long).toContain('XP');
    __shop.ui.cat = 'extras';
    const html = __shop.shopScreen(host(s));
    expect(html).toMatch(/class="sp-tag lock" title="[^"]+"/);
  });
  it('the money line is three non-wrapping cells, so no word is left alone (audit #18)', () => {
    const s = save(0, 5000);
    const it = V13_CUES[0];
    const html = __shop.sheetHtml(s, it);
    expect(html).toContain('<dl class="sp-money');
    expect(html).toContain('After buying');
    expect(html).not.toMatch(/\bleft\b/);
  });
  it('the preview chip no longer overlays the table canvas (audit #22): it is a caption under it', () => {
    const html = __shop.sheetHtml(save(0, 5000), V13_FELTS[0]);
    expect(html).toContain('class="sp-cap"');
    expect(html).not.toContain('sp-stage-tag');
  });
  it('every sheet leads with the showcase: cue loupes, ball rack and hero ball, cloth patch', () => {
    const s = save(0, 5000);
    const cue = __shop.sheetHtml(s, V13_CUES[0]);
    expect(cue).toContain('sp-loupes');
    expect(cue.match(/class="sp-loupe /g)!.length).toBe(3);
    const balls = __shop.sheetHtml(s, V13_BALLS[0]);
    expect(balls).toContain('canvas class="sp-rack"');
    expect(balls.match(/class="sp-hb"/g)!.length).toBe(3);
    expect(__shop.sheetHtml(s, V13_FELTS[0])).toContain('canvas class="sp-patch"');
    for (const h of [cue, balls]) expect(h).toContain('data-act="sp-view:table"');
  });
  it('filters and sort narrow the tab: New keeps only V12/V13 stock, Owned keeps only owned', () => {
    const s = save(1e6, 1e6);
    s.owned = [...s.owned, V13_CUES[1].id];
    __shop.ui.cat = 'cue';
    __shop.ui.tier = 'all';
    __shop.ui.sets = false;
    __shop.ui.show = 'new';
    const news = __shop.category(s, 'cue');
    expect(news).toContain(V13_CUES[0].id);
    expect(news).not.toContain('data-act="sp-open:cue-house"');
    __shop.ui.show = 'owned';
    const own = __shop.category(s, 'cue');
    expect(own).toContain(`sp-open:${V13_CUES[1].id}"`);
    expect(own).not.toContain(`sp-open:${V13_CUES[0].id}"`);
    __shop.ui.show = 'all';
    __shop.ui.tier = 'legend';
    const leg = __shop.category(s, 'cue');
    for (const m of leg.matchAll(/class="sp-card t-(\w+)/g)) expect(m[1]).toBe('legend');
    __shop.ui.tier = 'all';
  });
  it('set view groups by collection with progress, and the Featured tab offers New arrivals and Collections', () => {
    const s = save(1e6, 1e6);
    __shop.ui.show = 'all';
    __shop.ui.tier = 'all';
    __shop.ui.sets = true;
    const grouped = __shop.category(s, 'balls');
    expect(grouped).toContain('sp-colhead');
    expect(grouped).toMatch(/0 of \d owned/);
    __shop.ui.sets = false;
    const feat = __shop.featured(s);
    expect(feat).toContain('New arrivals');
    expect(feat).toContain('Collections');
    expect(feat).toContain('sp-col"');
    const sheet = __shop.colSheetHtml(s, COLLECTIONS[0]);
    for (const id of COLLECTIONS[0].ids) expect(sheet).toContain(`sp-open:${id}`);
  });
  it('shows a New badge on V13 and V12 stock only', () => {
    const s = save(1e6, 1e6);
    __shop.ui.cat = 'balls';
    __shop.ui.show = 'all';
    __shop.ui.sets = false;
    const html = __shop.category(s, 'balls');
    expect(html).toContain('class="sp-new');
  });
});
