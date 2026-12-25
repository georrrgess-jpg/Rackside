/**
 * District Tours: four permanent three-stop routes (two new venues plus one familiar room).
 *
 * - Each stop is one free, untimed rack under the Tour's guide cap: eligible loss 1, win 2, win
 *   with the stop's bonus 3, concession or ineligible finish 0. Stops replay forever; only the best counts.
 * - Settlement (coins, XP, bests, Tour cues and patches) happens in economy.settleRack. This file only
 *   shows facts and starts racks: it never grants anything.
 */
import { registerScreen, registerAction, registerSlot, type PluginHost } from '../ui/plugins';
import type { SaveData, ResultSummary } from '../game/save';
import { TOURS, TOUR_PATCH_TIERS, ITEMS, bonusText, rival, venue, item, tour as getTour, type Tour, type Item } from '../game/data';
import { tourOpen, tourBests, tourTotal, isVenueOpen, canPin } from '../game/economy';
import { art, bg } from '../art';
import { icon } from '../ui/icons';
import { esc, careerVenueId, screenHeader, modeTile, bottomNav } from '../ui/screens';
import { cueSvg } from '../ui/cue';
import { ruleChips, lockPill } from './v22-kit';
import './tours.css';

export const POINTS_TEXT = 'Eligible loss 1 · win 2 · win with the bonus 3 · concession or ineligible finish 0';
export const COUNTS_TEXT = 'Tour racks pay coins and XP like any rack and count for Career rival records, like Quick Rack. They do not count for Ranked.';

/** Tour selected on the detail screen (falls back to a live or last Tour rack, then the first open Tour) */
let cur: string | null = null;

export function guideLabel(t: Tour): string {
  return t.guideMax === 'full' ? 'Full guide' : 'Short guide';
}

/** the stop's Tour cue (new-venue stops only) */
export function stopCue(t: Tour, stop: number): Item | undefined {
  return ITEMS.find((i) => i.earn?.kind === 'tour' && i.earn.id === `${t.id}:${stop}`);
}
export function patches(t: Tour): { item: Item; key: 'patch' | 'silver' | 'gold'; need: string }[] {
  return [
    { item: item(`emblem-tour-${t.id}`)!, key: 'patch', need: 'Score at all three stops' },
    { item: item(`emblem-tour-${t.id}-silver`)!, key: 'silver', need: `${TOUR_PATCH_TIERS.silver}+ total points, all three stops scored` },
    { item: item(`emblem-tour-${t.id}-gold`)!, key: 'gold', need: `${TOUR_PATCH_TIERS.gold}+ total points, all three stops scored` },
  ];
}

/** Next Stop after a Tour rack: next unscored stop, else the lowest-scored stop, else null (back to the Tour) */
export function nextStop(s: SaveData, tourId: string, from: number): number | null {
  const b = tourBests(s, tourId);
  for (let k = 1; k <= 3; k++) {
    const i = (from + k) % 3;
    if (b[i] === 0) return i;
  }
  const min = Math.min(...b);
  if (min >= 3) return null;
  for (let k = 1; k <= 3; k++) {
    const i = (from + k) % 3;
    if (b[i] === min) return i;
  }
  return null;
}

const capFirst = (x: string) => x[0].toUpperCase() + x.slice(1);

function curTour(s: SaveData): Tour {
  const id = cur ?? (s.live?.mode === 'tour' ? s.live.tour?.tourId : undefined) ?? s.lastResult?.tour?.id;
  return getTour(id ?? '') ?? TOURS.find((t) => tourOpen(s, t)) ?? TOURS[0];
}

function points(n: number, of = 3): string {
  return `<span class="tr-pips" role="img" aria-label="${n} of ${of} points">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}<b class="tnum">${n}/${of}</b></span>`;
}

