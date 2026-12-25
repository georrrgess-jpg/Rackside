import { describe, it, expect, vi } from 'vitest';

vi.mock('../src/audio/engine', () => ({ audio: { setMix: vi.fn() }, sfx: { chime: vi.fn() }, TRACKS: [], AUDIO_CREDITS: {} }));

import { audio } from '../src/audio/engine';
import { newSave } from '../src/game/save';
import { GOALS, CUPS, VENUES, item } from '../src/game/data';
import { goalBuckets, goalBucket, goalFilter, goalsTab, trophiesTab, collectionSheet, medalSheet, playGameMusic, freshTrophies, SHINE_KEY, GOAL_FILTERS } from '../src/ui/menus-v26';
import { clubScreen, settingsScreen } from '../src/ui/screens';
import { ACTIONS, type PluginHost } from '../src/ui/plugins';
import { pickerHtml } from '../src/features/venues';
import { slot } from '../src/ui/plugins';

const mid = () => {
  const s = newSave();
  s.xp = 4000;
  s.coins = 2400;
  return s;
};

describe('V26 Club Goals (M2)', () => {
  it('the four filters partition every goal exactly once', () => {
    const s = mid();
    const B = goalBuckets(s);
    const all = GOAL_FILTERS.flatMap((f) => B[f]);
    expect(all.length).toBe(GOALS.length);
    expect(new Set(all).size).toBe(GOALS.length);
  });

  it('affordable, unowned coin goals sit under Ready, and render there', () => {
    const s = mid();
    const B = goalBuckets(s);
    expect(B.ready.length).toBeGreaterThan(0);
    for (const id of B.ready) expect(goalBucket(s, id)).toBe('ready');
    const html = goalsTab(s, 'ready');
    expect(html).toContain('data-filter="ready"');
    expect(html).toContain('Ready to buy');
    // broke: nothing is ready
    s.coins = 0;
    expect(goalBuckets(s).ready.length).toBe(0);
  });

  it('collapses a venue’s item goals into one collection row', () => {
    const s = mid();
    s.xp = 999999;
    s.coins = 0;
    const html = goalsTab(s, 'active');
    const rows = (html.match(/data-act="coll:/g) ?? []).length;
    const venuesWithItems = new Set(GOALS.filter((g) => g.id.startsWith('item-')).map((g) => g.venue)).size;
    expect(rows).toBeLessThanOrEqual(venuesWithItems);
    expect(html).not.toContain('Gym Maple');
    expect(collectionSheet(s, 'maple-rec')).toContain('Gym Maple');
  });

  it('locked goals roll up to one compact row per closed venue', () => {
    const s = newSave();
    const html = goalsTab(s, 'locked');
    const closed = VENUES.filter((v) => v.xp > s.xp && GOALS.some((g) => g.venue === v.id)).length;
    expect((html.match(/class="card gl-lock"/g) ?? []).length).toBeGreaterThanOrEqual(closed);
    expect(html).not.toContain('gl-row');
  });

  it('defaults to Active and shows the pinned hero with Unpin', () => {
    const s = mid();
    s.pin = 'wall-sign';
    const B = goalBuckets(s);
    expect(goalFilter('all', B)).toBe('active');
    const html = clubScreen(s, { tab: 'goals', sel: null, filter: 'all' });
    expect(html).toContain('gl-hero');
    expect(html).toContain('data-act="pin:none">Unpin');
    // the pinned goal is not repeated in the list
    expect((html.match(/data-gid="wall-sign"/g) ?? []).length).toBe(0);
  });
});

describe('V26 Trophy cabinet (M3)', () => {
  it('records first, six medals, every cup once with no duplicated cup/venue text', () => {
    const s = mid();
    const html = trophiesTab(s);
    expect(html.indexOf('tc-recs')).toBeLessThan(html.indexOf('tc-medals'));
    expect((html.match(/class="tc-medal /g) ?? []).length).toBe(6);
    expect((html.match(/class="tc-cell/g) ?? []).length).toBe(CUPS.length);
    expect(html).not.toMatch(/ · .* · /);
    expect(medalSheet(s, 'banks')).toContain('Bronze');
  });

  it('a newly earned cup shines once (ext key)', () => {
    const s = mid();
    s.trophies.push(CUPS[0].trophy);
    expect(freshTrophies(s)).toEqual([CUPS[0].trophy]);
    expect(trophiesTab(s)).toContain(' won shine');
    s.ext[SHINE_KEY] = CUPS[0].trophy;
    expect(freshTrophies(s)).toEqual([]);
    expect(trophiesTab(s)).not.toContain('shine');
  });
});

describe('V26 Settings truth (AUD-1, BUG-3, HAP-1)', () => {
  const info = { storageOk: true, commit: 'x', target: 'web', exportText: null, msg: '', audio: '' };
  it('dims Music and offers Play game music while Keep my music is on', () => {
    const s = mid();
    s.settings.mixAudio = true;
    const on = settingsScreen(s, info);
    expect(on).toContain('set-music is-mixed');
    expect(on).toContain('data-act="play-music"');
    s.settings.mixAudio = false;
    expect(settingsScreen(s, info)).not.toContain('data-act="play-music"');
  });

  it('the Play game music action turns mix off, tells the engine, persists and renders', () => {
    const s = mid();
    s.settings.mixAudio = true;
    const host = { data: s, persist: vi.fn(), render: vi.fn() } as unknown as PluginHost;
    playGameMusic(host);
    expect(s.settings.mixAudio).toBe(false);
    expect(audio.setMix).toHaveBeenCalledWith(false);
    expect(host.persist).toHaveBeenCalled();
    expect(host.render).toHaveBeenCalled();
  });

  it('never claims saved when storage fails', () => {
    const s = mid();
    const html = settingsScreen(s, { ...info, storageOk: false });
    expect(html).toContain("Can't save progress");
    expect(html).not.toMatch(/>Saved on this device</);
  });

  it('says Haptics is unsupported where there is no vibrate API', () => {
    const html = settingsScreen(mid(), info);
    // the test runner has no navigator.vibrate
    expect(html).toContain('Not supported on this device');
    expect(html).not.toContain('data-act="set:haptics');
  });
});

describe('V26 fixes: collection Buy in place, cabinet seen, Career (i)', () => {
  it('the collection sheet buys through coll-buy, never the screen-wide buy-equip', () => {
    const s = mid();
    const html = collectionSheet(s, 'maple-rec');
    expect(html).toContain('data-act="coll-buy:maple-rec:');
    expect(html).not.toContain('data-act="buy-equip:');
    // a just-bought item is stamped in place and the sheet can come back without its entrance
    const it = GOALS.find((g) => g.id.startsWith('item-') && g.venue === 'maple-rec')!.reward;
    s.owned.push(it);
    const again = collectionSheet(s, 'maple-rec', it, true);
    expect(again).toContain('gl-still');
    expect(again).toContain('gl-stamp');
  });

  it('coll-buy buys, equips, persists and keeps the sheet open', () => {
    const s = mid();
    const gid = GOALS.find((g) => g.id.startsWith('item-') && g.venue === 'maple-rec')!;
    // no DOM here: a stub root that records the sheet being put back
    const inserted: string[] = [];
    const root = { querySelector: () => null, insertAdjacentHTML: (_w: string, h: string) => inserted.push(h) };
    const host = { data: s, root, persist: vi.fn(), render: vi.fn(), toast: vi.fn() } as unknown as PluginHost;
    ACTIONS['coll-buy'](host, ['maple-rec', gid.reward]);
    expect(host.render).toHaveBeenCalled();
    expect(inserted.length).toBe(1);
    expect(inserted[0]).toContain('data-sheet="collection"');
    expect(inserted[0]).toContain('gl-still');
    expect(host.data.equipped[item(gid.reward)!.slot]).toBe(gid.reward);
    expect(host.data.owned).toContain(gid.reward);
    expect(host.persist).toHaveBeenCalled();
  });

  it('trophiesTab does not write to the save while rendering', () => {
    const s = mid();
    s.trophies.push(CUPS[0].trophy);
    const before = JSON.stringify(s.ext);
    trophiesTab(s);
    expect(JSON.stringify(s.ext)).toBe(before);
  });

  it('a returning player gets the (i) in the Venues heading, not a floating strip', () => {
    const s = mid();
    s.stats.racks = 4;
    const head = pickerHtml(s, 'neighborhood');
    expect(head).toMatch(/<h2 class="section-h vp-h">Venues <small[^>]*>[^<]*<\/small><button[^>]*data-act="career-rules"/);
    expect(slot('career-picker', s)).not.toContain('rx-chip');
    s.stats.racks = 0;
    expect(pickerHtml(s, 'neighborhood')).not.toContain('career-rules');
    expect(slot('career-picker', s)).toContain('rx-chip');
  });
});
