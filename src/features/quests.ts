/**
 * V12 Quests screen: the Daily Table and the weekly challenge in one place.
 *
 * Header (streak flame + day ring), three daily quest cards, the daily chest with a reveal, the streak
 * ladder (7/14/30 days) and three weekly goals. Rules and state live in game/daily.ts and game/v12-quests.ts;
 * this file only presents them and wires input. Self-registers on import.
 * Animation is transform/opacity only (quests.css) and honours the reduced-motion class.
 */
import './quests.css';
import { registerScreen, registerAction, ACTIONS, type PluginHost } from '../ui/plugins';
import type { SaveData } from '../game/save';
import { icon } from '../ui/icons';
import { esc, screenHeader, swatch } from '../ui/screens';
import { item } from '../game/data';
import { audio } from '../audio/engine';
import { DAILY, ensureDaily, claimQuest, openChest, chestReady, chestCoins, questText, questAct, type Quest } from '../game/daily';
import { QREWARD, MILESTONES, ensureQuests, weeklyView, weeklyText, weeklyAct, claimWeekly, claimWeeklyBonus, claimMilestone, rungState, weekLeft, type WeeklyView, type Milestone } from '../game/v12-quests';
import { QDEFS, QCOLOR, qIcon, chestSvg, coinStack, xpBadge, flameSvg } from '../ui/quest-icons';

/** the card that just paid (its claim animation plays on the next render) */
const ui = { just: '' };

const coinChip = (n: number) => `<span class="qs-chip"><i class="coin sm" aria-hidden="true"></i>+${n}</span>`;
const xpChip = (n: number) => `<span class="qs-chip qs-xp"><b aria-hidden="true">XP</b>+${n}</span>`;
const chips = (c: number, x: number) => `<span class="qs-chips">${c ? coinChip(c) : ''}${x ? xpChip(x) : ''}</span>`;
const bar = (v: number, n: number, label: string) => {
  const p = n > 0 ? Math.max(0, Math.min(1, v / n)) : 1;
  return `<span class="qs-bar${p >= 1 ? ' full' : ''}" role="progressbar" aria-label="${esc(label)}" aria-valuenow="${Math.min(v, n)}" aria-valuemin="0" aria-valuemax="${n}"><i style="--p:${p.toFixed(3)}"></i></span>`;
};
const fly = () => `<span class="qs-flies" aria-hidden="true">${Array.from({ length: 6 }, (_, i) => `<i style="--x:${(i - 2.5) * 22}px;--d:${i * 0.045}s"></i>`).join('')}</span>`;

// ---------------------------------------------------------------- what to claim next
export interface Next {
  act: string;
  label: string;
  sub: string;
  /** a claim (amber) or a way to make progress (plum) */
  claim: boolean;
}
const GO: Record<string, string> = { continue: 'Play a rack', quick: 'Play a quick rack', 'nav:academy': 'Open the Academy', 'nav:nights': 'Open Club Nights', 'nav:quests': 'Back to Home' };

/** the next thing to claim, in the order a player would want it: quests, chest, weekly goals, weekly bonus, streak rewards */
export function nextClaim(s: SaveData, now: number): Next {
  const d = ensureDaily(s, now);
  for (let i = 0; i < d.quests.length; i++) {
    const q = d.quests[i];
    if (!q.claimed && q.progress >= q.need) return { act: `qs-claim:${i}`, label: `Claim +${DAILY.quest.coins} coins`, sub: questText(q), claim: true };
  }
  if (chestReady(d)) return { act: 'qs-chest', label: 'Open the daily chest', sub: `${chestCoins(d)} coins + ${DAILY.chest.xp} XP inside`, claim: true };
  const w = weeklyView(s, now);
  const g = w.goals.find((x) => x.ready);
  if (g) return { act: `qs-week:${g.i}`, label: `Claim +${QREWARD.goal.coins} coins`, sub: weeklyText(g.g), claim: true };
  if (w.bonusReady) return { act: 'qs-bonus', label: 'Claim the weekly bonus', sub: `+${QREWARD.bonus.coins} coins and ${QREWARD.bonus.xp} XP`, claim: true };
  for (const m of MILESTONES) if (rungState(s, w.st, m) === 'ready') return { act: `qs-ms:${m.days}`, label: `Claim the ${m.days}-day reward`, sub: `+${m.coins} coins and ${m.xp} XP`, claim: true };
  const open = d.quests.find((q) => !q.claimed && q.progress < q.need);
  if (open) return { act: questAct(open), label: GO[questAct(open)] ?? 'Play on', sub: questText(open), claim: false };
  const wg = w.goals.find((x) => !x.claimed && !x.ready && weeklyAct(x.g) !== 'nav:quests');
  if (wg && !w.behind) return { act: weeklyAct(wg.g), label: GO[weeklyAct(wg.g)] ?? 'Play on', sub: weeklyText(wg.g), claim: false };
  return { act: 'nav:home', label: 'Back to Home', sub: d.chest ? 'Everything for today is done' : 'Nothing to claim right now', claim: false };
}

