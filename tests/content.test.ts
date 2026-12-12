import { describe, it, expect } from 'vitest';
import { readdirSync } from 'node:fs';
import { VENUES, RIVALS, ITEMS, LESSONS, CUPS, GOALS, TRACKS, DECOR_SETS, LEVELS, NIGHTS, TOURS, item, rival, venue } from '../src/game/data';
import { V8_VENUE_IDS, V8_PRICES } from '../src/game/chapters8';
import { raisePrice, LEGACY_PRICE } from '../src/game/prices';
import { V10_VENUE_IDS, V10_PRICES } from '../src/game/chapters10';
import { V12_ITEMS } from '../src/game/chapters-v12';
import { V12_RANKED_ITEMS } from '../src/game/chapters-v12-ranked';
import { V20_RANKED_ITEMS } from '../src/game/chapters-v20-ranked';
import { V13_ITEMS } from '../src/game/chapters-v13';
import { V13_SHOP_ITEMS } from '../src/game/chapters-v13-items';
import { V17_ITEMS } from '../src/game/chapters-v17-items';
import { V20_ITEMS } from '../src/game/chapters-v20-items';
import { V12_VENUE_IDS, V12_PRICES } from '../src/game/chapters-v12-venues';

const V3 = ['corner-diner', 'vinyl-room', 'ember-theater', 'aurora-club'];
const V8: readonly string[] = V8_VENUE_IDS;
const V10: readonly string[] = V10_VENUE_IDS;
const V12: readonly string[] = V12_VENUE_IDS;

const ART = new Set(readdirSync('src/assets/art').filter((f) => f.endsWith('.webp')).map((f) => f.replace('.webp', '')));
// the V12 Catalog and Ranked owners add their own items; the totals below pin the shipped base plus the V12 venues
const OTHERS = new Set([...V12_ITEMS, ...V12_RANKED_ITEMS, ...V20_RANKED_ITEMS, ...V13_ITEMS, ...V13_SHOP_ITEMS, ...V17_ITEMS, ...V20_ITEMS].map((i) => i.id));
const BASE = ITEMS.filter((i) => !OTHERS.has(i.id));
const LEGACY_CUES = ['cue-house', 'cue-club-colors', 'cue-dusk-stripe', 'cue-harbor-teal', 'cue-midnight', 'cue-crown'];

