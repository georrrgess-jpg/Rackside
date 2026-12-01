import { describe, it, expect } from 'vitest';
import { PHY, POCKETS } from '../src/core/table';
import { makeBall, rack, run, newSim, step, applyStrike, strikeVec, cloneBalls, spot8, canPlace, Ball } from '../src/core/physics';

const R = PHY.R;
function shoot(B: Ball[], ang: number, pow: number, a = 0, b = 0) {
  applyStrike(B, strikeVec({ ang, pow, a, b }));
  return run(B);
}
function noOverlap(B: Ball[]) {
  const on = B.filter((b) => b.on);
  for (let i = 0; i < on.length; i++)
    for (let j = i + 1; j < on.length; j++) {
      const d = Math.hypot(on[i].x - on[j].x, on[i].y - on[j].y);
      if (d < 2 * R - 0.05) return false;
    }
  return true;
}

describe('table geometry', () => {
  it('is a 2:1 table with six pockets, two on the long rails', () => {
    expect(PHY.W / PHY.H).toBe(2);
    expect(POCKETS.length).toBe(6);
    expect(POCKETS[1].x).toBe(440);
    expect(POCKETS[4].x).toBe(440);
  });
});

describe('physics fixtures', () => {
  it('fast break: no tunnelling, everything settles inside the bound', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const B = rack(seed);
      const sim = shoot(B, 0, 1);
      expect(sim.timedOut).toBe(false);
      const recov = sim.events.filter((e) => e.t === 'pk' && e.rec);
      expect(recov.length).toBe(0);
      for (const b of B) if (b.on) {
        const inside = b.x >= R - 0.5 && b.x <= PHY.W - R + 0.5 && b.y >= R - 0.5 && b.y <= PHY.H - R + 0.5;
        const inJaw = POCKETS.some((p) => Math.hypot(b.x - p.x, b.y - p.y) < 45);
        expect(inside || inJaw).toBe(true);
      }
      expect(noOverlap(B)).toBe(true);
    }
  });

  it('repeatability: same seed and strike give identical results', () => {
    const a = rack(42);
    const b = rack(42);
    shoot(a, 0.01, 0.95, 0.2, -0.3);
    shoot(b, 0.01, 0.95, 0.2, -0.3);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('rail rebound: head-on stun shot comes straight back slower', () => {
    const B = [makeBall(0, 600, 220)];
    const sim = shoot(B, 0, 0.3);
    const cu = sim.events.find((e) => e.t === 'cu');
    expect(cu).toBeTruthy();
    expect(Math.abs(B[0].y - 220)).toBeLessThan(0.5);
    expect(B[0].x).toBeLessThan(860);
  });

  it('ghost-ball contact: object ball leaves along the line of centres', () => {
    // cut shot: cue at (200,220), object at (500,250); aim at ghost (500-24*cos, ...)
    const ob = { x: 500, y: 250 };
    const target = { x: 700, y: 350 };
    const d = Math.hypot(target.x - ob.x, target.y - ob.y);
    const gx = ob.x - ((target.x - ob.x) / d) * 2 * R;
    const gy = ob.y - ((target.y - ob.y) / d) * 2 * R;
    const B = [makeBall(0, 200, 220), makeBall(1, ob.x, ob.y)];
    applyStrike(B, strikeVec({ ang: Math.atan2(gy - 220, gx - 200), pow: 0.6, a: 0, b: 0 }));
    // step until contact, then inspect the object ball direction
    const sim = run(B, 0.4);
    const hit = sim.events.find((e) => e.t === 'bb');
    expect(hit).toBeTruthy();
    const ang = Math.atan2(B[1].vy, B[1].vx);
    const want = Math.atan2(target.y - ob.y, target.x - ob.x);
    expect(Math.abs(ang - want) * (180 / Math.PI)).toBeLessThan(0.5);
  });

  it('draw pulls the cue ball back, follow pushes it on', () => {
    const mk = () => [makeBall(0, 300, 220), makeBall(1, 450, 220)];
    const draw = mk();
    shoot(draw, 0, 0.45, 0, -1);
    expect(draw[0].x).toBeLessThan(400);
    const follow = mk();
    shoot(follow, 0, 0.25, 0, 1);
    expect(follow[0].x).toBeGreaterThan(450);
    const stun = mk();
    shoot(stun, 0, 0.25, 0, 0);
    // a stun shot finishes between the draw and follow results
    expect(stun[0].x).toBeGreaterThan(draw[0].x);
    expect(stun[0].x).toBeLessThan(follow[0].x);
  });

  it('side spin changes the rail rebound angle', () => {
    const afterRail = (a: number) => {
      const B = [makeBall(0, 300, 300)];
      applyStrike(B, strikeVec({ ang: -Math.PI / 2 + 0.3, pow: 0.4, a, b: 0.8 }));
      const sim = newSim(B);
      while (step(sim) && !sim.events.length) {}
      return B[0].vx / Math.abs(B[0].vy);
    };
    // moving up-right into the top rail: right english is running (wider angle)
    expect(afterRail(1)).toBeGreaterThan(afterRail(0) + 0.1);
    expect(afterRail(-1)).toBeLessThan(afterRail(0) - 0.1);
  });

  it('scratch: cue ball rolled into a corner is pocketed with an event', () => {
    const B = [makeBall(0, 100, 100)];
    const sim = shoot(B, Math.atan2(-100, -100), 0.25);
    expect(B[0].on).toBe(false);
    expect(sim.events.some((e) => e.t === 'pk' && e.a === 0 && e.p === 0 && !e.rec)).toBe(true);
  });

  it('a ball frozen to the rail rolls into the corner', () => {
    const B = [makeBall(0, 300, R)];
    shoot(B, Math.PI, 0.3);
    expect(B[0].on).toBe(false);
    expect(B[0].pk).toBe(0);
  });

  it('side pocket captures a ball sent straight in', () => {
    const B = [makeBall(0, 440, 300)];
    shoot(B, -Math.PI / 2, 0.3);
    expect(B[0].pk).toBe(1);
  });

  it('settles smoothly in bounded time without speed-up', () => {
    const B = [makeBall(0, 100, 220)];
    const sim = shoot(B, 0.05, 1, 0.5, 0.5);
    expect(sim.timedOut).toBe(false);
    expect(sim.time).toBeLessThan(16);
  });

  it('8 respot never overlaps', () => {
    const B = rack(3);
    B[8].on = false;
    // block the foot spot with another ball
    B[1].x = 660;
    B[1].y = 220;
    for (const b of B) if (b.n !== 1 && b.n !== 8 && b.n !== 0) b.on = false;
    spot8(B);
    expect(B[8].on).toBe(true);
    expect(noOverlap(B)).toBe(true);
    expect(canPlace(B, B[8].x, B[8].y, false, 8)).toBe(true);
  });

  it('copies are independent', () => {
    const a = rack(1);
    const b = cloneBalls(a);
    b[0].x = 5;
    expect(a[0].x).not.toBe(5);
  });
});
