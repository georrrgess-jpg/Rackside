import { describe, it, expect } from 'vitest';
import { spinDrag, clampUnit, snapCentre, pickerPlace, pickerSize, pickerFitD, segInRect, SPIN_PER_PX, SNAP, SPIN_CHIPS } from '../src/features/spin-picker';
import { tableRect, feltRect, bannerWidth, streakTier, centreBusy } from '../src/features/hud-polish';
import { reactBox } from '../src/features/cast';

describe('V26 spin picker math', () => {
  it('drags relatively: 1 px is 0.01 spin, with no jump at touch-down', () => {
    expect(SPIN_PER_PX).toBe(0.01);
    expect(spinDrag([0.3, -0.2], 0, 0)).toEqual([0.3, -0.2]);
    expect(spinDrag([0, 0], 20, 0)).toEqual([0.2, 0]);
    // screen y grows downward: dragging down adds draw
    expect(spinDrag([0, 0], 0, 30)).toEqual([0, -0.3]);
    expect(spinDrag([0.5, 0.5], -10, -10)).toEqual([0.4, 0.6]);
  });
  it('snaps to centre near the middle', () => {
    expect(snapCentre(0.05, 0.03)).toEqual([0, 0]);
    expect(snapCentre(0.1, 0)).toEqual([0.1, 0]);
    expect(spinDrag([0.2, 0], -16, 0)).toEqual([0, 0]);
    expect(SNAP).toBeLessThan(0.1);
  });
  it('clamps to the unit circle', () => {
    const [a, b] = clampUnit(3, 4);
    expect(a).toBeCloseTo(0.6);
    expect(b).toBeCloseTo(0.8);
    const [c, d] = spinDrag([0, 0], 300, -300);
    expect(Math.hypot(c, d)).toBeLessThanOrEqual(1.0001);
    expect(c).toBeCloseTo(0.71, 1);
    expect(d).toBeCloseTo(0.71, 1);
    expect(clampUnit(0.2, 0.1)).toEqual([0.2, 0.1]);
  });
  it('has the five quick chips', () => {
    expect(SPIN_CHIPS.map((c) => c[0])).toEqual(['Centre', 'Follow', 'Draw', 'Left', 'Right']);
  });
  it('sizes the ball at about 200 px, smaller on small screens', () => {
    expect(pickerSize(390, 844, 613)).toBe(200);
    expect(pickerSize(320, 568, 470)).toBeLessThan(200);
    expect(pickerSize(320, 568, 470)).toBeGreaterThanOrEqual(120);
    expect(pickerSize(844, 390, 330)).toBeLessThanOrEqual(180);
  });
  it('sits over the lower table and moves off the cue ball', () => {
    const root = { w: 390, h: 844 };
    const slot = { left: 10, top: 96, width: 330, height: 613 };
    const size = { w: 220, h: 300 };
    const p = pickerPlace(root, slot, size, 'right', null);
    expect(p.top + size.h).toBeLessThanOrEqual(slot.top + slot.height);
    expect(p.left + size.w).toBeLessThanOrEqual(slot.left + slot.width);
    // a cue ball under the default spot sends it to the top half
    const cue = { x: p.left + 100, y: p.top + 150 };
    const q = pickerPlace(root, slot, size, 'right', cue);
    const covers = cue.x > q.left && cue.x < q.left + size.w && cue.y > q.top && cue.y < q.top + size.h;
    expect(covers).toBe(false);
    expect(q.top).toBeLessThan(p.top);
    // landscape: beside the control column, vertically centred, off the cue ball too
    const lr = { w: 844, h: 390 };
    const ls = { left: 6, top: 56, width: 626, height: 330 };
    const lz = { w: 200, h: 300 };
    const l1 = pickerPlace(lr, ls, lz, 'right', null);
    expect(l1.top).toBeGreaterThanOrEqual(4);
    expect(l1.top + lz.h).toBeLessThanOrEqual(lr.h);
    const l2 = pickerPlace(lr, ls, lz, 'right', { x: l1.left + 50, y: l1.top + 50 });
    expect(l2.left).toBeLessThan(l1.left);
  });
});

describe('V26 table-sized moments', () => {
  it('finds the table inside a wider slot (portrait, height-limited)', () => {
    const t = tableRect({ left: 10, top: 91, width: 262, height: 366 });
    expect(t.height).toBe(366);
    expect(t.width).toBeCloseTo(196, 0);
    expect(t.left + t.width / 2).toBeCloseTo(10 + 131, 5);
  });
  it('centres the table in a landscape slot', () => {
    const box = { left: 6, top: 56, width: 626, height: 330 };
    const t = tableRect(box);
    expect(Math.abs(t.left + t.width / 2 - (box.left + box.width / 2))).toBeLessThan(0.5);
    expect(Math.abs(t.top + t.height / 2 - (box.top + box.height / 2))).toBeLessThan(0.5);
  });
  it('keeps the banner inside the felt at 320x568 and modest in landscape', () => {
    const box = { left: 10, top: 60, width: 262, height: 470 };
    const f = feltRect(box);
    expect(bannerWidth(box)).toBeLessThanOrEqual(f.width);
    const land = { left: 6, top: 56, width: 626, height: 330 };
    expect(bannerWidth(land)).toBeLessThan(feltRect(land).width * 0.7);
  });
  it('tiers the streak by run', () => {
    expect(streakTier(0)).toBe(-1);
    expect(streakTier(1)).toBe(-1);
    expect(streakTier(2)).toBe(0);
    expect(streakTier(3)).toBe(1);
    expect(streakTier(5)).toBe(2);
    expect(streakTier(7)).toBe(3);
    expect(streakTier(12)).toBe(3);
  });
  it('centreBusy is false without a DOM moment', () => {
    expect(centreBusy({ querySelector: () => null } as unknown as HTMLElement)).toBe(false);
    expect(centreBusy({ querySelector: () => ({}) } as unknown as HTMLElement)).toBe(true);
  });
});

