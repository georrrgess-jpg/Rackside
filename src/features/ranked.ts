/**
 * Ranked Rivals: a separate offline 8-ball ladder against calibrated, fixed-skill cast members.
 *
 * - Unlocks after the first finished eligible rack.
 * - Five placement racks against opponents matched to the provisional rating (50% odds). The rating,
 *   opponent ratings, odds and deltas stay hidden through placement; the rank is revealed after the
 *   fifth rack, once, on a reveal sheet (shown-state: s.ext['rk-reveal'] = the placing rack's id).
 * - Five ranks (Chalk, Hustler, Shark, Phantom, Legend), three divisions each except Legend.
 * - The step size is dynamic (game/rating.ts kFactor). Rating floor 450.
 * - V18: rank floors (a held rank is safe), a comeback cushion on losing runs, and a "Rough patch" card after three losses.
 * - The next pairing is committed to the save before play (id, opponent, seed, breaker, starting
 *   rating), so a reload never rerolls it. Leaving before the first shot costs nothing.
 * - Settlement lives in game/economy (settleRanked) under the rack's result id: no double credit.
 */
import { registerScreen, registerAction, registerSlot, registerHook, type PluginHost } from '../ui/plugins';
import type { SaveData, ResultSummary, RankedPending } from '../game/save';
import { newRanked } from '../game/save';
import { RATING, RANKS, MILESTONES, rankInfo, rankById, rankOrder, rankFloor, expected, difficultyLabel, stakes, kFactor, type Rank, type RankInfo } from '../game/rating';
import { pickOpponent, profile, PROFILES, RANKED_CLOCK, RANKED_CLOCK_WARN } from '../game/ranked';
import { rival, item } from '../game/data';
import { art } from '../art';
import { icon } from '../ui/icons';
import { esc, screenHeader, modeTile, bottomNav } from '../ui/screens';
import { rankEmblem } from './rank-emblem';
import { seasonBanner, trackCard, ladderV12, seasonResult, rollSeason, focusRail, cacheCard } from './ranked-v12';
import { countUp, burst } from './ranked-fx';
import { spark, rewardThumb, paintRankBalls } from './ranked-art';
import { rankedUnlocked, revealPending, ranksHidden, REVEAL_KEY } from './ranked-state';
import { showReveal, revealSheet, promoSheet, revealHooks } from './ranked-reveal';
import { seasonView, shieldedLoss, claimableCount, winStreak, ladderRows, seasonHonours, cachePreview } from '../game/v12';
import { lockedHero, lockedPreview, toGo } from './v22-kit';
import './ranked.css';
import './ranked-v23.css';
import './ranked-arena';

export { rankEmblem, rankInfo };

export const RANKED_RULES = 'Standard 8-ball: call the 8, ball in hand on fouls, early 8 loses. 45 second shot clock, Short guide at most, Arena table';

export { rankedUnlocked, revealPending, ranksHidden, revealSheet, showReveal };

/** the committed pairing, or null when it cannot be used (lost profile, unreadable data) */
export function pendingOk(p: RankedPending | null): p is RankedPending {
  return !!p && !!profile(p.profileId) && typeof p.seed === 'number' && (p.breaker === 0 || p.breaker === 1);
}

/** commit the next pairing to the save (stable across reloads until the rack is rated) */
export function ensurePending(s: SaveData, now = Date.now()): RankedPending {
  const rk = s.ranked;
  if (pendingOk(rk.pending)) return rk.pending;
  const seed = (now ^ Math.imul(rk.games + 1, 0x9e3779b1) ^ (rk.history.length << 20)) >>> 0;
  const pick = pickOpponent(rk.rating, rk.games, rk.recent, seed, rk.lossStreak, winStreak(rk.history));
  const p: RankedPending = {
    matchId: `rk${rk.games.toString(36)}${seed.toString(36)}`,
    profileId: pick.profile.id,
    oppRating: pick.profile.rating,
    expected: pick.expected,
    label: pick.label,
    seed,
    breaker: (rk.games % 2) as 0 | 1,
    startRating: rk.rating,
    placement: rk.placement < RATING.placementRacks,
    rules: 'ranked-1',
    createdAt: now,
  };
  rk.pending = p;
  return p;
}

function nextMilestone(steps: number): { steps: number; item: string } | null {
  return MILESTONES.find((m) => m.steps > steps) ?? null;
}

function rewardNames(r: Rank): string[] {
  return r.rewards.map((x) => (x.startsWith('trophy-') ? 'Club display trophy' : item(x)?.name ?? x));
}

function rc(r: Rank): string {
  return `--rc:${r.color};--ra:${r.accent}`;
}
const HIDDEN_RC = '--rc:#9d8cc4;--ra:#e6dcff';

/** W/L pips for the placement racks played so far */
function placementPips(s: SaveData): string {
  const rk = s.ranked;
  const done = rk.history.slice(-Math.min(rk.placement, RATING.placementRacks));
  const wins = done.filter((h) => h.r === 'W').length;
  const dots = Array.from({ length: RATING.placementRacks }, (_, i) => {
    const h = done[i];
    return `<i class="pd${h ? (h.r === 'W' ? ' w' : ' l') : i === done.length ? ' now' : ''}">${h ? (h.r === 'W' ? 'W' : 'L') : i + 1}</i>`;
  }).join('');
  return `<span class="rk-dots" role="img" aria-label="Placement: ${done.length} of ${RATING.placementRacks} racks played, ${wins} won">${dots}</span>`;
}

/** three division pips, III to I; `n` of them lit */
function divPips(n: number, cls = ''): string {
  return `<span class="rk-div ${cls}" aria-hidden="true">${[1, 2, 3].map((i) => `<i${i <= n ? ' class="on"' : ''}></i>`).join('')}</span>`;
}

function formChips(s: SaveData): string {
  const h = s.ranked.history.slice(-5);
  if (!h.length) return '';
  return `<span class="rk-form" role="img" aria-label="Last ${h.length} results: ${h.map((x) => (x.r === 'W' ? 'win' : 'loss')).join(', ')}">${h.map((x) => `<i class="r-${x.r}">${x.r === 'W' ? 'W' : 'L'}</i>`).join('')}</span>`;
}

