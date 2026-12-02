/** Regression checks for issues found in the V7 review checkpoints. */
import { describe, it, expect } from 'vitest';
import { readStore, encode } from '../src/features/workshop/model';
import { STARTERS } from '../src/features/workshop/starters';
import { classify } from '../src/features/turning/core';
import { makeBall, type SimEvent } from '../src/core/physics';
import { newSave, type LiveMatch } from '../src/game/save';
import { settleRack } from '../src/game/economy';
import { newRack } from '../src/core/match';
import { ensurePending } from '../src/features/ranked';
import { profile } from '../src/game/ranked';

describe('V7 review regressions', () => {
  it('Workshop store drops entry ids that could break out of an HTML attribute', () => {
    const code = encode(STARTERS[0]);
    const st = readStore({ items: [{ id: '"><img src=x onerror=alert(1)>', code }, { id: 'ok_1', code }] });
    expect(st.items.map((i) => i.id)).toEqual(['ok_1']);
  });

  it('Turning Point: an 8 in an uncalled pocket is not a legal 8', () => {
    const post = [makeBall(0, 300, 200)];
    const ev: SimEvent[] = [
      { t: 'bb', a: 0, b: 8, time: 0.1, k: 0 } as SimEvent,
      { t: 'pk', a: 8, p: 2, rec: false, time: 0.5, k: 1 },
    ];
    expect(classify(ev, post, 'solid', true, 2).eight).toBe(true);
    expect(classify(ev, post, 'solid', true, 5).eight).toBe(false);
  });

  it('a Ranked rack does not change the Career default rival', () => {
    const s = newSave();
    s.stats.racks = 2;
    s.lastRival = 'mia';
    const p = ensurePending(s, 77);
    const core = newRack(p.matchId, p.seed, 0, p.breaker);
    core.result = { winner: 0, reason: '8-win', selfInflicted: false, breakAndRun: false };
    core.shotNo = 9;
    Object.assign(core.stats, { playerTurnsCompleted: 3, playerLegalStrokes: 6 });
    const live: LiveMatch = { mode: 'ranked', rivalId: profile(p.profileId)!.rival, venueId: 'neighborhood', cupId: null, pinAtStart: null, core, startedAt: 0, ranked: { matchId: p.matchId, profileId: p.profileId, oppRating: p.oppRating } };
    const r = settleRack(s, live).save;
    expect(r.lastRival).toBe('mia');
  });
});