describe('V26 rival reaction placement', () => {
  it('covers the rival plate, never below it', () => {
    const plate = { left: 200, top: 6, width: 140, height: 42 };
    const b = reactBox({ w: 390 }, plate, 120);
    expect(b.top).toBe(plate.top);
    expect(b.height).toBe(plate.height);
    expect(b.left + b.width).toBe(plate.left + plate.width);
  });
  it('grows left into the top bar for a long line, within two thirds of the screen', () => {
    const plate = { left: 200, top: 6, width: 120, height: 40 };
    const b = reactBox({ w: 320 }, plate, 400);
    expect(b.width).toBeGreaterThan(plate.width);
    expect(b.width).toBeLessThanOrEqual(320 * 0.66 + 1);
    expect(b.left).toBeGreaterThanOrEqual(8);
  });
});

describe('V26 spin picker keeps off the aim line', () => {
  it('measures how much of a segment a rect hides', () => {
    expect(segInRect(0, 50, 100, 50, 20, 0, 60, 100)).toBeCloseTo(40);
    expect(segInRect(0, 0, 10, 0, 20, 20, 30, 30)).toBe(0);
    expect(segInRect(25, 25, 25, 26, 20, 20, 30, 30)).toBeCloseTo(1);
  });
  it('picks a spot that clears the cue ball and the line to the target', () => {
    // landscape: the cue on the left, the line running right through the default spot (beside the controls)
    const root = { w: 844, h: 390 };
    const slot = { left: 6, top: 56, width: 626, height: 330 };
    const size = { w: 196, h: 300 };
    const free = pickerPlace(root, slot, size, 'right', null);
    expect(free.clear).toBe(true);
    const cue = { x: 120, y: 220 };
    const aim = { x: 560, y: 220 };
    const p = pickerPlace(root, slot, size, 'right', cue, aim);
    const hit = segInRect(cue.x, cue.y, aim.x, aim.y, p.left, p.top, p.left + size.w, p.top + size.h);
    // nowhere clears a line across most of the table: the least-hiding spot, flagged so the card ghosts on drag
    expect(p.clear).toBe(false);
    expect(hit).toBeLessThan(segInRect(cue.x, cue.y, aim.x, aim.y, free.left, free.top, free.left + size.w, free.top + size.h) + 1);
    // a short line on the left half: the default spot on the right clears it
    const q = pickerPlace(root, slot, size, 'right', { x: 80, y: 120 }, { x: 260, y: 300 });
    expect(q.clear).toBe(true);
    expect(q.left).toBe(free.left);
  });
  it('portrait: a guide up the middle sends the card to the side that hides least, never onto the cue ball', () => {
    const root = { w: 390, h: 844 };
    const slot = { left: 10, top: 96, width: 330, height: 613 };
    const size = { w: 150, h: 230 };
    const cue = { x: 290, y: 600 };
    const aim = { x: 290, y: 200 };
    const p = pickerPlace(root, slot, size, 'right', cue, aim);
    expect(p.clear).toBe(true);
    expect(p.left + size.w).toBeLessThan(cue.x - 12);
  });
});

describe('V26 fix: the spin card at the break keeps the rack in view', () => {
  it('shrinks the ball to fit between the target and the cue ball, or gives up (0)', () => {
    // 390x844 practice break: ghost ball at y 287, cue ball at y 583, card overhead 119 px
    const d2 = pickerFitD(200, 119, { y: 583 }, { y: 287 });
    expect(d2).toBeGreaterThanOrEqual(100);
    expect(d2).toBeLessThan(200);
    expect(pickerFitD(200, 119, { y: 583 }, { y: 100 })).toBe(200);
    // 320x568: no room for even the smallest ball
    expect(pickerFitD(166, 119, { y: 365 }, { y: 160 })).toBe(0);
  });
  it('a guide straight up the table: the fitted card sits between target and cue ball, off both', () => {
    const root = { w: 390, h: 844 };
    const slot = { left: 10, top: 95, width: 328, height: 638 };
    const cue = { x: 174, y: 583 };
    const aim = { x: 174, y: 287 };
    const d2 = pickerFitD(200, 119, cue, aim);
    const size = { w: 220, h: d2 + 119 };
    const p = pickerPlace(root, slot, size, 'right', cue, aim);
    expect(p.top).toBeGreaterThan(aim.y + 12);
    expect(p.top + size.h).toBeLessThan(cue.y - 12);
    // a full-size card has nowhere to go but over the rack or the cue ball: it never takes the cue ball
    const big = { w: 220, h: 319 };
    const q = pickerPlace(root, slot, big, 'right', cue, aim);
    expect(cue.y > q.top && cue.y < q.top + big.h).toBe(false);
  });
});

describe('V26 rival reaction keeps the player name readable', () => {
  it('never reaches past minLeft', () => {
    const plate = { left: 179, top: 2, width: 88, height: 44 };
    const b = reactBox({ w: 320 }, plate, 200, 142);
    expect(b.left).toBeGreaterThanOrEqual(142);
    expect(b.left + b.width).toBe(267);
    // the plate itself is the floor
    expect(reactBox({ w: 320 }, plate, 200, 250).width).toBe(88);
  });
});
