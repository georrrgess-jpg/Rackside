import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { BlobCache, blobInUse } from '../src/ui/blob-cache';
import { newSave, repair } from '../src/game/save';
import { nextObjective } from '../src/game/story';
import { homeScreen } from '../src/ui/screens';

describe('V22: capped blob URL caches', () => {
  let revoked: string[];
  beforeEach(() => {
    revoked = [];
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u: string) => void revoked.push(u));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    delete (globalThis as { document?: unknown }).document;
  });

  it('evicts the least recently used entry past the cap, and revokes it', () => {
    const evicted: string[] = [];
    const c = new BlobCache(2, (k) => evicted.push(k));
    c.set('a', 'blob:a');
    c.set('b', 'blob:b');
    c.get('a'); // a is now the most recent
    c.set('c', 'blob:c');
    expect(c.has('b')).toBe(false);
    expect(c.has('a') && c.has('c')).toBe(true);
    expect(revoked).toEqual(['blob:b']);
    expect(evicted).toEqual(['b']);
  });

  it('replacing a key frees the old URL; failed bakes ("") are cached without revoking anything', () => {
    const c = new BlobCache(4);
    c.set('cue', 'blob:svg');
    c.set('cue', 'blob:webp');
    c.set('bad', '');
    expect(c.get('cue')).toBe('blob:webp');
    expect(c.get('bad')).toBe('');
    expect(revoked).toEqual(['blob:svg']);
  });

  it('never revokes a URL that something on screen still shows', () => {
    const shown = new Set(['blob:a']);
    (globalThis as { document?: unknown }).document = {
      querySelector: (sel: string) => ([...shown].some((u) => sel.includes(u)) ? {} : null),
    };
    expect(blobInUse('blob:a')).toBe(true);
    expect(blobInUse('blob:b')).toBe(false);
    const c = new BlobCache(1);
    c.set('a', 'blob:a');
    c.set('b', 'blob:b');
    // a is on screen and b was just stored: both stay (over the cap) rather than breaking an image
    expect(c.has('a') && c.has('b')).toBe(true);
    expect(revoked).toEqual([]);
    shown.clear();
    c.set('c', 'blob:c');
    expect(c.has('a')).toBe(false);
    expect(revoked).toContain('blob:a');
  });
});

describe('V22: onboarding flags (audit item 6)', () => {
  const finished = () => {
    const s = newSave();
    // what Coach.finish() sets at the end of Velvet's lesson
    s.onboarding.tutorial = 'done';
    s.onboarding.welcomed = true;
    s.onboarding.name = 'T';
    return s;
  };

  it('there is no onboarding.done flag: the real ones are tutorial and welcomed', () => {
    const s = newSave();
    expect(Object.keys(s.onboarding).sort()).toEqual(['name', 'tips', 'tutorial', 'welcomed']);
    expect(s.onboarding.tutorial).toBe('pending');
  });

  it('a player who finished (or skipped) the lesson is never sent back to it', () => {
    for (const t of ['done', 'skipped'] as const) {
      const s = finished();
      s.onboarding.tutorial = t;
      expect(nextObjective(s).act).not.toBe('tutorial-replay');
      const html = homeScreen(s, true);
      expect(html).not.toContain('data-act="tutorial-replay"');
    }
  });

  it('only a save still marked pending gets the lesson as its next step', () => {
    const s = newSave();
    s.onboarding.welcomed = true;
    expect(nextObjective(s).act).toBe('tutorial-replay');
  });

  it('the finished state survives a save round trip', () => {
    const s = finished();
    const back = repair(JSON.parse(JSON.stringify(s))).save;
    expect(back.onboarding.tutorial).toBe('done');
    expect(back.onboarding.welcomed).toBe(true);
  });
});
