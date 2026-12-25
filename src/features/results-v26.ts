/**
 * V26 Results (workstream D). The match story first (a face-off strip with portraits and the ball tally), then the
 * payout itemized line by line into the coin tile, one merged level-and-venue progress card, the feature card and
 * the next action. Every slot() and data-act of the old resultsScreen (screens.ts) is kept, so the ranked card,
 * the recording card, tours and the shop links render here unchanged.
 *
 * Motion: the hero (headline, face-off, gain tiles) is on screen at frame 0 (transform-only entrances). Later
 * parts fade in from CSS keyframes that start at mount and are not direct children of `.column`, so the generic
 * `.enter` cascade never restarts them. The timeline (ledger count, XP fill, level pop, coin flight) is one-shot JS
 * (`playResults`), driven from the screen-render hook; it reports its settle point to celebrate.ts, which the sheet
 * director (sheet-queue.ts) waits for. Under Reduced Motion, or on a redraw of the same result, the end state shows.
 */
import { registerHook, slot, type PluginHost } from '../ui/plugins';
import type { SaveData, ResultSummary, LiveMatch } from '../game/save';
import { rival, venue, item, cup, goal, night, TRACKS, type Item } from '../game/data';
import * as economy from '../game/economy';
import { goalView, suggestedGoal, nextVenue, levelInfo, masteryInfo, masteryStars } from '../game/economy';
import { art, bg } from '../art';
import { icon } from '../ui/icons';
import { esc, swatch } from '../ui/screens';
import { audio } from '../audio/engine';
import { haptic, HAPTIC } from '../ui/haptics';
import { coinFlight, countTo, bump, burst, markSettle, holdSettle, markCue, flightMs, holdHero, confetti } from './celebrate';
import './results-v26.css';

// ---------------------------------------------------------------- rack facts (the face-off and stat chips)
/** what the rack itself did, captured when it settles (memory only: a reload shows Results without the tally) */
export interface RackFacts {
  /** balls cleared per side: the group balls down, plus the 8 for the side it won the rack for */
  you: number;
  them: number;
  bestRun: number;
  pots: number;
  fouls: number;
  /** which side the 8 is counted for (0 you, 1 them, -1 not down or no winner) */
  eight: -1 | 0 | 1;
  /** how an 8 settled it when that is not a plain clearance ('8 early', 'Wrong pocket', 'Foul on the 8', 'Golden break') */
  why: string;
}
const facts = new Map<string, RackFacts>();

/** pure: a short cause line for how the rack ended (empty for a plain clearance, a concession or no result) */
export function rackCause(reason: string | null | undefined): string {
  switch (reason) {
    case 'early-8':
      return '8 early';
    case 'wrong-pocket':
      return 'Wrong pocket';
    case '8-on-foul':
      return 'Foul on the 8';
    case 'golden-break':
      return 'Golden break';
    default:
      return '';
  }
}

/**
 * pure: the tally and stats of a finished rack from its live state. Your side is your own pots (the same number as
 * the Pots chip, V27), theirs is their group's balls down, and the 8 counts for the side it decided the rack for, so
 * a loss on an early 8 reads 4-7 beside a "4 Pots" chip, never 6-6.
 */
export function rackFacts(l: LiveMatch | null | undefined): RackFacts | null {
  const c = l?.core;
  if (!c?.balls || !c.stats) return null;
  const down = (g: 'solid' | 'stripe' | null): number => (g ? c.balls.filter((b) => !b.on && b.n !== 0 && b.n !== 8 && (g === 'solid' ? b.n < 8 : b.n > 8)).length : 0);
  const g1 = c.rules?.groups?.[1] ?? null;
  const res = c.result;
  const decided = !!res && res.reason !== 'conceded' && res.reason !== 'restart' && (res.winner === 0 || res.winner === 1);
  const eightDown = c.balls.some((b) => b.n === 8 && !b.on);
  const eight: -1 | 0 | 1 = decided && eightDown ? (res!.winner as 0 | 1) : -1;
  const you = (c.stats.playerPots | 0) + (eight === 0 ? 1 : 0);
  const them = (g1 ? down(g1) : 0) + (eight === 1 ? 1 : 0);
  return { you, them, bestRun: c.stats.bestRun | 0, pots: c.stats.playerPots | 0, fouls: c.stats.fouls | 0, eight, why: decided ? rackCause(res!.reason) : '' };
}
export const factsFor = (id: string): RackFacts | null => facts.get(id) ?? null;
registerHook('rack-settled', (p: { summary: ResultSummary; live: LiveMatch }) => {
  const f = rackFacts(p.live);
  if (f && p.summary?.id) {
    facts.set(p.summary.id, f);
    if (facts.size > 6) facts.delete(facts.keys().next().value as string);
  }
});