/** the current run: "W3" for three wins in a row, "L2" for two losses */
function runOf(s: SaveData): { n: number; win: boolean } {
  const h = s.ranked.history;
  let n = 0;
  const win = h.length ? h[h.length - 1].r === 'W' : false;
  for (let i = h.length - 1; i >= 0 && (h[i].r === 'W') === win; i--) n++;
  return { n, win };
}

// ---------------------------------------------------------------- rank card
/** V23: the crest on a lit pedestal: a spotlight beam, turning rays, the crest and a rank-coloured pedestal */
function stage(emblem: string): string {
  return `<div class="rk-h23-stage"><span class="rk-h23-beam" aria-hidden="true"></span><span class="rk-h23-ped" aria-hidden="true"><i></i></span><span class="rk-emb rk-hero-emb"><span class="rk-hero-rays" aria-hidden="true"></span><span class="rk-halo" aria-hidden="true"></span>${emblem}</span></div>`;
}

function hiddenRankCard(s: SaveData): string {
  const rk = s.ranked;
  const ready = revealPending(s);
  const n = Math.min(rk.placement, RATING.placementRacks);
  const note = ready
    ? 'Five racks played. Your rank is ready.'
    : n === 0
      ? `Five racks decide your starting rank. Your rating stays hidden until then.`
      : `${n} of ${RATING.placementRacks} racks played, each against an opponent matched to even odds. Your rank, rating and rewards are revealed after rack ${RATING.placementRacks}.`;
  return `<section class="card rk-rank rk-hero rk-h23 hid" style="${HIDDEN_RC}" aria-label="Your rank: hidden">
    ${stage(rankEmblem('?', 132, { label: '' }))}
    <div class="rk-rank-txt"><span class="kicker">${ready ? 'Placement complete' : 'Placement'}</span><b class="rk-rank-name">${ready ? 'Rank ready' : 'Unranked'}</b>${placementPips(s)}</div>
    <p class="rk-note">${note}</p>
    ${ready ? `<button class="btn btn-primary rk-reveal-btn" data-act="rk-reveal">${icon('star')}Reveal my rank</button>` : ''}
  </section>`;
}

/** the division meter: three segments (III, II, I) that fill in turn, and the next rank's crest at the end */
function meter(i: RankInfo, floor = false): string {
  if (i.div === 0 || !i.next) return '';
  const nr = RANKS[i.index + 1];
  const segs = ([3, 2, 1] as const)
    .map((d) => {
      const full = i.div < d;
      const cur = i.div === d;
      const p = full ? 1 : cur ? i.pct / 100 : 0;
      return `<span class="rk-seg${full ? ' full' : cur ? ' cur' : ''}"><i style="--p:${p.toFixed(3)}"></i><b>${d === 3 ? 'III' : d === 2 ? 'II' : 'I'}</b></span>`;
    })
    .join('');
  return `<div class="rk-meter" role="progressbar" aria-label="Progress to ${esc(i.next.label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(i.pct)}">${floor ? `<span class="rk-floor-tick" aria-hidden="true">${icon('lock')}</span>` : ''}${segs}<span class="rk-seg-end" style="${rc(nr)}" aria-hidden="true">${rankEmblem(nr.id, 34, { locked: true, label: '' })}</span></div>`;
}

/** the rating trend over the last racks, with the net change */
function trend(s: SaveData, wide = false): string {
  const h = s.ranked.history.slice(-12);
  if (h.length < 2) return '';
  const vals = [h[0].before, ...h.map((x) => x.after)];
  const net = vals[vals.length - 1] - vals[0];
  return `<span class="rk-trend${wide ? ' wide' : ''} ${net >= 0 ? 'up' : 'down'}" role="img" aria-label="Rating over your last ${h.length} racks, ${net >= 0 ? 'up' : 'down'} ${Math.abs(net)}">${wide ? `<em class="rk-trend-l">Rating, last ${h.length}</em>` : ''}${spark(vals, 120, 34)}<small class="tnum">${net >= 0 ? '+' : '−'}${Math.abs(net)}</small></span>`;
}

/** V20: the next ladder reward on the hero card (the next unpaid step above the peak), or the season cache at the top */
function nextReward(s: SaveData): string {
  const nx = ladderRows(s).find((x) => x.next);
  if (nx) {
    const st = nx.step;
    const pcs = st.items.map((id) => `<i>${rewardThumb(id, 'mini')}</i>`).join('');
    return `<button class="rk-next" data-act="rk-track" aria-label="Next reward at ${esc(st.label)}: ${st.coins} coins, ${st.xp} XP${st.items.length ? ` and ${st.items.length} cosmetic${st.items.length === 1 ? '' : 's'}` : ''}. Open the rewards track">
      <span class="rk-next-t"><span class="rk-next-k">Next reward · ${esc(st.label)}</span><span class="rk-next-m tnum"><i class="coin sm" aria-hidden="true"></i>${st.coins}<small>${st.xp} XP</small></span></span>
      <span class="rk-next-pcs">${pcs}</span><span class="rk-next-go" aria-hidden="true">${icon('right')}</span></button>`;
  }
  const p = cachePreview(s);
  return `<button class="rk-next" data-act="rk-track" aria-label="Every ladder reward earned. Season Cache so far${p.view ? `: ${p.view.coins} coins` : ''}. Open the rewards track"><span class="rk-next-t"><span class="rk-next-k">Ladder complete · Season Cache so far</span><span class="rk-next-m tnum">${p.view ? `<i class="coin sm" aria-hidden="true"></i>${p.view.coins}<small>${p.view.xp} XP</small>${p.need ? `<em>${p.racks}/5 racks</em>` : ''}` : 'Opens at month end'}</span></span><span class="rk-next-go" aria-hidden="true">${icon('right')}</span></button>`;
}

