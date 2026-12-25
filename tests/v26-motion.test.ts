/** V26 workstream G: navigation motion, sheets, toasts, idle gate and save robustness (no browser). */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { enterScreen, tabExposure, screenMotion, bezier, leaveDrift } from '../src/ui/fx';
import { idleOkAt } from '../src/ui/idle-gate';
import { sheetXAction } from '../src/ui/sheet-x';
import { newSave, repair, persist, memoryStore, isStorageFull, BACKUP_KEY, SAVE_KEY, type Store } from '../src/game/save';

const src = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

/** the smallest stand-in for a rendered #app with one screen */
function fakeRoot(screen: string, cls: string[] = []) {
  const set = new Set(cls);
  const sc = {
    classList: { add: (...c: string[]) => c.forEach((x) => set.add(x)), remove: (...c: string[]) => c.forEach((x) => set.delete(x)), contains: (c: string) => set.has(c) },
    get offsetWidth() {
      return 0;
    },
  };
  const root = { dataset: { screen }, querySelector: () => sc };
  return { root: root as unknown as HTMLElement, set };
}

beforeAll(() => {
  (globalThis as unknown as { window: unknown }).window ??= { setTimeout: () => 0 };
  (globalThis as unknown as { performance: unknown }).performance ??= { now: () => Date.now() };
});

describe('V26 MOT-01: Results reveals once', () => {
  it('enterScreen adds no .enter cascade for Results (it stages its own reveal)', () => {
    const r = fakeRoot('results', ['results']);
    enterScreen(r.root, false, 'rise');
    expect(r.set.has('enter')).toBe(false);
    expect([...r.set].some((c) => c.startsWith('enter-'))).toBe(false);
  });
  it('other drill-ins keep their cascade', () => {
    const r = fakeRoot('academy');
    enterScreen(r.root, false, 'fwd');
    expect(r.set.has('enter')).toBe(true);
  });
  it('the CSS cascade delays never reach Results', () => {
    const css = src('src/styles.css');
    expect(css).not.toMatch(/\n\.screen\.enter > \.column > :nth-child\(\d\)/);
    expect(css).toMatch(/\.screen\.enter:not\(\.results\) > \.column > :nth-child\(2\)/);
  });
});

