/**
 * Quests screen (V12, upgraded in V13): the Daily Table and the weekly challenge in one place.
 *
 * Hero (day ring, streak flame, last-seven-days calendar), three illustrated daily quest cards, the daily
 * chest (rarity-coloured rays; its reveal can include a cosmetic), the streak ladder (7/14/30 days, each
 * rung with a real cosmetic swatch and tier flair) and the weekly board (progress track, three goals and the
 * bonus milestone). Rules and state live in game/daily.ts and game/v12-quests.ts; this file presents them and
 * wires input. Self-registers on import. Animation is transform/opacity only (quests.css) and honours reduced motion.
 */
import './quests.css';
import { registerScreen, registerAction, ACTIONS, type PluginHost } from '../ui/plugins';
import type { SaveData } from '../game/save';
import { icon } from '../ui/icons';
import { esc, screenHeader, swatch } from '../ui/screens';
import { item, type Item } from '../game/data';
import { audio } from '../audio/engine';
import { DAILY, ensureDaily, claimQuest, openChest, chestReady, chestCoins, questText, questAct, type Quest } from '../game/daily';
import { QREWARD, MILESTONES, ensureQuests, weeklyView, weeklyText, weeklyAct, claimWeekly, claimWeeklyBonus, claimMilestone, rungState, weekLeft, streakDots, chestDrop, droppedOn, type WeeklyView, type Milestone } from '../game/v12-quests';
import { CHEST_TIER } from '../game/chapters-v13';
import { QDEFS, QCOLOR, QTAG, TIER_COL, TIER_NAME, qIcon, questScene, weekBanner, medalSvg, chestSvg, coinStack, xpBadge, flameSvg, type QTier } from '../ui/quest-icons';
import { paintBallSwatches } from './studio';

/** the card that just paid (its claim animation plays on the next render) */
const ui = { just: '' };

type Tier = QTier;
const tierOfItem = (id: string, fallback: Tier = 'rare'): Tier => (CHEST_TIER[id] as Tier | undefined) ?? (item(id)?.tier as Tier | undefined) ?? fallback;
/** rung tiers: the ladder gets richer as it climbs */
const RUNG_TIER: Record<number, Tier> = { 7: 'rare', 14: 'epic', 30: 'legend' };

const nb = (n: number) => n.toLocaleString();
const coinChip = (n: number) => `<span class="qs-chip"><i class="coin sm" aria-hidden="true"></i>+${nb(n)}</span>`;
const xpChip = (n: number) => `<span class="qs-chip qs-xp"><b aria-hidden="true">XP</b>+${n}</span>`;
const chips = (c: number, x: number) => `<span class="qs-chips">${c ? coinChip(c) : ''}${x ? xpChip(x) : ''}</span>`;
const fly = () => `<span class="qs-flies" aria-hidden="true">${Array.from({ length: 7 }, (_, i) => `<i style="--x:${(i - 3) * 20}px;--d:${i * 0.04}s"></i>`).join('')}</span>`;

