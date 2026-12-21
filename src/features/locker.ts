/**
 * Club Locker (V14 picker, V16 setup stage; docs/V16_LOCKER.md): slot tabs, equip-in-place and the stage painters.
 *
 * The markup comes from ui/screens.ts (locker, lockerStage, lockerPicker, lockerTile); the grouping, suggestions and
 * session state from ui/locker-model.ts.
 *  - Equipping an owned card patches the open screen (the two cards, the stage layer that changed, the slot
 *    thumbnail) instead of re-rendering, so the grid keeps its scroll position and nothing flashes.
 *  - Switching slot swaps only the picker's contents; the stage and the tabs stay as they are.
 *  - Balls are painted with the real ball renderer in budgeted slices (never one long task); cue, cloth and trim
 *    are an image and CSS variables, so changing them costs a style recalc.
 */
import { registerAction, registerHook, ACTIONS, type PluginHost } from '../ui/plugins';
import { item, type Item } from '../game/data';
import { equip, unequip } from '../game/economy';
import type { ClubUi } from '../ui/screens';
import { itemState, lockerCloth, lockerPicker, lockerSlotLabel, lockerStageLabel, lockerStageVars, lockerThumb, lockerTileState } from '../ui/screens';
import { cueSvg } from '../ui/cue';
import { deferPastSwap } from '../ui/fx';
import { MAIN_GROUPS, MORE_GROUPS, isOwnedItem, lockerGroupById, lockerUi, resolveGroup, scrollKey, showcaseOf, TIER_LABEL, type LockerGroupId } from '../ui/locker-model';
import { esc } from '../ui/screens';
import { cueLoupe, paintCardBalls } from './shop-show';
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

// ---------------------------------------------------------------- cue loupes
function accent(it: Item): string {
  const v = it.colors?.accent ?? it.colors?.wrap ?? '#49e4d2';
  return /^#[0-9a-f]{3,8}$/i.test(v) ? v : '#49e4d2';
}
/** a loupe on the inlay of a cue's art, so a pattern reads at card size (its bitmap is baked lazily by shop-show) */
function addLoupe(box: HTMLElement): void {
  if (box.querySelector('.sp-lp')) return;
  const it = item((box.closest('[data-id]') as HTMLElement | null)?.dataset.id ?? '');
  if (it) box.insertAdjacentHTML('beforeend', `<span class="sp-lp sm" style="--ac:${accent(it)}" aria-hidden="true">${cueLoupe(it, 'inlay')}</span>`);
}
/**
 * Loupes only for cue cards on or near the grid's viewport. The loupe baker measures every loupe in the document,
 * and measuring a card that content-visibility skipped forces it to render: 200 cues would cost a second.
 */
