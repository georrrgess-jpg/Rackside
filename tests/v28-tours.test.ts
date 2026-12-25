/** V28 Tours: the Results route strip and the locked-Tours teaser order. */
import { describe, it, expect } from 'vitest';
import { newSave } from '../src/game/save';
import { TOURS, tour, venue } from '../src/game/data';
import { tourOpen } from '../src/game/economy';
import { routeStrip, lockedOrder } from '../src/features/tours';

const HOP = tour('neighborhood-hop')!;

describe('V28 route strip', () => {
  it('lights this stop, names the next one and shows each best as pips', () => {
    const s = newSave();
    s.tours[HOP.id] = [2, 0, 0];
    const html = routeStrip(s, HOP, 0);
    expect(html.match(/class="tr-node/g)?.length).toBe(3);
    expect(html).toMatch(/tr-node cur scored[^>]*aria-current="step"/);
    expect(html).toContain('tr-node next');
    expect(html).toContain(`<b>Next:</b> ${venue(HOP.stops[1].venue).name}`);
    expect(html.match(/<i class="on"><\/i>/g)?.length).toBe(2);
  });

  it('says so when every stop is full', () => {
    const s = newSave();
    s.tours[HOP.id] = [3, 3, 3];
    const html = routeStrip(s, HOP, 2);
    expect(html).toContain('All three stops at 3 points');
    expect(html).not.toContain('tr-node next');
  });
});

describe('V28 locked Tours teaser', () => {
  it('puts the Tour closest to opening first and skips open Tours', () => {
    const s = newSave();
    s.xp = 0;
    const order = lockedOrder(s);
    expect(order.length).toBe(TOURS.filter((t) => !tourOpen(s, t)).length);
    const need = (id: string) => Math.max(...tour(id)!.opensWith.map((v) => venue(v).xp));
    for (let i = 1; i < order.length; i++) expect(need(order[i].id)).toBeGreaterThanOrEqual(need(order[i - 1].id));
    s.xp = need(order[0].id);
    expect(lockedOrder(s).some((t) => t.id === order[0].id)).toBe(false);
  });
});
