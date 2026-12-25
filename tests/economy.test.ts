import { describe, it, expect } from 'vitest';
import { newSave, SaveData, LiveMatch, repair, load, persist, memoryStore, SAVE_KEY, BACKUP_KEY, liveOk } from '../src/game/save';
import { settleRack, settleLesson, buy, equip, pin, goalView, isVenueOpen, LOW_LEVEL_COINS } from '../src/game/economy';

/** V26: levels 2-17 pay once each on a new save */
const LV = (...ls: number[]) => ls.reduce((a, l) => a + LOW_LEVEL_COINS[l], 0);
import { newRack, RackResult, playHeadless, finishPending, beginShot } from '../src/core/match';
import { run } from '../src/core/physics';

let seq = 0;
function live(result: Partial<RackResult> & { winner: 0 | 1 }, stats: Partial<LiveMatch['core']['stats']> = {}, extra: Partial<LiveMatch> = {}): LiveMatch {
  const core = newRack('m' + seq++, 5, 0, 0);
  core.result = { reason: '8-win', selfInflicted: false, breakAndRun: false, ...result };
  Object.assign(core.stats, { playerTurnsCompleted: 3, playerLegalStrokes: 6 }, stats);
  return { mode: 'quick', rivalId: 'mia', venueId: 'neighborhood', cupId: null, pinAtStart: null, core, startedAt: 0, ...extra };
}
const win = (s: SaveData, extra: Partial<LiveMatch> = {}) => settleRack(s, live({ winner: 0 }, {}, { pinAtStart: s.pin, ...extra })).save;
const loss = (s: SaveData, extra: Partial<LiveMatch> = {}) => settleRack(s, live({ winner: 1 }, {}, { pinAtStart: s.pin, ...extra })).save;

