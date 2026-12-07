/** V12 Quests: weekly challenge, streak ladder, claim safety and the Quests screen markup. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { newSave, type SaveData } from '../src/game/save';
import { ensureDaily, claimQuest, openChest, trackDaily, dayKey } from '../src/game/daily';
import { ensureQuests, weekIndex, weekStart, weekLeft, rollWeekly, claimWeekly, claimWeeklyBonus, claimMilestone, rungState, weeklyView, QREWARD, MILESTONES, WEEKLY, QKEY } from '../src/game/v12-quests';
import { ACTIONS, SCREENS } from '../src/ui/plugins';
import { todayStrip } from '../src/ui/screens';
import '../src/features';
import { questsScreen, nextClaim, readyCount, chestReveal } from '../src/features/quests';

const DAY = 86_400_000;
/** Monday 2026-12-07 00:00 UTC */
const MON = Date.UTC(2026, 11, 7);
const open = (): SaveData => ({ ...newSave(0), xp: 600, onboarding: { ...newSave(0).onboarding, tutorial: 'done' } });
const finishAll = (s: SaveData, now: number) => {
  for (const q of ensureDaily(s, now).quests) q.progress = q.need;
};
const goals = (s: SaveData) => (s.ext[QKEY] as { goals: { progress: number; need: number }[]; paid: string[] }).goals;
const fill = (s: SaveData) => goals(s).forEach((g) => (g.progress = g.need));
const host = (s: SaveData, log: string[] = []) =>
  ({
    data: s,
    root: { querySelector: () => null, insertAdjacentHTML: (_w: string, h: string) => log.push(h) },
    screen: 'quests',
    persist() {},
    render() {},
    go: (x: string) => log.push(`go:${x}`),
    toast: (m: string) => log.push(`toast:${m}`),
    reducedMotion: () => true,
    ctl: null,
  }) as never;

afterEach(() => vi.useRealTimers());

describe('weeks', () => {
  it('weeks start Monday 00:00 UTC', () => {
    expect(weekIndex(MON)).toBe(weekIndex(MON + 6 * DAY + 86_399_000));
    expect(weekIndex(MON - 1)).toBe(weekIndex(MON) - 1);
    expect(weekStart(weekIndex(MON))).toBe(MON);
    expect(new Date(weekStart(weekIndex(MON) + 1)).getUTCDay()).toBe(1);
    expect(weekLeft(MON + 6 * DAY)).toBe(DAY);
  });
  it('rolls one volume, one skill and one habit goal, the same for a week and different across weeks', () => {
    const w = weekIndex(MON);
    const a = rollWeekly(w, 600);
    expect(a).toEqual(rollWeekly(w, 600));
    expect(a.map((g) => WEEKLY.find((d) => d.kind === g.kind)!.group)).toEqual(['volume', 'skill', 'habit']);
    expect(a.every((g) => g.progress === 0 && g.need > 0)).toBe(true);
    const sets = new Set(Array.from({ length: 12 }, (_, i) => JSON.stringify(rollWeekly(w + i, 600))));
    expect(sets.size).toBeGreaterThan(4);
    for (let i = 0; i < 40; i++) expect(rollWeekly(w + i, 100).some((g) => g.kind === 'stars')).toBe(false);
  });
  it('rolls to new goals on a new week, keeps what was paid, and starts at zero', () => {
    const s = open();
    ensureQuests(s, MON);
    fill(s);
    expect(claimWeekly(s, 0, MON + DAY).ok).toBe(true);
    const w0 = weekIndex(MON);
    ensureQuests(s, MON + 7 * DAY);
    const st = s.ext[QKEY] as { week: number; goals: { progress: number }[]; paid: string[] };
    expect(st.week).toBe(w0 + 1);
    expect(st.goals.every((g) => g.progress === 0)).toBe(true);
    expect(st.paid).toContain(`w${w0}:0`);
    expect(claimWeekly(s, 0, MON + 7 * DAY).ok).toBe(false);
  });
});

