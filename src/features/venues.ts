/**
 * Career venue picker: a horizontally snapping carousel of venue cards (art, rival progress, cup
 * status, completion) with the selected venue centred and marked, and the next venue to open teased
 * as a locked card with its XP progress. Choosing a card uses the existing `venue:<id>` route. Locked
 * cards route to `vp-peek` (a toast with what is needed). Read-only: nothing here changes the save.
 */
import { registerSlot, registerHook, registerAction, type PluginHost } from '../ui/plugins';
import type { SaveData } from '../game/save';
import { VENUES, cup, venue, rival } from '../game/data';
import type { Item } from '../game/data';
import { venueLedger } from '../game/economy';
import { bg, art } from '../art';
import { icon } from '../ui/icons';
import { esc, careerVenueId, careerAllOpen } from '../ui/screens';
import { roomStyle, shelf, swatch } from './arrival';
import { crest, isNewVenue, venueKey, FLAVOR } from './venue-art';
import { heroBg } from './venue-hero';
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
  /** the venue's rivals with whether each has been beaten (for the portrait row) */
  rivals: { id: string; name: string; portrait: string; color: string; beaten: boolean }[];
  /** the cup's name, for the status line */
  cupName: string;
  /** a short shelf preview: the best cue, a cloth and a ball set (only some are drawn) */
  preview: Item[];
  shelfCount: number;
  shelfOwned: number;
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
    rivals: v.rivals.map((r) => {
      const rv = rival(r);
      return { id: r, name: rv.name, portrait: rv.portrait, color: rv.color ?? '#c9bde6', beaten: (s.rivalWins[r] ?? 0) > 0 };
    }),
    cupName: c?.name ?? '',
    preview: previewOf(id),
    shelfCount: shelf(id).length,
    shelfOwned: shelf(id).filter((i) => s.owned.includes(i.id)).length,
  };
}

