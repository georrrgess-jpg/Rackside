/** V23 touch feel and screen choreography: the pure pieces (no browser). */
import { describe, it, expect } from 'vitest';
import { rippleGeom } from '../src/ui/press';
import { staggerDelay, leaveDrift, type Dir } from '../src/ui/fx';

describe('tap ripple', () => {
  it('is centred on the touch point and big enough to reach the farthest corner', () => {
    const g = rippleGeom(200, 52, 30, 20);
    expect(g.left + g.d / 2).toBeCloseTo(30, 0);
    expect(g.top + g.d / 2).toBeCloseTo(20, 0);
    expect(g.d / 2).toBeGreaterThanOrEqual(Math.hypot(170, 32));
  });
  it('covers the whole button from the centre too', () => {
    const g = rippleGeom(100, 44, 50, 22);
    expect(g.d).toBeGreaterThanOrEqual(Math.ceil(2 * Math.hypot(50, 22)));
  });
});

describe('screen choreography', () => {
  it('staggers the first cards and lets the tail ride with the last one', () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(1)).toBeGreaterThan(0);
    expect(staggerDelay(3)).toBeGreaterThan(staggerDelay(2));
    expect(staggerDelay(40)).toBe(staggerDelay(7));
    // the whole deal stays short
    expect(staggerDelay(99)).toBeLessThanOrEqual(300);
  });
  it('drifts the outgoing screen against the incoming slide, transform only', () => {
    expect(leaveDrift('left')).toMatch(/^translate3d\(-\d+px, 0px, 0\)$/);
    expect(leaveDrift('right')).toMatch(/^translate3d\(\d+px, 0px, 0\)$/);
    expect(leaveDrift('fwd')).toMatch(/scale\(0\.9\d*\)/); // V24: a push recedes into depth
    for (const d of ['left', 'right', 'fwd', 'back', 'rise', 'fade'] as Dir[]) {
      const t = leaveDrift(d);
      if (t) expect(t).not.toMatch(/opacity|top|left:/);
    }
  });
});
