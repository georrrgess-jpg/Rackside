/** V27 menus: screen swaps keep heavy work out of the tap (no browser). */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { enterScreen, LAZY_MS } from '../src/ui/fx';

const src = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

const timers: [() => void, number][] = [];
beforeAll(() => {
  (globalThis as unknown as { window: unknown }).window ??= {};
  (globalThis as unknown as { window: { setTimeout: unknown } }).window.setTimeout = (fn: () => void, ms: number) => {
    timers.push([fn, ms]);
    return timers.length;
  };
  (globalThis as unknown as { performance: unknown }).performance ??= { now: () => Date.now() };
});

function fakeRoot(screen: string) {
  const set = new Set<string>();
  const sc = {
    classList: { add: (...c: string[]) => c.forEach((x) => set.add(x)), remove: (...c: string[]) => c.forEach((x) => set.delete(x)), contains: (c: string) => set.has(c) },
    get offsetWidth() {
      return 0;
    },
  };
  const root = { dataset: { screen }, querySelector: () => sc };
  return { root: root as unknown as HTMLElement, set };
}

describe('V27: lazy far sections through the slide', () => {
  it('a screen that opens at its top is lazy until it has settled, then builds in full', () => {
    timers.length = 0;
    const { root, set } = fakeRoot('shop');
    enterScreen(root, false, 'right', { lazy: true });
    expect(set.has('cv-lazy')).toBe(true);
    const lift = timers.find(([, ms]) => ms === LAZY_MS);
    expect(lift).toBeTruthy();
    // past the slide and its card deal
    expect(LAZY_MS).toBeGreaterThanOrEqual(600);
    lift![0]();
    expect(set.has('cv-lazy')).toBe(false);
  });
  it('a restored scroll position (lazy off) and Reduced Motion never go lazy', () => {
    const a = fakeRoot('shop');
    enterScreen(a.root, false, 'right');
    expect(a.set.has('cv-lazy')).toBe(false);
    const b = fakeRoot('shop');
    enterScreen(b.root, true, 'right', { lazy: true });
    expect(b.set.has('cv-lazy')).toBe(false);
  });
  it('the lazy rule is content-visibility auto on the far Shop shelves and the off-screen spotlight slides', () => {
    const css = src('src/styles.css');
    const rule = css.slice(css.indexOf('.screen.cv-lazy .sp-body'));
    expect(rule).toMatch(/\.sp-slide:not\(\.on\)/);
    expect(rule).toMatch(/content-visibility:\s*auto/);
    expect(rule).toMatch(/contain-intrinsic-size:\s*auto/);
  });
  it('app.ts asks for lazy only when no scroll position is restored', () => {
    expect(src('src/app.ts')).toMatch(/enterScreen\(this\.root, reduced, dir, \{ lazy: !\(restore && mem\) \}\)/);
  });
});

describe('V27: no forced layout in the tap', () => {
  it('the outgoing loop hold lands a frame later (.leave-hold), not with .leaving', () => {
    const css = src('src/styles.css');
    expect(css).toMatch(/\.screen\.leave-hold \*,/);
    expect(css).not.toMatch(/\.screen\.leaving \*,/);
    expect(src('src/ui/fx.ts')).toMatch(/requestAnimationFrame\(\(\) => window\.setTimeout\(\(\) => old\.isConnected && old\.classList\.add\('leave-hold'\), 0\)\)/);
  });
  it("the wallet glide measures in the first frame's rAF, not in the tap", () => {
    const fx = src('src/ui/fx.ts');
    const head = fx.slice(fx.indexOf('const headerIn'), fx.indexOf('for (const el of parts)'));
    expect(head).toMatch(/const glide = \(\): void =>/);
    expect(head).toMatch(/requestAnimationFrame\(glide\)/);
    // the rect reads sit inside glide only
    expect(head.indexOf('getBoundingClientRect')).toBeGreaterThan(head.indexOf('const glide'));
  });
  it('Studio ball swatches wait out a screen slide', () => {
    const st = src('src/features/studio.ts');
    const pump = st.slice(st.indexOf('function pumpSwatches'), st.indexOf('export function paintBallSwatches'));
    expect(pump).toMatch(/if \(menuBusy\(\)\)/);
  });
  it('a Shop that opens at its top skips the in-tap card fill (no rect reads)', () => {
    const sh = src('src/features/shop.ts');
    expect(sh).toMatch(/if \(top \|\| n >= 8 \|\| !cardBaked/);
  });
});
