import { describe, it, expect } from 'vitest';
import { raisePrice } from '../src/game/prices';
import { newSave, repair, SaveData, LiveMatch } from '../src/game/save';
import { settleNight, settleRack, settleLesson, buy, equip, grantEarned, nightOpen } from '../src/game/economy';
import { NIGHTS, VENUES, ITEMS, encounterLesson, lessonSteps, item, venue } from '../src/game/data';
import { lessonBalls, judgeLesson } from '../src/game/lessons';
import { applyStrike, strikeVec, run, canPlace } from '../src/core/physics';
import { newRack } from '../src/core/match';

let seq = 0;
function rackWin(s: SaveData, rivalId: string, venueId: string): SaveData {
  const core = newRack('v3m' + seq++, 5, 0, 0);
  core.result = { reason: '8-win', selfInflicted: false, breakAndRun: false, winner: 0 };
  Object.assign(core.stats, { playerTurnsCompleted: 3, playerLegalStrokes: 6 });
  const live: LiveMatch = { mode: 'career', rivalId, venueId, cupId: null, pinAtStart: null, core, startedAt: 0 };
  return settleRack(s, live).save;
}

describe('club nights: rewards', () => {
  it('a first three-star result pays 185 coins and 50 XP once, plus the Gold cosmetic', () => {
    let s = newSave();
    s.xp = 280;
    const r = settleNight(s, 'closing-shift', [1, 1, 1], 'a1');
    expect([r.summary.coins, r.summary.xp]).toEqual([185, 50]);
    expect(r.save.coins).toBe(185);
    expect(r.save.owned).toContain('cue-counter-light');
    s = r.save;
    const again = settleNight(s, 'closing-shift', [1, 1, 1], 'a2');
    expect([again.summary.coins, again.summary.xp]).toEqual([0, 0]);
    expect(again.save.nights['closing-shift'].plays).toBe(2);
  });
  it('Bronze then Silver then Gold pays the same total as one Gold', () => {
    let s = newSave();
    s = settleNight(s, 'early-table', [1, 0, 0], 'b1').save;
    expect([s.coins, s.xp]).toEqual([35, 10]);
    s = settleNight(s, 'early-table', [0, 1, 1], 'b2').save;
    expect([s.coins, s.xp]).toEqual([95, 25]);
    s = settleNight(s, 'early-table', [1, 0, 1], 'b3').save;
    expect([s.coins, s.xp]).toEqual([95, 25]);
    s = settleNight(s, 'early-table', [1, 1, 1], 'b4').save;
    expect([s.coins, s.xp]).toEqual([185, 50]);
    expect(s.nights['early-table'].best).toBe(3);
  });
  it('is idempotent for the same attempt and never touches tracks, cups or rival wins', () => {
    const s = newSave();
    const a = settleNight(s, 'early-table', [1, 1, 0], 'x');
    const b = settleNight(a.save, 'early-table', [1, 1, 0], 'x');
    expect(b.duplicate).toBe(true);
    expect(b.save.coins).toBe(95);
    expect(a.save.mastery).toEqual(s.mastery);
    expect(a.save.rivalWins).toEqual({});
    expect(a.save.cupsWon).toEqual([]);
    expect(a.save.stats).toEqual(s.stats);
  });
  it('zero stars pays nothing and clears the run', () => {
    const s = newSave();
    s.nightRun = { nightId: 'early-table', index: 2, stars: [0, 0], shots: 0, attempt: 'z' };
    const r = settleNight(s, 'early-table', [0, 0, 0], 'z');
    expect(r.save.coins).toBe(0);
    expect(r.save.nightRun).toBeNull();
  });
  it('Nights open at their XP gates', () => {
    const s = newSave();
    expect(nightOpen(s, 'early-table')).toBe(true);
    expect(nightOpen(s, 'closing-shift')).toBe(false);
    s.xp = 4100;
    expect(NIGHTS.every((n) => nightOpen(s, n.id))).toBe(true);
  });
  it('Harbor Pearl and Frostline come from Night Gold', () => {
    let s = newSave();
    s.xp = 4100;
    s = settleNight(s, 'harbor-verses', [1, 1, 1], 'h').save;
    expect(s.owned).toContain('trim-harbor-pearl');
    s = settleNight(s, 'last-light-trials', [1, 1, 1], 'l').save;
    expect(s.owned).toEqual(expect.arrayContaining(['trim-frostline', 'cue-prism-cap']));
  });
});

describe('club nights: encounters', () => {
  for (const n of NIGHTS)
    n.encounters.forEach((e, i) => {
      it(`${n.name} ${i + 1} (${e.id}) has a legal setup and replays its witness within ${e.shots} shot${e.shots > 1 ? 's' : ''}`, () => {
        const l = encounterLesson(n, i);
        const B0 = lessonBalls(l);
        for (const b of B0) if (b.on) expect(canPlace(B0, b.x, b.y, false, b.n), `${e.id} ball ${b.n}`).toBe(true);
        expect(lessonSteps(l)).toBeLessThanOrEqual(e.shots);
        expect(l.witness?.length).toBe(lessonSteps(l));
        let B = B0;
        l.witness!.forEach((w, step) => {
          applyStrike(B, strikeVec(w));
          const sim = run(B);
          const out = judgeLesson(l, sim.events, B, { step, call: w.call ?? -1 });
          expect(out.success, `${e.id} step ${step}: ${out.message}`).toBe(true);
          expect(!!out.next).toBe(step < lessonSteps(l) - 1);
          B = sim.balls ?? B;
        });
        // a clear miss fails
        const M = lessonBalls(l);
        applyStrike(M, strikeVec({ ang: l.witness![0].ang + Math.PI, pow: 0.3, a: 0, b: 0 }));
        expect(judgeLesson(l, run(M).events, M, { step: 0, call: -1 }).success).toBe(false);
      });
    });
});

