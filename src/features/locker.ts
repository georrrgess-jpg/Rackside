/**
 * V14 Club Locker picker: slot tabs, the Owned/All view, equip-in-place and the showcase painters.
 *
 * The markup comes from ui/screens.ts (locker, lockerTile, lockerShowcase); the grouping and session state from
 * ui/locker-model.ts. Equipping an owned item patches the open screen (the tile's badge, the showcase) instead of
 * re-rendering, so the grid keeps its scroll position and nothing flashes. Switching slot or view re-renders the
 * Club, restores the grid's position from lockerUi.scroll and never replays an entry stagger.
 */
import { registerAction, registerHook, ACTIONS, type PluginHost } from '../ui/plugins';
import { item, type Item } from '../game/data';
import { equip, unequip } from '../game/economy';
import type { ClubUi } from '../ui/screens';
import { esc, itemState, lockerShowcase, lockerTileState, swatch } from '../ui/screens';
import { cueSvg } from '../ui/cue';
import { MORE_GROUPS, isOwnedItem, lockerGroupById, lockerUi, resolveGroup, scrollKey, type LockerGroupId, type LockerView } from '../ui/locker-model';
import { cueLoupe, paintCardBalls, paintShowcase } from './shop-show';
import { drawBallPreview, warmBallPreview } from '../render/balls';
import './locker.css';

type Host = PluginHost & { clubUi: ClubUi };

const live = (app: PluginHost): HTMLElement | null => app.root.querySelector('.screen.club:not(.leaving) .lk');
const reduced = (app: PluginHost): boolean => app.reducedMotion() || document.documentElement.classList.contains('reduced');

/** restart a one-shot CSS animation class (transform and opacity only, see locker.css) */
function play(el: Element | null, cls: string, app: PluginHost): void {
  if (!el || reduced(app)) return;
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
  el.addEventListener('animationend', () => el.classList.remove(cls), { once: true });
}