/** how many things wait to be claimed (Home's Today strip shows it) */
export function readyCount(s: SaveData, now: number): number {
  const d = ensureDaily(s, now);
  const w = weeklyView(s, now);
  return d.quests.filter((q) => !q.claimed && q.progress >= q.need).length + (chestReady(d) ? 1 : 0) + w.goals.filter((x) => x.ready).length + (w.bonusReady ? 1 : 0) + MILESTONES.filter((m) => rungState(s, w.st, m) === 'ready').length;
}

// ---------------------------------------------------------------- header
const ARC = 2 * Math.PI * 50;
const SEG = ARC / 3 - 12;
function dayRing(qs: Quest[]): string {
  const segs = qs
    .map((q, i) => {
      const p = Math.max(0, Math.min(1, q.progress / Math.max(1, q.need)));
      const cls = q.claimed ? 'claimed' : p >= 1 ? 'ready' : '';
      const rot = `rotate(${-90 + i * 120 + 7} 60 60)`;
      return `<circle class="rt" cx="60" cy="60" r="50" transform="${rot}" stroke-dasharray="${SEG.toFixed(1)} ${ARC.toFixed(1)}"/>${p > 0 ? `<circle class="rf ${cls}" cx="60" cy="60" r="50" transform="${rot}" stroke-dasharray="${(SEG * p).toFixed(1)} ${ARC.toFixed(1)}"/>` : ''}`;
    })
    .join('');
  return `<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">${segs}</svg>`;
}

function nextRungLine(s: SaveData, streak: number, st: WeeklyView['st']): string {
  const m = MILESTONES.find((x) => x.days > streak && (x.item ? !s.owned.includes(x.item) : x.days > st.base));
  if (!m) return 'Every streak reward is yours';
  const left = m.days - streak;
  return `${left} day${left === 1 ? '' : 's'} to the ${m.days}-day reward`;
}

function hero(s: SaveData, w: WeeklyView): string {
  const d = s.daily;
  const claimed = d.quests.filter((q) => q.claimed).length;
  const ready = d.quests.filter((q) => !q.claimed && q.progress >= q.need).length;
  const lit = d.streak > 0;
  const line = lit ? nextRungLine(s, d.streak, w.st) : 'Claim one quest today to light your streak';
  return `<section class="card qs-hero" aria-label="Today's progress">
    <div class="qs-ring${claimed === 3 ? ' all' : ''}" role="img" aria-label="${claimed} of 3 quests claimed${ready ? `, ${ready} ready to claim` : ''}">${dayRing(d.quests)}<span class="qs-ring-c"><b class="tnum">${claimed}<small>/3</small></b><span>${ready ? `${ready} ready` : claimed === 3 ? 'All done' : 'claimed'}</span></span></div>
    <div class="qs-streak${lit ? ' lit' : ''}">
      <span class="qs-flame">${flameSvg('qs-flame-svg', lit)}</span>
      <span class="qs-streak-t"><b class="tnum" aria-label="${d.streak} day streak">${d.streak}</b><span>day streak</span></span>
    </div>
    <p class="qs-hero-line">${esc(line)}</p>
  </section>`;
}

