/**
 * Venue unlock moment. A short, skippable "VENUE UNLOCKED" sequence (doors open on the room, the
 * lock breaks, the name slams in over the venue art washed in the room palette) that settles into a
 * card with the rivals, cup and shelf and a big Visit button.
 *
 * - Shown from Results right after the rack that opened the venue, and on the first Career visit
 *   for any World Tour venue that opened without being seen. Seen state: s.seen['arrive:<id>'],
 *   written when the sequence finishes or is dismissed, so a reload mid-sequence shows it again and
 *   a finished one never returns. A per-session guard stops a wiped sheet from looping.
 * - Pure CSS: transform and opacity only, a handful of layers, no per-frame JS. Under reduced motion
 *   (app setting or the OS) the sheet is static and ready at once.
 * - Read-only: it never grants or changes anything. Unlock rules stay in economy.ts.
 */
import { registerAction, registerHook, emit, type PluginHost } from '../ui/plugins';
import type { SaveData } from '../game/save';
import { rival, cup, item, CUP_BALLS, type Venue } from '../game/data';
import { isVenueOpen } from '../game/economy';
import { art } from '../art';
import { icon } from '../ui/icons';
import { esc } from '../ui/screens';
import { audio } from '../audio/engine';
import { pendingArrivals, resultUnlocks, markSeen, shownThisSession, shelf, roomStyle, swatch, slotName } from './arrival';
import { rivalTags, RIVAL_TAGS } from './rivalfiles';
import { crest, isNewVenue, venueKey, FLAVOR } from './venue-art';
import { ambientPieces } from './venue-fx';
import { heroBg, preloadHero } from './venue-hero';
import { paintBallSwatches } from './studio';
import './unlock.css';

/** timeline (seconds at full speed): lock breaks, the card is live (about 3.4 s with the staggered rivals and shelf) */
const T_BREAK = 0.75;
const T_READY = 2.5;
/** longest the reveal waits for the hero to decode before it plays anyway (ms) */
const HOLD_MS = 700;
/** scenes after the first in a pager play a shorter version */
const QUICK = 0.45;
/** when each new room's synthesized stinger starts (seconds at full speed), so its peak meets the name landing */
const STINGER_AT: Record<string, number> = { 'monorail-lounge': 0.6, 'sapphire-vault': 0.85, 'caldera-lounge': 0.55, 'pinnacle-hall': 1.3 };

export { resultUnlocks, markSeen };

// ---------------------------------------------------------------- markup
function letters(name: string): string {
  let i = 0;
  return name
    .split(' ')
    .map((w) => `<span class="vu-w">${[...w].map((ch) => `<span class="vu-l" style="--i:${i++}">${esc(ch)}</span>`).join('')}</span>`)
    .join(' ');
}

/** deterministic particle burst: n pieces fanned out around the origin, sparkle or confetti */
function burst(n: number, delay: number, reach: number, seed: number): string {
  let out = '';
  for (let i = 0; i < n; i++) {
    const a = ((i + (((i * 7 + seed) % 5) - 2) * 0.12) / n) * Math.PI * 2;
    const d = reach * (0.55 + (((i * 37 + seed * 11) % 10) / 10) * 0.75);
    const x = Math.round(Math.cos(a) * d);
    const y = Math.round(Math.sin(a) * d * 0.78);
    const size = 6 + ((i * 5 + seed) % 7) * 1.4;
    const conf = i % 3 === 1;
    out += `<i class="vu-p c${(i + seed) % 4}${conf ? ' conf' : ''}" style="--x:${x}px;--y:${y}px;--r:${(i * 83 + seed * 29) % 360}deg;--s:${size.toFixed(1)}px;--d:${(delay + (i % 4) * 0.05).toFixed(2)}s"></i>`;
  }
  return out;
}


