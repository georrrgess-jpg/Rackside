import { describe, it, expect } from 'vitest';
import { newSave } from '../src/game/save';
import { newRack } from '../src/core/match';
import { ITEMS, item, goal } from '../src/game/data';
import { V8_ITEMS } from '../src/game/chapters8';
import { saveLoadout } from '../src/game/economy';
import {
  filterItems,
  DEFAULT_FILTERS,
  conditionText,
  progressText,
  sourceOf,
  catOf,
  previewEq,
  togglePreview,
  isPreviewing,
  swapLoadout,
  renameLoadout,
  pinGoalFor,
  rackEquipped,
  snapshotRackLook,
  RACK_LOOK_KEY,
  type Filters,
} from '../src/features/studio';

const F = (o: Partial<Filters>): Filters => ({ ...DEFAULT_FILTERS, ...o });

describe('Collection Studio: search and filters', () => {
  it('shows every item with no filters', () => {
    expect(filterItems(newSave(), DEFAULT_FILTERS).length).toBe(ITEMS.length);
  });
  it('searches by name, case and accent insensitive, and by venue name', () => {
    const s = newSave();
    expect(filterItems(s, F({ q: 'GYM maple' })).map((i) => i.id)).toEqual(['cue-gym-maple']);
    expect(filterItems(s, F({ q: 'jos follow' })).map((i) => i.id)).toContain('cue-jos-follow');
    expect(filterItems(s, F({ q: 'brickworks' })).every((i) => i.venue === 'brickworks' || i.name.toLowerCase().includes('brickworks'))).toBe(true);
    expect(filterItems(s, F({ q: 'zzzz-nothing' }))).toEqual([]);
  });
  it('filters by category, source, venue and ownership together', () => {
    const s = newSave();
    const balls = filterItems(s, F({ cat: 'balls' }));
    expect(balls.length).toBeGreaterThan(10);
    expect(balls.every((i) => i.slot === 'balls')).toBe(true);
    const cupBalls = filterItems(s, F({ cat: 'balls', src: 'cup' }));
    expect(cupBalls.length).toBe(18); // 8 World Tour + 6 V10 + 4 V12 cup sets
    expect(cupBalls.every((i) => i.earn?.kind === 'cup')).toBe(true);
    const maple = filterItems(s, F({ venue: 'maple-rec', src: 'shop' }));
    expect(maple.every((i) => i.venue === 'maple-rec' && i.price > 0)).toBe(true);
    expect(maple.length).toBe(6); // 5 + V17 Tideline
    const owned = filterItems(s, F({ own: 'owned' }))
      .map((i) => i.id)
      .sort();
    expect(owned).toEqual([...s.owned].filter((id) => item(id)).sort());
    const not = filterItems(s, F({ own: 'not' }));
    expect(not.length + owned.length).toBe(ITEMS.length);
  });
  it('maps every item to a category and an unlock source', () => {
    for (const it of ITEMS) {
      expect(catOf(it)).toBeTruthy();
      expect(sourceOf(it)).toBeTruthy();
    }
    expect(sourceOf(item('trim-maple-corner')!)).toBe('ledger');
    expect(sourceOf(item('emblem-bronze')!)).toBe('ranked');
  });
});

describe('Collection Studio: earning conditions', () => {
  it('every V8 item states its price or exact earning condition', () => {
    const s = newSave();
    for (const it of V8_ITEMS) {
      const t = conditionText(it);
      expect(t.length, it.id).toBeGreaterThan(5);
      if (it.price > 0) expect(t).toContain(String(it.price.toLocaleString()));
      else if (it.earn) expect(t).toBe(it.earn.text);
      // progress, when shown, is a string and never throws
      expect(typeof progressText(s, it)).toBe('string');
    }
  });
  it('every item in the catalogue has non-empty condition text', () => {
    for (const it of ITEMS) expect(conditionText(it).trim().length, it.id).toBeGreaterThan(0);
  });
  it('pins coin items to their item goal and earned items to their ledger / Tour goal', () => {
    expect(pinGoalFor(item('cue-gym-maple')!)).toBe('item-cue-gym-maple');
    expect(goal(pinGoalFor(item('trim-maple-corner')!)!)?.kind).toBe('ledger');
    expect(pinGoalFor(item('cue-recreation-line')!)).toBe('tour-neighborhood-hop');
  });
});