// ---------------------------------------------------------------- daily quests
function questCard(q: Quest, i: number): string {
  const ready = q.progress >= q.need && !q.claimed;
  const st = q.claimed ? 'claimed' : ready ? 'ready' : 'open';
  const just = ui.just === `q${i}`;
  return `<li class="qs-card ${st}${just ? ' just' : ''}" style="--qa:${QCOLOR[q.kind]}" data-kind="${q.kind}">
    <span class="qs-ico">${qIcon(q.kind)}</span>
    <span class="qs-body"><b class="qs-title">${esc(questText(q))}</b>${bar(q.progress, q.need, questText(q))}<span class="qs-meta"><small class="tnum">${Math.min(q.progress, q.need)} / ${q.need}</small>${chips(DAILY.quest.coins, DAILY.quest.xp)}</span></span>
    ${q.claimed ? `<span class="qs-stamp" role="img" aria-label="Claimed">${icon('check')}</span>` : ''}
    ${ready ? `<button class="btn btn-primary qs-claim" data-act="qs-claim:${i}">Claim<span class="qs-claim-r"><i class="coin sm" aria-hidden="true"></i>+${DAILY.quest.coins}</span></button>` : ''}
    ${just ? fly() : ''}
  </li>`;
}

// ---------------------------------------------------------------- chest
function chestCard(s: SaveData): string {
  const d = s.daily;
  const claimed = d.quests.filter((q) => q.claimed).length;
  const ready = chestReady(d);
  const st = d.chest ? 'opened' : ready ? 'ready' : 'locked';
  const status = d.chest ? 'Opened today. A new chest tomorrow.' : ready ? 'Ready. Tap to open.' : `Claim all three quests to open it (${claimed}/3).`;
  const bonus = DAILY.streakCoins * Math.min(7, d.streak);
  return `<section class="card qs-chest ${st}${ui.just === 'chest' ? ' just' : ''}" aria-label="Daily chest">
    <span class="qs-chest-art">${chestSvg('qs-chest-big', d.chest)}<i class="qs-spark s1"></i><i class="qs-spark s2"></i><i class="qs-spark s3"></i></span>
    <span class="qs-chest-t"><span class="kicker">Daily chest</span><b>${d.chest ? 'Opened' : ready ? 'Open it!' : 'Locked'}</b><small>${status}</small>
      <span class="qs-chips">${coinChip(chestCoins(d))}${xpChip(DAILY.chest.xp)}</span>${bonus ? `<small class="qs-bonus-note tnum">Includes +${bonus} for your ${Math.min(7, d.streak)}-day streak</small>` : ''}</span>
    <span class="qs-pips" role="img" aria-label="${claimed} of 3 quests claimed">${[0, 1, 2].map((i) => `<i class="${d.quests[i]?.claimed ? 'on' : ''}"></i>`).join('')}</span>
    ${ready ? `<button class="btn btn-primary qs-claim" data-act="qs-chest">Open chest</button>` : ''}
  </section>`;
}

