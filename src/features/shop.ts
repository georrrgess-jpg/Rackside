/**
 * Pro Shop: one obvious place to buy cues, ball sets, cloths and table trim.
 *
 * Before this, buying lived inside Club's Cue Locker and Decor tabs, mixed with earned rewards, and a
 * purchase still had to be equipped in a second step. The shop is a bottom-bar tab (also reached from the
 * coin counter, Club and Results). Every card shows its price; tapping one opens a product sheet with a
 * large preview on the player's own table and a single "Buy & equip" button.
 */
import { registerScreen, registerAction, registerSlot, registerHook, ACTIONS, type PluginHost } from '../ui/plugins';
import { ITEMS, VENUES, item, venue, type Item } from '../game/data';
import { buy, equip, isVenueOpen, nextVenue } from '../game/economy';
import { LOADOUT_SLOTS, type SaveData, type LoadoutSlot } from '../game/save';
import { bottomNav, esc, swatch, screenHeader } from '../ui/screens';
import { icon } from '../ui/icons';
import { paintBallSwatches, paintLook } from './studio';
import { closeSheetAnimated } from '../ui/fx';
import { sfx } from '../audio/engine';
import './shop.css';

type Cat = 'featured' | 'cue' | 'balls' | 'felt' | 'trim' | 'extras';
const CATS: { id: Cat; name: string; slots: Item['slot'][] }[] = [
  { id: 'featured', name: 'Featured', slots: [] },
  { id: 'cue', name: 'Cues', slots: ['cue'] },
  { id: 'balls', name: 'Ball sets', slots: ['balls'] },
  { id: 'felt', name: 'Cloth', slots: ['felt'] },
  { id: 'trim', name: 'Table trim', slots: ['trim'] },
  { id: 'extras', name: 'Extras', slots: ['ferrule', 'shelf', 'chalk', 'rail', 'sign', 'prop', 'emblem', 'frame'] },
];
const SLOT_NAME: Record<string, string> = { cue: 'Cue', balls: 'Ball set', felt: 'Cloth', trim: 'Table trim', ferrule: 'Ferrule', shelf: 'Lounge', chalk: 'Chalk', rail: 'Rails', sign: 'Lounge', prop: 'Lounge', emblem: 'Player card', frame: 'Player card' };

const ui: { cat: Cat; scroll: number } = { cat: 'featured', scroll: 0 };

/** everything sold for coins */
const FOR_SALE = (): Item[] => ITEMS.filter((it) => it.price > 0);

export type ShopState = 'equipped' | 'owned' | 'buy' | 'short' | 'locked';
export function shopState(s: SaveData, it: Item): ShopState {
  if (s.equipped[it.slot] === it.id) return 'equipped';
  if (s.owned.includes(it.id)) return 'owned';
  if (!isVenueOpen(s, it.venue)) return 'locked';
  return s.coins >= it.price ? 'buy' : 'short';
}
/** items the player could buy right now */
export function affordable(s: SaveData): Item[] {
  return FOR_SALE().filter((it) => shopState(s, it) === 'buy');
}

function coins(n: number, cls = ''): string {
  return `<span class="sp-coins tnum ${cls}"><i class="coin sm" aria-hidden="true"></i>${n.toLocaleString()}</span>`;
}

function card(s: SaveData, it: Item): string {
  const st = shopState(s, it);
  const v = venue(it.venue);
  const foot =
    st === 'equipped'
      ? `<span class="sp-tag eq">${icon('check')}In use</span>`
      : st === 'owned'
        ? `<span class="sp-tag own">Owned · equip</span>`
        : st === 'locked'
          ? `<span class="sp-tag lock">${icon('lock')}${esc(v.name)}</span>`
          : `<span class="sp-price${st === 'buy' ? ' can' : ''}">${coins(it.price)}</span>`;
  const label = `${it.name}, ${SLOT_NAME[it.slot] ?? it.slot}. ${st === 'equipped' ? 'In use' : st === 'owned' ? 'Owned' : st === 'locked' ? `Opens with ${v.name}` : `${it.price} coins${st === 'short' ? `, ${it.price - s.coins} more needed` : ''}`}`;
  return `<button class="sp-card ${st}${it.slot === 'cue' ? ' is-cue' : ''}" data-act="sp-open:${it.id}" aria-label="${esc(label)}">
    <span class="sp-art">${swatch(it)}</span>
    <span class="sp-nm">${esc(it.name)}</span>
    <span class="sp-kind">${esc(SLOT_NAME[it.slot] ?? it.slot)}</span>
    ${foot}
  </button>`;
}

