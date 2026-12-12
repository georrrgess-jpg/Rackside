import { describe, it, expect, beforeEach } from 'vitest';
import { newSave } from '../src/game/save';
import { DEFAULT_EQUIPPED } from '../src/game/data';

const FALLBACK = DEFAULT_EQUIPPED.cue ?? 'cue-house';
import {
  COLOR_ROLES,
  PALETTES,
  METALLICS,
  PART_OPTIONS,
  PRESETS,
  SCHEMES,
  HEX,
  applyPreset,
  applyScheme,
  defaultDesign,
  deleteDesign,
  duplicateDesign,
  equipDesign,
  forgeDesign,
  heroSnap,
  lockedParts,
  newParts,
  newStore,
  presetOf,
  readStore,
  repairDesign,
  rollFrac,
  rollMatrix,
  storeOf,
  syncStudioItems,
  unlockCtx,
  unlockedCount,
  writeStore,
  type PartKey,
} from '../src/game/cuestudio';
import { customCues, cueLookFor } from '../src/features/studio';

beforeEach(() => syncStudioItems(undefined));

const rich = () => {
  const s = newSave(0);
  s.coins = 100000;
  s.xp = 9000;
  return s;
};
const swatchHexes = (role: (typeof COLOR_ROLES)[number]) => new Set([...PALETTES[role], ...METALLICS].map((w) => w.hex.toLowerCase()));
const PARTS = Object.keys(PART_OPTIONS) as PartKey[];

describe('V21 Cue Studio: presets and palettes', () => {
  it('every preset is a valid design made of real parts and role swatches', () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(8);
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
    for (const p of PRESETS) {
      const d = applyPreset(defaultDesign(), p);
      // repair is a no-op on a valid design
      expect(repairDesign(d)).toEqual(d);
      for (const k of PARTS) expect(PART_OPTIONS[k]).toContain(d[k]);
      for (const r of COLOR_ROLES) {
        expect(d.colors[r]).toMatch(HEX);
        expect(swatchHexes(r).has(d.colors[r].toLowerCase()), `${p.id}.${r}`).toBe(true);
      }
      expect(presetOf(p.id)).toBe(p);
    }
  });
  it('applying a preset keeps the name and does not share colour objects', () => {
    const d = { ...defaultDesign(), name: 'Mine' };
    const out = applyPreset(d, PRESETS[0]);
    expect(out.name).toBe('Mine');
    out.colors.butt = '#000000';
    expect(PRESETS[0].d.colors.butt).not.toBe('#000000');
  });
  it('most presets are free for a new player; the locked ones name their missing parts', () => {
    const c = unlockCtx(newSave(0));
    const locked = PRESETS.filter((p) => lockedParts(c, applyPreset(defaultDesign(), p)).length);
    expect(locked.length).toBeLessThanOrEqual(3);
    for (const p of locked) expect(lockedParts(c, applyPreset(defaultDesign(), p)).length).toBeGreaterThan(0);
  });
  it('palettes set every colour role from the role swatch lists', () => {
    expect(SCHEMES.length).toBeGreaterThanOrEqual(8);
    expect(new Set(SCHEMES.map((x) => x.id)).size).toBe(SCHEMES.length);
    for (const sc of SCHEMES) {
      const d = applyScheme(defaultDesign(), sc);
      expect(d.mat).toBe(defaultDesign().mat);
      for (const r of COLOR_ROLES) {
        expect(d.colors[r]).toMatch(HEX);
        expect(swatchHexes(r).has(d.colors[r].toLowerCase()), `${sc.id}.${r}`).toBe(true);
      }
      expect(d.colors).not.toBe(sc.c);
    }
  });
});

describe('V21 Cue Studio: delete and duplicate', () => {
  it('deletes a slot, its owned item and falls back from the equipped cue', () => {
    const s = rich();
    expect(forgeDesign(s, 0, { ...defaultDesign(1), name: 'Alpha' }).ok).toBe(true);
    expect(forgeDesign(s, 1, { ...defaultDesign(2), name: 'Beta' }).ok).toBe(true);
    expect(equipDesign(s, 0)).toBe(true);
    expect(s.equipped.cue).toBe('cs-1');
    expect(deleteDesign(s, 0, FALLBACK)).toBe(true);
    expect(storeOf(s).designs[0]).toBeNull();
    expect(s.owned).not.toContain('cs-1');
    expect(s.owned).toContain('cs-2');
    expect(s.equipped.cue).toBe(FALLBACK);
    // nothing to delete, or out of range
    expect(deleteDesign(s, 0, FALLBACK)).toBe(false);
    expect(deleteDesign(s, 9, FALLBACK)).toBe(false);
  });
  it('deleting the slot being edited drops its draft', () => {
    const s = rich();
    forgeDesign(s, 0, defaultDesign(1));
    const st = storeOf(s);
    st.cur = 0;
    st.draft = { ...defaultDesign(1), name: 'Draft' };
    writeStore(s, st);
    deleteDesign(s, 0, FALLBACK);
    expect(storeOf(s).draft).toBeNull();
  });
  it('duplicates into the first empty slot as an unforged draft', () => {
    const s = rich();
    forgeDesign(s, 0, { ...defaultDesign(1), name: 'Midnight Viper X' });
    const to = duplicateDesign(s, 0);
    expect(to).toBe(1);
    const st = storeOf(s);
    expect(st.cur).toBe(1);
    expect(st.designs[1]).toBeNull();
    expect(st.draft?.name.endsWith(' II')).toBe(true);
    expect(st.draft!.name.length).toBeLessThanOrEqual(18);
    expect(st.draft?.mat).toBe(st.designs[0]?.mat);
    expect(s.owned).not.toContain('cs-2');
    // an empty source or a full rack
    expect(duplicateDesign(s, 2)).toBe(-1);
    forgeDesign(s, 1, defaultDesign(2));
    forgeDesign(s, 2, defaultDesign(3));
    expect(duplicateDesign(s, 0)).toBe(-1);
  });
});

