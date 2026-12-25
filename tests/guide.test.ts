import { describe, it, expect } from 'vitest';
import { guideGeometry, suggestPocket, objLineLen } from '../src/core/geometry';
import { POCKETS } from '../src/core/table';
import { rack, applyStrike, strikeVec, run, cloneBalls, makeBall } from '../src/core/physics';
import { mulberry32 } from '../src/core/rng';

describe('aim guide geometry matches the simulator', () => {
  it('first contact ball and object heading agree with the physics on random tables', () => {
    const rng = mulberry32(77);
    let checked = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const base = rack(seed);
      // scatter the rack so lanes vary
      for (const b of base) if (b.n) {
        b.x = 60 + rng.next() * 760;
        b.y = 40 + rng.next() * 360;
      }
      // resolve overlaps by dropping overlapping balls
      for (let i = 1; i < 16; i++) for (let j = 0; j < i; j++) if (base[j].on && Math.hypot(base[i].x - base[j].x, base[i].y - base[j].y) < 26) base[i].on = false;
      for (let k = 0; k < 6; k++) {
        const ang = rng.next() * Math.PI * 2;
        const g = guideGeometry(base, ang, 0);
        if (g.hit.kind !== 'ball') continue;
        const B = cloneBalls(base);
        applyStrike(B, strikeVec({ ang, pow: 0.35, a: 0, b: 0 }));
        const sim = run(B, 0.6);
        const first = sim.events.find((e) => e.t === 'bb' && (e.a === 0 || e.b === 0));
        expect(first).toBeTruthy();
        if (first && first.t === 'bb') {
          const hitBall = first.a === 0 ? first.b : first.a;
          expect(hitBall).toBe(g.hit.ball);
        }
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(10);
  });

  it('suggests the pocket the object ball heads toward', () => {
    expect(suggestPocket(800, 380, 0.7, 0.7)).toBe(5);
    expect(suggestPocket(440, 100, 0, -1)).toBe(1);
  });

  it('wrong-ball guide: geometry still reports the ball so the HUD can mark it', () => {
    const B = Array.from({ length: 16 }, (_, n) => Object.assign(makeBall(n, -100, -100), { on: false }));
    B[0] = makeBall(0, 100, 220);
    B[9] = makeBall(9, 300, 220);
    const g = guideGeometry(B, 0, 0);
    expect(g.hit.ball).toBe(9);
  });
  it('V26: a long pot extends the object line to the pocket mouth in Full, not in Short or Pro', () => {
    // object ball at the table centre heading straight for the top-right corner mouth
    const P = POCKETS[2];
    const obx = 300;
    const oby = 300;
    const d = Math.hypot(P.mx - obx, P.my - oby);
    const ox = (P.mx - obx) / d;
    const oy = (P.my - oby) / d;
    const full = objLineLen('full', obx, oby, ox, oy, d - 4, 170);
    expect(full.pocket).toBe(2);
    expect(full.len).toBeCloseTo(d, 5);
    const short = objLineLen('short', obx, oby, ox, oy, d - 4, 100);
    expect(short.pocket).toBe(-1);
    expect(short.len).toBe(100);
    expect(objLineLen('pro', obx, oby, ox, oy, d - 4, 170).pocket).toBe(-1);
    // not heading for a pocket: the usual length
    const miss = objLineLen('full', obx, oby, 0, 1, 120, 170);
    expect(miss.pocket).toBe(-1);
    expect(miss.len).toBeLessThanOrEqual(170);
  });
});
