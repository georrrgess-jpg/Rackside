import { describe, it, expect, vi, afterEach } from 'vitest';
import { MatchController, type Host } from '../src/game/controller';
import { newRack } from '../src/core/match';
import { newSave, type SaveData, type LiveMatch } from '../src/game/save';
import { rankedClock, rankedGuide, RANKED_CLOCK, RANKED_CLOCK_WARN, PROFILES } from '../src/game/ranked';
import { THEMES, venueTheme } from '../src/render/venue-theme';
import { arenaLook, ARENA_CLOTH, tableLook } from '../src/render/look';
import { RANKS } from '../src/game/rating';
import { rankEmblem, emblemDefs } from '../src/features/rank-emblem';
import { arenaKey } from '../src/features/ranked-state';
import { rackStakes } from '../src/features/ranked-arena';
import { __ranked } from '../src/features/ranked';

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
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const priv = (c: MatchController) => c as any;

/** a placed ladder with a committed pairing */
function placed(rating = 930): SaveData {
  const s = newSave();
  s.stats.racks = 6;
  Object.assign(s.ranked, { placement: 5, games: 9, rating, peak: rating, placedId: 'x' });
  s.ext['rk-reveal'] = 'x';
  return s;
}

/** a Ranked (or other mode) rack in progress: the break is done, the player is to shoot */
function rackCtl(mode: 'ranked' | 'quick', s: SaveData = placed(), afterBreak = true) {
  const core = newRack('rk-test', 99, 0, 0);
  if (afterBreak) {
    core.rules.isBreak = false;
    core.rules.bih = 'none';
    core.shotNo = 3;
  }
  core.rules.turn = 0;
  const pr = PROFILES[6];
  const live: LiveMatch = { mode, rivalId: pr.rival, venueId: 'neighborhood', cupId: null, pinAtStart: null, core, startedAt: 1, ...(mode === 'ranked' ? { ranked: { matchId: 'rk-test', profileId: pr.id, oppRating: pr.rating } } : {}) };
  const host = fakeHost(s);
  const ctl = new MatchController(host, { mode, live });
  priv(ctl).beginTurn();
  return { ctl, host, s, core };
}

/** run the controller's frame without a canvas (aim phase only needs the clock) */
function tick(ctl: MatchController, seconds: number, step = 0.1): void {
  const p = priv(ctl);
  p.scene ??= { warm: true, update() {}, view: {}, idleFrames: 0 };
  p.root ??= { classList: { contains: () => false, toggle() {}, add() {}, remove() {} }, querySelector: () => null, querySelectorAll: () => [] };
  p.draw = () => {};
  for (let t = 0; t < seconds - 1e-9; t += step) ctl.frame(step);
}

describe('V23 Ranked competitive rules', () => {
  it('caps the guide at Short without touching the saved setting', () => {
    expect(rankedGuide('full')).toBe('short');
    expect(rankedGuide('short')).toBe('short');
    expect(rankedGuide('pro')).toBe('pro');
    const s = placed();
    s.settings.guide = 'full';
    const { ctl } = rackCtl('ranked', s);
    expect(priv(ctl).guideMode()).toBe('short');
    expect(s.settings.guide).toBe('full');
    s.settings.guide = 'pro';
    expect(priv(ctl).guideMode()).toBe('pro');
    // other modes keep the player's own guide
    const q = placed();
    q.settings.guide = 'full';
    expect(priv(rackCtl('quick', q).ctl).guideMode()).toBe('full');
  });

  it('runs a 45 second shot clock on the player turn, never on the break or in other modes', () => {
    expect(rankedClock(true)).toBe(-1);
    expect(rankedClock(false)).toBe(RANKED_CLOCK);
    expect(RANKED_CLOCK).toBe(45);
    expect(RANKED_CLOCK_WARN).toBe(10);
    expect(priv(rackCtl('ranked').ctl).clock).toBe(45);
    expect(priv(rackCtl('ranked', placed(), false).ctl).clock).toBe(-1);
    expect(priv(rackCtl('quick').ctl).clock).toBe(-1);
  });

  it('counts down only while aiming and unpaused, and a timeout is a foul with ball in hand to the rival', () => {
    const { ctl, core } = rackCtl('ranked');
    const fouls0 = core.stats.fouls;
    expect(fouls0).toBe(0);
    tick(ctl, 10);
    expect(priv(ctl).clock).toBeCloseTo(35, 3);
    // paused (pause menu or rules sheet open): the clock holds
    priv(ctl).paused = true;
    tick(ctl, 20);
    expect(priv(ctl).clock).toBeCloseTo(35, 3);
    priv(ctl).paused = false;
    // a long gap between frames (the app was hidden) counts as at most a tenth of a second
    ctl.frame(30);
    expect(priv(ctl).clock).toBeCloseTo(34.9, 3);
    tick(ctl, 35);
    expect(priv(ctl).clock).toBeLessThanOrEqual(0);
    expect(core.rules.turn).toBe(1);
    expect(core.rules.bih).not.toBe('none');
    expect(core.stats.fouls).toBe(1);
    expect(priv(ctl).phase).toBe('pace');
  });

  it('stops the clock for the rival turn', () => {
    const { ctl } = rackCtl('ranked');
    const p = priv(ctl);
    p.core.rules.turn = 1;
    p.startAi = () => {
      p.phase = 'ai';
    };
    p.beginTurn();
    expect(p.clock).toBeLessThanOrEqual(0);
  });
});