function rail(title: string, sub: string, list: Item[], s: SaveData): string {
  if (!list.length) return '';
  return `<section class="sp-sec"><h2 class="section-h">${title}${sub ? ` <small>${sub}</small>` : ''}</h2><div class="sp-rail">${list.map((it) => card(s, it)).join('')}</div></section>`;
}
function grid(title: string, sub: string, list: Item[], s: SaveData): string {
  if (!list.length) return '';
  // V10: long grids show 12 and fold the rest, so new stock never turns a tab into a wall
  const head = list.slice(0, 12);
  const rest = list.slice(12);
  const more = rest.length
    ? `<details class="more-locked sp-more"><summary class="row-btn collapsed"><span class="rb-ico" aria-hidden="true">${icon('bag')}</span><span><b class="tnum">Show ${rest.length} more</b><small>${esc(title)}</small></span>${icon('right')}</summary><div class="sp-grid">${rest.map((it) => card(s, it)).join('')}</div></details>`
    : '';
  return `<section class="sp-sec"><h2 class="section-h">${title}${sub ? ` <small>${sub}</small>` : ''}</h2><div class="sp-grid">${head.map((it) => card(s, it)).join('')}</div>${more}</section>`;
}

const byPrice = (a: Item, b: Item) => a.price - b.price || a.name.localeCompare(b.name);
const byPriceDesc = (a: Item, b: Item) => b.price - a.price || a.name.localeCompare(b.name);

function featured(s: SaveData): string {
  const sale = FOR_SALE();
  const can = sale.filter((it) => shopState(s, it) === 'buy').sort(byPriceDesc);
  const saving = sale
    .filter((it) => shopState(s, it) === 'short')
    .sort(byPrice)
    .slice(0, 8);
  // the newest open venue's stock: what just arrived in the shop
  const open = VENUES.filter((v) => isVenueOpen(s, v.id));
  const newest = open[open.length - 1];
  const fresh = newest ? sale.filter((it) => it.venue === newest.id && shopState(s, it) !== 'equipped').sort(byPrice) : [];
  const nv = nextVenue(s.xp);
  const soon = nv ? sale.filter((it) => it.venue === nv.id).sort(byPrice) : [];
  const pick = (slot: Item['slot']) => can.find((it) => it.slot === slot);
  const deals = (['cue', 'balls', 'felt', 'trim'] as const).map(pick).filter((x): x is Item => !!x);
  return `${rail('Ready to buy', can.length ? `<span class="tnum">${can.length}</span> you can afford` : '', deals.length >= 2 ? [...deals, ...can.filter((x) => !deals.includes(x))].slice(0, 10) : can.slice(0, 10), s)}
    ${can.length ? '' : `<div class="card sp-empty"><b>Nothing you can afford yet</b><span class="muted small">Win a rack to earn coins. The cheapest item here is ${coins(saving[0]?.price ?? 0)}.</span><button class="btn btn-primary btn-sm" data-act="quick">${icon('play')}Play a rack</button></div>`}
    ${rail('Saving up', 'closest first', saving, s)}
    ${newest ? rail(`New at ${esc(newest.name)}`, '', fresh.slice(0, 10), s) : ''}
    ${nv ? rail(`Coming with ${esc(nv.name)}`, `opens at <span class="tnum">${nv.xp.toLocaleString()}</span> XP`, soon.slice(0, 10), s) : ''}`;
}