/** what drifts through each room during the reveal (and loops softly behind the card) */
type Fx = 'embers' | 'snow' | 'neon' | 'dust' | 'rain' | 'stars' | 'fireflies' | 'glints' | 'streaks';
const FX: Record<string, Fx> = {
  'caldera-lounge': 'embers', 'ember-theater': 'embers', 'cedar-lodge': 'embers', 'clocktower-loft': 'embers',
  'pinnacle-hall': 'snow', 'rinkside-lounge': 'snow', 'aurora-club': 'snow',
  'skyline-arcade': 'neon', 'bowling-annex': 'neon', rooftop: 'fireflies',
  rainline: 'rain', harbor: 'rain', 'seabreak-ferry': 'rain',
  observatory: 'stars', meridian: 'stars', 'lighthouse-keep': 'stars', championship: 'stars',
  glasshouse: 'fireflies', 'night-market': 'fireflies', neighborhood: 'fireflies',
  'sapphire-vault': 'glints', 'gilded-hotel': 'glints', 'crown-room': 'glints', 'marble-gallery': 'glints',
  'monorail-lounge': 'streaks',
};
const fxOf = (id: string): Fx => FX[id] ?? 'dust';

/** 16 themed pieces over the art area: positions and timings are deterministic per room */
function particles(id: string): string {
  const kind = fxOf(id);
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const r = () => {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return h / 4294967296;
  };
  let out = '';
  for (let i = 0; i < 16; i++) {
    const d = kind === 'rain' ? 0.8 + r() * 0.8 : kind === 'embers' ? 3 + r() * 3 : kind === 'neon' || kind === 'streaks' ? 1.6 + r() * 2.4 : 4 + r() * 5;
    const sz = kind === 'snow' ? 3 + r() * 4 : kind === 'rain' ? 1 : kind === 'streaks' ? 2 : 2 + r() * 3;
    out += `<i class="vu-q q-${kind}" style="--x:${(r() * 100).toFixed(1)}%;--y:${(4 + r() * 40).toFixed(1)}%;--s:${sz.toFixed(1)}px;--d:${d.toFixed(2)}s;--dl:${(0.5 + r() * 2.2).toFixed(2)}s;--dx:${((r() - 0.5) * 70).toFixed(0)}px"></i>`;
  }
  return `<div class="vu-ptc k-${kind}" aria-hidden="true">${out}</div>`;
}

/** a crest for every room: the four World Tour rooms keep their own glyph, the rest get a laurel and star emblem */
const EMBLEM =
  '<circle cx="24" cy="24" r="18" fill="currentColor" opacity=".18"/><circle cx="24" cy="24" r="18" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M13 31c-4-6-3-13 2-18M35 31c4-6 3-13-2-18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="24" cy="25" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M24 18.6l1.8 4 4.4.5-3.3 3 .9 4.3-3.8-2.2-3.8 2.2.9-4.3-3.3-3 4.4-.5z" fill="currentColor"/>';
function crestOf(id: string): string {
  const body = crest(id, 'v-crest');
  const svg = body || `<svg class="v-crest" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${EMBLEM}</svg>`;
  // pathLength 1 lets the stroke draw itself with one dash animation
  return svg.replace(/<(path|circle) /g, '<$1 pathLength="1" ');
}

/** the rival row: portrait (a star marks the signature cue), name, role and the first style tag */
function rivalRow(id: string): string {
  const r = rival(id);
  const t = rivalTags(r)[0];
  const tag = t ? RIVAL_TAGS[t]?.label : '';
  return `<li><span class="avatar${r.reward ? ' sig' : ''}" style="background-image:url('${art(r.portrait)}');--rc:${r.color ?? '#c9bde6'}" role="img" aria-label="${esc(r.name)}${r.reward ? ', signature cue' : ''}">${r.reward ? `<i>${icon('star')}</i>` : ''}</span><b>${esc(r.name)}</b><small class="vu-role" title="${esc(r.tag)}">${esc(r.tag)}</small>${tag ? `<span class="vu-tag">${esc(tag)}</span>` : ''}</li>`;
}

/** one shelf item: real artwork, a two-line name and the price (or Owned) */
function shelfItem(s: SaveData, it: ReturnType<typeof shelf>[number]): string {
  const own = s.owned.includes(it.id);
  return `<li class="vu-it${own ? ' own' : ''}" title="${esc(it.name)}, ${slotName(it)}${own ? ', owned' : `, ${it.price.toLocaleString()} coins`}">${swatch(it)}<b>${esc(it.name)}</b><small class="tnum">${own ? `${icon('check')}Owned` : `<i class="coin sm" aria-hidden="true"></i>${it.price.toLocaleString()}`}</small></li>`;
}