function rankCard(s: SaveData): string {
  if (ranksHidden(s)) return hiddenRankCard(s);
  const rk = s.ranked;
  const i = rankInfo(rk.rating);
  const peak = rankInfo(rk.peak);
  const top = i.div === 0;
  // V18: the floor sits at the start of the rank you hold, so the lock tick marks the left end of the meter
  const fl = rankFloor(rk.tiers);
  const floorOn = fl > 0 && rankInfo(fl).index === i.index;
  const body = top
    ? `<p class="rk-note tnum">Top rank. ${esc(i.rank.tag)}.</p>${floorLine(fl)}`
    : `${meter(i, floorOn)}
       <p class="rk-note rk-tonext tnum"><b>${i.toNext}</b> to ${esc(i.next!.label)}${i.next!.isRank ? ' <em class="rk-up-tag">Rank up</em>' : ''}</p>${floorOn ? floorLine(fl) : ''}`;
  return `<section class="card rk-rank rk-hero rk-h23" style="${rc(i.rank)}" aria-label="Your rank: ${esc(i.label)}, rating ${rk.rating}">
    ${stage(rankEmblem(i.rank.id, 132, { shine: true, pips: top ? undefined : 4 - i.div }))}
    <div class="rk-rank-txt"><span class="kicker">${esc(i.rank.tag)}</span><b class="rk-rank-name">${esc(i.rank.name)}${i.divName ? ` <span class="rk-rn">${i.divName}</span>` : ''}</b><span class="rk-rating tnum"><b>${rk.rating}</b> rating</span><span class="small muted tnum rk-peak">Peak ${esc(peak.label)}${peak.div === 0 ? ` ${rk.peak}` : ''}</span>${shieldChip(s)}</div>
    ${body}
    ${calibration(s)}
    ${nextReward(s)}
    <div class="rk-foot">${formChips(s)}${trend(s)}</div>
  </section>`;
}

/** "Safe at Shark III": the rank floor in words, with the lock */
function floorLine(fl: number): string {
  return fl > 0 ? `<p class="rk-floorline" title="A held rank is never lost: you can lose divisions inside it, not the rank">${icon('lock')}<span>Safe at <b>${esc(rankInfo(fl).label)}</b></span></p>` : '';
}

/** calibration clarity: while the rating is still settling, say so and say why swings are larger */
export function calibration(s: SaveData): string {
  const rk = s.ranked;
  if (rk.games < RATING.placementRacks || rk.games >= CALIBRATED) return '';
  const k = kFactor(rk.games, rk.history.map((h) => h.r), true).k;
  const left = CALIBRATED - rk.games;
  return `<p class="rk-calib"><b class="tnum">Settling in · ${rk.games} of ${CALIBRATED} racks</b> Racks still move your rating about ${(k / RATING.kBase).toFixed(1)}x as much as a settled player's, so a misplaced rank corrects itself. ${left} more rack${left === 1 ? '' : 's'} to settle.</p>`;
}
const CALIBRATED = 15;

function shieldChip(s: SaveData): string {
  return s.v12?.shield ? `<span class="rk-shield" role="img" aria-label="Promotion shield ready: your next loss stops at this division's floor">${icon('shield')}Shield</span>` : '';
}

// ---------------------------------------------------------------- opponent card
function pairingCard(s: SaveData): string {
  const rk = s.ranked;
  const p = rk.pending;
  if (p && !pendingOk(p)) {
    return `<section class="card rk-opp rk-broken" aria-label="Pairing unavailable"><span class="kicker">Pairing unavailable</span><p>This saved pairing can't be loaded on this version. Nothing was rated.</p><button class="btn btn-primary" data-act="rk-recover">${icon('retry')}Find a new opponent</button></section>`;
  }
  if (!p) return '';
  const pr = profile(p.profileId)!;
  const rv = rival(pr.rival);
  const hide = ranksHidden(s);
  const e = expected(rk.rating, p.oppRating);
  const d = difficultyLabel(e);
  const live = s.live && s.live.mode === 'ranked' && s.live.ranked?.matchId === p.matchId ? s.live : null;
  const started = !!live && live.core.shotNo > 0;
  const kicker = started ? 'Rack in progress' : p.placement ? `Placement rack ${Math.min(rk.placement + 1, RATING.placementRacks)} of ${RATING.placementRacks}` : 'Next opponent';
  let stake: string;
  if (hide) stake = `<div><span>Stakes</span><b>${p.placement ? 'Rank reveal' : 'Hidden'}</b></div>`;
  else {
    // V18: the loss shown is what it would really cost: the comeback cushion and the rank floor are already in it
    const st = stakes(rk.rating, p.oppRating, rk.games, rk.history.map((h) => h.r), { floor: rankFloor(rk.tiers) });
    const lose = shieldedLoss(s, rk.rating, st.lose);
    const note = lose !== st.lose ? 'Shield holds' : st.floorHeld ? 'Rank floor holds' : st.cushion < 1 ? 'Cushioned' : '';
    stake = `<div><span>Win / loss</span><b class="tnum"><span class="up">+${st.win}</span> / <span class="down">${lose === 0 ? '0' : '−' + Math.abs(lose)}</span></b>${note ? `<small class="rk-sk-note">${note}</small>` : ''}</div>`;
  }
  const odds = hide ? '' : `<span class="muted small tnum rk-odds">Rated ${p.oppRating} · ${Math.round(e * 100)}% win chance</span>`;
  // V23: a versus layout: your crest and rating against the rival's portrait, crest and rating
  const mi = rankInfo(rk.rating);
  const oi = rankInfo(p.oppRating);
  const me = `<div class="rk-vc-side me"><span class="rk-vc-crest">${rankEmblem(hide ? '?' : mi.rank.id, 60, { label: '', shine: !hide })}</span><b class="rk-vc-n">${esc(s.onboarding.name || 'You')}</b><small class="tnum">${hide ? 'Unranked' : `${esc(mi.label)} · <b>${rk.rating}</b>`}</small></div>`;
  const opp = `<div class="rk-vc-side opp"><span class="avatar xl" style="background-image:url('${art(`rival_${rv.id}_intro`) || art(rv.portrait)}')"><span class="rk-vc-badge">${rankEmblem(hide ? '?' : oi.rank.id, 30, { label: hide ? 'Rank hidden' : `${oi.rank.name} rank` })}</span></span><b class="rk-name rk-vc-n">${esc(rv.name)}</b><small class="tnum">${hide ? 'Rated rival' : `${esc(oi.label)} · <b>${p.oppRating}</b>`}</small></div>`;
  return `<section class="card rk-opp rk-vc" style="${hide ? HIDDEN_RC : rc(mi.rank)};--oc:${hide ? '#9d8cc4' : oi.rank.color}" aria-label="Next opponent">
    <div class="rk-vc-h"><span class="kicker">${kicker}</span><b class="rk-diff d-${d.cls}">${d.label}</b></div>
    <div class="rk-vc-row">${me}<span class="rk-vc-x" aria-hidden="true">VS</span>${opp}</div>
    <div class="rk-opp-info"><span class="muted small">${esc(pr.style)}</span>${odds}</div>
    <div class="rk-facts">
      <div><span>Breaks</span><b>${p.breaker === 0 ? 'You' : esc(rv.name)}</b></div>
      ${stake}
      <div><span>Rules</span><b class="rk-fact-rules">45s clock</b></div>
    </div>
  </section>`;
}