function patchSwatch(it: Item): string {
  const c = it.colors ?? {};
  return `<span class="tr-patch" style="--pa:${c.a ?? '#c9bde6'};--pb:${c.b ?? '#2e214b'};--pc:${c.c ?? '#fff'}" aria-hidden="true"></span>`;
}

function lockText(s: SaveData, t: Tour): string {
  const waiting = t.opensWith.map((id) => venue(id)).filter((v) => !isVenueOpen(s, v.id));
  return waiting.length ? `Opens when ${t.opensWith.map((id) => esc(venue(id).name)).join(' and ')} are both open · ${waiting.map((v) => `${esc(v.name)} at ${v.xp.toLocaleString()} XP`).join(', ')}` : '';
}

/** V22: the lock pill's short form: each venue still to open, with its XP */
function lockShort(s: SaveData, t: Tour): string {
  const waiting = t.opensWith.map((id) => venue(id)).filter((v) => !isVenueOpen(s, v.id));
  return waiting.length ? `Opens with ${waiting.map((v) => `${esc(v.name)} <b class="tnum">${v.xp.toLocaleString()} XP</b>`).join(' + ')}` : 'Locked';
}

const LIST_CHIPS = [
  { ic: 'sign', t: '3 stops' },
  { ic: 'play', t: 'No clock' },
  { ic: 'star', t: '3 pts a stop' },
  { ic: 'replay', t: 'Best counts' },
];

// ---------------------------------------------------------------- Tours list
function toursScreen(app: PluginHost): string {
  const s = app.data;
  const card = (t: Tour): string => {
    const b = tourBests(s, t.id);
    const tot = tourTotal(s, t.id);
    const got = patches(t).filter((p) => s.owned.includes(p.item.id));
    const pics = t.stops.map((st) => `<span class="tr-pic" style="background:${bg(venue(st.venue).art)}" role="img" aria-label="${esc(venue(st.venue).name)}"></span>`).join('');
    const state = `<span class="tr-total tnum">${tot} / 9 points</span><span class="muted small">${b.map((x, i) => `Stop ${i + 1}: ${x}`).join(' · ')}${got.length ? ` · ${got.length} of 3 patches` : ''}</span>`;
    return `<button class="card tr-card" data-act="tr-open:${t.id}" aria-label="${esc(t.name)}, ${tot} of 9 points">
      <span class="tr-pics">${pics}</span>
      <span class="tr-card-body"><span class="kicker">District Tour · ${esc(guideLabel(t))}</span><b class="tr-name">${esc(t.name)}</b><span class="small">${esc(t.blurb)}</span>${state}</span>
      ${icon('right')}
    </button>`;
  };
  const open = TOURS.filter((t) => tourOpen(s, t));
  const locked = lockedOrder(s);
  const openN = open.length;
  return `<div class="screen tours-screen has-nav"><div class="column">
    ${screenHeader({ title: 'District Tours', back: 'nav:home' })}
    <section class="card tr-intro"><div class="tr-intro-top"><span class="kicker">${openN ? `${openN} of ${TOURS.length} Tours open` : `${TOURS.length} Tours to open`}</span></div>${ruleChips(LIST_CHIPS, `<p>Three stops per Tour, each one free rack with no shot clock. Replay any stop whenever you like: only your best counts.</p><p>${POINTS_TEXT}.</p><p>Each Tour opens once both of its new venues are open.</p>`, 'How Tours work')}</section>
    ${open.map(card).join('')}
    ${locked.length ? lockedTeaser(s, locked) : ''}
  </div>${bottomNav('play')}</div>`;
}

/** V28: locked Tours, nearest to opening first (XP still needed for the last gate) */
export function lockedOrder(s: SaveData): Tour[] {
  const need = (t: Tour): number => Math.max(0, ...t.opensWith.map((id) => venue(id).xp - s.xp));
  return TOURS.filter((t) => !tourOpen(s, t))
    .map((t, i) => ({ t, i, n: need(t) }))
    .sort((x, y) => x.n - y.n || x.i - y.i)
    .map((x) => x.t);
}

