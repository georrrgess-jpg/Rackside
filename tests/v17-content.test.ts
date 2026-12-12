import { describe, it, expect, beforeAll } from 'vitest';
import { ITEMS, VENUES, item, type Item } from '../src/game/data';
import { V17_ITEMS, V17_CUES, V17_FELTS, V17_BALLS, V17_TRIMS, V17_CHALKS, V17_FERRULES, V17_EMBLEMS, V17_FRAMES } from '../src/game/chapters-v17-items';
import { COLLECTIONS, collectionOf, isNewStock, isNewest } from '../src/game/collections';
import { BALL_COLORS, BallPainter, FINISHES, V17_FINISHES, ballSpec } from '../src/render/balls';
import { WEAVES, V17_WEAVES, TRIM_FINISHES } from '../src/render/table';
import { CUE_PATTERNS, V17_CUE_PATTERNS, V17_CUE_MATS, V17_CUE_GRIPS, cueMarkup, cueTier, cueBuildOf } from '../src/render/cuemodel';
import { V17_EMBLEMS as ART_EMBLEMS, V17_FRAMES as ART_FRAMES, cardArt } from '../src/ui/cardart';
import { tierOfPrice } from '../src/game/prices';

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
const bought = (l: Item[]) => l.filter((i) => i.price > 0);
const earned = (l: Item[]) => l.filter((i) => i.price < 0);

describe('V17 catalog: ids, slots, acquisition', () => {
  it('ships the target count in every slot, with stable v17- ids wired into ITEMS', () => {
    expect([V17_CUES.length, V17_FELTS.length, V17_BALLS.length, V17_TRIMS.length, V17_CHALKS.length, V17_FERRULES.length, V17_EMBLEMS.length, V17_FRAMES.length]).toEqual([8, 8, 8, 6, 4, 2, 4, 4]);
    expect(V17_ITEMS.length).toBe(44);
    expect(new Set(ITEMS.map((i) => i.id)).size).toBe(ITEMS.length);
    for (const i of V17_ITEMS) {
      expect(i.id, i.id).toMatch(/^v17-(cue|felt|balls|trim|chalk|ferrule|emblem|frame)-[a-z-]+$/);
      expect(i.id.startsWith(`v17-${i.slot}-`), i.id).toBe(true);
      expect(item(i.id), i.id).toBe(i);
      expect(i.name.length, `${i.id} name`).toBeLessThanOrEqual(22);
      expect(i.desc.length, `${i.id} desc`).toBeLessThanOrEqual(130);
    }
  });
  it('sells most pieces for coins across the venue ladder and earns seven at player levels, with no price on an earned piece', () => {
    expect(bought(V17_ITEMS).length).toBe(37);
    expect(earned(V17_ITEMS).length).toBe(7);
    const ids = new Set(VENUES.map((v) => v.id));
    for (const i of bought(V17_ITEMS)) {
      expect(ids.has(i.venue), `${i.id} venue`).toBe(true);
      expect(i.price, i.id).toBeGreaterThanOrEqual(300);
      expect(i.price % 25, `${i.id} round price`).toBe(0);
      if (i.price >= 1000) expect(i.price % 50, `${i.id} round price`).toBe(0);
    }
    expect(new Set(bought(V17_ITEMS).map((i) => i.venue)).size).toBeGreaterThanOrEqual(20);
    for (const i of earned(V17_ITEMS)) {
      expect(i.price, i.id).toBe(-1);
      expect(i.earn?.kind, i.id).toBe('level');
      expect(i.tier, i.id).toBeTruthy();
      expect(Number(i.earn!.id), i.id).toBeGreaterThanOrEqual(19);
      expect(Number(i.earn!.id), i.id).toBeLessThanOrEqual(38);
    }
  });
  it('spreads the new coin stock over all four shelf tiers', () => {
    for (const slot of ['cue', 'felt', 'balls', 'trim'] as const) {
      const t = new Set(bought(V17_ITEMS).filter((i) => i.slot === slot).map((i) => tierOfPrice(i.price)));
      expect(t.size, slot).toBeGreaterThanOrEqual(slot === 'trim' ? 3 : 3);
    }
    const all = new Set(V17_ITEMS.map((i) => (i.price > 0 ? tierOfPrice(i.price) : i.tier)));
    expect([...all].sort()).toEqual(['common', 'epic', 'legend', 'rare']);
  });
  it('is cheaper at the early venues than at the late ones inside each slot', () => {
    const venueXp = (id: string) => VENUES.find((v) => v.id === id)!.xp;
    for (const slot of ['cue', 'felt', 'balls', 'trim'] as const) {
      const l = bought(V17_ITEMS).filter((i) => i.slot === slot).sort((a, b) => venueXp(a.venue) - venueXp(b.venue));
      for (let k = 1; k < l.length; k++) expect(l[k].price, `${l[k].id} vs ${l[k - 1].id}`).toBeGreaterThanOrEqual(l[k - 1].price);
    }
  });
});

