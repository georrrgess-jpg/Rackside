/** V14 menu navigation: tab order, touch-down navigation rules and the screen-swap motion table (no browser). */
import { describe, it, expect } from 'vitest';
import { navTab, navOnPress, navPressSwallows, screenMotion, screenDir, type Dir } from '../src/ui/fx';
import { bottomNav } from '../src/ui/screens';

describe('bottom nav', () => {
  it('maps nav actions to tab order and ignores everything else', () => {
    expect(['nav:home', 'nav:career', 'nav:club', 'nav:shop'].map(navTab)).toEqual([0, 1, 2, 3]);
    for (const a of ['nav:settings', 'nav:ranked', 'nav', 'career-play']) expect(navTab(a)).toBe(-1);
    // a sub-route on a tab is still that tab
    expect(navTab('nav:club:goals')).toBe(2);
  });

  it('navigates on touch-down only for a primary press on another tab, outside a match', () => {
    expect(navOnPress('nav:career', false, 'home')).toBe(true);
    expect(navOnPress('nav:career', true, 'career')).toBe(false); // already there: the click path handles it
    expect(navOnPress('nav:career', false, 'match')).toBe(false);
    expect(navOnPress('nav:career', false, 'home', 2)).toBe(false); // right button
    expect(navOnPress('nav:settings', false, 'home')).toBe(false); // not a tab
  });

  it('swallows only the click that ends the same press', () => {
    const p = { act: 'nav:shop', t: 1000 };
    expect(navPressSwallows(p, 'nav:shop', 1100)).toBe(true);
    expect(navPressSwallows(p, 'nav:club', 1100)).toBe(false); // scrubbed to another tab: that one must fire
    expect(navPressSwallows(p, 'nav:shop', 3000)).toBe(false); // a later, separate click
    expect(navPressSwallows(null, 'nav:shop', 1100)).toBe(false); // keyboard: no press before the click
  });

  it('renders one nav with the lens index and aria-current on the active tab', () => {
    const html = bottomNav('club');
    expect(html).toContain('style="--i:2"');
    expect(html.match(/aria-current="page"/g)?.length).toBe(1);
    expect(html).toMatch(/class="nav-btn on" data-act="nav:club" aria-current="page"/);
  });
});

describe('screen swap motion', () => {
  const dirs: Dir[] = ['left', 'right', 'fwd', 'back', 'rise', 'fade'];

  it('slides tabs by tab order', () => {
    expect(screenDir('home', 'shop')).toBe('left');
    expect(screenDir('shop', 'career')).toBe('right');
    expect(screenMotion('left').x).toBeGreaterThan(0);
    expect(screenMotion('right').x).toBeLessThan(0);
  });

  it('keeps every swap short and fades through (outgoing nearly gone before the incoming shows)', () => {
    for (const d of dirs) {
      const m = screenMotion(d);
      expect(m.enterMs).toBeGreaterThanOrEqual(180);
      expect(m.enterMs).toBeLessThanOrEqual(320);
      // V26: a tab's glide starts with its fade (both delayed): the fade ends no later than the glide does
      const tab = d === 'left' || d === 'right';
      expect(m.fadeDelayMs + m.fadeMs).toBeLessThanOrEqual(m.enterMs + (tab ? m.fadeDelayMs : 0));
      expect(m.leaveMs).toBeLessThanOrEqual(m.fadeDelayMs + m.fadeMs);
      expect(m.fadeDelayMs).toBeGreaterThan(0);
    }
  });

  it('tab switches are one layer with no list cascade; drill-ins keep the cascade', () => {
    expect(screenMotion('left').cascade).toBe(false);
    expect(screenMotion('right').cascade).toBe(false);
    expect(screenMotion('fwd').cascade).toBe(true);
    // V26 (MOT-03): the tab glide is visible for 260-300 ms
    expect(screenMotion('left').enterMs).toBeGreaterThanOrEqual(260);
    expect(screenMotion('left').enterMs).toBeLessThanOrEqual(300);
  });
});