describe('V23 Ranked arena and crests', () => {
  it('has an arena theme for every rank and for a hidden rank, with the rank colour', () => {
    for (const r of RANKS) expect(venueTheme(`arena-${r.id}`)?.arena).toBe(r.color);
    expect(THEMES['arena-hidden']?.arena).toBeTruthy();
    const s = placed(1100);
    expect(arenaKey(s)).toBe('phantom');
    s.ranked.placement = 2;
    expect(arenaKey(s)).toBe('hidden');
  });

  it('puts the Arena cloth on the table but keeps the equipped balls and trim', () => {
    const s = placed();
    const look = tableLook(s);
    const a = arenaLook(look);
    expect(a.felt).toBe(ARENA_CLOTH.felt);
    expect(a.feltDark).toBe(ARENA_CLOTH.feltDark);
    expect(a.balls).toEqual(look.balls);
    expect(a.trim).toEqual(look.trim);
    expect(a.brass).toBe(look.brass);
  });

  it('draws compact crests with shared defs, a per-emblem clip and three division gems', () => {
    const marks = [...RANKS.map((r) => rankEmblem(r.id, 64, { pips: 2, shine: true })), rankEmblem('?', 24, { label: '' })];
    for (const m of marks) {
      expect(m.length).toBeLessThan(6000);
      expect(m).toContain('rk-shine');
    }
    // every rank has its own silhouette
    const shapes = new Set(RANKS.map((r) => rankEmblem(r.id, 64).match(/<path d="([^"]+)" fill/)![1]));
    expect(shapes.size).toBe(RANKS.length);
    expect((rankEmblem('shark', 64, { pips: 2 }).match(/rk-divg/g) ?? []).length).toBe(1);
    expect(rankEmblem('legend', 64, { pips: 2 })).not.toContain('rk-divg');
    const defs = emblemDefs();
    for (const r of RANKS) expect(defs).toContain(`id="rkg-${r.id}-m"`);
    expect(defs.match(/id="([^"]+)"/g)!.every((x) => /^id="[A-Za-z-]+"$/.test(x))).toBe(true);
  });

  it('shows the stakes only once the rank is revealed', () => {
    const s = placed();
    const st = rackStakes(s, 900);
    expect(st && st.win > 0 && st.lose >= 0).toBe(true);
    s.ranked.placement = 3;
    expect(rackStakes(s, 900)).toBeNull();
  });

  it('explains the shot clock, the guide cap and the Arena table in the rules sheet', () => {
    const ps = placed();
    __ranked.ensurePending(ps, 5);
    const html = __ranked.rankedScreen({ data: ps } as never);
    expect(html).toContain('rk26-hero');
    expect(html).toContain('rk-vc');
    const rules = __ranked.rulesSheet();
    expect(rules).toContain('Shot clock');
    expect(rules).toContain(`${RANKED_CLOCK} seconds`);
    expect(rules).toContain('Short guide');
    expect(rules).toContain('Arena table');
  });
});
