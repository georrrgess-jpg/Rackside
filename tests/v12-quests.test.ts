/** V12 Quests: weekly challenge, streak ladder, claim safety and the Quests screen markup. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { newSave, type SaveData } from '../src/game/save';
import { ensureDaily, claimQuest, openChest, trackDaily, dayKey } from '../src/game/daily';
import { ensureQuests, streakDots, shiftDay, chestDrop, droppedOn, settleChest, questPaid, chestPaid, paidOn, CHEST_PITY, weekIndex, weekStart, weekLeft, rollWeekly, claimWeekly, claimWeeklyBonus, claimMilestone, rungState, weeklyView, QREWARD, MILESTONES, WEEKLY, QKEY } from '../src/game/v12-quests';
import { ACTIONS, SCREENS } from '../src/ui/plugins';
import { todayStrip } from '../src/ui/screens';
import '../src/features';
import { V13_ITEMS, CHEST_POOL, V13_STREAK_ITEMS } from '../src/game/chapters-v13';
import { ITEMS } from '../src/game/data';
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
    // V26: a claim that crosses a level settles it at once; its level coins come back in levelUp
    let lv = 0;
    const lvl = (r: ReturnType<typeof claimWeekly>) => (r.ok ? (lv += r.levelUp?.coins ?? 0, true) : false);
    expect(claimWeeklyBonus(s, MON).ok).toBe(false);
    for (let i = 0; i < 3; i++) {
      expect(lvl(claimWeekly(s, i, MON))).toBe(true);
      expect(claimWeekly(s, i, MON).ok).toBe(false);
    }
    expect(s.coins - c0).toBe(3 * QREWARD.goal.coins + lv);
    expect(lvl(claimWeeklyBonus(s, MON))).toBe(true);
    expect(claimWeeklyBonus(s, MON).ok).toBe(false);
    expect(s.coins - c0).toBe(3 * QREWARD.goal.coins + QREWARD.bonus.coins + lv);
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
    for (const d of [7, 14, 30]) expect(html).toContain(`<b class="tnum">${d}</b><small>days</small>`);
    expect(html).toContain('Hot Streak');
    expect(html).toContain('qs-cal');
    expect(html).toContain('qs-board');
    // each quest kind has its own drawn icon
    expect(html).toContain('<svg class="qi-svg"');
    // claims are waiting, so there is no second "next step" button competing with them (V13: no sticky bar)
    expect(html).not.toContain('class="qs-cta"');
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
    expect(reveals[0]).toContain('data-act="qs-collect"');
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
    expect(css).toContain('.reduced .quests-screen *');
    for (const m of css.matchAll(/@keyframes [\w-]+ \{/g)) {
      let depth = 1;
      let i = m.index! + m[0].length;
      const from = i;
      while (depth && i < css.length) depth += css[i] === '{' ? 1 : css[i] === '}' ? -1 : 0, i++;
      expect(css.slice(from, i), m[0]).not.toMatch(/\b(width|height|top|left|right|bottom|margin|box-shadow|filter|background)\s*:/);
    }
  });
});

describe('V13: no sticky bar, one next step', () => {
  it('shows the next-step button only when nothing is waiting to be claimed', () => {
    const s = open();
    const now = Date.now();
    ensureDaily(s, now);
    ensureQuests(s, now);
    const idle = questsScreen(host(s));
    expect((idle.match(/class="qs-cta"/g) ?? []).length).toBe(1);
    finishAll(s, now);
    const busy = questsScreen(host(s));
    expect(busy).not.toContain('class="qs-cta"');
    expect((busy.match(/OPEN IT!/g) ?? []).length).toBeLessThanOrEqual(1);
  });
  it('the header counts claims instead of saying "Back tomorrow"', () => {
    const s = open();
    const now = Date.now();
    ensureDaily(s, now);
    expect(questsScreen(host(s))).not.toContain('Back tomorrow');
  });
});

describe('V13: streak calendar', () => {
  const dayAt = (i: number) => new Date(2026, 5, 1 + i, 12).getTime();
  it('shifts local days across month ends and returns seven dots ending today', () => {
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    const s = open();
    const dots = streakDots(s, '2026-06-10');
    expect(dots).toHaveLength(7);
    expect(dots[6]).toMatchObject({ day: '2026-06-10', now: true, state: 'today' });
    expect(dots.slice(0, 6).every((d) => d.state === 'missed' && !d.now)).toBe(true);
  });
  it('marks the days inside the streak run as done', () => {
    const s = open();
    for (let i = 0; i < 3; i++) {
      finishAll(s, dayAt(i));
      claimQuest(s, 0, dayAt(i));
    }
    const dots = streakDots(s, dayKey(dayAt(2)));
    expect(dots.filter((d) => d.state === 'done').map((d) => d.day)).toEqual([dayKey(dayAt(0)), dayKey(dayAt(1)), dayKey(dayAt(2))]);
    expect(dots[6].state).toBe('done');
  });
  it('survives a junk last-claim day', () => {
    const s = open();
    s.daily.streak = 4;
    s.daily.lastClaimDay = 'nope';
    expect(() => streakDots(s, '2026-06-10')).not.toThrow();
  });
});

describe('V13: claim keys and clock reversal', () => {
  const dayAt = (i: number) => new Date(2026, 5, 1 + i, 12).getTime();
  it('a quest claimed once cannot be claimed again after the clock goes back and the day is rolled again', () => {
    const s = open();
    finishAll(s, dayAt(5));
    expect(claimQuest(s, 1, dayAt(5)).ok).toBe(true);
    const coins = s.coins;
    expect(questPaid(s, dayKey(dayAt(5)), 1)).toBe(true);
    // forward to the next day, then the clock jumps back to the same day
    ensureDaily(s, dayAt(6));
    ensureDaily(s, dayAt(5));
    const q = ensureDaily(s, dayAt(5)).quests[1];
    q.progress = q.need;
    expect(claimQuest(s, 1, dayAt(5)).ok).toBe(false);
    expect(s.coins).toBe(coins);
    expect(paidOn(s, dayKey(dayAt(5))).quests[1]).toBe(true);
  });
  it('the chest pays once per day even when the clock is reversed', () => {
    const s = open();
    finishAll(s, dayAt(2));
    ensureDaily(s, dayAt(2)).quests.forEach((q) => (q.claimed = true));
    expect(openChest(s, dayAt(2)).ok).toBe(true);
    const coins = s.coins;
    ensureDaily(s, dayAt(3));
    ensureDaily(s, dayAt(2));
    ensureDaily(s, dayAt(2)).quests.forEach((q) => (q.claimed = true));
    expect(openChest(s, dayAt(2)).ok).toBe(false);
    expect(s.coins).toBe(coins);
    expect(chestPaid(s, dayKey(dayAt(2)))).toBe(true);
  });
  it('the streak does not reset or move backward when the clock is behind', () => {
    const s = open();
    for (let i = 0; i < 4; i++) {
      finishAll(s, dayAt(i));
      claimQuest(s, 0, dayAt(i));
    }
    expect(s.daily.streak).toBe(4);
    ensureDaily(s, dayAt(1));
    expect(s.daily.streak).toBe(4);
    finishAll(s, dayAt(1));
    claimQuest(s, 2, dayAt(1));
    expect(s.daily.streak).toBe(4);
  });
});

describe('V13: chest cosmetic', () => {
  const dayAt = (i: number) => new Date(2026, 5, 1 + i, 12).getTime();
  const days = (n: number) => Array.from({ length: n }, (_, i) => dayKey(dayAt(i)));
  it('is deterministic per day and only ever names a pool item the player does not own', () => {
    const s = open();
    for (const d of days(60)) {
      const a = chestDrop(s, d);
      expect(a).toBe(chestDrop(s, d));
      if (a) expect(CHEST_POOL).toContain(a);
    }
    const all = { ...s, owned: [...s.owned, ...CHEST_POOL] } as SaveData;
    for (const d of days(30)) expect(chestDrop(all, d)).toBeNull();
  });
  it('drops on roughly a third of days and never gives the same item twice', () => {
    const s = open();
    const got: string[] = [];
    for (let i = 0; i < 90; i++) {
      finishAll(s, dayAt(i));
      ensureDaily(s, dayAt(i)).quests.forEach((q) => (q.claimed = true));
      const r = openChest(s, dayAt(i));
      expect(r.ok).toBe(true);
      if (r.ok && r.item) got.push(r.item);
    }
    expect(got.length).toBeGreaterThan(5);
    expect(got.length).toBeLessThanOrEqual(CHEST_POOL.length);
    expect(new Set(got).size).toBe(got.length);
    for (const id of got) expect(s.owned.filter((o) => o === id)).toHaveLength(1);
  });
  it('a dry run of chests ends with a guaranteed find (pity)', () => {
    const s = open();
    s.ext[QKEY] = { ...(ensureQuests(s, dayAt(0)).st as object), dry: CHEST_PITY } as never;
    expect(chestDrop(s, '2026-06-01')).toBeTruthy();
  });
  it('settling the same day twice pays one cosmetic and records it for the sheet', () => {
    const s = open();
    ensureQuests(s, dayAt(0));
    (s.ext[QKEY] as { dry: number }).dry = CHEST_PITY;
    const d = dayKey(dayAt(0));
    const first = settleChest(s, d, dayAt(0));
    expect(first).toBeTruthy();
    expect(settleChest(s, d, dayAt(0))).toBeNull();
    expect(s.owned.filter((o) => o === first)).toHaveLength(1);
    expect(droppedOn(s, d)).toBe(first);
    expect(droppedOn(s, dayKey(dayAt(1)))).toBeNull();
  });
  it('the reveal sheet shows the find and an Equip button, and stays plain without one', () => {
    const find = CHEST_POOL[0];
    const html = chestReveal(120, 20, 3, 'x', find);
    expect(html).toContain('has-find');
    expect(html).toContain(`data-act="qs-equip:${find}"`);
    expect(chestReveal(120, 20, 3, 'x')).not.toContain('has-find');
    expect(chestReveal(120, 20, 3, 'x', find, true)).not.toContain('qs-equip');
  });
});

describe('V13: curated cosmetics', () => {
  it('are registered in ITEMS once, earned-only, with unique ids', () => {
    const ids = V13_ITEMS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const it of V13_ITEMS) {
      expect(it.id.startsWith('v13-')).toBe(true);
      expect(ITEMS.filter((x) => x.id === it.id)).toHaveLength(1);
      expect(it.price).toBe(-1);
      expect(it.tier).toBeTruthy();
    }
  });
  it('streak rungs 14 and 30 point at real earned items', () => {
    for (const m of MILESTONES.filter((x) => x.days > 7)) {
      const it = ITEMS.find((x) => x.id === m.item);
      expect(it, String(m.days)).toBeTruthy();
      expect(V13_STREAK_ITEMS.map((x) => x.id)).toContain(m.item);
    }
  });
  it('the pool does not overlap the streak rewards and never holds a paid item', () => {
    for (const id of CHEST_POOL) {
      expect(V13_STREAK_ITEMS.map((x) => x.id)).not.toContain(id);
      expect(ITEMS.find((x) => x.id === id)!.price).toBe(-1);
    }
  });
  it('a milestone claim grants the cosmetic once', () => {
    const s = open();
    s.daily.streak = 14;
    ensureQuests(s, MON);
    (s.ext[QKEY] as { reached: number; base: number }).reached = 14;
    (s.ext[QKEY] as { base: number }).base = 0;
    const r = claimMilestone(s, 14, MON);
    expect(r.ok && r.item).toBe(MILESTONES[1].item);
    expect(s.owned.filter((o) => o === MILESTONES[1].item)).toHaveLength(1);
    expect(claimMilestone(s, 14, MON).ok).toBe(false);
  });
});
