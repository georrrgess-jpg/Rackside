import { describe, it, expect, beforeAll } from 'vitest';
import { ITEMS, VENUES, item, type Item } from '../src/game/data';
import { V12_ITEMS, V12_CUES, V12_FELTS, V12_BALLS } from '../src/game/chapters-v12';
import { BALL_COLORS, BallPainter, FINISHES, V12_FINISHES, ballSpec } from '../src/render/balls';
import { WEAVES } from '../src/render/table';
import { tierOfPrice } from '../src/game/prices';
import { CUE_PATTERNS, V12_CUE_PATTERNS, V12_CUE_MATS, V12_CUE_GRIPS, cueMarkup, cueTier, cueBuildOf } from '../src/render/cuemodel';
import { swatch } from '../src/ui/screens';
import { tierOf } from '../src/features/shop';

// ---------------------------------------------------------------- colour maths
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
function lab(c: number[]): number[] {
  const [r, g, b] = c.map(lin);
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
const dE = (a: number[], b: number[]) => {
  const x = lab(a);
  const y = lab(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};
const luma = (c: ArrayLike<number>) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];

const all = ITEMS;
const sets = all.filter((i) => i.slot === 'balls');
const felts = all.filter((i) => i.slot === 'felt');
const cues = all.filter((i) => i.slot === 'cue');
const old = (i: Item) => !i.id.startsWith('v12-') && !i.id.startsWith('v13-') && !i.id.startsWith('v17-');

describe('V12 catalog: ids, slots, tiers', () => {
  it('ships 16 cues, 12 felts and 12 ball sets with stable v12- ids', () => {
    expect(V12_CUES.length).toBe(16);
    expect(V12_FELTS.length).toBe(12);
    expect(V12_BALLS.length).toBe(12);
    expect(V12_ITEMS.length).toBe(40);
    expect(V12_ITEMS.map((i) => i.id)).toEqual([
      'v12-cue-pixel-run', 'v12-cue-ladder-back', 'v12-cue-scale-model', 'v12-cue-bar-code', 'v12-cue-joker-lattice', 'v12-cue-tiger-maple', 'v12-cue-bolt-line', 'v12-cue-copper-braid',
      'v12-cue-rosewood-orbit', 'v12-cue-scale-armor', 'v12-cue-voltage', 'v12-cue-arcade-glass', 'v12-cue-flame-harlequin', 'v12-cue-twin-orbit', 'v12-cue-auction-lot', 'v12-cue-obsidian-helix',
      'v12-felt-graphite-check', 'v12-felt-fir-pinstripe', 'v12-felt-cocoa-cord', 'v12-felt-steel-houndstooth', 'v12-felt-aubergine-argyle', 'v12-felt-moss-basket', 'v12-felt-pewter-chevron',
      'v12-felt-hearth-tartan', 'v12-felt-ink-quilt', 'v12-felt-denim-slub', 'v12-felt-mulberry-velour', 'v12-felt-lagoon-moire',
      'v12-balls-checker-break', 'v12-balls-camo-hustle', 'v12-balls-candy-twist', 'v12-balls-halftone-pop', 'v12-balls-plaid-parlor', 'v12-balls-pin-meridian',
      'v12-balls-football-panel', 'v12-balls-carbon-weave', 'v12-balls-split-decision', 'v12-balls-carrara-hall', 'v12-balls-neon-edge', 'v12-balls-deep-field',
    ]);
    expect(new Set(all.map((i) => i.id)).size).toBe(all.length);
    expect(new Set(V12_ITEMS.map((i) => i.name)).size).toBe(V12_ITEMS.length);
    for (const n of V12_ITEMS.map((i) => i.name)) expect(all.filter((i) => i.slot !== 'chalk' && i.name === n).length, n).toBe(1);
    // wired into ITEMS, resolvable by id
    for (const i of V12_ITEMS) expect(item(i.id)).toBe(i);
  });
  it('sells every item for coins from an always-open venue', () => {
    for (const i of V12_ITEMS) {
      expect(i.price, i.id).toBeGreaterThan(0);
      expect(i.earn, i.id).toBeUndefined();
      expect(VENUES.find((v) => v.id === i.venue)?.xp, i.id).toBe(0);
      expect(i.desc.length, i.id).toBeGreaterThan(10);
    }
  });
  it('spreads each slot across common, rare, epic and legendary by the shop rule', () => {
    const tiers = (list: Item[]) => list.map(tierOf);
    for (const [list, want] of [[V12_CUES, [3, 5, 5, 3]], [V12_FELTS, [3, 4, 3, 2]], [V12_BALLS, [2, 4, 4, 2]]] as [Item[], number[]][]) {
      const t = tiers(list);
      expect(['common', 'rare', 'epic', 'legend'].map((k) => t.filter((x) => x === k).length)).toEqual(want);
    }
    for (const i of V12_ITEMS) {
      const p = i.price;
      expect(tierOf(i), i.id).toBe(tierOfPrice(p));
    }
    // sorted cheapest to dearest inside each slot, so shelves read as a ladder
    for (const list of [V12_CUES, V12_FELTS, V12_BALLS]) expect(list.map((i) => i.price)).toEqual([...list.map((i) => i.price)].sort((a, b) => a - b));
  });
});

describe('V12 catalog: render vocabulary', () => {
  it('uses only patterns, materials, grips, weaves and finishes the renderers draw', () => {
    for (const c of V12_CUES) {
      expect(CUE_PATTERNS as readonly string[], c.id).toContain(c.pattern);
      expect(['maple', 'ash', 'birch', 'walnut', 'ebony', 'lacquer', 'burl', 'zebra', 'koa', 'carbon', 'metal', 'glass', 'stone', 'teak', 'cedar', ...V12_CUE_MATS], c.id).toContain(c.mat);
      expect(['nylon', 'linen', 'leather', 'woven', 'rope', 'velvet', 'stacked', 'wrapless', ...V12_CUE_GRIPS], c.id).toContain(c.grip);
      for (const k of ['butt', 'wrap', 'shaft', 'accent', 'accent2']) expect(c.colors?.[k], `${c.id} ${k}`).toMatch(/^#[0-9a-f]{6}$/);
    }
    for (const f of V12_FELTS) {
      expect(WEAVES as readonly string[], f.id).toContain(f.pattern);
      expect(f.colors?.felt, f.id).toMatch(/^#[0-9a-f]{6}$/);
      expect(f.colors?.dark, f.id).toMatch(/^#[0-9a-f]{6}$/);
    }
    for (const b of V12_BALLS) {
      expect(FINISHES[b.pattern!], b.id).toBeTruthy();
      expect(V12_FINISHES as readonly string[], b.id).toContain(b.pattern);
      expect(ballSpec(b).finish).toBe(b.pattern);
      expect(b.colors?.band, b.id).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
  it('introduces every new pattern, material, grip, weave and finish at least once, with no repeats across V12 felts and sets', () => {
    for (const p of V12_CUE_PATTERNS) expect(V12_CUES.some((c) => c.pattern === p), p).toBe(true);
    for (const m of V12_CUE_MATS) expect(V12_CUES.some((c) => c.mat === m), m).toBe(true);
    for (const g of V12_CUE_GRIPS) expect(V12_CUES.some((c) => c.grip === g), g).toBe(true);
    expect(new Set(V12_FELTS.map((f) => f.pattern)).size).toBe(12);
    expect(new Set(V12_BALLS.map((b) => b.pattern)).size).toBe(12);
    for (const f of V12_FELTS) expect(felts.filter((o) => old(o) && o.pattern === f.pattern), f.id).toEqual([]);
    for (const b of V12_BALLS) expect(sets.filter((o) => old(o) && o.pattern === b.pattern), b.id).toEqual([]);
  });
  it('gives every cue a look no other cue has (pattern, material, grip, shaft, points, joint, sleeve)', () => {
    const key = (c: Item) => [c.pattern, c.mat, c.grip, c.shaft ?? '', c.points ?? 0, c.joint ?? '', c.sleeve ?? ''].join('|');
    const seen = new Map<string, string>();
    for (const c of cues) {
      const k = key(c);
      if (c.id.startsWith('v12-')) expect(seen.get(k), `${c.id} repeats ${seen.get(k)}`).toBeUndefined();
      seen.set(k, c.id);
    }
    // two V12 cues may share a pattern, never a pattern with the same palette
    const pal = new Map<string, string>();
    for (const c of V12_CUES) {
      const k = `${c.pattern}|${c.colors!.butt}|${c.colors!.accent}`;
      expect(pal.has(k), c.id).toBe(false);
      pal.set(k, c.id);
    }
  });
  it('draws every V12 cue and every new pattern differently from the plain fallback, without NaN', () => {
    const g = { len: 400, tipHalf: 3.6, buttHalf: 11, pad: 3 };
    const mk = (it: Item, pattern = it.pattern) => cueMarkup({ butt: it.colors!.butt, wrap: it.colors!.wrap, shaft: it.colors!.shaft, accent: it.colors!.accent, accent2: it.colors!.accent2 }, pattern, g, 'u', cueTier(it), cueBuildOf(it)).body;
    for (const c of V12_CUES) {
      const body = mk(c);
      expect(body, c.id).not.toMatch(/NaN|undefined/);
      expect(body.length, c.id).toBeGreaterThan(1500);
      if ((V12_CUE_PATTERNS as readonly string[]).includes(c.pattern!)) expect(body, `${c.id} pattern`).not.toBe(mk(c, 'no-such-pattern'));
      expect(mk(c, 'plain'), c.id).not.toBe(body);
    }
    // each new butt material and wrap changes the markup
    const base = V12_CUES[0];
    for (const m of V12_CUE_MATS) expect(cueMarkup({ butt: '#aa7733', wrap: '#332211', shaft: '#f0dcae', accent: '#fff' }, 'grain', g, 'u', 'standard', { mat: m }).body).not.toBe(cueMarkup({ butt: '#aa7733', wrap: '#332211', shaft: '#f0dcae', accent: '#fff' }, 'grain', g, 'u', 'standard', { mat: 'maple' }).body);
    for (const w of V12_CUE_GRIPS) expect(cueMarkup(base.colors as never, 'grain', g, 'u', 'standard', { grip: w }).body).toContain(w === 'cork' ? 'cor' : 'brd');
  });
  it('renders every V12 item through its swatch without throwing', () => {
    for (const i of V12_ITEMS) {
      const html = swatch(i);
      expect(html.length, i.id).toBeGreaterThan(20);
      expect(html, i.id).not.toMatch(/NaN|undefined/);
    }
    for (const b of V12_BALLS) expect(swatch(b)).toContain(`data-set="${b.id}"`);
    for (const f of V12_FELTS) expect(swatch(f)).toContain(f.colors!.felt);
  });
});

describe('V12 catalog: legibility', () => {
  const pre = felts.filter(old);
  const body = (n: number, finish: string) => {
    const f = FINISHES[finish] ?? FINISHES.classic;
    const c = rgb(BALL_COLORS[n]);
    const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    return c.map((v) => Math.max(0, Math.min(255, (l + (v - l) * f.sat) * f.depth)));
  };
  it('keeps the new cloths clear of every ball body, in every finish, no worse than the shipped cloths', () => {
    for (const set of sets) {
      const fin = set.pattern ?? 'classic';
      for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
        const floor = Math.min(...pre.map((f) => dE(body(n, fin), rgb(f.colors!.felt))));
        for (const f of V12_FELTS) expect(dE(body(n, fin), rgb(f.colors!.felt)), `${f.id} vs ${n} in ${set.id}`).toBeGreaterThanOrEqual(floor * 0.9);
      }
    }
    // the 8 keeps its luminance gap on every new cloth, and white parts keep theirs
    const floor8 = Math.min(...pre.map((f) => ratio(BALL_COLORS[8], f.colors!.felt)));
    for (const f of V12_FELTS) {
      expect(ratio(BALL_COLORS[8], f.colors!.felt), `8 on ${f.id}`).toBeGreaterThanOrEqual(floor8);
      for (const s of sets) expect(ratio(ballSpec(s).band ?? '#fcfbf6', f.colors!.felt), `${s.id} band on ${f.id}`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('keeps the new cloths in the shipped lightness range and weaves under 8% alpha', () => {
    const L = pre.map((f) => ratio('#000000', f.colors!.felt));
    for (const f of V12_FELTS) {
      const r = ratio('#000000', f.colors!.felt);
      expect(r, f.id).toBeGreaterThan(Math.min(...L) * 0.9);
      expect(r, f.id).toBeLessThan(Math.max(...L) * 1.1);
      const dark = rgb(f.colors!.dark);
      expect(lum(dark), f.id).toBeLessThan(lum(rgb(f.colors!.felt)));
    }
  });
  it('prints numerals in ink on a bright disc on every new set', () => {
    for (const b of V12_BALLS) {
      const band = rgb(b.colors!.band);
      const l = band[0] * 0.3 + band[1] * 0.59 + band[2] * 0.11;
      expect(l, `${b.id} disc luminance`).toBeGreaterThanOrEqual(236);
      expect(ratio(band, [16, 14, 22]), `${b.id} numeral`).toBeGreaterThanOrEqual(14);
    }
  });

  // the finish cube maps, baked headlessly through a stub canvas: [colour RGB, white RGB] per texel
  const stats = new Map<string, { col: number[][]; white: number[][] }>();
  beforeAll(() => {
    const g = globalThis as unknown as { document?: unknown };
    if (!g.document) g.document = { createElement: () => ({ getContext: () => ({}), width: 0, height: 0 }) };
    for (const b of V12_BALLS) {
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
  it('keeps the 8 ball clearly black under every new finish', () => {
    for (const b of V12_BALLS)
      for (const det of [0, 1]) {
        const { col } = stats.get(`${b.id}|${det}|8`)!;
        expect(mean(col, luma), `${b.id} mean`).toBeLessThan(45);
        expect(Math.max(...col.map(luma)), `${b.id} peak`).toBeLessThan(75);
      }
  });
  it('keeps stripes distinct from solids: white caps stay white and bands stay clearly coloured', () => {
    for (const b of V12_BALLS)
      for (const det of [0, 1])
        for (let n = 1; n <= 15; n++) {
          if (n === 8) continue;
          const { col, white } = stats.get(`${b.id}|${det}|${n}`)!;
          const wm = mean(white, luma);
          const cm = mean(col, luma);
          const tag = `${b.id} ball ${n} detail ${det}`;
          expect(wm, `${tag} white`).toBeGreaterThanOrEqual(206);
          expect(Math.min(...white.map(luma)), `${tag} darkest white`).toBeGreaterThanOrEqual(150);
          // the colour region never washes out toward the white region
          expect(ratio([cm, cm, cm], [wm, wm, wm]), `${tag} colour vs white`).toBeGreaterThanOrEqual(n === 1 || n === 9 ? 1.2 : 1.9);
          // every ball keeps its hue: solids and stripes stay saturated enough to name (the 8 is black)
          const mc = [0, 1, 2].map((k) => mean(col, (c) => c[k]));
          expect(Math.max(...mc) - Math.min(...mc), `${tag} chroma`).toBeGreaterThanOrEqual(n === 7 || n === 15 ? 25 : 60);
        }
  });
});
