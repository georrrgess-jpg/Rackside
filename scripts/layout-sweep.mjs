/**
 * Layout sweep: visits every menu screen with fresh, mid-career and veteran saves across the
 * supported viewport matrix and reports document overflow, clipped text, overlapping controls and
 * undersized tap targets. Screenshots are taken only where something was found.
 *
 * Usage: node scripts/layout-sweep.mjs <url> <outDir> [--screens a,b] [--quick]
 * Exit code 0 always; read <outDir>/report.json (and report.md).
 *
 * Exceptions are narrow and explicit: elements (or ancestors) with [data-sweep-skip] are decorative
 * crops; text with `text-overflow: ellipsis` and a title attribute or aria-label is a documented
 * secondary-name ellipsis with a full-label path.
 */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync, writeFileSync } from 'node:fs';

const [url = 'http://localhost:4173/', out = 'sweep-out'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const argScreens = process.argv.find((a) => a.startsWith('--screens='))?.split('=')[1];
const quick = process.argv.includes('--quick');
mkdirSync(out, { recursive: true });

const VIEWPORTS = [
  { name: 'p320x568', w: 320, h: 568 },
  { name: 'p390x664', w: 390, h: 664 },
  { name: 'p390x844', w: 390, h: 844 },
  { name: 'p430x932', w: 430, h: 932 },
  { name: 'l568x320', w: 568, h: 320 },
  { name: 'l844x390', w: 844, h: 390 },
  { name: 'd1280x800', w: 1280, h: 800 },
  // desktop browser zoom 150% and 200% (CSS viewport shrinks, device pixels grow)
  { name: 'z150-1280', w: 853, h: 533, dpr: 1.5 },
  { name: 'z200-1280', w: 640, h: 400, dpr: 2 },
];
const DEFAULT_SCREENS = ['home', 'career', 'academy', 'club', 'settings', 'results', 'nights', 'ranked', 'workshop', 'studio', 'tours', 'breaklab', 'versus', 'story', 'shop'];
const SCREENS = argScreens ? argScreens.split(',') : DEFAULT_SCREENS;

/** save fixtures, applied on top of the game's own fresh save */
const FIXTURES = {
  fresh: (s) => ({ ...s, onboarding: { ...s.onboarding, welcomed: true, tutorial: 'skipped', name: 'Sam' } }),
  mid: (s, all) => ({
    ...s,
    xp: 2400,
    coins: 1260,
    onboarding: { ...s.onboarding, welcomed: true, tutorial: 'done', name: 'Alexandria' },
    owned: [...new Set([...s.owned, ...all.filter((i, k) => k % 3 === 0).map((i) => i.id)])],
    stats: { ...s.stats, racks: 48, wins: 27, losses: 21, pots: 300 },
  }),
  veteran: (s, all) => ({
    ...s,
    xp: 99999,
    coins: 9999999,
    onboarding: { ...s.onboarding, welcomed: true, tutorial: 'done', name: 'Maximiliana' },
    owned: all.map((i) => i.id),
    stats: { ...s.stats, racks: 9999, wins: 7777, losses: 2222, pots: 99999, banks: 999, combos: 999, breakAndRuns: 99, goldenBreaks: 9, fouls: 999 },
    records: { bestRun: 15, fastestWin: 6 },
  }),
};

const CHECK = () => {
  const issues = [];
  const de = document.documentElement;
  if (de.scrollWidth > de.clientWidth + 1) issues.push({ kind: 'doc-overflow-x', detail: `${de.scrollWidth} > ${de.clientWidth}` });
  const vis = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') return null;
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const c = getComputedStyle(e);
      if (+c.opacity === 0 || c.pointerEvents === 'none' || e.inert || e.hidden) return null;
    }
    return r;
  };
  const skip = (el) => {
    if (el.closest('[data-sweep-skip], canvas, svg, .match, [aria-hidden="true"], .sr-only')) return true;
    // content of a collapsed <details> is not rendered for the player (its summary is)
    const d = el.closest('details:not([open])');
    return !!d && !el.closest('summary');
  };
  const label = (el) => (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const path = (el) => {
    const p = [];
    for (let e = el; e && e !== document.body && p.length < 4; e = e.parentElement) p.unshift(e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''));
    return p.join('>');
  };
  // clipped text: content wider/taller than its box while overflow hides it
  for (const el of document.querySelectorAll('body *')) {
    if (skip(el)) continue;
    if (!el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const r = vis(el);
    if (!r) continue;
    const cs = getComputedStyle(el);
    const hidesX = ['hidden', 'clip'].includes(cs.overflowX);
    const hidesY = ['hidden', 'clip'].includes(cs.overflowY);
    const ell = cs.textOverflow === 'ellipsis';
    if (hidesX && el.scrollWidth > el.clientWidth + 1) {
      if (ell && (el.title || el.getAttribute('aria-label') || el.closest('[title]'))) continue;
      issues.push({ kind: ell ? 'ellipsis-no-full-label' : 'clipped-x', el: path(el), text: label(el) });
    } else if (hidesY && el.scrollHeight > el.clientHeight + 2 && cs.webkitLineClamp === 'none') issues.push({ kind: 'clipped-y', el: path(el), text: label(el) });
    // text running off the viewport edge (content of a horizontal scroller is reachable by scrolling it)
    const inScroller = (() => {
      for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
        const c = getComputedStyle(e);
        if (['auto', 'scroll'].includes(c.overflowX) && e.scrollWidth > e.clientWidth + 1) return true;
      }
      return false;
    })();
    if (!inScroller && (r.right > innerWidth + 1 || r.left < -1)) issues.push({ kind: 'offscreen-x', el: path(el), text: label(el) });
  }
  // controls: overlaps and tap size
  const overlay = (el) => {
    // the app root itself is fixed, so only bars outside (or pinned inside) the scroll container count
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.position === 'fixed' || cs.position === 'sticky') return e;
      if (['auto', 'scroll'].includes(cs.overflowY) && e.scrollHeight > e.clientHeight + 1) return null;
    }
    return null;
  };
  // an open modal sheet is the only thing the player can use: controls behind it are not checked
  const modals = [...document.querySelectorAll('[aria-modal="true"]')].filter((m) => vis(m));
  const modal = modals[modals.length - 1];
  const ctrls = [...document.querySelectorAll('button, a[href], [role="button"], input, select, textarea, [data-act]')].filter((el) => !skip(el) && vis(el) && (!modal || modal.contains(el)));
  const boxes = ctrls.map((el) => ({ el, r: el.getBoundingClientRect() }));
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    if (a.r.width < 28 || a.r.height < 28) {
      if (!a.el.closest('.chip-row, .dots, [data-sweep-small]')) issues.push({ kind: 'small-target', el: path(a.el), text: label(a.el), size: `${Math.round(a.r.width)}x${Math.round(a.r.height)}` });
    }
    if (!label(a.el) && !a.el.matches('input, select, textarea')) issues.push({ kind: 'no-accessible-name', el: path(a.el) });
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      // a control deliberately layered on a card (it takes its own taps) is declared with data-sweep-layered
      if (a.el.closest('[data-sweep-layered]') || b.el.closest('[data-sweep-layered]')) continue;
      // content scrolling beneath a fixed/sticky bar is expected; reachability is checked at the end
      if (!!overlay(a.el) !== !!overlay(b.el)) continue;
      const ix = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const iy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (ix > 2 && iy > 2) {
        // only when both are actually on top at the overlap centre (sticky footers over scrolled content are fine if the content is covered)
        const cx = (Math.max(a.r.left, b.r.left) + Math.min(a.r.right, b.r.right)) / 2;
        const cy = (Math.max(a.r.top, b.r.top) + Math.min(a.r.bottom, b.r.bottom)) / 2;
        const top = document.elementFromPoint(cx, cy);
        if (top && (a.el.contains(top) || top.contains(a.el)) && (b.el.contains(top) || top.contains(b.el))) continue;
        const hitA = top && (a.el.contains(top) || a.el === top);
        const hitB = top && (b.el.contains(top) || b.el === top);
        if (hitA || hitB) issues.push({ kind: 'control-overlap', el: path(a.el), text: `${label(a.el)} ↔ ${label(b.el)}` });
      }
    }
  }
  // at the end of the scroll range, content controls in view must not be covered by a bar
  if (window.__sweepAtEnd) {
    for (const { el, r } of boxes) {
      if (overlay(el)) continue;
      if (r.bottom < 0 || r.top > innerHeight) continue;
      // clipped by its own scrolling container (a tall sheet): reachable by scrolling that, not hidden by a bar
      let clip = null;
      for (let e = el.parentElement; e && e !== document.body && !clip; e = e.parentElement) if (['auto', 'scroll'].includes(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1) clip = e;
      if (clip && r.bottom > clip.getBoundingClientRect().bottom + 1) continue;
      const cy = Math.min(r.bottom - 2, innerHeight - 1);
      const top = document.elementFromPoint(r.left + r.width / 2, cy);
      const bar = top && overlay(top);
      // only a bottom bar can hide content at the end of the scroll (content scrolling up under a sticky header is expected)
      if (bar && !el.contains(top) && bar.getBoundingClientRect().top > innerHeight / 2 && r.bottom > bar.getBoundingClientRect().top + 4) issues.push({ kind: 'covered-at-end', el: path(el), text: label(el) });
    }
  }
  return issues;
};