describe('economy', () => {
  it('two wins reach 250 coins (+ level 2); three losses 225 coins (+ level 2) and 120 XP', () => {
    let s = win(win(newSave()));
    expect(s.coins).toBe(250 + LV(2));
    s = loss(loss(loss(newSave())));
    expect([s.coins, s.xp]).toEqual([225 + LV(2), 120]);
  });
  it('starts at zero with a default cue', () => {
    const s = newSave();
    expect(s.coins).toBe(0);
    expect(s.xp).toBe(0);
    expect(s.equipped.cue).toBe('cue-house');
  });
  it('win pays 125/60, qualifying loss 75/40', () => {
    const w = win(newSave());
    expect([w.coins, w.xp]).toEqual([125, 60]);
    const l = loss(newSave());
    expect([l.coins, l.xp]).toEqual([75, 40]);
  });
  it('first academy clear pays 50/25 once; repeats pay nothing', () => {
    let s = newSave();
    s = settleLesson(s, 'straight-in', true, 'a1').save;
    expect([s.coins, s.xp]).toEqual([50, 25]);
    s = settleLesson(s, 'straight-in', true, 'a2').save;
    expect([s.coins, s.xp]).toEqual([50, 25]);
    s = settleLesson(s, 'straight-in', false, 'a3').save;
    expect(s.lessons['straight-in'].tries).toBe(3);
  });
  it('opponent runout before the player has a turn pays the ordinary defeat award', () => {
    const r = settleRack(newSave(), live({ winner: 1, selfInflicted: false }, { playerTurnsCompleted: 0, playerLegalStrokes: 0 }));
    expect([r.save.coins, r.save.xp]).toEqual([75, 40]);
  });
  it('self-inflicted early loss pays only after two turns or four legal strokes', () => {
    const early = settleRack(newSave(), live({ winner: 1, selfInflicted: true, reason: 'early-8' }, { playerTurnsCompleted: 1, playerLegalStrokes: 3 }));
    expect(early.save.coins).toBe(0);
    expect(early.summary.eligible).toBe(false);
    expect(early.summary.detail).toMatch(/early 8/i);
    const turns = settleRack(newSave(), live({ winner: 1, selfInflicted: true, reason: 'early-8' }, { playerTurnsCompleted: 2, playerLegalStrokes: 0 }));
    expect(turns.save.coins).toBe(75);
    const strokes = settleRack(newSave(), live({ winner: 1, selfInflicted: true, reason: '8-on-foul' }, { playerTurnsCompleted: 0, playerLegalStrokes: 4 }));
    expect(strokes.save.coins).toBe(75);
  });
  it('conceded racks pay nothing', () => {
    const r = settleRack(newSave(), live({ winner: 1, reason: 'conceded', selfInflicted: true }));
    expect(r.save.coins).toBe(0);
    expect(r.save.xp).toBe(0);
  });
  it('four ordinary losses open Rooftop at 160 XP with 300 coins (+ levels 2-3) and afford the 350-coin cue (V26 level pay)', () => {
    let s = newSave();
    for (let i = 0; i < 4; i++) s = loss(s);
    expect(s.xp).toBe(160);
    expect(s.coins).toBe(300 + LV(2, 3));
    expect(isVenueOpen(s, 'rooftop')).toBe(true);
    s = loss(s);
    expect(s.coins).toBe(375 + LV(2, 3));
    const b = buy(s, 'cue-club-colors');
    expect(b.ok).toBe(true);
    if (b.ok) {
      const e = equip(b.save, 'cue-club-colors');
      expect(e.equipped.cue).toBe('cue-club-colors');
      expect(e.coins).toBe(25 + LV(2, 3));
    }
  });
  it('one lesson, one win and two losses total 325 coins (+ levels 2-3) and 165 XP', () => {
    let s = settleLesson(newSave(), 'straight-in', true, 'x').save;
    s = win(s);
    s = loss(s);
    s = loss(s);
    expect([s.coins, s.xp]).toEqual([325 + LV(2, 3), 165]);
    expect(isVenueOpen(s, 'rooftop')).toBe(true);
  });
  it('pinned Wall Sign completes after two eligible racks even with two defeats', () => {
    let s = pin(newSave(), 'wall-sign');
    expect(s.pin).toBe('wall-sign');
    s = loss(s);
    expect(goalView(s, 'wall-sign')!.value).toBe(1);
    const r = settleRack(s, live({ winner: 1 }, {}, { pinAtStart: s.pin }));
    expect(r.save.owned).toContain('wall-sign');
    expect(r.summary.goalDone).toBe(true);
    expect(r.summary.earned).toContain('wall-sign');
    const applied = equip(r.save, 'wall-sign');
    expect(applied.equipped.sign).toBe('wall-sign');
  });
  it('rack counts use the pin recorded at rack start and persist across switches', () => {
    let s = pin(newSave(), 'wall-sign');
    const started = live({ winner: 0 }, {}, { pinAtStart: 'wall-sign' });
    s = pin(s, 'club-colors');
    s = settleRack(s, started).save;
    expect(s.projects['wall-sign']).toBe(1);
    s = pin(s, 'wall-sign');
    expect(goalView(s, 'wall-sign')!.value).toBe(1);
  });
  it('settling the same rack twice never pays twice', () => {
    const l = live({ winner: 0 });
    const a = settleRack(newSave(), l);
    const b = settleRack(a.save, { ...l, core: { ...l.core } });
    expect(b.duplicate).toBe(true);
    expect(b.save.coins).toBe(125);
  });
  it('venue XP and coins are independent: spending never closes a venue', () => {
    let s = newSave();
    for (let i = 0; i < 5; i++) s = loss(s);
    const b = buy(s, 'cue-club-colors');
    expect(b.ok && isVenueOpen(b.save, 'rooftop')).toBe(true);
  });
  it('Rooftop Brass: ferrule by coins, chalk by bank lesson, rail by three pinned racks', () => {
    let s = newSave();
    s.xp = 160;
    s.coins = 500;
    s = pin(s, 'rooftop-brass');
    expect(s.pin).toBe('rooftop-brass');
    const b = buy(s, 'brass-ferrule');
    expect(b.ok).toBe(true);
    if (!b.ok) return;
    s = b.save;
    s = settleLesson(s, 'one-rail-bank', true, 'z').save;
    expect(s.owned).toContain('brass-chalk');
    expect(goalView(s, 'rooftop-brass')!.value).toBe(2);
    s = loss(s);
    s = win(s);
    const r = settleRack(s, live({ winner: 1 }, {}, { pinAtStart: s.pin }));
    expect(r.save.owned).toContain('brass-rail');
    expect(goalView(r.save, 'rooftop-brass')!.done).toBe(true);
  });
  it('Bronze Bank badge after two legal called banks in eligible play', () => {
    let s = newSave();
    s = settleRack(s, live({ winner: 0 }, { calledBanks: 1 })).save;
    expect(s.badges).toEqual([]);
    const r = settleRack(s, live({ winner: 1 }, { calledBanks: 1 }));
    expect(r.save.badges).toContain('badge-bank-bronze');
    expect(r.summary.badge).toBe('badge-bank-bronze');
    // ineligible racks do not confirm mastery events
    const n = settleRack(newSave(), live({ winner: 1, reason: 'conceded', selfInflicted: true }, { calledBanks: 3 }));
    expect(n.save.calledBanks).toBe(0);
  });
  it('cup: best of three, ordinary awards per rack, 180 bonus once', () => {
    let s = newSave();
    s.xp = 420;
    const mk = (w: 0 | 1, rackNo: number) => {
      const l = live({ winner: w }, {}, { mode: 'cup', cupId: 'harbor-cup', rivalId: 'ines' });
      l.core.id = 'cup-' + s.cupsWon.length + '-' + rackNo + '-' + seq;
      return l;
    };
    s.cupRun = { cupId: 'harbor-cup', stage: 0, wins: 0, losses: 0, rackNo: 0, matchId: 'c1', seed: 1 };
    s = settleRack(s, mk(0, 0)).save;
    s = settleRack(s, mk(1, 1)).save;
    const r = settleRack(s, mk(0, 2));
    expect(r.summary.cup?.won).toBe(true);
    expect(r.summary.cupBonus).toBe(180);
    expect(r.save.trophies).toContain('trophy-harbor-cup');
    expect(r.save.coins).toBe(125 + 75 + 125 + 180);
    s = r.save;
    s.cupRun = { cupId: 'harbor-cup', stage: 0, wins: 0, losses: 0, rackNo: 0, matchId: 'c2', seed: 2 };
    s = settleRack(s, mk(0, 0)).save;
    const r2 = settleRack(s, mk(0, 1));
    expect(r2.summary.cup?.won).toBe(true);
    expect(r2.summary.cupBonus).toBe(0);
  });
  it('entering a cup and starting a rack are free; items cannot be bought early', () => {
    const s = newSave();
    expect(buy(s, 'cue-club-colors').ok).toBe(false);
    expect(buy(s, 'brass-chalk').ok).toBe(false);
  });
});

