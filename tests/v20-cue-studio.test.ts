import { describe, it, expect, beforeEach } from 'vitest';
import { newSave, repair } from '../src/game/save';
import { ITEMS, item, tipColor, ferruleColor } from '../src/game/data';
import { equip, applyLoadout, saveLoadout } from '../src/game/economy';
import { cueTier } from '../src/render/cuemodel';
import {
  FREE_SLOTS,
  MAX_SLOTS,
  NAME_MAX,
  SLOT_PRICES,
  FORGE_MAX,
  MATS,
  PATTERNS,
  GRIPS,
  METALLICS,
  buySlot,
  cleanName,
  customLook,
  defaultDesign,
  designItem,
  equipDesign,
  forgeDesign,
  forgeLines,
  forgePrice,
  inspire,
  isCustomId,
  lockedParts,
  partLock,
  readStore,
  repairDesign,
  storeOf,
  swatchLock,
  syncStudioItems,
  unlockCtx,
  writeStore,
  type CueDesign,
} from '../src/game/cuestudio';

const fresh = () => {
  const s = newSave(0);
  syncStudioItems(undefined);
  return s;
};

beforeEach(() => syncStudioItems(undefined));

describe('V20 Cue Studio: design validation and repair', () => {
  it('repairs a malformed store to safe defaults', () => {
    for (const raw of [null, 5, 'x', [], { slots: 'many', designs: 'no', forges: -4 }]) {
      const st = readStore(raw);
      expect(st.slots).toBe(FREE_SLOTS);
      expect(st.designs).toHaveLength(FREE_SLOTS);
      expect(st.designs.every((d) => d === null)).toBe(true);
      expect(st.forges).toBe(0);
    }
    const st = readStore({ slots: 99, designs: [{}, 3, { mat: 'unobtainium' }], cur: 42 });
    expect(st.slots).toBe(MAX_SLOTS);
    expect(st.designs).toHaveLength(MAX_SLOTS);
    expect(st.designs[0]?.mat).toBe(defaultDesign().mat);
    expect(st.designs[1]).toBeNull();
    expect(st.designs[2]?.mat).toBe(defaultDesign().mat);
    expect(st.cur).toBe(MAX_SLOTS - 1);
    // a store with designs has been forged at least once (no second free forge)
    expect(st.forges).toBe(1);
  });
  it('keeps only known parts and #rrggbb colours', () => {
    const d = repairDesign({ name: 'Ok', mat: 'koa', pattern: 'crown', grip: 'gator', shaft: 'laser', points: 5, joint: 'gold', sleeve: 'stack', trim: 'gold', colors: { butt: '#ABCDEF', wrap: 'red', accent: '#12345', tip: '#00ff00' } })!;
    expect(d.mat).toBe('koa');
    expect(d.pattern).toBe('crown');
    expect(d.grip).toBe('gator');
    expect(d.shaft).toBe('maple');
    expect(d.points).toBe(4);
    expect(d.joint).toBe('steel');
    expect(d.sleeve).toBe('stack');
    expect(d.trim).toBe('gold');
    expect(d.colors.butt).toBe('#abcdef');
    expect(d.colors.wrap).toBe(defaultDesign().colors.wrap);
    expect(d.colors.accent).toBe(defaultDesign().colors.accent);
    expect(d.colors.tip).toBe('#00ff00');
  });
  it('sanitises names', () => {
    expect(cleanName('<b>Viper</b>"&\'', 'x')).toBe('bViper/b');
    expect(cleanName('   ', 'Fallback')).toBe('Fallback');
    expect(cleanName('A\n\tB   C', 'x')).toBe('A B C');
    expect(cleanName('x'.repeat(40), 'x').length).toBe(NAME_MAX);
    expect(cleanName(42, 'Num')).toBe('Num');
  });
  it('offers every renderer part list', () => {
    expect(MATS).toContain('ebony');
    expect(MATS).toContain('obsidian');
    expect(PATTERNS[0]).toBe('classic');
    expect(PATTERNS).toContain('ripple');
    expect(PATTERNS).not.toContain('plain');
    expect(GRIPS).toContain('python');
    expect(new Set(MATS).size).toBe(MATS.length);
  });
});