// ---------------------------------------------------------------- streak ladder
/** where the streak sits on the rail: the rungs are evenly spaced, so each leg fills on its own scale */
function railPos(streak: number): number {
  const legs = [0, ...MILESTONES.map((m) => m.days)];
  const third = 1 / (MILESTONES.length * 2);
  for (let i = 1; i < legs.length; i++) {
    if (streak <= legs[i]) return (i - 1) * 2 * third + third * ((streak - legs[i - 1]) / (legs[i] - legs[i - 1]));
  }
  return 1;
}
function rungReward(m: Milestone): string {
  const it = m.item ? item(m.item) : undefined;
  if (it) return `<span class="qs-sw" aria-hidden="true">${swatch(it)}</span>`;
  return `<span class="qs-rw-pair" aria-hidden="true">${coinStack('qs-rw-coin')}${xpBadge('qs-rw-xp')}</span>`;
}
function ladder(s: SaveData, w: WeeklyView): string {
  const streak = s.daily.streak;
  const rungs = MILESTONES.map((m) => {
    const state = rungState(s, w.st, m);
    const it = m.item ? item(m.item) : undefined;
    const name = it ? it.name : `${m.coins} coins`;
    const sub = it ? 'Exclusive cue' : `+${m.xp} XP`;
    const status = state === 'done' ? `<span class="qs-rung-s ok">${icon('check')}${it || w.st.paid.includes(`m${m.days}`) ? 'Earned' : 'Passed'}</span>` : state === 'ready' ? `<button class="btn btn-primary btn-sm qs-claim" data-act="qs-ms:${m.days}">Claim</button>` : `<span class="qs-rung-s tnum">${Math.max(0, m.days - streak)} to go</span>`;
    return `<li class="qs-rung ${state}${ui.just === `m${m.days}` ? ' just' : ''}">
      <span class="qs-node" aria-hidden="true"><b class="tnum">${m.days}</b></span>
      <span class="qs-rung-d">Day ${m.days}</span>
      ${rungReward(m)}
      <b class="qs-rung-n">${esc(name)}</b><small>${esc(sub)}</small>
      ${status}
    </li>`;
  }).join('');
  return `<section class="card qs-ladder" aria-label="Streak rewards">
    <header class="qs-sec"><h2>Streak rewards</h2><span class="tnum">${streak ? `${streak} day${streak === 1 ? '' : 's'}` : 'No streak yet'}</span></header>
    <div class="qs-track"><div class="qs-rail" aria-hidden="true"><i style="--p:${railPos(streak).toFixed(3)}"></i></div><ol class="qs-rungs">${rungs}</ol></div>
    <p class="muted small qs-note">Claim at least one quest a day. A missed day resets the streak; rewards you have earned stay yours.</p>
  </section>`;
}

// ---------------------------------------------------------------- weekly
function leftText(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  return d ? `${d}d ${h}h` : `${h}h ${m % 60}m`;
}
function weekly(s: SaveData, w: WeeklyView, now: number): string {
  const cards = w.goals
    .map(({ g, i, claimed, ready }) => {
      const st = claimed ? 'claimed' : ready ? 'ready' : 'open';
      return `<li class="qs-card qs-w ${st}${ui.just === `w${i}` ? ' just' : ''}" style="--qa:${QCOLOR[g.kind]}" data-kind="${g.kind}">
        <span class="qs-ico">${qIcon(g.kind)}</span>
        <span class="qs-body"><b class="qs-title">${esc(weeklyText(g))}</b>${bar(g.progress, g.need, weeklyText(g))}<span class="qs-meta"><small class="tnum">${Math.min(g.progress, g.need)} / ${g.need}</small>${chips(QREWARD.goal.coins, QREWARD.goal.xp)}</span></span>
        ${claimed ? `<span class="qs-stamp" role="img" aria-label="Claimed">${icon('check')}</span>` : ''}
        ${ready ? `<button class="btn btn-primary qs-claim" data-act="qs-week:${i}">Claim<span class="qs-claim-r"><i class="coin sm" aria-hidden="true"></i>+${QREWARD.goal.coins}</span></button>` : ''}
        ${ui.just === `w${i}` ? fly() : ''}
      </li>`;
    })
    .join('');
  const bst = w.bonusClaimed ? 'claimed' : w.bonusReady ? 'ready' : 'open';
  return `<section class="qs-week" aria-label="Weekly challenge">
    <header class="qs-sec"><h2>Weekly challenge</h2><span class="tnum" title="Resets Monday 00:00 UTC">${w.behind ? 'Paused' : `Resets in ${leftText(weekLeft(now))}`}</span></header>
    ${w.behind ? `<p class="qs-warn">${icon('info')}Your clock is behind the last weekly reset. Weekly goals resume when it catches up.</p>` : ''}
    <ul class="qs-list">${cards}</ul>
    <div class="card qs-wbonus ${bst}${ui.just === 'wb' ? ' just' : ''}">
      <span class="qs-pips" role="img" aria-label="${w.claimedN} of 3 weekly goals claimed">${[0, 1, 2].map((i) => `<i class="${i < w.claimedN ? 'on' : ''}"></i>`).join('')}</span>
      <span class="qs-wb-t"><b>${w.bonusClaimed ? 'Weekly bonus claimed' : 'Weekly bonus'}</b><small>${w.bonusClaimed ? 'Paid for this week' : 'Claim all three goals'}</small></span>${chips(QREWARD.bonus.coins, QREWARD.bonus.xp)}
      ${w.bonusReady ? `<button class="btn btn-primary qs-claim" data-act="qs-bonus">Claim bonus</button>` : w.bonusClaimed ? `<span class="qs-stamp" role="img" aria-label="Claimed">${icon('check')}</span>` : ''}
      ${ui.just === 'wb' ? fly() : ''}
    </div>
  </section>`;
}

