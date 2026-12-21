import { describe, it, expect } from 'vitest';
import { screenMotion, leaveDrift, type Dir } from '../src/ui/fx';
import { homeScreen } from '../src/ui/screens';
import { newSave } from '../src/game/save';

describe('V24 screen motion: shared axis and depth', () => {
  it('tabs share one axis: the outgoing tab slides the opposite way to the incoming one, most of the distance', () => {
    for (const d of ['left', 'right'] as Dir[]) {
      const m = screenMotion(d);
      const x = Number(/translate3d\((-?\d+)px/.exec(leaveDrift(d) ?? '')?.[1]);
      expect(Math.sign(x)).toBe(-Math.sign(m.x));
      expect(Math.abs(x)).toBeGreaterThanOrEqual(Math.abs(m.x) * 0.5);
    }
  });
  it('a push recedes the parent; a pop brings the parent forward from depth while the child falls away', () => {
    expect(leaveDrift('fwd')).toMatch(/scale\(0\.9\d*\)/);
    expect(screenMotion('fwd').x).toBeGreaterThan(0);
    expect(screenMotion('back').s).toBeLessThan(1);
    expect(leaveDrift('back')).toMatch(/^translate3d\(\d+px, 0px, 0\)$/);
  });
});

describe('V24 Home layout', () => {
  const s = newSave();
  s.onboarding.tutorial = 'done';
  s.onboarding.welcomed = true;
  s.stats.racks = 3;
  s.xp = 200;
  const html = homeScreen(s, true);
  it('puts the compete modes on a rail and the improve modes three across', () => {
    expect(html).toContain('class="mode-rail stagger"');
    expect(html).toContain('class="mode-grid mg-3 stagger"');
    expect(html).not.toMatch(/mg-3[^]*mt-wide/);
  });
  it('keeps one hero call to action ahead of the modes', () => {
    const hero = html.indexOf('is-hero');
    expect(hero).toBeGreaterThan(0);
    expect(html.indexOf('home-modes')).toBeGreaterThan(hero);
    expect(html.match(/is-hero/g)?.length).toBe(1);
  });
});
