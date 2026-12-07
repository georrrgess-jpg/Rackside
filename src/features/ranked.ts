/**
 * Ranked Rivals: a separate offline 8-ball ladder against calibrated, fixed-skill cast members.
 *
 * - Unlocks after the first finished eligible rack.
 * - Five placement racks against opponents matched to the provisional rating (50% odds). The rating,
 *   opponent ratings, odds and deltas stay hidden through placement; the rank is revealed after the
 *   fifth rack, once, on a reveal sheet (shown-state: s.ext['rk-reveal'] = the placing rack's id).
 * - Five ranks (Chalk, Hustler, Shark, Phantom, Legend), three divisions each except Legend.
 * - The step size is dynamic (game/rating.ts kFactor). Rating floor 450.
 * - The next pairing is committed to the save before play (id, opponent, seed, breaker, starting
 *   rating), so a reload never rerolls it. Leaving before the first shot costs nothing.
 * - Settlement lives in game/economy (settleRanked) under the rack's result id: no double credit.
 */
import { registerScreen, registerAction, registerSlot, registerHook, type PluginHost } from '../ui/plugins';
import type { SaveData, ResultSummary, RankedPending } from '../game/save';
import { newRanked } from '../game/save';
import { RATING, RANKS, MILESTONES, rankInfo, rankById, rankOrder, expected, difficultyLabel, stakes, kFactor, type Rank } from '../game/rating';
import { pickOpponent, profile, PROFILES } from '../game/ranked';
import { rival, item } from '../game/data';
import { art } from '../art';
import { icon } from '../ui/icons';
import { esc, screenHeader, modeTile, bottomNav, swatch } from '../ui/screens';
import { showLevelUp, levelUpSheet } from './levelup';
import { rankEmblem } from './rank-emblem';
import { seasonBanner, trackStrip, trackCard, ladderV12, seasonResult, rollSeason } from './ranked-v12';
import { seasonView, stepsDue, collectSteps, shieldedLoss, claimableCount, type V12Claim } from '../game/v12';
import './ranked.css';

export { rankEmblem, rankInfo };

export const RANKED_RULES = 'Standard 8-ball: call the 8, ball in hand on fouls, early 8 loses';

/** ext keys: the placing rack whose reveal was seen, and the last result whose promotion toast ran */
const REVEAL_KEY = 'rk-reveal';
const TOAST_KEY = 'rk-toast';

export function rankedUnlocked(s: SaveData): boolean {
  return s.stats.racks >= 1 || s.ranked.games > 0;
}

function placed(s: SaveData): boolean {
  return s.ranked.placement >= RATING.placementRacks;
}

/** placement is done but the player has not yet seen the reveal for it */
export function revealPending(s: SaveData): boolean {
  return placed(s) && !!s.ranked.placedId && s.ext[REVEAL_KEY] !== s.ranked.placedId;
}

/**
 * The rating, rank and every number tied to them stay hidden through placement and until the
 * reveal has been seen. Older ladders that were placed before the reveal existed are never hidden.
 */
export function ranksHidden(s: SaveData): boolean {
  return !placed(s) || revealPending(s);
}

/** the committed pairing, or null when it cannot be used (lost profile, unreadable data) */
export function pendingOk(p: RankedPending | null): p is RankedPending {
  return !!p && !!profile(p.profileId) && typeof p.seed === 'number' && (p.breaker === 0 || p.breaker === 1);
}

