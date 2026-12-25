/**
 * Story presentation: the cinematic scene player, the Story journal and the Home story card.
 *
 * Scenes play at natural moments only: on Results once the summary has settled, on Home, and in
 * Career (after any venue arrival sheet). Never during a rack, never while the title or a sheet is
 * up, never two at once, and at most one automatic scene per screen visit. Shown beats are recorded
 * in ext.story as the scene starts, so nothing replays unasked; the journal replays any seen chapter.
 * Read-only for everything else: no coins, XP or items.
 */
import { registerScreen, registerAction, registerSlot, registerHook, type PluginHost } from '../ui/plugins';
import type { SaveData } from '../game/save';
import { rival, venue } from '../game/data';
import { art, bg } from '../art';
import { heroBg } from './venue-hero';
import { icon } from '../ui/icons';
import { esc, screenHeader, bottomNav } from '../ui/screens';
import { CHAPTERS, ensureStory, markSeen, clearRecap, nextScene, replayScene, chapterProgress, currentChapter, nextObjective, stateOf, type Scene, type Line } from '../game/story';
import { lockedHero } from './v22-kit';
import './story.css';

// ---------------------------------------------------------------- speakers
function speakerName(s: SaveData, who: string): string {
  if (who === 'velvet') return 'Velvet';
  if (who === 'narrator') return '';
  if (who === 'you') return s.onboarding.name || 'You';
  return rival(who).name;
}
function portrait(who: string, expr?: Line['expr']): string {
  if (who === 'narrator') return '';
  if (who === 'velvet') return art(expr === 'wave' ? 'coach_wave' : 'coach_velvet');
  if (who === 'you') return art('avatar_player');
  if (expr && expr !== 'wave') {
    const a = art(`rival_${who}_${expr}`);
    if (a) return a;
  }
  return art(rival(who).portrait);
}
/** player-side speakers stand left, everyone else right */
const sideOf = (who: string) => (who === 'velvet' || who === 'you' ? 'left' : 'right');
function fill(s: SaveData, text: string): string {
  return text.replace(/\{name\}/g, s.onboarding.name || 'friend');
}

// ---------------------------------------------------------------- scene player
interface Player {
  el: HTMLElement;
  scene: Scene;
  i: number;
  typing: number;
  full: string;
  who: string | null;
  bgVenue: string | null;
  done: () => void;
  prevFocus: Element | null;
  /** screen the scene opened over: navigating away ends it */
  screen: string;
  host: HTMLElement;
}
let playing: Player | null = null;
export function scenePlaying(): boolean {
  return !!playing;
}

function reduced(app: PluginHost): boolean {
  return app.reducedMotion();
}

function setLine(app: PluginHost, p: Player): void {
  const s = app.data;
  const { line, venue: vid } = p.scene.lines[p.i];
  const el = p.el;
  const still = reduced(app);
  // backdrop: crossfade when the room changes
  if (vid !== p.bgVenue) {
    const layer = document.createElement('div');
    layer.className = 'st-bg';
    // the sharp hero fitted to the width at the top, its reflection below (not the 560 px thumbnail stretched over the screen)
    layer.innerHTML = `<i class="st-bg-a" style="background:${heroBg(vid, '50% 30%/cover no-repeat')}"></i><i class="st-bg-a st-bg-r" style="background:${heroBg(vid, '50% 30%/cover no-repeat')}"></i>`;
    el.querySelector('.st-bgs')!.appendChild(layer);
    const olds = [...el.querySelectorAll('.st-bg')].slice(0, -1);
    if (still) olds.forEach((o) => o.remove());
    else {
      requestAnimationFrame(() => layer.classList.add('in'));
      window.setTimeout(() => olds.forEach((o) => o.remove()), 700);
    }
    if (still) layer.classList.add('in');
    p.bgVenue = vid;
  }
  // portrait: slide a new card in when the speaker changes
  const stage = el.querySelector('.st-stage') as HTMLElement;
  if (line.who !== p.who || (line.expr && stage.dataset.expr !== line.expr)) {
    stage.querySelectorAll('.st-portrait').forEach((o) => {
      o.classList.add('out');
      window.setTimeout(() => o.remove(), still ? 0 : 260);
    });
    const src = portrait(line.who, line.expr);
    if (src) {
      const img = document.createElement('img');
      img.className = `st-portrait ${sideOf(line.who)}${line.who === 'velvet' && line.expr === 'wave' ? ' cutout' : ''}`;
      img.src = src;
      img.alt = '';
      img.decoding = 'async';
      stage.appendChild(img);
      if (still) img.classList.add('in');
      else requestAnimationFrame(() => requestAnimationFrame(() => img.classList.add('in')));
    }
    stage.dataset.expr = line.expr ?? '';
    p.who = line.who;
  }
  const name = speakerName(s, line.who);
  const box = el.querySelector('.st-box') as HTMLElement;
  box.classList.toggle('narr', line.who === 'narrator');
  box.classList.toggle('right', sideOf(line.who) === 'right' && line.who !== 'narrator');
  const nameEl = el.querySelector('.st-name') as HTMLElement;
  nameEl.textContent = name;
  nameEl.hidden = !name;
  const text = el.querySelector('.st-text') as HTMLElement;
  const sr = el.querySelector('.st-sr') as HTMLElement;
  p.full = fill(s, line.text);
  // screen readers get the whole line at once; the visual line types out
  sr.textContent = `${name ? `${name}: ` : ''}${p.full}`;
  const count = el.querySelector('.st-count') as HTMLElement;
  count.textContent = `${p.i + 1} / ${p.scene.lines.length}`;
  window.clearInterval(p.typing);
  p.typing = 0;
  if (still) {
    text.textContent = p.full;
    return;
  }
  let n = 0;
  text.textContent = '';
  p.typing = window.setInterval(() => {
    n = Math.min(p.full.length, n + 2);
    text.textContent = p.full.slice(0, n);
    if (n >= p.full.length) {
      window.clearInterval(p.typing);
      p.typing = 0;
    }
  }, 28);
}