/** the best cue, one cloth and one ball set from the venue's shelf */
function previewOf(id: string): Item[] {
  const items = shelf(id);
  const best = (slot: Item['slot']) => items.filter((i) => i.slot === slot).sort((a, b) => b.price - a.price)[0];
  return [best('cue'), best('felt'), best('balls')].filter(Boolean) as Item[];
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
const cupShort = (c: CupState) => (c === 'won' ? 'Cup won' : c === 'run' ? 'Cup live' : 'Cup open');

function label(c: PickCard): string {
  if (!c.open) return `${c.name}, locked. Opens at ${c.xp.toLocaleString()} XP, ${c.toGo.toLocaleString()} XP to go.`;
  return `${c.name}. ${c.rivalsBeaten} of ${c.rivalsTotal} rivals beaten${c.cup !== 'none' ? `, ${cupWord(c.cup)}` : ''}${c.complete ? ', complete' : ''}${c.selected ? '. Selected' : ''}`;
}

/** a small progress ring with the completed count inside */
function ring(done: number, total: number, cls = 'vp-ring'): string {
  const full = total > 0 && done >= total;
  return `<span class="${cls}${full ? ' full' : ''}" aria-hidden="true"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" class="rt"/><circle cx="18" cy="18" r="15" class="rf" style="stroke-dasharray:${((94.2 * done) / Math.max(1, total)).toFixed(1)} 94.2"/></svg><b class="tnum">${full ? icon('check') : done || ''}</b></span>`;
}

/** the three rivals as portraits; a beaten rival carries a tick, an unbeaten one a glowing ring */
function portraits(c: PickCard): string {
  return `<span class="vp-faces" aria-hidden="true">${c.rivals.map((r) => `<span class="vp-face${r.beaten ? ' beat' : ''}" style="--rc:${r.color};background-image:url('${art(r.portrait)}')">${r.beaten ? `<i>${icon('check')}</i>` : ''}</span>`).join('')}</span>`;
}

/** shelf preview: real artwork of the best cue, a cloth and (for the chosen and new rooms) a ball set */
function shelfRow(c: PickCard): string {
  if (!c.shelfCount) return '';
  const withBalls = c.selected || isNewVenue(c.id);
  const items = c.preview.filter((i) => withBalls || i.slot !== 'balls');
  const more = c.shelfCount - items.length;
  return `<span class="vp-shelf" aria-hidden="true">${items.map((i) => swatch(i)).join('')}${more > 0 ? `<small class="vp-more-n tnum">+${more}</small>` : ''}</span>`;
}

/** V23: one stop on the route line under the posters (open, here, complete, next to open) */
function pathNode(st: 'open' | 'sel' | 'done' | 'next', pct = 100): string {
  return `<span class="vp-node ${st}" style="--np:${pct}%" aria-hidden="true"><i>${st === 'done' ? icon('check') : st === 'next' ? icon('lock') : ''}</i></span>`;
}

function openCard(c: PickCard): string {
  const tag = c.selected ? `<span class="vp-tag on">${icon('check')}Here</span>` : c.complete ? `<span class="vp-tag done">${icon('star')}Complete</span>` : '';
  const cupChip = c.cup === 'none' ? '' : `<span class="vp-cup ${c.cup}" title="${esc(c.cupName)}: ${cupWord(c.cup)}">${icon('trophy')}<small>${cupShort(c.cup)}</small></span>`;
  const vk = venueKey(c.id);
  const flav = FLAVOR[c.id];
  return `<li class="vp-item"><button class="vp-card${c.selected ? ' sel' : ''}${c.complete ? ' done' : ''}" style="${roomStyle(c.id)}"${vk ? ` data-vk="${vk}"` : ''} data-act="venue:${c.id}" aria-pressed="${c.selected}" aria-label="${esc(label(c))}">
    <span class="vp-art" style="background:${bg(venue(c.id).art)}"></span><span class="vp-shade"></span>
    <span class="vp-top">${tag}<span class="vp-led tnum" aria-hidden="true">${ring(c.ledgerDone, c.ledgerTotal)}<span>${c.ledgerDone ? `${c.ledgerDone}/${c.ledgerTotal}` : `${c.ledgerTotal} goals`}</span></span></span>
    <span class="vp-bot">
      <span class="vp-title">${isNewVenue(c.id) ? crest(c.id, 'v-crest') : ''}<span class="vp-tt"><b class="vp-name">${esc(c.name)}</b>${flav ? `<small class="vp-flav">${esc(flav)}</small>` : ''}</span></span>
      <span class="vp-meta">${portraits(c)}<span class="tnum vp-rv">${c.rivalsBeaten ? `${c.rivalsBeaten}/${c.rivalsTotal}<small> rivals</small>` : `${c.rivalsTotal}<small> to beat</small>`}</span>${cupChip}</span>
      ${shelfRow(c)}
    </span>
  </button>${pathNode(c.complete ? 'done' : c.selected ? 'sel' : 'open')}</li>`;
}

function nextCard(c: PickCard): string {
  const pct = Math.round(c.pct * 100);
  const vk = venueKey(c.id);
  return `<li class="vp-item"><button class="vp-card locked next" style="${roomStyle(c.id)}"${vk ? ` data-vk="${vk}"` : ''} data-act="vp-peek:${c.id}" aria-label="${esc(label(c))}">
    <span class="vp-art" style="background:${bg(venue(c.id).art)}"></span><span class="vp-shade"></span>
    <span class="vp-lock" aria-hidden="true">${icon('lock')}</span>
    <span class="vp-sil" aria-hidden="true">${c.rivals.map(() => '<i></i>').join('')}<small>${c.rivals.length} rivals</small></span>
    <span class="vp-bot"><span class="vp-kick">Next venue</span><b class="vp-name">${esc(c.name)}</b><span class="vp-meta tnum"><span>${c.toGo.toLocaleString()} XP to go</span><span class="vp-gate">${c.xp.toLocaleString()} XP</span></span><span class="bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progress to ${esc(c.name)}"><i style="width:${pct}%"></i></span></span>
  </button>${pathNode('next', pct)}</li>`;
}

export function pickerHtml(s: SaveData, selected: string): string {
  const m = pickerModel(s, selected);
  const tail = m.more ? `<li class="vp-item vp-tail"><span class="vp-more tnum"><b>+${m.more}</b><small>more venue${m.more === 1 ? '' : 's'} open as you level up</small></span></li>` : '';
  return `<section class="vp" aria-label="Venues">
    <h2 class="section-h">Venues <small class="tnum">${m.openCount} of ${m.total} open</small></h2>
    <ul class="vp-track" role="list">${m.cards.map(openCard).join('')}${m.next ? nextCard(m.next) : ''}${tail}</ul>
  </section>`;
}

/**
 * The selected venue's header under the carousel: its art cropped wide and washed in the room palette, the
 * crest, a one-line flavor, the blurb and the completion ring (which opens the ledger).
 */
export function detailHtml(s: SaveData, id: string): string {
  const v = venue(id);
  const led = venueLedger(s, id);
  const r = led.complete ? icon('check') : `<svg class="ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" class="rt"/><circle cx="18" cy="18" r="15" class="rf" style="stroke-dasharray:${((94.2 * led.done) / Math.max(1, led.total)).toFixed(1)} 94.2"/></svg>`;
  const vk = venueKey(id);
  // V22: the first venue has no gate; before any progress it reads as an invitation, not "0 XP" and "0 of 4"
  const fresh = led.done === 0;
  const kick = FLAVOR[id] ?? (v.xp === 0 ? (s.xp === 0 ? 'First venue · play to earn XP' : 'First venue · open from the start') : `Level gate · ${v.xp.toLocaleString()} XP`);
  return `<div class="vp-detail${vk ? ` v-${vk}` : ''}" style="${roomStyle(id)}"><span class="vb-art" style="background:${heroBg(v.id)}" aria-hidden="true"></span><span class="vb-wash" aria-hidden="true"></span>
    <span class="vb-body">${isNewVenue(id) ? `<span class="vb-crest" aria-hidden="true">${crest(id, 'v-crest')}</span>` : ''}<span class="vb-txt"><small class="vb-kick">${esc(kick)}</small><b class="vb-name">${esc(v.name)}</b><p class="vp-blurb" title="${esc(v.blurb)}">${esc(v.blurb)}</p></span></span>
    <button class="ledger-pill${led.complete ? ' complete' : ''}" data-act="ledger:${id}" aria-label="Venue completion ${led.done} of ${led.total}">${r}<span class="tnum">${fresh ? `${led.total} goals` : `${led.done} of ${led.total}`}</span></button></div>`;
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
