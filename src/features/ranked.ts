/**
 * Ranked Rivals: a separate offline 8-ball ladder against calibrated, fixed-skill cast members.
 *
 * - Unlocks after the first finished eligible rack.
 * - Five placement racks (K 48), then K 24. Rating floor 450.
 * - The next pairing is committed to the save before play (id, opponent, seed, breaker, starting
 *   rating), so a reload never rerolls it. Leaving before the first shot costs nothing.
 * - Settlement lives in game/economy (settleRanked) under the rack's result id: no double credit.
 */
import { registerScreen, registerAction, registerSlot, type PluginHost } from '../ui/plugins';
import type { SaveData, ResultSummary, RankedPending } from '../game/save';
import { newRanked } from '../game/save';
import { RATING, TIERS, MILESTONES, tierOf, nextTier, expected, difficultyLabel, type Tier } from '../game/rating';
import { pickOpponent, profile, PROFILES } from '../game/ranked';
import { rival, item } from '../game/data';
import { art } from '../art';
import { icon } from '../ui/icons';
import { esc } from '../ui/screens';
import './ranked.css';

export const RANKED_RULES = 'Standard 8-ball: call the 8, ball in hand on fouls, early 8 loses';

export function rankedUnlocked(s: SaveData): boolean {
  return s.stats.racks >= 1 || s.ranked.games > 0;
}

