import { describe, expect, it } from 'vitest';
import { SPOTS, spotRead, type ShotRead } from '../scripts/rival-spots';
import { V8_RIVALS } from '../src/game/chapters8';

/**
 * Cheap seeded spot checks for the V8 rival profiles. The full measurement (racks against
 * fixed references, difficulty order, accessibility) lives in scripts/rival-check.ts and
 * docs/v8-rivals.json; these pin the style differences that make same-venue rivals distinct.
 */
const SEEDS = [101, 202, 303];
const cache = new Map<string, ShotRead[]>();
function reads(id: string, spot: string): ShotRead[] {
  const key = id + '@' + spot;
  let r = cache.get(key);
  if (!r) {
    const s = SPOTS.find((x) => x.id === spot)!;
    const prof = V8_RIVALS.find((x) => x.id === id)!.ai;
    r = SEEDS.map((sd) => spotRead(s, prof, sd, false));
    cache.set(key, r);
  }
  return r;
}
type Kind = 'bank' | 'combo' | 'safety' | 'kick';
const is = (x: ShotRead, k: Kind) =>
  k === 'safety' ? x.safety : k === 'combo' ? !!x.combo : k === 'bank' ? x.bank && !x.safety : x.kind === 'kick';
const count = (id: string, spot: string, k: Kind) => reads(id, spot).filter((x) => is(x, k)).length;
const pow = (id: string, spot: string) => reads(id, spot).reduce((a, x) => a + x.pow, 0) / SEEDS.length;

/** a plays `k` on most seeds; b never does. */
function prefers(spot: string, a: string, b: string, k: Kind) {
  it(`${a} plays ${k} on ${spot}, ${b} does not`, () => {
    expect(count(a, spot, k)).toBeGreaterThanOrEqual(2);
    expect(count(b, spot, k)).toBe(0);
  });
}
/** a strikes clearly harder than b on the same spot. */
function harder(spot: string, a: string, b: string) {
  it(`${a} strikes harder than ${b} on ${spot}`, () => {
    expect(pow(a, spot)).toBeGreaterThan(pow(b, spot) + 0.02);
  });
}

describe('V8 rival spot checks', () => {
  it('every V8 venue has three rivals with profiles', () => {
    const venues = new Set(V8_RIVALS.map((r) => r.venue));
    expect(venues.size).toBe(8);
    for (const v of venues) expect(V8_RIVALS.filter((r) => r.venue === v)).toHaveLength(3);
  });

  describe('Maple Rec', () => {
    prefers('bank-early', 'benny', 'nell', 'bank');
    prefers('bank-early', 'nell', 'benny', 'kick');
    harder('open-pot', 'benny', 'nell');
  });
  describe('Bowling Annex', () => {
    prefers('combo-look', 'milo', 'kitra', 'combo');
    prefers('combo-look', 'milo', 'piper', 'combo');
    harder('open-pot', 'kitra', 'milo');
  });
  describe('Brickworks', () => {
    prefers('safety-mid', 'vera', 'rue', 'safety');
    prefers('safety-mid', 'vera', 'cal', 'safety');
    harder('open-pot', 'vera', 'cal');
  });
  describe('Sunset Motel', () => {
    prefers('bank-early', 'marcel', 'skye', 'bank');
    prefers('safety-sunset', 'tali', 'skye', 'safety');
    harder('open-pot', 'marcel', 'skye');
  });
  describe('Cedar Lodge', () => {
    prefers('safety-mid', 'rhea', 'anton', 'safety');
    prefers('safety-mid', 'rhea', 'hollis', 'safety');
    prefers('safety-late', 'rhea', 'anton', 'safety');
  });
  describe('Marble Gallery', () => {
    prefers('combo-look', 'ivo', 'dahlia', 'combo');
    prefers('combo-look', 'ivo', 'zuri', 'combo');
    harder('open-pot', 'ivo', 'dahlia');
  });
  describe('Seabreak Ferry', () => {
    prefers('safety-late', 'bram', 'lark', 'safety');
    prefers('safety-late', 'uma', 'lark', 'safety');
    prefers('bank-late', 'lark', 'uma', 'bank');
  });
  describe('Gilded Hotel', () => {
    prefers('bank-late', 'dorian', 'celeste', 'bank');
    prefers('combo-look', 'esme', 'celeste', 'combo');
    harder('open-pot', 'dorian', 'celeste');
  });
});
