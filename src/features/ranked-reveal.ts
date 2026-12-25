/**
 * Ranked reveal sheets: the placement reveal (the payoff of five racks) and the rank-up / division-up
 * reveal on Results. Both are short (under two seconds), skippable (tap the crest or press Skip), and
 * fully shown at once under reduced motion. Rewards appear as real swatches. The Continue button
 * lives in its own row, so it can never cover the reward text.
 * Placement stays hidden everywhere else; the numbers appear first on the placement sheet.
 */
import { registerAction, type PluginHost } from '../ui/plugins';
import type { SaveData, ResultSummary } from '../game/save';
import { RANKS, rankInfo, rankOrder, rankById, cushionOf, type Rank } from '../game/rating';
import { RANK_SETS } from '../game/chapters-v20-ranked';
import { burst, countUp, flyIn, fillPips } from './ranked-fx';
import { sfx } from '../audio/engine';
import { item } from '../game/data';
import { stepsDue, collectSteps, type V12Claim } from '../game/v12';
import { esc } from '../ui/screens';
import { icon } from '../ui/icons';
import { rankEmblem } from './rank-emblem';
import { rewardThumb, paintRankBalls } from './ranked-art';
import { levelUpSheet, levelUpPending } from './levelup';
import { dismissSheet } from '../ui/fx';
import { revealSettlesIn } from './celebrate';
import { haptic, HAPTIC } from '../ui/haptics';
import './reward-stage.css';
import { REVEAL_KEY, TOAST_KEY, revealPending, rankedUnlocked } from './ranked-state';

/** set by ranked.ts: the results card markup (so closing the reveal can refresh it without a circular import) */
export const revealHooks: { result: (s: SaveData, r: ResultSummary) => string; decorate: (app: PluginHost, r: ResultSummary) => void } = { result: () => '', decorate: () => {} };

const rc = (r: Rank): string => `--rc:${r.color};--ra:${r.accent}`;
const pipsOf = (i: ReturnType<typeof rankInfo>): number | undefined => (i.div === 0 ? undefined : 4 - i.div);

function row(id: string | null, name: string, sub: string): string {
  return `<li class="rk-rv-it"><span class="rk-rv-pv">${rewardThumb(id, 'rail')}</span><span><b>${esc(name)}</b><small>${esc(sub)}</small></span></li>`;
}
const coinRow = (coins: number, xp: number, sub: string): string => `<li class="rk-rv-it"><span class="rk-rv-pv"><span class="rk-pv coin s-rail"><span class="rk-pv-coin"><i class="coin" aria-hidden="true"></i></span></span></span><span><b class="tnum">${coins} coins · ${xp} XP</b><small>${esc(sub)}</small></span></li>`;

/** two jagged crack lines over the old crest (they light up as it gives way) */
const CRACK = `<svg class="rk-crack" viewBox="0 0 64 64" aria-hidden="true"><path class="c1" d="M33 6 L29 19 L35 26 L28 37 L33 45"/><path class="c2" d="M35 26 L45 31 L50 40 M28 37 L18 41 L14 50 M33 45 L31 58"/></svg>`;

/**
 * The rank crest, its old (or mystery) double, the light show and the sparks. V27 takeover (META-07): on a
 * promotion the old crest is drawn as two clipped halves that crack and fly apart while the new one slams in;
 * on the placement reveal the mystery crest shakes through the drumroll. A light sweep crosses the new crest.
 */
function stage(from: string | null, to: string, size: number, pips: number | undefined, fromPips?: number): string {
  const sparks = [1, 2, 3, 4, 5, 6].map((n) => `<i class="rk-spark s${n}"></i>`).join('');
  const old = from === null ? rankEmblem('?', size, { label: '' }) : rankEmblem(from, size, { label: '', pips: fromPips });
  const q = from === null ? old : `<span class="rk-shard l">${old}</span><span class="rk-shard r">${old}</span>${CRACK}`;
  return `<div class="rk-stage">
      <span class="rk-rays" aria-hidden="true"></span><span class="rk-ring a" aria-hidden="true"></span><span class="rk-ring b" aria-hidden="true"></span>
      <span class="rk-emb q" aria-hidden="true">${q}</span>
      <span class="rk-emb real">${rankEmblem(to, size, { shine: true, pips })}</span><span class="rk-sweep" aria-hidden="true"><i></i></span>${sparks}
    </div>`;
}