// ---------------------------------------------------------------- the payout ledger
export interface LedgerLine {
  key: string;
  label: string;
  coins: number;
}
/**
 * pure: where a result's coins came from, line by line. The lines always sum to `r.coins`: the base award (the
 * rack, the drill, the Night tiers) is what is left after the itemized extras (levels, Mastery stars, the first
 * cup title, ladder steps).
 */
export function payoutLedger(r: ResultSummary): LedgerLine[] {
  const extra: LedgerLine[] = [];
  const lu = r.levelUp;
  if (lu) {
    for (const l of lu.levels) if (l.coins > 0) extra.push({ key: `lv${l.level}`, label: `Level ${l.level}`, coins: l.coins });
    if (lu.stars && lu.starCoins > 0) extra.push({ key: 'star', label: lu.stars > 1 ? `Club Mastery ×${lu.stars}` : 'Club Mastery star', coins: lu.starCoins });
  }
  if (r.cupBonus > 0) extra.push({ key: 'cup', label: 'First title', coins: r.cupBonus });
  const steps = r.ranked?.v12?.steps ?? [];
  const stepCoins = steps.reduce((a, p) => a + (p.coins || 0), 0);
  if (stepCoins > 0) extra.push({ key: 'ladder', label: steps.length > 1 ? `Ladder steps ×${steps.length}` : 'Ladder step', coins: stepCoins });
  let sum = extra.reduce((a, x) => a + x.coins, 0);
  // never itemize more than was paid (a source already folded elsewhere): trim from the end
  while (sum > r.coins && extra.length) {
    const x = extra.pop()!;
    sum -= x.coins;
  }
  const base = r.coins - sum;
  const won = r.outcome === 'win' || r.outcome === 'cleared';
  const baseLabel = r.kind === 'lesson' ? (won ? 'Drill cleared' : 'Drill attempt') : r.kind === 'night' ? 'Night tiers' : won ? 'Rack win' : 'Rack played';
  return base > 0 ? [{ key: 'base', label: baseLabel, coins: base }, ...extra] : extra;
}

/** pure: compact coins for tight tiles (1,250 stays whole; 125k and 1.2M above 99,999) */
export function compact(n: number): string {
  const a = Math.abs(n);
  if (a < 100000) return n.toLocaleString('en-US');
  if (a < 1e6) return `${Math.round(n / 1000)}k`;
  return `${(n / 1e6).toFixed(a < 1e7 ? 2 : 1).replace(/\.?0+$/, '')}M`;
}

// ---------------------------------------------------------------- pieces
type NextReward = { coins: number; item?: string } | null;
/** F's nextLevelReward when economy provides it (read through the namespace so this compiles without it) */
function nextLevelReward(level: number): NextReward {
  const f = (economy as unknown as { nextLevelReward?: (l: number) => NextReward }).nextLevelReward;
  try {
    return typeof f === 'function' ? f(level) : null;
  } catch {
    return null;
  }
}
const TIER = ['No stars', 'Bronze', 'Silver', 'Gold'];
const starRow = (n: number, of = 3) => `<span class="stars" aria-label="${n} of ${of} stars">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : ''}">★</i>`).join('')}</span>`;

/** the trophy lift (a cup raised under a spotlight): inline SVG, no raster */
export const TROPHY_SVG = `<svg class="rv-trophy" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="rvtg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset=".45" stop-color="#ffc45f"/><stop offset="1" stop-color="#b7701f"/></linearGradient></defs><path d="M20 8h24v10c0 9-5 16-12 16S20 27 20 18z" fill="url(#rvtg)"/><path d="M20 12h-7c0 8 4 12 9 13M44 12h7c0 8-4 12-9 13" fill="none" stroke="#e7a23c" stroke-width="3" stroke-linecap="round"/><path d="M28 34h8v8h-8z" fill="#d08a2c"/><path d="M21 44h22l2 8H19z" fill="url(#rvtg)"/><rect x="16" y="52" width="32" height="5" rx="1.5" fill="#7a4a1c"/><path d="M25 13c1 6 3 10 6 12" fill="none" stroke="#fffbe8" stroke-width="2" stroke-linecap="round" opacity=".7"/></svg>`;