describe('weekly progress', () => {
  it('counts the same settled events the daily quests use, capped, with run as a best-of', () => {
    const s = open();
    s.ext[QKEY] = { week: weekIndex(MON), goals: [{ kind: 'pots', need: 10, progress: 0 }, { kind: 'run', need: 5, progress: 0 }, { kind: 'drills', need: 2, progress: 0 }], paid: [], base: 0, reached: 0, dayMark: 0 };
    trackDaily(s, { pots: 4, run: 3 }, MON);
    trackDaily(s, { pots: 4, run: 2, drills: 1 }, MON);
    trackDaily(s, { pots: 9, run: 9, drills: 5 }, MON);
    expect(goals(s).map((g) => g.progress)).toEqual([10, 5, 2]);
  });
  it('is never retroactive: a fresh state starts every goal at zero', () => {
    const s = open();
    s.stats.racks = 500;
    s.stats.wins = 300;
    const { st } = ensureQuests(s, MON + 3 * DAY);
    expect(st.goals.every((g) => g.progress === 0)).toBe(true);
    expect(claimWeekly(s, 0, MON + 3 * DAY).ok).toBe(false);
  });
  it('"different days" counts one per UTC day and chest goals count chests', () => {
    const s = open();
    s.ext[QKEY] = { week: weekIndex(MON), goals: [{ kind: 'days', need: 3, progress: 0 }, { kind: 'chests', need: 2, progress: 0 }, { kind: 'pots', need: 9, progress: 0 }], paid: [], base: 0, reached: 0, dayMark: 0 };
    const t = MON + 2 * 3600_000;
    for (let i = 0; i < 2; i++) {
      finishAll(s, t + i * DAY);
      expect(claimQuest(s, 0, t + i * DAY).ok).toBe(true);
      expect(claimQuest(s, 1, t + i * DAY).ok).toBe(true);
    }
    expect(goals(s)[0].progress).toBe(2);
    finishAll(s, t + 2 * DAY);
    ensureDaily(s, t + 2 * DAY).quests.forEach((q) => (q.claimed = true));
    expect(openChest(s, t + 2 * DAY).ok).toBe(true);
    expect(goals(s)[1].progress).toBe(1);
  });
});

describe('claims', () => {
  it('pay once per goal per week, and the bonus needs all three', () => {
    const s = open();
    ensureQuests(s, MON);
    fill(s);
    const c0 = s.coins;
    const x0 = s.xp;
    expect(claimWeeklyBonus(s, MON).ok).toBe(false);
    for (let i = 0; i < 3; i++) {
      expect(claimWeekly(s, i, MON).ok).toBe(true);
      expect(claimWeekly(s, i, MON).ok).toBe(false);
    }
    expect(s.coins - c0).toBe(3 * QREWARD.goal.coins);
    expect(claimWeeklyBonus(s, MON).ok).toBe(true);
    expect(claimWeeklyBonus(s, MON).ok).toBe(false);
    expect(s.coins - c0).toBe(3 * QREWARD.goal.coins + QREWARD.bonus.coins);
    expect(s.xp - x0).toBe(3 * QREWARD.goal.xp + QREWARD.bonus.xp);
  });
  it('refuses an unfinished goal and an unknown slot', () => {
    const s = open();
    ensureQuests(s, MON);
    expect(claimWeekly(s, 1, MON).ok).toBe(false);
    expect(claimWeekly(s, 9, MON).ok).toBe(false);
    expect(s.coins).toBe(0);
  });
  it('a clock set back never rewinds a paid week: no progress, no claims, no second payout', () => {
    const s = open();
    const next = MON + 7 * DAY;
    ensureQuests(s, next);
    fill(s);
    expect(claimWeekly(s, 0, next).ok).toBe(true);
    const coins = s.coins;
    const before = JSON.stringify(s.ext[QKEY]);
    // clock moves back a week: frozen
    const r = claimWeekly(s, 1, MON);
    expect(r.ok).toBe(false);
    trackDaily(s, { pots: 50, wins: 5, racks: 5, drills: 5 }, MON);
    expect(weeklyView(s, MON).behind).toBe(true);
    expect(weeklyView(s, MON).goals.some((g) => g.ready)).toBe(false);
    expect(JSON.stringify(s.ext[QKEY])).toBe(before);
    // and back to the present: still paid once
    expect(claimWeekly(s, 0, next).ok).toBe(false);
    expect(claimWeekly(s, 1, next).ok).toBe(true);
    expect(s.coins).toBe(coins + QREWARD.goal.coins);
  });
  it('a forward jump that paid nothing settles back on the real week; replaying a paid week pays nothing', () => {
    const s = open();
    ensureQuests(s, MON);
    ensureQuests(s, MON + 20 * 7 * DAY);
    expect((s.ext[QKEY] as { week: number }).week).toBe(weekIndex(MON) + 20);
    expect(ensureQuests(s, MON).behind).toBe(false);
    expect((s.ext[QKEY] as { week: number }).week).toBe(weekIndex(MON));
    fill(s);
    expect(claimWeekly(s, 2, MON).ok).toBe(true);
    // a later week was opened, then the clock returns to the paid week and everything is replayed
    ensureQuests(s, MON + 7 * DAY);
    ensureQuests(s, MON);
    fill(s);
    expect(claimWeekly(s, 2, MON).ok).toBe(false);
  });
  it('survives junk in the saved state', () => {
    const s = open();
    s.ext[QKEY] = { week: 'x', goals: 7 };
    expect(() => ensureQuests(s, MON)).not.toThrow();
    expect((s.ext[QKEY] as { goals: unknown[] }).goals).toHaveLength(3);
  });
});