describe('content catalog', () => {
  it('has the target counts', () => {
    // V10 totals (audit-content 3.10): 6 venues, 18 rivals, 37 cues, 12 drills, 6 cups, 13 levels, 7 trims, 15 ball sets, 3 Tours
    expect(VENUES.length).toBe(32); // 14 + 8 World Tour + 6 V10 venues + 4 V12 venues
    expect(RIVALS.length).toBe(92); // 37 + 24 + 18 + Velvet (V11, encounter-only) + 12 V12 venue rivals
    const cues = BASE.filter((i) => i.slot === 'cue');
    expect(cues.length).toBe(175); // 112 + 36 V10 venue finishes + the level-30 cue + 2 V11 + 24 V12 venue finishes
    expect(cues.filter((c) => !LEGACY_CUES.includes(c.id) && c.price > 0).length).toBe(85); // 54 + 18 V10 shop cues + Corner Tape + 12 V12 shop cues
    expect(cues.filter((c) => c.earn?.kind === 'rival').length).toBe(28);
    expect(cues.filter((c) => c.earn?.kind === 'cup').length).toBe(22);
    expect(cues.filter((c) => c.earn?.kind === 'tour').length).toBe(18);
    expect(cues.filter((c) => c.earn?.kind === 'level').length).toBe(1);
    expect(cues.filter((c) => c.earn?.kind === 'night').length).toBe(4);
    expect(cues.filter((c) => c.earn?.kind === 'track').length).toBe(6);
    expect(LESSONS.length).toBe(68);
    expect(CUPS.length).toBe(30);
    expect(DECOR_SETS.length).toBe(6);
    expect(TRACKS.length).toBe(6);
    expect(LEVELS.length).toBe(38);
    expect(NIGHTS.length).toBe(8);
    expect(NIGHTS.flatMap((n) => n.encounters).length).toBe(24);
    const trims = BASE.filter((i) => i.slot === 'trim');
    expect(trims.length).toBe(36); // 23 + 6 V10 ledger trims + the level-29 trim + 4 V12 ledger trims + the level-38 trim
    expect(trims.filter((t) => t.price > 0).length).toBe(7); // + Vinyl Edge (V11)
    expect(trims.filter((t) => t.earn).length).toBe(28);
    // V10 cosmetic slots: chalk and ferrule lines, card frames
    expect(BASE.filter((i) => i.slot === 'chalk').length).toBe(11); // brass + 4 shop (one free) + level 21 + 3 drill clears + level 32
    expect(BASE.filter((i) => i.slot === 'ferrule').length).toBe(6); // brass, ivory (free), silver, carbon, black horn (level 27), moonstone (level 34)
    expect(BASE.filter((i) => i.slot === 'frame').length).toBe(12); // 2 Ranked + 3 level + 3 Tour frames + the level-36 frame + 2 V12 Tour frames
    expect(BASE.filter((i) => i.slot === 'felt').length).toBe(46); // 25 + 12 V10 + Blue Hour + 8 V12 venue felts
  });
  it('ships the World Tour additions exactly as authored', () => {
    const v8 = VENUES.filter((v) => V8.includes(v.id));
    expect(v8.length).toBe(8);
    const byVenue = (slot: string) => BASE.filter((i) => i.slot === slot && V8.includes(i.venue));
    expect(RIVALS.filter((r) => V8.includes(r.venue)).length).toBe(24);
    expect(byVenue('cue').length).toBe(48);
    expect(byVenue('balls').length).toBe(16);
    expect(byVenue('felt').length).toBe(16);
    expect(byVenue('trim').length).toBe(8);
    expect(CUPS.filter((c) => V8.includes(c.venue)).length).toBe(8);
    expect(new Set(CUPS.filter((c) => V8.includes(c.venue)).map((c) => c.trophy)).size).toBe(8);
    expect(LESSONS.filter((l) => V8.includes(l.venue)).length).toBe(16);
    expect(TOURS.length).toBe(9); // 4 World Tour + 3 V10 + 2 V12
    for (const t of TOURS) expect(t.stops.length).toBe(3);
    for (const v of v8) {
      // row order: three shop cues, rival cue, cup cue, Tour cue
      const row = byVenue('cue').filter((c) => c.venue === v.id);
      expect(row.map((c) => (c.price > 0 ? 'shop' : c.earn!.kind))).toEqual(['shop', 'shop', 'shop', 'rival', 'cup', 'tour']);
      expect(row.slice(0, 3).map((c) => c.price)).toEqual(V8_PRICES[v.id].cues.map(raisePrice));
      const last = rival(v.rivals[2]);
      expect(last.reward).toBe(row[3].id);
      const c = CUPS.find((x) => x.id === v.cup)!;
      expect(c.stages[c.stages.length - 1].rival).toBe(last.id);
      expect(item(c.reward!)?.earn).toEqual({ kind: 'cup', id: c.id, text: expect.any(String) });
      const balls = byVenue('balls').filter((b) => b.venue === v.id);
      expect(balls.map((b) => (b.price > 0 ? b.price : b.earn!.kind))).toEqual([raisePrice(V8_PRICES[v.id].balls), 'cup']);
      const felts = byVenue('felt').filter((f) => f.venue === v.id);
      expect(felts.map((f) => (f.price > 0 ? f.price : f.earn!.kind))).toEqual([raisePrice(V8_PRICES[v.id].felt), 'rivals']);
      expect(byVenue('trim').filter((t) => t.venue === v.id).map((t) => t.earn!.kind)).toEqual(['ledger']);
      // cue finishes on a shelf are visually distinct: pattern + material + grip never repeat
      expect(new Set(row.map((c) => `${c.pattern}|${c.mat}|${c.grip}`)).size).toBe(6);
    }
    // every ball set uses a finish the renderer draws and is distinct within its shelf
    const sets = ITEMS.filter((i) => i.slot === 'balls');
    expect(BASE.filter((i) => i.slot === 'balls').length).toBe(41); // 17 + 12 V10 + 3 legacy backfill + Midnight Ivory + 8 V12 venue sets
    expect(new Set(sets.map((b) => b.name)).size).toBe(sets.length);
  });
  it('ships the V10 venues in the same row shape', () => {
    const v10 = VENUES.filter((v) => V10.includes(v.id));
    expect(v10.length).toBe(6);
    // one venue per even level 18-28, no shared gates
    expect(v10.map((v) => LEVELS.indexOf(v.xp) + 1)).toEqual([18, 20, 22, 24, 26, 28]);
    const byVenue = (slot: string) => BASE.filter((i) => i.slot === slot && V10.includes(i.venue));
    expect(RIVALS.filter((r) => V10.includes(r.venue)).length).toBe(18);
    expect(byVenue('cue').length).toBe(36);
    expect(byVenue('balls').length).toBe(12);
    expect(byVenue('felt').length).toBe(12);
    expect(byVenue('trim').length).toBe(6);
    expect(CUPS.filter((c) => V10.includes(c.venue)).length).toBe(6);
    expect(LESSONS.filter((l) => V10.includes(l.venue)).length).toBe(12);
    for (const v of v10) {
      const row = byVenue('cue').filter((c) => c.venue === v.id);
      expect(row.map((c) => (c.price > 0 ? 'shop' : c.earn!.kind))).toEqual(['shop', 'shop', 'shop', 'rival', 'cup', 'tour']);
      expect(row.slice(0, 3).map((c) => c.price)).toEqual(V10_PRICES[v.id].cues.map(raisePrice));
      const last = rival(v.rivals[2]);
      expect(last.reward).toBe(row[3].id);
      const c = CUPS.find((x) => x.id === v.cup)!;
      expect(c.stages[c.stages.length - 1].rival).toBe(last.id);
      expect(item(c.reward!)?.earn).toEqual({ kind: 'cup', id: c.id, text: expect.any(String) });
      const balls = byVenue('balls').filter((b) => b.venue === v.id);
      expect(balls.map((b) => (b.price > 0 ? b.price : b.earn!.kind))).toEqual([raisePrice(V10_PRICES[v.id].balls), 'cup']);
      const felts = byVenue('felt').filter((f) => f.venue === v.id);
      expect(felts.map((f) => (f.price > 0 ? f.price : f.earn!.kind))).toEqual([raisePrice(V10_PRICES[v.id].felt), 'rivals']);
      expect(byVenue('trim').filter((t) => t.venue === v.id).map((t) => t.earn!.kind)).toEqual(['ledger']);
      expect(new Set(row.map((c) => `${c.pattern}|${c.mat}|${c.grip}`)).size).toBe(6);
    }
  });
  it('ships the V12 venues in the same row shape', () => {
    const v12 = VENUES.filter((v) => V12.includes(v.id));
    expect(v12.length).toBe(4);
    // one venue per odd level 31-37, no shared gates
    expect(v12.map((v) => LEVELS.indexOf(v.xp) + 1)).toEqual([31, 33, 35, 37]);
    const byVenue = (slot: string) => BASE.filter((i) => i.slot === slot && V12.includes(i.venue));
    expect(RIVALS.filter((r) => V12.includes(r.venue)).length).toBe(12);
    expect(byVenue('cue').length).toBe(24);
    expect(byVenue('balls').length).toBe(8);
    expect(byVenue('felt').length).toBe(8);
    expect(byVenue('trim').length).toBe(4);
    expect(CUPS.filter((c) => V12.includes(c.venue)).length).toBe(4);
    expect(LESSONS.filter((l) => V12.includes(l.venue)).length).toBe(8);
    for (const v of v12) {
      const row = byVenue('cue').filter((c) => c.venue === v.id);
      expect(row.map((c) => (c.price > 0 ? 'shop' : c.earn!.kind))).toEqual(['shop', 'shop', 'shop', 'rival', 'cup', 'tour']);
      expect(row.slice(0, 3).map((c) => c.price)).toEqual(V12_PRICES[v.id].cues.map(raisePrice));
      const last = rival(v.rivals[2]);
      expect(last.reward).toBe(row[3].id);
      const c = CUPS.find((x) => x.id === v.cup)!;
      expect(c.stages[c.stages.length - 1].rival).toBe(last.id);
      expect(item(c.reward!)?.earn).toEqual({ kind: 'cup', id: c.id, text: expect.any(String) });
      const balls = byVenue('balls').filter((b) => b.venue === v.id);
      expect(balls.map((b) => (b.price > 0 ? b.price : b.earn!.kind))).toEqual([raisePrice(V12_PRICES[v.id].balls), 'cup']);
      const felts = byVenue('felt').filter((f) => f.venue === v.id);
      expect(felts.map((f) => (f.price > 0 ? f.price : f.earn!.kind))).toEqual([raisePrice(V12_PRICES[v.id].felt), 'rivals']);
      expect(byVenue('trim').filter((t) => t.venue === v.id).map((t) => t.earn!.kind)).toEqual(['ledger']);
      expect(new Set(row.map((c) => `${c.pattern}|${c.mat}|${c.grip}`)).size).toBe(6);
    }
  });
  it('keeps legacy content and prices intact', () => {
    // V17: authored prices are raised once by game/prices.ts (the legacy values are kept in LEGACY_PRICE)
    expect(LEGACY_PRICE.get('cue-club-colors')).toBe(200);
    expect(LEGACY_PRICE.get('trophy-shelf')).toBe(300);
    expect(LEGACY_PRICE.get('brass-ferrule')).toBe(240);
    expect([item('cue-club-colors')!.price, item('trophy-shelf')!.price, item('brass-ferrule')!.price]).toEqual([350, 525, 400]);
    expect(VENUES.filter((v) => ['neighborhood', 'rooftop', 'harbor', 'championship'].includes(v.id)).map((v) => [v.id, v.xp])).toEqual([['neighborhood', 0], ['rooftop', 160], ['harbor', 420], ['championship', 900]]);
    for (const id of ['mia', 'jay', 'noor', 'dex', 'ines', 'vale', 'rook']) expect(rival(id).id).toBe(id);
  });
  it('has unique ids everywhere', () => {
    for (const list of [VENUES, RIVALS, ITEMS, LESSONS, CUPS, GOALS, TRACKS, DECOR_SETS] as { id: string }[][]) expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
  });
  it('has no impossible references and every asset exists', () => {
    for (const v of VENUES) {
      expect(ART.has(v.art), v.art).toBe(true);
      expect(v.rivals.length).toBeGreaterThan(0);
      for (const r of v.rivals) expect(rival(r).venue).toBe(v.id);
      if (v.cup) expect(CUPS.some((c) => c.id === v.cup)).toBe(true);
    }
    for (const r of RIVALS) {
      expect(ART.has(r.portrait), r.portrait).toBe(true);
      expect(VENUES.some((v) => v.id === r.venue)).toBe(true);
      if (r.reward) expect(item(r.reward)?.earn?.id).toBe(r.id);
    }
    for (const c of CUPS) {
      expect(c.stages.length).toBeGreaterThan(0);
      for (const st of c.stages) {
        expect(rival(st.rival).venue, `${c.id} opponent from its venue`).toBe(c.venue);
        expect(st.wins).toBeGreaterThan(0);
      }
      expect(['full', 'short', 'pro']).toContain(c.guideMax);
      expect([0, 45, 60]).toContain(c.clock);
    }
    for (const i of ITEMS) {
      expect(VENUES.some((v) => v.id === i.venue), i.id).toBe(true);
      expect(i.price > 0 || i.price === 0 || !!i.earn || ['brass-chalk', 'brass-rail', 'wall-sign'].includes(i.id), `${i.id} is obtainable`).toBe(true);
      if (i.art) expect(ART.has(i.art), i.art).toBe(true);
      if (i.slot === 'cue') expect(i.colors?.butt && i.colors?.shaft && i.colors?.accent, i.id).toBeTruthy();
    }
    for (const t of TRACKS) expect(item(t.cue)?.earn?.kind).toBe('track');
    for (const d of DECOR_SETS) {
      expect(item(d.felt)?.slot).toBe('felt');
      expect(item(d.prop)?.slot).toBe('prop');
      expect(venue(d.venue).decor).toBe(d.id);
    }
    for (const l of LESSONS) expect(VENUES.some((v) => v.id === l.venue)).toBe(true);
  });
  it('venue gates are increasing and fall on level thresholds', () => {
    // World Tour venues share six existing gates; a level-up can open two venues at once (V10 gates are never shared)
    for (let i = 1; i < VENUES.length; i++) expect(VENUES[i].xp).toBeGreaterThanOrEqual(VENUES[i - 1].xp);
    for (const xp of new Set(VENUES.map((v) => v.xp))) expect(VENUES.filter((v) => v.xp === xp).length).toBeLessThanOrEqual(2);
    for (const v of VENUES) expect(LEVELS).toContain(v.xp);
    for (let i = 1; i < LEVELS.length; i++) expect(LEVELS[i]).toBeGreaterThan(LEVELS[i - 1]);
  });
  it('each new venue has three rivals, a signature cue, a cup, drills and a decor set', () => {
    for (const v of VENUES.filter((x) => !['neighborhood', 'rooftop', 'harbor', 'championship'].includes(x.id))) {
      expect(v.rivals.length).toBe(3);
      expect(v.rivals.some((r) => rival(r).reward)).toBe(true);
      expect(v.cup).toBeTruthy();
      expect(LESSONS.filter((l) => l.venue === v.id).length).toBeGreaterThanOrEqual(2);
      if (!V3.includes(v.id) && !V8.includes(v.id) && !V10.includes(v.id) && !V12.includes(v.id)) expect(v.decor).toBeTruthy();
      expect(BASE.filter((i) => i.slot === 'cue' && i.venue === v.id && i.price > 0).length).toBe(3);
    }
  });
  it('rival profiles are distinct', () => {
    expect(new Set(RIVALS.map((r) => JSON.stringify(r.ai))).size).toBe(RIVALS.length);
  });
});