/** the merged progress card: level badge with its ring, one XP bar, the next level's reward, the next venue */
function progressCard(r: ResultSummary): string {
  if (!r.xp) return '';
  const lv = levelInfo(r.xpAfter);
  const nv = r.kind === 'rack' ? nextVenue(r.xpAfter) : null;
  const venueBit = nv
    ? `<span class="rv-venue" title="${esc(nv.name)}"><span class="rv-vthumb" style="background:${bg(nv.art)};background-size:cover;background-position:center"></span><small><b>${esc(nv.name)}</b><span class="tnum">${compact(nv.xp - r.xpAfter)} XP</span></small></span>`
    : '';
  if (lv.next === null) {
    const m = masteryInfo(r.xpAfter);
    const to = Math.max(0, Math.min(1, m.into / m.need));
    const from = masteryStars(r.xpBefore) < m.stars ? 0 : Math.max(0, Math.min(1, (m.into - (r.xpAfter - r.xpBefore)) / m.need));
    return `<section class="card rv-prog lv-strip mastery" data-rv-from="${from.toFixed(3)}" data-rv-to="${to.toFixed(3)}"><span class="rv-badge tnum" style="--p:${to.toFixed(3)}"><b data-rv-lv>${lv.level}</b></span><span class="rv-pt"><b class="rv-pt-h tnum">${icon('star')}Club Mastery${m.stars ? ` · ${m.stars} ${m.stars === 1 ? 'star' : 'stars'}` : ''}</b><span class="rv-bar"><i class="rv-fill" style="transform:scaleX(${to.toFixed(3)})"></i></span><small class="rv-pt-sub tnum">${(m.need - m.into).toLocaleString()} XP to the next star</small></span>${venueBit}</section>`;
  }
  const span = Math.max(1, lv.next - lv.start);
  const before = r.levelBefore ?? lv.level;
  const up = (r.levelAfter ?? lv.level) > before;
  const to = Math.max(0, Math.min(1, (r.xpAfter - lv.start) / span));
  // the bar's start for this result: where the XP stood inside the level it began in
  const b0 = levelInfo(r.xpBefore);
  const from = up ? (b0.next === null ? 0 : Math.max(0, Math.min(1, (r.xpBefore - b0.start) / Math.max(1, b0.next - b0.start)))) : Math.max(0, Math.min(1, (r.xpBefore - lv.start) / span));
  const nr = nextLevelReward(lv.level + 1);
  const nrIt = nr?.item ? item(nr.item) : undefined;
  const reward = nr && (nr.coins || nrIt) ? `<span class="rv-next tnum" title="Level ${lv.level + 1} reward">${nrIt ? `<span class="rv-next-sw">${swatch(nrIt)}</span>` : '<i class="coin sm" aria-hidden="true"></i>'}<b>Lv ${lv.level + 1}</b>${nr.coins ? `<span>+${compact(nr.coins)}</span>` : ''}</span>` : '';
  const left = `${(lv.next - r.xpAfter).toLocaleString()} XP to level ${lv.level + 1}`;
  return `<section class="card rv-prog lv-strip${up ? ' up' : ''}" data-rv-from="${from.toFixed(3)}" data-rv-to="${to.toFixed(3)}"${up ? ` data-rv-up="${before}"` : ''}><span class="rv-badge tnum" style="--p:${to.toFixed(3)}"><b data-rv-lv>${lv.level}</b></span><span class="rv-pt"><b class="rv-pt-h tnum" data-rv-head>${up ? 'Level up!' : `Level ${lv.level}`}</b><span class="rv-bar"><i class="rv-fill" style="transform:scaleX(${to.toFixed(3)})"></i><i class="rv-flash" aria-hidden="true"></i></span><small class="rv-pt-sub tnum"${up ? ` data-rv-pre="${esc(b0.next === null ? 'Level progress' : `Filling to level ${before + 1}`)}"` : ''}>${left}</small></span>${reward}${venueBit}</section>`;
}

