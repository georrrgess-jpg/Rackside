/**
 * Rival cast presentation: a larger intro card before a fresh rack and two restrained reaction
 * states (pleased, rueful) shown briefly on meaningful moments. Skippable, quiet, and static under
 * reduced motion. Art: Higgsfield (see assets/art/ASSETS.md).
 */
import { registerHook, slot, type PluginHost } from '../ui/plugins';
import type { TurnShot } from '../game/controller';
import type { LiveMatch } from '../game/save';
import { rival, venue } from '../game/data';
import { profile } from '../game/ranked';
import { pairingCue } from '../game/rating';
import { art } from '../art';
import { esc } from '../ui/screens';
import './cast.css';

const RACK_MODES = ['career', 'quick', 'cup', 'ranked', 'tour'];
/** intros shown this session (first meeting each session gets the full card) */
const seen = new Set<string>();

let cur: { rivalId: string; matchId: string; shots: number; lastAt: number; count: number; run: number } | null = null;
let host: PluginHost | null = null;

export function hasCastArt(id: string): boolean {
  return !!art(`rival_${id}_intro`);
}

function matchEl(): HTMLElement | null {
  return host?.root.querySelector('.match') as HTMLElement | null;
}

type Holdable = { hold?(on: boolean): void } | null;
/** intro state lives here, not in the DOM: a remount can drop the card without a close */
let introTimer = 0;
let introCtl: Holdable = null;

function closeIntro(): void {
  window.clearTimeout(introTimer);
  introTimer = 0;
  // V24: the card leaves (it lifts away and the dimmer clears) while the table is already live underneath
  const el = host?.root.querySelector<HTMLElement>('.cast-intro:not(.out)');
  if (el) {
    if (el.classList.contains('still')) el.remove();
    else {
      el.classList.add('out');
      window.setTimeout(() => el.remove(), 240);
    }
  }
  introCtl?.hold?.(false);
  introCtl = null;
}

function showIntro(app: PluginHost, live: LiveMatch): void {
  const rv = rival(live.rivalId);
  const big = art(`rival_${rv.id}_intro`);
  let sub = live.mode === 'cup' ? 'Cup rack' : venue(live.venueId)?.name ?? '';
  let chip = '';
  if (live.mode === 'ranked' && live.ranked) {
    const p = profile(live.ranked.profileId);
    // placement keeps the opponent's rating hidden: a qualitative cue only
    const d = pairingCue(app.data.ranked.rating, live.ranked.oppRating, app.data.ranked.placement < 5);
    sub = d.sub;
    chip = `<span class="rk-diff d-${d.cls}">${d.label}</span>${p ? `<small>${esc(p.style)}</small>` : ''}`;
  }
  const el = document.createElement('div');
  el.className = `cast-intro${app.reducedMotion() ? ' still' : ''}`;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', `Your opponent: ${rv.name}`);
  el.style.setProperty('--rc', rv.color);
  el.innerHTML = `<div class="ci-card">
    <div class="ci-art${big ? '' : ' sq'}" style="background-image:url('${big || art(rv.portrait)}')"></div>
    <div class="ci-text"><span class="kicker">${esc(sub)}</span><b>${esc(rv.name)}</b><span class="ci-tag">${esc(rv.tag)}</span><p>${esc(rv.style)}</p>${chip ? `<div class="ci-chip">${chip}</div>` : ''}${slot('ci-cue', app.data)}</div>
    <button class="btn btn-primary ci-go">Let's play</button>
  </div>`;
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    closeIntro();
  });
  const m = matchEl() ?? app.root;
  m.appendChild(el);
  (el.querySelector('.ci-go') as HTMLElement).focus();
  // hold the table (and an AI break) until the player is ready; let the first frame paint first
  const ctl = app.ctl as Holdable;
  introCtl = ctl;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (introCtl === ctl && el.isConnected) ctl?.hold?.(true);
    }),
  );
  // V10: the card starts the rack on its own (the bar on the button shows when); a tap anywhere starts it sooner
  // V23: a Ranked card carries the versus strip (crests, ratings, stakes), so it stays up a little longer
  const ms = live.mode === 'ranked' ? 3200 : 1600;
  // the bar on the button runs for exactly as long as the card stays
  el.style.setProperty('--ci-dur', `${ms}ms`);
  introTimer = window.setTimeout(closeIntro, ms);
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      closeIntro();
    }
  });
}

/**
 * Where a reaction bubble goes (V26: never over the felt). It is a speech bubble out of the rival's nameplate and it
 * covers that nameplate (plus the middle of the top bar if the line needs the room), so it sits on the HUD, not the
 * table, in portrait and landscape alike. Pure: rects in root coordinates; returns the bubble's left, top, width, height.
 */