/** commit the next pairing to the save (stable across reloads until the rack is rated) */
export function ensurePending(s: SaveData, now = Date.now()): RankedPending {
  const rk = s.ranked;
  if (pendingOk(rk.pending)) return rk.pending;
  const seed = (now ^ Math.imul(rk.games + 1, 0x9e3779b1) ^ (rk.history.length << 20)) >>> 0;
  const pick = pickOpponent(rk.rating, rk.games, rk.recent, seed, rk.lossStreak);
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
    return `<i class="pd${h ? (h.r === 'W' ? ' w' : ' l') : ''}"></i>`;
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

// ---------------------------------------------------------------- rank card
function hiddenRankCard(s: SaveData): string {
  const rk = s.ranked;
  const ready = revealPending(s);
  const n = Math.min(rk.placement, RATING.placementRacks);
  const note = ready
    ? 'Five racks played. Your rank is ready.'
    : n === 0
      ? `Five racks decide your starting rank. Your rating stays hidden until then.`
      : `${n} of ${RATING.placementRacks} racks played, each against an opponent matched to even odds. Your rank, rating and rewards are revealed after rack ${RATING.placementRacks}.`;
  return `<section class="card rk-rank hid" style="${HIDDEN_RC}" aria-label="Your rank: hidden">
    <span class="rk-emb">${rankEmblem('?', 104, { label: '' })}</span>
    <div class="rk-rank-txt"><span class="kicker">${ready ? 'Placement complete' : 'Placement'}</span><b class="rk-rank-name">${ready ? 'Rank ready' : 'Unranked'}</b>${placementPips(s)}</div>
    <p class="rk-note">${note}</p>
    ${ready ? `<button class="btn btn-primary rk-reveal-btn" data-act="rk-reveal">${icon('star')}Reveal my rank</button>` : ''}
  </section>`;
}

function rankCard(s: SaveData): string {
  if (ranksHidden(s)) return hiddenRankCard(s);
  const rk = s.ranked;
  const i = rankInfo(rk.rating);
  const peak = rankInfo(rk.peak);
  const top = i.div === 0;
  const body = top
    ? `<p class="rk-note tnum">Top rank. ${esc(i.rank.tag)}.</p>`
    : `<span class="bar rk-bar" role="progressbar" aria-label="Progress to ${esc(i.next!.label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(i.pct)}" style="--p:${(i.pct / 100).toFixed(3)}"><i></i></span>
       <p class="rk-note tnum"><b>${i.toNext}</b> to ${esc(i.next!.label)}${i.next!.isRank ? ' · rank up' : ''}</p>`;
  return `<section class="card rk-rank" style="${rc(i.rank)}" aria-label="Your rank: ${esc(i.label)}, rating ${rk.rating}">
    <span class="rk-emb">${rankEmblem(i.rank.id, 104)}</span>
    <div class="rk-rank-txt"><span class="kicker">${esc(i.rank.tag)}</span><b class="rk-rank-name">${esc(i.rank.name)}${i.divName ? ` <span class="rk-rn">${i.divName}</span>` : ''}</b>${top ? '' : divPips(4 - i.div)}<span class="rk-rating tnum"><b>${rk.rating}</b> rating</span></div>
    ${body}
    ${calibration(s)}
    <div class="rk-foot">${formChips(s)}${shieldChip(s)}<span class="small muted tnum">Peak ${esc(peak.label)}${peak.div === 0 ? ` ${rk.peak}` : ''}</span></div>
  </section>`;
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
    const st = stakes(rk.rating, p.oppRating, rk.games, rk.history.map((h) => h.r));
    const lose = shieldedLoss(s, rk.rating, st.lose);
    stake = `<div><span>Win / loss</span><b class="tnum"><span class="up">+${st.win}</span> / <span class="down">−${Math.abs(lose)}</span>${lose !== st.lose ? ' <span class="rk-shield sm" title="Promotion shield">' + icon('shield') + '</span>' : ''}</b></div>`;
  }
  const odds = hide ? '' : `<span class="muted small tnum rk-odds">Rated ${p.oppRating} · ${Math.round(e * 100)}% win chance</span>`;
  return `<section class="card rk-opp" aria-label="Next opponent">
    <span class="avatar xl" style="background-image:url('${art(`rival_${rv.id}_intro`) || art(rv.portrait)}')"></span>
    <div class="rk-opp-info"><span class="kicker">${kicker}</span><b class="rk-name">${esc(rv.name)}</b><span class="muted small">${esc(pr.style)}</span>${odds}</div>
    <div class="rk-facts">
      <div><span>Difficulty</span><b class="rk-diff d-${d.cls}">${d.label}</b></div>
      <div><span>Breaks</span><b>${p.breaker === 0 ? 'You' : esc(rv.name)}</b></div>
      ${stake}
    </div>
  </section>`;
}

