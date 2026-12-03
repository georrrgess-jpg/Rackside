/**
 * World Tour discoverability:
 * - Venue arrival cards: the first Career visit after a V8 venue opens shows a skippable card per
 *   venue (art, room palette, the three rivals, cup and shelf). Seen state: s.seen['arrive:<venueId>'].
 *   The card never changes the Career selection unless the player taps Visit.
 * - Career venue card for V8 venues: cup rewards, drills, shelf and venue rewards in one place.
 * - Home: one nearby objective and one reward to aim for, both routable and pinnable. No timers,
 *   no expirations, nothing compulsory. Read-only: nothing here grants items or currency.
 */
import { registerAction, registerSlot, registerHook, type PluginHost } from '../ui/plugins';
import type { SaveData } from '../game/save';
import { VENUES, LESSONS, ITEMS, CUP_BALLS, V8_ROOM, TOURS, rival, venue, cup, item, goal, type Venue, type Item } from '../game/data';
import { isVenueOpen, tourOpen, tourBests, tourTotal, venueLedger, currentTarget, canPin, recommendation } from '../game/economy';
import { V8_VENUE_IDS } from '../game/chapters8';
import { V10_VENUE_IDS } from '../game/chapters10';
import { art, bg } from '../art';
import { icon } from '../ui/icons';
import { esc, careerVenueId } from '../ui/screens';
import { cueSvg } from '../ui/cue';
import './arrival.css';

/** World Tour-style venues (V8 and V10): arrival cards, the Career venue card and Home goals */
const V8 = new Set<string>([...V8_VENUE_IDS, ...V10_VENUE_IDS]);
export const arriveKey = (id: string) => `arrive:${id}`;

/** open V8 venues whose arrival card has not been shown yet (newest first) */
export function pendingArrivals(s: SaveData): Venue[] {
  return VENUES.filter((v) => V8.has(v.id) && isVenueOpen(s, v.id) && !s.seen[arriveKey(v.id)]).sort((a, b) => b.xp - a.xp);
}

/** the venue's shop shelf: coin items that open with it */
export function shelf(venueId: string): Item[] {
  return ITEMS.filter((i) => i.venue === venueId && i.price > 0);
}

function roomStyle(id: string): string {
  const r = V8_ROOM[id];
  return r ? `--room-bg:${r.bg};--room-ink:${r.ink};--room-accent:${r.accent};--room-glow:${r.glow}` : '';
}

function swatch(it: Item): string {
  const c = it.colors ?? {};
  if (it.slot === 'cue') return `<span class="wt-sw cue">${cueSvg(it)}</span>`;
  if (it.slot === 'felt') return `<span class="wt-sw felt" style="background:${c.felt ?? '#137d73'}" aria-hidden="true"></span>`;
  if (it.slot === 'balls') return `<span class="wt-sw balls" aria-hidden="true"><i style="background:#f5c400"></i><i style="background:#1f4fc8"></i><i style="background:linear-gradient(180deg,${c.band ?? '#fff'} 0 26%,#e0302a 26% 74%,${c.band ?? '#fff'} 74%)"></i></span>`;
  if (it.slot === 'trim') return `<span class="wt-sw trim" style="background:linear-gradient(135deg,${c.wood ?? '#8a5a32'} 0 60%,${c.metal ?? '#e0a453'} 60%)" aria-hidden="true"></span>`;
  return `<span class="wt-sw" aria-hidden="true"></span>`;
}

function slotName(it: Item): string {
  return it.slot === 'balls' ? 'ball set' : it.slot === 'cue' ? 'cue' : it.slot;
}

// ---------------------------------------------------------------- arrival cards
function sameGate(v: Venue): Venue[] {
  return VENUES.filter((x) => x.xp === v.xp && x.id !== v.id);
}

function arrivalCard(s: SaveData, v: Venue, i = 0, n = 1): string {
  const c = v.cup ? cup(v.cup) : undefined;
  const rivals = v.rivals
    .map((id) => {
      const r = rival(id);
      return `<li><span class="avatar" style="background-image:url('${art(r.portrait)}')" role="img" aria-label="${esc(r.name)}"></span><b>${esc(r.name)}</b><small>${esc(r.tag)}${r.reward ? ' · signature cue' : ''}</small></li>`;
    })
    .join('');
  const sh = shelf(v.id);
  const gate = sameGate(v);
  return `<article class="wt-arrive-card" style="${roomStyle(v.id)}" aria-label="${esc(v.name)}${n > 1 ? `, ${i + 1} of ${n}` : ''}"${i ? ' hidden' : ''}>
    <div class="wt-arrive-art" style="background:${bg(v.art)}"><span class="wt-arrive-name"><span class="kicker">Now open · ${v.xp.toLocaleString()} XP</span><b>${esc(v.name)}</b></span></div>
    <div class="wt-arrive-body">
      <p>${esc(v.blurb)}</p>
      ${gate.length ? `<p class="small wt-gate">Opened alongside ${gate.map((g) => esc(g.name)).join(' and ')}.</p>` : ''}
      <ul class="wt-rivals" aria-label="Rivals">${rivals}</ul>
      ${c ? `<p class="wt-line"><i class="trophy" aria-hidden="true"></i><span><b>${esc(c.name)}</b> · ${esc(c.conditions)}</span></p>` : ''}
      <p class="wt-line wt-shelf"><span><b>Shelf</b> · ${sh.map((i) => `${esc(i.name)} <span class="tnum">${i.price}</span>`).join(' · ')}</span></p>
      <button class="btn btn-primary" data-act="wt-visit:${v.id}">Visit ${esc(v.name)} ${icon('right')}</button>
    </div>
  </article>`;
}