/** player and rival portraits, the ball tally and the outcome */
function faceOff(r: ResultSummary, won: boolean): string {
  if (r.kind !== 'rack') return '';
  const rv = r.rivalId ? rival(r.rivalId) : null;
  const f = factsFor(r.id);
  const out = r.outcome === 'conceded' ? 'Conceded' : won ? 'Won' : 'Lost';
  // the 8 rides beside the number of the side it counted for, so a loss never reads as a draw
  const ball8 = (side: 0 | 1) => (f?.eight === side ? '<em class="rv-8" aria-hidden="true">8</em>' : '');
  const said = f ? `Balls down ${f.you} to ${f.them}${f.eight >= 0 ? `, the 8 counted for ${f.eight === 0 ? 'you' : esc(rv?.name ?? 'them')}` : ''}` : '';
  const tally = f ? `<b class="rv-tally tnum" aria-label="${said}"><span>${ball8(0)}${f.you}</span><i>–</i><span>${f.them}${ball8(1)}</span></b>` : '<b class="rv-tally rv-vs">VS</b>';
  const why = f?.why ? `<small class="rv-why">${esc(f.why)}</small>` : '';
  const side = (cls: string, portrait: string, name: string) => `<span class="rv-side ${cls}"><span class="rv-av" style="background-image:url('${art(portrait)}')"></span><small>${esc(name)}</small></span>`;
  return `<div class="rv-face${won ? ' won' : ''}" aria-label="You ${out.toLowerCase()}${rv ? ` against ${esc(rv.name)}` : ''}">${side('me', 'avatar_player', 'You')}<span class="rv-mid">${tally}<span class="rv-out">${out}</span>${why}</span>${rv ? side('them', rv.portrait, rv.name) : '<span class="rv-side them"></span>'}</div>`;
}

function statChips(r: ResultSummary): string {
  const f = r.kind === 'rack' ? factsFor(r.id) : null;
  if (!f) return '';
  const chip = (ico: string, n: number, label: string, cls = '') => `<li class="rv-stat${cls}">${icon(ico)}<b class="tnum">${n}</b><small>${label}</small></li>`;
  return `<ul class="rv-stats" aria-label="This rack">${chip('run', f.bestRun, 'Best run')}${chip('target', f.pots, f.pots === 1 ? 'Pot' : 'Pots')}${chip('shield', f.fouls, f.fouls === 1 ? 'Foul' : 'Fouls', f.fouls ? ' bad' : ' clean')}</ul>`;
}

function ledgerHtml(lines: LedgerLine[]): string {
  if (lines.length < 2) return '';
  return `<ol class="rv-ledger" aria-label="Coins earned">${lines.map((l, i) => `<li style="--i:${i}" data-rv-coins="${l.coins}"><span>${esc(l.label)}</span><b class="tnum">+${compact(l.coins)}</b></li>`).join('')}</ol>`;
}