function warmup(s: SaveData): string {
  if (s.ranked.lossStreak < 3) return '';
  return `<section class="card rk-warm" aria-label="Warm up"><span class="kicker">${s.ranked.lossStreak} losses in a row</span><p>A short warm-up often turns it round. Your rating waits for you.</p><div class="row"><button class="btn btn-secondary" data-act="nav:academy">${icon('cap')}Academy drill</button><button class="btn btn-secondary" data-act="practice">${icon('cue')}Free practice</button></div></section>`;
}

// ---------------------------------------------------------------- ladder, milestones, history
function milestoneTrack(s: SaveData): string {
  const st = s.ranked.steps;
  const nm = nextMilestone(st);
  const max = MILESTONES[MILESTONES.length - 1].steps;
  const nodes = MILESTONES.map((m) => {
    const it = item(m.item);
    const got = s.ranked.stepRewards.includes(m.steps);
    return `<li class="${got ? 'got' : ''}"><b class="tnum">${m.steps}</b><span>${esc(it?.name ?? m.item)}</span>${got ? icon('check') : ''}</li>`;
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
      const end = hide || isPlacement ? `<span class="muted small">${isPlacement ? 'Placement' : ''}</span>` : `<span class="tnum ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : '−'}${Math.abs(d)}</span>`;
      const lg = s.v12?.log.find((l) => l.id === x.id);
      const pts = lg && lg.pts ? `<span class="rk-hp tnum${lg.tags.some((t) => t === 'comeback' || t === 'runout') ? ' clutch' : ''}">+${lg.pts}</span>` : '<span></span>';
      return `<li><span class="rk-r r-${x.r}">${x.r === 'W' ? 'W' : x.r === 'C' ? 'C' : 'L'}</span><span class="rk-hn">${esc(name)}${hide || isPlacement ? '' : ` <small class="muted tnum">${x.oppRating}</small>`}</span>${pts}${end}</li>`;
    })
    .join('');
  return `<section class="card rk-hist" aria-label="Recent results"><div class="rk-h"><span class="kicker">Recent racks</span>${formChips(s)}</div><div class="rk-hh" aria-hidden="true"><span></span><span>Opponent</span><span>Season</span><span>${hide ? '' : 'Rating'}</span></div><ul>${rows}</ul></section>`;
}

function playLabel(s: SaveData): string {
  const rk = s.ranked;
  const p = rk.pending;
  const live = p && s.live && s.live.mode === 'ranked' && s.live.ranked?.matchId === p.matchId ? s.live : null;
  if (live && live.core.shotNo > 0) return 'Resume rack';
  if (revealPending(s)) return 'Reveal my rank';
  return p?.placement ? `Play placement rack ${Math.min(rk.placement + 1, RATING.placementRacks)}` : 'Play ranked rack';
}

