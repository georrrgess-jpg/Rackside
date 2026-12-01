import { describe, it, expect } from 'vitest';
import { thinkSync, candidates, AiProfile } from '../src/core/ai';
import { newRack, placeCueBall, playHeadless, MatchCore } from '../src/core/match';
import { canPlace, cloneBalls } from '../src/core/physics';
import { RIVALS, rival } from '../src/game/data';
import { mixSeed } from '../src/core/rng';

function playRack(seed: number, p0: AiProfile, p1: AiProfile, maxShots = 200): { m: MatchCore; shots: number } {
  const m = newRack('t' + seed, seed, 0, (seed % 2) as 0 | 1);
  let shots = 0;
  while (!m.result && shots < maxShots) {
    const side = m.rules.turn;
    const d = thinkSync(m.balls, m.rules, side, side === 0 ? p0 : p1, mixSeed(seed, shots));
    if (d.place) {
      if (m.rules.bih !== 'none' || m.rules.isBreak) {
        const others = m.balls.map((b) => (b.n === 0 ? { ...b, on: false } : b));
        expect(canPlace(others, d.place.x, d.place.y, m.rules.bih === 'kitchen' || m.rules.isBreak)).toBe(true);
      }
      placeCueBall(m, d.place.x, d.place.y);
    }
    playHeadless(m, d.strike, d.call);
    shots++;
  }
  return { m, shots };
}

describe('rival AI', () => {
  it('is deterministic for a seed', () => {
    const m = newRack('d', 7, 0, 0);
    const a = thinkSync(m.balls, m.rules, 0, rival('mia').ai, 99);
    const b = thinkSync(m.balls, m.rules, 0, rival('mia').ai, 99);
    expect(a).toEqual(b);
  });

  it('finds direct pots on a simple table', () => {
    const m = newRack('c', 3, 0, 0);
    m.rules.isBreak = false;
    m.rules.bih = 'none';
    for (const b of m.balls) if (b.n !== 0 && b.n !== 1 && b.n !== 8) b.on = false;
    m.balls[1].x = 600;
    m.balls[1].y = 300;
    m.balls[0].x = 450;
    m.balls[0].y = 250;
    const cs = candidates(m.balls, m.rules, 0, rival('rook').ai);
    expect(cs.length).toBeGreaterThan(0);
    expect(cs[0].chance).toBeGreaterThan(0.3);
  });

  it('plays complete seeded racks with legal placement and finishes them', () => {
    const before = cloneBalls(newRack('x', 1, 0, 0).balls);
    expect(before.length).toBe(16);
    let finished = 0;
    for (let s = 1; s <= 6; s++) {
      const { m } = playRack(s, rival('mia').ai, rival('jay').ai);
      if (m.result) finished++;
    }
    expect(finished).toBeGreaterThanOrEqual(5);
  });

  it('difficulty samples: the champion beats the neighborhood rival more often', () => {
    let topWins = 0;
    const N = 10;
    for (let s = 100; s < 100 + N; s++) {
      const { m } = playRack(s, rival('rook').ai, rival('mia').ai);
      if (m.result?.winner === 0) topWins++;
    }
    // three difficulty samples are logged for the handoff report
    // eslint-disable-next-line no-console
    console.log(`rook vs mia: ${topWins}/${N}`);
    expect(topWins).toBeGreaterThanOrEqual(6);
  });

  it('profiles are distinct', () => {
    const keys = RIVALS.map((r) => JSON.stringify(r.ai));
    expect(new Set(keys).size).toBe(RIVALS.length);
  });
});