function arrivalSheet(s: SaveData, list: Venue[], reduced: boolean): string {
  // V10: one venue at a time with a pager, never a wall of cards
  const n = list.length;
  const pager = n > 1 ? `<div class="wt-pager"><span class="wt-dots" aria-hidden="true">${list.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</span><span class="tnum wt-count" aria-live="polite">1 of ${n}</span></div>` : '';
  return `<div class="sheet-wrap wt-arrive-wrap${reduced ? ' still' : ''}" data-sheet="arrival"><div class="card sheet wt-arrive" role="dialog" aria-modal="true" aria-label="${n > 1 ? `${n} new venues open` : `${esc(list[0].name)} is open`}">
    <h2>${n > 1 ? 'New venues' : 'New venue'}</h2>
    ${pager}
    ${list.map((v, i) => arrivalCard(s, v, i, n)).join('')}
    <div class="wt-arrive-acts">${n > 1 ? `<button class="btn btn-secondary btn-sm" data-act="wt-arrive-next">Next venue ${icon('right')}</button>` : ''}<button class="btn btn-ghost btn-sm" data-act="wt-arrive-skip">${n > 1 ? 'Skip all' : 'Not now'}</button></div>
  </div></div>`;
}

/** show the arrival sheet over Career; seen state is recorded as it shows so it never nags */
export function showArrivals(app: PluginHost): boolean {
  const s = app.data;
  const list = pendingArrivals(s);
  if (!list.length || app.root.querySelector('.sheet-wrap')) return false;
  for (const v of list) s.seen[arriveKey(v.id)] = true;
  app.persist();
  app.root.insertAdjacentHTML('beforeend', arrivalSheet(s, list, app.reducedMotion()));
  (app.root.querySelector('[data-sheet="arrival"] .btn-primary') as HTMLElement | null)?.focus({ preventScroll: true });
  return true;
}

registerHook('screen-render', (p: { screen: string; app: PluginHost }) => {
  if (p.screen !== 'career' || p.app.data.onboarding.tutorial === 'pending') return;
  showArrivals(p.app);
});

/** pager: show the next arrival card (the last one swaps Next for Done) */
registerAction('wt-arrive-next', (app) => {
  const sh = app.root.querySelector('[data-sheet="arrival"]');
  if (!sh) return;
  const cards = [...sh.querySelectorAll<HTMLElement>('.wt-arrive-card')];
  const k = cards.findIndex((c) => !c.hidden);
  const next = Math.min(cards.length - 1, k + 1);
  cards.forEach((c, i) => (c.hidden = i !== next));
  sh.querySelectorAll('.wt-dots i').forEach((d, i) => d.classList.toggle('on', i === next));
  const count = sh.querySelector('.wt-count');
  if (count) count.textContent = `${next + 1} of ${cards.length}`;
  if (next === cards.length - 1) sh.querySelector('[data-act="wt-arrive-next"]')?.remove();
  sh.querySelector('.sheet')?.scrollTo({ top: 0 });
});
registerAction('wt-arrive-skip', (app) => {
  app.root.querySelector('[data-sheet="arrival"]')?.remove();
});
registerAction('wt-visit', (app, [id]) => {
  app.root.querySelector('[data-sheet="arrival"]')?.remove();
  if (!isVenueOpen(app.data, id)) return;
  // a deliberate choice: same route as the Career venue chips (and Results' Visit)
  (app as unknown as { action(a: string): void }).action(app.screen === 'career' ? `venue:${id}` : `visit:${id}`);
});
/** route straight to a shop item: the Shop is the one place to buy (V10) */
registerAction('wt-shop', (app, [id]) => {
  if (!item(id)) return;
  app.go('shop');
  (app as unknown as { action(a: string): void }).action(`sp-open:${id}`);
});