/** V28: one featured "how to unlock" card with a bar per gate, the rest folded into a compact count */
function lockedTeaser(s: SaveData, locked: Tour[]): string {
  const [t, ...rest] = locked;
  const gates = t.opensWith
    .map((id) => {
      const v = venue(id);
      const have = Math.min(s.xp, v.xp);
      const done = s.xp >= v.xp;
      return `<li class="tr-gate${done ? ' done' : ''}"><span class="tr-gate-top"><b>${esc(v.name)}</b><span class="tnum">${done ? `${icon('check')}Open` : `${have.toLocaleString()} / ${v.xp.toLocaleString()} XP`}</span></span><span class="tr-gbar" role="img" aria-label="${esc(v.name)}: ${have.toLocaleString()} of ${v.xp.toLocaleString()} XP"><i style="--p:${(v.xp ? have / v.xp : 1).toFixed(3)}"></i></span></li>`;
    })
    .join('');
  const pics = t.stops.map((st) => `<span class="tr-pic" style="background:${bg(venue(st.venue).art)}" role="img" aria-label="${esc(venue(st.venue).name)}"></span>`).join('');
  const row = (x: Tour): string => {
    const v = venue(x.stops[0].venue);
    const xp = Math.max(...x.opensWith.map((id) => venue(id).xp));
    return `<li><button class="tr-lrow" data-act="tr-open:${x.id}" aria-label="${esc(x.name)}, locked, opens at ${xp.toLocaleString()} XP"><span class="tr-lthumb" style="background:${bg(v.art)}"></span><span class="tr-lname"><b>${esc(x.name)}</b><small>${esc(guideLabel(x))}</small></span><span class="tr-lchip tnum">${icon('lock')}${xp.toLocaleString()} XP</span></button></li>`;
  };
  const nextXp = rest.length ? Math.max(...rest[0].opensWith.map((id) => venue(id).xp)) : 0;
  return `<section class="card tr-teaser" aria-label="Next Tour to open: ${esc(t.name)}">
      <span class="tr-pics">${pics}</span>
      <span class="tr-teaser-body"><span class="kicker">${icon('lock')}Next to open · ${esc(guideLabel(t))}</span><b class="tr-name">${esc(t.name)}</b><span class="small">${esc(t.blurb)}</span></span>
      <p class="tr-how">Open both venues to start this Tour:</p>
      <ul class="tr-gates">${gates}</ul>
      <div class="tr-teaser-cta"><button class="btn btn-primary btn-sm" data-act="nav:career">${icon('play')}Play to unlock</button><button class="btn btn-ghost btn-sm" data-act="tr-open:${t.id}">Preview</button></div>
    </section>
    ${rest.length ? `<details class="tr-more"><summary><span class="tr-more-ic" aria-hidden="true">${icon('lock')}</span><span><b class="tnum">${rest.length} more Tour${rest.length === 1 ? '' : 's'}</b><small>Next at <span class="tnum">${nextXp.toLocaleString()}</span> XP</small></span>${icon('right')}</summary><ul class="tr-lrows">${rest.map(row).join('')}</ul></details>` : ''}`;
}