/** the takeover glow behind the sheet, in the new rank's colour (a flash on impact, then a soft pool) */
const takeover = (r: Rank): string => `<span class="rk-tko" style="${rc(r)}" aria-hidden="true"></span>`;

/** the start of the placement count-up (just under the first rank) */
export const ROLL_FROM = Math.max(0, RANKS[0].min - 50);

/** the five-rank ladder under the placement rating: each pip lights as the count passes that rank */
export function ladderPips(rating: number): string {
  const at = rankInfo(rating).rank.id;
  return `<span class="rk-lad" aria-hidden="true">${RANKS.map((r) => `<i class="${r.min <= rating ? 'on' : ''}${r.id === at ? ' me' : ''}" style="--pc:${r.color}" data-min="${r.min}"></i>`).join('')}</span>`;
}

/** when (ms after the count starts) an ease-out-cubic count from `from` to `to` over `ms` passes `v` */
export function passAt(from: number, to: number, v: number, ms: number): number {
  if (to <= from) return 0;
  const f = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return Math.round((1 - Math.cbrt(1 - f)) * ms);
}

// ---------------------------------------------------------------- the placement reveal
/** reward rows for every rank up to and including the placed one */
function revealRewards(rating: number): string {
  const lines: string[] = [];
  for (const r of RANKS) {
    if (r.min > rating) continue;
    for (const id of r.rewards) {
      if (id.startsWith('trophy-')) {
        lines.push(row(id, 'Club display trophy', r.name));
        continue;
      }
      const it = item(id);
      if (it) lines.push(row(it.id, it.name, r.name));
    }
  }
  return lines.join('');
}

/** the coins, XP and cosmetics the saved peak has earned on the ladder, paid when the reveal is collected */
function revealSteps(s: SaveData): string {
  const due = stepsDue(s);
  if (!due.length) return '';
  const coins = due.reduce((a, x) => a + x.coins, 0);
  const xp = due.reduce((a, x) => a + x.xp, 0);
  const items = due.flatMap((x) => x.items.map((id) => ({ id, from: x.label })));
  return `${coinRow(coins, xp, `Ladder steps up to ${rankInfo(s.ranked.rating).label}`)}${items.map((x) => (item(x.id) ? row(x.id, item(x.id)!.name, x.from) : '')).join('')}`;
}

/** the reveal sheet for a finished placement (hidden numbers appear here, and only here, first) */
export function revealSheet(s: SaveData, still: boolean): string {
  const rating = s.ranked.rating;
  const i = rankInfo(rating);
  const label = `Placement complete: ${i.label}, rating ${rating}`;
  const due = stepsDue(s).length;
  return `<div class="sheet-wrap rk-rev-wrap${still ? ' still' : ''}" data-sheet="rk-reveal">${takeover(i.rank)}<div class="card sheet rk-rev tk rk-pl${still ? ' still' : ''}" role="dialog" aria-modal="true" aria-label="${esc(label)}" style="${rc(i.rank)}">
    ${still ? '' : `<button class="rk-skip" data-act="rk-skip" aria-label="Skip the animation">Skip</button>`}
    <div class="rk-rv-hero" data-act="rk-skip">
      <span class="kicker rk-rv-k">Placement complete</span>
      ${stage(null, i.rank.id, 148, pipsOf(i))}
      <h2 class="rk-rv-name">${esc(i.rank.name)}${i.divName ? ` <span>${i.divName}</span>` : ''}</h2>
      <p class="rk-rv-tag">${esc(i.rank.tag)}</p>
      <p class="rk-rv-rating rk-roll"><b class="tnum rk-rv-num" data-from="${ROLL_FROM}">${rating}</b> rating</p>
      ${ladderPips(rating)}
    </div>
    <div class="rk-rv-body">
      <span class="kicker rk-rv-h">Unlocked for you</span>
      <ul class="rk-rv-list">${revealRewards(rating)}${revealSteps(s)}</ul>
      <p class="muted small rk-rv-note">Your rank comes from five racks against opponents matched to you. From here, every rack moves it.</p>
    </div>
    <button class="btn btn-primary rk-rv-go" data-act="rk-reveal-close">${due ? 'Collect and continue' : 'Continue'}</button>
  </div></div>`;
}