/** re-render the Club, keeping keyboard focus on the control that asked for it */
function rerender(app: PluginHost, focusAct?: string): void {
  const had = focusAct && document.activeElement instanceof HTMLElement && document.activeElement.dataset.act === focusAct;
  app.render();
  if (had) (app.root.querySelector(`.screen:not(.leaving) [data-act="${focusAct}"]`) as HTMLElement | null)?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- after each Club render
function accent(it: Item): string {
  const v = it.colors?.accent ?? it.colors?.wrap ?? '#49e4d2';
  return /^#[0-9a-f]{3,8}$/i.test(v) ? v : '#49e4d2';
}
/** a loupe on the inlay of a cue's art, so a pattern reads at tile size (its bitmap is baked lazily by shop-show) */
function addLoupe(box: HTMLElement): void {
  if (box.querySelector('.sp-lp')) return;
  const it = item((box.closest('[data-id]') as HTMLElement | null)?.dataset.id ?? '');
  if (it) box.insertAdjacentHTML('beforeend', `<span class="sp-lp sm" style="--ac:${accent(it)}" aria-hidden="true">${cueLoupe(it, 'inlay')}</span>`);
}
/**
 * Loupes only for cue tiles on or near the grid's viewport. The loupe baker measures every loupe in the document,
 * and measuring a tile that content-visibility skipped forces it to render: 200 cues under All would cost a second.
 */
let loupeIo: IntersectionObserver | null = null;
function addLoupes(lk: HTMLElement): void {
  const show = lk.querySelector('.lk-show.s-cue .lk-show-art') as HTMLElement | null;
  if (show) addLoupe(show);
  const pane = lk.querySelector('.lk-scroll') as HTMLElement | null;
  const boxes = lk.querySelectorAll<HTMLElement>('.lk-tile.s-cue .lk-art');
  loupeIo?.disconnect();
  loupeIo = null;
  if (!boxes.length || !pane) return;
  if (typeof IntersectionObserver === 'undefined') {
    boxes.forEach(addLoupe);
    return;
  }
  const io = new IntersectionObserver(
    (es) => {
      for (const e of es) {
        if (!e.isIntersecting) continue;
        addLoupe(e.target as HTMLElement);
        io.unobserve(e.target);
      }
    },
    { root: pane, rootMargin: '240px 0px' },
  );
  boxes.forEach((b) => io.observe(b));
  loupeIo = io;
}

let showJob = 0;
/** the showcase's ball set: four real balls on the player's own cloth, baked in budgeted slices (never one long task) */
function paintShowBalls(show: HTMLElement): void {
  const cv = show.querySelector('canvas.lk-sc-cv') as HTMLCanvasElement | null;
  const it = item(cv?.dataset.set ?? '');
  if (!cv || !it) return;
  const job = ++showJob;
  const box = cv.parentElement as HTMLElement;
  const W = Math.max(80, box.clientWidth);
  const H = Math.max(40, box.clientHeight);
  const d = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(W * d);
  cv.height = Math.round(H * d);
  cv.style.width = `${W}px`;
  cv.style.height = `${H}px`;
  const g = cv.getContext('2d');
  if (!g) return;
  g.setTransform(d, 0, 0, d, 0, 0);
  const felt = show.style.getPropertyValue('--felt').trim() || '#137d73';
  const r = Math.min(H * 0.3, W / 9.6);
  const balls: [number, number, number][] = [1, 10, 8, 0].map((n, i) => [n, W / 2 + (i - 1.5) * r * 2.2, H / 2 + (i % 2 ? -1 : 1) * r * 0.18 + r * 0.06]);
  const opts = { felt, shadow: false };
  let k = 0;
  const step = (): void => {
    if (job !== showJob || !cv.isConnected) return;
    const t0 = performance.now();
    while (k < balls.length && performance.now() - t0 < 6) {
      const [n, x, y] = balls[k];
      if (!warmBallPreview(it, n, r, d, opts, Math.max(1, 6 - (performance.now() - t0)))) break;
      g.save();
      g.translate(x + r * 0.22, y + r * 0.84);
      g.scale(1, 0.3);
      const sh = g.createRadialGradient(0, 0, 1, 0, 0, r * 1.15);
      sh.addColorStop(0, 'rgba(0,0,0,0.5)');
      sh.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sh;
      g.beginPath();
      g.arc(0, 0, r * 1.15, 0, Math.PI * 2);
      g.fill();
      g.restore();
      drawBallPreview(g, it, n, x, y, r, { y: 0.25 * (k - 1.5), x: 0.12 }, opts);
      k++;
    }
    if (k < balls.length) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function paintShow(app: PluginHost, show: HTMLElement | null): void {
  if (!show) return;
  const it = item(show.dataset.id ?? '');
  if (!it) return;
  const box = show.querySelector('.lk-show.s-cue .lk-show-art, .lk-show-art') as HTMLElement | null;
  if (it.slot === 'cue' && box) addLoupe(box);
  if (it.slot === 'balls') paintShowBalls(show);
  else if (it.slot === 'felt') requestAnimationFrame(() => show.isConnected && paintShowcase(show, it, app.data));
}

function afterRender(app: PluginHost): void {
  const lk = live(app);
  if (!lk) return;
  const pane = lk.querySelector('.lk-scroll') as HTMLElement | null;
  if (pane) {
    // the exact tile height for the off-screen placeholders (see .lk-tile in locker.css), measured on one tile
    const t = pane.querySelector('.lk-sec:not(.lead) .lk-tile') as HTMLElement | null;
    if (t) {
      t.style.contentVisibility = 'visible';
      pane.style.setProperty('--lk-th', `${t.offsetHeight}px`);
      t.style.contentVisibility = '';
    }
    const key = pane.dataset.key ?? '';
    const top = lockerUi.scroll[key];
    if (top) pane.scrollTop = top;
    pane.addEventListener('scroll', () => (lockerUi.scroll[key] = pane.scrollTop), { passive: true });
  }
  paintShow(app, lk.querySelector('.lk-show'));
  addLoupes(lk);
  paintCardBalls(lk);
}
registerHook('screen-render', (p: { screen: string; app: PluginHost }) => {
  if (p?.screen === 'club' && p.app) afterRender(p.app);
});

// ---------------------------------------------------------------- slot and view
registerAction('lk-slot', (app, [id]) => {
  const host = app as Host;
  const g = lockerGroupById(id === 'more' ? lockerUi.more : id);
  if (!g) return;
  if (MORE_GROUPS.includes(g.id)) lockerUi.more = g.id;
  const cur = resolveGroup(host.clubUi.filter, host.clubUi.sel);
  const pane = live(app)?.querySelector('.lk-scroll') as HTMLElement | null;
  if (cur.id === g.id) {
    // the open tab again: back to the top of its grid
    pane?.scrollTo({ top: 0, behavior: reduced(app) ? 'auto' : 'smooth' });
    return;
  }
  host.clubUi = { ...host.clubUi, tab: 'locker', filter: g.id, sel: null };
  delete lockerUi.scroll[scrollKey(g.id, lockerUi.view)];
  rerender(app, `lk-slot:${id}`);
  const lk = live(app);
  play(lk?.querySelector('.lk-scroll') ?? null, 'lk-in', app);
  play(lk?.querySelector('.lk-show') ?? null, 'swap', app);
});

registerAction('lk-view', (app, [v]) => {
  if (v !== 'owned' && v !== 'all') return;
  const host = app as Host;
  const g = resolveGroup(host.clubUi.filter, host.clubUi.sel);
  if (lockerUi.view === v) return;
  lockerUi.view = v as LockerView;
  // the grid starts over from the top: the same tiles are not in the same places any more
  delete lockerUi.scroll[scrollKey(g.id, lockerUi.view)];
  rerender(app, `lk-view:${v}`);
  // a "See all" link at the bottom of the grid: keep the player where they were looking
  play(live(app)?.querySelector('.lk-scroll') ?? null, 'lk-in', app);
});

// ---------------------------------------------------------------- tap a tile
/** update the open Locker in place after the equipped item of `slot` changed (no re-render, no scroll jump) */
function patch(app: PluginHost, slot: Item['slot'], ids: (string | null | undefined)[], popId?: string): void {
  const lk = live(app);
  if (!lk) return;
  const s = app.data;
  for (const tile of lk.querySelectorAll<HTMLElement>(`.lk-tile[data-slot="${slot}"]`)) {
    if (!ids.includes(tile.dataset.id)) continue;
    const it = item(tile.dataset.id ?? '');
    if (!it) continue;
    const t = lockerTileState(s, it);
    tile.classList.toggle('eq', t.eq);
    tile.setAttribute('aria-pressed', String(t.eq));
    tile.setAttribute('aria-label', t.label);
    const st = tile.querySelector('.lk-st');
    if (st) st.innerHTML = t.html;
    if (it.id === popId) play(tile, 'pop', app);
  }
  // (the Equipped row at the top keeps its tiles where they are: nothing in the grid moves under the finger)
  // the showcase follows the slot that changed
  const g = resolveGroup((app as Host).clubUi.filter, (app as Host).clubUi.sel);
  const old = lk.querySelector('.lk-show') as HTMLElement | null;
  if (old && g.slots.includes(slot)) {
    lockerUi.pick[g.id as LockerGroupId] = slot;
    old.insertAdjacentHTML('afterend', lockerShowcase(s, g, slot));
    old.remove();
    const show = lk.querySelector('.lk-show') as HTMLElement | null;
    paintShow(app, show);
    play(show, 'swap', app);
  }
}

/** how an earned item is won, with a way to go and do it */
function earnSheet(app: PluginHost, it: Item): void {
  const st = itemState(app.data, it);
  app.root.querySelector('[data-sheet="lk-earn"]')?.remove();
  const art = it.slot === 'cue' ? cueSvg(it) : it.slot === 'balls' ? `<span class="lk-balls"><canvas class="sp-ball-cv" data-set="${esc(it.id)}" aria-hidden="true"></canvas></span>` : swatch(it);
  const go = st.action && st.action !== 'noop' && !st.action.startsWith('tab:') ? `<button class="btn btn-primary" data-act="${esc(st.action)}">${esc(st.actionLabel)}</button>` : '';
  app.root.insertAdjacentHTML(
    'beforeend',
    `<div class="sheet-wrap" data-sheet="lk-earn"><div class="card sheet lk-earn-sheet" role="dialog" aria-modal="true" aria-labelledby="lk-earn-h">
      <div class="lk-earn-art s-${it.slot}" aria-hidden="true">${art}</div>
      <span class="lk-k">${esc(st.label)}</span>
      <h2 id="lk-earn-h">${esc(it.name)}</h2>
      <p class="lk-earn-how"><b>How to earn it</b><span>${esc(it.earn?.text ?? it.desc)}</span></p>
      ${go}<button class="btn btn-ghost" data-act="close-sheet">Close</button>
    </div></div>`,
  );
  const wrap = app.root.querySelector('[data-sheet="lk-earn"]') as HTMLElement | null;
  if (!wrap) return;
  paintCardBalls(wrap);
  (wrap.querySelector('.btn') as HTMLElement | null)?.focus({ preventScroll: true });
}

registerAction('lk-tap', (app, [id]) => {
  const it = item(id);
  if (!it) return;
  const s = app.data;
  if (!isOwnedItem(s, it)) {
    if (it.price > 0) ACTIONS['sp-open']?.(app, [id]);
    else earnSheet(app, it);
    return;
  }
  const prev = s.equipped[it.slot];
  if (prev === id) {
    const st = itemState(s, it);
    if (st.action.startsWith('unequip:')) {
      app.data = unequip(s, it.slot);
      app.persist();
      patch(app, it.slot, [id]);
      app.toast(`${it.name} removed.`);
    } else {
      const tile = live(app)?.querySelector(`.lk-tile[data-id="${CSS.escape(id)}"]`) ?? null;
      play(tile, 'pop', app);
      app.toast(`${it.name} is ${st.label.toLowerCase()}.`);
    }
    return;
  }
  const next = equip(s, id);
  if (next === s) return;
  app.data = next;
  app.persist();
  patch(app, it.slot, [prev, id], id);
  const verb = it.slot === 'sign' ? 'applied' : 'equipped';
  app.toast(`${it.name} ${verb}.${app.data.live ? ' Your rack in progress keeps its look; this applies from the next rack.' : ' You will see it in your next rack.'}`);
});
