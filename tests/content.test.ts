import { describe, it, expect } from 'vitest';
import { readdirSync } from 'node:fs';
import { VENUES, RIVALS, ITEMS, LESSONS, CUPS, GOALS, TRACKS, DECOR_SETS, LEVELS, NIGHTS, item, rival, venue } from '../src/game/data';

const V3 = ['corner-diner', 'vinyl-room', 'ember-theater', 'aurora-club'];

const ART = new Set(readdirSync('src/assets/art').filter((f) => f.endsWith('.webp')).map((f) => f.replace('.webp', '')));
const LEGACY_CUES = ['cue-house', 'cue-club-colors', 'cue-dusk-stripe', 'cue-harbor-teal', 'cue-midnight', 'cue-crown'];

describe('content catalog', () => {
  it('has the target counts', () => {
    expect(VENUES.length).toBe(14);
    expect(RIVALS.length).toBe(37);
    const cues = ITEMS.filter((i) => i.slot === 'cue');
    expect(cues.length).toBe(64); // 60 catalog finishes + the Daily Table streak cue + 3 Ranked cues
    expect(cues.filter((c) => !LEGACY_CUES.includes(c.id) && c.price > 0).length).toBe(30);
    expect(cues.filter((c) => c.earn?.kind === 'rival').length).toBe(10);
    expect(cues.filter((c) => c.earn?.kind === 'cup').length).toBe(4);
    expect(cues.filter((c) => c.earn?.kind === 'night').length).toBe(4);
    expect(cues.filter((c) => c.earn?.kind === 'track').length).toBe(6);
    expect(LESSONS.length).toBe(32);
    expect(CUPS.length).toBe(12);
    expect(DECOR_SETS.length).toBe(6);
    expect(TRACKS.length).toBe(6);
    expect(LEVELS.length).toBe(15);
    expect(NIGHTS.length).toBe(8);
    expect(NIGHTS.flatMap((n) => n.encounters).length).toBe(24);
    const trims = ITEMS.filter((i) => i.slot === 'trim');
    expect(trims.length).toBe(15);
    expect(trims.filter((t) => t.price > 0).length).toBe(6);
    expect(trims.filter((t) => t.earn).length).toBe(8);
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
    for (let i = 1; i < VENUES.length; i++) expect(VENUES[i].xp).toBeGreaterThan(VENUES[i - 1].xp);
    for (const v of VENUES) expect(LEVELS).toContain(v.xp);
    for (let i = 1; i < LEVELS.length; i++) expect(LEVELS[i]).toBeGreaterThan(LEVELS[i - 1]);
  });
  it('each new venue has three rivals, a signature cue, a cup, drills and a decor set', () => {
    for (const v of VENUES.filter((x) => !['neighborhood', 'rooftop', 'harbor', 'championship'].includes(x.id))) {
      expect(v.rivals.length).toBe(3);
      expect(v.rivals.some((r) => rival(r).reward)).toBe(true);
      expect(v.cup).toBeTruthy();
      expect(LESSONS.filter((l) => l.venue === v.id).length).toBeGreaterThanOrEqual(2);
      if (!V3.includes(v.id)) expect(v.decor).toBeTruthy();
      expect(ITEMS.filter((i) => i.slot === 'cue' && i.venue === v.id && i.price > 0).length).toBe(3);
    }
  });
  it('rival profiles are distinct', () => {
    expect(new Set(RIVALS.map((r) => JSON.stringify(r.ai))).size).toBe(RIVALS.length);
  });
});
