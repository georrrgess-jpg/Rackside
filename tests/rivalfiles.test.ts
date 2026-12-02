import { describe, it, expect } from 'vitest';
import { newSave } from '../src/game/save';
import { RIVALS, rival, LESSONS } from '../src/game/data';
import { V8_RIVALS } from '../src/game/chapters8';
import { RIVAL_TAGS, rivalTags, recordView, counterDrill, strengthLabel, rivalFileSheet } from '../src/features/rivalfiles';

describe('Rival Files: tag mapping agrees with profiles', () => {
  it('every authored V8 tag exists in RIVAL_TAGS and agrees with the real profile', () => {
    for (const r of V8_RIVALS) {
      expect(r.tags?.length, r.id).toBeGreaterThan(0);
      for (const t of r.tags!) {
        expect(RIVAL_TAGS[t], `${r.id}:${t}`).toBeDefined();
        expect(RIVAL_TAGS[t].agrees(r.ai), `${r.id}:${t}`).toBe(true);
      }
    }
  });
  it('every rival (older ones derived from numbers) gets 1-3 tags that agree with its profile', () => {
    for (const r of RIVALS) {
      const tags = rivalTags(r);
      expect(tags.length, r.id).toBeGreaterThan(0);
      expect(tags.length, r.id).toBeLessThanOrEqual(3);
      for (const t of tags) expect(RIVAL_TAGS[t].agrees(r.ai), `${r.id}:${t}`).toBe(true);
    }
  });
  it('derives the obvious tendencies for older rivals', () => {
    expect(rivalTags(rival('dex'))).toContain('banks');
    expect(rivalTags(rival('ines'))).toContain('safeties');
    expect(rivalTags(rival('remy'))).toContain('combos');
  });
  it('picks a counter drill that trains the tag', () => {
    const s = newSave();
    s.xp = 99999;
    const d = counterDrill(s, rival('rhea'), 'safeties')!;
    expect(['kick', 'safety']).toContain(d.lesson.goal.kind);
    expect(d.open).toBe(true);
    const b = counterDrill(s, rival('benny'), 'banks')!;
    expect(b.lesson.goal.kind).toBe('bank');
    expect(LESSONS).toContain(b.lesson);
    expect(strengthLabel(rival('nell').ai)).toBe('Gentle');
    expect(strengthLabel(rival('esme').ai)).toBe('Master');
  });
});

describe('Rival Files: honest records', () => {
  it('migrated save: wins before records began are named, not invented', () => {
    const s = newSave(1_000);
    s.rivalLogSince = 5_000_000_000;
    s.rivalWins.jo = 3;
    const v = recordView(s, 'jo');
    expect(v.firstWin).toBe('Before records began');
    expect(v.w).toBe(0);
    expect(v.l).toBe(0);
    expect(v.recent).toEqual([]);
    expect(v.note).toMatch(/3 earlier wins/);
    expect(v.note).toMatch(/not recorded/);
  });
  it('migrated save with no history says recording started later', () => {
    const s = newSave(1_000);
    s.rivalLogSince = 5_000_000_000;
    expect(recordView(s, 'nell').note).toMatch(/recorded from/i);
    expect(recordView(s, 'nell').firstWin).toBe('Not yet');
  });
  it('uses the recorded first win and the last 10 outcomes', () => {
    const s = newSave(1_000);
    s.rivalWins.piper = 2;
    s.rivalLog.piper = {
      w: 2,
      l: 9,
      first: Date.UTC(2026, 10, 3),
      recent: ['L', 'L', 'W', 'L', 'L', 'L', 'L', 'W', 'L', 'L'],
      last: 0,
    };
    const v = recordView(s, 'piper');
    expect(v.firstWin).not.toBe('Before records began');
    expect(v.w).toBe(2);
    expect(v.l).toBe(9);
    expect(v.recent.length).toBe(10);
    expect(v.note).toBe('');
  });
  it('the sheet renders a text W/L strip and a play action', () => {
    const s = newSave();
    s.xp = 99999;
    s.rivalLog.jo = {
      w: 1,
      l: 1,
      first: Date.now(),
      recent: ['L', 'W'],
      last: 0,
    };
    const html = rivalFileSheet(s, 'jo');
    expect(html).toContain('oldest first: loss, win');
    expect(html).toContain('data-act="rf-play:jo"');
    expect(html).toContain('Rematch');
  });
});