/** show the reveal once (until it is dismissed); other sheets wait their turn */
export function showReveal(app: PluginHost, force = false): boolean {
  const s = app.data;
  if (!revealPending(s) || !rankedUnlocked(s)) return false;
  if (app.root.querySelector(':scope > .sheet-wrap:not(.closing)')) return false;
  // V26: on Results the director (sheet-queue.ts) opens it once the Results reveal has settled
  if (!force && app.screen === 'results' && revealSettlesIn(s.lastResult?.id ?? '') > 0) return false;
  app.root.insertAdjacentHTML('beforeend', revealSheet(s, app.reducedMotion()));
  paintRankBalls(app.root);
  sfx.placement();
  if (!app.reducedMotion()) animateSheet(app.root.querySelector('[data-sheet="rk-reveal"]'), null);
  (app.root.querySelector('[data-sheet="rk-reveal"] .rk-rv-go') as HTMLElement | null)?.focus({ preventScroll: true });
  return true;
}

registerAction('rk-reveal', (app) => {
  showReveal(app, true);
});
/** jump to the finished picture: the animation is skipped, nothing else changes */
registerAction('rk-skip', (app) => {
  const card = app.root.querySelector('.rk-rev');
  card?.classList.add('still');
  card?.closest('.rk-rev-wrap')?.classList.add('still');
  // the end state at once: every reached ladder pip lit (the counter stops itself on .still)
  card?.querySelectorAll<HTMLElement>('.rk-lad i[data-on]').forEach((p) => p.classList.add('on'));
  app.root.querySelector('.rk-skip')?.remove();
});
registerAction('rk-reveal-close', (app) => {
  const s = app.data;
  // the ladder steps the placing rack's peak earned are paid here, once, when the rank becomes visible
  const paid: V12Claim | null = stepsDue(s).length ? collectSteps(s) : null;
  if (s.ranked.placedId) s.ext[REVEAL_KEY] = s.ranked.placedId;
  app.persist();
  dismissSheet(app.root.querySelector('[data-sheet="rk-reveal"]'));
  if (paid && paid.levelUp && (paid.levelUp.levels.length || paid.levelUp.stars) && app.screen !== 'results') {
    app.root.insertAdjacentHTML('beforeend', levelUpSheet({ levelUp: paid.levelUp } as ResultSummary, s.xp));
  }
  const r = s.lastResult;
  const card = app.root.querySelector('.rk-res');
  if (app.screen === 'results' && r && card) {
    app.root.querySelector('.rk-sres')?.remove();
    card.outerHTML = revealHooks.result(s, r);
    app.root.querySelector('.rk-hero-crest')?.remove();
    revealHooks.decorate(app, r);
  } else app.render();
  // anything held back behind the reveal (a level-up) opens through the director when this sheet has gone
});

// ---------------------------------------------------------------- the rank-up / division-up reveal
/** three division pips (III to I), `n` lit; `live` pips light one at a time when the sheet opens */
const pipRow = (n: number): string => `<span class="rk-div rk-pips-live" aria-hidden="true">${[1, 2, 3].map((i) => `<i${i <= n ? ' class="on"' : ''}></i>`).join('')}</span>`;