/** consecutive rated losses since placement ended (placement racks never count) */
export function roughRun(s: SaveData): number {
  return Math.min(s.ranked.lossStreak, Math.max(0, s.ranked.games - RATING.placementRacks));
}

/** V18 tilt protection: after three losses in a row, one kind card: the rank is safe, losses are cushioned, and one tap to warm up. Never a popup, never blocks play. */
function roughPatch(s: SaveData): string {
  if (ranksHidden(s) || roughRun(s) < 3) return '';
  const fl = rankFloor(s.ranked.tiers);
  const safe = fl > 0 ? `Your rank is safe: you can't drop below ${esc(rankInfo(fl).label)}. ` : 'A bad run costs less each time. ';
  return `<section class="card rk-warm rk-rough" aria-label="Rough patch"><span class="kicker">Rough patch · ${roughRun(s)} losses in a row</span><p>${safe}Losses are now cushioned.</p><div class="row"><button class="btn btn-secondary" data-act="practice">${icon('cue')}Practice</button><button class="btn btn-secondary" data-act="nav:breaklab">${icon('target')}Break Lab</button></div></section>`;
}

/** V18: a one-time note for a veteran the old ladder had pushed below a rank they hold (the save repair lifted them back) */
function restoreNote(s: SaveData): string {
  const r = s.ext['rk-restore'] as { from?: number; to?: number; seen?: number } | undefined;
  if (!r || r.seen || ranksHidden(s) || typeof r.to !== 'number') return '';
  return `<section class="card rk-warm rk-restore" aria-label="Rank restored"><span class="kicker">Rank restored</span><p>Ranks are safe now. Your rating is back at <b>${esc(rankInfo(r.to).label)}</b>, the floor of a rank you had already earned.</p><button class="btn btn-secondary" data-act="rk-restore-ok">${icon('check')}Nice</button></section>`;
}

// ---------------------------------------------------------------- ladder, milestones, history
function milestoneTrack(s: SaveData): string {
  const st = s.ranked.steps;
  const nm = nextMilestone(st);
  const max = MILESTONES[MILESTONES.length - 1].steps;
  const nodes = MILESTONES.map((m) => {
    const it = item(m.item);
    const got = s.ranked.stepRewards.includes(m.steps);
    const next = !got && nm?.steps === m.steps;
    return `<li class="${got ? 'got' : next ? 'next' : ''}"><span class="rk-ms-pv">${rewardThumb(m.item, 'mini')}</span><b class="tnum">${m.steps}</b><span>${esc(it?.name ?? m.item)}</span>${got ? icon('check') : ''}</li>`;
  }).join('');
  return `<section class="card rk-mile" aria-label="Ranked Milestones"><div class="rk-h"><span class="kicker">Ranked Milestones</span><span class="tnum small">${st} steps</span></div>
    <div class="rk-track"><span class="bar rk-bar" style="--p:${Math.min(1, st / max).toFixed(3)}"><i></i></span><ol>${nodes}</ol></div>
    <small class="muted">${nm ? `${nm.steps - st} to ${esc(item(nm.item)?.name ?? '')}. ` : 'Every Milestone reward earned. '}Win +2, completed loss +1. Steps never go down.</small></section>`;
}

function history(s: SaveData): string {
  const rk = s.ranked;
  if (!rk.history.length) return '';
  const hide = ranksHidden(s);
  // entry i of the history is rated rack number (games − length + i); the first five were placement racks
  const h = rk.history.map((x, i) => ({ x, abs: rk.games - rk.history.length + i })).slice(-8).reverse();
  const rows = h
    .map(({ x, abs }) => {
      const isPlacement = abs < RATING.placementRacks;
      const pr = profile(x.opp);
      const name = pr ? rival(pr.rival).name : 'Opponent';
      const d = x.after - x.before;
      const end = hide || isPlacement ? `<span class="muted small">${isPlacement ? 'Placement' : ''}</span>` : `<span class="rk-d tnum ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : '−'}${Math.abs(d)}</span>`;
      const lg = s.v12?.log.find((l) => l.id === x.id);
      const pts = lg && lg.pts ? `<span class="rk-hp tnum${lg.tags.some((t) => t === 'comeback' || t === 'runout') ? ' clutch' : ''}">+${lg.pts}</span>` : '<span></span>';
      return `<li class="r-${x.r}"><span class="rk-r r-${x.r}">${x.r === 'W' ? 'W' : x.r === 'C' ? 'C' : 'L'}</span><span class="rk-hn">${esc(name)}${hide || isPlacement ? '' : ` <small class="muted tnum">${x.oppRating}</small>`}</span>${pts}${end}</li>`;
    })
    .join('');
  const all = rk.history.slice(-12);
  const wins = all.filter((x) => x.r === 'W').length;
  const run = runOf(s);
  const best = Math.max(s.v12?.best ?? 0, run.win ? run.n : 0);
  const chips = `<div class="rk-chips"><span class="rk-chip ${run.win ? 'w' : 'l'}">${run.win ? icon('flame') : ''}<b class="tnum">${run.win ? 'W' : 'L'}${run.n}</b> ${run.win ? 'win streak' : 'loss run'}</span><span class="rk-chip"><b class="tnum">${wins}W · ${all.length - wins}L</b> last ${all.length}</span>${best >= 2 ? `<span class="rk-chip"><b class="tnum">W${best}</b> best streak</span>` : ''}</div>`;
  const hon = hide ? [] : seasonHonours(s).slice(0, 4);
  const honours = hon.length ? `<div class="rk-hon" aria-label="Season honours">${hon.map((x) => `<span class="rk-hon-c" style="${rc(rankById(x.rank))}">${rankEmblem(x.rank, 20, { label: '' })}${esc(x.label)}</span>`).join('')}</div>` : '';
  return `<section class="card rk-hist" aria-label="Recent results"><div class="rk-h"><span class="kicker">Recent racks</span>${formChips(s)}</div>${chips}${honours}${hide ? '' : trend(s, true)}<div class="rk-hh" aria-hidden="true"><span></span><span>Opponent</span><span>Season</span><span>${hide ? '' : 'Rating'}</span></div><ul>${rows}</ul></section>`;
}