describe('streak ladder', () => {
  const dayAt = (i: number) => new Date(2026, 5, 1 + i, 12).getTime();
  function run(s: SaveData, days: number, from = 0) {
    for (let i = from; i < from + days; i++) {
      finishAll(s, dayAt(i));
      claimQuest(s, 0, dayAt(i));
    }
  }
  it('lists 7, 14 and 30 days; the 7-day rung is the existing Hot Streak cue', () => {
    expect(MILESTONES.map((m) => m.days)).toEqual([7, 14, 30]);
    expect(MILESTONES[0].item).toBe('cue-hot-streak');
  });
  it('a 14-day streak earned after this update pays once; the 7-day cue still comes from claimQuest', () => {
    const s = open();
    ensureQuests(s, dayAt(0));
    run(s, 14);
    expect(s.daily.streak).toBe(14);
    expect(s.owned).toContain('cue-hot-streak');
    const st = (s.ext[QKEY] as never) && ensureQuests(s, dayAt(13)).st;
    expect(rungState(s, st, MILESTONES[1])).toBe('ready');
    expect(rungState(s, st, MILESTONES[2])).toBe('locked');
    const c0 = s.coins;
    expect(claimMilestone(s, 14, dayAt(13)).ok).toBe(true);
    expect(claimMilestone(s, 14, dayAt(13)).ok).toBe(false);
    expect(claimMilestone(s, 30, dayAt(13)).ok).toBe(false);
    expect(claimMilestone(s, 7, dayAt(13)).ok).toBe(false);
    expect(s.coins - c0).toBe(MILESTONES[1].coins);
    // a broken streak keeps the earned rung paid and does not repay it
    run(s, 3, 20);
    expect(s.daily.streak).toBe(3);
    expect(claimMilestone(s, 14, dayAt(22)).ok).toBe(false);
  });
  it('never pays rungs a player had already passed before the state existed', () => {
    const s = open();
    s.daily.streak = 20;
    s.daily.lastClaimDay = dayKey(dayAt(-1));
    ensureQuests(s, dayAt(0));
    run(s, 1);
    expect(s.daily.streak).toBe(21);
    const st = ensureQuests(s, dayAt(0)).st;
    expect(rungState(s, st, MILESTONES[1])).toBe('done');
    const c0 = s.coins;
    expect(claimMilestone(s, 14, dayAt(0)).ok).toBe(false);
    expect(s.coins).toBe(c0);
  });
});