describe('v3 earned items and trim', () => {
  it('Classic trim is owned and equipped by default and after a bad equip', () => {
    const s = newSave();
    expect(s.equipped.trim).toBe('trim-classic');
    const { save } = repair({ ...s, equipped: { ...s.equipped, trim: 'trim-frostline' } });
    expect(save.equipped.trim).toBe('trim-classic');
  });
  it('buys and equips a coin trim at its venue', () => {
    let s = newSave();
    s.coins = 400;
    const r = buy(s, 'trim-satin-cherry');
    expect(r.ok).toBe(true);
    if (r.ok) s = equip(r.save, 'trim-satin-cherry');
    expect(s.equipped.trim).toBe('trim-satin-cherry');
    expect(s.coins).toBe(400 - raisePrice(225)); // 300 on the V17 scale
    expect(buy(s, 'trim-copper-dot').ok).toBe(false);
  });
  it('Copperline comes from beating all three Corner Diner rivals, Copper Corner from Dani', () => {
    let s = newSave();
    s.xp = 280;
    for (const r of venue('corner-diner').rivals) s = rackWin(s, r, 'corner-diner');
    expect(s.owned).toEqual(expect.arrayContaining(['trim-copperline', 'cue-copper-corner']));
  });
  it('Soft Brass comes from both Vinyl Room drills', () => {
    let s = newSave();
    s.xp = 640;
    s = settleLesson(s, 'cut-and-settle', true, 'c').save;
    expect(s.owned).not.toContain('trim-soft-brass');
    s = settleLesson(s, 'two-beat-combo', true, 'd').save;
    expect(s.owned).toContain('trim-soft-brass');
  });
  it('cup-title cues follow saved titles, idempotently', () => {
    const s = newSave();
    s.cupsWon = ['diner-open', 'ember-invitational'];
    const got = grantEarned(s);
    expect(got).toEqual(expect.arrayContaining(['cue-booth-eight', 'cue-marquee-ash', 'trim-velvet-edge']));
    expect(grantEarned(s)).toEqual([]);
  });
  it('every earned v3 item names its source', () => {
    for (const i of ITEMS.filter((x) => x.price < 0 && (x.slot === 'trim' || VENUES.slice(-2).some((v) => v.id === x.venue)))) expect(i.earn?.text, i.id).toBeTruthy();
    expect(item('trim-classic')!.price).toBe(0);
  });
});

describe('v4 save migration', () => {
  it('maps v3 audio levels and keeps zeros', () => {
    const a = repair({ v: 3, settings: { sfx: 0.6, ambience: 0.2 } }).save;
    expect([a.settings.sfx, a.settings.ambience, a.settings.music, a.settings.muted]).toEqual([0.6, 0.2, 0.55, false]);
    const b = repair({ v: 3, settings: { sfx: 0, ambience: 0 } }).save;
    expect([b.settings.sfx, b.settings.ambience, b.settings.music, b.settings.muted]).toEqual([0, 0, 0, true]);
    const c = repair({ v: 3, settings: { sfx: 0, ambience: 0.3 } }).save;
    expect([c.settings.music, c.settings.muted]).toEqual([0, false]);
  });
  it('keeps v4 fields and drops malformed Night data', () => {
    const s = newSave();
    s.nights = { 'early-table': { best: 2, paid: 2, plays: 3, last: [1, 1, 0] } };
    s.nightRun = { nightId: 'needle-drop', index: 1, stars: [1], shots: 0, attempt: 'q' };
    const r = repair(JSON.parse(JSON.stringify(s))).save;
    expect(r.nights['early-table'].paid).toBe(2);
    expect(r.nightRun?.nightId).toBe('needle-drop');
    const bad = repair({ ...JSON.parse(JSON.stringify(s)), nights: { bogus: {}, 'early-table': { best: 9 } }, nightRun: { nightId: 'early-table', index: 2, stars: [1] } }).save;
    expect(Object.keys(bad.nights)).toEqual(['early-table']);
    expect(bad.nights['early-table'].best).toBe(3);
    expect(bad.nightRun).toBeNull();
  });
});

import { reviewFact } from '../src/ui/review';
import { rack } from '../src/core/physics';
describe('shot review isolation', () => {
  it('replays on a private copy: the source table, save and payouts are untouched and the fact is deterministic', () => {
    const pre = rack(77);
    pre[0].x = 200;
    const snap = JSON.stringify(pre);
    const s = newSave();
    const before = JSON.stringify(s);
    const shot = { pre, strike: { ang: 0, pow: 0.9, a: 0, b: 0 }, mode: 'quick', lessonId: null, step: 0 };
    const a = reviewFact(shot);
    const b = reviewFact(shot);
    expect(JSON.stringify(pre)).toBe(snap);
    expect(JSON.stringify(s)).toBe(before);
    expect(a).toEqual(b);
    expect(a.fact).toMatch(/First contact/);
    expect(a.power).toBe(90);
  });
});