/** "Shark set 2 of 4" with the four pieces, owned ones lit (shown on a promotion) */
function setLine(owned: readonly string[], rank: Rank): string {
  const set = RANK_SETS[rank.id];
  const got = set.items.filter((id) => owned.includes(id)).length;
  return `<li class="rk-rv-set"><span class="rk-set-pcs">${set.items.map((id) => `<i class="${owned.includes(id) ? 'on' : ''}">${rewardThumb(id, 'mini')}</i>`).join('')}</span><span><b>${esc(set.name)}</b><small class="tnum">${got} of ${set.items.length} pieces</small></span></li>`;
}

/** the sheet for a promotion made by a result (rank or division), with what it paid */
export function promoSheet(r: ResultSummary, still: boolean, owned: readonly string[] = []): string {
  const k = r.ranked;
  if (!k) return '';
  const a = rankInfo(k.after);
  const b = rankInfo(k.before);
  const rankUp = a.index > b.index;
  const title = rankUp ? 'Rank up' : 'Division up';
  const steps = k.v12?.steps ?? [];
  const coins = steps.reduce((x, p) => x + p.coins, 0);
  const xp = steps.reduce((x, p) => x + p.xp, 0);
  const rows: string[] = [];
  if (coins || xp) rows.push(coinRow(coins, xp, steps.map((p) => p.label).join(' · ')));
  for (const p of steps) for (const id of p.items) if (item(id)) rows.push(row(id, item(id)!.name, p.label));
  for (const id of k.promoted) {
    for (const rid of rankById(id).rewards) {
      if (rid.startsWith('trophy-')) rows.push(row(rid, 'Club display trophy', rankById(id).name));
      else if (item(rid)) rows.push(row(rid, item(rid)!.name, rankById(id).name));
    }
  }
  const shield = k.v12?.shield === 'gained' ? `<li class="rk-rv-it"><span class="rk-rv-pv"><span class="rk-pv coin s-rail"><span class="rk-pv-coin">${icon('shield')}</span></span></span><span><b>Promotion shield</b><small>Your next loss stops at this floor</small></span></li>` : '';
  const set = owned.length && steps.some((p) => p.items.some((id) => RANK_SETS[a.rank.id].items.includes(id))) ? setLine(owned, a.rank) : '';
  const label = `${title}: ${a.label}, rating ${k.after}`;
  const gain = Math.max(0, k.after - k.before);
  return `<div class="sheet-wrap rk-rev-wrap rk-promo${still ? ' still' : ''}" data-sheet="rk-promo">${takeover(a.rank)}<div class="card sheet rk-rev tk ${rankUp ? 'rk-up' : 'rk-dup'}${still ? ' still' : ''}" role="dialog" aria-modal="true" aria-label="${esc(label)}" style="${rc(a.rank)}">
    ${still ? '' : `<button class="rk-skip" data-act="rk-skip" aria-label="Skip the animation">Skip</button>`}
    <div class="rk-rv-hero" data-act="rk-skip">
      <span class="kicker rk-rv-k">${title}</span>
      ${stage(b.rank.id, a.rank.id, rankUp ? 148 : 112, pipsOf(a), pipsOf(b))}
      <h2 class="rk-rv-name">${esc(a.rank.name)}${a.divName ? ` <span>${a.divName}</span>` : ''}</h2>
      ${a.div === 0 ? '' : pipRow(4 - a.div)}
      <p class="rk-pr-from"><span>${esc(b.label)}</span>${icon('right')}<b>${esc(a.label)}</b></p>
      <p class="rk-rv-rating"><b class="tnum rk-rv-num" data-from="${k.before}">${k.after}</b> rating <span class="up tnum">+${gain}</span></p>
    </div>
    <div class="rk-rv-body">
      <span class="kicker rk-rv-h">${rows.length || shield ? 'Paid for this step' : 'Keep climbing'}</span>
      <ul class="rk-rv-list">${rows.join('')}${set}${shield}${rows.length || shield ? '' : `<li class="rk-rv-it plain"><span>${esc(a.rank.tag)}. Every rack from here moves your rating.</span></li>`}</ul>
    </div>
    <button class="btn btn-primary rk-rv-go" data-act="rk-promo-close">Continue</button>
  </div></div>`;
}