function category(s: SaveData, cat: Cat): string {
  const def = CATS.find((c) => c.id === cat)!;
  const all = ITEMS.filter((it) => def.slots.includes(it.slot));
  const sale = all.filter((it) => it.price > 0);
  const now = sale.filter((it) => shopState(s, it) === 'buy' || shopState(s, it) === 'short').sort(byPrice);
  const mine = all.filter((it) => s.owned.includes(it.id) || s.equipped[it.slot] === it.id).sort((a, b) => Number(s.equipped[b.slot] === b.id) - Number(s.equipped[a.slot] === a.id) || byPrice(a, b));
  const later = sale.filter((it) => shopState(s, it) === 'locked').sort((a, b) => venue(a.venue).xp - venue(b.venue).xp || byPrice(a, b));
  const earned = all.filter((it) => it.price < 0 && !s.owned.includes(it.id)).length;
  const earnNote = earned
    ? `<button class="card sp-earned" data-act="sp-club:${cat}">${icon('trophy')}<span><b><span class="tnum">${earned}</span> more ${esc(def.name.toLowerCase())} are earned, not bought</b><span class="muted small">Rivals, cups, tours and goals award them. Your Locker shows how each one is earned.</span></span>${icon('right')}</button>`
    : '';
  return `${grid('For sale', now.length ? `<span class="tnum">${now.filter((it) => s.coins >= it.price).length}</span> you can afford` : '', now, s)}
    ${now.length ? '' : `<p class="muted small sp-none">${later.length ? 'Everything open to you here is bought. More stock arrives as new venues open.' : 'You own every item here that is for sale.'}</p>`}
    ${grid('Yours', '', mine, s)}
    ${grid('Opens later', later.length > 8 ? `next <span class="tnum">8</span> of <span class="tnum">${later.length}</span> · reach the venue to buy` : 'reach the venue to buy', later.slice(0, 8), s)}
    ${earnNote}`;
}

function shopScreen(app: PluginHost): string {
  const s = app.data;
  const can = affordable(s).length;
  const tabs = CATS.map((c) => {
    const n = c.id === 'featured' ? can : FOR_SALE().filter((it) => c.slots.includes(it.slot) && shopState(s, it) === 'buy').length;
    if (c.id === 'extras' && !ITEMS.some((it) => c.slots.includes(it.slot) && it.price > 0)) return '';
    return `<button class="chip-btn${ui.cat === c.id ? ' on' : ''}" role="tab" aria-selected="${ui.cat === c.id}" data-act="sp-cat:${c.id}">${c.name}${n ? `<span class="sp-n tnum" aria-label="${n} affordable">${n}</span>` : ''}</button>`;
  }).join('');
  return `<div class="screen has-nav shop"><div class="column">
    ${screenHeader({ title: 'Pro Shop', right: 'wallet', coins: s.coins, walletStatic: true })}
    <div class="card sp-bank">
      <span class="sp-bank-ico" aria-hidden="true">${icon('bag')}</span>
      <span class="sp-bank-t"><span class="kicker">Your coins</span><b class="tnum">${coins(s.coins, 'big')}</b><span class="muted small">Win racks, clear drills and finish daily quests to earn more.</span></span>
      <button class="btn btn-secondary btn-sm" data-act="quick">${icon('play')}Earn</button>
    </div>
    <p class="screen-hint">Tap anything to see it on your table. One tap buys it and puts it to use.</p>
    <div class="chip-row sp-tabs" role="tablist" aria-label="Shop sections">${tabs}</div>
    <div class="sp-body">${ui.cat === 'featured' ? featured(s) : category(s, ui.cat)}</div>
  </div>${bottomNav('shop')}</div>`;
}

// ---------------------------------------------------------------- product sheet
const STAGE_SLOTS = LOADOUT_SLOTS as readonly string[];