function sceneHtml(s: SaveData, v: Venue, i: number, n: number): string {
  const c = v.cup ? cup(v.cup) : undefined;
  const sh = shelf(v.id);
  const nw = isNewVenue(v.id);
  const vk = venueKey(v.id);
  const rivals = v.rivals.map(rivalRow).join('');
  const cupCue = c?.reward ? item(c.reward) : undefined;
  const cupBalls = c ? item(CUP_BALLS[c.id] ?? '') : undefined;
  const cupFact = c
    ? `<li class="vu-fact"><i class="trophy" aria-hidden="true"></i><span><b>${esc(c.name)}</b><small>${cupCue ? `First title: ${esc(cupCue.name)} cue${cupBalls ? ` and ${esc(cupBalls.name)} balls` : ''}` : "The venue's cup"}</small></span></li>`
    : '';
  const shelfBlock = sh.length
    ? `<div class="vu-shelf-wrap"><h3 class="vu-h">${icon('shelf')}On the shelf<small class="tnum">${sh.length} new</small></h3><ul class="vu-shelf" aria-label="Shelf items">${sh.map((it) => shelfItem(s, it)).join('')}</ul></div>`
    : '';
  const last = i === n - 1;
  const seal = nw
    ? `<div class="vu-seal" aria-hidden="true"><i class="vs-h vs-l">${crest(v.id, 'v-crest')}</i><i class="vs-h vs-r">${crest(v.id, 'v-crest')}</i></div>`
    : `<div class="vu-lock" aria-hidden="true"><div class="vu-lock-in"><i class="sh"></i><i class="bd"></i></div></div>`;
  const fx = fxOf(v.id);
  return `<section class="vu-scene${i ? ' quick' : ''}" data-id="${v.id}"${vk ? ` data-vk="${vk}"` : ''} style="${roomStyle(v.id)}" aria-label="${esc(v.name)}${n > 1 ? `, ${i + 1} of ${n}` : ''}"${i ? ' hidden' : ''}>
    <div class="vu-art" style="background:${heroBg(v.id, '50% 30%/cover no-repeat')}"></div>
    <div class="vu-art vu-refl" style="background:${heroBg(v.id, '50% 30%/cover no-repeat')}"></div>
    <div class="vu-wash"></div>
    ${vk === 'pinnacle' ? '<div class="vu-rays"></div>' : ''}
    ${fx === 'dust' || fx === 'stars' ? '<div class="vu-beams" aria-hidden="true"><i></i><i></i></div>' : ''}
    <div class="vu-shade"></div>
    ${nw ? `<div class="vfx vu-amb" aria-hidden="true">${ambientPieces(v.id)}</div>` : ''}
    ${particles(v.id)}
    <div class="vu-head">
      <span class="vu-crest" aria-hidden="true">${crestOf(v.id)}</span>
      <span class="vu-kicker"><span>New venue</span></span>
      <h2 class="vu-name" aria-label="${esc(v.name)}"><span aria-hidden="true">${letters(v.name)}</span></h2>
      ${nw ? `<span class="vu-flav">${esc(FLAVOR[v.id] ?? '')}</span>` : ''}
      <span class="vu-xp tnum">${icon('check')}${v.xp.toLocaleString()} XP reached</span>
      <p class="vu-sub">${esc(v.blurb)}</p>
    </div>
    <div class="vu-sweep"></div>
    <div class="vu-flash"></div>
    <div class="vu-door l"></div><div class="vu-door r"></div>
    <div class="vu-seam"></div><div class="vu-flare"></div>
    <div class="vu-fx lock"><i class="vu-ring"></i><i class="vu-ring b"></i>${burst(12, T_BREAK + 0.02, 150, 3)}</div>
    <div class="vu-fx title">${burst(10, 1.85, 120, 8)}</div>
    ${seal}
    <div class="vu-panel">
      <div class="vu-body">
      <p class="vu-blurb">${esc(v.blurb)}</p>
      <ul class="vu-rivals" aria-label="Rivals at ${esc(v.name)}">${rivals}</ul>
      ${shelfBlock}
      ${cupFact ? `<ul class="vu-facts">${cupFact}</ul>` : ''}
      </div>
      <div class="vu-cta">
      <span class="vu-more" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 9l7 7 7-7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
      <button class="btn btn-primary vu-visit" data-act="wt-visit:${v.id}">Visit ${esc(v.name)} ${icon('right')}</button>
      <div class="vu-acts">${last ? '' : `<button class="btn btn-secondary btn-sm" data-act="vu-next">Next venue ${icon('right')}</button>`}<button class="btn btn-ghost btn-sm" data-act="vu-later">${n > 1 ? 'Later for all' : 'Later'}</button></div>
      </div>
    </div>
  </section>`;
}