function playLabel(s: SaveData): string {
  const rk = s.ranked;
  const p = rk.pending;
  const live = p && s.live && s.live.mode === 'ranked' && s.live.ranked?.matchId === p.matchId ? s.live : null;
  if (live && live.core.shotNo > 0) return 'Resume rack';
  if (revealPending(s)) return 'Reveal my rank';
  return p?.placement ? `Play placement rack ${Math.min(rk.placement + 1, RATING.placementRacks)}` : 'Play ranked rack';
}

/** V22: the locked ladder: hero art with three ranked rivals, the one step left, and a dimmed look at the ladder */
function lockedRanked(s: SaveData): string {
  const faces = ['mia', 'noor', 'dex'].map((id) => art(rival(id).portrait));
  const hero = lockedHero({
    bg: `url('${art('venue_meridian')}') center 40%/cover no-repeat, linear-gradient(160deg,#4f3b72,#171127)`,
    faces,
    kicker: 'Ranked Rivals',
    title: 'The ladder opens soon',
    lead: 'Finish one Career or Quick rack to open the Ranked ladder.',
    done: Math.min(1, s.stats.racks),
    need: 1,
    line: toGo(1, 'rack'),
    cta: { act: 'quick', label: 'Quick rack' },
    alt: { act: 'nav:career', label: 'Or play a Career rival' },
    tone: '#49e4d2',
  });
  const ladder = `<div class="card rk-lp-ladder">${RANKS.map((r) => `<span class="rk-lp-r" style="${rc(r)}">${rankEmblem(r.id, 44, { locked: true, label: '' })}<b>${esc(r.name)}</b></span>`).join('')}</div>`;
  const place = `<div class="card rk-lp-place"><span class="kicker">Placement</span><b>Five racks, then your rank is revealed</b><span class="rk-lp-pips">${Array.from({ length: RATING.placementRacks }, () => '<i></i>').join('')}</span></div>`;
  const season = `<div class="card rk-lp-season blur"><span class="kicker">Season track</span><b>Monthly rewards: cues, frames and emblems</b><span class="rk-lp-track"><i></i><i></i><i></i><i></i><i></i></span></div>`;
  return hero + lockedPreview('What opens', ladder + place + season);
}

function rankedScreen(app: PluginHost): string {
  const s = app.data;
  const top = screenHeader({ title: 'Ranked Rivals', back: 'nav:home', right: 'info', info: { act: 'rk-rules', label: 'Ranked rules' } });
  if (!rankedUnlocked(s)) {
    return `<div class="screen ranked has-nav">${top}<div class="column">${lockedRanked(s)}</div>${bottomNav('play')}</div>`;
  }
  const broken = !!s.ranked.pending && !pendingOk(s.ranked.pending);
  // the only fixed control is the Play button; the next reward lives inside the Season Track card
  const cta = s.ranked.pending && !broken ? `<div class="sticky-cta rk-cta"><button class="btn btn-primary rk-play" data-act="rk-play">${icon('play')}<span>${playLabel(s)}</span></button></div>` : '';
  const sv = seasonView(s);
  return `<div class="screen ranked has-nav${cta ? ' has-cta' : ''}">${top}<div class="column">
    ${rankCard(s)}
    ${restoreNote(s)}
    ${roughPatch(s)}
    ${ranksHidden(s) ? '' : cacheCard(s)}
    ${pairingCard(s)}
    ${seasonBanner(s, sv)}
    ${trackCard(s, sv)}
    ${ladderV12(s, ranksHidden(s))}
    ${milestoneTrack(s)}
    ${history(s)}
    ${cta}
  </div>${bottomNav('play')}</div>`;
}