// ---------------------------------------------------------------- the screen
export function resultsScreenV26(s: SaveData, r: ResultSummary, canReview = false): string {
  const rv = r.rivalId ? rival(r.rivalId) : null;
  const heroArt = r.kind !== 'rack' ? 'home_room' : venue(rv?.venue ?? 'neighborhood').art;
  const won = r.outcome === 'win' || r.outcome === 'cleared';
  const loss = r.outcome === 'loss' || r.outcome === 'missed';
  const conceded = r.outcome === 'conceded';
  const champ = !!(r.cup && r.cup.won);
  const tip = conceded ? 'Finish a rack, even a losing one, and it pays coins and XP.' : r.tip;
  const lines = payoutLedger(r);
  const gains =
    conceded && !r.coins && !r.xp
      ? ''
      : `<div class="rv-gains"><div class="rv-gain coin-tile card"><i class="coin lg" aria-hidden="true"></i><span><span class="big tnum" data-rv-count="${r.coins}">+${compact(r.coins)}</span><span class="lbl">Coins</span></span></div><div class="rv-gain xp-tile card"><i class="xp lg" aria-hidden="true">XP</i><span><span class="big tnum" data-rv-count="${r.xp}">+${compact(r.xp)}</span><span class="lbl">XP</span></span></div></div>${ledgerHtml(lines)}`;
  // one feature card: the trophy for a champion, then the newest reward, venue, level, next venue
  const earnedItems = r.earned.map((e) => item(e)).filter(Boolean) as Item[];
  let feature = '';
  let featureAct = '';
  if (champ) {
    const c = cup(r.cup!.id)!;
    const cueIt = earnedItems.find((i) => i.slot === 'cue');
    feature = `<div class="card feature hl rv-feature rv-champ-card"><span class="rv-trophy-wrap">${TROPHY_SVG}</span><div class="hero-text"><span class="kicker">Champion · ${esc(c.name)}</span><b>${esc(c.trophyName)}</b><span class="muted small">${r.cupBonus ? `+${r.cupBonus.toLocaleString()} first-title coins` : 'Title won again'}${cueIt ? ` · ${esc(cueIt.name)} cue` : ''}</span></div></div>`;
    if (cueIt) featureAct = `<button class="btn btn-secondary" data-act="equip-earned:${cueIt.id}">Equip ${esc(cueIt.name)}</button>`;
  } else if (earnedItems.length) {
    const it = earnedItems.find((i) => i.slot === 'cue') ?? earnedItems[0];
    feature = `<div class="card feature hl rv-feature"><div class="hero-art">${swatch(it)}</div><div class="hero-text"><span class="kicker">${r.decor ? 'Venue complete · decor set earned' : 'New reward'}</span><b>${esc(it.name)}</b><span class="muted small">${esc(it.desc)}${earnedItems.length > 1 ? ` · +${earnedItems.length - 1} more` : ''}</span></div></div>`;
    featureAct = it.id === 'wall-sign' ? `<button class="btn btn-secondary" data-act="apply-sign">${icon('brush')}Apply sign</button>` : `<button class="btn btn-secondary" data-act="equip-earned:${it.id}">${it.slot === 'cue' ? 'Equip' : 'Use'} ${esc(it.name)}</button>`;
  } else if (r.venueOpened) {
    const opened = (r.venuesOpened?.length ? r.venuesOpened : [r.venueOpened]).map((id) => venue(id));
    const v = opened[0];
    const more = opened.slice(1);
    feature = `<div class="card feature hl venue-new rv-feature"><span class="thumb" style="background:${bg(v.art)}"></span><div class="hero-text"><span class="kicker">${more.length ? `${opened.length} venues unlocked` : 'Venue unlocked'}</span><b>${opened.map((x) => esc(x.name)).join(' and ')}</b><span class="muted small">${esc(v.opens)}${more.map((x) => ` ${esc(x.opens)}`).join('')}</span></div></div>`;
    featureAct = opened.map((x, i) => `<button class="btn ${i ? 'btn-ghost' : 'btn-secondary'}" data-act="visit:${x.id}">Visit ${esc(x.name)} ${icon('right')}</button>`).join('');
  }
  if (r.night) {
    const nn = night(r.night.id)!;
    const tot = r.night.stars.reduce((a, b) => a + b, 0);
    if (!feature) feature = `<div class="card feature rv-feature${tot ? ' hl' : ''}"><div class="hero-text"><span class="kicker">${esc(nn.name)} · ${TIER[tot]}</span>${starRow(tot)}<span class="muted small">${r.night.stars.map((x, i) => `Encounter ${i + 1}: ${x ? 'star' : 'no star'}`).join(' · ')}</span></div></div>`;
  }
  // details: the match story's small print
  const details: string[] = [];
  if (r.night) {
    const paid = r.night.paidAfter;
    details.push(`Tiers paid: ${paid ? TIER.slice(1, paid + 1).join(', ') : 'none yet'}${r.night.paidAfter > r.night.paidBefore ? ' (new this run)' : ''}`);
  }
  if (r.cup) {
    const c = cup(r.cup.id)!;
    details.push(`${esc(c.name)}: ${r.cup.over ? (r.cup.won ? 'title won' : 'attempt over, rack awards kept') : r.cup.advanced ? 'through to the final' : `${r.cup.wins}–${r.cup.losses}`}`);
  }
  if (r.goalId && r.kind === 'rack') {
    const gv = goalView(s, r.goalId);
    if (gv) details.push(`${esc(gv.name)}: ${esc(gv.label)}`);
  }
  for (const t of r.tracks ?? []) {
    const tr = TRACKS.find((x) => x.id === t.id)!;
    details.push(`${esc(tr.name)}: ${t.before} → ${t.after}${t.tier ? ` · ${t.tier} reached` : ''}`);
  }
  for (const rec of r.records ?? []) details.push(`New personal best · ${esc(rec)}`);
  if (r.rivalFirstWin && rv) details.push(`First win over ${esc(rv.name)}`);
  if (r.badge) details.push('New badge earned');
  // primary and paths
  let primary = `<button class="btn btn-primary" data-act="again">${icon(loss ? 'retry' : 'play')}${loss && r.kind === 'rack' && !r.cup ? 'Rematch' : 'Next rack'}</button>`;
  if (r.cup && !r.cup.over) primary = `<button class="btn btn-primary" data-act="again">${icon('play')}Next cup rack</button>`;
  if (r.kind === 'night') primary = `<button class="btn btn-primary" data-act="again">${icon('retry')}Play again</button>`;
  if (r.kind === 'lesson') primary = r.outcome === 'cleared' ? `<button class="btn btn-primary" data-act="next-lesson">${icon('play')}Next drill</button>` : `<button class="btn btn-primary" data-act="again">${icon('retry')}Retry</button>`;
  // ONB-7: the first Results stays simple (no goal pin until the second rack)
  const sg = suggestedGoal(s);
  if (!featureAct && !s.pin && sg && r.kind === 'rack' && s.stats.racks >= 2) featureAct = `<button class="btn btn-secondary" data-act="pin:${sg}" aria-label="Pin goal: ${esc(goal(sg)!.name)}. Home tracks it">${icon('target')}Set goal: ${esc(goal(sg)!.name)}</button>`;
  const clubPrice = item('cue-club-colors')?.price ?? 200;
  if (!featureAct && s.coins >= clubPrice && !s.owned.includes('cue-club-colors')) featureAct = `<button class="btn btn-secondary" data-act="buy-equip:cue-club-colors">Buy Club Colors cue · ${clubPrice}</button>`;
  const head = champ ? 'Champion' : r.kind === 'rack' ? (r.outcome === 'win' ? 'Victory' : conceded ? 'Rack conceded' : 'Good game') : r.title;
  const progress = details.length
    ? `<section class="card progress-card rv-story"><h2 class="pc-h">This ${r.kind === 'lesson' ? 'drill' : r.kind === 'night' ? 'Night' : 'rack'}</h2><ul>${details.slice(0, 4).map((d) => `<li>${d}</li>`).join('')}</ul>${details.length > 4 ? `<details><summary>${details.length - 4} more</summary><ul>${details.slice(4).map((d) => `<li>${d}</li>`).join('')}</ul></details>` : ''}<p class="muted small tip rv-tip">${esc(tip)}</p></section>`
    : `<p class="muted small center tip rv-tip">${esc(tip)}</p>`;
  const back = r.kind === 'night' ? `<button class="btn btn-ghost btn-sm" data-act="nav:nights">${icon('star')}Nights</button>` : r.kind === 'lesson' ? `<button class="btn btn-ghost btn-sm" data-act="nav:academy">${icon('cap')}Academy</button>` : `<button class="btn btn-ghost btn-sm" data-act="nav:career">${icon('trophy')}Career</button>`;
  const review = canReview && r.kind !== 'night' && !conceded ? `<button class="btn btn-ghost btn-sm" data-act="review">${icon('replay')}Replay</button>` : '';
  const mood = champ ? 'mood-win rv-champ' : won ? 'mood-win' : loss ? 'mood-loss' : 'mood-even';
  const wallet = r.coins > 0 ? `<span class="res-wallet rv-wallet tnum" role="img" aria-label="${s.coins.toLocaleString()} coins"><i class="coin" aria-hidden="true"></i><span class="res-wallet-n" aria-hidden="true">${compact(s.coins)}</span></span>` : '';
  const detail = slot('results-detail', s, r);
  const watch = detail ? `<div class="rv-detail">${detail.includes('rec-card') ? `<h3 class="rv-h">${icon('replay')}Watch again</h3>` : ''}${detail}</div>` : '';
  const kicker = r.kind === 'rack' ? (r.mode === 'cup' ? (champ ? 'Cup final' : 'Cup rack') : rv ? `vs ${rv.name}` : 'Rack') : r.kind === 'lesson' ? 'Academy' : 'Club Night';
  return `<div class="screen results rv26 has-foot ${mood}" data-rv="${esc(r.id)}"><div class="column">
    <div class="hero rv-hero" style="--rv-art:${bg(heroArt)}">${won ? '<i class="res-rays rv-rays" aria-hidden="true"></i>' : ''}<i class="rv-spot" aria-hidden="true"></i>${wallet}<div class="res-head rv-head${won ? ' won' : ''}"><span class="kicker">${esc(kicker)}</span><h1>${esc(head)}</h1><p>${esc(r.detail)}</p></div>${faceOff(r, won)}</div>
    <div class="rv-a">${gains}${statChips(r)}</div>
    <div class="rv-b">
    ${slot('results-top', s, r)}
    ${progressCard(r)}
    ${feature}
    ${featureAct}
    ${r.daily?.length ? `<button class="btn btn-ghost daily-done" data-act="nav:quests">${icon('star')}Daily quest done · claim in Quests</button>` : ''}
    ${watch}
    ${progress}
    </div>
    <i class="rv-scrim" aria-hidden="true"></i>
  </div>
  <footer class="res-foot">${slot('results-primary', s, r) || primary}<div class="res-links rv-links">${slot('results-links', s, r)}${review}${back}<button class="btn btn-ghost btn-sm" data-act="nav:home">${icon('home2')}Home</button></div></footer>
  </div>`;
}