describe('V21 Cue Studio: store migration', () => {
  it('a V20 store reads with defensive V21 defaults', () => {
    const v20 = { v: 1, slots: 3, designs: [defaultDesign(1), null, null], forges: 1, seen: true, cur: 0, draft: null };
    const st = readStore(v20);
    expect(st.guided).toBe(true); // someone who already forged skips the guide
    expect(st.known).toBe(-1); // no "new parts" badge until counted once
    const never = readStore({ v: 1, slots: 3, designs: [null, null, null], forges: 0, seen: false, cur: 0, draft: null });
    expect(never.guided).toBe(false);
    expect(newStore().guided).toBe(false);
    for (const k of [-5, 'x', NaN, Infinity]) expect(readStore({ known: k }).known).toBe(-1);
    expect(readStore({ known: 12, guided: true }).known).toBe(12);
  });
  it('counts new parts only after the first count, never negative', () => {
    const s = rich();
    expect(newParts(s)).toBe(0);
    const st = storeOf(s);
    const n = unlockedCount(unlockCtx(s));
    st.known = n - 4;
    writeStore(s, st);
    expect(newParts(s)).toBe(4);
    st.known = n + 10;
    writeStore(s, st);
    expect(newParts(s)).toBe(0);
  });
});

describe('V21 Cue Studio: turntable roll math', () => {
  const HERO = 0.9;
  it('the roll fraction is 0 at the hero angle and wraps every half turn', () => {
    expect(rollFrac(HERO, HERO)).toBeCloseTo(0);
    expect(rollFrac(HERO + Math.PI / 2, HERO)).toBeCloseTo(0.5);
    expect(rollFrac(HERO + Math.PI * 3.25, HERO)).toBeCloseTo(0.25);
    expect(rollFrac(HERO - Math.PI / 4, HERO)).toBeCloseTo(0.75);
    for (const r of [-20, -3.3, 0, 1, 7.7, 50]) {
      const f = rollFrac(r, HERO);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
    }
  });
  it('snaps to the nearest hero angle', () => {
    expect(heroSnap(HERO + 0.4, HERO)).toBeCloseTo(HERO);
    expect(heroSnap(HERO + Math.PI - 0.4, HERO)).toBeCloseTo(HERO + Math.PI);
    expect(heroSnap(HERO - Math.PI * 2 - 0.2, HERO)).toBeCloseTo(HERO - Math.PI * 2);
    expect(rollFrac(heroSnap(5.5, HERO), HERO) % 1).toBeCloseTo(0);
  });
  it('the shear scrolls by frac of the taper and two copies tile without a seam', () => {
    const a = 11;
    const b = -0.004;
    const apply = (m: number[], x: number, y: number) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
    rollMatrix(0, a, b).forEach((v, i) => expect(v).toBeCloseTo([1, 0, 0, 1, 0, 0][i]));
    for (const f of [0.1, 0.37, 0.8]) {
      const m = rollMatrix(f, a, b);
      const m1 = rollMatrix(f - 1, a, b);
      for (const x of [0, 120, 400]) {
        const half = a + b * x;
        // x is untouched, y moves by frac of the full face (2 * half thickness)
        expect(apply(m, x, 0)[0]).toBeCloseTo(x);
        expect(apply(m, x, 0)[1]).toBeCloseTo(2 * f * half);
        // the second copy sits exactly one face height behind: no gap, no overlap
        expect(apply(m, x, 0)[1] - apply(m1, x, 0)[1]).toBeCloseTo(2 * half);
      }
    }
  });
});

describe('V21 Cue Studio: Collection Studio shows custom cues', () => {
  it('lists owned designs and previews their full build', () => {
    const s = rich();
    const d = { ...defaultDesign(1), name: 'Carbon Six', shaft: 'carbon' as const, points: 6 as const, joint: 'brass' as const, sleeve: 'stack' as const };
    // a forged rack (written directly: the build uses collected parts)
    const st = storeOf(s);
    st.designs = [d, defaultDesign(2), null];
    st.forges = 2;
    writeStore(s, st);
    s.owned.push('cs-1', 'cs-2');
    syncStudioItems(s.ext['cue-studio']);
    deleteDesign(s, 1, FALLBACK);
    const mine = customCues(s);
    expect(mine.map((it) => it.id)).toEqual(['cs-1']);
    expect(mine[0].name).toBe('Carbon Six');
    const look = cueLookFor('cs-1');
    expect(look.shaftKind).toBe('carbon');
    expect(look.points).toBe(6);
    expect(look.joint).toBe('brass');
    expect(look.sleeve).toBe('stack');
    expect(look.butt).toBe(d.colors.butt);
    // a stock cue has no studio build
    expect(cueLookFor(FALLBACK).joint).toBeUndefined();
  });
});