// ---------------------------------------------------------------- Tour detail
function stopCard(s: SaveData, t: Tour, i: number, open: boolean): string {
  const st = t.stops[i];
  const v = venue(st.venue);
  const r = rival(st.rival);
  const best = tourBests(s, t.id)[i];
  const cueIt = stopCue(t, i);
  const live = s.live?.mode === 'tour' && s.live.tour?.tourId === t.id && s.live.tour.stop === i;
  const reward = st.guest
    ? `<li><b>Reward</b> Guest stop: a familiar room, so no venue reward. Points still count toward patches.</li>`
    : cueIt
      ? `<li class="tr-rw"><span class="tr-cue">${cueSvg(cueIt)}</span><span><b>${esc(cueIt.name)} cue</b> · 2+ points at this stop · <span class="${s.owned.includes(cueIt.id) ? 'tr-own' : ''}">${s.owned.includes(cueIt.id) ? `${icon('check')}Owned` : 'Not yet earned'}</span></span></li>`
      : '';
  const btn = !open
    ? ''
    : live
      ? `<button class="btn btn-primary btn-sm" data-act="tr-play:${t.id}:${i}">${icon('play')}Resume rack</button>`
      : `<button class="btn ${best ? 'btn-secondary' : 'btn-primary'} btn-sm" data-act="tr-play:${t.id}:${i}" aria-label="${best ? 'Replay' : 'Play'} stop ${i + 1}: ${esc(v.name)} against ${esc(r.name)}">${icon(best ? 'retry' : 'play')}${best ? 'Replay stop' : 'Play stop'}</button>`;
  return `<section class="card tr-stop${open ? '' : ' locked'}" style="--room:${v.accent ?? '#49e4d2'}" aria-label="Stop ${i + 1}: ${esc(v.name)}">
    <div class="tr-stop-art" style="background:${bg(v.art)}"><span class="tr-stop-n">Stop ${i + 1}${st.guest ? ' · guest' : ''}</span></div>
    <div class="tr-stop-body">
      <div class="tr-stop-head"><span class="avatar" style="background-image:url('${art(r.portrait)}')" role="img" aria-label="${esc(r.name)}"></span><span><span class="kicker">${esc(v.name)}</span><b class="tr-rival">vs ${esc(r.name)}</b><small class="muted">${esc(r.tag)}</small></span><span class="tr-best"><small>Best</small>${points(best)}</span></div>
      <ul class="tr-terms"><li><b>Bonus</b> ${esc(capFirst(bonusText(st.bonus)))}.</li>${reward}</ul>
      ${btn}
    </div>
  </section>`;
}