// ---------------------------------------------------------------- the timeline
const coinsFor = (coins: number): number => Math.min(8, 3 + Math.round(coins / 25));
let played = '';
let timers: number[] = [];
const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));

/** pure: when each ledger line lands (ms from mount) and when the ledger is done */
export function ledgerTimes(n: number): { at: number[]; end: number } {
  const at = Array.from({ length: n }, (_, i) => 320 + i * 300);
  return { at, end: n ? at[n - 1] + 300 : 320 };
}
/** pure: the level bar's plan: fill to the end of the old level, pop, then fill the remainder (or one fill) */
export function levelPlan(from: number, to: number, up: boolean): { fillMs: number; popAt: number; restMs: number; end: number } {
  const start = 480;
  if (!up) {
    const fillMs = Math.round(420 + 700 * Math.max(0.05, Math.abs(to - from)));
    return { fillMs, popAt: -1, restMs: 0, end: start + fillMs };
  }
  const fillMs = Math.round(380 + 600 * Math.max(0.1, 1 - from));
  const popAt = start + fillMs;
  const restMs = Math.round(260 + 500 * Math.max(0.05, to));
  return { fillMs, popAt, restMs, end: popAt + 280 + restMs };
}

/** play the Results timeline once for a fresh result; returns the settle point (ms) */
function playResults(app: PluginHost, sc: HTMLElement, r: ResultSummary): number {
  timers.forEach((t) => window.clearTimeout(t));
  timers = [];
  holdHero(sc.querySelector('.hero'));
  // the WAAPI card deal may fade the column's parts: the hero side stays visible from frame 0
  for (const el of sc.querySelectorAll<HTMLElement>(':scope > .column > *')) {
    for (const a of el.getAnimations?.() ?? []) {
      const kf = (a.effect as KeyframeEffect | null)?.getKeyframes?.() ?? [];
      if (!('animationName' in a) && kf.some((k) => 'opacity' in k)) a.cancel();
    }
  }
  if (sc.classList.contains('mood-win')) sc.querySelector('.hero')?.insertAdjacentHTML('beforeend', confetti(sc.classList.contains('rv-champ') ? 34 : 22));
  const coinTile = sc.querySelector<HTMLElement>('.coin-tile .big');
  const xpTile = sc.querySelector<HTMLElement>('.xp-tile .big');
  const rows = [...sc.querySelectorAll<HTMLElement>('.rv-ledger > li')];
  const { at, end: ledgerEnd } = ledgerTimes(rows.length);
  // coins: line by line into the tile (one line: a single count)
  if (coinTile) {
    coinTile.textContent = '+0';
    if (rows.length) {
      let run = 0;
      rows.forEach((li, i) => {
        const add = Number(li.dataset.rvCoins) || 0;
        const from = run;
        run += add;
        const to = run;
        later(() => {
          li.classList.add('in');
          countTo(coinTile, from, to, 260, '+');
          audio.tally();
          bump(coinTile.closest('.rv-gain'));
        }, at[i]);
      });
    } else later(() => countTo(coinTile, 0, r.coins, 700, '+'), 260);
  }
  if (xpTile) {
    xpTile.textContent = '+0';
    later(() => countTo(xpTile, 0, r.xp, 760, '+'), 300);
  }
  // level bar
  let levelEnd = 0;
  const pc = sc.querySelector<HTMLElement>('.rv-prog');
  const fill = pc?.querySelector<HTMLElement>('.rv-fill');
  if (pc && fill && typeof fill.animate === 'function') {
    const from = Number(pc.dataset.rvFrom) || 0;
    const to = Number(pc.dataset.rvTo) || 0;
    const upFrom = pc.dataset.rvUp ? Number(pc.dataset.rvUp) : NaN;
    const up = Number.isFinite(upFrom);
    const plan = levelPlan(from, to, up);
    const badge = pc.querySelector<HTMLElement>('[data-rv-lv]');
    const head = pc.querySelector<HTMLElement>('[data-rv-head]');
    const finalHead = head?.textContent ?? '';
    const lvNow = badge?.textContent ?? '';
    const sub = pc.querySelector<HTMLElement>('.rv-pt-sub');
    const ring = pc.querySelector<HTMLElement>('.rv-badge');
    const finalSub = sub?.textContent ?? '';
    const finalRing = ring?.style.getPropertyValue('--p') ?? '';
    if (up && badge && head) {
      // before the pop: the old level, no "Level up!" yet
      badge.textContent = String(upFrom);
      head.textContent = `Level ${upFrom}`;
      if (sub?.dataset.rvPre) sub.textContent = sub.dataset.rvPre;
      ring?.style.setProperty('--p', String(from));
      pc.classList.remove('up');
    }
    fill.style.transform = `scaleX(${from})`;
    const sx = (v: number) => `scaleX(${v.toFixed(3)})`;
    later(() => {
      audio.xpFill(plan.fillMs);
      fill.animate({ transform: [sx(from), sx(up ? 1 : to)] }, { duration: plan.fillMs, easing: 'cubic-bezier(0.3, 0.6, 0.3, 1)', fill: 'forwards' });
    }, 480);
    if (up) {
      later(() => {
        pc.classList.add('up', 'pop');
        if (badge) badge.textContent = lvNow;
        if (head) head.textContent = finalHead;
        if (sub) sub.textContent = finalSub;
        if (ring) ring.style.setProperty('--p', finalRing);
        burst(app.root, pc.querySelector('.rv-badge'), { n: 14, reach: 64, hue: '#ffd27a' });
        // the jingle plays once per level-up: here, as the bar crosses; the level-up sheet that follows skips it
        audio.levelUp();
        haptic(HAPTIC.levelUp);
        markCue(r.id, 'levelUp');
        fill.getAnimations().forEach((a) => a.cancel());
        fill.animate({ transform: [sx(0), sx(to)] }, { duration: plan.restMs, delay: 280, easing: 'cubic-bezier(0.3, 0.6, 0.3, 1)', fill: 'both' });
      }, plan.popAt);
    }
    levelEnd = plan.end;
  }
  // coins fly into the wallet once the ledger has counted
  let flightEnd = 0;
  const wallet = sc.querySelector<HTMLElement>('.res-wallet');
  const walletN = wallet?.querySelector<HTMLElement>('.res-wallet-n') ?? null;
  const gainCoin = sc.querySelector('.coin-tile .coin');
  if (r.coins > 0 && wallet && walletN && gainCoin) {
    const after = app.data.coins;
    const before = Math.max(0, after - r.coins);
    walletN.textContent = compact(before);
    const startAt = Math.max(1150, ledgerEnd + 80);
    const n = coinsFor(r.coins);
    flightEnd = startAt + flightMs(n);
    later(() => {
      if (!sc.isConnected) return holdSettle(r.id, false, 0, 0);
      // the sheets wait for the last coin to really land (timers and frames can run late), not for an estimate
      holdSettle(r.id, true, flightMs(n) + 1200);
      let landed = 0;
      const ok = coinFlight(app.root, gainCoin, wallet.querySelector('.coin'), n, (i, total) => {
        landed++;
        audio.coin(i);
        haptic(HAPTIC.coin);
        bump(wallet);
        if (landed === 1) countTo(walletN, before, after, 520);
        if (landed === total) {
          wallet.classList.add('full');
          walletN.textContent = compact(after);
          holdSettle(r.id, false, 0, 220);
        }
      });
      if (!ok) {
        walletN.textContent = compact(after);
        holdSettle(r.id, false, 0, 0);
      }
    }, startAt);
  }
  return Math.max(1900, ledgerEnd, levelEnd, flightEnd) + 150;
}

/** a redraw of the same result, Reduced Motion, or a hidden tab: every value in its final place */
function settleNow(sc: HTMLElement): void {
  sc.classList.add('res-calm');
  sc.querySelectorAll('.rv-ledger > li').forEach((li) => li.classList.add('in'));
}

registerHook('screen-render', (p: { screen: string; app: PluginHost }) => {
  if (p.screen !== 'results') return;
  const app = p.app;
  const r = app.data.lastResult;
  const sc = app.root.querySelector<HTMLElement>('.screen.results.rv26:not(.leaving)');
  if (!r || !sc) return;
  const fresh = played !== r.id;
  played = r.id;
  if (!fresh || app.reducedMotion() || document.hidden) {
    settleNow(sc);
    if (fresh) markSettle(r.id, 0);
    return;
  }
  markSettle(r.id, playResults(app, sc, r));
});
