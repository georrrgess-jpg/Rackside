import { describe, it, expect, vi, afterEach } from 'vitest';
import { newSession, rackFor, applyResult, rematch, target, breakerFor, readVersus, writeVersus, resumable, sanitizeName, playerNames, needsHandoff, NAME_MAX, type VsSession, type SeriesLen } from '../src/features/versus';
import { MatchController, type Host, type LocalOpts } from '../src/game/controller';
import { newRack, beginShot, resolveShot, placeCueBall, type MatchCore } from '../src/core/match';
import { run } from '../src/core/physics';
import { HEAD_STRING, PHY } from '../src/core/table';
import { newSave, type SaveData, type LiveMatch } from '../src/game/save';

afterEach(() => vi.restoreAllMocks());

function fakeHost(s: SaveData) {
  return {
    save: () => s,
    setLive: vi.fn(),
    finishRack: vi.fn(),
    finishLesson: vi.fn(),
    finishEncounter: vi.fn(),
    recordShot: vi.fn(),
    recordPractice: vi.fn(),
    leaveMatch: vi.fn(),
    openRules: vi.fn(),
    setSetting: vi.fn(),
    reducedMotion: () => true,
    coach: vi.fn(),
  } satisfies Host;
}

/** a versus controller on a session's rack, without a DOM (input and turn logic only) */
function versusCtl(s: SaveData, sess: VsSession, hooks: Partial<LocalOpts> = {}) {
  const host = fakeHost(s);
  const live = rackFor(sess);
  const local: LocalOpts = {
    kind: 'versus',
    live,
    names: sess.names,
    guide: () => sess.guide,
    save: vi.fn((l: LiveMatch) => {
      sess.live = l;
      writeVersus(s, sess);
    }),
    onTurn: vi.fn(),
    finish: vi.fn(),
    ...hooks,
  };
  const ctl = new MatchController(host, { mode: 'versus', local });
  return { ctl, host, local, live };
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const priv = (c: MatchController) => c as any;
const key = (k: string, extra: Partial<KeyboardEvent> = {}) => ({ key: k, repeat: false, shiftKey: false, ...extra }) as KeyboardEvent;

/** the centre-break scratch found in the Break Lab tests: a real foul on the break */
function breakScratch(core: MatchCore): void {
  placeCueBall(core, HEAD_STRING - 44, PHY.H / 2);
  const c = core.balls[0];
  const head = core.balls.filter((b) => b.n !== 0).sort((a, b) => Math.hypot(a.x - PHY.W * 0.75, a.y - PHY.H / 2) - Math.hypot(b.x - PHY.W * 0.75, b.y - PHY.H / 2))[0];
  beginShot(core, { ang: Math.atan2(head.y - c.y, head.x - c.x) + 0.01, pow: 0.8, a: 0, b: 0 }, { pocket8: -1, safety: false, bankPocket: -1 });
  resolveShot(core, run(core.balls));
}

/** a suspended Career rack that must survive any versus session untouched */
function withCareerRack(s: SaveData): string {
  const core = newRack('career-1', 1234, 0, 0);
  s.live = { mode: 'career', rivalId: 'mia', venueId: 'neighborhood', cupId: null, pinAtStart: null, core, startedAt: 1 };
  return JSON.stringify(s.live);
}

describe('Local Versus setup', () => {
  it('sanitises names (max 14, no markup) and keeps them distinct', () => {
    expect(sanitizeName('  <b>Ann</b> & "co"  ', 'Player 1')).not.toMatch(/[<>&"']/);
    expect(sanitizeName('A very long player name indeed', 'x').length).toBeLessThanOrEqual(NAME_MAX);
    expect(sanitizeName('   ', 'Player 2')).toBe('Player 2');
    expect(sanitizeName(undefined, 'Player 1')).toBe('Player 1');
    expect(playerNames('', '')).toEqual(['Player 1', 'Player 2']);
    const [a, b] = playerNames('Sam', 'sam');
    expect(a).toBe('Sam');
    expect(b.toLowerCase()).not.toBe(a.toLowerCase());
    expect(b.length).toBeLessThanOrEqual(NAME_MAX);
  });

  it('plays every series length to the right target', () => {
    const cases: [SeriesLen, number][] = [
      [1, 1],
      [3, 2],
      [5, 3],
    ];
    for (const [len, need] of cases) {
      expect(target(len)).toBe(need);
      const sess = newSession({ names: ['A', 'B'], series: len, guide: 'short' }, 1000);
      // alternate winners until someone reaches the target
      let k = 0;
      while (!sess.done && k < 20) {
        const live = rackFor(sess, 1000 + k);
        live.core.result = { winner: (k % 2) as 0 | 1, reason: '8-win', selfInflicted: false, breakAndRun: false };
        expect(applyResult(sess, live)).toBe(true);
        // counted once only
        expect(applyResult(sess, live)).toBe(false);
        k++;
      }
      expect(sess.done).toBe(true);
      expect(Math.max(...sess.score)).toBe(need);
      expect(sess.log).toHaveLength(len === 1 ? 1 : len);
      expect(sess.rackNo).toBe(sess.log.length);
    }
  });

  it('alternates the opening breaker across racks and into a rematch', () => {
    const sess = newSession({ names: ['A', 'B'], series: 5, guide: 'full' }, 5);
    const breakers: number[] = [];
    for (let i = 0; i < 4; i++) {
      const live = rackFor(sess);
      breakers.push(live.core.breaker);
      expect(live.core.rules.turn).toBe(live.core.breaker);
      expect(breakerFor(sess, i)).toBe(live.core.breaker);
      live.core.result = { winner: 0, reason: '8-win', selfInflicted: false, breakAndRun: false };
      applyResult(sess, live);
      if (sess.done) break;
    }
    expect(breakers).toEqual([0, 1, 0]);
    // rematch: same players and format, fresh score, the break carries on alternating
    const rm = rematch(sess, 99);
    expect(rm.names).toEqual(sess.names);
    expect(rm.series).toBe(5);
    expect(rm.guide).toBe('full');
    expect(rm.score).toEqual([0, 0]);
    expect(rm.done).toBe(false);
    expect(rm.id).not.toBe(sess.id);
    expect(rackFor(rm).core.breaker).toBe(1);
  });
});

describe('Local Versus table', () => {
  it('never invokes the AI: player 2 aims with the human input path', () => {
    const s = newSave();
    const sess = newSession({ names: ['Ann', 'Bo'], series: 3, guide: 'pro', firstBreaker: 1 }, 7);
    const { ctl, host, local } = versusCtl(s, sess);
    priv(ctl).beginTurn();
    expect(ctl.core!.rules.turn).toBe(1);
    expect(ctl.phase).toBe('aim');
    expect(priv(ctl).ai).toBeNull();
    expect(local.onTurn).toHaveBeenCalledWith(1);
    expect(priv(ctl).guideMode()).toBe('pro');
    // the rack persists to the session, never to s.live
    expect(local.save).toHaveBeenCalled();
    expect(host.setLive).not.toHaveBeenCalled();
    expect(s.live).toBeNull();
    // the same table outside versus would hand side 1 to the AI
    const other = new MatchController(fakeHost(newSave()), { mode: 'quick', live: { mode: 'quick', rivalId: 'mia', venueId: 'neighborhood', cupId: null, pinAtStart: null, core: newRack('q', 7, 0, 1), startedAt: 1 } });
    priv(other).beginTurn();
    expect(other.phase).toBe('ai');
  });

  it('gives player 2 ball in hand after player 1 fouls', () => {
    const s = newSave();
    const sess = newSession({ names: ['Ann', 'Bo'], series: 1, guide: 'full' }, 9);
    const live = rackFor(sess);
    breakScratch(live.core);
    expect(live.core.lastJudgement!.foul).toBe(true);
    expect(live.core.rules.turn).toBe(1);
    expect(live.core.rules.bih).toBe('kitchen');
    const { ctl } = versusCtl(s, sess);
    priv(ctl).beginTurn();
    expect(ctl.phase).toBe('aim');
    expect(priv(ctl).bihActive()).toBe(true);
    priv(ctl).moveCueBall(120, 300);
    expect(ctl.core!.balls[0].x).toBeCloseTo(120, 6);
    expect(ctl.core!.balls[0].y).toBeCloseTo(300, 6);
    // an ordinary foul by player 2 hands ball in hand (anywhere) back to player 1
    const c = ctl.core!;
    placeCueBall(c, 60, 60);
    beginShot(c, { ang: Math.PI * 1.25, pow: 0.03, a: 0, b: 0 }, { pocket8: -1, safety: false, bankPocket: -1 });
    const j = resolveShot(c, run(c.balls));
    expect(j.foul).toBe(true);
    expect(c.rules.turn).toBe(0);
    expect(c.rules.bih).toBe('anywhere');
    priv(ctl).beginTurn();
    expect(ctl.phase).toBe('aim');
    expect(priv(ctl).bihActive()).toBe(true);
    expect(priv(ctl).ai).toBeNull();
  });

  it('holds all input at the handoff and consumes the Continue gesture', () => {
    const s = newSave();
    const sess = newSession({ names: ['Ann', 'Bo'], series: 1, guide: 'full' }, 11);
    let t = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => t);
    const ref: { ctl?: MatchController } = {};
    const { ctl } = versusCtl(s, sess, { onTurn: vi.fn(() => ref.ctl!.hold(true)) });
    ref.ctl = ctl;
    priv(ctl).beginTurn();
    expect(ctl.isHeld).toBe(true);
    const ang = ctl.ang;
    // nothing aims, calls or shoots while the card is up
    expect(ctl.onKey(key('Enter'), true)).toBe(false);
    expect(ctl.onKey(key(' '), true)).toBe(false);
    expect(ctl.onKey(key('ArrowLeft'), true)).toBe(false);
    ctl.nudge(0.2);
    ctl.shoot(1);
    ctl.action('shoot');
    expect(ctl.ang).toBe(ang);
    expect(ctl.phase).toBe('aim');
    // Continue: the releasing gesture (and its key repeat / trailing up) does not aim or fire
    ctl.hold(false);
    expect(ctl.isHeld).toBe(false);
    ctl.onKey(key('Enter'), true);
    ctl.onKey(key('Enter', { repeat: true }), true);
    ctl.onKey(key('Enter'), false);
    ctl.nudge(0.2);
    ctl.shoot(1);
    expect(ctl.ang).toBe(ang);
    expect(ctl.phase).toBe('aim');
    // a fresh, deliberate input afterwards plays normally
    t += 400;
    ctl.nudge(0.01);
    expect(ctl.ang).toBeCloseTo(ang + 0.01, 9);
    ctl.onKey(key('Enter'), true);
    expect(ctl.phase).toBe('stroke');
  });

  it('shows a handoff on every change of turn only', () => {
    expect(needsHandoff(-1, 0)).toBe(true);
    expect(needsHandoff(0, 1)).toBe(true);
    expect(needsHandoff(1, 1)).toBe(false);
  });

  it('a concession goes against the player at the table and is never settled', () => {
    const s = newSave();
    const before = { coins: s.coins, xp: s.xp, stats: JSON.stringify(s.stats) };
    const sess = newSession({ names: ['Ann', 'Bo'], series: 3, guide: 'full', firstBreaker: 1 }, 13);
    const finish = vi.fn((l: LiveMatch) => applyResult(sess, l));
    const { ctl, host } = versusCtl(s, sess, { finish });
    priv(ctl).beginTurn();
    priv(ctl).concede();
    expect(finish).toHaveBeenCalledTimes(1);
    expect(host.finishRack).not.toHaveBeenCalled();
    expect(sess.score).toEqual([1, 0]);
    expect(sess.log[0].reason).toBe('conceded');
    expect({ coins: s.coins, xp: s.xp, stats: JSON.stringify(s.stats) }).toEqual(before);
  });
});

describe('Local Versus save', () => {
  it('saves one session and restores it after a reload at the handoff', () => {
    const s = newSave();
    const sess = newSession({ names: ['Ann', 'Bo'], series: 3, guide: 'short' }, 21);
    const live = rackFor(sess);
    breakScratch(live.core);
    writeVersus(s, sess);
    const reloaded: SaveData = JSON.parse(JSON.stringify(s));
    const back = readVersus(reloaded)!;
    expect(resumable(back)).toBe(true);
    expect(back.names).toEqual(['Ann', 'Bo']);
    expect(back.guide).toBe('short');
    expect(back.live!.core.balls).toEqual(live.core.balls);
    expect(back.live!.core.rules).toEqual(live.core.rules);
    // reopening the rack shows the handoff for the player to shoot, with input held
    const ref: { ctl?: MatchController } = {};
    const onTurn = vi.fn(() => ref.ctl!.hold(true));
    const { ctl } = versusCtl(reloaded, back, { onTurn });
    ref.ctl = ctl;
    priv(ctl).start();
    expect(onTurn).toHaveBeenCalledWith(1);
    expect(ctl.isHeld).toBe(true);
    expect(priv(ctl).bihActive()).toBe(back.live!.core.rules.bih !== 'none');
  });

  it('finishes a stroke that was rolling when the app closed, exactly once', () => {
    const s = newSave();
    const sess = newSession({ names: ['Ann', 'Bo'], series: 1, guide: 'full' }, 23);
    const live = rackFor(sess);
    placeCueBall(live.core, HEAD_STRING - 44, PHY.H / 2);
    beginShot(live.core, { ang: 0, pow: 0.9, a: 0, b: 0 }, { pocket8: -1, safety: false, bankPocket: -1 });
    writeVersus(s, sess);
    const back = readVersus(JSON.parse(JSON.stringify(s)))!;
    expect(back.live!.core.pending).not.toBeNull();
    const { ctl } = versusCtl(newSave(), back);
    priv(ctl).start();
    expect(ctl.core!.pending).toBeNull();
    expect(ctl.core!.shotNo).toBe(1);
    expect(ctl.balls).toBe(ctl.core!.balls);
  });

  it('drops unreadable sessions and untrusted racks', () => {
    const s = newSave();
    s.ext.versus = { v: 1, names: ['a'], score: [0, 0] };
    expect(readVersus(s)).toBeNull();
    s.ext.versus = 'junk';
    expect(readVersus(s)).toBeNull();
    const sess = newSession({ names: ['A', 'B'], series: 3, guide: 'full' }, 31);
    rackFor(sess);
    writeVersus(s, sess);
    const raw = JSON.parse(JSON.stringify(s.ext.versus));
    raw.live.core.balls = raw.live.core.balls.slice(0, 3);
    s.ext.versus = raw;
    const back = readVersus(s)!;
    expect(back).not.toBeNull();
    expect(back.live).toBeNull();
    // the rack restarts with the right breaker
    expect(rackFor(back).core.balls).toHaveLength(16);
  });

  it('never touches s.live: a suspended Career rack survives a versus session', () => {
    const s = newSave();
    const snap = withCareerRack(s);
    const before = { coins: s.coins, xp: s.xp, racks: s.stats.racks, rivalLog: JSON.stringify(s.rivalLog), ranked: JSON.stringify(s.ranked), tours: JSON.stringify(s.tours) };
    const sess = newSession({ names: ['Ann', 'Bo'], series: 3, guide: 'full' }, 41);
    const ref: { ctl?: MatchController } = {};
    const { ctl, host } = versusCtl(s, sess, { onTurn: vi.fn(() => ref.ctl!.hold(true)), finish: (l) => applyResult(sess, l) });
    ref.ctl = ctl;
    priv(ctl).start();
    breakScratch(ctl.core!);
    priv(ctl).beginTurn();
    priv(ctl).concede();
    // discard
    writeVersus(s, null);
    expect(s.ext.versus).toBeUndefined();
    expect(host.setLive).not.toHaveBeenCalled();
    expect(host.finishRack).not.toHaveBeenCalled();
    expect(JSON.stringify(s.live)).toBe(snap);
    expect({ coins: s.coins, xp: s.xp, racks: s.stats.racks, rivalLog: JSON.stringify(s.rivalLog), ranked: JSON.stringify(s.ranked), tours: JSON.stringify(s.tours) }).toEqual(before);
  });
});