describe('V26 MOT-03: directional tabs, never double-exposed', () => {
  it('the old tab and the new one are never both above 0.4 opacity', () => {
    for (const d of ['left', 'right'] as const) {
      let worst = 0;
      for (let t = 0; t <= 400; t += 2) {
        const e = tabExposure(t, d);
        worst = Math.max(worst, Math.min(e.out, e.in));
      }
      expect(worst).toBeLessThanOrEqual(0.4);
    }
  });
  it('the old tab is gone within 120 ms, the new one starts at 60-80 ms and glides ~40 px over 260-300 ms', () => {
    const m = screenMotion('left');
    expect(tabExposure(120).out).toBeCloseTo(0, 5);
    expect(m.fadeDelayMs).toBeGreaterThanOrEqual(60);
    expect(m.fadeDelayMs).toBeLessThanOrEqual(80);
    expect(Math.abs(m.x)).toBeGreaterThanOrEqual(36);
    expect(Math.abs(m.x)).toBeLessThanOrEqual(44);
    expect(m.enterMs).toBeGreaterThanOrEqual(260);
    expect(m.enterMs).toBeLessThanOrEqual(300);
    expect(tabExposure(m.fadeDelayMs + m.fadeMs).in).toBeCloseTo(1, 5);
    // the outgoing tab moves 24-32 px the way the tab is going
    const x = Math.abs(Number(/translate3d\((-?\d+)px/.exec(leaveDrift('left') ?? '')?.[1]));
    expect(x).toBeGreaterThanOrEqual(24);
    expect(x).toBeLessThanOrEqual(32);
  });
  it('bezier() matches the curve end points and is monotonic for an ease-in', () => {
    const e = bezier(0.4, 0, 1, 1);
    expect(e(0)).toBe(0);
    expect(e(1)).toBe(1);
    let prev = 0;
    for (let t = 0.05; t < 1; t += 0.05) {
      expect(e(t)).toBeGreaterThanOrEqual(prev);
      prev = e(t);
    }
  });
});

describe('V26 MOT-05/06 + M11: sheets close through dismissSheet and share one X', () => {
  it("no '.sheet-wrap' removal by .remove() is left in G's files", () => {
    const files = ['src/app.ts', 'src/features/turning.ts', 'src/ui/review.ts', 'src/features/studio.ts', 'src/features/workshop.ts'];
    for (const f of files) {
      const s = src(f);
      expect(s, f).not.toMatch(/sheet-wrap[^\n]*\)\?\.remove\(\)/);
      expect(s, f).not.toMatch(/data-sheet="[^"]+"\]'\)\?\.remove\(\)/);
      expect(s, f).not.toMatch(/\bwrap\.remove\(\)/);
    }
  });
  it('an open sheet no longer pauses the whole screen with a :has() rule', () => {
    expect(src('src/styles.css')).not.toMatch(/#app:has\(> \.sheet-wrap\) > \.screen \*/);
    expect(src('src/styles.css')).toMatch(/\.anim-hold,/);
  });
  it('the corner X: menus always, matches only where the sheet can already be closed, never on a choice', () => {
    const base = { nox: false, kind: 'daily', inMatch: false, acts: ['daily-claim:0', 'close-sheet'], hasIconClose: false };
    expect(sheetXAction(base)).toBe('close-sheet');
    expect(sheetXAction({ ...base, acts: ['ledger:x'] })).toBe('close-sheet');
    expect(sheetXAction({ ...base, kind: 'now-playing', acts: ['preview:a', 'now-playing-close'] })).toBe('now-playing-close');
    expect(sheetXAction({ ...base, nox: true })).toBeNull();
    expect(sheetXAction({ ...base, kind: 'confirm' })).toBeNull();
    expect(sheetXAction({ ...base, hasIconClose: true })).toBeNull();
    expect(sheetXAction({ ...base, inMatch: true, kind: 'pause', acts: ['resume', 'close-sheet'] })).toBe('close-sheet');
    expect(sheetXAction({ ...base, inMatch: true, kind: 'whatever', acts: ['lesson-retry'] })).toBeNull();
  });
});

describe('V26 PERF-2: the idle gate', () => {
  const quiet = { match: false, title: false, inputAt: -1e9 };
  it('is closed in a match, under the title, while hidden, and within 600 ms of a touch', () => {
    expect(idleOkAt(10_000, quiet)).toBe(true);
    expect(idleOkAt(10_000, { ...quiet, match: true })).toBe(false);
    expect(idleOkAt(10_000, { ...quiet, title: true })).toBe(false);
    expect(idleOkAt(10_000, { ...quiet, hidden: true })).toBe(false);
    expect(idleOkAt(10_000, { ...quiet, inputAt: 9_500 })).toBe(false);
    expect(idleOkAt(10_000, { ...quiet, inputAt: 9_300 })).toBe(true);
    expect(idleOkAt(10_000, { ...quiet, holdUntil: 10_200 })).toBe(false);
  });
  it('cue art no longer forces idle callbacks with a timeout', () => {
    expect(src('src/ui/cue.ts')).not.toMatch(/requestIdleCallback\(cb, \{ timeout \}\)/);
  });
});

describe('V26 HAP-1 / BUG-3: saves', () => {
  it('a new save feels taps; an old save keeps its haptics choice', () => {
    expect(newSave().settings.haptics).toBe(true);
    expect(repair(JSON.parse(JSON.stringify(newSave()))).save.settings.haptics).toBe(true);
    const old = JSON.parse(JSON.stringify(newSave()));
    old.settings.haptics = false;
    expect(repair(old).save.settings.haptics).toBe(false);
    // a save from before the setting existed stays off
    const older = JSON.parse(JSON.stringify(newSave()));
    delete older.settings.haptics;
    expect(repair(older).save.settings.haptics).toBe(false);
  });
  it('a full device drops the backup and retries once, then reports storage full', () => {
    const mem = memoryStore();
    let room = 2; // writes that still fit
    const writes: string[] = [];
    const store: Store = {
      available: true,
      read: (k) => mem.read(k),
      write: (k, v) => {
        writes.push(k);
        if (room <= 0) return false;
        room--;
        return mem.write(k, v);
      },
      remove: (k) => {
        mem.remove(k);
        if (k === BACKUP_KEY) room++;
      },
    };
    const s = newSave();
    expect(persist(store, s)).toBe(true);
    s.coins += 5;
    // the backup write takes the last room; the main write fails, the backup is dropped, the retry fits
    expect(persist(store, s)).toBe(true);
    expect(isStorageFull()).toBe(false);
    expect(writes.filter((k) => k === SAVE_KEY).length).toBe(3);
    room = 0;
    s.coins += 5;
    store.remove = (k) => mem.remove(k);
    expect(persist(store, s)).toBe(false);
    expect(isStorageFull()).toBe(true);
  });
  it('the Results call uses resultsScreenV26 and replays no win/loss stinger', () => {
    const app = src('src/app.ts');
    expect(app).toMatch(/resultsScreenV26\(s, s\.lastResult/);
    expect(app).not.toMatch(/'win' : 'loss'\)/);
  });
  it('a double tap cannot stack two confirms (withLiveCheck returns early)', () => {
    expect(src('src/app.ts')).toMatch(/BUG-6[\s\S]{0,160}data-sheet="confirm"\]:not\(\.closing\)'\)\) return;/);
  });
});

describe('V26 G fixes: swapped sheets, toasts, calm, header and selection glide', () => {
  it('a sheet swapped in place is re-dressed with its corner X (both branches of swapSheet)', () => {
    const fx = src('src/ui/fx.ts');
    const body = fx.slice(fx.indexOf('export function swapSheet'), fx.indexOf('export function closeSheetAnimated'));
    expect(body.match(/dressSheet\(w, panel\)/g)?.length).toBe(2);
    const sx = src('src/ui/sheet-x.ts');
    expect(sx).toMatch(/export function dressSheet\(wrap: HTMLElement, panel\?: HTMLElement\)/);
    // an X added by the watcher is not kept as an explicit opt-out when the panel changes
    expect(sx).toMatch(/noxAuto/);
  });
  it('a long toast wraps (up to three lines) instead of cutting its key words', () => {
    const css = src('src/ui/toast.css');
    const base = css.slice(0, css.indexOf('}'));
    expect(base).not.toMatch(/white-space:\s*nowrap/);
    expect(base).toMatch(/-webkit-line-clamp:\s*3/);
    expect(base).toMatch(/z-index:\s*70/);
  });
  it('calm mode holds the room drift and every layer over the screen', () => {
    expect(src('src/ui/ui-v23.css')).toMatch(/#app\.calm::before\s*\{\s*animation-play-state:\s*paused/);
    expect(src('src/ui/anim-pause.ts')).toMatch(/for \(const c of root\.children\)/);
  });
  it('the header holds still through the press and the exit, and the wallet is carried across tabs', () => {
    const fx = src('src/ui/fx.ts');
    expect(fx).toMatch(/movers\(part, 'left', true\)\.move/);
    expect(fx).toMatch(/movers\(part, dir, true\)/);
    expect(fx).toMatch(/oldWallet\.style\.visibility = 'hidden'/);
    // the new tab starts early enough that no frame shows neither screen
    expect(screenMotion('left').fadeDelayMs).toBeLessThanOrEqual(70);
    let worst = 0;
    for (let t = 0; t <= 400; t += 2) {
      const e = tabExposure(t, 'left');
      worst = Math.max(worst, Math.min(e.out, e.in));
    }
    expect(worst).toBeLessThan(0.4);
  });
  it('tab rows and segmented controls glide their selection (MOT-10)', () => {
    const app = src('src/app.ts');
    expect(app).toMatch(/captureSel\(t\)/);
    expect(app).toMatch(/glideSel\(this\.root, sel\)/);
    expect(src('src/styles.css')).toMatch(/\.sel-glide \{/);
  });
});