function advance(app: PluginHost): void {
  const p = playing;
  if (!p) return;
  if (p.typing) {
    window.clearInterval(p.typing);
    p.typing = 0;
    (p.el.querySelector('.st-text') as HTMLElement).textContent = p.full;
    return;
  }
  if (p.i + 1 >= p.scene.lines.length) return closeScene(app);
  p.i++;
  setLine(app, p);
}

export function closeScene(app: PluginHost): void {
  const p = playing;
  if (!p) return;
  playing = null;
  window.clearInterval(p.typing);
  p.host.inert = false;
  const el = p.el;
  if (reduced(app)) el.remove();
  else {
    el.classList.add('leaving');
    window.setTimeout(() => el.remove(), 260);
  }
  (p.prevFocus as HTMLElement | null)?.focus?.({ preventScroll: true });
  p.done();
}

/** play a scene over the current screen. `record` marks its beats seen as it starts. */
export function playScene(app: PluginHost, scene: Scene, record: boolean, done: () => void = () => {}): boolean {
  if (playing || !scene.lines.length) return false;
  if (record) {
    if (scene.kind === 'recap') clearRecap(app.data);
    else markSeen(app.data, scene.beats.map((b) => b.id));
    app.persist();
  }
  const ch = scene.chapter;
  const n = CHAPTERS.indexOf(ch) + 1;
  const el = document.createElement('div');
  el.className = `st-scene${reduced(app) ? ' still' : ''}`;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', `${scene.kind === 'recap' ? 'Story so far' : `Chapter ${n}: ${ch.title}`}`);
  el.innerHTML = `<div class="st-bgs" aria-hidden="true"></div><div class="st-shade" aria-hidden="true"></div>
    <header class="st-head"><span class="st-chap"><span class="kicker">${scene.kind === 'recap' ? 'The story so far' : `Chapter ${n}`}</span><b>${esc(ch.title)}</b></span><button class="st-skip" type="button">Skip scene</button></header>
    <div class="st-stage" aria-hidden="true"></div>
    <div class="st-box"><span class="st-name"></span><p class="st-text" aria-hidden="true"></p><p class="st-sr sr-only" aria-live="polite"></p>
      <button class="st-next" type="button" aria-label="Next line"><span class="st-count tnum"></span><span class="st-tap">Tap to continue</span>${icon('right')}</button></div>`;
  document.body.appendChild(el);
  const p: Player = { el, scene, i: 0, typing: 0, full: '', who: null, bgVenue: null, done, prevFocus: document.activeElement, screen: app.screen, host: app.root };
  playing = p;
  // the menu underneath is out of reach (and out of the accessibility tree) while the scene plays
  app.root.inert = true;
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    if ((e.target as HTMLElement).closest('.st-skip')) return closeScene(app);
    advance(app);
  });
  el.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      closeScene(app);
    } else if ((e.key === 'Enter' || e.key === ' ') && !(e.target as HTMLElement).closest('.st-skip')) {
      e.preventDefault();
      advance(app);
    } else if (e.key === 'Tab') {
      // keep focus inside the scene: two controls
      e.preventDefault();
      const skip = el.querySelector('.st-skip') as HTMLElement;
      const next = el.querySelector('.st-next') as HTMLElement;
      (document.activeElement === skip ? next : skip).focus();
    }
  });
  setLine(app, p);
  if (!reduced(app)) requestAnimationFrame(() => el.classList.add('in'));
  else el.classList.add('in');
  // focus for keyboards and screen readers, without a ring for touch players
  (el.querySelector('.st-next') as HTMLElement).focus({ preventScroll: true, focusVisible: false } as FocusOptions);
  return true;
}