function rulesSheet(): string {
  return `<div class="sheet-wrap" data-sheet="rk-rules"><div class="card sheet rules" role="dialog" aria-modal="true" aria-label="Ranked rules">
    <h2>How Ranked works</h2>
    <div class="rk-rules-arena"><b>Arena rules</b><span>Ranked racks are played on the Arena table, under tournament conditions.</span></div>
    <ul>
      <li><b>Shot clock.</b> You have ${RANKED_CLOCK} seconds for each shot after the break. The ring around your picture turns red at ${RANKED_CLOCK_WARN} seconds. If it runs out, it's a foul and your opponent gets ball in hand. The clock stops while the game is paused or in the background.</li>
      <li><b>Short guide.</b> The aim guide is Short at most in Ranked. Your own Guide setting is kept for every other mode.</li>
      <li><b>Arena table.</b> Every Ranked rack is played on the same graphite Arena cloth, lit in your rank's colour. Your rails, balls and cue are your own.</li>
      <li><b>Match point.</b> When only the 8 is left for you, the arena lets you know.</li>
      <li><b>Fair opponents.</b> Every Ranked rival plays at a fixed, measured skill in their own style. Nobody misses on purpose or gets lucky on purpose.</li>
      <li><b>Placement.</b> Your first ${RATING.placementRacks} racks are matched to you at even odds. Your rating stays hidden until the fifth, then your rank is revealed with every rank reward up to it.</li>
      <li><b>Ranks.</b> Chalk, Hustler, Shark, Phantom and Legend. Each rank except Legend has three divisions (III, II, I).</li>
      <li><b>Losing a rank.</b> Ranks are held by rating. If your rating falls below a rank's first rating, you drop to the rank below, and you can earn it back. The comeback cushion and the division shield soften every fall, and your ladder rewards stay yours.</li>
      <li><b>Comeback cushion.</b> After placement, each loss in a row costs less: 85%, 70%, 50%, then 30% of the normal loss. A win resets it. A concession gets no cushion. The stakes card always shows what a loss really costs.</li>
      <li><b>Climbing.</b> It starts at ${RATING.start}. New ratings move fast and settle with every rack. After placement a win earns a climb bonus, and a win streak adds more. Beating a stronger player earns more. Near the top the bonus and cushion fade, so Legend stays hard. Rating never drops below ${RATING.floor}.</li>
      <li><b>Pairing.</b> The next opponent is set before you play and shown with an honest difficulty. Leaving before anyone shoots costs nothing and keeps the pairing.</li>
      <li><b>Conceding.</b> A confirmed concession is a rated loss with no Milestone step.</li>
      <li><b>Milestones.</b> +2 per win, +1 per completed loss. They never go down.</li>
      <li><b>Season.</b> A season is one UTC calendar month. Every rated rack earns season points: 12 for a win, 5 for a loss, plus a streak bonus (2, 4, 6, 8 for two to five wins in a row), a Clutch bonus for a comeback win (3+ balls down) or a run out from the break, an Upset bonus for beating a stronger rival, and up to 2 quality bonuses (a clean rack, a run of 4, a called bank). Points fill a 20-tier Season Track; claim any tier in any order. A closed season keeps what you claimed and what is still waiting.</li>
      <li><b>Ladder rewards.</b> Every division and rank-up pays coins, XP and a piece of that rank's exclusive set (cue, balls, cloth, card frame), once, from your peak. They stay yours if you drop.</li>
      <li><b>Season Cache.</b> When a season ends, your best rank that season opens one cache: coins and XP by rank, plus that season's laurel emblem from Hustler and its gilt frame from Phantom. It needs 5 rated racks in the season, opens once, and waits for you for a year.</li>
      <li><b>Shield.</b> After you move up a division, your next loss cannot take you below that division's floor. It is used once per promotion and never applies to a concession.</li>
      <li><b>Easier after losses.</b> Lose two in a row and your next opponent is a little easier, then easier again, up to three racks. After three wins in a row it eases back so the climb stays earned. Your first fifteen racks move your rating more, then it settles.</li>
      <li><b>Clock.</b> Seasons never go back: setting the device clock earlier does not reopen a closed season or pay anything twice.</li>
      <li><b>Awards.</b> Coins and XP pay exactly as in any rack. Ranked wins don't count toward Career rivals.</li>
    </ul>
    <button class="btn btn-primary" data-act="rk-close">Got it</button>
  </div></div>`;
}

function play(app: PluginHost): void {
  const s = app.data;
  if (!rankedUnlocked(s)) return;
  // the placement reveal always comes first: it is the payoff of five racks
  if (revealPending(s)) {
    showReveal(app);
    return;
  }
  const live = s.live;
  const p = s.ranked.pending;
  if (live && live.mode === 'ranked' && live.ranked && p && live.ranked.matchId === p.matchId) {
    app.startMatch({ mode: 'ranked', live });
    return;
  }
  app.withLiveCheck(() => {
    ensurePending(app.data);
    app.persist();
    app.startMatch({ mode: 'ranked' });
  });
}

registerScreen('ranked', {
  render: rankedScreen,
  music: 'ranked',
  tab: 'play',
  after(app) {
    // commit the pairing as soon as the ladder is shown, so what you see is what you play
    const s = app.data;
    if (rollSeason(app)) {
      app.render();
      return;
    }
    if (rankedUnlocked(s) && !s.ranked.pending) {
      ensurePending(s);
      app.persist();
      app.render();
      return;
    }
    // open the Season Track on the reward being earned
    focusRail(app.root);
  },
});

registerAction('rk-play', (app) => play(app));
registerAction('rk-next', (app) => {
  // Results → Play Next: commit the next pairing and go straight to the table
  play(app);
});
registerAction('rk-rules', (app) => {
  app.root.querySelector('[data-sheet="rk-rules"]')?.remove();
  app.root.insertAdjacentHTML('beforeend', rulesSheet());
  (app.root.querySelector('[data-sheet="rk-rules"] [data-act="rk-close"]') as HTMLElement | null)?.focus({ preventScroll: true });
});
registerAction('rk-restore-ok', (app) => {
  const r = app.data.ext['rk-restore'] as { seen?: number } | undefined;
  if (r) r.seen = 1;
  app.persist();
  app.render();
});
registerAction('rk-close', (app) => {
  app.root.querySelector('[data-sheet="rk-rules"]')?.remove();
});
registerAction('rk-recover', (app) => {
  // recovery: drop an unusable pairing (nothing was rated) and commit a fresh one
  const s = app.data;
  if (s.live?.mode === 'ranked' && s.live.ranked?.matchId === s.ranked.pending?.matchId && !profile(s.live.ranked?.profileId ?? '')) s.live = null;
  s.ranked.pending = null;
  ensurePending(s);
  app.persist();
  app.toast('New opponent found. Nothing was rated.');
  app.render();
});

// ---------------------------------------------------------------- the reveal (sheets live in ranked-reveal.ts)
revealHooks.result = (s, r) => rankedResult(s, r);
revealHooks.decorate = (app, r) => decorateResults(app, r);