function sheetHtml(s: SaveData, it: Item, done = false): string {
  const st = shopState(s, it);
  const v = venue(it.venue);
  const stage = STAGE_SLOTS.includes(it.slot);
  const art = stage
    ? `<div class="sp-stage"><canvas class="sp-stage-cv" aria-hidden="true"></canvas><span class="sp-stage-tag">${done ? 'Your table now' : st === 'equipped' ? 'On your table' : 'Preview on your table'}</span></div><div class="sp-sheet-sw">${swatch(it)}</div>`
    : `<div class="sp-sheet-art">${swatch(it)}</div>`;
  let main = '';
  let sub = '';
  let money = '';
  if (done) {
    main = `<div class="sp-done" role="status">${icon('check')}<span><b>Bought and ${it.slot === 'sign' ? 'applied' : 'equipped'}</b><span class="muted small">You will see it in your next rack.</span></span></div>
      <button class="btn btn-primary" data-act="quick">${icon('play')}Play a rack</button>
      <button class="btn btn-ghost" data-act="close-sheet">Keep shopping</button>`;
  } else if (st === 'buy') {
    money = `<p class="sp-money tnum">Price ${coins(it.price)} <span class="muted">·</span> you have ${coins(s.coins)} <span class="muted">→</span> ${coins(s.coins - it.price)} left</p>`;
    main = `<button class="btn btn-primary sp-buy" data-act="sp-buy:${it.id}">${icon('bag')}Buy &amp; equip · ${it.price.toLocaleString()}</button>`;
  } else if (st === 'short') {
    const pct = Math.max(4, Math.min(100, Math.round((s.coins / it.price) * 100)));
    money = `<div class="sp-save"><p class="tnum">${coins(s.coins)} of ${coins(it.price)} saved</p><div class="bar" role="progressbar" aria-valuenow="${s.coins}" aria-valuemax="${it.price}"><i style="width:${pct}%"></i></div></div>`;
    main = `<button class="btn btn-ghost sp-buy" aria-disabled="true" data-act="noop">Need ${(it.price - s.coins).toLocaleString()} more coins</button>`;
    sub = `<button class="btn btn-secondary" data-act="quick">${icon('play')}Play a rack to earn coins</button>`;
  } else if (st === 'owned') {
    main = `<button class="btn btn-primary sp-buy" data-act="sp-equip:${it.id}">${icon('check')}${it.slot === 'sign' ? 'Apply' : 'Equip'}</button>`;
  } else if (st === 'equipped') {
    main = `<button class="btn btn-ghost sp-buy" aria-disabled="true" data-act="noop">${icon('check')}In use</button>`;
  } else {
    main = `<button class="btn btn-ghost sp-buy" aria-disabled="true" data-act="noop">${icon('lock')}Unlocks at ${v.xp.toLocaleString()} XP</button>`;
    sub = `<p class="muted small sp-lock-note">Sold once ${esc(v.name)} opens. You have <span class="tnum">${s.xp.toLocaleString()}</span> XP, and every rack you play earns more.</p>`;
  }
  const studio = stage && !done ? `<button class="btn btn-ghost btn-sm" data-act="sp-studio:${it.id}">${icon('brush')}Compare in the Studio</button>` : '';
  return `<div class="sheet-wrap" data-sheet="shop"><div class="card sheet sp-sheet${done ? ' done' : ''}" role="dialog" aria-modal="true" aria-labelledby="sp-h">
    ${art}
    <span class="kicker">${esc(SLOT_NAME[it.slot] ?? it.slot)} · ${esc(v.name)}</span>
    <h2 id="sp-h">${esc(it.name)}</h2>
    <p class="muted small sp-desc">${esc(it.desc)}</p>
    ${money}${main}${sub}${studio}
    ${done ? '' : `<button class="btn btn-ghost btn-sm" data-act="close-sheet">Close</button>`}
  </div></div>`;
}

function openSheet(app: PluginHost, id: string, done = false): void {
  const it = item(id);
  if (!it) return;
  app.root.querySelector('[data-sheet="shop"]')?.remove();
  app.root.insertAdjacentHTML('beforeend', sheetHtml(app.data, it, done));
  const wrap = app.root.querySelector('[data-sheet="shop"]') as HTMLElement | null;
  if (!wrap) return;
  // tap outside the card closes it
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap) closeSheetAnimated(wrap, app.reducedMotion());
  });
  paintBallSwatches(wrap);
  const cv = wrap.querySelector('.sp-stage-cv') as HTMLCanvasElement | null;
  if (cv && LOADOUT_SLOTS.includes(it.slot as LoadoutSlot)) {
    // the bought (or previewed) item on the player's own table
    requestAnimationFrame(() => {
      try {
        paintLook(cv, app.data, { [it.slot]: it.id });
      } catch (e) {
        console.warn('[rackside] shop preview failed', e);
      }
    });
  }
  (wrap.querySelector('.sp-buy:not([aria-disabled]), .sp-done ~ .btn-primary, .btn-primary') as HTMLElement | null)?.focus({ preventScroll: true });
}

function rememberScroll(app: PluginHost): void {
  const sc = app.root.querySelector('.screen.shop:not(.leaving)') as HTMLElement | null;
  if (sc) ui.scroll = sc.scrollTop;
}
function rerender(app: PluginHost): void {
  rememberScroll(app);
  app.render();
  const sc = app.root.querySelector('.screen.shop:not(.leaving)') as HTMLElement | null;
  if (sc) sc.scrollTop = ui.scroll;
}