/** the whole sheet; `still` renders the settled state with no animation */
export function unlockSheet(s: SaveData, list: Venue[], still: boolean): string {
  const n = list.length;
  const pager = n > 1 ? `<div class="vu-pager" aria-live="polite"><span class="vu-dots" aria-hidden="true">${list.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</span><span class="tnum vu-count">1 of ${n}</span></div>` : '';
  return `<div class="sheet-wrap vu-wrap" data-sheet="arrival" data-ids="${list.map((v) => v.id).join(',')}"><div class="vu ${still ? 'still ready' : 'play'}" role="dialog" aria-modal="true" aria-label="${n > 1 ? `${n} new venues unlocked` : `${esc(list[0].name)} unlocked`}">
    ${list.map((v, i) => sceneHtml(s, v, i, n)).join('')}
    ${pager}
    <button class="vu-skip" data-act="vu-skip" data-sweep-layered aria-label="Skip the animation"></button>
    <span class="vu-hint" aria-hidden="true">Tap to skip</span>
  </div></div>`;
}

// ---------------------------------------------------------------- playback
let timers: number[] = [];
const clearTimers = () => {
  timers.forEach((t) => window.clearTimeout(t));
  timers = [];
};

const sheetEl = (app: PluginHost) => app.root.querySelector<HTMLElement>('[data-sheet="arrival"]');
const idsOf = (wrap: HTMLElement) => (wrap.dataset.ids ?? '').split(',').filter(Boolean);
const activeScene = (wrap: HTMLElement) => wrap.querySelector<HTMLElement>('.vu-scene:not([hidden])');

function focusVisit(wrap: HTMLElement): void {
  (activeScene(wrap)?.querySelector('.vu-visit') as HTMLElement | null)?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
}

/** the sequence for the current scene is over: the panel is live and this venue counts as seen */
function ready(app: PluginHost, wrap: HTMLElement, snap = false): void {
  const vu = wrap.querySelector<HTMLElement>('.vu');
  if (!vu || vu.classList.contains('ready')) return;
  clearTimers();
  vu.classList.remove('play');
  vu.classList.add('ready');
  if (snap) vu.classList.add('snap');
  const id = activeScene(wrap)?.dataset.id;
  if (id && markSeen(app.data, [id])) app.persist();
  focusVisit(wrap);
  moreCue(wrap);
}

/** the panel scrolls on small screens: a chevron shows while there is more below */
function moreCue(wrap: HTMLElement): void {
  const p = activeScene(wrap)?.querySelector<HTMLElement>('.vu-panel');
  const b = p?.querySelector<HTMLElement>('.vu-body');
  if (p && b) p.classList.toggle('more', b.scrollHeight - b.scrollTop - b.clientHeight > 8);
}

function begin(app: PluginHost, wrap: HTMLElement, still: boolean): void {
  const scene = activeScene(wrap);
  if (!scene) return;
  const k = scene.classList.contains('quick') ? QUICK : 1;
  const id = scene.dataset.id ?? '';
  clearTimers();
  // the chime lands on the lock breaking (muted players hear nothing: the engine checks); the four newest
  // rooms play their own synthesized stinger instead, timed so its peak meets the name landing
  const own = id in STINGER_AT;
  if (own) timers.push(window.setTimeout(() => wrap.isConnected && audio.stinger(id), still ? 120 : STINGER_AT[id] * k * 1000));
  else timers.push(window.setTimeout(() => wrap.isConnected && audio.chime(), still ? 60 : T_BREAK * k * 1000));
  if (still) {
    ready(app, wrap);
    return;
  }
  timers.push(window.setTimeout(() => wrap.isConnected && ready(app, wrap), T_READY * k * 1000));
}