describe('Collection Studio: preview and loadouts', () => {
  it('previewing never changes s.equipped', () => {
    const s = newSave();
    const before = JSON.stringify(s);
    let pv = togglePreview({}, item('balls-grand-opal')!);
    pv = togglePreview(pv, item('felt-midnight-cabernet')!);
    pv = togglePreview(pv, item('cue-esmes-eight')!);
    const eq = previewEq(s, pv);
    expect(eq.balls).toBe('balls-grand-opal');
    expect(eq.felt).toBe('felt-midnight-cabernet');
    expect(eq.cue).toBe('cue-esmes-eight');
    expect(eq.trim).toBe(s.equipped.trim);
    expect(isPreviewing(s, pv)).toBe(true);
    expect(JSON.stringify(s)).toBe(before);
    // toggling off returns to the equipped look
    pv = togglePreview(togglePreview(togglePreview(pv, item('balls-grand-opal')!), item('felt-midnight-cabernet')!), item('cue-esmes-eight')!);
    expect(isPreviewing(s, pv)).toBe(false);
  });
  it('saves, renames and fast-swaps a loadout', () => {
    let s = newSave();
    s.owned.push('felt-classic-fern', 'balls-recreation-gloss');
    s.equipped.felt = 'felt-classic-fern';
    s.equipped.balls = 'balls-recreation-gloss';
    s = saveLoadout(s, 0, 'Fern night');
    s.equipped.felt = 'felt-teal';
    s.equipped.balls = 'balls-classic';
    s = renameLoadout(s, 0, '  Green <b>room</b> ');
    expect(s.loadouts[0].name).toBe('Green broom/b');
    const r = swapLoadout(s, 0);
    expect(r.save.equipped.felt).toBe('felt-classic-fern');
    expect(r.save.equipped.balls).toBe('balls-recreation-gloss');
    expect(r.message).not.toMatch(/fell back/);
  });
  it('falls back per slot for a retired id and says which slot', () => {
    let s = newSave();
    s.owned.push('felt-classic-fern');
    s.equipped.felt = 'felt-classic-fern';
    s = saveLoadout(s, 1, 'Old');
    s.loadouts[1].eq.balls = 'balls-retired-set';
    const r = swapLoadout(s, 1);
    expect(r.save.equipped.balls).toBe('balls-classic');
    expect(r.save.equipped.felt).toBe('felt-classic-fern');
    expect(r.message).toMatch(/Balls fell back to Classic/);
    expect(r.message).not.toMatch(/Felt fell back/);
  });
});

describe('Collection Studio: live rack keeps its look', () => {
  it('snapshots at rack start and ignores mid-rack equip changes until the next rack', () => {
    const s = newSave();
    s.owned.push('felt-classic-fern', 'cue-gym-maple');
    const live = {
      mode: 'career' as const,
      rivalId: 'mia',
      venueId: 'neighborhood',
      cupId: null,
      pinAtStart: null,
      core: newRack('m1', 1, 0, 0),
      startedAt: 0,
    };
    expect(snapshotRackLook(s, live)).toBe(true);
    s.equipped.felt = 'felt-classic-fern';
    s.equipped.cue = 'cue-gym-maple';
    expect(rackEquipped(s, live).felt).toBe('felt-teal');
    expect(rackEquipped(s, live).cue).toBe('cue-house');
    // a resumed rack keeps the snapshot it started with
    expect(snapshotRackLook(s, live)).toBe(false);
    expect((s.ext[RACK_LOOK_KEY] as { id: string }).id).toBe('m1');
    // the next rack uses the new equipment
    const next = { ...live, core: newRack('m2', 2, 1, 1) };
    expect(rackEquipped(s, next).felt).toBe('felt-classic-fern');
    snapshotRackLook(s, next);
    expect(rackEquipped(s, next).cue).toBe('cue-gym-maple');
  });
});