const browser = await chromium.launch();
const report = [];
let shots = 0;
for (const vp of quick ? VIEWPORTS.filter((v) => ['p320x568', 'p390x844', 'l844x390'].includes(v.name)) : VIEWPORTS) {
  for (const [fx, make] of Object.entries(FIXTURES)) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.dpr ?? 1, hasTouch: vp.w < 900, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(url);
    await page.waitForFunction(() => !!window.__rackside, null, { timeout: 15000 });
    await page.evaluate(
      ({ src }) => {
        const make = eval(src);
        const api = window.__rackside;
        const all = api.items ?? [];
        const s = make(api.save(), all);
        localStorage.setItem('rackside.save', JSON.stringify(s));
      },
      { src: `(${make.toString()})` },
    );
    await page.reload();
    await page.waitForFunction(() => !!window.__rackside, null, { timeout: 15000 });
    await page.waitForTimeout(600);
    // dismiss the title sequence: it stays on top of every menu until Play is tapped
    for (let k = 0; k < 3 && (await page.$('.title-screen')); k++) {
      await page.click('.title-screen', { position: { x: 5, y: 5 } }).catch(() => {});
      await page.click('.ts-play').catch(() => {});
      await page.waitForTimeout(900);
    }
    // the app saves its in-memory state on unload, which overwrote the fixture written above: apply it live too
    await page.evaluate(
      ({ src }) => {
        const api = window.__rackside;
        api.app.data = eval(src)(api.save(), api.items ?? []);
        api.app.persist();
        api.app.go('home');
      },
      { src: `(${make.toString()})` },
    );
    // story scenes play over menus on arrival; skip them so the menu underneath is what gets checked
    const skipScenes = async () => {
      for (let k = 0; k < 6; k++) {
        await page.waitForTimeout(250);
        const b = await page.$('.st-skip');
        if (!b) break;
        await b.click({ force: true }).catch(() => {});
      }
    };
    await skipScenes();
    for (const sc of SCREENS) {
      const ok = await page.evaluate((sc) => {
        const a = window.__rackside.app;
        try {
          if (sc === 'results' && !a.data.lastResult) return false;
          a.go(sc);
          // unknown screens fall back to Home: skip them instead of sweeping Home twice
          return a.screen === sc && (sc === 'home' || !document.querySelector('.screen.home'));
        } catch {
          return false;
        }
      }, sc);
      if (!ok) continue;
      await page.waitForTimeout(350);
      await skipScenes();
      // scroll through the screen so lazily laid-out content and the end of lists are covered
      const pages = await page.evaluate(() => {
        const sc = document.querySelector('.screen.active .scroll, .screen .scroll, main, .screen') || document.scrollingElement;
        return sc ? Math.min(6, Math.ceil(sc.scrollHeight / Math.max(1, sc.clientHeight))) : 1;
      });
      const found = [];
      for (let p = 0; p < Math.max(1, pages); p++) {
        if (p)
          await page.evaluate((p) => {
            const sc = document.querySelector('.screen.active .scroll, .screen .scroll, main, .screen') || document.scrollingElement;
            sc.scrollTop = sc.clientHeight * p * 0.9;
          }, p);
        if (p) await page.waitForTimeout(120);
        await page.evaluate((last) => (window.__sweepAtEnd = last), p === Math.max(1, pages) - 1);
        if (p === Math.max(1, pages) - 1)
          await page.evaluate(() => {
            const sc = document.querySelector('.screen.active .scroll, .screen .scroll, main, .screen') || document.scrollingElement;
            sc.scrollTop = sc.scrollHeight;
            document.scrollingElement.scrollTop = 1e6;
          });
        if (p === Math.max(1, pages) - 1) await page.waitForTimeout(150);
        for (const i of await page.evaluate(CHECK)) if (!found.some((f) => f.kind === i.kind && f.el === i.el && f.text === i.text)) found.push(i);
      }
      const row = { viewport: vp.name, fixture: fx, screen: sc, issues: found, errors: [...errors] };
      report.push(row);
      if (found.length && shots < 120) {
        shots++;
        await page.evaluate(() => {
          const sc = document.querySelector('.screen.active .scroll, .screen .scroll, main, .screen') || document.scrollingElement;
          if (sc) sc.scrollTop = 0;
        });
        await page.screenshot({ path: `${out}/${vp.name}-${fx}-${sc}.jpg`, quality: 60, type: 'jpeg' });
      }
      errors.length = 0;
    }
    await ctx.close();
  }
}
await browser.close();
writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 1));
const counts = {};
for (const r of report) for (const i of r.issues) counts[i.kind] = (counts[i.kind] ?? 0) + 1;
const lines = [`# Layout sweep: ${report.length} screen states`, '', '| Kind | Count |', '|---|---|', ...Object.entries(counts).map(([k, v]) => `| ${k} | ${v} |`), ''];
const uniq = new Map();
for (const r of report) for (const i of r.issues) {
  const key = `${i.kind}|${r.screen}|${i.el}|${i.text ?? ''}`;
  if (!uniq.has(key)) uniq.set(key, { ...i, screen: r.screen, where: [] });
  uniq.get(key).where.push(`${r.viewport}/${r.fixture}`);
}
lines.push('| Kind | Screen | Element | Text | Where |', '|---|---|---|---|---|');
for (const u of uniq.values()) lines.push(`| ${u.kind} | ${u.screen} | \`${u.el ?? ''}\` | ${(u.text ?? u.detail ?? u.size ?? '').replace(/\|/g, '/')} | ${u.where.slice(0, 4).join(', ')}${u.where.length > 4 ? ` +${u.where.length - 4}` : ''} |`);
const errs = report.filter((r) => r.errors.length);
if (errs.length) lines.push('', '## Page errors', ...errs.map((r) => `- ${r.viewport}/${r.fixture}/${r.screen}: ${r.errors.join('; ')}`));
writeFileSync(`${out}/report.md`, lines.join('\n'));
console.log(JSON.stringify(counts), 'states', report.length, 'unique', uniq.size);