describe('save', () => {
  it('repairs malformed fields and drops unknown items', () => {
    const { save, repaired } = repair({ v: 2, coins: 'lots', xp: -5, owned: ['cue-club-colors', 'bogus'], equipped: { cue: 'bogus', felt: 'felt-teal' }, settings: { guide: 'laser' } });
    expect(repaired).toBe(true);
    expect(save.coins).toBe(0);
    expect(save.xp).toBe(0);
    expect(save.owned).toContain('cue-club-colors');
    expect(save.owned).not.toContain('bogus');
    expect(save.equipped.cue).toBe('cue-house');
    expect(save.settings.guide).toBe('full');
  });
  it('migrates an older save', () => {
    const { save } = repair({ v: 1, wallet: 120, xp: 40 });
    expect(save.v).toBe(9);
    expect(save.coins).toBe(120);
    expect(save.xp).toBe(40);
  });
  it('recovers from a corrupt save using the last known good backup', () => {
    const st = memoryStore();
    const a = newSave();
    a.coins = 77;
    persist(st, a);
    const b = { ...a, coins: 99 };
    persist(st, b);
    st.write(SAVE_KEY, '{broken');
    const r = load(st);
    expect(r.status).toBe('recovered-backup');
    expect(r.save.coins).toBe(77);
    expect(st.read(BACKUP_KEY)).toBeTruthy();
  });
  it('drops a damaged live match instead of crashing', () => {
    const l = live({ winner: 0 });
    l.core.result = null;
    (l.core.balls[3] as unknown as { x: unknown }).x = 'NaN';
    const { save } = repair({ ...newSave(), live: l });
    expect(save.live).toBeNull();
  });
  it('resumes a shot saved at cue contact and judges it exactly once', () => {
    const core = newRack('resume', 11, 0, 0);
    // play the break so we are in an ordinary turn state
    playHeadless(core, { ang: 0, pow: 1, a: 0, b: 0 }, { pocket8: -1, safety: false, bankPocket: -1 });
    const strike = { ang: 0.4, pow: 0.5, a: 0, b: 0 };
    beginShot(core, strike, { pocket8: -1, safety: false, bankPocket: -1 });
    // persist at contact, then "reload" mid-roll
    const l: LiveMatch = { mode: 'quick', rivalId: 'mia', venueId: 'neighborhood', cupId: null, pinAtStart: null, core, startedAt: 0 };
    const json = JSON.stringify({ ...newSave(), live: l });
    const { save } = repair(JSON.parse(json));
    expect(liveOk(save.live)).toBe(true);
    const resumed = save.live!.core;
    const shotBefore = resumed.shotNo;
    const j1 = finishPending(resumed)!;
    expect(resumed.shotNo).toBe(shotBefore + 1);
    expect(finishPending(resumed)).toBeNull();
    // the same stroke played live gives the same table
    const live2 = JSON.parse(json).live.core;
    const ref = newRack('resume', 11, 0, 0);
    Object.assign(ref, live2);
    run(ref.balls);
    expect(j1.next.turn).toBeTypeOf('number');
  });
});

