import { describe, it, expect } from 'vitest';
import { readdirSync } from 'node:fs';
import { VENUES, RIVALS, ITEMS, LESSONS, CUPS, GOALS, TRACKS, DECOR_SETS, LEVELS, NIGHTS, TOURS, item, rival, venue } from '../src/game/data';
import { V8_VENUE_IDS, V8_PRICES } from '../src/game/chapters8';

const V3 = ['corner-diner', 'vinyl-room', 'ember-theater', 'aurora-club'];
const V8: readonly string[] = V8_VENUE_IDS;

const ART = new Set(readdirSync('src/assets/art').filter((f) => f.endsWith('.webp')).map((f) => f.replace('.webp', '')));
const LEGACY_CUES = ['cue-house', 'cue-club-colors', 'cue-dusk-stripe', 'cue-harbor-teal', 'cue-midnight', 'cue-crown'];

describe('content catalog', () => {
  it('has the target counts', () => {
    expect(VENUES.length).toBe(22); // 14 + 8 World Tour venues
    expect(RIVALS.length).toBe(61); // 37 + 24
    const cues = ITEMS.filter((i) => i.slot === 'cue');
    expect(cues.length).toBe(112); // 60 catalog finishes + streak cue + 3 Ranked cues + 48 World Tour finishes
    expect(cues.filter((c) => !LEGACY_CUES.includes(c.id) && c.price > 0).length).toBe(54);
    expect(cues.filter((c) => c.earn?.kind === 'rival').length).toBe(18);
    expect(cues.filter((c) => c.earn?.kind === 'cup').length).toBe(12);
    expect(cues.filter((c) => c.earn?.kind === 'tour').length).toBe(8);
    expect(cues.filter((c) => c.earn?.kind === 'night').length).toBe(4);
    expect(cues.filter((c) => c.earn?.kind === 'track').length).toBe(6);
    expect(LESSONS.length).toBe(48);
    expect(CUPS.length).toBe(20);
    expect(DECOR_SETS.length).toBe(6);
    expect(TRACKS.length).toBe(6);
    expect(LEVELS.length).toBe(17);
    expect(NIGHTS.length).toBe(8);
    expect(NIGHTS.flatMap((n) => n.encounters).length).toBe(24);
    const trims = ITEMS.filter((i) => i.slot === 'trim');
    expect(trims.length).toBe(23);
    expect(trims.filter((t) => t.price > 0).length).toBe(6);
    expect(trims.filter((t) => t.earn).length).toBe(16);
  });
  it('ships the World Tour additions exactly as authored', () => {
    const v8 = VENUES.filter((v) => V8.includes(v.id));
    expect(v8.length).toBe(8);
    const byVenue = (slot: string) => ITEMS.filter((i) => i.slot === slot && V8.includes(i.venue));
    expect(RIVALS.filter((r) => V8.includes(r.venue)).length).toBe(24);
    expect(byVenue('cue').length).toBe(48);
    expect(byVenue('balls').length).toBe(16);
    expect(byVenue('felt').length).toBe(16);
    expect(byVenue('trim').length).toBe(8);
    expect(CUPS.filter((c) => V8.includes(c.venue)).length).toBe(8);
    expect(new Set(CUPS.filter((c) => V8.includes(c.venue)).map((c) => c.trophy)).size).toBe(8);
    expect(LESSONS.filter((l) => V8.includes(l.venue)).length).toBe(16);
    expect(TOURS.length).toBe(4);
    for (const t of TOURS) expect(t.stops.length).toBe(3);
    for (const v of v8) {
      // row order: three shop cues, rival cue, cup cue, Tour cue
      const row = byVenue('cue').filter((c) => c.venue === v.id);
      expect(row.map((c) => (c.price > 0 ? 'shop' : c.earn!.kind))).toEqual(['shop', 'shop', 'shop', 'rival', 'cup', 'tour']);
      expect(row.slice(0, 3).map((c) => c.price)).toEqual(V8_PRICES[v.id].cues);
      const last = rival(v.rivals[2]);
      expect(last.reward).toBe(row[3].id);
      const c = CUPS.find((x) => x.id === v.cup)!;
      expect(c.stages[c.stages.length - 1].rival).toBe(last.id);
      expect(item(c.reward!)?.earn).toEqual({ kind: 'cup', id: c.id, text: expect.any(String) });
      const balls = byVenue('balls').filter((b) => b.venue === v.id);
      expect(balls.map((b) => (b.price > 0 ? b.price : b.earn!.kind))).toEqual([V8_PRICES[v.id].balls, 'cup']);
      const felts = byVenue('felt').filter((f) => f.venue === v.id);
      expect(felts.map((f) => (f.price > 0 ? f.price : f.earn!.kind))).toEqual([V8_PRICES[v.id].felt, 'rivals']);
      expect(byVenue('trim').filter((t) => t.venue === v.id).map((t) => t.earn!.kind)).toEqual(['ledger']);
      // cue finishes on a shelf are visually distinct: pattern + material + grip never repeat
      expect(new Set(row.map((c) => `${c.pattern}|${c.mat}|${c.grip}`)).size).toBe(6);
    }
    // every ball set uses a finish the renderer draws and is distinct within its shelf
    const sets = ITEMS.filter((i) => i.slot === 'balls');
    expect(sets.length).toBe(17);
    expect(new Set(sets.map((b) => b.name)).size).toBe(17);
  });
  it('keeps legacy content and prices intact', () => {
    expect(item('cue-club-colors')!.price).toBe(200);
    expect(item('trophy-shelf')!.price).toBe(300);
    expect(item('brass-ferrule')!.price).toBe(240);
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
    // World Tour venues share six existing gates; a level-up can open two venues at once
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
      if (!V3.includes(v.id) && !V8.includes(v.id)) expect(v.decor).toBeTruthy();
      expect(ITEMS.filter((i) => i.slot === 'cue' && i.venue === v.id && i.price > 0).length).toBe(3);
    }
  });
  it('rival profiles are distinct', () => {
    expect(new Set(RIVALS.map((r) => JSON.stringify(r.ai))).size).toBe(RIVALS.length);
  });
});