describe('Quests screen', () => {
  it('registers the screen and every action it links to', () => {
    expect(SCREENS.quests).toBeTruthy();
    for (const a of ['qs-claim', 'qs-week', 'qs-bonus', 'qs-ms', 'qs-chest', 'daily-sheet', 'daily-chest']) expect(ACTIONS[a], a).toBeTypeOf('function');
  });
  it('shows the header, three quest cards, the chest, the ladder and the weekly section with real action ids', () => {
    const s = open();
    const now = Date.now();
    finishAll(s, now);
    ensureQuests(s, now);
    const html = questsScreen(host(s));
    expect(html).toContain('class="screen quests-screen');
    expect(html).toContain('data-act="nav:home"');
    expect((html.match(/class="qs-card /g) ?? []).length).toBe(6);
    for (const i of [0, 1, 2]) expect(html).toContain(`data-act="qs-claim:${i}"`);
    expect(html).toContain('qs-ring');
    expect(html).toContain('qs-flame');
    expect(html).toContain('Streak rewards');
    expect(html).toContain('Weekly challenge');
    expect(html).toContain('Day 7');
    expect(html).toContain('Day 14');
    expect(html).toContain('Day 30');
    expect(html).toContain('Hot Streak');
    // each quest kind has its own drawn icon
    expect(html).toContain('<svg class="qi-svg"');
    // the sticky button is the next claim
    expect(html).toContain('class="qs-cta"');
    expect(nextClaim(s, now).act).toBe('qs-claim:0');
    // every data-act on the screen is routable
    const acts = [...html.matchAll(/data-act="([^"]+)"/g)].map((m) => m[1].split(':')[0]);
    for (const a of acts) expect(['nav', 'continue', 'quick', 'qs-claim', 'qs-week', 'qs-bonus', 'qs-ms', 'qs-chest'], a).toContain(a);
  });
  it('the next thing walks quests, chest, weekly goals, bonus and ladder in order', () => {
    const s = open();
    const now = Date.now();
    ensureDaily(s, now);
    ensureQuests(s, now);
    expect(nextClaim(s, now).claim).toBe(false);
    finishAll(s, now);
    ensureDaily(s, now).quests.forEach((q) => (q.claimed = true));
    expect(nextClaim(s, now).act).toBe('qs-chest');
    openChest(s, now);
    fill(s);
    expect(nextClaim(s, now).act).toMatch(/^qs-week:/);
    for (let i = 0; i < 3; i++) claimWeekly(s, i, now);
    expect(nextClaim(s, now).act).toBe('qs-bonus');
    claimWeeklyBonus(s, now);
    expect(nextClaim(s, now).claim).toBe(false);
    expect(readyCount(s, now)).toBe(0);
  });
  it('claim actions pay through the engine once and explain a refusal', () => {
    const s = open();
    const now = Date.now();
    finishAll(s, now);
    const log: string[] = [];
    ACTIONS['qs-claim'](host(s, log), ['0']);
    ACTIONS['qs-claim'](host(s, log), ['0']);
    expect(s.coins).toBe(40);
    expect(log.filter((l) => l.startsWith('toast:')).length).toBe(2);
    expect(log.at(-1)).toContain('Already claimed');
    ACTIONS['daily-sheet'](host(s, log), []);
    expect(log).toContain('go:quests');
  });
  it('the chest action opens once and shows a reveal with the reward and a dismiss button', () => {
    const s = open();
    const now = Date.now();
    finishAll(s, now);
    ensureDaily(s, now).quests.forEach((q) => (q.claimed = true));
    const log: string[] = [];
    ACTIONS['qs-chest'](host(s, log), []);
    ACTIONS['qs-chest'](host(s, log), []);
    const reveals = log.filter((l) => l.includes('data-sheet="qs-chest"'));
    expect(reveals).toHaveLength(1);
    expect(reveals[0]).toContain('data-act="close-sheet"');
    expect(reveals[0]).toContain(`+${s.coins}`);
    expect(s.daily.chest).toBe(true);
    const html = chestReveal(225, 30, 7, 'x');
    expect(html).toContain('qr-prize');
    expect(html).toContain('Includes +105');
  });
  it("Home's Today strip links into the screen and shows what is waiting", () => {
    const s = open();
    const now = Date.now();
    ensureDaily(s, now);
    expect(todayStrip(s)).toContain('data-act="nav:quests"');
    expect(todayStrip(s)).not.toContain('to claim');
    finishAll(s, now);
    const strip = todayStrip(s);
    expect(strip).toContain('data-act="qs-claim:0"');
    expect(strip).toContain('3 to claim');
    expect(todayStrip({ ...s, onboarding: { ...s.onboarding, tutorial: 'pending' } })).toBe('');
  });
  it('uses transform/opacity-only animation and honours reduced motion in its stylesheet', async () => {
    const css = (await import('node:fs')).readFileSync(new URL('../src/features/quests.css', import.meta.url), 'utf8');
    expect(css).not.toMatch(/backdrop-filter/);
    expect(css).toContain('.reduced .qs-card.just');
    for (const m of css.matchAll(/@keyframes [\w-]+ \{/g)) {
      let depth = 1;
      let i = m.index! + m[0].length;
      const from = i;
      while (depth && i < css.length) depth += css[i] === '{' ? 1 : css[i] === '}' ? -1 : 0, i++;
      expect(css.slice(from, i), m[0]).not.toMatch(/\b(width|height|top|left|right|bottom|margin|box-shadow|filter|background)\s*:/);
    }
  });
});