function tourScreen(app: PluginHost): string {
  const s = app.data;
  const t = curTour(s);
  const open = tourOpen(s, t);
  const tot = tourTotal(s, t.id);
  const b = tourBests(s, t.id);
  const allScored = b.every((x) => x > 0);
  const pin = `tour-${t.id}`;
  const pinBtn = s.pin === pin
    ? `<button class="btn btn-ghost btn-sm" data-act="pin:none">${icon('target')}Pinned · unpin</button>`
    : canPin(s, pin)
      ? `<button class="btn btn-ghost btn-sm" data-act="pin:${pin}">${icon('target')}Pin this Tour</button>`
      : '';
  const rewards = patches(t)
    .map((p) => {
      const own = s.owned.includes(p.item.id);
      const prog = p.key === 'patch' ? `${b.filter((x) => x > 0).length}/3 stops scored` : `${tot}/${p.key === 'silver' ? TOUR_PATCH_TIERS.silver : TOUR_PATCH_TIERS.gold} points${allScored ? '' : ` · ${b.filter((x) => x > 0).length}/3 stops scored`}`;
      return `<li class="${own ? 'own' : ''}">${patchSwatch(p.item)}<span><b>${esc(p.item.name)}</b><small>${esc(p.need)}</small></span><span class="tr-state tnum">${own ? `${icon('check')}Owned` : esc(prog)}</span></li>`;
    })
    .join('');
  const cues = t.stops
    .map((st, i) => ({ st, i, it: stopCue(t, i) }))
    .filter((x) => !x.st.guest && x.it)
    .map(({ st, i, it }) => `<li class="${s.owned.includes(it!.id) ? 'own' : ''}"><span class="tr-cue">${cueSvg(it!)}</span><span><b>${esc(it!.name)} cue</b><small>2+ points at stop ${i + 1} (${esc(venue(st.venue).name)})</small></span><span class="tr-state tnum">${s.owned.includes(it!.id) ? `${icon('check')}Owned` : `Best ${b[i]}/3`}</span></li>`)
    .join('');
  return `<div class="screen tour-screen has-nav"><div class="column">
    ${screenHeader({ title: 'District Tour', back: 'tr-list' })}
    <section class="card tr-head">
      <h2 class="tr-name">${esc(t.name)}</h2>
      <p>${esc(t.blurb)}</p>
      <div class="tr-total-row"><span class="tr-total tnum" aria-label="Total ${tot} of 9 points">${tot}<small> / 9</small></span><span class="muted small">${tot ? 'Total of your best at each stop' : open ? '<span class="zero-hint">First stop is waiting</span> · up to 9 points' : 'Up to 9 points across three stops'}</span></div>
      ${open ? '' : lockPill(lockShort(s, t))}
      ${ruleChips(
        [
          { ic: 'play', t: '1 free rack a stop' },
          { ic: 'eye', t: guideLabel(t) },
          { ic: 'star', t: 'Win +bonus = 3' },
          { ic: 'replay', t: 'Best counts' },
        ],
        `<ul class="tr-rules">
        <li><b>Format</b> Single free rack per stop, no shot clock</li>
        <li><b>Guide</b> ${esc(guideLabel(t))}</li>
        <li><b>Points</b> ${POINTS_TEXT}</li>
        <li><b>Replays</b> Any stop, any time. Only your best counts</li>
        <li><b>Counts for</b> ${COUNTS_TEXT}</li>
      </ul>${open ? '' : `<p>${lockText(s, t)}.</p>`}`,
        'Tour rules',
      )}
      ${pinBtn}
    </section>
    <h2 class="section-h">Destinations</h2>
    ${t.stops.map((_, i) => stopCard(s, t, i, open)).join('')}
    <h2 class="section-h">Rewards</h2>
    <section class="card tr-rewards"><ul>${cues}${rewards}</ul><p class="muted small">Every reward is granted once, the moment its condition is met. Replays never pay a reward twice.</p></section>
  </div>${bottomNav('play')}</div>`;
}

// ---------------------------------------------------------------- starting stops
function play(app: PluginHost, tourId: string, stop: number): void {
  const t = getTour(tourId);
  const s = app.data;
  if (!t || !(stop >= 0 && stop < 3) || !tourOpen(s, t)) return;
  cur = t.id;
  const live = s.live;
  // the committed rack for this stop resumes through the normal saved-rack flow
  if (live && live.mode === 'tour' && live.tour?.tourId === t.id && live.tour.stop === stop) {
    app.startMatch({ mode: 'tour', live });
    return;
  }
  const st = t.stops[stop];
  app.withLiveCheck(() => app.startMatch({ mode: 'tour', rivalId: st.rival, venueId: st.venue, tour: { tourId: t.id, stop } }));
}

registerScreen('tours', { render: toursScreen, tab: 'play' });
registerScreen('tour', { render: tourScreen, tab: 'play' });

registerAction('tr-list', (app) => app.go('tours'));
registerAction('tr-open', (app, [id]) => {
  if (!getTour(id)) return;
  cur = id;
  app.root.querySelector('.sheet-wrap')?.remove();
  app.go('tour');
});
registerAction('tr-play', (app, [id, n]) => play(app, id, Number(n)));
registerAction('tr-next', (app) => {
  const r = app.data.lastResult?.tour;
  if (!r) return app.go('tours');
  cur = r.id;
  const n = nextStop(app.data, r.id, r.stop);
  if (n === null) return app.go('tour');
  play(app, r.id, n);
});

// ---------------------------------------------------------------- entry points
function anyOpen(s: SaveData): Tour[] {
  return TOURS.filter((t) => tourOpen(s, t));
}