/**
 * V20 demotion: a short, kind card for a result that drops a rank. No red, no "demoted": it says what stays (every
 * reward, set piece and the peak), how far it is back up, and what softens the next loss (cushion, shield).
 */
export function demoteSheet(s: SaveData, r: ResultSummary, still: boolean): string {
  const k = r.ranked;
  if (!k) return '';
  const a = rankInfo(k.after);
  const b = rankInfo(k.before);
  const back = Math.max(1, b.rank.min - k.after);
  const c = cushionOf(s.ranked.games, s.ranked.history.map((h) => h.r));
  const help: string[] = [];
  if (c.mult < 1) help.push(`${icon('shield')}<span><b>Comeback cushion:</b> your next loss costs ${Math.round(c.mult * 100)}% of a normal loss.</span>`);
  if (s.v12?.shield) help.push(`${icon('shield')}<span><b>Shield ready:</b> your next loss stops at this division's floor.</span>`);
  if (s.ranked.lossStreak >= 1) help.push(`${icon('target')}<span><b>Easier pairing:</b> lose again and your next opponent eases off a little.</span>`);
  help.push(`${icon('star')}<span><b>Nothing is taken back:</b> ladder rewards, set pieces and your peak (${esc(rankInfo(s.ranked.peak).label)}) stay yours.</span>`);
  return `<div class="sheet-wrap rk-rev-wrap rk-demote" data-sheet="rk-demote"><div class="card sheet rk-dm${still ? ' still' : ''}" role="dialog" aria-modal="true" aria-label="${esc(`New rank: ${a.label}, rating ${k.after}`)}" style="${rc(a.rank)};--rb:${b.rank.color}">
    <span class="kicker rk-dm-k">New rank</span>
    <div class="rk-dm-stage" aria-hidden="true"><span class="rk-dm-old">${rankEmblem(b.rank.id, 72, { label: '', pips: pipsOf(b) })}</span><span class="rk-dm-arrow">${icon('right')}</span><span class="rk-dm-new">${rankEmblem(a.rank.id, 88, { label: '', pips: pipsOf(a), shine: true })}</span></div>
    <h2 class="rk-dm-name">${esc(a.label)}</h2>
    <p class="rk-dm-back tnum"><b>${back}</b> rating back to ${esc(b.rank.name)}${b.div ? ' III' : ''}</p>
    <ul class="rk-dm-help">${help.map((h) => `<li>${h}</li>`).join('')}</ul>
    <button class="btn btn-primary rk-rv-go" data-act="rk-demote-close">Got it</button>
  </div></div>`;
}

/**
 * The motion on an opened promotion or reveal sheet (CSS runs the choreography; this adds the canvas burst at the
 * impact, the counters, the pips and the reward fly-in, timed to the same beats).
 * Rank-up: old crest cracks (0.2 s), shatters (0.46 s), the new crest slams in (impact 0.62 s), the name stamps (0.8 s).
 * Placement: the rating rolls up with the ladder pips through the drumroll, then the rank lands (impact 0.98 s).
 */