describe('V20 Cue Studio: unlocks', () => {
  it('starts with a free base set and locks the rest', () => {
    const c = unlockCtx(fresh());
    expect(partLock(c, 'mat', 'walnut').open).toBe(true);
    expect(partLock(c, 'pattern', 'classic').open).toBe(true);
    expect(partLock(c, 'grip', 'leather').open).toBe(true);
    const koa = partLock(c, 'mat', 'koa');
    expect(koa.open).toBe(false);
    expect(koa.via?.slot).toBe('cue');
    expect(koa.how).toMatch(/Own a cue/);
  });
  it('owning a cue unlocks the parts it uses', () => {
    const s = fresh();
    const cue = ITEMS.find((i) => i.slot === 'cue' && i.mat === 'koa' && i.pattern && !['classic', 'bands', 'rings', 'stripe', 'dots', 'chevron'].includes(i.pattern))!;
    expect(cue).toBeTruthy();
    expect(partLock(unlockCtx(s), 'pattern', cue.pattern!).open).toBe(false);
    s.owned.push(cue.id);
    const c = unlockCtx(s);
    expect(partLock(c, 'mat', 'koa').open).toBe(true);
    expect(partLock(c, 'pattern', cue.pattern!).open).toBe(true);
  });
  it('gold trim is a Ranked exclusive and rare metallics need a level or rank', () => {
    const s = fresh();
    expect(partLock(unlockCtx(s), 'trim', 'gold')).toMatchObject({ open: false, exclusive: true });
    s.ranked.tiers = ['chalk', 'hustler', 'shark'];
    expect(partLock(unlockCtx(s), 'trim', 'gold').open).toBe(true);
    const rose = METALLICS.find((m) => m.name === 'Rose gold')!;
    expect(swatchLock(unlockCtx(s), rose).open).toBe(false);
    s.xp = 1_000_000;
    expect(swatchLock(unlockCtx(s), rose).open).toBe(true);
    expect(swatchLock(unlockCtx(s), METALLICS[0]).open).toBe(true);
  });
  it('inspire only uses unlocked parts', () => {
    const c = unlockCtx(fresh());
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 40; i++) expect(lockedParts(c, inspire(c, rnd))).toEqual([]);
  });
});

describe('V20 Cue Studio: prices', () => {
  it('first forge is free, later forges scale with the parts', () => {
    const st = readStore(undefined);
    const base = defaultDesign();
    expect(forgePrice(st, base)).toBe(0);
    st.forges = 1;
    const p0 = forgePrice(st, base);
    expect(p0).toBeGreaterThanOrEqual(100);
    const fancy: CueDesign = { ...base, mat: 'koa', pattern: 'crown', grip: 'gator', shaft: 'carbon', sleeve: 'checker', trim: 'gold', points: 6, joint: 'ivory', colors: { ...base.colors, accent: '#e8c25a', accent2: '#eef3ff' } };
    const p1 = forgePrice(st, fancy);
    expect(p1).toBeGreaterThan(p0);
    expect(p1).toBeLessThanOrEqual(FORGE_MAX);
    expect(forgeLines(fancy).reduce((a, l) => a + l.coins, 0)).toBeGreaterThan(forgeLines(base).reduce((a, l) => a + l.coins, 0));
  });
  it('stays well under shop cue prices and slots cost more each time', () => {
    const shop = ITEMS.filter((i) => i.slot === 'cue' && i.price > 0).map((i) => i.price).sort((a, b) => a - b);
    const median = shop[shop.length >> 1];
    expect(FORGE_MAX).toBeLessThan(median);
    for (let i = 1; i < SLOT_PRICES.length; i++) expect(SLOT_PRICES[i]).toBeGreaterThan(SLOT_PRICES[i - 1]);
    expect(SLOT_PRICES.length).toBe(MAX_SLOTS - FREE_SLOTS);
  });
  it('buys slots up to the cap', () => {
    const s = fresh();
    s.coins = 100_000;
    for (let i = FREE_SLOTS; i < MAX_SLOTS; i++) expect(buySlot(s).ok).toBe(true);
    expect(buySlot(s).ok).toBe(false);
    expect(storeOf(s).slots).toBe(MAX_SLOTS);
    expect(s.coins).toBe(100_000 - SLOT_PRICES.reduce((a, b) => a + b, 0));
  });
});