/** Play: one compact entry once Maple Rec is open (locked text until the first Tour opens) */
registerSlot('mode-tours', (s) => {
  if (s.onboarding.tutorial === 'pending') return '';
  const open = anyOpen(s);
  if (!open.length) return modeTile({ act: 'tr-list', ic: 'star', name: 'Tours', verb: 'Three stops', state: `${venue('bowling-annex').xp.toLocaleString()} XP`, locked: true, cls: 'tr-home' });
  return modeTile({ act: 'tr-list', ic: 'star', name: 'Tours', verb: 'Three stops', state: `${open.length}/${TOURS.length} open`, cls: 'tr-home' });
});

/** Career: the Tour that visits this venue, plus the Tours list */
registerSlot('career-venue', (s) => {
  const vid = careerVenue();
  const here = TOURS.find((t) => t.stops.some((st) => st.venue === vid && !st.guest));
  const open = anyOpen(s).length;
  const line = here
    ? `<button class="goal-line tr-career" data-act="tr-open:${here.id}"><span class="dot${tourOpen(s, here) ? '' : ' off'}"></span><span><b>District Tour: ${esc(here.name)}</b> · ${tourOpen(s, here) ? `<span class="tnum">${tourTotal(s, here.id)}/9 points</span>` : 'locked'}</span>${icon('right')}</button>`
    : `<button class="goal-line tr-career" data-act="tr-list"><span class="dot${open ? '' : ' off'}"></span><span><b>District Tours</b> · ${open ? `${open} of ${TOURS.length} open` : 'none open yet'}</span>${icon('right')}</button>`;
  return line;
});

/** live binding: screens.ts sets it during each Career render */
function careerVenue(): string {
  return careerVenueId;
}

// ---------------------------------------------------------------- Results
function tourResult(s: SaveData, r: ResultSummary): string {
  const k = r.tour!;
  const t = getTour(k.id);
  if (!t) return '';
  const st = t.stops[k.stop];
  const v = venue(st.venue);
  const tourEarned = r.earned.map((e) => item(e)).filter((it): it is Item => !!it && it.earn?.kind === 'tour');
  const why = r.outcome === 'conceded' ? 'Conceded · 0 points' : !r.eligible ? 'Not eligible · 0 points' : r.outcome === 'win' ? (k.bonus ? 'Win + bonus · 3 points' : 'Win · 2 points') : 'Eligible loss · 1 point';
  const improved = k.bestAfter > k.bestBefore;
  const before = Math.max(0, k.total - (k.bestAfter - k.bestBefore));
  const pips = Array.from({ length: 3 }, (_, i) => `<i class="${i < k.points ? 'on' : ''}" style="--k:${i}"></i>`).join('');
  return `<section class="card tr-res" aria-label="District Tour result" style="--room:${v.accent ?? '#49e4d2'}">
    <div class="tr-res-top"><span class="tr-res-id"><span class="kicker">${esc(t.name)} · stop ${k.stop + 1}</span><b class="tr-res-why">${esc(why)}</b></span><span class="tr-res-pts"><span class="tr-pips tr-pips-lg" role="img" aria-label="${k.points} of 3 points this rack">${pips}</span><small>this rack</small></span></div>
    ${routeStrip(s, t, k.stop)}
    <div class="tr-res-total tnum"><span>Tour total <b>${k.total}<small> / 9</small></b>${improved ? `<em class="tr-res-best">New stop best</em>` : ''}</span><span class="tr-bar" role="img" aria-label="Tour total ${k.total} of 9 points"><i style="--from:${(before / 9).toFixed(3)};--to:${(k.total / 9).toFixed(3)}"></i></span></div>
    <ul class="tr-res-lines">
      <li class="tr-bonus ${k.bonus ? 'met' : 'miss'}"><span class="tr-bonus-ic" aria-hidden="true">${k.bonus ? icon('check') : ''}</span><span><b>Bonus ${k.bonus ? 'met' : 'missed'}</b> · ${esc(bonusText(st.bonus))}</span></li>
      ${tourEarned.length ? `<li class="tr-earned">${icon('check')}Earned: ${tourEarned.map((it) => esc(it.name)).join(', ')}</li>` : ''}
    </ul>
    <details class="tr-res-info"><summary>${icon('info')}<span>How Tour scoring works</span></summary><p>${esc(POINTS_TEXT)}. Stop best ${k.bestBefore} → ${k.bestAfter}${improved ? ' (new best)' : k.points <= k.bestBefore && k.bestBefore ? ' (best kept)' : ''}. Coins and XP above paid as an ordinary rack. Tour rewards are granted once and never pay a second time.</p></details>
  </section>`;
}