registerHook('screen-render', (p: { screen: string; app: PluginHost }) => {
  const { screen, app } = p;
  const s = app.data;
  if (screen === 'ranked') {
    showReveal(app);
    paintRankBalls(app.root);
    return;
  }
  if (screen !== 'results') return;
  const r = s.lastResult;
  const k = r?.ranked;
  if (!r || !k) return;
  paintRankBalls(app.root);
  decorateResults(app, r);
  if (revealPending(s) && k.matchId === s.ranked.placedId) showReveal(app);
});

/**
 * Results polish that needs the live layout: add the rank crest to the hero, and count the rating change and season points up.
 */
function decorateResults(app: PluginHost, r: ResultSummary): void {
  const k = r.ranked;
  const el = app.root.querySelector<HTMLElement>('.screen.results');
  if (!el || !k) return;
  el.classList.add('rk-results');
  const s = app.data;
  const hero = el.querySelector('.hero');
  if (hero && !hero.querySelector('.rk-hero-crest')) {
    const unseen = k.placed && s.ext[REVEAL_KEY] !== k.matchId && s.ranked.placedId === k.matchId;
    const hid = k.placement && (!k.placed || unseen);
    const a = rankInfo(k.after);
    hero.insertAdjacentHTML('afterbegin', hid ? `<span class="rk-hero-crest hid" style="${HIDDEN_RC}">${rankEmblem('?', 64, { label: '' })}</span>` : `<span class="rk-hero-crest" style="${rc(a.rank)}">${rankEmblem(a.rank.id, 64, { label: '', shine: true, pips: a.div === 0 ? undefined : 4 - a.div })}<b>${esc(a.label)}</b></span>`);
  }
  if (app.reducedMotion()) return;
  // V20: the rating itself counts from where the rack started, and the bar slides from there
  const an = el.querySelector<HTMLElement>('.rk-after-n[data-from]');
  if (an && !an.dataset.ticked) {
    an.dataset.ticked = '1';
    countUp(an, Number(an.dataset.from), k.after, 900, 380);
  }
  const bar = el.querySelector<HTMLElement>('.rk-res-bar[data-from]');
  if (bar && !bar.dataset.ticked) {
    bar.dataset.ticked = '1';
    const to = bar.style.getPropertyValue('--p');
    bar.style.setProperty('--p', bar.dataset.from!);
    bar.classList.add('rk-slide');
    window.setTimeout(() => bar.style.setProperty('--p', to), 420);
  }
  const promo = el.querySelector<HTMLElement>('.rk-res.promo .rk-res-top');
  if (promo && !promo.dataset.ticked) {
    promo.dataset.ticked = '1';
    burst(promo, ['#ffd36b', '#fff6e0', getComputedStyle(promo).getPropertyValue('--rc').trim() || '#ffd36b'], { n: 28, power: 0.6, delay: 300 });
  }
  // the rating change and season points count up in the app's own results pass (ui/fx animateResults, [data-count])
}

// ---------------------------------------------------------------- home + results slots
/** what Home can show for the Ranked tile: a rank emblem, a label and whether the rank is hidden */
export function rankChip(s: SaveData, size = 44): { hidden: boolean; emblem: string; label: string; sub: string; ready: boolean } {
  const rk = s.ranked;
  if (ranksHidden(s)) {
    const ready = revealPending(s);
    return { hidden: true, ready, emblem: rankEmblem('?', size, { label: '' }), label: ready ? 'Rank ready' : 'Unranked', sub: ready ? 'Reveal your rank' : `Placement ${Math.min(rk.placement, RATING.placementRacks)}/${RATING.placementRacks}` };
  }
  const i = rankInfo(rk.rating);
  return { hidden: false, ready: false, emblem: rankEmblem(i.rank.id, size), label: i.label, sub: i.div === 0 ? `${rk.rating} rating` : `${i.toNext} to ${i.next!.label}` };
}

// V10 Home: Ranked fills its tile in the modes grid (Home draws a locked tile when this is empty)
registerSlot('mode-ranked', (s) => {
  if (!rankedUnlocked(s)) return '';
  const c = rankChip(s);
  const waiting = claimableCount(s);
  const state = c.hidden ? (c.ready ? 'Rank ready' : s.ranked.placement ? `Placement ${s.ranked.placement}/${RATING.placementRacks}` : 'New') : waiting ? `${waiting} reward${waiting === 1 ? '' : 's'} ready` : c.label;
  return modeTile({ act: 'nav:ranked', ic: 'trophy', name: 'Ranked', verb: 'Rated racks', state, hot: (c.hidden && (c.ready || !s.ranked.placement)) || waiting > 0, cls: 'rk-home' });
});