// ---------------------------------------------------------------- Career venue card (V8 venues)
registerSlot('career-venue', (s) => {
  const v = venue(careerVenueId);
  if (!V8.has(v.id) || !isVenueOpen(s, v.id)) return '';
  const c = v.cup ? cup(v.cup) : undefined;
  const own = (id: string | undefined) => !!id && s.owned.includes(id);
  const mark = (on: boolean, yes = 'Owned') => (on ? `<span class="wt-own">${icon('check')}${yes}</span>` : '');
  const cupCue = c?.reward ? item(c.reward) : undefined;
  const cupBalls = c ? item(CUP_BALLS[c.id] ?? '') : undefined;
  const felt = ITEMS.find((i) => i.earn?.kind === 'rivals' && i.earn.id === v.id);
  const trim = ITEMS.find((i) => i.slot === 'trim' && i.earn?.kind === 'ledger' && i.earn.id === v.id);
  const drills = LESSONS.filter((l) => l.venue === v.id)
    .map((l) => {
      const done = !!s.lessons[l.id]?.cleared;
      return `<li><span><b>${esc(l.name)}</b><small>${esc(l.text)}</small></span>${done ? mark(true, 'Cleared') : `<button class="btn btn-ghost btn-sm" data-act="lesson:${l.id}" aria-label="Play drill ${esc(l.name)}">${icon('play')}Drill</button>`}</li>`;
    })
    .join('');
  const shelfRows = shelf(v.id)
    .map((it) => `<li><button class="wt-shelf-item" data-act="wt-shop:${it.id}" aria-label="${esc(it.name)} ${slotName(it)}, ${own(it.id) ? 'owned' : `${it.price} coins`}">${swatch(it)}<span><b>${esc(it.name)}</b><small>${slotName(it)}</small></span><span class="tnum wt-price">${own(it.id) ? mark(true) : `<i class="coin sm"></i>${it.price}`}</span></button></li>`)
    .join('');
  const rewards = [
    cupCue && c ? `<li>${swatch(cupCue)}<span><b>${esc(cupCue.name)}${cupBalls ? ` + ${esc(cupBalls.name)} balls` : ''}</b><small>First ${esc(c.name)} title</small></span>${mark(own(cupCue.id))}</li>` : '',
    felt ? `<li>${swatch(felt)}<span><b>${esc(felt.name)} felt</b><small>Beat all three rivals</small></span>${mark(own(felt.id))}</li>` : '',
    trim ? `<li>${swatch(trim)}<span><b>${esc(trim.name)} trim</b><small>Complete the venue: rivals, cup and both drills</small></span>${mark(own(trim.id))}</li>` : '',
  ].join('');
  return `<section class="card wt-venue" style="${roomStyle(v.id)}" aria-label="${esc(v.name)} details">
    <h3 class="wt-h">Venue rewards</h3><ul class="wt-list">${rewards}</ul>
    <h3 class="wt-h">Drills</h3><ul class="wt-list wt-drills">${drills}</ul>
    <h3 class="wt-h">Shelf</h3><ul class="wt-list wt-shelf-list">${shelfRows}</ul>
  </section>`;
});

// ---------------------------------------------------------------- Home: objective + reward
export interface Card {
  kicker: string;
  title: string;
  detail: string;
  act: string;
  pin: string | null;
  thumb: string;
  value?: number;
  need?: number;
}

/** route for a pinnable goal id */
export function goalRoute(id: string): string {
  if (id.startsWith('ledger-')) return `visit:${id.slice(7)}`;
  if (id.startsWith('tour-')) return `tr-open:${id.slice(5)}`;
  if (id.startsWith('item-')) return `wt-shop:${id.slice(5)}`;
  return 'nav:club:goals';
}

function openV8(s: SaveData): Venue[] {
  return VENUES.filter((v) => V8.has(v.id) && isVenueOpen(s, v.id));
}