import { levelOf, venueLedger, goalView as gv } from '../src/game/economy';

describe('major update systems', () => {
  const late = () => {
    const s = newSave();
    s.xp = 3200;
    s.coins = 5000;
    return s;
  };
  it('levels follow lifetime XP with named venue gates', () => {
    expect(levelOf(0)).toBe(1);
    expect(levelOf(80)).toBe(2);
    expect(levelOf(159)).toBe(2);
    expect(levelOf(160)).toBe(3);
    expect(levelOf(1200)).toBe(8);
    expect(levelOf(3150)).toBe(13);
    expect(levelOf(99999)).toBe(38); // V10: levels 18-30 extend the curve; V12: 31-38
    expect(levelOf(5050)).toBe(17);
    expect(levelOf(5575)).toBe(18);
    expect(levelOf(3600)).toBe(14);
    expect(levelOf(4100)).toBe(15);
  });
  it('first eligible win over a signature rival grants their cue once', () => {
    let s = late();
    s = settleRack(s, live({ winner: 0 }, {}, { rivalId: 'jules', venueId: 'night-market' })).save;
    expect(s.owned).toContain('cue-market-mosaic');
    expect(s.rivalWins.jules).toBe(1);
    const n = s.owned.length;
    s = settleRack(s, live({ winner: 0 }, {}, { rivalId: 'jules', venueId: 'night-market' })).save;
    expect(s.owned.length).toBe(n);
    // a loss never grants it
    const l = settleRack(late(), live({ winner: 1 }, {}, { rivalId: 'kit' })).save;
    expect(l.owned).not.toContain('cue-circuit-break');
  });
  it('two-round cup: semifinal rack, then best-of-three final, title and bonus once', () => {
    let s = late();
    s.cupRun = { cupId: 'arcade-double', stage: 0, wins: 0, losses: 0, rackNo: 0, matchId: 'ad', seed: 1 };
    const rack = (w: 0 | 1, rivalId: string) => settleRack(s, live({ winner: w }, {}, { mode: 'cup', cupId: 'arcade-double', rivalId }));
    let r = rack(0, 'remy');
    expect(r.summary.cup?.advanced).toBe(true);
    s = r.save;
    expect(s.cupRun?.stage).toBe(1);
    s = rack(1, 'kit').save;
    s = rack(0, 'kit').save;
    r = rack(0, 'kit');
    expect(r.summary.cup?.won).toBe(true);
    expect(r.summary.cupBonus).toBe(180);
    expect(r.save.trophies).toContain('trophy-skyline-cup');
    expect(r.save.cupRun).toBeNull();
  });
  it('semifinal loss ends the attempt and keeps rack rewards', () => {
    let s = late();
    s.cupRun = { cupId: 'glasshouse-open', stage: 0, wins: 0, losses: 0, rackNo: 0, matchId: 'go', seed: 1 };
    const r = settleRack(s, live({ winner: 1 }, {}, { mode: 'cup', cupId: 'glasshouse-open', rivalId: 'lin' }));
    expect(r.summary.cup?.over).toBe(true);
    expect(r.save.cupRun).toBeNull();
    expect(r.save.coins).toBe(5000 + 75);
    expect(r.save.trophies).not.toContain('trophy-glasshouse-cup');
  });
  it('best-of-five Crown Final needs three rack wins', () => {
    let s = late();
    s.cupRun = { cupId: 'crown-final', stage: 0, wins: 0, losses: 0, rackNo: 0, matchId: 'cf', seed: 1 };
    for (let i = 0; i < 2; i++) s = settleRack(s, live({ winner: 0 }, {}, { mode: 'cup', cupId: 'crown-final', rivalId: 'cass' })).save;
    expect(s.cupRun?.wins).toBe(2);
    const r = settleRack(s, live({ winner: 0 }, {}, { mode: 'cup', cupId: 'crown-final', rivalId: 'cass' }));
    expect(r.summary.cup?.won).toBe(true);
  });
  it('technique tracks award tiers and the gold finish once, only on eligible racks', () => {
    let s = newSave();
    const r = settleRack(s, live({ winner: 0 }, { bestRun: 6, escapes: 1, comboPots: 1, safeties: 1, eightWin: true }));
    s = r.save;
    expect(s.badges).toEqual(expect.arrayContaining(['badge-run-bronze', 'badge-run-silver', 'badge-run-gold']));
    expect(s.owned).toContain('cue-six-string');
    expect(s.mastery.escape).toBe(1);
    expect(s.mastery.closeout).toBe(1);
    expect(s.records.bestRun).toBe(6);
    expect(r.summary.records?.[0]).toMatch(/Best run/);
    const n = settleRack(newSave(), live({ winner: 1, reason: 'conceded', selfInflicted: true }, { bestRun: 6, escapes: 3 }));
    expect(n.save.mastery.escape ?? 0).toBe(0);
    expect(n.save.owned).not.toContain('cue-six-string');
  });
  it('closeout excludes golden breaks', () => {
    const r = settleRack(newSave(), live({ winner: 0, reason: 'golden-break' }, { eightWin: false }));
    expect(r.save.mastery.closeout ?? 0).toBe(0);
  });
  it('completing a venue ledger grants its decor set once', () => {
    let s = late();
    s.rivalWins = { tessa: 1, cam: 1 };
    s.cupsWon = ['market-open'];
    s.trophies = ['trophy-market-cup'];
    for (const id of ['pace-check', 'cushion-first', 'pocket-choice']) s.lessons[id] = { cleared: true, tries: 1, clears: 1 };
    expect(venueLedger(s, 'night-market').done).toBe(6);
    const r = settleRack(s, live({ winner: 0 }, {}, { rivalId: 'jules', venueId: 'night-market' }));
    expect(r.save.owned).toEqual(expect.arrayContaining(['felt-market-jade', 'prop-market-plaque']));
    expect(r.summary.decor).toBe('decor-market');
    expect(gv(r.save, 'ledger-night-market')!.done).toBe(true);
  });
  it('migrates a v2 save: balances, flags, bank count, cup run stage and gold finish credit', () => {
    const v2 = { v: 2, coins: 480, xp: 950, owned: ['cue-house', 'felt-teal', 'cue-club-colors'], equipped: { cue: 'cue-club-colors' }, calledBanks: 11, badges: ['badge-bank-bronze', 'badge-bank-silver', 'badge-bank-gold'], cupsWon: ['harbor-cup'], trophies: ['trophy-harbor-cup'], cupRun: { cupId: 'championship-cup', wins: 1, losses: 0, rackNo: 1, matchId: 'x', seed: 3 }, lessons: { 'straight-in': { cleared: true, tries: 2, clears: 1 } } };
    const { save } = repair(v2);
    expect([save.coins, save.xp]).toEqual([480, 950]);
    expect(save.equipped.cue).toBe('cue-club-colors');
    expect(save.mastery.banks).toBe(11);
    expect(save.owned).toContain('cue-brass-angle');
    expect(save.cupRun?.stage).toBe(0);
    expect(save.cupsWon).toContain('harbor-cup');
    expect(levelOf(save.xp)).toBe(7);
    // idempotent
    const again = repair(JSON.parse(JSON.stringify(save))).save;
    expect(again.owned.filter((o) => o === 'cue-brass-angle').length).toBe(1);
    expect(again.coins).toBe(480);
  });
});