/** V28: the three-stop route: this stop lit, the next stop named, each stop's best as pips */
export function routeStrip(s: SaveData, t: Tour, cur: number): string {
  const bests = tourBests(s, t.id);
  const n = nextStop(s, t.id, cur);
  const nodes = t.stops
    .map((st, i) => {
      const v = venue(st.venue);
      const state = i === cur ? 'cur' : i === n ? 'next' : '';
      const tag = i === cur ? 'This stop' : i === n ? 'Next' : `Stop ${i + 1}`;
      const mini = Array.from({ length: 3 }, (_, j) => `<i class="${j < bests[i] ? 'on' : ''}"></i>`).join('');
      return `<li class="tr-node${state ? ` ${state}` : ''}${bests[i] ? ' scored' : ''}" style="--i:${i}" aria-current="${i === cur ? 'step' : 'false'}"><span class="tr-dot" style="background:${bg(v.art)}"><b>${i + 1}</b></span><span class="tr-tag">${tag}</span><span class="tr-nv">${esc(v.name)}</span><span class="tr-mini" role="img" aria-label="Best ${bests[i]} of 3">${mini}</span></li>`;
    })
    .join('');
  const nx = n === null ? '<b>All three stops at 3 points.</b> Replay any stop from the Tour.' : n === cur ? `<b>Replay this stop</b> to raise your best (${bests[n]}/3)` : `<b>${bests[n] ? 'Lowest score' : 'Next'}:</b> ${esc(venue(t.stops[n].venue).name)} vs ${esc(rival(t.stops[n].rival).name)}${bests[n] ? ` (best ${bests[n]}/3)` : ''}`;
  return `<div class="tr-route-wrap"><ol class="tr-route" aria-label="${esc(t.name)} route">${nodes}</ol><p class="tr-next-line">${nx}</p></div>`;
}

function nextLabel(s: SaveData, r: ResultSummary): string {
  const k = r.tour!;
  const t = getTour(k.id);
  if (!t) return '';
  const n = nextStop(s, k.id, k.stop);
  if (n === null) return `<button class="btn btn-primary" data-act="tr-open:${t.id}">${icon('star')}Back to ${esc(t.name)}</button>`;
  const st = t.stops[n];
  const unscored = tourBests(s, k.id)[n] === 0;
  return `<button class="btn btn-primary" data-act="tr-next" aria-label="${n === k.stop ? 'Replay' : unscored ? 'Next' : 'Improve'} stop ${n + 1}: ${esc(venue(st.venue).name)} against ${esc(rival(st.rival).name)}">${icon('play')}${n === k.stop ? 'Replay stop' : unscored ? 'Next stop' : `Improve stop ${n + 1}`}</button>`;
}

registerSlot('results-top', (s, r) => (r && r.kind === 'rack' && r.mode === 'tour' && r.tour ? tourResult(s, r) : ''));
registerSlot('results-primary', (s, r) => (r && r.kind === 'rack' && r.mode === 'tour' && r.tour ? nextLabel(s, r) : ''));
registerSlot('results-links', (_s, r) => (r && r.kind === 'rack' && r.mode === 'tour' && r.tour ? `<button class="btn btn-ghost btn-sm" data-act="tr-open:${r.tour.id}">${icon('star')}Tour</button>` : ''));