/** one nearby objective: the pinned goal, else an open Tour, else the newest World Tour venue's next ledger step */
export function nearbyObjective(s: SaveData): Card | null {
  const t0 = currentTarget(s);
  if (t0) {
    const g = goal(t0.id)!;
    const thumb = g.kind === 'ledger' || g.kind === 'tour' ? `<span class="wt-thumb" style="background:${bg(venue(g.venue).art)}"></span>` : item(g.reward) ? swatch(item(g.reward)!) : '';
    return { kicker: 'Pinned goal', title: t0.name, detail: t0.label, act: goalRoute(t0.id), pin: t0.id, thumb, value: t0.value, need: t0.need };
  }
  for (const t of TOURS) {
    if (!tourOpen(s, t) || s.owned.includes(`emblem-tour-${t.id}-gold`)) continue;
    const b = tourBests(s, t.id);
    const i = b.indexOf(0) >= 0 ? b.indexOf(0) : b.indexOf(Math.min(...b));
    const st = t.stops[i];
    return { kicker: 'District Tour', title: t.name, detail: `${tourTotal(s, t.id)}/9 points · stop ${i + 1}: ${venue(st.venue).name} vs ${rival(st.rival).name}`, act: `tr-open:${t.id}`, pin: `tour-${t.id}`, thumb: `<span class="wt-thumb" style="background:${bg(venue(st.venue).art)}"></span>`, value: tourTotal(s, t.id), need: 9 };
  }
  for (const v of openV8(s).reverse()) {
    const L = venueLedger(s, v.id);
    if (L.complete) continue;
    const next = L.items.find((x) => !x.done)!;
    const act = next.act.startsWith('rival:') ? `career-rival:${next.act.slice(6)}` : next.act;
    return { kicker: `${v.name} · ${L.done}/${L.total}`, title: next.label, detail: `Complete the venue for its table trim`, act, pin: `ledger-${v.id}`, thumb: `<span class="wt-thumb" style="background:${bg(v.art)}"></span>`, value: L.done, need: L.total };
  }
  const rec = recommendation(s);
  return rec ? { kicker: 'Next', title: rec.title, detail: rec.detail, act: rec.act, pin: null, thumb: `<span class="wt-thumb ico">${icon('target')}</span>` } : null;
}

/** one reward to aim for: the cheapest World Tour shelf item not yet owned, else a signature cue still to win */
export function aspirationalReward(s: SaveData, avoid: string | null = null): Card | null {
  const items = openV8(s)
    .flatMap((v) => shelf(v.id))
    .filter((i) => !s.owned.includes(i.id) && `item-${i.id}` !== avoid)
    .sort((a, b) => a.price - b.price || Number(b.slot === 'cue') - Number(a.slot === 'cue'));
  const it = items[0];
  if (it) {
    const ok = s.coins >= it.price;
    return { kicker: `${venue(it.venue).name} shelf · ${slotName(it)}`, title: it.name, detail: ok ? `Affordable now · ${it.price} coins` : `${s.coins.toLocaleString()} / ${it.price.toLocaleString()} coins`, act: `wt-shop:${it.id}`, pin: ok ? null : `item-${it.id}`, thumb: swatch(it), value: Math.min(s.coins, it.price), need: it.price };
  }
  for (const v of openV8(s).reverse()) {
    const sig = v.rivals.map((id) => rival(id)).find((r) => r.reward && !s.owned.includes(r.reward));
    if (sig) {
      const cueIt = item(sig.reward!)!;
      return { kicker: `${v.name} · signature cue`, title: cueIt.name, detail: `First win against ${sig.name}`, act: `career-rival:${sig.id}`, pin: null, thumb: swatch(cueIt) };
    }
  }
  return null;
}

function cardHtml(s: SaveData, c: Card, cls: string): string {
  const pinned = !!c.pin && s.pin === c.pin;
  const pinBtn = c.pin && (pinned || canPin(s, c.pin)) ? `<button class="wt-pin${pinned ? ' on' : ''}" data-act="pin:${pinned ? 'none' : c.pin}" aria-pressed="${pinned}" aria-label="${pinned ? `Unpin ${esc(c.title)}` : `Pin ${esc(c.title)}`}">${icon('target')}<span>${pinned ? 'Pinned' : 'Pin'}</span></button>` : '';
  const prog = c.need ? `<span class="bar" role="progressbar" aria-valuenow="${c.value ?? 0}" aria-valuemax="${c.need}" aria-label="${esc(c.title)} progress"><i style="width:${Math.max(0, Math.min(100, ((c.value ?? 0) / c.need) * 100))}%"></i></span>` : '';
  return `<div class="card wt-home ${cls}"><button class="wt-home-go" data-act="${c.act}">${c.thumb}<span class="wt-home-txt"><span class="kicker">${esc(c.kicker)}</span><b>${esc(c.title)}</b><small class="tnum">${esc(c.detail)}</small>${prog}</span>${icon('right')}</button>${pinBtn}</div>`;
}

registerSlot('home-goals', (s) => {
  // first-run guidance (and the Wall Sign hint) keep the classic lines until the World Tour opens
  if (s.onboarding.tutorial === 'pending' || s.stats.racks === 0 || !openV8(s).length) return '';
  if (s.owned.includes('wall-sign') && s.equipped.sign !== 'wall-sign') return '';
  const obj = nearbyObjective(s);
  const rw = aspirationalReward(s, obj?.pin ?? null);
  if (!obj && !rw) return '';
  return `<div class="wt-home-row">${obj ? cardHtml(s, obj, 'obj') : ''}${rw ? cardHtml(s, rw, 'aim') : ''}</div>`;
});