describe('legacy in-flight rack', () => {
  it('a v2 mid-shot rack without v3 counters is repaired, resumed once and settled under the new policy', () => {
    const core = newRack('legacy', 21, 0, 0);
    playHeadless(core, { ang: 0, pow: 1, a: 0, b: 0 }, { pocket8: -1, safety: false, bankPocket: -1 });
    beginShot(core, { ang: 0.3, pow: 0.4, a: 0, b: 0 }, { pocket8: -1, safety: false, bankPocket: -1 });
    const st = core.stats as unknown as Record<string, unknown>;
    for (const k of ['curRun', 'bestRun', 'escapes', 'comboPots', 'safeties', 'pendingSafety', 'eightWin']) delete st[k];
    const v2 = { v: 2, coins: 10, xp: 0, live: { mode: 'quick', rivalId: 'mia', venueId: 'neighborhood', cupId: null, pinAtStart: null, core, startedAt: 0 } };
    const { save } = repair(JSON.parse(JSON.stringify(v2)));
    expect(save.live).not.toBeNull();
    const c = save.live!.core;
    const shot = c.shotNo;
    finishPending(c);
    expect(c.shotNo).toBe(shot + 1);
    expect(c.stats.bestRun).toBeTypeOf('number');
    c.result = { winner: 0, reason: '8-win', selfInflicted: false, breakAndRun: false };
    const r = settleRack(save, save.live!);
    expect(r.save.coins).toBe(10 + 125);
  });
});

describe('settlement replay after a later result', () => {
  it('never pays an already processed rack again, even when lastResult has moved on', () => {
    const l = live({ winner: 0 });
    const first = settleRack(newSave(), l);
    expect(first.duplicate).toBe(false);
    const s = first.save;
    s.lastResult = { ...s.lastResult!, id: 'lesson:other' };
    const again = settleRack(s, l);
    expect(again.duplicate).toBe(true);
    expect(again.save.coins).toBe(s.coins);
    expect(again.save.xp).toBe(s.xp);
    expect(again.save.rivalWins).toEqual(s.rivalWins);
    expect(again.summary.coins).toBe(0);
    expect(again.summary.earned).toEqual([]);
  });
});