// ---------------------------------------------------------------- when scenes play
/** true while something else owns the screen: a rack, the title, any sheet */
function busy(app: PluginHost): boolean {
  if (playing || app.ctl || app.screen === 'match') return true;
  if ((app as unknown as { title: unknown }).title) return true;
  if (app.root.querySelector('.sheet-wrap') || document.querySelector('.sheet-wrap')) return true;
  return app.data.onboarding.tutorial === 'pending';
}

let visit = '';
let visitPlayed = false;
let timer = 0;
let titleWait = 0;

function autoPlay(app: PluginHost, screen: string, delay: number): void {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    if (app.screen !== screen || visitPlayed) return;
    if ((app as unknown as { title: unknown }).title) {
      // the title covers the menu: try again once Play has been tapped
      window.clearInterval(titleWait);
      titleWait = window.setInterval(() => {
        if ((app as unknown as { title: unknown }).title) return;
        window.clearInterval(titleWait);
        autoPlay(app, screen, 500);
      }, 400);
      return;
    }
    if (busy(app)) return;
    const sc = nextScene(app.data);
    if (!sc) return;
    visitPlayed = true;
    playScene(app, sc, true, () => {
      if (app.screen === 'home' || app.screen === 'story') app.render();
    });
  }, delay);
}

/**
 * V26 (ONB-3): where a waiting scene may start by itself, and after how long (ms). Never over Results:
 * the coins, XP and rank reveal own that screen, so the scene waits for the next Home visit.
 */
export function autoPlayDelay(screen: string, still: boolean): number | null {
  if (screen === 'home') return still ? 200 : 600;
  if (screen === 'career') return still ? 200 : 450;
  return null;
}

registerHook('screen-render', (p: { screen: string; app: PluginHost }) => {
  const { screen, app } = p;
  // first render of the session: give saves from before the story their state (and one recap)
  if (app.data.ext.story === undefined || stateOf(app.data) !== app.data.ext.story) {
    const before = JSON.stringify(app.data.ext.story ?? null);
    ensureStory(app.data);
    if (JSON.stringify(app.data.ext.story) !== before) app.persist();
  }
  if (playing && playing.screen !== screen) closeScene(app);
  if (screen !== visit) {
    visit = screen;
    visitPlayed = false;
  }
  const wait = autoPlayDelay(screen, reduced(app));
  if (wait !== null) autoPlay(app, screen, wait);
  else window.clearTimeout(timer);
});

// ---------------------------------------------------------------- actions
registerAction('st-play', (app) => {
  if (playing) return;
  const sc = nextScene(app.data);
  if (!sc) {
    app.toast('No new scenes yet. Keep playing.');
    return;
  }
  playScene(app, sc, true, () => app.render());
});
registerAction('st-replay', (app, [id]) => {
  const sc = replayScene(app.data, id);
  if (sc) playScene(app, sc, false);
});

// ---------------------------------------------------------------- journal
function bar(v: number, n: number, label: string): string {
  return `<span class="bar st-bar" role="progressbar" aria-valuenow="${v}" aria-valuemin="0" aria-valuemax="${n}" aria-label="${esc(label)}"><i style="width:${n ? Math.round((v / n) * 100) : 0}%"></i></span>`;
}

function nextButton(s: SaveData, cls = ''): string {
  const o = nextObjective(s);
  return `<button class="st-go ${cls}" data-act="${esc(o.act)}"><span class="st-go-txt"><small>Next</small><b>${esc(o.label)}</b>${o.detail && o.act !== 'st-play' ? `<span class="st-go-detail">${esc(o.detail)}</span>` : ''}</span>${icon(o.act === 'st-play' ? 'play' : 'right')}</button>`;
}

