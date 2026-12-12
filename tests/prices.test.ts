import { describe, it, expect } from 'vitest';
import { ITEMS } from '../src/game/data';
import { raiseAll, LEGACY_PRICE, PRICE_EXEMPT, PRICE_FINAL, STARTER_CAP, STARTER_LEGACY_MAX, TIER_EDGE, CUE_EDGE, raiseFactor, raisePrice, tierOfPrice } from '../src/game/prices';

const coin = ITEMS.filter((i) => i.price > 0);
// the V20 shop catalog is authored on the final scale (PRICE_FINAL) and is never raised
const raised = coin.filter((i) => !PRICE_EXEMPT(i.id) && !PRICE_FINAL(i.id));

describe('V17 price scale: the function', () => {
  it('raises every coin price, by more at higher tiers, in round numbers', () => {
    for (const p of [25, 50, 100, 150, 200, 250, 300, 399, 400, 600, 799, 800, 1200, 1499, 1500, 3000, 6000]) {
      const n = raisePrice(p);
      expect(n, `${p}`).toBeGreaterThan(p);
      expect(n % 25, `${p} round`).toBe(0);
      if (n >= 1000) expect(n % 50, `${p} round`).toBe(0);
    }
    expect(raiseFactor(100)).toBeLessThan(raiseFactor(500));
    expect(raiseFactor(500)).toBeLessThan(raiseFactor(1000));
    expect(raiseFactor(1000)).toBeLessThan(raiseFactor(2000));
    // +35% to +60%: classic at the low end, legendary at the high end
    expect(raiseFactor(100)).toBeCloseTo(1.38, 2);
    expect(raiseFactor(5000)).toBeCloseTo(1.6, 2);
  });
  it('leaves free defaults and earned items alone, and never reorders prices', () => {
    expect(raisePrice(0)).toBe(0);
    expect(raisePrice(-1)).toBe(-1);
    let prev = 0;
    for (let p = 25; p <= 8000; p += 25) {
      const n = raisePrice(p);
      expect(n, `${p}`).toBeGreaterThanOrEqual(prev);
      prev = n;
    }
  });
  it('moves the shelf-tier and cue-material edges with the same function, so no item changes shelf', () => {
    expect(TIER_EDGE.rare).toBe(raisePrice(400));
    expect(TIER_EDGE.epic).toBe(raisePrice(800));
    expect(TIER_EDGE.legend).toBe(raisePrice(1500));
    expect(CUE_EDGE.standard).toBe(raisePrice(300));
    expect(CUE_EDGE.premium).toBe(raisePrice(600));
    expect(CUE_EDGE.legendary).toBe(raisePrice(1000));
    const old = (p: number) => (p >= 1500 ? 'legend' : p >= 800 ? 'epic' : p >= 400 ? 'rare' : 'common');
    for (let p = 25; p <= 8000; p += 25) expect(tierOfPrice(raisePrice(p)), `${p}`).toBe(old(p));
  });
});

describe('V17 price scale: the shipped catalog', () => {
  it('raised every purchasable item, and the only items sold at their authored price are the V17 catalog', () => {
    expect(raised.length).toBeGreaterThan(150);
    for (const i of raised) {
      const was = LEGACY_PRICE.get(i.id);
      expect(was, `${i.id} legacy price recorded`).toBeGreaterThan(0);
      expect(i.price, i.id).toBeGreaterThan(was!);
      expect(i.price, i.id).toBe(raisePrice(was!));
    }
    // the V17 catalog is authored on the first new scale, so it only gets the across-the-board raise
    for (const i of coin.filter((x) => PRICE_EXEMPT(x.id))) {
      expect(i.id.startsWith('v17-'), i.id).toBe(true);
      expect(LEGACY_PRICE.get(i.id), i.id).toBeGreaterThan(0);
      expect(i.price, i.id).toBe(raiseAll(LEGACY_PRICE.get(i.id)!));
    }
    // the average rise is now about +70% (classic) to +100% (legendary) over the pre-V17 prices (V17: x1.4-1.6, then x1.25 on everything), and grows from classic to legendary
    const byTier = new Map<string, number[]>();
    for (const i of raised) {
      const t = tierOfPrice(i.price);
      byTier.set(t, [...(byTier.get(t) ?? []), i.price / LEGACY_PRICE.get(i.id)! - 1]);
    }
    const avg = (t: string) => byTier.get(t)!.reduce((a, b) => a + b, 0) / byTier.get(t)!.length;
    for (const t of ['common', 'rare', 'epic', 'legend']) {
      expect(avg(t), t).toBeGreaterThanOrEqual(0.7);
      expect(avg(t), t).toBeLessThanOrEqual(1.05);
    }
    expect(avg('common')).toBeLessThan(avg('rare'));
    expect(avg('rare')).toBeLessThan(avg('epic'));
    expect(avg('epic')).toBeLessThan(avg('legend'));
  });
  it('never puts a price on an earned item, or on a free default', () => {
    for (const i of ITEMS.filter((x) => x.earn)) expect(i.price, i.id).toBeLessThanOrEqual(0);
    for (const i of ITEMS.filter((x) => x.price < 0)) expect(i.price, i.id).toBe(-1);
    for (const i of ITEMS.filter((x) => x.price <= 0)) expect(LEGACY_PRICE.has(i.id), i.id).toBe(false);
  });
  it('keeps the starter pieces within reach of the first racks', () => {
    for (const i of raised.filter((x) => LEGACY_PRICE.get(x.id)! <= STARTER_LEGACY_MAX)) expect(i.price, i.id).toBeLessThanOrEqual(STARTER_CAP);
    // the cheapest thing in the shop is still a first-rack purchase (two wins pay 250)
    expect(Math.min(...coin.map((i) => i.price))).toBeLessThanOrEqual(250);
  });
  it('prices rise by tier within each slot on average, and a tier is the same shelf as before', () => {
    for (const slot of ['cue', 'felt', 'balls', 'trim', 'chalk', 'ferrule'] as const) {
      const mean = (t: string) => {
        const l = coin.filter((i) => i.slot === slot && tierOfPrice(i.price) === t).map((i) => i.price);
        return l.length ? l.reduce((a, b) => a + b, 0) / l.length : NaN;
      };
      const seq = ['common', 'rare', 'epic', 'legend'].map(mean).filter((m) => !Number.isNaN(m));
      for (let k = 1; k < seq.length; k++) expect(seq[k], `${slot} tier ${k}`).toBeGreaterThan(seq[k - 1]);
    }
    for (const i of raised) {
      const was = LEGACY_PRICE.get(i.id)!;
      const t = was >= 1500 ? 'legend' : was >= 800 ? 'epic' : was >= 400 ? 'rare' : 'common';
      expect(tierOfPrice(i.price), i.id).toBe(t);
    }
  });
});