// ---------------------------------------------------------------- screen
export function questsScreen(app: PluginHost): string {
  const s = app.data;
  const now = Date.now();
  const d = ensureDaily(s, now);
  ensureQuests(s, now);
  const w = weeklyView(s, now);
  const nx = nextClaim(s, now);
  const quests = d.quests.map((q, i) => questCard(q, i)).join('');
  const today = `<section class="qs-today" aria-label="Daily quests"><header class="qs-sec"><h2>Today</h2><span>Back tomorrow for three new quests</span></header><ul class="qs-list">${quests}</ul></section>`;
  const cta = `<div class="qs-cta"><button class="btn ${nx.claim ? 'btn-primary' : 'btn-secondary'} qs-cta-btn${nx.claim ? ' hot' : ''}" data-act="${esc(nx.act)}"><b>${esc(nx.label)}</b><small>${esc(nx.sub)}</small></button></div>`;
  return `<div class="screen quests-screen has-cta">${QDEFS}<div class="column">
    ${screenHeader({ title: 'Quests', back: 'nav:home', right: 'wallet', coins: s.coins, walletStatic: true })}
    <div class="qs-grid"><div class="qs-col">${hero(s, w)}${today}${chestCard(s)}</div><div class="qs-col">${ladder(s, w)}${weekly(s, w, now)}</div></div>
  </div>${cta}</div>`;
}

// ---------------------------------------------------------------- chest reveal
const fmt = (n: number) => n.toLocaleString();
export function chestReveal(coins: number, xp: number, streak: number, nextLine: string): string {
  const bonus = DAILY.streakCoins * Math.min(7, streak);
  const rays = Array.from({ length: 9 }, (_, i) => `<i class="qr-coin" style="--x:${(i - 4) * 17}px;--h:${46 + ((i * 37) % 28)}px;--d:${(0.95 + i * 0.07).toFixed(2)}s"></i>`).join('');
  return `<div class="sheet-wrap qs-wrap" data-sheet="qs-chest"><div class="card sheet qs-reveal" role="dialog" aria-modal="true" aria-label="Daily chest opened">
    <div class="qr-stage" aria-hidden="true"><i class="qr-rays"></i>${chestSvg('qr-chest', true)}${rays}<i class="qr-spark a"></i><i class="qr-spark b"></i><i class="qr-spark c"></i></div>
    <h2 class="qr-title">Chest opened!</h2>
    <div class="qr-prizes">
      <div class="qr-prize p1">${coinStack('qr-pi')}<b class="tnum" data-count="${coins}">+${fmt(coins)}</b><span>Coins</span></div>
      <div class="qr-prize p2">${xpBadge('qr-pi')}<b class="tnum">+${xp}</b><span>XP</span></div>
    </div>
    <p class="qr-note">${bonus ? `Includes +${bonus} for your ${Math.min(7, streak)}-day streak.` : 'Claim a quest tomorrow to start a streak: every day adds to the chest.'}</p>
    <p class="qr-next">${icon('flame')}<span>${esc(nextLine)}</span></p>
    <button class="btn btn-primary" data-act="close-sheet">Collect</button>
  </div></div>`;
}