function rankedResult(s: SaveData, r: ResultSummary): string {
  const k = r.ranked;
  if (!k) return '';
  const rk = s.ranked;
  const nm = nextMilestone(k.stepsAfter);
  const mile = k.stepsAfter > k.stepsBefore ? `Milestones ${k.stepsBefore} → ${k.stepsAfter}${nm ? ` · ${nm.steps - k.stepsAfter} to ${esc(item(nm.item)?.name ?? '')}` : ''}` : r.outcome === 'conceded' ? 'No Milestone step for a concession' : `Milestones ${k.stepsAfter}`;
  const milestone = k.milestones.length ? `<li>Milestone reward: ${k.milestones.map((m) => esc(item(m)?.name ?? m)).join(', ')}</li>` : '';
  const won = r.outcome === 'win';
  // hidden: any placement rack until its reveal has been seen
  const unseen = k.placed && s.ext[REVEAL_KEY] !== k.matchId && rk.placedId === k.matchId;
  if (k.placement && (!k.placed || unseen)) {
    const left = RATING.placementRacks - k.placementDone;
    const line = k.placed ? 'Placement complete. Your rank is ready.' : `Rank reveal after ${left} more rack${left === 1 ? '' : 's'}`;
    const dots = Array.from({ length: RATING.placementRacks }, (_, i) => {
      const h = rk.history.slice(-Math.min(k.placementDone, RATING.placementRacks))[i];
      return `<i class="pd${h ? (h.r === 'W' ? ' w' : ' l') : ''}"></i>`;
    }).join('');
    return `<section class="card rk-res hid" style="${HIDDEN_RC}" aria-label="Ranked result: placement"><div class="rk-res-top"><span class="rk-emb">${rankEmblem('?', 56, { label: '' })}</span><div class="rk-res-id"><span class="kicker">Placement</span><b class="rk-res-big">Rack ${k.placementDone} of ${RATING.placementRacks}</b><span class="rk-dots" aria-hidden="true">${dots}</span></div></div>
      <ul class="rk-res-lines"><li>${line}</li><li>${won ? 'Won' : 'Lost'} against ${esc(profile(k.profileId) ? rival(profile(k.profileId)!.rival).name : 'your opponent')}. Your rating stays hidden until the reveal.</li><li>${mile}</li>${milestone}</ul>
      ${k.placed ? `<button class="btn btn-primary rk-reveal-btn" data-act="rk-reveal">${icon('star')}Reveal my rank</button>` : ''}</section>${seasonResult(k.v12, true)}`;
  }
  const a = rankInfo(k.after);
  const b = rankInfo(k.before);
  const up = k.delta >= 0;
  const seasonBlock = seasonResult(k.v12, false);
  const rankUp = !k.placement && a.index > b.index;
  const divUp = !k.placement && !rankUp && rankOrder(k.after) > rankOrder(k.before);
  const down = !k.placement && rankOrder(k.after) < rankOrder(k.before);
  const lines: string[] = [];
  if (k.placement) lines.push(`Placed ${esc(a.label)} after ${RATING.placementRacks} racks`);
  else if (rankUp) lines.push(`<b class="up">Rank up: ${esc(a.label)}</b>`);
  else if (divUp) lines.push(`<b class="up">Division up: ${esc(a.label)}</b>`);
  else if (down) lines.push(`Down to ${esc(a.label)}. Rewards and peak stay yours.${won ? '' : ' Your next loss is cushioned.'}`);
  else lines.push(a.toNext === null ? 'Top rank' : `${a.toNext} to ${esc(a.next!.label)}`);
  // V18: why a loss cost what it did (the floor and the cushion are said out loud, never silently applied)
  if (!k.placement && !won && k.floorHeld) lines.push(`<b class="rk-fl">Rank floor held.</b> ${k.delta === 0 ? 'Nothing lost: ' : ''}safe at ${esc(rankInfo(k.floor ?? 0).label)}`);
  if (!k.placement && !won && !(k.floorHeld && k.delta === 0) && k.cushion !== undefined && k.rawLoss !== undefined && k.rawLoss < k.delta) lines.push(`<b class="rk-cu">Comeback cushion:</b> you lost ${Math.abs(k.delta)} instead of ${Math.abs(k.rawLoss)}`);
  lines.push(mile);
  if (k.promoted.length && !k.placement) lines.push(`Rewards: ${k.promoted.map((id) => rewardNames(rankById(id)).join(' + ')).join(', ')}`);
  const delta = k.placement ? '' : `<span class="rk-delta tnum ${up ? 'up' : 'down'}" aria-label="Rating ${up ? 'up' : 'down'} ${Math.abs(k.delta)}" data-count="${Math.abs(k.delta)}" data-prefix="${up ? '+' : '−'}">${up ? '+' : '−'}${Math.abs(k.delta)}</span>`;
  const range = k.placement ? '' : `<span class="tnum rk-after">${k.before} → <b class="rk-after-n" data-from="${k.before}">${k.after}</b></span>`;
  // V20: the bar fills from where the rack started when it stayed in the same division (decorateResults animates it)
  const from = !k.placement && b.label === a.label ? b.pct / 100 : null;
  const bar = a.div === 0 ? '' : `<span class="bar rk-bar rk-res-bar" aria-hidden="true" style="--p:${(a.pct / 100).toFixed(3)}"${from !== null ? ` data-from="${from.toFixed(3)}"` : ''}><i></i></span>`;
  return `<section class="card rk-res${rankUp ? ' promo' : divUp ? ' dpromo' : ''}" style="${rc(a.rank)}" aria-label="Ranked result">
    ${rankUp ? `<span class="rk-ribbon">Rank up</span>` : ''}
    <div class="rk-res-top"><span class="rk-emb${rankUp ? ' pop' : ''}">${rankEmblem(a.rank.id, rankUp ? 84 : 68, { shine: rankUp || divUp, pips: a.div === 0 ? undefined : 4 - a.div })}</span><div class="rk-res-id"><span class="kicker">${k.placement ? 'Placed' : 'Rank'}</span><b class="rk-res-big">${esc(a.rank.name)}${a.divName ? ` <span class="rk-rn">${a.divName}</span>` : ''}</b>${a.div === 0 ? '' : divPips(4 - a.div)}</div>${delta}</div>
    ${range ? `<div class="rk-res-rng">${range}${k.placement ? '' : trend(s)}</div>` : `<div class="rk-res-rng"><span class="tnum rk-after"><b>${k.after}</b> rating</span></div>`}
    ${bar}
    <ul class="rk-res-lines">${lines.map((l) => `<li>${l}</li>`).join('')}${milestone}</ul>
  </section>${seasonBlock}`;
}

registerSlot('results-top', (s, r) => (r && r.mode === 'ranked' ? rankedResult(s, r) : ''));
registerSlot('results-detail', (s, r) => (r && r.mode === 'ranked' ? roughPatch(s) : ''));
registerSlot('results-primary', (s, r) => (r && r.mode === 'ranked' && rankedUnlocked(s) ? `<button class="btn btn-primary" data-act="rk-next">${icon('play')}Play next</button>` : ''));
registerSlot('results-links', (_s, r) => (r && r.mode === 'ranked' ? `<button class="btn btn-ghost btn-sm" data-act="nav:ranked">${icon('star')}Ladder</button>` : ''));

// test + debug surface
export const __ranked = { ensurePending, pendingOk, rankedUnlocked, newRanked, PROFILES, rankedResult, rankedScreen, revealSheet, promoSheet, rulesSheet };