describe('V17 catalog: render vocabulary', () => {
  it('uses only looks the renderers draw, and introduces each new one', () => {
    for (const p of V17_CUE_PATTERNS) {
      expect(CUE_PATTERNS as readonly string[], p).toContain(p);
      expect(V17_CUES.some((c) => c.pattern === p), p).toBe(true);
    }
    for (const m of V17_CUE_MATS) expect(V17_CUES.some((c) => c.mat === m), m).toBe(true);
    for (const g of V17_CUE_GRIPS) expect(V17_CUES.some((c) => c.grip === g), g).toBe(true);
    // at least half the cues use a brand-new inlay
    expect(V17_CUES.filter((c) => (V17_CUE_PATTERNS as readonly string[]).includes(c.pattern!)).length).toBeGreaterThanOrEqual(4);
    for (const f of V17_FELTS) {
      expect(WEAVES as readonly string[], f.id).toContain(f.pattern);
      expect(f.colors?.felt, f.id).toMatch(/^#[0-9a-f]{6}$/);
      expect(f.colors?.dark, f.id).toMatch(/^#[0-9a-f]{6}$/);
    }
    for (const w of V17_WEAVES) expect(V17_FELTS.some((f) => f.pattern === w), w).toBe(true);
    for (const b of V17_BALLS) {
      expect(FINISHES[b.pattern!], b.id).toBeTruthy();
      expect(ballSpec(b).finish).toBe(b.pattern);
    }
    for (const f of V17_FINISHES) expect(V17_BALLS.some((b) => b.pattern === f), f).toBe(true);
    for (const t of V17_TRIMS) expect(TRIM_FINISHES as readonly string[], t.id).toContain(t.pattern);
    expect(new Set(V17_TRIMS.map((t) => t.pattern))).toEqual(new Set(TRIM_FINISHES.slice(0, 6)));
    expect(new Set(V17_EMBLEMS.map((e) => e.pattern))).toEqual(new Set(ART_EMBLEMS));
    expect(new Set(V17_FRAMES.map((e) => e.pattern))).toEqual(new Set(ART_FRAMES));
  });
  it('never repeats a cue look, a ball finish pair or a cloth weave inside V17 or against older stock', () => {
    const key = (c: Item) => [c.pattern, c.mat, c.grip, c.shaft ?? '', c.points ?? 0, c.joint ?? '', c.sleeve ?? ''].join('|');
    const seen = new Map<string, string>();
    for (const c of ITEMS.filter((i) => i.slot === 'cue')) {
      const k = key(c);
      if (c.id.startsWith('v17-')) expect(seen.get(k), `${c.id} repeats ${seen.get(k)}`).toBeUndefined();
      seen.set(k, c.id);
    }
    const w = V17_FELTS.map((f) => f.pattern);
    expect(new Set(w).size).toBe(w.length);
    const trims = V17_TRIMS.map((t) => `${t.pattern}|${t.colors!.wood}`);
    expect(new Set(trims).size).toBe(trims.length);
  });
  it('draws every V17 cue with its own inlay, without NaN, and an ink underlay at match scale', () => {
    const geo = (buttHalf: number) => ({ len: 400, tipHalf: 3.6, buttHalf, pad: 3 });
    for (const c of V17_CUES) {
      const col = c.colors as never;
      const build = cueBuildOf(c);
      const full = cueMarkup(col, c.pattern, geo(11), 'tf', cueTier(c), build).body;
      const plain = cueMarkup(col, 'bands', geo(11), 'tp', cueTier(c), build).body;
      expect(full, c.id).not.toMatch(/NaN|undefined/);
      expect(full, c.id).not.toBe(plain);
      const small = cueMarkup(col, c.pattern, geo(7.2), 'ts', cueTier(c), build).body;
      expect(small, c.id).not.toMatch(/NaN|undefined/);
      // (the ink underlay is the new inlays' contrast aid; a cue built from older inlays keeps its own)
      if ((V17_CUE_PATTERNS as readonly string[]).includes(c.pattern!)) expect(small, c.id).toContain('#07050a');
    }
  });
  it('draws every emblem and frame as a non-empty SVG without NaN, and nothing for a plain badge', () => {
    for (const i of [...V17_EMBLEMS, ...V17_FRAMES]) {
      const svg = cardArt(i.slot, i.pattern, i.colors!.a, i.colors!.b, i.colors!.c, 'u');
      expect(svg, i.id).toContain('<svg');
      expect(svg, i.id).not.toMatch(/NaN|undefined/);
    }
    expect(cardArt('emblem', 'none', '#fff', '#000', '#888', 'u')).toBe('');
  });
});

describe('V17 catalog: legibility', () => {
  const felts = ITEMS.filter((i) => i.slot === 'felt');
  const pre = felts.filter((i) => !/^v1[237]-/.test(i.id));
  const sets = ITEMS.filter((i) => i.slot === 'balls');
  const body = (n: number, finish: string) => {
    const f = FINISHES[finish] ?? FINISHES.classic;
    const c = rgb(BALL_COLORS[n]);
    const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    return c.map((v) => Math.max(0, Math.min(255, (l + (v - l) * f.sat) * f.depth)));
  };
  it('keeps the new cloths in the shipped lightness range, darker at the edge', () => {
    const L = pre.map((f) => ratio('#000000', f.colors!.felt));
    for (const f of V17_FELTS) {
      const r = ratio('#000000', f.colors!.felt);
      expect(r, f.id).toBeGreaterThan(Math.min(...L) * 0.9);
      expect(r, f.id).toBeLessThan(Math.max(...L) * 1.1);
      expect(lum(rgb(f.colors!.dark)), f.id).toBeLessThan(lum(rgb(f.colors!.felt)));
    }
  });
  it('keeps white parts and the 8 readable on every new cloth, with every new finish', () => {
    const floor8 = Math.min(...pre.map((f) => ratio(BALL_COLORS[8], f.colors!.felt)));
    for (const f of V17_FELTS) {
      expect(ratio(BALL_COLORS[8], f.colors!.felt), `8 on ${f.id}`).toBeGreaterThanOrEqual(floor8);
      for (const s of sets) expect(ratio(ballSpec(s).band ?? '#fcfbf6', f.colors!.felt), `${s.id} band on ${f.id}`).toBeGreaterThanOrEqual(4.5);
    }
    // a new body colour is never lost against a new cloth any more than shipped body colours are against shipped
    // cloths (a flat-luminance floor: hue, the white rim and shading do the rest at render time)
    const shipped = sets.filter((s) => !/^v1[237]-/.test(s.id));
    let floor = 99;
    for (const s of shipped) for (const n of [1, 2, 3, 4, 5, 6, 7]) for (const f of pre) floor = Math.min(floor, ratio(body(n, s.pattern ?? 'classic'), f.colors!.felt));
    for (const b of V17_BALLS)
      for (const n of [1, 2, 3, 4, 5, 6, 7])
        for (const f of V17_FELTS) expect(ratio(body(n, b.pattern!), f.colors!.felt), `${b.id} ${n} on ${f.id}`).toBeGreaterThanOrEqual(Math.min(floor, 1.2) * 0.9);
  });
  it('prints numerals in ink on a bright disc on every new set', () => {
    for (const b of V17_BALLS) {
      const band = rgb(b.colors!.band);
      expect(luma(band), `${b.id} disc luminance`).toBeGreaterThanOrEqual(236);
      expect(ratio(band, [16, 14, 22]), `${b.id} numeral`).toBeGreaterThanOrEqual(14);
    }
  });
  it('keeps trims dark enough to frame the cloth and bright enough to be seen on the card', () => {
    for (const t of V17_TRIMS) {
      for (const k of ['wood', 'wood2', 'metal', 'dia']) expect(t.colors![k], `${t.id} ${k}`).toMatch(/^#[0-9a-f]{6}$/);
      expect(lum(rgb(t.colors!.wood2)), t.id).toBeLessThanOrEqual(lum(rgb(t.colors!.wood)));
      expect(ratio(t.colors!.metal, t.colors!.wood2), `${t.id} caps against the rail`).toBeGreaterThanOrEqual(2);
    }
  });

  const stats = new Map<string, { col: number[][]; white: number[][] }>();
  beforeAll(() => {
    const g = globalThis as unknown as { document?: unknown };
    if (!g.document) g.document = { createElement: () => ({ getContext: () => ({}), width: 0, height: 0 }) };
    for (const b of V17_BALLS) {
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
    for (const b of V17_BALLS)
      for (const det of [0, 1]) {
        const { col } = stats.get(`${b.id}|${det}|8`)!;
        expect(mean(col, luma), `${b.id} mean`).toBeLessThan(45);
        expect(Math.max(...col.map(luma)), `${b.id} peak`).toBeLessThan(75);
      }
  });
  it('keeps stripes distinct from solids and every ball nameable, at match and close-up detail', () => {
    for (const b of V17_BALLS)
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

describe('V17 collections', () => {
  it('has five outfits whose pieces are all V17 coin items, each in exactly one collection', () => {
    const mine = COLLECTIONS.filter((c) => c.ids.every((id) => id.startsWith('v17-')));
    expect(mine.length).toBe(5);
    const seen = new Set<string>();
    for (const c of mine) {
      expect(c.ids.length, c.id).toBeGreaterThanOrEqual(3);
      expect(c.name.length, c.id).toBeLessThanOrEqual(22);
      expect(c.blurb.length, c.id).toBeLessThanOrEqual(120);
      for (const id of c.ids) {
        const it = item(id);
        expect(it, id).toBeTruthy();
        expect(it!.price, id).toBeGreaterThan(0);
        expect(seen.has(id), `${id} listed twice`).toBe(false);
        seen.add(id);
      }
    }
  });
  it('places every coin cue, cloth and ball set in an outfit, and marks the whole drop as new', () => {
    for (const i of bought([...V17_CUES, ...V17_FELTS, ...V17_BALLS])) expect(collectionOf(i), i.id).toBeTruthy();
    for (const i of V17_ITEMS) {
      expect(isNewStock(i), i.id).toBe(true);
      expect(isNewest(i), `${i.id} (V20 is the newest drop)`).toBe(false);
    }
  });
});
