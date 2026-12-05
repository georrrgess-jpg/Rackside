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
import { rival, cup, type Venue } from '../game/data';
import { isVenueOpen } from '../game/economy';
import { art, bg } from '../art';
import { icon } from '../ui/icons';
import { esc } from '../ui/screens';
import { audio } from '../audio/engine';
import { pendingArrivals, resultUnlocks, markSeen, shownThisSession, shelf, roomStyle } from './arrival';
import './unlock.css';

/** timeline (seconds at full speed): lock breaks, panel is ready */
const T_BREAK = 0.85;
const T_READY = 2.4;
/** scenes after the first in a pager play a shorter version */
const QUICK = 0.45;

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

function sceneHtml(s: SaveData, v: Venue, i: number, n: number): string {
  const c = v.cup ? cup(v.cup) : undefined;
  const sh = shelf(v.id);
  const rivals = v.rivals
    .map((id) => {
      const r = rival(id);
      return `<li><span class="avatar" style="background-image:url('${art(r.portrait)}')" role="img" aria-label="${esc(r.name)}"></span><b>${esc(r.name)}</b><small>${esc(r.tag)}${r.reward ? ' · signature cue' : ''}</small></li>`;
    })
    .join('');
  const facts = [
    c ? `<li class="vu-fact"><i class="trophy" aria-hidden="true"></i><span><b>${esc(c.name)}</b><small>The venue's cup</small></span></li>` : '',
    sh.length
      ? `<li class="vu-fact"><span class="vu-ico" aria-hidden="true">${icon('shelf')}</span><span><b>${sh.length} new on the shelf</b><small>${esc(sh.slice(0, 2).map((x) => x.name).join(', '))}${sh.length > 2 ? '…' : ''}</small></span></li>`
      : '',
  ].join('');
  const last = i === n - 1;
  return `<section class="vu-scene${i ? ' quick' : ''}" data-id="${v.id}" style="${roomStyle(v.id)}" aria-label="${esc(v.name)}${n > 1 ? `, ${i + 1} of ${n}` : ''}"${i ? ' hidden' : ''}>
    <div class="vu-art" style="background:${bg(v.art)}"></div>
    <div class="vu-wash"></div>
    <div class="vu-shade"></div>
    <div class="vu-head">
      <span class="vu-kicker"><span>Venue unlocked</span></span>
      <h2 class="vu-name" aria-label="${esc(v.name)}"><span aria-hidden="true">${letters(v.name)}</span></h2>
      <span class="vu-xp tnum">${icon('check')}${v.xp.toLocaleString()} XP reached</span>
    </div>
    <div class="vu-sweep"></div>
    <div class="vu-flash"></div>
    <div class="vu-door l"></div><div class="vu-door r"></div>
    <div class="vu-fx lock"><i class="vu-ring"></i><i class="vu-ring b"></i>${burst(12, T_BREAK + 0.02, 150, 3)}</div>
    <div class="vu-fx title">${burst(10, 1.85, 120, 8)}</div>
    <div class="vu-lock" aria-hidden="true"><div class="vu-lock-in"><i class="sh"></i><i class="bd"></i></div></div>
    <div class="vu-panel">
      <p class="vu-blurb">${esc(v.blurb)}</p>
      <ul class="vu-rivals" aria-label="Rivals at ${esc(v.name)}">${rivals}</ul>
      ${facts ? `<ul class="vu-facts">${facts}</ul>` : ''}
      <button class="btn btn-primary vu-visit" data-act="wt-visit:${v.id}">Visit ${esc(v.name)} ${icon('right')}</button>
      <div class="vu-acts">${last ? '' : `<button class="btn btn-secondary btn-sm" data-act="vu-next">Next venue ${icon('right')}</button>`}<button class="btn btn-ghost btn-sm" data-act="vu-later">${n > 1 ? 'Later for all' : 'Later'}</button></div>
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
}

function begin(app: PluginHost, wrap: HTMLElement, still: boolean): void {
  const scene = activeScene(wrap);
  if (!scene) return;
  const k = scene.classList.contains('quick') ? QUICK : 1;
  clearTimers();
  // the chime lands on the lock breaking (muted players hear nothing: the engine checks)
  timers.push(window.setTimeout(() => wrap.isConnected && audio.chime(), still ? 60 : T_BREAK * k * 1000));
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
  begin(app, wrap, still);
  if (!still) (wrap.querySelector('.vu-skip') as HTMLElement | null)?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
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
  if (wrap) ready(app, wrap, true);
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
