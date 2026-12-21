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

function react(kind: 'good' | 'bad', line: string): void {
  if (!cur || !host) return;
  const id = cur.rivalId;
  const pic = art(`rival_${id}_${kind}`);
  if (!pic) return;
  const m = matchEl();
  if (!m) return;
  m.querySelector('.cast-react')?.remove();
  const rv = rival(id);
  const el = document.createElement('div');
  el.className = `cast-react ${kind}${host.reducedMotion() ? ' still' : ''}`;
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.style.setProperty('--rc', rv.color);
  el.innerHTML = `<span class="cr-pic" style="background-image:url('${pic}')"></span><span class="cr-line"><b>${esc(rv.name)}</b>${esc(line)}</span>`;
  m.appendChild(el);
  // below the status line and the streak badge: both live at the top of the felt slot
  const slot = m.querySelector('.table-slot') as HTMLElement | null;
  if (slot) el.style.top = `${Math.round(slot.getBoundingClientRect().top - m.getBoundingClientRect().top + 48)}px`;
  window.setTimeout(() => el.classList.add('out'), 1900);
  window.setTimeout(() => el.remove(), 2400);
  cur.count++;
  cur.lastAt = cur.shots;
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
  if (cur.count >= 4 || cur.shots - cur.lastAt < 3) return;
  if (j.shooterWins) return react('bad', 'tips their cap. Well played.');
  if (j.shooterLoses) return react('good', 'saw that one coming.');
  if (cur.run === 3) return react('bad', "isn't enjoying this run.");
  if (j.scratched) return react('good', 'will take ball in hand, thanks.');
  if (s.rules.onEight && !j.potted.includes(8) && !j.foul) return react('good', 'breathes again.');
});

registerHook('rack-settled', () => {
  cur = null;
});