/** remember which affordable items the player has seen, so the Shop tab only lights up for new ones */
function markSeen(app: PluginHost): void {
  const ids = affordable(app.data).map((it) => it.id);
  const seen = (app.data.ext['shop-seen'] as string[] | undefined) ?? [];
  if (ids.every((id) => seen.includes(id))) return;
  app.data.ext['shop-seen'] = [...new Set([...seen.filter((id) => !app.data.owned.includes(id)), ...ids])];
  app.persist();
}
export function unseenDeals(s: SaveData): number {
  const seen = (s.ext['shop-seen'] as string[] | undefined) ?? [];
  return affordable(s).filter((it) => !seen.includes(it.id)).length;
}

registerScreen('shop', {
  render: shopScreen,
  tab: 'shop',
  after: (app) => markSeen(app),
});

registerAction('sp-cat', (app, [c]) => {
  if (!CATS.some((x) => x.id === c)) return;
  ui.cat = c as Cat;
  app.render();
  const sc = app.root.querySelector('.screen.shop:not(.leaving)') as HTMLElement | null;
  const tabs = sc?.querySelector('.sp-tabs') as HTMLElement | null;
  // keep the tabs in view, and the chosen tab visible inside the scrolling row
  if (sc && tabs && sc.scrollTop > tabs.offsetTop - 8) sc.scrollTop = Math.max(0, tabs.offsetTop - 8);
  (tabs?.querySelector('.chip-btn.on') as HTMLElement | null)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
});
registerAction('sp-open', (app, [id]) => openSheet(app, id));
registerAction('sp-buy', (app, [id]) => {
  const r = buy(app.data, id);
  if (!r.ok) {
    app.toast(r.reason);
    return;
  }
  app.data = equip(r.save, id);
  app.persist();
  sfx.chime();
  rerender(app);
  openSheet(app, id, true);
});
registerAction('sp-equip', (app, [id]) => {
  const next = equip(app.data, id);
  if (next === app.data) return;
  app.data = next;
  app.persist();
  rerender(app);
  app.toast(`${item(id)?.name} ${item(id)?.slot === 'sign' ? 'applied' : 'equipped'}. You will see it in your next rack.`);
});
registerAction('sp-studio', (app, [id]) => {
  app.go('studio');
  ACTIONS['st-pv']?.(app, [id]);
});
registerAction('sp-club', (app, [cat]) => {
  // the Club Locker opens on the same slot; its "more" row lists how each item is earned
  const host = app as PluginHost & { clubUi?: { tab: string; sel: string | null; filter: string } };
  if (host.clubUi) host.clubUi = { tab: 'locker', sel: null, filter: cat === 'extras' ? 'extras' : cat };
  app.go('club');
});

// ---------------------------------------------------------------- entry points
registerSlot('club-shop', (s) => {
  const n = affordable(s).length;
  return `<button class="card sp-entry" data-act="nav:shop"><span class="sp-entry-ico" aria-hidden="true">${icon('bag')}</span><span><b>Pro Shop</b><span>${n ? `<span class="tnum">${n}</span> item${n === 1 ? '' : 's'} you can buy now` : 'Cues, ball sets, cloth and table trim'} · ${coins(s.coins)}</span></span>${icon('right')}</button>`;
});
registerSlot('results-links', (s) => {
  const n = affordable(s).length;
  return n ? `<button class="btn btn-ghost btn-sm sp-res" data-act="nav:shop">${icon('bag')}Shop <span class="sp-n tnum">${n}</span></button>` : '';
});

// a small dot on the Shop tab when something newly affordable is waiting
registerHook('screen-render', ({ app }: { app: PluginHost }) => {
  if (!app?.data) return;
  const btn = app.root.querySelector('.screen:not(.leaving) .bottom-nav .nav-btn[data-act="nav:shop"]') as HTMLElement | null;
  if (!btn || app.screen === 'shop') return;
  const n = unseenDeals(app.data);
  if (n) {
    btn.insertAdjacentHTML('beforeend', `<i class="sp-dot" aria-hidden="true"></i>`);
    btn.setAttribute('aria-label', `Shop, ${n} new item${n === 1 ? '' : 's'} you can afford`);
  }
});

// test surface
export const __shop = { ui, shopScreen, sheetHtml, CATS };