let loupeIo: IntersectionObserver | null = null;
function addLoupes(lk: HTMLElement): void {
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

// ---------------------------------------------------------------- the stage's balls (sliced, 6 ms a frame)
type BallJob = { cv: HTMLCanvasElement; set: Item | null; felt: string; balls: [number, number, number][]; r: number; k: number; w: number; h: number; shadow: boolean };
let ballJobs: BallJob[] = [];
let ballRaf = 0;
const dpr = (): number => Math.min(2, window.devicePixelRatio || 1);

function pumpBalls(): void {
  ballRaf = 0;
  const t0 = performance.now();
  while (ballJobs.length && performance.now() - t0 < 6) {
    const j = ballJobs[0];
    if (!j.cv.isConnected) {
      ballJobs.shift();
      continue;
    }
    const d = dpr();
    const opts = { felt: j.felt, shadow: false };
    const [n, x, y] = j.balls[j.k];
    if (!warmBallPreview(j.set, n, j.r, d, opts, Math.max(1, 6 - (performance.now() - t0)))) break;
    const g = j.cv.getContext('2d');
    if (!g) {
      ballJobs.shift();
      continue;
    }
    g.setTransform(d, 0, 0, d, 0, 0);
    if (j.k === 0) g.clearRect(0, 0, j.w, j.h);
    if (j.shadow) {
      // a soft contact shadow of our own, falling away from the lamp
      g.save();
      g.translate(x + j.r * 0.22, y + j.r * 0.84);
      g.scale(1, 0.3);
      const sh = g.createRadialGradient(0, 0, 1, 0, 0, j.r * 1.15);
      sh.addColorStop(0, 'rgba(0,0,0,0.5)');
      sh.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sh;
      g.beginPath();
      g.arc(0, 0, j.r * 1.15, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    drawBallPreview(g, j.set, n, x, y, j.r, { y: 0.22 * (j.k - 1.5), x: 0.12 }, opts);
    if (++j.k >= j.balls.length) ballJobs.shift();
  }
  if (ballJobs.length) ballRaf = requestAnimationFrame(pumpBalls);
}
function queueBalls(job: BallJob): void {
  ballJobs = ballJobs.filter((j) => j.cv !== job.cv);
  const d = dpr();
  job.cv.width = Math.round(job.w * d);
  job.cv.height = Math.round(job.h * d);
  job.cv.style.width = `${job.w}px`;
  job.cv.style.height = `${job.h}px`;
  ballJobs.push(job);
  if (!ballRaf) ballRaf = requestAnimationFrame(pumpBalls);
}
/** what the stage's cloth and balls are painted with */
const feltOf = (app: PluginHost): string => {
  const v = item(app.data.equipped.felt ?? '')?.colors?.felt ?? '#137d73';
  return /^#[0-9a-f]{3,8}$/i.test(v) ? v : '#137d73';
};
/** measured stage and thumbnail sizes, per window size (V22) */
const boxSize = new Map<string, [number, number]>();
/** a break about to happen: the cue ball in front of a small rack, the cue lined up behind it (see .lk-st-cue) */
function paintStage(app: PluginHost, lk: HTMLElement): void {
  const cv = lk.querySelector('canvas.lk-st-balls') as HTMLCanvasElement | null;
  const box = cv?.parentElement?.querySelector('.lk-cloth') as HTMLElement | null;
  if (!cv || !box) return;
  // V22: the cloth's size per window size is remembered, so a return visit paints without a layout read in the tap
  const k = `stage|${window.innerWidth}x${window.innerHeight}`;
  const known = boxSize.get(k);
  const g = known ?? [Math.max(80, box.clientWidth), Math.max(40, box.clientHeight)];
  if (!known) boxSize.set(k, g);
  else
    // checked once the swap has painted: a cloth that changed size (another layout) is painted again to fit
    deferPastSwap(() => {
      if (!box.isConnected) return;
      const real: [number, number] = [Math.max(80, box.clientWidth), Math.max(40, box.clientHeight)];
      if (Math.abs(real[0] - g[0]) > 1 || Math.abs(real[1] - g[1]) > 1) {
        boxSize.set(k, real);
        paintStage(app, lk);
      }
    });
  const [W, H] = g;
  const r = Math.max(7, Math.min(19, H * 0.12, W * 0.046));
  // (the Studio button sits bottom right, so the shot is a little above the middle; .lk-st-cue matches 42%)
  const cy = H * 0.42;
  const cx = W * 0.62;
  const ax = W * 0.77;
  const gap = r * 1.76;
  const balls: [number, number, number][] = [
    [0, cx, cy],
    [1, ax, cy],
    [10, ax + gap, cy - r * 1.02],
    [8, ax + gap, cy + r * 1.02],
  ];
  lk.style.setProperty('--lk-r', `${r}px`);
  queueBalls({ cv, set: item(cv.dataset.set ?? '') ?? null, felt: feltOf(app), balls, r, k: 0, w: W, h: H, shadow: true });
}
/** the Balls tab's thumbnail: one ball of the equipped set */
function paintThumb(app: PluginHost, lk: HTMLElement): void {
  const cv = lk.querySelector('canvas.lk-th-ball') as HTMLCanvasElement | null;
  if (!cv) return;
  const k = `thumb|${window.innerWidth}x${window.innerHeight}`;
  const w = boxSize.get(k)?.[0] ?? Math.max(20, cv.clientWidth || 30);
  if (w > 20) boxSize.set(k, [w, w]);
  queueBalls({ cv, set: item(cv.dataset.set ?? '') ?? null, felt: feltOf(app), balls: [[10, w / 2, w / 2]], r: w / 2 - 1.5, k: 0, w, h: w, shadow: false });
}

// ---------------------------------------------------------------- after each Club render / picker swap
/** V22: one measured card height per picker and window size, so a return visit sets it without a layout read */
const tileH = new Map<string, number>();
/** the picker's per-render wiring: exact card height for off-screen placeholders, loupes, ball cards */
function wirePicker(lk: HTMLElement): void {
  const pane = lk.querySelector('.lk-scroll') as HTMLElement | null;
  if (!pane) return;
  const t = pane.querySelector('.lk-tile') as HTMLElement | null;
  if (t) {
    const k = `${pane.dataset.key ?? ''}|${window.innerWidth}x${window.innerHeight}`;
    const known = tileH.get(k);
    if (known) pane.style.setProperty('--lk-th', `${known}px`);
    else {
      // measured after the swap's first frame: inside the tap this read forced a layout of the whole new screen,
      // and the height only matters to off-screen cards (a first visit has no scroll position to restore)
      deferPastSwap(() => {
        if (!t.isConnected) return;
        t.style.contentVisibility = 'visible';
        const h = t.offsetHeight;
        t.style.contentVisibility = '';
        if (h > 0) tileH.set(k, h);
        pane.style.setProperty('--lk-th', `${h}px`);
      });
    }
  }
  addLoupes(lk);
  paintCardBalls(pane);
}
// ---------------------------------------------------------------- V24 showroom: the nameplate on the stage
/** the stage's nameplate: what is on the table in the open group (cue, ball set, cloth, trim...) */
function plateHtml(app: PluginHost, gid: string): string {
  const sc = showcaseOf(app.data, gid as LockerGroupId);
  if (!sc) return '';
  return `<span class="lk-plate t-${sc.tier}" aria-hidden="true"><small>${esc(sc.kicker)} · ${TIER_LABEL[sc.tier]}</small><b>${esc(sc.name)}</b></span>`;
}
/** put (or refresh) the nameplate; `swap` plays its change-over */
function setPlate(app: PluginHost, lk: HTMLElement, gid: string, swap: boolean): void {
  const stage = lk.querySelector('.lk-stage') as HTMLElement | null;
  if (!stage) return;
  if (!stage.querySelector('.lk-ring')) stage.insertAdjacentHTML('beforeend', '<i class="lk-ring" aria-hidden="true"></i>');
  const html = plateHtml(app, gid);
  const old = stage.querySelector('.lk-plate');
  if (old && old.outerHTML === html) return;
  old?.remove();
  if (!html) return;
  stage.insertAdjacentHTML('beforeend', html);
  if (swap) play(stage.querySelector('.lk-plate'), 'lk-plate-in', app);
}
const openGroup = (app: PluginHost): string => resolveGroup((app as Host).clubUi?.filter, (app as Host).clubUi?.sel).id;

function afterRender(app: PluginHost): void {
  const lk = live(app);
  if (!lk) return;
  const pane = lk.querySelector('.lk-scroll') as HTMLElement | null;
  wirePicker(lk);
  if (pane) {
    const top = lockerUi.scroll[pane.dataset.key ?? ''];
    if (top) pane.scrollTop = top;
    pane.addEventListener('scroll', () => (lockerUi.scroll[pane.dataset.key ?? ''] = pane.scrollTop), { passive: true });
  }
  paintStage(app, lk);
  paintThumb(app, lk);
  setPlate(app, lk, lk.dataset.group ?? openGroup(app), false);
}
registerHook('screen-render', (p: { screen: string; app: PluginHost }) => {
  if (p?.screen === 'club' && p.app) afterRender(p.app);
});

// ---------------------------------------------------------------- slot tabs: swap the picker only
registerAction('lk-slot', (app, [id]) => {
  const host = app as Host;
  const g = lockerGroupById(id === 'more' ? lockerUi.more : id);
  if (!g) return;
  if (MORE_GROUPS.includes(g.id)) lockerUi.more = g.id;
  const cur = resolveGroup(host.clubUi.filter, host.clubUi.sel);
  const lk = live(app);
  const pane = lk?.querySelector('.lk-scroll') as HTMLElement | null;
  if (cur.id === g.id) {
    // the open tab again: back to the top of its grid
    pane?.scrollTo({ top: 0, behavior: reduced(app) ? 'auto' : 'smooth' });
    return;
  }
  host.clubUi = { ...host.clubUi, tab: 'locker', filter: g.id, sel: null };
  if (!lk || !pane) {
    app.render();
    return;
  }
  const isMore = MORE_GROUPS.includes(g.id);
  for (const b of lk.querySelectorAll<HTMLElement>('.lk-slot')) {
    const on = b.classList.contains('s-more') ? isMore : b.classList.contains(`s-${g.id}`);
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', String(on));
  }
  lk.dataset.group = g.id;
  const key = scrollKey(g.id, 'owned');
  delete lockerUi.scroll[key];
  pane.dataset.key = key;
  pane.setAttribute('aria-label', g.name);
  pane.innerHTML = lockerPicker(app.data, g);
  pane.scrollTop = 0;
  wirePicker(lk);
  play(pane, 'lk-in', app);
  setPlate(app, lk, g.id, true);
  // a sub-tab keeps focus on its own button after the swap
  if (isMore && MORE_GROUPS.includes(id as LockerGroupId)) (pane.querySelector(`[data-act="lk-slot:${id}"]`) as HTMLElement | null)?.focus({ preventScroll: true });
});

/** "Shop all ...": the Pro Shop on this slot's shelf */
registerAction('lk-shop', (app, [cat]) => {
  app.go('shop');
  ACTIONS['sp-cat']?.(app, [cat]);
});

// ---------------------------------------------------------------- tap a card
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
  // the stage: only the layer that changed
  const stage = lk.querySelector('.lk-stage') as HTMLElement | null;
  const slots = lk.querySelector('.lk-slots') as HTMLElement | null;
  if (stage) {
    const vars = lockerStageVars(s);
    stage.setAttribute('style', vars);
    slots?.setAttribute('style', vars);
    stage.setAttribute('aria-label', lockerStageLabel(s));
    let flash: Element | null = null;
    if (slot === 'cue') {
      const c = stage.querySelector('.lk-st-cue');
      const it = item(s.equipped.cue ?? '');
      if (c && it) c.innerHTML = cueSvg(it);
      // V24: the new cue slides back and strikes into place
      play(c, 'lk-cue-in', app);
    } else if (slot === 'balls' || slot === 'felt') {
      const cv = stage.querySelector('canvas.lk-st-balls') as HTMLCanvasElement | null;
      if (cv && slot === 'balls') cv.dataset.set = s.equipped.balls ?? 'balls-classic';
      if (slot === 'felt') (stage.querySelector('.lk-cloth') as HTMLElement | null)?.setAttribute('style', `background:${lockerCloth(s)}`);
      paintStage(app, lk);
      // V24: a new set drops onto the cloth; a new cloth is swept by the lamp
      if (slot === 'balls') play(cv, 'lk-drop', app);
      else flash = stage.querySelector('.lk-cloth');
    } else if (slot === 'trim' || slot === 'rail') flash = stage.querySelector('.lk-table');
    play(flash, 'lk-flash', app);
    play(stage.querySelector('.lk-ring'), 'lk-eq', app);
    setPlate(app, lk, lk.dataset.group ?? openGroup(app), true);
  }
  // the slot tab's thumbnail and label
  const tid = MAIN_GROUPS.find((id) => lockerGroupById(id)!.slots.includes(slot)) ?? 'more';
  const tab = lk.querySelector(`.lk-slot.s-${tid}`) as HTMLElement | null;
  if (tab && (tid !== 'more' || slot === 'emblem')) {
    const th = tab.querySelector('.lk-th');
    if (th) th.innerHTML = lockerThumb(s, tid);
    tab.setAttribute('aria-label', lockerSlotLabel(s, tid));
    if (tid === 'balls') paintThumb(app, lk);
  }
}

registerAction('lk-tap', (app, [id]) => {
  const it = item(id);
  if (!it) return;
  const s = app.data;
  // not yours yet: the Pro Shop's sheet (price, preview, or how to earn it)
  if (!isOwnedItem(s, it)) {
    ACTIONS['sp-open']?.(app, [id]);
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
      play(live(app)?.querySelector(`.lk-tile[data-id="${CSS.escape(id)}"]`) ?? null, 'pop', app);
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