/** time left, short: "3d 4h", "5h 12m", "12m" */
function leftText(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${Math.max(1, m)}m`;
}
/** ms until the next local midnight (when the daily quests roll) */
const dayLeft = (now: number): number => {
  const t = new Date(now);
  return new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1).getTime() - now;
};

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

// ---------------------------------------------------------------- hero: day ring, streak, calendar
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
  const m = MILESTONES.find((x) => x.days > streak && rungState(s, st, x) !== 'done');
  if (!m) return 'Every streak reward is yours';
  const left = m.days - streak;
  return `${left} day${left === 1 ? '' : 's'} to the ${m.days}-day reward`;
}

/** the last seven days as dots: filled when a quest paid, a pulsing ring for today, a dim dash for a missed day */
function calendar(s: SaveData): string {
  const dots = streakDots(s, s.daily.day);
  const n = dots.filter((x) => x.state === 'done').length;
  return `<ol class="qs-cal" role="img" aria-label="Last seven days: ${n} with a quest claimed">${dots
    .map((x) => `<li class="qs-day ${x.state}${x.now ? ' now' : ''}"><i>${x.state === 'done' ? icon('check') : ''}</i><b>${x.now ? 'Today' : x.letter}</b></li>`)
    .join('')}</ol>`;
}

function hero(s: SaveData, w: WeeklyView, nx: Next, now: number): string {
  const d = s.daily;
  const claimed = d.quests.filter((q) => q.claimed).length;
  const ready = d.quests.filter((q) => !q.claimed && q.progress >= q.need).length;
  const lit = d.streak > 0;
  const all = claimed === 3 && d.chest;
  const waiting = readyCount(s, now);
  const line = waiting
    ? `${waiting} reward${waiting === 1 ? '' : 's'} ready to claim below`
    : all
      ? `Today is cleared. New quests in ${leftText(dayLeft(now))}`
      : lit
        ? nextRungLine(s, d.streak, w.st)
        : 'Claim one quest today to light your streak';
  const cta = waiting
    ? ''
    : `<div class="qs-cta"><button class="btn ${nx.claim ? 'btn-primary' : 'btn-secondary'} qs-cta-btn" data-act="${esc(nx.act)}"><b>${esc(nx.label)}</b><small>${esc(nx.sub)}</small></button></div>`;
  return `<section class="card qs-hero${lit ? ' lit' : ''}${all ? ' all-done' : ''}${waiting ? ' hot' : ''}" aria-label="Today's progress">
    <i class="qs-hero-fx" aria-hidden="true"></i>
    <div class="qs-hero-top">
      <div class="qs-ring${claimed === 3 ? ' all' : ''}" role="img" aria-label="${claimed} of 3 quests claimed${ready ? `, ${ready} ready to claim` : ''}">${dayRing(d.quests)}<span class="qs-ring-c">${claimed || ready ? `<b class="tnum">${claimed}<small>/3</small></b><span>${ready ? `${ready} ready` : claimed === 3 ? 'All done' : 'claimed'}</span>` : `<b class="tnum qs-zero">3</b><span>to play today</span>`}</span></div>
      <div class="qs-streak${lit ? ' lit' : ''}">
        <span class="qs-flame">${flameSvg('qs-flame-svg', lit)}</span>
        <span class="qs-streak-t">${d.streak ? `<b class="tnum" aria-label="${d.streak} day streak">${d.streak}</b><span>day streak</span>` : `<b class="qs-zero qs-day1" aria-label="Day 1 of your streak: start today">Day 1</b><span>start today</span>`}</span>
      </div>
    </div>
    ${calendar(s)}
    <p class="qs-hero-line">${waiting ? `<i class="qs-dot" aria-hidden="true"></i>` : ''}${esc(line)}</p>
    ${cta}
  </section>`;
}

// ---------------------------------------------------------------- quest cards (daily and weekly)
const RING_R = 28;
const RING_C = 2 * Math.PI * RING_R;
function pring(v: number, n: number, kind: string, label: string): string {
  const p = n > 0 ? Math.max(0, Math.min(1, v / n)) : 1;
  return `<span class="qs-pr${p >= 1 ? ' full' : ''}" role="progressbar" aria-label="${esc(label)}" aria-valuenow="${Math.min(v, n)}" aria-valuemin="0" aria-valuemax="${n}"><svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><circle class="rt" cx="32" cy="32" r="${RING_R}"/>${p > 0 ? `<circle class="rf" cx="32" cy="32" r="${RING_R}" transform="rotate(-90 32 32)" stroke-dasharray="${(RING_C * p).toFixed(1)} ${RING_C.toFixed(1)}"/>` : ''}</svg><span class="qs-ico">${qIcon(kind)}</span></span>`;
}
interface CardOpts {
  kind: string;
  text: string;
  progress: number;
  need: number;
  state: 'open' | 'ready' | 'claimed';
  act: string;
  coins: number;
  xp: number;
  tag: string;
  just: boolean;
  weekly?: boolean;
}
function card(o: CardOpts): string {
  const at = Math.min(o.progress, o.need);
  return `<li class="qs-card${o.weekly ? ' qs-w' : ''} ${o.state}${o.just ? ' just' : ''}" style="--qa:${QCOLOR[o.kind] ?? '#49e4d2'}" data-kind="${o.kind}">
    <div class="qs-head" aria-hidden="true">${questScene(o.kind)}<span class="qs-tag"><i>${o.tag} · </i>${QTAG[o.kind] ?? 'Quest'}</span></div>
    <div class="qs-main">
      ${pring(o.progress, o.need, o.kind, o.text)}
      <span class="qs-body"><b class="qs-title">${esc(o.text)}</b><span class="qs-meta">${at || o.state !== 'open' ? `<small class="tnum"><b>${at}</b> / ${o.need}</small>` : `<small class="qs-new">New</small>`}${chips(o.coins, o.xp)}</span></span>
      ${o.state === 'claimed' ? `<span class="qs-stamp" role="img" aria-label="Claimed">${icon('check')}</span>` : ''}
    </div>
    ${o.state === 'ready' ? `<button class="btn btn-primary qs-claim" data-act="${o.act}">Claim<span class="qs-claim-r"><i class="coin sm" aria-hidden="true"></i>+${o.coins}</span></button>` : ''}
    ${o.just ? fly() : ''}
  </li>`;
}
function questCard(q: Quest, i: number): string {
  const ready = q.progress >= q.need && !q.claimed;
  return card({ kind: q.kind, text: questText(q), progress: q.progress, need: q.need, state: q.claimed ? 'claimed' : ready ? 'ready' : 'open', act: `qs-claim:${i}`, coins: DAILY.quest.coins, xp: DAILY.quest.xp, tag: 'Daily', just: ui.just === `q${i}` });
}

function today(s: SaveData, now: number): string {
  const d = s.daily;
  const claimed = d.quests.filter((q) => q.claimed).length;
  const right = claimed === 3 ? `New set in ${leftText(dayLeft(now))}` : claimed ? `${claimed} of 3 claimed` : 'Three fresh quests';
  return `<section class="qs-today" aria-label="Daily quests"><header class="qs-sec"><h2>Today</h2><span class="tnum">${right}</span></header><ul class="qs-list">${d.quests.map((q, i) => questCard(q, i)).join('')}</ul></section>`;
}

// ---------------------------------------------------------------- chest
function chestCard(s: SaveData, now: number): string {
  const d = s.daily;
  const claimed = d.quests.filter((q) => q.claimed).length;
  const ready = chestReady(d);
  const st = d.chest ? 'opened' : ready ? 'ready' : 'locked';
  const drop = ready ? chestDrop(s, d.day) : d.chest ? droppedOn(s, d.day) : null;
  const tier = drop ? tierOfItem(drop) : null;
  const rc = tier ? TIER_COL[tier] : '#ffc45f';
  const bonus = DAILY.streakCoins * Math.min(7, d.streak);
  const it = drop ? item(drop) : undefined;
  const title = d.chest ? 'Opened' : ready ? 'Ready!' : 'Locked';
  const status = d.chest ? `A new chest in ${leftText(dayLeft(now))}.` : ready ? 'Tap to open it.' : `Claim all three quests to open it (${claimed}/3).`;
  const dropLine =
    ready && tier
      ? `<span class="qs-drop" style="--tc:${rc}"><b>${TIER_NAME[tier]}</b> cosmetic inside</span>`
      : d.chest && it
        ? `<span class="qs-drop got" style="--tc:${rc}"><b>${TIER_NAME[tier!]}</b> ${esc(it.name)}</span>`
        : '';
  return `<section class="card qs-chest ${st}${tier ? ' has-drop' : ''}${ui.just === 'chest' ? ' just' : ''}" style="--rc:${rc}" aria-label="Daily chest">
    <span class="qs-chest-art"><i class="qs-rays"></i>${chestSvg('qs-chest-big', d.chest)}<i class="qs-spark s1"></i><i class="qs-spark s2"></i><i class="qs-spark s3"></i></span>
    <span class="qs-chest-t"><span class="kicker">Daily chest</span><b>${title}</b><small>${status}</small>
      <span class="qs-chips">${coinChip(chestCoins(d))}${xpChip(DAILY.chest.xp)}</span>${bonus ? `<small class="qs-bonus-note tnum">Includes +${bonus} streak bonus</small>` : ''}${dropLine}</span>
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
function rungReward(m: Milestone, it: Item | undefined): string {
  if (it) return `<span class="qs-sw" aria-hidden="true">${swatch(it)}</span>`;
  return `<span class="qs-rw-pair" aria-hidden="true">${coinStack('qs-rw-coin')}${xpBadge('qs-rw-xp')}</span>`;
}
function ladder(s: SaveData, w: WeeklyView): string {
  const streak = s.daily.streak;
  const n = MILESTONES.length;
  const third = 1 / (n * 2);
  const fill = Math.min(1, railPos(streak) / (1 - third));
  const rungs = MILESTONES.map((m) => {
    const state = rungState(s, w.st, m);
    const it = m.item ? item(m.item) : undefined;
    const tier = RUNG_TIER[m.days] ?? 'rare';
    const earned = state === 'done' && (m.auto ? !!(it && s.owned.includes(it.id)) : w.st.paid.includes(`m${m.days}`));
    const status =
      state === 'done'
        ? `<span class="qs-rung-s ok">${icon('check')}${earned ? 'Earned' : 'Passed'}</span>`
        : state === 'ready'
          ? `<button class="btn btn-primary btn-sm qs-claim" data-act="qs-ms:${m.days}">Claim</button>`
          : m.auto && streak >= m.days
            ? `<span class="qs-rung-s">${icon('flame')}Pays on your next claim</span>`
            : `<span class="qs-rung-s tnum">${icon('lock')}${Math.max(0, m.days - streak)} to go</span>`;
    return `<li class="qs-rung tier-${tier} ${state}${ui.just === `m${m.days}` ? ' just' : ''}" style="--tc:${TIER_COL[tier]}">
      <span class="qs-node" aria-hidden="true"><b class="tnum">${m.days}</b><small>days</small></span>
      <span class="qs-rung-card">
        <em class="qs-ribbon">${TIER_NAME[tier]}</em>
        <span class="qs-sw-frame"><i class="qs-rays" aria-hidden="true"></i>${rungReward(m, it)}</span>
        <span class="qs-rung-t"><b class="qs-rung-n">${esc(it ? it.name : `${nb(m.coins)} coins`)}</b><small>${esc(it ? `${m.auto ? 'Exclusive cue' : it.slot === 'felt' ? 'Exclusive cloth' : 'Exclusive cue'}` : `+${m.xp} XP`)}</small>${m.coins ? chips(m.coins, m.xp) : ''}</span>
        ${status}
      </span>
    </li>`;
  }).join('');
  return `<section class="card qs-ladder" aria-label="Streak rewards">
    <header class="qs-sec"><h2>Streak rewards</h2><span class="tnum">${streak ? `${streak} day${streak === 1 ? '' : 's'}` : 'No streak yet'}</span></header>
    <div class="qs-track"><div class="qs-rail" aria-hidden="true"><i style="--p:${fill.toFixed(3)}"></i></div><ol class="qs-rungs">${rungs}</ol></div>
    <p class="muted small qs-note">Claim at least one quest a day. A missed day resets the streak; rewards you have earned stay yours.</p>
  </section>`;
}

// ---------------------------------------------------------------- weekly board
function weekTrack(w: WeeklyView): string {
  const segs = w.goals
    .map(({ g, claimed, ready }, i) => {
      const p = claimed ? 1 : Math.max(0, Math.min(1, g.progress / Math.max(1, g.need)));
      const cls = claimed ? 'claimed' : ready ? 'ready' : '';
      const node =
        i < 2
          ? `<span class="qw-node ${cls}"><b class="tnum">${claimed ? '' : i + 1}</b>${claimed ? icon('check') : ''}</span>`
          : '';
      return `<span class="qw-seg ${cls}"><i style="--p:${p.toFixed(3)}"></i></span>${node}`;
    })
    .join('');
  const bst = w.bonusClaimed ? 'claimed' : w.bonusReady ? 'ready' : '';
  return `<div class="qw-track" role="img" aria-label="${w.claimedN} of 3 weekly goals claimed${w.bonusClaimed ? ', bonus claimed' : ''}">${segs}<span class="qw-medal ${bst}">${medalSvg('qw-medal-svg')}</span></div>`;
}
function weekly(s: SaveData, w: WeeklyView, now: number): string {
  const cards = w.goals
    .map(({ g, i, claimed, ready }) =>
      card({ kind: g.kind, text: weeklyText(g), progress: g.progress, need: g.need, state: claimed ? 'claimed' : ready ? 'ready' : 'open', act: `qs-week:${i}`, coins: QREWARD.goal.coins, xp: QREWARD.goal.xp, tag: 'Weekly', just: ui.just === `w${i}`, weekly: true }),
    )
    .join('');
  const bst = w.bonusClaimed ? 'claimed' : w.bonusReady ? 'ready' : 'open';
  const reset = w.behind ? 'Paused' : `Resets in ${leftText(weekLeft(now))}`;
  return `<section class="card qs-week qs-board${w.bonusClaimed ? ' conquered' : ''}" aria-label="Weekly challenge">
    <header class="qw-head">${weekBanner()}<span class="qw-title"><h2>Weekly challenge</h2><span class="qw-reset tnum" title="Resets Monday 00:00 UTC">${reset}</span></span></header>
    ${w.behind ? `<p class="qs-warn">${icon('info')}Your clock is behind the last weekly reset. Weekly goals resume when it catches up.</p>` : ''}
    ${weekTrack(w)}
    <ul class="qs-list">${cards}</ul>
    <div class="qs-wbonus ${bst}${ui.just === 'wb' ? ' just' : ''}">
      <span class="qw-medal big ${bst}">${medalSvg('qw-medal-svg')}</span>
      <span class="qs-wb-t"><b>${w.bonusClaimed ? 'Week conquered' : 'Bonus milestone'}</b><small>${w.bonusClaimed ? `New goals in ${leftText(weekLeft(now))}` : w.bonusReady ? 'All three goals claimed' : `${w.claimedN} of 3 goals claimed`}</small></span>${chips(QREWARD.bonus.coins, QREWARD.bonus.xp)}
      ${w.bonusReady ? `<button class="btn btn-primary qs-claim" data-act="qs-bonus">Claim bonus</button>` : w.bonusClaimed ? `<span class="qs-stamp" role="img" aria-label="Claimed">${icon('check')}</span>` : ''}
      ${ui.just === 'wb' ? fly() : ''}
    </div>
  </section>`;
}

// ---------------------------------------------------------------- screen
export function questsScreen(app: PluginHost): string {
  const s = app.data;
  const now = Date.now();
  ensureDaily(s, now);
  ensureQuests(s, now);
  const w = weeklyView(s, now);
  const nx = nextClaim(s, now);
  return `<div class="screen quests-screen">${QDEFS}<div class="column">
    ${screenHeader({ title: 'Quests', back: 'nav:home', right: 'wallet', coins: s.coins, walletStatic: true })}
    <div class="qs-grid"><div class="qs-col">${hero(s, w, nx, now)}${today(s, now)}${chestCard(s, now)}</div><div class="qs-col">${ladder(s, w)}${weekly(s, w, now)}</div></div>
  </div></div>`;
}

// ---------------------------------------------------------------- chest reveal
const fmt = (n: number) => n.toLocaleString();
/** the cosmetic card shown in a reveal: rarity ribbon, rays, real swatch, name and an Equip button */
function findCard(it: Item, tier: Tier, equipped: boolean): string {
  return `<div class="qr-find" style="--tc:${TIER_COL[tier]}"><i class="qr-find-rays" aria-hidden="true"></i><span class="qr-find-sw" aria-hidden="true">${swatch(it)}</span>
    <span class="qr-find-t"><em>${TIER_NAME[tier]} ${it.slot === 'cue' ? 'cue' : it.slot === 'felt' ? 'cloth' : it.slot === 'balls' ? 'ball set' : it.slot === 'frame' ? 'card frame' : it.slot === 'emblem' ? 'card emblem' : 'cosmetic'}</em><b>${esc(it.name)}</b><small>Added to your Club</small></span>
    ${equipped ? `<span class="chip open sm">${icon('check')}Equipped</span>` : `<button class="btn btn-secondary btn-sm" data-act="qs-equip:${it.id}">Equip</button>`}</div>`;
}
export function chestReveal(coins: number, xp: number, streak: number, nextLine: string, find?: string | null, equipped = false): string {
  const bonus = DAILY.streakCoins * Math.min(7, streak);
  const it = find ? item(find) : undefined;
  const tier = it ? tierOfItem(it.id) : null;
  const rc = tier ? TIER_COL[tier] : '#ffc45f';
  const rays = Array.from({ length: 9 }, (_, i) => `<i class="qr-coin" style="--x:${(i - 4) * 17}px;--h:${46 + ((i * 37) % 28)}px;--d:${(0.95 + i * 0.07).toFixed(2)}s"></i>`).join('');
  return `<div class="sheet-wrap qs-wrap" data-sheet="qs-chest"><div class="card sheet qs-reveal${it ? ' has-find' : ''}" style="--rc:${rc}" role="dialog" aria-modal="true" aria-label="Daily chest opened">
    <div class="qr-stage" aria-hidden="true"><i class="qr-rays"></i><i class="qr-rays r2"></i>${chestSvg('qr-chest', true)}${rays}<i class="qr-spark a"></i><i class="qr-spark b"></i><i class="qr-spark c"></i></div>
    <h2 class="qr-title">${it && tier ? `A ${TIER_NAME[tier].toLowerCase()} find!` : 'Chest opened!'}</h2>
    <div class="qr-prizes">
      <div class="qr-prize p1">${coinStack('qr-pi')}<b class="tnum" data-count="${coins}">+${fmt(coins)}</b><span>Coins</span></div>
      <div class="qr-prize p2">${xpBadge('qr-pi')}<b class="tnum">+${xp}</b><span>XP</span></div>
    </div>
    ${it && tier ? findCard(it, tier, equipped) : ''}
    <p class="qr-note">${bonus ? `Includes +${bonus} for your ${Math.min(7, streak)}-day streak.` : 'Claim a quest tomorrow to start a streak: every day adds to the chest.'}</p>
    <p class="qr-next">${icon('flame')}<span>${esc(nextLine)}</span></p>
    <button class="btn btn-primary" data-act="close-sheet">Collect</button>
  </div></div>`;
}
/** a smaller reveal for a streak-ladder cosmetic */
function rewardSheet(it: Item, tier: Tier, headline: string, coins: number, xp: number, equipped = false): string {
  return `<div class="sheet-wrap qs-wrap" data-sheet="qs-reward"><div class="card sheet qs-reveal has-find rung" style="--rc:${TIER_COL[tier]}" role="dialog" aria-modal="true" aria-label="${esc(headline)}">
    <div class="qr-stage short" aria-hidden="true"><i class="qr-rays"></i><i class="qr-rays r2"></i><span class="qr-big-sw">${swatch(it)}</span><i class="qr-spark a"></i><i class="qr-spark b"></i><i class="qr-spark c"></i></div>
    <h2 class="qr-title">${esc(headline)}</h2>
    ${coins || xp ? `<div class="qr-prizes">${coins ? `<div class="qr-prize p1">${coinStack('qr-pi')}<b class="tnum">+${fmt(coins)}</b><span>Coins</span></div>` : ''}${xp ? `<div class="qr-prize p2">${xpBadge('qr-pi')}<b class="tnum">+${xp}</b><span>XP</span></div>` : ''}</div>` : ''}
    ${findCard(it, tier, equipped)}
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
/** put a reveal sheet on top of the freshly rendered screen */
function showSheet(app: PluginHost, html: string): void {
  app.root.querySelector('.sheet-wrap')?.remove();
  app.root.insertAdjacentHTML('beforeend', html);
  (app.root.querySelector('.qs-reveal .btn-primary') as HTMLElement | null)?.focus({ preventScroll: true });
  try {
    paintBallSwatches(app.root);
  } catch {
    /* swatches paint on the next render */
  }
}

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
  if (!ok(app, r) || !r.ok) return;
  const it = r.item ? item(r.item) : undefined;
  paid(app, `m${Number(days)}`, `${days}-day streak reward · +${r.coins} coins · +${r.xp} XP${it ? ` · ${it.name}` : ''}`, true);
  if (it) showSheet(app, rewardSheet(it, RUNG_TIER[Number(days)] ?? tierOfItem(it.id), `${days}-day streak!`, r.coins, r.xp));
});
registerAction('qs-equip', (app, [id]) => {
  const it = item(id);
  if (!it || !app.data.owned.includes(id)) return;
  app.data.equipped[it.slot] = id;
  app.persist();
  app.toast(`${it.name} equipped.`);
  app.root.querySelectorAll(`[data-act="qs-equip:${id}"]`).forEach((b) => (b.outerHTML = `<span class="chip open sm">${icon('check')}Equipped</span>`));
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
  showSheet(app, chestReveal(r.coins, r.xp, s.daily.streak, next, r.item));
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