describe('V20 Cue Studio: forge, synthetic items and equip', () => {
  it('forges into a resolvable cue item without touching the catalog', () => {
    const s = fresh();
    const n = ITEMS.length;
    const d = { ...defaultDesign(), name: 'Night Viper' };
    const r = forgeDesign(s, 0, d);
    expect(r).toMatchObject({ ok: true, price: 0, id: 'cs-1' });
    expect(ITEMS.length).toBe(n);
    expect(ITEMS.some((i) => i.id === 'cs-1')).toBe(false);
    const it = item('cs-1')!;
    expect(it).toMatchObject({ slot: 'cue', price: -1, name: 'Night Viper', mat: d.mat, grip: d.grip });
    expect(isCustomId(it.id)).toBe(true);
    expect(s.owned).toContain('cs-1');
    expect(tipColor('cs-1', null)).toBe(d.colors.tip);
    expect(ferruleColor('cs-1', null)).toBe(d.colors.ferrule);
    // a second forge is paid
    s.coins = 0;
    expect(forgeDesign(s, 1, { ...d, mat: 'ash' })).toMatchObject({ ok: false, reason: 'coins' });
  });
  it('refuses locked parts', () => {
    const s = fresh();
    s.coins = 10_000;
    const r = forgeDesign(s, 0, { ...defaultDesign(), mat: 'koa' });
    expect(r).toMatchObject({ ok: false, reason: 'locked' });
    expect(s.coins).toBe(10_000);
    expect(item('cs-1')).toBeUndefined();
  });
  it('trim sets the render tier and the match look carries the build', () => {
    expect(cueTier(designItem({ ...defaultDesign(), trim: 'gold' }, 0))).toBe('legendary');
    expect(cueTier(designItem({ ...defaultDesign(), trim: 'pearl' }, 0))).toBe('premium');
    expect(cueTier(designItem({ ...defaultDesign(), trim: 'plain' }, 0))).toBe('basic');
    const it = designItem({ ...defaultDesign(), shaft: 'carbon', points: 6, joint: 'brass', sleeve: 'checker' }, 2);
    expect(it.id).toBe('cs-3');
    expect(customLook(it)).toMatchObject({ shaftKind: 'carbon', points: 6, joint: 'brass', sleeve: 'checker' });
    expect(designItem({ ...defaultDesign(), pattern: 'classic' }, 0).pattern).toBeUndefined();
  });
  it('equips everywhere cues are resolved and survives a save round trip', () => {
    const s = fresh();
    forgeDesign(s, 0, { ...defaultDesign(), name: 'Round Trip' });
    expect(equipDesign(s, 0)).toBe(true);
    expect(s.equipped.cue).toBe('cs-1');
    expect(equipDesign(s, 1)).toBe(false);
    // the generic equip and loadouts accept it too
    const s2 = equip({ ...s, equipped: { ...s.equipped, cue: 'cue-house' } }, 'cs-1');
    expect(s2.equipped.cue).toBe('cs-1');
    const withLo = saveLoadout(s, 0, 'Custom look');
    expect(withLo.loadouts[0].eq.cue).toBe('cs-1');
    expect(applyLoadout({ ...withLo, equipped: { ...withLo.equipped, cue: 'cue-house' } }, 0).save.equipped.cue).toBe('cs-1');
    // reload: repair keeps the design, the ownership and the equipped cue
    const json = JSON.parse(JSON.stringify({ ...withLo, live: null }));
    syncStudioItems(undefined);
    const { save } = repair(json);
    expect(save.equipped.cue).toBe('cs-1');
    expect(save.owned).toContain('cs-1');
    expect(save.loadouts[0].eq.cue).toBe('cs-1');
    expect(item('cs-1')?.name).toBe('Round Trip');
  });
  it('a save whose studio data is gone falls back to the house cue', () => {
    const s = fresh();
    forgeDesign(s, 0, defaultDesign());
    equipDesign(s, 0);
    const json = JSON.parse(JSON.stringify({ ...s, live: null }));
    delete json.ext['cue-studio'];
    const { save } = repair(json);
    expect(save.equipped.cue).toBe('cue-house');
    expect(save.owned).not.toContain('cs-1');
  });
  it('writes the store through ext and republishes items', () => {
    const s = fresh();
    const st = storeOf(s);
    st.designs[1] = { ...defaultDesign(2), name: 'Direct' };
    writeStore(s, st);
    expect(item('cs-2')?.name).toBe('Direct');
    expect(readStore(s.ext['cue-studio']).designs[1]?.name).toBe('Direct');
  });
});