export function reactBox(root: { w: number }, plate: { left: number; top: number; width: number; height: number }, want: number): { left: number; top: number; width: number; height: number } {
  const right = plate.left + plate.width;
  const width = Math.round(Math.max(plate.width, Math.min(want, right - 8, root.w * 0.66)));
  return { left: Math.round(right - width), top: Math.round(plate.top), width, height: Math.round(plate.height) };
}

/** at rack end the line goes inside the rack banner plate (features/hud-polish rackBanner) */
function intoBanner(m: HTMLElement, pic: string, name: string, line: string, kind: string): boolean {
  const slotEl = m.querySelector<HTMLElement>('.v26-banner .rb-react');
  if (!slotEl) return false;
  slotEl.classList.add(kind, 'on');
  slotEl.innerHTML = `<span class="cr-pic" style="background-image:url('${pic}')"></span><span class="cr-line"><b>${esc(name)}</b> ${esc(line)}</span>`;
  return true;
}

function react(kind: 'good' | 'bad', line: string, rackEnd = false): void {
  if (!cur || !host) return;
  const id = cur.rivalId;
  const pic = art(`rival_${id}_${kind}`);
  if (!pic) return;
  const m = matchEl();
  if (!m) return;
  cur.count++;
  cur.lastAt = cur.shots;
  const rv = rival(id);
  const still = host.reducedMotion();
  // the rack-end line waits a tick: the controller puts the banner up right after this hook
  if (rackEnd) {
    window.setTimeout(() => {
      if (!m.isConnected || intoBanner(m, pic, rv.name, line, kind)) return;
      bubble(m, pic, rv, line, kind, still);
    }, 0);
    return;
  }
  bubble(m, pic, rv, line, kind, still);
}

function bubble(m: HTMLElement, pic: string, rv: { name: string; color: string }, line: string, kind: string, still: boolean): void {
  m.querySelector('.cast-react')?.remove();
  const plate = m.querySelector<HTMLElement>('.sb-side.them');
  if (!plate) return;
  const el = document.createElement('div');
  el.className = `cast-react v26 ${kind}${still ? ' still' : ''}`;
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.style.setProperty('--rc', rv.color);
  el.innerHTML = `<span class="cr-line"><b>${esc(rv.name)}</b> ${esc(line)}</span><span class="cr-pic" style="background-image:url('${pic}')"></span>`;
  const mr = m.getBoundingClientRect();
  const pr = plate.getBoundingClientRect();
  // about 6.2 px a character at 12 px, two lines, plus the portrait and padding
  const want = Math.ceil(((rv.name.length + line.length + 1) * 6.2) / 2) + 58;
  const b = reactBox({ w: mr.width }, { left: pr.left - mr.left, top: pr.top - mr.top, width: pr.width, height: pr.height }, want);
  el.style.cssText += `;left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px`;
  m.appendChild(el);
  window.setTimeout(() => el.classList.add('out'), 2100);
  window.setTimeout(() => el.remove(), 2450);
}

registerHook('match-start', (p: { mode: string; live: LiveMatch | null; app: PluginHost }) => {
  closeIntro();
  host = p.app;
  cur = null;
  if (!p.live || !RACK_MODES.includes(p.mode)) return;
  const live = p.live;
  cur = { rivalId: live.rivalId, matchId: live.core.id, shots: 0, lastAt: -9, count: 0, run: 0 };
  // a fresh rack only (never on resume), once per rival per session, never during onboarding
  if (live.core.shotNo !== 0 || p.app.data.onboarding?.tutorial === 'pending') return;
  const key = `${live.mode}:${live.rivalId}`;
  if (seen.has(key) && live.mode !== 'ranked') return;
  seen.add(key);
  showIntro(p.app, live);
});

registerHook('turn-shot', (s: TurnShot) => {
  if (!cur || !RACK_MODES.includes(s.mode) || s.matchId !== cur.matchId) return;
  cur.shots++;
  const j = s.judgement;
  cur.run = !j.foul && j.pottedOwn.length ? cur.run + 1 : 0;
  // restrained, rare: at most four per rack, never two within three of the player's shots
  // V26: the rack-end line always plays (it lives in the banner plate, not over the table)
  if (j.shooterWins) return react('bad', 'tips their cap. Well played.', true);
  if (j.shooterLoses) return react('good', 'saw that one coming.', true);
  if (cur.count >= 4 || cur.shots - cur.lastAt < 3) return;
  if (cur.run === 3) return react('bad', "isn't enjoying this run.");
  if (j.scratched) return react('good', 'will take ball in hand, thanks.');
  if (s.rules.onEight && !j.potted.includes(8) && !j.foul) return react('good', 'breathes again.');
});

registerHook('rack-settled', () => {
  cur = null;
});
