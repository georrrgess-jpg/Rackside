/**
 * Career venue picker: a horizontally snapping carousel of venue cards (art, rival progress, cup
 * status, completion) with the selected venue centred and marked, and the next venue to open teased
 * as a locked card with its XP progress. Choosing a card uses the existing `venue:<id>` route. Locked
 * cards route to `vp-peek` (a toast with what is needed). Read-only: nothing here changes the save.
 */
import { registerSlot, registerHook, registerAction, type PluginHost } from '../ui/plugins';
import type { SaveData } from '../game/save';
import { VENUES, cup, venue } from '../game/data';
import { venueLedger } from '../game/economy';
import { bg } from '../art';
import { icon } from '../ui/icons';
import { esc, careerVenueId, careerAllOpen } from '../ui/screens';
import { roomStyle } from './arrival';
import './venues.css';

export type CupState = 'none' | 'open' | 'run' | 'won';
export interface PickCard {
  id: string;
  name: string;
  open: boolean;
  selected: boolean;
  rivalsBeaten: number;
  rivalsTotal: number;
  cup: CupState;
  ledgerDone: number;
  ledgerTotal: number;
  complete: boolean;
  xp: number;
  /** XP still needed (0 when open) */
  toGo: number;
  /** progress toward the gate, 0..1 (1 when open) */
  pct: number;
}
export interface PickerModel {
  cards: PickCard[];
  /** the next venue to open, as a locked card (null when every venue is open) */
  next: PickCard | null;
  /** venues beyond the teased one */
  more: number;
  openCount: number;
  total: number;
}

function cardOf(s: SaveData, id: string, selected: string): PickCard {
  const v = venue(id);
  const open = s.xp >= v.xp;
  const c = v.cup ? cup(v.cup) : null;
  const led = open ? venueLedger(s, id) : null;
  const beaten = v.rivals.filter((r) => (s.rivalWins[r] ?? 0) > 0).length;
  const cupState: CupState = !c ? 'none' : s.cupsWon.includes(c.id) || s.trophies.includes(c.trophy) ? 'won' : s.cupRun?.cupId === c.id ? 'run' : 'open';
  return {
    id,
    name: v.name,
    open,
    selected: open && id === selected,
    rivalsBeaten: beaten,
    rivalsTotal: v.rivals.length,
    cup: cupState,
    ledgerDone: led?.done ?? 0,
    ledgerTotal: led?.total ?? 0,
    complete: !!led?.complete,
    xp: v.xp,
    toGo: Math.max(0, v.xp - s.xp),
    pct: open ? 1 : Math.max(0, Math.min(1, s.xp / v.xp)),
  };
}

/** every open venue in gate order, then the next one to open (teased), then a count of the rest */
export function pickerModel(s: SaveData, selected: string): PickerModel {
  const sorted = [...VENUES].sort((a, b) => a.xp - b.xp);
  const open = sorted.filter((v) => s.xp >= v.xp);
  const shut = sorted.filter((v) => s.xp < v.xp);
  return {
    cards: open.map((v) => cardOf(s, v.id, selected)),
    next: shut[0] ? cardOf(s, shut[0].id, selected) : null,
    more: Math.max(0, shut.length - 1),
    openCount: open.length,
    total: sorted.length,
  };
}

const cupWord = (c: CupState) => (c === 'won' ? 'cup won' : c === 'run' ? 'cup in progress' : c === 'open' ? 'cup to win' : '');

function label(c: PickCard): string {
  if (!c.open) return `${c.name}, locked. Opens at ${c.xp.toLocaleString()} XP, ${c.toGo.toLocaleString()} XP to go.`;
  return `${c.name}. ${c.rivalsBeaten} of ${c.rivalsTotal} rivals beaten${c.cup !== 'none' ? `, ${cupWord(c.cup)}` : ''}${c.complete ? ', complete' : ''}${c.selected ? '. Selected' : ''}`;
}

function openCard(c: PickCard): string {
  const pips = Array.from({ length: c.rivalsTotal }, (_, i) => `<i${i < c.rivalsBeaten ? ' class="on"' : ''}></i>`).join('');
  const tag = c.selected ? `<span class="vp-tag on">${icon('check')}Here</span>` : c.complete ? `<span class="vp-tag done">${icon('star')}Complete</span>` : '';
  const cupChip = c.cup === 'none' ? '' : `<span class="vp-cup ${c.cup}" title="${cupWord(c.cup)}">${icon('trophy')}${c.cup === 'run' ? '<small>live</small>' : ''}</span>`;
  return `<li class="vp-item"><button class="vp-card${c.selected ? ' sel' : ''}${c.complete ? ' done' : ''}" style="${roomStyle(c.id)}" data-act="venue:${c.id}" aria-pressed="${c.selected}" aria-label="${esc(label(c))}">
    <span class="vp-art" style="background:${bg(venue(c.id).art)}"></span><span class="vp-shade"></span>
    <span class="vp-top">${tag}<span class="vp-led tnum" aria-hidden="true">${c.ledgerDone}/${c.ledgerTotal} done</span></span>
    <span class="vp-bot"><b class="vp-name">${esc(c.name)}</b><span class="vp-meta"><span class="vp-pips" aria-hidden="true">${pips}</span><span class="tnum">${c.rivalsBeaten}/${c.rivalsTotal} rivals</span>${cupChip}</span></span>
  </button></li>`;
}