function animateSheet(sheet: Element | null, before: number | null): void {
  const card = sheet?.querySelector<HTMLElement>('.rk-rev');
  if (!card || card.classList.contains('still')) return;
  const place = card.classList.contains('rk-pl');
  const impact = place ? 980 : 620;
  const st = card.querySelector<HTMLElement>('.rk-stage');
  const cs = getComputedStyle(card);
  const col = [cs.getPropertyValue('--rc').trim() || '#ffd36b', cs.getPropertyValue('--ra').trim() || '#fff', '#ffd36b', '#fff6e0'];
  const up = !card.classList.contains('rk-dup');
  if (st) burst(st, col, { delay: impact - 20, n: up ? 56 : 30, power: up ? 1 : 0.7 });
  window.setTimeout(() => card.isConnected && !card.classList.contains('still') && haptic(HAPTIC.reveal), impact);
  const num = card.querySelector<HTMLElement>('.rk-rv-num');
  const to = num ? Number(num.textContent) : NaN;
  if (place && num && Number.isFinite(to)) {
    // the drumroll: the rating rolls up while each ladder pip it passes lights with a tick
    const from = Number(num.dataset.from) || 0;
    const ms = 840;
    const lag = 60;
    countUp(num, from, to, ms, lag);
    card.querySelectorAll<HTMLElement>('.rk-lad i.on').forEach((p) => {
      p.classList.remove('on');
      p.dataset.on = '1';
      window.setTimeout(() => {
        if (!p.isConnected) return;
        p.classList.add('on');
        if (!card.classList.contains('still')) haptic(HAPTIC.tick);
      }, lag + passAt(from, to, Number(p.dataset.min), ms));
    });
  } else if (num && before !== null && Number.isFinite(to)) countUp(num, before, to, 600, 900);
  fillPips(card, place ? 1150 : 900);
  const rows = [...card.querySelectorAll<HTMLElement>('.rk-rv-it, .rk-rv-set')];
  if (st && rows.length) {
    card.classList.add('fx');
    flyIn(rows, st, place ? 1380 : 1150, 110);
  }
  // the Skip control has nothing left to skip once the show is over
  window.setTimeout(() => card.querySelector('.rk-skip')?.remove(), 1400 + rows.length * 110 + 700);
}

/** a result that moved up a division or rank, or down a whole rank (the two results that open a sheet) */
const moved = (k: NonNullable<ResultSummary['ranked']>): 'up' | 'down' | '' => (rankOrder(k.after) > rankOrder(k.before) ? 'up' : rankInfo(k.after).index < rankInfo(k.before).index ? 'down' : '');

/** show the promotion (or the V20 rank-drop) sheet once per result */
export function showPromo(app: PluginHost): boolean {
  const s = app.data;
  const r = s.lastResult;
  const k = r?.ranked;
  if (!r || !k || !k.rated || k.placement || s.ext[TOAST_KEY] === r.id) return false;
  const m = moved(k);
  if (!m) return false;
  // a level-up held behind the Results reveal goes first; the sheet queue offers this again when it closes
  if (revealPending(s) || app.root.querySelector(':scope > .sheet-wrap:not(.closing)') || levelUpPending(r.id)) return false;
  s.ext[TOAST_KEY] = r.id;
  app.persist();
  const still = app.reducedMotion();
  app.root.insertAdjacentHTML('beforeend', m === 'up' ? promoSheet(r, still, s.owned) : demoteSheet(s, r, still));
  paintRankBalls(app.root);
  if (m === 'up') sfx.rankUp(rankInfo(k.after).index > rankInfo(k.before).index);
  const sheet = app.root.querySelector(m === 'up' ? '[data-sheet="rk-promo"]' : '[data-sheet="rk-demote"]');
  (sheet?.querySelector('.rk-rv-go') as HTMLElement | null)?.focus({ preventScroll: true });
  if (m === 'up' && !still) animateSheet(sheet, k.before);
  return true;
}
registerAction('rk-promo-close', (app) => {
  dismissSheet(app.root.querySelector('[data-sheet="rk-promo"]'));
});
registerAction('rk-demote-close', (app) => {
  dismissSheet(app.root.querySelector('[data-sheet="rk-demote"]'));
});

/** a rated result that moved a division or rank and has not shown its sheet (the director opens it, last) */
export function promoOwed(s: SaveData, r: ResultSummary): boolean {
  const k = r.ranked;
  return !!k && k.rated && !k.placement && s.ext[TOAST_KEY] !== r.id && !!moved(k);
}