function placed(s: SaveData): boolean {
  return s.ranked.placement >= RATING.placementRacks;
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
  const pick = pickOpponent(rk.rating, rk.games, rk.recent, seed);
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

function tierBadge(t: Tier, cls = ''): string {
  return `<span class="rk-tier ${cls} t-${t.id}" style="--tc:${t.color}" aria-label="${t.name} tier"><i aria-hidden="true"></i>${t.name}</span>`;
}

function nextMilestone(steps: number): { steps: number; item: string } | null {
  return MILESTONES.find((m) => m.steps > steps) ?? null;
}

function standing(s: SaveData): string {
  const rk = s.ranked;
  if (!placed(s)) {
    const dots = Array.from({ length: RATING.placementRacks }, (_, i) => {
      const h = rk.history.slice(0, rk.placement)[i];
      return `<i class="pd${h ? (h.r === 'W' ? ' w' : ' l') : ''}" aria-hidden="true"></i>`;
    }).join('');
    return `<div class="rk-stand"><span class="kicker">Placement</span><b class="tnum">${rk.placement} / ${RATING.placementRacks}</b><span class="rk-dots">${dots}</span><small class="muted">Your rank appears after ${RATING.placementRacks} racks. Every tier you reach pays out then.</small></div>`;
  }
  const t = tierOf(rk.rating);
  const nt = nextTier(rk.rating);
  const span = nt ? nt.min - t.min : 1;
  const pct = nt ? Math.max(0, Math.min(100, ((rk.rating - t.min) / span) * 100)) : 100;
  return `<div class="rk-stand">${tierBadge(t, 'lg')}<b class="tnum rk-rating">${rk.rating}</b><span class="bar" role="progressbar" aria-valuenow="${rk.rating}" aria-valuemin="${t.min}" aria-valuemax="${nt?.min ?? rk.rating}"><i style="width:${pct.toFixed(1)}%"></i></span><small class="muted tnum">${nt ? `${nt.min - rk.rating} to ${nt.name}` : 'Top tier reached'} · peak ${rk.peak}</small></div>`;
}

function pairingCard(s: SaveData): string {
  const p = s.ranked.pending;
  if (p && !pendingOk(p)) {
    return `<section class="card rk-pair rk-broken" aria-label="Pairing unavailable"><span class="kicker">Pairing unavailable</span><p>This saved pairing can't be loaded on this version. Nothing was rated.</p><button class="btn btn-primary" data-act="rk-recover">${icon('retry')}Find a new opponent</button></section>`;
  }
  if (!p) return '';
  const pr = profile(p.profileId)!;
  const rv = rival(pr.rival);
  const e = expected(s.ranked.rating, p.oppRating);
  const d = difficultyLabel(e);
  const live = s.live && s.live.mode === 'ranked' && s.live.ranked?.matchId === p.matchId ? s.live : null;
  const started = !!live && live.core.shotNo > 0;
  return `<section class="card rk-pair" aria-label="Next opponent">
    <span class="avatar xl" style="background-image:url('${art(rv.portrait)}')"></span>
    <div class="rk-pair-info"><span class="kicker">${started ? 'Rack in progress' : 'Next opponent'}</span><b class="rk-name">${esc(rv.name)}</b><span class="muted small">${esc(pr.style)}</span>
      <span class="rk-meta"><span class="rk-diff d-${d.cls}">${d.label}</span><span class="muted small tnum">Rated ${p.oppRating} · ${Math.round(e * 100)}% win chance</span></span>
      <span class="muted small">${p.breaker === 0 ? 'You break' : `${esc(rv.name)} breaks`} · ${p.placement ? 'placement rack' : 'rated rack'}</span>
    </div>
    <button class="btn btn-primary rk-play" data-act="rk-play">${icon('play')}${started ? 'Resume rack' : 'Play ranked rack'}</button>
  </section>`;
}

function warmup(s: SaveData): string {
  if (s.ranked.lossStreak < 3) return '';
  return `<section class="card rk-warm" aria-label="Warm up"><span class="kicker">${s.ranked.lossStreak} losses in a row</span><p>A short warm-up often turns it round. Your rating waits for you.</p><div class="row"><button class="btn btn-secondary" data-act="nav:academy">${icon('cap')}Academy drill</button><button class="btn btn-secondary" data-act="practice">${icon('cue')}Free practice</button></div></section>`;
}

function milestoneTrack(s: SaveData): string {
  const st = s.ranked.steps;
  const nm = nextMilestone(st);
  const max = MILESTONES[MILESTONES.length - 1].steps;
  const nodes = MILESTONES.map((m) => {
    const it = item(m.item);
    const got = s.ranked.stepRewards.includes(m.steps);
    return `<li class="${got ? 'got' : ''}" style="--at:${((m.steps / max) * 100).toFixed(1)}%"><b class="tnum">${m.steps}</b><span>${esc(it?.name ?? m.item)}</span></li>`;
  }).join('');
  return `<section class="card rk-mile" aria-label="Ranked Milestones"><div class="rk-h"><span class="kicker">Ranked Milestones</span><span class="tnum small">${st} steps</span></div>
    <div class="rk-track"><span class="bar"><i style="width:${Math.min(100, (st / max) * 100).toFixed(1)}%"></i></span><ol>${nodes}</ol></div>
    <small class="muted">${nm ? `${nm.steps - st} to ${esc(item(nm.item)?.name ?? '')}. ` : 'Every Milestone reward earned. '}Win +2, completed loss +1. Steps never go down.</small></section>`;
}

function ladder(s: SaveData): string {
  const rows = TIERS.map((t) => {
    const got = s.ranked.tiers.includes(t.id);
    const names = t.rewards.map((r) => (r.startsWith('trophy-') ? 'Club display trophy' : item(r)?.name ?? r)).join(' + ');
    return `<li class="${got ? 'got' : ''}">${tierBadge(t)}<span class="tnum muted small">${t.min}+</span><span class="small">${esc(names)}</span>${got ? icon('check') : ''}</li>`;
  }).join('');
  return `<section class="card rk-ladder" aria-label="Tiers"><div class="rk-h"><span class="kicker">Tiers · first promotion rewards</span></div><ul>${rows}</ul><small class="muted">Rewards and your peak stay yours if your rating drops.</small></section>`;
}

function history(s: SaveData): string {
  const h = s.ranked.history.slice().reverse();
  if (!h.length) return '';
  const rows = h
    .map((x) => {
      const pr = profile(x.opp);
      const name = pr ? rival(pr.rival).name : 'Opponent';
      const d = x.after - x.before;
      return `<li><span class="rk-r r-${x.r}">${x.r === 'C' ? 'C' : x.r}</span><span>${esc(name)} <small class="muted tnum">${x.oppRating}</small></span><span class="tnum ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : ''}${d}</span></li>`;
    })
    .join('');
  return `<details class="card rk-hist"><summary>Last ${h.length} result${h.length > 1 ? 's' : ''}</summary><ul>${rows}</ul></details>`;
}

function rankedScreen(app: PluginHost): string {
  const s = app.data;
  const top = `<div class="top-bar"><button class="icon-btn" data-act="nav:home" aria-label="Back">${icon('back')}</button><h1 class="screen-title">Ranked Rivals</h1><button class="icon-btn" data-act="rk-rules" aria-label="Ranked rules">${icon('info')}</button></div>`;
  if (!rankedUnlocked(s)) {
    return `<div class="screen ranked">${top}<div class="column"><section class="card rk-lock"><span class="kicker">Locked</span><p>Finish one Career or Quick rack to open the Ranked ladder.</p><button class="btn btn-primary" data-act="quick">${icon('play')}Quick rack</button></section></div></div>`;
  }
  return `<div class="screen ranked has-foot">${top}<div class="column">
    <section class="card rk-hero">${standing(s)}</section>
    ${warmup(s)}
    ${pairingCard(s)}
    ${milestoneTrack(s)}
    ${ladder(s)}
    ${history(s)}
  </div></div>`;
}

function rulesSheet(): string {
  return `<div class="sheet-wrap" data-sheet="rk-rules"><div class="card sheet rules" role="dialog" aria-modal="true" aria-label="Ranked rules">
    <h2>How Ranked works</h2>
    <ul>
      <li><b>Fair opponents.</b> Every Ranked rival plays at a fixed, measured skill in their own style. Nobody misses on purpose or gets lucky on purpose.</li>
      <li><b>Placement.</b> Your first ${RATING.placementRacks} racks move your rating faster. Your tier, and every tier reward up to it, arrives after the fifth.</li>
      <li><b>Rating.</b> You start at ${RATING.start}. Beating a stronger player earns more; losing to one costs less. It never drops below ${RATING.floor}.</li>
      <li><b>Pairing.</b> The next opponent is set before you play and shown with an honest difficulty. Leaving before anyone shoots costs nothing and keeps the pairing.</li>
      <li><b>Conceding.</b> A confirmed concession is a rated loss with no Milestone step.</li>
      <li><b>Milestones.</b> +2 per win, +1 per completed loss. They never go down.</li>
      <li><b>Awards.</b> Coins and XP pay exactly as in any rack. Ranked wins don't count toward Career rivals.</li>
    </ul>
    <button class="btn btn-primary" data-act="rk-close">Got it</button>
  </div></div>`;
}

function play(app: PluginHost): void {
  const s = app.data;
  if (!rankedUnlocked(s)) return;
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
  (app.root.querySelector('[data-sheet="rk-rules"] [data-act="rk-close"]') as HTMLElement | null)?.focus();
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

// ---------------------------------------------------------------- home + results slots
registerSlot('home-play', (s) => {
  if (!rankedUnlocked(s)) return '';
  const rk = s.ranked;
  const sub = placed(s) ? `${tierOf(rk.rating).name} · ${rk.rating}` : rk.placement ? `Placement ${rk.placement}/${RATING.placementRacks}` : 'New · 5 placement racks';
  const t = tierOf(rk.rating);
  return `<button class="card rk-home" data-act="nav:ranked" style="--tc:${placed(s) ? t.color : '#49e4d2'}"><span class="rk-home-ico" aria-hidden="true">${icon('trophy')}</span><span class="rk-home-txt"><span class="kicker">Ranked Rivals</span><b>${esc(sub)}</b><small class="muted">${rk.pending && pendingOk(rk.pending) ? `Next: ${esc(rival(profile(rk.pending.profileId)!.rival).name)} · ${esc(rk.pending.label)}` : 'Fair, rated racks against the cast'}</small></span>${icon('right')}</button>`;
});

function rankedResult(s: SaveData, r: ResultSummary): string {
  const k = r.ranked;
  if (!k) return '';
  const up = k.delta >= 0;
  const promoted = k.promoted.length ? TIERS.find((t) => t.id === k.promoted[k.promoted.length - 1])! : null;
  const after = tierOf(k.after);
  const nt = nextTier(k.after);
  let line: string;
  if (k.placement && !k.placed) line = `Placement ${k.placementDone} / ${RATING.placementRacks} · your rank appears after rack ${RATING.placementRacks}`;
  else if (k.placed) line = `Placement complete · placed ${after.name}`;
  else if (promoted) line = `Promoted to ${promoted.name}`;
  else line = nt ? `${nt.min - k.after} to ${nt.name}` : 'Top tier';
  const nm = nextMilestone(k.stepsAfter);
  const mile = k.stepsAfter > k.stepsBefore ? `Milestones ${k.stepsBefore} → ${k.stepsAfter}${nm ? ` · ${nm.steps - k.stepsAfter} to ${esc(item(nm.item)?.name ?? '')}` : ''}` : r.outcome === 'conceded' ? 'No Milestone step for a concession' : `Milestones ${k.stepsAfter}`;
  const showTier = !k.placement || k.placed;
  return `<section class="card rk-res${promoted ? ' promo' : ''}" aria-label="Ranked result">
    <div class="rk-res-top">${showTier ? tierBadge(after) : '<span class="kicker">Placement</span>'}<span class="rk-delta tnum ${up ? 'up' : 'down'}" aria-label="Rating ${up ? 'up' : 'down'} ${Math.abs(k.delta)}">${up ? '+' : '−'}${Math.abs(k.delta)}</span><span class="tnum rk-after">${k.before} → <b>${k.after}</b></span></div>
    <ul class="rk-res-lines"><li>${esc(line)}</li><li>${mile}</li>${k.promoted.length ? `<li>Rewards: ${k.promoted.map((id) => TIERS.find((t) => t.id === id)!.rewards.map((x) => (x.startsWith('trophy-') ? 'Club trophy' : item(x)?.name ?? x)).join(' + ')).join(', ')}</li>` : ''}${k.milestones.length ? `<li>Milestone reward: ${k.milestones.map((m) => esc(item(m)?.name ?? m)).join(', ')}</li>` : ''}</ul>
  </section>`;
}

registerSlot('results-top', (s, r) => (r && r.mode === 'ranked' ? rankedResult(s, r) : ''));
registerSlot('results-detail', (s, r) => (r && r.mode === 'ranked' && s.ranked.lossStreak >= 3 ? warmup(s) : ''));
registerSlot('results-primary', (s, r) => (r && r.mode === 'ranked' && rankedUnlocked(s) ? `<button class="btn btn-primary" data-act="rk-next">${icon('play')}Play next</button>` : ''));
registerSlot('results-links', (_s, r) => (r && r.mode === 'ranked' ? `<button class="btn btn-ghost btn-sm" data-act="nav:ranked">${icon('trophy')}Ladder</button>` : ''));

// test + debug surface
export const __ranked = { ensurePending, pendingOk, rankedUnlocked, newRanked, PROFILES };