function nextCard(c: PickCard): string {
  const pct = Math.round(c.pct * 100);
  return `<li class="vp-item"><button class="vp-card locked next" style="${roomStyle(c.id)}" data-act="vp-peek:${c.id}" aria-label="${esc(label(c))}">
    <span class="vp-art" style="background:${bg(venue(c.id).art)}"></span><span class="vp-shade"></span>
    <span class="vp-lock" aria-hidden="true">${icon('lock')}</span>
    <span class="vp-bot"><span class="vp-kick">Next venue</span><b class="vp-name">${esc(c.name)}</b><span class="vp-meta tnum"><span>${c.toGo.toLocaleString()} XP to go</span><span class="vp-gate">${c.xp.toLocaleString()} XP</span></span><span class="bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progress to ${esc(c.name)}"><i style="width:${pct}%"></i></span></span>
  </button></li>`;
}

export function pickerHtml(s: SaveData, selected: string): string {
  const m = pickerModel(s, selected);
  const tail = m.more ? `<li class="vp-item vp-tail"><span class="vp-more tnum"><b>+${m.more}</b><small>more venue${m.more === 1 ? '' : 's'} open as you level up</small></span></li>` : '';
  return `<section class="vp" aria-label="Venues">
    <h2 class="section-h">Venues <small class="tnum">${m.openCount} of ${m.total} open</small></h2>
    <ul class="vp-track" role="list">${m.cards.map(openCard).join('')}${m.next ? nextCard(m.next) : ''}${tail}</ul>
  </section>`;
}

/** the selected venue's line under the carousel: blurb and its completion ring */
export function detailHtml(s: SaveData, id: string): string {
  const v = venue(id);
  const led = venueLedger(s, id);
  const ring = led.complete ? icon('check') : `<svg class="ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" class="rt"/><circle cx="18" cy="18" r="15" class="rf" style="stroke-dasharray:${((94.2 * led.done) / Math.max(1, led.total)).toFixed(1)} 94.2"/></svg>`;
  return `<div class="vp-detail" style="${roomStyle(id)}"><p class="vp-blurb" title="${esc(v.blurb)}">${esc(v.blurb)}</p><button class="ledger-pill${led.complete ? ' complete' : ''}" data-act="ledger:${id}" aria-label="Venue completion ${led.done} of ${led.total}">${ring}<span class="tnum">${led.done} of ${led.total}</span></button></div>`;
}

registerSlot('career-picker', (s) => pickerHtml(s, careerVenueId) + detailHtml(s, careerVenueId));

registerAction('vp-peek', (app, [id]) => {
  const v = venue(id);
  const to = v.xp - app.data.xp;
  app.toast(to > 0 ? `${v.name} opens at ${v.xp.toLocaleString()} XP. ${to.toLocaleString()} XP to go.` : `${v.name} is open.`);
});

// keep the carousel where the player left it, then glide the chosen card to the centre
let lastLeft: number | null = null;
// a Career render replaces the DOM: keep keyboard focus on the card that was chosen
let lastFocus = '';
let focusWired: HTMLElement | null = null;
function wireFocus(root: HTMLElement): void {
  if (focusWired === root) return;
  focusWired = root;
  root.addEventListener('focusin', (e) => {
    const t = e.target as HTMLElement | null;
    lastFocus = t?.classList?.contains('vp-card') ? (t.dataset.act ?? '') : '';
  });
}
function centre(track: HTMLElement, card: HTMLElement): number {
  return Math.max(0, Math.min(track.scrollWidth - track.clientWidth, card.offsetLeft - (track.clientWidth - card.offsetWidth) / 2));
}
registerHook('screen-render', (p: { screen: string; app: PluginHost }) => {
  if (p.screen !== 'career') {
    lastLeft = null;
    return;
  }
  wireFocus(p.app.root);
  const track = p.app.root.querySelector<HTMLElement>('.vp-track');
  if (!track) return;
  if (lastFocus && document.activeElement === document.body) {
    const again = [...track.querySelectorAll<HTMLElement>('.vp-card')].find((c) => c.dataset.act === lastFocus);
    again?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
  }
  const card = track.querySelector<HTMLElement>(careerAllOpen ? '.vp-card.next, .vp-card.sel' : '.vp-card.sel');
  if (!card) return;
  const to = centre(track, card);
  if (lastLeft !== null && !p.app.reducedMotion() && Math.abs(lastLeft - to) > 6) {
    track.scrollLeft = lastLeft;
    requestAnimationFrame(() => track.scrollTo({ left: to, behavior: 'smooth' }));
  } else track.scrollLeft = to;
  lastLeft = to;
  track.addEventListener('scroll', () => (lastLeft = track.scrollLeft), { passive: true });
});