function rankedScreen(app: PluginHost): string {
  const s = app.data;
  const top = screenHeader({ title: 'Ranked Rivals', back: 'nav:home', right: 'info', info: { act: 'rk-rules', label: 'Ranked rules' } });
  if (!rankedUnlocked(s)) {
    return `<div class="screen ranked has-nav">${top}<div class="column"><section class="card rk-lock"><span class="kicker">Locked</span><p>Finish one Career or Quick rack to open the Ranked ladder.</p><button class="btn btn-primary" data-act="quick">${icon('play')}Quick rack</button></section></div>${bottomNav('play')}</div>`;
  }
  const broken = !!s.ranked.pending && !pendingOk(s.ranked.pending);
  const cta = s.ranked.pending && !broken ? `<div class="sticky-cta rk-cta">${trackStrip(s)}<button class="btn btn-primary rk-play" data-act="rk-play">${icon('play')}${playLabel(s)}</button></div>` : '';
  const sv = seasonView(s);
  return `<div class="screen ranked has-nav${cta ? ' has-cta' : ''}">${top}<div class="column">
    ${seasonBanner(s, sv)}
    ${rankCard(s)}
    ${warmup(s)}
    ${pairingCard(s)}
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
    <ul>
      <li><b>Fair opponents.</b> Every Ranked rival plays at a fixed, measured skill in their own style. Nobody misses on purpose or gets lucky on purpose.</li>
      <li><b>Placement.</b> Your first ${RATING.placementRacks} racks are matched to you at even odds. Your rating stays hidden until the fifth, then your rank is revealed with every rank reward up to it.</li>
      <li><b>Ranks.</b> Chalk, Hustler, Shark, Phantom and Legend. Each rank except Legend has three divisions (III, II, I).</li>
      <li><b>Rating.</b> It starts at ${RATING.start}. New ratings move fast and settle with every rack; a streak adds a small boost so a misplaced rank corrects itself. Beating a stronger player earns more. It never drops below ${RATING.floor}.</li>
      <li><b>Pairing.</b> The next opponent is set before you play and shown with an honest difficulty. Leaving before anyone shoots costs nothing and keeps the pairing.</li>
      <li><b>Conceding.</b> A confirmed concession is a rated loss with no Milestone step.</li>
      <li><b>Milestones.</b> +2 per win, +1 per completed loss. They never go down.</li>
      <li><b>Season.</b> A season is one UTC calendar month. Every rated rack earns season points: 12 for a win, 5 for a loss, plus a streak bonus (2, 4, 6, 8 for two to five wins in a row), a Clutch bonus for a comeback win (3+ balls down) or a run out from the break, an Upset bonus for beating a stronger rival, and up to 2 quality bonuses (a clean rack, a run of 4, a called bank). Points fill a 20-tier Season Track; claim any tier in any order. A closed season keeps what you claimed and what is still waiting.</li>
      <li><b>Ladder rewards.</b> Every division and rank-up pays coins, XP and sometimes a cosmetic, once, from your peak. They stay yours if you drop.</li>
      <li><b>Shield.</b> After you move up a division, your next loss cannot take you below that division's floor. It is used once per promotion and never applies to a concession.</li>
      <li><b>Settling in.</b> Your first fifteen racks move your rating more, then it settles. After three losses in a row the next opponent is a little easier.</li>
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
    }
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

// ---------------------------------------------------------------- the reveal
/** reward lines for every rank up to and including the placed one */
function revealRewards(rating: number): string {
  const lines: string[] = [];
  for (const r of RANKS) {
    if (r.min > rating) continue;
    for (const id of r.rewards) {
      if (id.startsWith('trophy-')) {
        lines.push(`<li class="rk-rv-it"><span class="rk-sw">${icon('trophy')}</span><span><b>Club display trophy</b><small>${esc(r.name)}</small></span></li>`);
        continue;
      }
      const it = item(id);
      if (it) lines.push(`<li class="rk-rv-it"><span class="rk-sw">${swatch(it)}</span><span><b>${esc(it.name)}</b><small>${esc(r.name)}</small></span></li>`);
    }
  }
  return lines.join('');
}

/** the reveal sheet for a finished placement (hidden numbers appear here, and only here, first) */
export function revealSheet(s: SaveData, still: boolean): string {
  const rating = s.ranked.rating;
  const i = rankInfo(rating);
  const label = `Placement complete: ${i.label}, rating ${rating}`;
  const sparks = [1, 2, 3, 4, 5, 6].map((n) => `<i class="rk-spark s${n}"></i>`).join('');
  return `<div class="sheet-wrap rk-rev-wrap" data-sheet="rk-reveal"><div class="card sheet rk-rev${still ? ' still' : ''}" role="dialog" aria-modal="true" aria-label="${esc(label)}" style="${rc(i.rank)}">
    <span class="kicker rk-rv-k">Placement complete</span>
    <div class="rk-stage">
      <span class="rk-rays" aria-hidden="true"></span><span class="rk-ring a" aria-hidden="true"></span><span class="rk-ring b" aria-hidden="true"></span>
      <span class="rk-emb q" aria-hidden="true">${rankEmblem('?', 148, { label: '' })}</span>
      <span class="rk-emb real">${rankEmblem(i.rank.id, 148)}</span>${sparks}
    </div>
    <h2 class="rk-rv-name">${esc(i.rank.name)}${i.divName ? ` <span>${i.divName}</span>` : ''}</h2>
    <p class="rk-rv-tag">${esc(i.rank.tag)}</p>
    <p class="rk-rv-rating"><b class="tnum">${rating}</b> rating</p>
    <ul class="rk-rv-list">${revealRewards(rating)}${revealSteps(s)}</ul>
    <p class="muted small rk-rv-note">Your rank comes from five racks against opponents matched to you. From here, every rack moves it.</p>
    <button class="btn btn-primary" data-act="rk-reveal-close">${stepsDue(s).length ? 'Collect and continue' : 'Continue'}</button>
  </div></div>`;
}

/** the coins, XP and cosmetics the saved peak has earned on the ladder, paid when the reveal is collected */
function revealSteps(s: SaveData): string {
  const due = stepsDue(s);
  if (!due.length) return '';
  const coins = due.reduce((a, x) => a + x.coins, 0);
  const xp = due.reduce((a, x) => a + x.xp, 0);
  const items = due.flatMap((x) => x.items.map((id) => ({ id, from: x.label })));
  const sw = (id: string) => item(id);
  return `<li class="rk-rv-it"><span class="rk-sw"><i class="coin" aria-hidden="true"></i></span><span><b>${coins} coins · ${xp} XP</b><small style="text-transform:none">Ladder steps up to ${esc(rankInfo(s.ranked.rating).label)}</small></span></li>${items.map((x) => (sw(x.id) ? `<li class="rk-rv-it"><span class="rk-sw">${swatch(sw(x.id)!)}</span><span><b>${esc(sw(x.id)!.name)}</b><small>${esc(x.from)}</small></span></li>` : '')).join('')}`;
}

/** show the reveal once (until it is dismissed); other sheets wait their turn */
export function showReveal(app: PluginHost): boolean {
  const s = app.data;
  if (!revealPending(s) || !rankedUnlocked(s)) return false;
  if (app.root.querySelector('.sheet-wrap')) return false;
  app.root.insertAdjacentHTML('beforeend', revealSheet(s, app.reducedMotion()));
  (app.root.querySelector('[data-sheet="rk-reveal"] .btn-primary') as HTMLElement | null)?.focus({ preventScroll: true });
  return true;
}

registerAction('rk-reveal', (app) => {
  showReveal(app);
});
registerAction('rk-reveal-close', (app) => {
  const s = app.data;
  // the ladder steps the placing rack's peak earned are paid here, once, when the rank becomes visible
  const paid: V12Claim | null = stepsDue(s).length ? collectSteps(s) : null;
  if (s.ranked.placedId) s.ext[REVEAL_KEY] = s.ranked.placedId;
  app.persist();
  app.root.querySelector('[data-sheet="rk-reveal"]')?.remove();
  if (paid && paid.levelUp && (paid.levelUp.levels.length || paid.levelUp.stars) && app.screen !== 'results') {
    app.root.insertAdjacentHTML('beforeend', levelUpSheet({ levelUp: paid.levelUp } as ResultSummary, s.xp));
  }
  const r = s.lastResult;
  const card = app.root.querySelector('.rk-res');
  if (app.screen === 'results' && r && card) {
    app.root.querySelector('.rk-sres')?.remove();
    card.outerHTML = rankedResult(s, r);
  }
  else app.render();
  // anything held back behind the reveal (a level-up) shows now
  if (app.screen === 'results') showLevelUp(app);
});

registerHook('screen-render', (p: { screen: string; app: PluginHost }) => {
  const { screen, app } = p;
  const s = app.data;
  if (screen === 'ranked') {
    showReveal(app);
    return;
  }
  if (screen !== 'results') return;
  const r = s.lastResult;
  const k = r?.ranked;
  if (!r || !k) return;
  if (revealPending(s) && k.matchId === s.ranked.placedId) {
    showReveal(app);
    return;
  }
  // division and rank promotions get a small toast, once per result
  if (k.rated && !k.placement && s.ext[TOAST_KEY] !== r.id) {
    const a = rankInfo(k.after);
    const b = rankInfo(k.before);
    if (rankOrder(k.after) > rankOrder(k.before)) {
      s.ext[TOAST_KEY] = r.id;
      app.persist();
      app.toast(a.index > b.index ? `Rank up: ${a.label}` : `Division up: ${a.label}`);
    }
  }
});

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
  else if (down) lines.push(`Down to ${esc(a.label)}. Rewards and peak stay yours.`);
  else lines.push(a.toNext === null ? 'Top rank' : `${a.toNext} to ${esc(a.next!.label)}`);
  lines.push(mile);
  if (k.promoted.length && !k.placement) lines.push(`Rewards: ${k.promoted.map((id) => rewardNames(rankById(id)).join(' + ')).join(', ')}`);
  const delta = k.placement ? '' : `<span class="rk-delta tnum ${up ? 'up' : 'down'}" aria-label="Rating ${up ? 'up' : 'down'} ${Math.abs(k.delta)}">${up ? '+' : '−'}${Math.abs(k.delta)}</span>`;
  const range = k.placement ? '' : `<span class="tnum rk-after">${k.before} → <b>${k.after}</b></span>`;
  const bar = a.div === 0 ? '' : `<span class="bar rk-bar" aria-hidden="true" style="--p:${(a.pct / 100).toFixed(3)}"><i></i></span>`;
  return `<section class="card rk-res${rankUp ? ' promo' : divUp ? ' dpromo' : ''}" style="${rc(a.rank)}" aria-label="Ranked result">
    ${rankUp ? `<span class="rk-ribbon">Rank up</span>` : ''}
    <div class="rk-res-top"><span class="rk-emb${rankUp ? ' pop' : ''}">${rankEmblem(a.rank.id, rankUp ? 72 : 56)}</span><div class="rk-res-id"><span class="kicker">${k.placement ? 'Placed' : 'Rank'}</span><b class="rk-res-big">${esc(a.rank.name)}${a.divName ? ` <span class="rk-rn">${a.divName}</span>` : ''}</b>${a.div === 0 ? '' : divPips(4 - a.div)}</div>${delta}</div>
    ${range ? `<div class="rk-res-rng">${range}</div>` : `<div class="rk-res-rng"><span class="tnum rk-after"><b>${k.after}</b> rating</span></div>`}
    ${bar}
    <ul class="rk-res-lines">${lines.map((l) => `<li>${l}</li>`).join('')}${milestone}</ul>
  </section>${seasonBlock}`;
}

registerSlot('results-top', (s, r) => (r && r.mode === 'ranked' ? rankedResult(s, r) : ''));
registerSlot('results-detail', (s, r) => (r && r.mode === 'ranked' && s.ranked.lossStreak >= 3 ? warmup(s) : ''));
registerSlot('results-primary', (s, r) => (r && r.mode === 'ranked' && rankedUnlocked(s) ? `<button class="btn btn-primary" data-act="rk-next">${icon('play')}Play next</button>` : ''));
registerSlot('results-links', (_s, r) => (r && r.mode === 'ranked' ? `<button class="btn btn-ghost btn-sm" data-act="nav:ranked">${icon('star')}Ladder</button>` : ''));

// test + debug surface
export const __ranked = { ensurePending, pendingOk, rankedUnlocked, newRanked, PROFILES, rankedResult, rankedScreen, revealSheet };