/** show the unlock sheet over the current screen; false when nothing is queued or another sheet is open */
export function showUnlocks(app: PluginHost, list: Venue[]): boolean {
  list = list.filter((v) => !shownThisSession.has(v.id));
  if (!list.length || app.root.querySelector('.sheet-wrap')) return false;
  for (const v of list) shownThisSession.add(v.id);
  const still = app.reducedMotion();
  app.root.insertAdjacentHTML('beforeend', unlockSheet(app.data, list, still));
  const wrap = sheetEl(app);
  if (!wrap) return false;
  paintBallSwatches(wrap);
  wrap.querySelectorAll<HTMLElement>('.vu-body').forEach((p) => p.addEventListener('scroll', () => moreCue(wrap), { passive: true }));
  if (still) {
    begin(app, wrap, still);
    return true;
  }
  // the reveal waits (dark, nothing shown) until the room's hero is decoded, so it never pops in mid-sequence
  const vu = wrap.querySelector<HTMLElement>('.vu');
  vu?.classList.add('pre');
  let started = false;
  const go = () => {
    if (started || !wrap.isConnected || !vu || vu.classList.contains('ready')) return;
    started = true;
    vu.classList.remove('pre');
    begin(app, wrap, false);
  };
  void Promise.race([preloadHero(list[0].id), new Promise<boolean>((r) => window.setTimeout(() => r(false), HOLD_MS))]).then(go);
  list.slice(1).forEach((v) => void preloadHero(v.id));
  (wrap.querySelector('.vu-skip') as HTMLElement | null)?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
  return true;
}


function close(app: PluginHost, wrap: HTMLElement, thenLevelUp = true): void {
  clearTimers();
  if (markSeen(app.data, idsOf(wrap))) app.persist();
  wrap.remove();
  // anything that was waiting behind this sheet (the level-up sheet on Results) plays now
  if (thenLevelUp && app.screen === 'results') emit('unlock-closed', { screen: app.screen, app });
}

registerHook('screen-render', (p: { screen: string; app: PluginHost }) => {
  const { app, screen } = p;
  if (screen !== 'career' && screen !== 'results') return;
  if (app.data.onboarding.tutorial === 'pending') return;
  if (screen === 'results') {
    const list = resultUnlocks(app.data, app.data.lastResult);
    if (!list.length) return;
    // the level-up sheet waits behind this one (it is skipped while a sheet is open) and plays on 'unlock-closed'
    showUnlocks(app, list);
    return;
  }
  // Career: World Tour venues that opened without being seen (newest first)
  showUnlocks(app, pendingArrivals(app.data));
});

registerAction('vu-skip', (app) => {
  const wrap = sheetEl(app);
  if (!wrap) return;
  wrap.querySelector('.vu')?.classList.remove('pre');
  ready(app, wrap, true);
});

/** pager: the next venue plays its (shorter) sequence */
registerAction('vu-next', (app) => {
  const wrap = sheetEl(app);
  if (!wrap) return;
  const scenes = [...wrap.querySelectorAll<HTMLElement>('.vu-scene')];
  const k = scenes.findIndex((c) => !c.hidden);
  const next = Math.min(scenes.length - 1, k + 1);
  if (next === k) return;
  const id = scenes[k].dataset.id;
  if (id && markSeen(app.data, [id])) app.persist();
  scenes.forEach((c, i) => (c.hidden = i !== next));
  wrap.querySelectorAll('.vu-dots i').forEach((d, i) => d.classList.toggle('on', i === next));
  const count = wrap.querySelector('.vu-count');
  if (count) count.textContent = `${next + 1} of ${scenes.length}`;
  const vu = wrap.querySelector<HTMLElement>('.vu')!;
  const still = app.reducedMotion();
  vu.classList.remove('ready', 'snap', 'play');
  if (!still) void vu.offsetWidth; // restart the CSS animations on the newly shown scene
  if (!still) vu.classList.add('play');
  else vu.classList.add('ready');
  begin(app, wrap, still);
  // reduced motion: the scene is ready at once (begin finds the sheet already ready), so refresh its cues here
  if (still) {
    moreCue(wrap);
    focusVisit(wrap);
  }
});

registerAction('vu-later', (app) => {
  const wrap = sheetEl(app);
  if (wrap) close(app, wrap);
});

/** same route as the Career venue chips (and Results' Visit) */
registerAction('wt-visit', (app, [id]) => {
  const wrap = sheetEl(app);
  if (wrap) close(app, wrap, false);
  if (!isVenueOpen(app.data, id)) return;
  (app as unknown as { action(a: string): void }).action(app.screen === 'career' ? `venue:${id}` : `visit:${id}`);
});