/** count the coin prize up while the chest opens (text only; skipped under reduced motion or a tap) */
function countUp(app: PluginHost): void {
  const el = app.root.querySelector<HTMLElement>('.qs-reveal [data-count]');
  const sheet = app.root.querySelector<HTMLElement>('.qs-reveal');
  if (!el || !sheet) return;
  const n = Number(el.dataset.count);
  if (app.reducedMotion()) return;
  sheet.addEventListener('pointerdown', () => sheet.classList.add('skip'), { once: true });
  const t0 = performance.now() + 1350;
  const step = (t: number) => {
    if (!el.isConnected) return;
    const k = Math.max(0, Math.min(1, (t - t0) / 700));
    el.textContent = `+${fmt(sheet.classList.contains('skip') ? n : Math.round(n * (1 - Math.pow(1 - k, 3))))}`;
    if (k < 1 && !sheet.classList.contains('skip')) requestAnimationFrame(step);
    else el.textContent = `+${fmt(n)}`;
  };
  el.textContent = '+0';
  requestAnimationFrame(step);
}

// ---------------------------------------------------------------- actions
function sound(kind: 'unlock' | 'cup-title'): void {
  try {
    audio.outcome(kind);
  } catch {
    /* no audio in this environment */
  }
}
function paid(app: PluginHost, key: string, msg: string, big = false): void {
  app.persist();
  sound(big ? 'cup-title' : 'unlock');
  ui.just = key;
  app.render();
  setTimeout(() => {
    if (ui.just === key) ui.just = '';
  }, 1200);
  app.toast(msg);
}
const ok = (app: PluginHost, r: { ok: boolean; reason?: string }): boolean => {
  if (!r.ok) app.toast(r.reason ?? 'Nothing to claim.');
  return r.ok;
};

registerScreen('quests', { render: questsScreen, tab: 'play' });

registerAction('qs-claim', (app, [i]) => {
  const r = claimQuest(app.data, Number(i), Date.now());
  if (!ok(app, r) || !r.ok) return;
  paid(app, `q${Number(i)}`, r.item ? `+${r.coins} coins · Seven-day streak! Hot Streak cue unlocked` : `+${r.coins} coins · +${r.xp} XP`, !!r.item);
});
registerAction('qs-week', (app, [i]) => {
  const r = claimWeekly(app.data, Number(i), Date.now());
  if (ok(app, r) && r.ok) paid(app, `w${Number(i)}`, `Weekly goal done · +${r.coins} coins · +${r.xp} XP`);
});
registerAction('qs-bonus', (app) => {
  const r = claimWeeklyBonus(app.data, Date.now());
  if (ok(app, r) && r.ok) paid(app, 'wb', `Weekly bonus · +${r.coins} coins · +${r.xp} XP`, true);
});
registerAction('qs-ms', (app, [days]) => {
  const r = claimMilestone(app.data, Number(days), Date.now());
  if (ok(app, r) && r.ok) paid(app, `m${Number(days)}`, `${days}-day streak reward · +${r.coins} coins · +${r.xp} XP`, true);
});
registerAction('qs-chest', (app) => {
  const r = openChest(app.data, Date.now());
  if (!ok(app, r) || !r.ok) return;
  app.persist();
  sound('cup-title');
  ui.just = 'chest';
  const s = app.data;
  const w = weeklyView(s, Date.now());
  const next = nextRungLine(s, s.daily.streak, w.st);
  app.render();
  app.root.querySelector('.sheet-wrap')?.remove();
  app.root.insertAdjacentHTML('beforeend', chestReveal(r.coins, r.xp, s.daily.streak, next));
  (app.root.querySelector('.qs-reveal .btn-primary') as HTMLElement | null)?.focus({ preventScroll: true });
  countUp(app);
  setTimeout(() => {
    if (ui.just === 'chest') ui.just = '';
  }, 1200);
});
// V12: the Today strip and its old sheet now lead here
registerAction('daily-sheet', (app) => {
  app.root.querySelector('.sheet-wrap')?.remove();
  app.go('quests');
});
registerAction('daily-chest', (app) => ACTIONS['qs-chest'](app, []));