function journal(app: PluginHost): string {
  const s = app.data;
  const views = chapterProgress(s);
  const firstLocked = views.findIndex((v) => v.state === 'locked');
  const cur = currentChapter(s);
  // V22: nothing open yet: the first chapter becomes a hero with the one step left
  const fresh = firstLocked === 0;
  const cards = views
    .map((v) => {
      const c = v.chapter;
      const n = v.index + 1;
      if (v.state === 'locked') {
        const near = v.index === firstLocked;
        if (fresh && near) {
          const o = nextObjective(s);
          return lockedHero({
            bg: heroBg(c.venue, 'center 45%/cover no-repeat'),
            faces: [art('coach_velvet')],
            kicker: `Chapter ${n} · ${c.title}`,
            title: 'Your story starts here',
            lead: `${c.teaser} Unlocks: ${v.unlock}.`,
            done: 0,
            need: 1,
            line: '1 step to go',
            cta: { act: o.act, label: o.label },
            tone: '#ffc45f',
          });
        }
        // V10: later locked chapters fold into one row below the list
        if (!near) return '';
        return `<section class="card st-ch locked" aria-label="Chapter ${n}, locked">
          ${near ? `<div class="st-ch-art" style="background:${bg(venue(c.venue).art)}"><span class="st-ch-n">Chapter ${n}</span></div>` : ''}
          <div class="st-ch-body">${near ? '' : `<span class="kicker">Chapter ${n}</span>`}<b class="st-ch-title">${near ? esc(c.title) : 'Locked'}</b>${near ? `<p>${esc(c.teaser)}</p>` : ''}<p class="st-lock">${icon('lock')}<span>Unlocks: ${esc(v.unlock)}</span></p></div>
        </section>`;
      }
      const isCur = c === cur && v.state !== 'done';
      const prog = `${v.seen} of ${v.total} scenes${v.sideTotal ? ` · side stories ${v.sideSeen}/${v.sideTotal}` : ''}`;
      return `<section class="card st-ch${v.state === 'done' ? ' done' : ''}${isCur ? ' cur' : ''}" aria-label="Chapter ${n}: ${esc(c.title)}${v.state === 'done' ? ', complete' : ''}">
        <div class="st-ch-art" style="background:${bg(venue(c.venue).art)}"><span class="st-ch-n">Chapter ${n}${v.state === 'done' ? ` · ${icon('check')}Complete` : isCur ? ' · Now playing' : ''}</span></div>
        <div class="st-ch-body"><b class="st-ch-title">${esc(c.title)}</b><p>${esc(c.recap)}</p>
          <span class="st-prog small tnum">${prog}</span>${bar(v.seen, v.total, `${c.title} progress`)}
          <div class="st-ch-acts"><button class="btn btn-secondary btn-sm" data-act="st-replay:${c.id}" aria-label="Replay chapter ${n}, ${esc(c.title)}">${icon('replay')}Replay</button></div>
          ${isCur ? nextButton(s, 'in-card') : ''}
        </div>
      </section>`;
    })
    .join('');
  const done = views.filter((v) => v.state === 'done').length;
  const later = views.filter((v) => v.state === 'locked' && v.index !== firstLocked).length;
  // V22: later chapters as silhouetted thumbnails of their rooms
  const sil = views
    .filter((v) => v.state === 'locked' && v.index !== firstLocked)
    .map((v) => `<li class="st-sil" aria-label="Chapter ${v.index + 1}, locked"><span class="st-sil-art" style="background:${bg(venue(v.chapter.venue).art)}"></span><span class="st-sil-n tnum">${v.index + 1}</span>${icon('lock')}</li>`)
    .join('');
  const laterRow = later ? `<section class="st-later" aria-label="${later} more chapters"><h2 class="section-h">${later} more chapter${later === 1 ? '' : 's'} <small>Each one opens with a new room</small></h2><ul class="st-sils">${sil}</ul></section>` : '';
  return `<div class="screen story-screen has-nav"><div class="column">
    ${screenHeader({ title: 'Story', back: 'nav:home' })}
    ${fresh ? '' : `<section class="card st-intro"><img class="st-intro-face" src="${art('coach_velvet')}" alt=""><div><span class="kicker">Last Call · ${done ? `${done} of ${views.length} chapters complete` : `${views.length} chapters to open`}</span><p>A corner bar, a coach with a past, and one gold card from the Gilded Hotel. Each room you open adds a scene.</p></div></section>`}
    ${cards}
    ${laterRow}
  </div>${bottomNav('play')}</div>`;
}

registerScreen('story', { render: journal, tab: 'play' });

// ---------------------------------------------------------------- Home card
registerSlot('home-story', (s) => {
  if (s.onboarding.tutorial === 'pending') return '';
  const st = stateOf(s);
  const ch = currentChapter(s);
  const n = CHAPTERS.indexOf(ch) + 1;
  const begun = st.seen.includes(ch.beats[0].id);
  return `<section class="card st-home" aria-label="Story: chapter ${n}, ${esc(ch.title)}">
    <div class="st-home-art" style="background:${bg(venue(ch.venue).art)}" aria-hidden="true"></div>
    <div class="st-home-top"><span class="kicker">Chapter ${n} · ${esc(ch.title)}</span><button class="st-journal" data-act="nav:story">${icon('star')}Journal</button></div>
    <p class="st-home-line">${esc(begun ? ch.recap : ch.teaser)}</p>
    ${nextButton(s)}
  </section>`;
});
