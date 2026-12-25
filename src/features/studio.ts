/**
 * Collection Studio (Club → Studio): browse every collectible with search and filters, see its price or
 * exact earning condition up front, preview cue + ball set + felt + trim together on a real-rendered
 * table, inspect cues, keep three named loadouts and pin an item's goal.
 *
 * - Previewing never touches the save: the preview lives in this module's UI state only.
 * - Buying goes through economy.buy (with a price confirmation); equipping through economy.equip.
 * - Live racks keep their look: at rack start the equipped cue/balls/felt/trim are snapshotted into
 *   s.ext['rackLook'] (see the 'match-start' hook below). The match controller reads that snapshot for
 *   the rack it belongs to, so equipping here mid-rack only changes the next rack.
 * - Rendering goes through the small adapter section ("render adapter") so newer render exports can
 *   replace the fallbacks without touching the rest of the file.
 */
import { registerScreen, registerAction, registerSlot, registerHook, ACTIONS, type PluginHost } from '../ui/plugins';
import { ITEMS, VENUES, GOALS, TRACKS, LEVELS, DEFAULT_EQUIPPED, item, venue, goal, tipColor, ferruleColor, type Item } from '../game/data';
import { buy, equip, pin, canPin, isVenueOpen, saveLoadout, applyLoadout, restoreDefaultLook, venueLedger, tourBests, tourTotal, trackValue, clone, levelInfo } from '../game/economy';
import { LOADOUT_SLOTS, type SaveData, type LoadoutSlot, type LiveMatch } from '../game/save';
import { tableLook } from '../render/look';
import { Scene, type CueLook } from '../render/scene';
import { drawBallPreview, warmBallPreview } from '../render/balls';
import { cueInspectSvg, idleSlice } from '../ui/cue';
import { deferPastSwap, dismissSheet, swapSheet, menuBusy } from '../ui/fx';
import { whenIdle } from '../ui/idle-gate';
import { cueTier } from '../render/cuemodel';
import { isCustomId, customLook, customId, storeOf, syncStudioItems } from '../game/cuestudio';
import { rack } from '../core/physics';
import { HEAD_STRING, PHY } from '../core/table';
import { RAIL } from '../render/view';
import { icon } from '../ui/icons';
import { esc, screenHeader, bottomNav, chalkSwatch, ferruleSwatch } from '../ui/screens';
import './studio.css';

// ---------------------------------------------------------------- catalog model (pure, tested)
export type Cat = 'cue' | 'balls' | 'felt' | 'trim' | 'card' | 'decor';
export const CAT_LABEL: Record<Cat, string> = {
  cue: 'Cues',
  balls: 'Ball sets',
  felt: 'Felts',
  trim: 'Table trims',
  card: 'Player card',
  decor: 'Room decor',
};
export type Src = 'shop' | 'rival' | 'cup' | 'rivals' | 'ledger' | 'tour' | 'track' | 'night' | 'ranked' | 'other';
export const SRC_LABEL: Record<Src, string> = {
  shop: 'Shop',
  rival: 'Rival reward',
  cup: 'Cup title',
  rivals: 'Venue rivals',
  ledger: 'Venue ledger',
  tour: 'District Tour',
  track: 'Technique track',
  night: 'Club Night',
  ranked: 'Ranked',
  other: 'Other',
};
const PREVIEW_SLOTS: readonly LoadoutSlot[] = LOADOUT_SLOTS;

export function catOf(it: Item): Cat {
  if (it.slot === 'cue' || it.slot === 'balls' || it.slot === 'felt' || it.slot === 'trim') return it.slot;
  if (it.slot === 'emblem' || it.slot === 'frame') return 'card';
  return 'decor';
}
export function sourceOf(it: Item): Src {
  if (it.price > 0) return 'shop';
  const k = it.earn?.kind;
  if (k === 'rival' || k === 'cup' || k === 'rivals' || k === 'ledger' || k === 'tour' || k === 'track' || k === 'night') return k;
  if (k === 'rank' || k === 'milestone') return 'ranked';
  return 'other';
}

/** the item's price or its precise earning condition, before any commitment (never empty) */
export function conditionText(it: Item): string {
  if (it.price > 0) return `${it.price.toLocaleString()} coins · sold at ${venue(it.venue).name}`;
  if (it.price === 0) return 'Starter item: every player owns it';
  if (it.earn?.text) return it.earn.text;
  return it.desc || 'Earned in play';
}

/** progress toward the condition, where the economy can measure it ('' when it cannot) */
export function progressText(s: SaveData, it: Item): string {
  if (s.owned.includes(it.id)) return '';
  if (it.price > 0) return s.coins >= it.price ? 'You can afford it' : `${s.coins.toLocaleString()} / ${it.price.toLocaleString()} coins`;
  const e = it.earn;
  if (!e) return '';
  try {
    switch (e.kind) {
      case 'ledger': {
        const L = venueLedger(s, e.id);
        return `${L.done} / ${L.total} venue tasks done`;
      }
      case 'rivals': {
        const rv = venue(e.id).rivals;
        return `${rv.filter((r) => (s.rivalWins[r] ?? 0) > 0).length} / ${rv.length} rivals beaten`;
      }
      case 'rival':
        return (s.rivalWins[e.id] ?? 0) > 0 ? 'Already beaten: the cue arrives with an eligible win' : 'Not beaten yet';
      case 'cup': {
        if (s.cupsWon.includes(e.id)) return 'Title won';
        const run = s.cupRun?.cupId === e.id ? s.cupRun : null;
        return run ? `Cup in progress · ${run.wins}–${run.losses}` : 'Title not won yet';
      }
      case 'tour': {
        const [tid, part] = e.id.split(':');
        const bests = tourBests(s, tid);
        if (/^\d$/.test(part)) return `Best at this stop: ${bests[Number(part)] ?? 0} / 2 points`;
        if (part === 'patch') return `${bests.filter((b) => b > 0).length} / 3 stops scored`;
        const need = goal(`tour-${tid}`)?.need ?? 8;
        return `${tourTotal(s, tid)} / ${part === 'silver' ? 5 : need} Tour points`;
      }
      case 'track': {
        const t = TRACKS.find((x) => x.id === e.id);
        return t ? `${trackValue(s, t)} / ${t.tiers[2]} for Gold` : '';
      }
      case 'milestone':
        return `${s.ranked.steps} / ${e.id} Milestone steps`;
      case 'streak':
        return `Best streak so far: ${s.daily.streak} / ${e.id} days`;
      case 'night':
        return `${s.nights[e.id]?.paid ?? 0} / 3 star tiers paid`;
      case 'level': {
        // V10 level rewards: granted on reaching the level
        const need = Number(e.id);
        const lv = levelInfo(s.xp).level;
        if (lv >= need) return `Level ${need} reached`;
        const at = LEVELS[need - 1];
        return at !== undefined ? `Reach level ${need} · ${Math.max(0, at - s.xp).toLocaleString()} XP to go` : `Reach level ${need}`;
      }
    }
  } catch {
    /* unreadable progress: show the condition alone */
  }
  return '';
}

/** the goal that pins this item: its `item-<id>` coin goal, or the ledger / Tour / track goal that earns it */
export function pinGoalFor(it: Item): string | null {
  if (goal(`item-${it.id}`)) return `item-${it.id}`;
  const e = it.earn;
  if (e?.kind === 'ledger' && goal(`ledger-${e.id}`)) return `ledger-${e.id}`;
  if (e?.kind === 'tour') {
    const tid = e.id.split(':')[0];
    if (goal(`tour-${tid}`)) return `tour-${tid}`;
  }
  if (e?.kind === 'track' && goal(`track-${e.id}`)) return `track-${e.id}`;
  return GOALS.find((g) => g.reward === it.id)?.id ?? null;
}

/** where "Show me" goes for an earned item (an existing app or plugin action) */
export function routeFor(it: Item): string | null {
  const e = it.earn;
  if (!e) return null;
  switch (e.kind) {
    case 'rival':
      return `career-rival:${e.id}`;
    case 'cup':
      return `cup:${e.id}`;
    case 'rivals':
      return `visit:${e.id}`;
    case 'ledger':
      return `ledger:${e.id}`;
    case 'tour':
      return ACTIONS['tr-open'] ? `tr-open:${e.id.split(':')[0]}` : 'nav:career';
    case 'track':
      return 'nav:club:goals';
    case 'night':
      return `night-sheet:${e.id}`;
    case 'rank':
    case 'milestone':
      return 'nav:ranked';
    case 'drills':
      return 'nav:academy';
    case 'streak':
      return 'nav:home';
  }
  return null;
}

export interface Filters {
  q: string;
  cat: Cat | 'all';
  src: Src | 'all';
  venue: string;
  own: 'all' | 'owned' | 'not';
}
export const DEFAULT_FILTERS: Filters = {
  q: '',
  cat: 'all',
  src: 'all',
  venue: 'all',
  own: 'all',
};
const VENUE_ORDER = new Map([...VENUES].sort((a, b) => a.xp - b.xp).map((v, i) => [v.id, i]));
const CAT_ORDER: Cat[] = ['cue', 'balls', 'felt', 'trim', 'card', 'decor'];
const SORTED = [...ITEMS].sort((a, b) => (VENUE_ORDER.get(a.venue) ?? 99) - (VENUE_ORDER.get(b.venue) ?? 99) || CAT_ORDER.indexOf(catOf(a)) - CAT_ORDER.indexOf(catOf(b)) || b.price - a.price);
const norm = (x: string) => x.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '');
const HAY = new Map(SORTED.map((it) => [it.id, norm(`${it.name} ${venue(it.venue).name}`)]));

export function filterItems(s: SaveData, f: Filters): Item[] {
  const q = norm(f.q.trim());
  return SORTED.filter((it) => {
    if (f.cat !== 'all' && catOf(it) !== f.cat) return false;
    if (f.src !== 'all' && sourceOf(it) !== f.src) return false;
    if (f.venue !== 'all' && it.venue !== f.venue) return false;
    const own = s.owned.includes(it.id);
    if (f.own === 'owned' && !own) return false;
    if (f.own === 'not' && own) return false;
    if (q && !q.split(/\s+/).every((w) => HAY.get(it.id)!.includes(w))) return false;
    return true;
  });
}

export type Preview = Partial<Record<LoadoutSlot, string>>;
/** the look shown on the Studio table: equipped gear with any previewed slots on top (pure: never writes the save) */
export function previewEq(s: SaveData, pv: Preview): Record<LoadoutSlot, string> {
  const out = {} as Record<LoadoutSlot, string>;
  for (const sl of PREVIEW_SLOTS) {
    const id = pv[sl];
    out[sl] = id && item(id)?.slot === sl ? id : (s.equipped[sl] ?? (DEFAULT_EQUIPPED[sl] as string));
  }
  return out;
}
/** add or toggle an item in a preview (returns a new preview) */
export function togglePreview(pv: Preview, it: Item): Preview {
  const sl = it.slot as LoadoutSlot;
  if (!PREVIEW_SLOTS.includes(sl)) return pv;
  const n = { ...pv };
  if (n[sl] === it.id) delete n[sl];
  else n[sl] = it.id;
  return n;
}
export function isPreviewing(s: SaveData, pv: Preview): boolean {
  return PREVIEW_SLOTS.some((sl) => pv[sl] && pv[sl] !== s.equipped[sl]);
}

const SLOT_NAME: Record<LoadoutSlot, string> = {
  cue: 'Cue',
  balls: 'Balls',
  felt: 'Felt',
  trim: 'Trim',
  chalk: 'Chalk',
  ferrule: 'Ferrule',
};
/** apply a loadout and say, in words, which slot fell back to what */
export function swapLoadout(s: SaveData, i: number): { save: SaveData; message: string } {
  const lo = s.loadouts[i];
  if (!lo) return { save: s, message: 'That loadout is empty.' };
  const r = applyLoadout(s, i);
  const fb = r.fellBack.map((sl) => `${SLOT_NAME[sl]} fell back to ${item(DEFAULT_EQUIPPED[sl] as string)?.name ?? 'the default'} (the saved ${sl === 'balls' ? 'set' : sl} is no longer available)`);
  return {
    save: r.save,
    message: `${lo.name} applied.${fb.length ? ` ${fb.join('. ')}.` : ''}`,
  };
}
export function renameLoadout(s0: SaveData, i: number, name: string): SaveData {
  if (!s0.loadouts[i]) return s0;
  const s = clone(s0);
  s.loadouts[i].name =
    name
      .replace(/[<>&"']/g, '')
      .trim()
      .slice(0, 18) || `Loadout ${i + 1}`;
  return s;
}

// ---------------------------------------------------------------- live-rack look snapshot
export const RACK_LOOK_KEY = 'rackLook';
export interface RackLook {
  id: string;
  eq: Partial<Record<'cue' | 'balls' | 'felt' | 'trim' | 'ferrule' | 'chalk' | 'rail', string>>;
}
/** the equipment a given live rack is drawn with: its rack-start snapshot, or the current equipment */
export function rackEquipped(s: SaveData, live: LiveMatch | null | undefined): SaveData['equipped'] {
  const snap = s.ext[RACK_LOOK_KEY] as RackLook | undefined;
  if (!live || !snap || snap.id !== live.core.id || typeof snap.eq !== 'object') return s.equipped;
  const out = { ...s.equipped };
  for (const [sl, id] of Object.entries(snap.eq)) {
    const it = typeof id === 'string' ? item(id) : undefined;
    if (it && it.slot === sl) (out as Record<string, string | null>)[sl] = id as string;
    else if (id === null) (out as Record<string, string | null>)[sl] = null;
  }
  return out;
}
/** take the snapshot once per rack (a resumed rack keeps the one it started with) */
export function snapshotRackLook(s: SaveData, live: LiveMatch | null | undefined): boolean {
  if (!live?.core?.id) return false;
  const snap = s.ext[RACK_LOOK_KEY] as RackLook | undefined;
  if (snap && snap.id === live.core.id) return false;
  const eq: RackLook['eq'] = {};
  for (const sl of ['cue', 'balls', 'felt', 'trim', 'ferrule', 'chalk', 'rail'] as const) {
    const id = s.equipped[sl];
    if (id) eq[sl] = id;
  }
  s.ext[RACK_LOOK_KEY] = { id: live.core.id, eq } satisfies RackLook;
  return true;
}

registerHook('match-start', (p: { live?: LiveMatch | null; app?: PluginHost }) => {
  const app = p?.app;
  if (!app || !p.live) return;
  if (snapshotRackLook(app.data, p.live)) app.persist();
});
registerHook('rack-settled', (p: { live?: LiveMatch; app?: PluginHost }) => {
  const app = p?.app;
  const snap = app?.data.ext[RACK_LOOK_KEY] as RackLook | undefined;
  if (app && snap && p.live && snap.id === p.live.core.id && !app.data.live) {
    delete app.data.ext[RACK_LOOK_KEY];
    app.persist();
  }
});

// ---------------------------------------------------------------- render adapter
// Everything that touches the game's renderers is here: the ball-set preview painter (drawBallPreview),
// the cue inspect artwork (cueInspectSvg) and the match Scene for the table.
export type CueView = 'full' | 'grip' | 'inlay' | 'tip';
const CUE_VIEWS: readonly CueView[] = ['full', 'grip', 'inlay', 'tip'];

export function cueLookFor(id: string, chalk?: string | null, ferrule?: string | null): CueLook {
  const it = item(id) ?? item('cue-house')!;
  const c = it.colors ?? {};
  return {
    butt: c.butt ?? '#5a3420',
    wrap: c.wrap ?? '#2a1810',
    shaft: c.shaft ?? '#e9c98f',
    accent: c.accent ?? '#c48a4a',
    accent2: c.accent2,
    ferrule: ferruleColor(it.id, ferrule),
    tip: tipColor(it.id, chalk),
    pattern: it.pattern,
    tier: cueTier(it),
    mat: it.mat,
    grip: it.grip,
    // V21: a Cue Studio design carries its full build (shaft, points, joint, sleeve), as in a match
    ...(isCustomId(it.id) ? customLook(it) : null),
  };
}

/** V21: the player's forged Cue Studio designs (owned cs-N items), for the list and the preview */
export function customCues(s: SaveData): Item[] {
  syncStudioItems(s.ext['cue-studio']);
  const st = storeOf(s);
  return st.designs.flatMap((d, i) => {
    const it = d ? item(customId(i)) : undefined;
    return it && s.owned.includes(it.id) ? [it] : [];
  });
}

/** a large close-up of ball n in a ball set on a felt (drawBallPreview caches its sprites per set and size) */
function ballCloseup(cv: HTMLCanvasElement, setId: string, felt: string, n: number, css: number, clarity: boolean): void {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const px = Math.round(css * dpr);
  if (cv.width !== px || cv.height !== px) {
    cv.width = px;
    cv.height = px;
  }
  const g = cv.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, css, css);
  // the resting pose already turns the ball so stripes and numbers read as a sphere; r 0.38 keeps the shadow inside
  drawBallPreview(g, item(setId) ?? null, n, css / 2, css / 2, css * 0.38, undefined, { felt, clarity });
}

/** full cue artwork or a close-up of the grip, forearm inlay or tip, from the same cue model the match draws */
const CUE_SVG = new Map<string, string>();
function cueInspect(id: string, view: CueView): string {
  const key = `${id}|${view}`;
  let s = CUE_SVG.get(key);
  if (s) return s;
  const it = item(id) ?? item('cue-house')!;
  const label = view === 'full' ? `${it.name}, full cue` : `${it.name}, ${view} close-up`;
  s = `<span class="st-cue-svg ${view}" role="img" aria-label="${esc(label)}">${cueInspectSvg(it, view === 'full' ? undefined : view)}</span>`;
  if (CUE_SVG.size > 64) CUE_SVG.delete(CUE_SVG.keys().next().value!);
  CUE_SVG.set(key, s);
  return s;
}

/** the table still (rack, cue at address) for a look; cached per look and size */
const TABLE_CACHE = new Map<string, HTMLCanvasElement | ImageBitmap>();
let stageScene: {
  scene: Scene;
  canvas: HTMLCanvasElement;
  size: string;
  look: string;
} | null = null;
const PREVIEW_BALLS = (() => {
  const b = rack(20240801);
  b[0].x = HEAD_STRING - 30;
  b[0].y = PHY.H / 2;
  return b;
})();
const TW = PHY.W + 2 * RAIL;
const TH = PHY.H + 2 * RAIL;

const stageKey = (eq: Record<LoadoutSlot, string>, s: SaveData, dpr: number): string =>
  `${eq.cue}|${eq.chalk ?? ''}|${eq.ferrule ?? ''}|${eq.balls}|${eq.felt}|${eq.trim}|${s.equipped.rail ?? ''}|${!!s.settings?.clarity}|${dpr}`;

/** a cached still for this look at (about) this width: V22 takes one within 3 px, drawn to size, so a prewarm whose
 * width estimate is a pixel out still saves the open */
function cachedStage(key: string, cssW: number): HTMLCanvasElement | ImageBitmap | undefined {
  const exact = TABLE_CACHE.get(`${key}|${cssW}`);
  if (exact) return exact;
  for (const [k, c] of TABLE_CACHE) {
    if (!k.startsWith(`${key}|`)) continue;
    if (Math.abs(Number(k.slice(key.length + 1)) - cssW) <= 3) return c;
  }
  return undefined;
}

/** lay out the shared preview scene for a size and look, and the cue state to draw it with */
function stageSetup(cssW: number, eq: Record<LoadoutSlot, string>, s: SaveData, pull: number, dpr: number) {
  const cssH = Math.round((cssW * TH) / TW);
  if (!stageScene) {
    const canvas = document.createElement('canvas');
    stageScene = { scene: new Scene(canvas), canvas, size: '', look: '' };
  }
  const { scene } = stageScene;
  // re-layout / re-bake only when the size or the cloth and rails change (the stroke demo reuses both)
  const sizeKey = `${cssW}x${cssH}@${dpr}`;
  const lookKey = `${eq.felt}|${eq.trim}|${eq.balls}|${s.equipped.rail ?? ''}|${!!s.settings?.clarity}`;
  if (stageScene.size !== sizeKey) {
    scene.layout(cssW, cssH, { x: 0, y: 0, w: cssW, h: cssH }, false, dpr);
    stageScene.size = sizeKey;
    stageScene.look = '';
  }
  if (stageScene.look !== lookKey) {
    scene.setLook(tableLook(s, { felt: eq.felt, trim: eq.trim, balls: eq.balls }));
    stageScene.look = lookKey;
  }
  const px = new Float64Array(16);
  const py = new Float64Array(16);
  for (const b of PREVIEW_BALLS) {
    px[b.n] = b.x;
    py[b.n] = b.y;
  }
  const look = cueLookFor(eq.cue, eq.chalk, eq.ferrule);
  return {
    balls: PREVIEW_BALLS,
    px,
    py,
    cue: { show: true, ang: 0, pull, alpha: 1, look },
    guide: null,
    ownBalls: [],
    callPocket: -1,
    callKind: null,
    bih: 'none' as const,
    bihActive: false,
    zones: [],
    targetPocket: -1,
    time: 0,
    reducedMotion: true,
  };
}

function keepStage(key: string, cssW: number, w: number, h: number): HTMLCanvasElement {
  const copy = document.createElement('canvas');
  copy.width = w;
  copy.height = h;
  copy.getContext('2d')!.drawImage(stageScene!.canvas, 0, 0);
  if (TABLE_CACHE.size > 12) TABLE_CACHE.delete(TABLE_CACHE.keys().next().value!);
  TABLE_CACHE.set(`${key}|${cssW}`, copy);
  return copy;
}

/** the stage's width per window size (V22): known, the Studio opens without a layout read; checked after the swap */
const stageW = new Map<string, number>();
const vpKey = (): string => `${window.innerWidth}x${window.innerHeight}`;

function drawStage(target: HTMLCanvasElement, eq: Record<LoadoutSlot, string>, s: SaveData, pull: number, useCache: boolean, knownW?: number): void {
  const cssW = knownW ?? Math.max(200, Math.round(target.clientWidth || 360));
  const cssH = Math.round((cssW * TH) / TW);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const key = stageKey(eq, s, dpr);
  const w = Math.round(cssW * dpr);
  const h = Math.round(cssH * dpr);
  if (target.width !== w || target.height !== h) {
    target.width = w;
    target.height = h;
  }
  const out = target.getContext('2d')!;
  const cached = useCache ? cachedStage(key, cssW) : undefined;
  if (cached) {
    out.clearRect(0, 0, w, h);
    out.drawImage(cached, 0, 0, w, h);
    return;
  }
  const st = stageSetup(cssW, eq, s, pull, dpr);
  const { scene, canvas } = stageScene!;
  // repaint until every ball sprite is done (the painter works in small budgets)
  for (let k = 0; k < 10; k++) {
    scene.draw(st);
    if (!scene.painter.pending((n) => PREVIEW_BALLS[n].on)) break;
  }
  out.clearRect(0, 0, w, h);
  out.drawImage(canvas, 0, 0);
  if (useCache) keepStage(key, cssW, w, h);
}

/**
 * V22 (item 7): the first Studio open drew the table from scratch (layout, cloth bake, ball sprites: ~230 ms at 4x
 * CPU) and the three ball close-ups inside the tap. Once the menu is up, both are built in idle time instead, one
 * slice per idle period, at the sizes the Studio will ask for (measured from a hidden copy of its stage card).
 */
let stageWarming = false;
async function prewarmStage(app: PluginHost): Promise<void> {
  if (stageWarming || typeof document === 'undefined') return;
  stageWarming = true;
  try {
    // measured inside a menu column (Home, a tab root): a first-run welcome or a match has none, so wait for one
    let col: Element | null = null;
    for (let k = 0; k < 40 && !col; k++) {
      await idleSlice(10);
      col = document.querySelector('.screen.has-nav:not(.leaving) > .column');
      if (!col) await new Promise((r) => window.setTimeout(r, 1500));
    }
    if (!col) return;
    const probe = document.createElement('section');
    probe.className = 'card st-stage';
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;left:0;top:0;width:100%';
    probe.innerHTML = '<canvas class="st-table"></canvas><div class="st-closeups"><figure><canvas></canvas></figure><figure><canvas></canvas></figure><figure><canvas></canvas></figure></div>';
    const host = document.createElement('div');
    host.style.cssText = 'position:relative;height:0;overflow:hidden';
    host.appendChild(probe);
    col.appendChild(host);
    const cssW = Math.max(200, Math.round(probe.querySelector('canvas')!.clientWidth || 360));
    if (!stageW.has(vpKey())) stageW.set(vpKey(), cssW);
    const cu = Math.max(40, Math.round((probe.querySelector('.st-closeups canvas') as HTMLElement | null)?.clientWidth || 64));
    host.remove();
    if (!closeW.has(vpKey())) closeW.set(vpKey(), cu);
    const s = app.data;
    const eq = previewEq(s, ui.pv);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const key = stageKey(eq, s, dpr);
    // the close-ups: the set's painter in small slices, then each ball drawn once exactly as the Studio draws it
    const set = item(eq.balls) ?? null;
    const felt = item(eq.felt)?.colors?.felt ?? '#137d73';
    const clarity = !!s.settings?.clarity;
    const cdpr = Math.min(3, window.devicePixelRatio || 1);
    const scratch = document.createElement('canvas');
    for (const n of [1, 9, 8]) {
      for (let k = 0; k < 40; k++) {
        await idleSlice(8);
        if (warmBallPreview(set, n, cu * 0.38, cdpr, { felt, clarity }, 6)) break;
      }
      await idleSlice(10);
      ballCloseup(scratch, eq.balls, felt, n, cu, clarity);
    }
    if (cachedStage(key, cssW) || app.screen === 'studio') return;
    await idleSlice(14);
    const st = stageSetup(cssW, eq, s, 8, dpr);
    for (let k = 0; k < 10; k++) {
      await idleSlice(14);
      // the player may have opened the Studio meanwhile (it drew its own) or changed the look
      if (app.screen === 'studio' || stageKey(previewEq(app.data, ui.pv), app.data, dpr) !== key) return;
      stageSetup(cssW, eq, s, 8, dpr);
      stageScene!.scene.draw(st);
      // a canvas records its draws and rasterises them when first read: read one pixel so that cost lands in
      // this idle slice, not in the Studio's first drawImage of the cached copy (~120 ms at 4x CPU)
      stageScene!.canvas.getContext('2d')?.getImageData(0, 0, 1, 1);
      if (!stageScene!.scene.painter.pending((n) => PREVIEW_BALLS[n].on)) break;
    }
    await idleSlice(10);
    if (app.screen === 'studio') return;
    const cssH = Math.round((cssW * TH) / TW);
    const copy = keepStage(key, cssW, Math.round(cssW * dpr), Math.round(cssH * dpr));
    // kept as a decoded bitmap: drawing it into the Studio's fresh canvas is then a plain copy
    if (typeof createImageBitmap === 'function') {
      const bmp = await createImageBitmap(copy);
      if (TABLE_CACHE.get(`${key}|${cssW}`) === copy) TABLE_CACHE.set(`${key}|${cssW}`, bmp);
      else bmp.close();
    }
  } catch {
    /* the Studio draws what is missing itself */
  } finally {
    stageWarming = false;
  }
}
// V26 (PERF-2): only from the menus, and each step waits for the idle gate (idleSlice -> whenIdle)
registerHook('menu-idle', (p) => {
  if (typeof document !== 'undefined' && document.querySelector('.match')) return;
  whenIdle(() => void prewarmStage((p as { app: PluginHost }).app), 4);
});

// ---------------------------------------------------------------- UI state (session only)
interface Ui {
  f: Filters;
  sel: string | null;
  pv: Preview;
  cueView: CueView;
  scroll: number;
  /** list position to return to after jumping up to the table preview */
  listScroll: number | null;
  renaming: number | null;
  focus: string | null;
  msg: string;
}
/** V10: the Studio is the Locker's preview and compare tool, so its list opens on what you own */
const STUDIO_FILTERS: Filters = { ...DEFAULT_FILTERS, own: 'owned' };
const ui: Ui = {
  f: { ...STUDIO_FILTERS },
  sel: null,
  pv: {},
  cueView: 'full',
  scroll: 0,
  listScroll: null,
  renaming: null,
  focus: null,
  msg: '',
};
let demoRaf = 0;

function coin(n: number): string {
  return `<span class="st-coin tnum"><i class="coin sm" aria-hidden="true"></i>${n.toLocaleString()}<span class="sr-only">coins</span></span>`;
}

/** cheap list swatch: colours only (the real renderers are used in the preview and inspection) */
function rowSwatch(it: Item): string {
  const c = it.colors ?? {};
  switch (it.slot) {
    case 'cue':
      return `<span class="st-sw cue" style="--a:${c.butt ?? '#5a3420'};--b:${c.wrap ?? '#2a1810'};--c:${c.accent ?? '#c48a4a'};--d:${c.shaft ?? '#e9c98f'}"></span>`;
    case 'balls':
      return `<span class="st-sw balls" style="--band:${c.band ?? '#f7f3e8'};--edge:${c.edge ?? c.pin ?? 'transparent'}"><i></i><i></i><i></i></span>`;
    case 'felt':
      return `<span class="st-sw felt" style="--a:${c.felt ?? '#137d73'};--b:${c.dark ?? '#0d5c55'}"></span>`;
    case 'trim':
      return `<span class="st-sw trim" style="--a:${c.wood ?? '#5a3420'};--b:${c.wood2 ?? '#2a1810'};--c:${c.metal ?? '#d9b36a'}"></span>`;
    case 'emblem':
    case 'frame':
      return `<span class="st-sw card" style="--a:${c.a ?? '#c9bde6'};--b:${c.b ?? '#2e214b'}"></span>`;
    default:
      return `<span class="st-sw decor" aria-hidden="true">${icon('star')}</span>`;
  }
}

function status(s: SaveData, it: Item): { label: string; cls: string } {
  if (s.equipped[it.slot] === it.id) return { label: 'Equipped', cls: 'eq' };
  if (s.owned.includes(it.id)) return { label: 'Owned', cls: 'own' };
  if (!isVenueOpen(s, it.venue)) return { label: `Opens with ${venue(it.venue).name}`, cls: 'locked' };
  if (it.price > 0) return { label: `${it.price.toLocaleString()} coins`, cls: 'price' };
  return { label: 'Earn it', cls: 'earn' };
}

function detail(s: SaveData, it: Item): string {
  const owned = s.owned.includes(it.id);
  const eqd = s.equipped[it.slot] === it.id;
  const open = isVenueOpen(s, it.venue);
  const prog = progressText(s, it);
  const canPreview = PREVIEW_SLOTS.includes(it.slot as LoadoutSlot);
  const previewing = ui.pv[it.slot as LoadoutSlot] === it.id;
  const acts: string[] = [];
  if (canPreview && !eqd)
    acts.push(`<button class="btn btn-secondary btn-sm" data-act="st-pv:${it.id}" aria-pressed="${previewing}">${icon('target')}${previewing ? 'Previewing · stop' : 'Preview on table'}</button>`);
  if (owned && !eqd) acts.push(`<button class="btn btn-primary btn-sm" data-act="st-equip:${it.id}">${icon('check')}Equip</button>`);
  if (eqd) acts.push(`<span class="chip open sm">${icon('check')}Equipped</span>`);
  if (isCustomId(it.id)) acts.push(`<button class="btn btn-ghost btn-sm" data-act="nav:cuestudio">${icon('brush')}Edit in Cue Studio</button>`);
  if (!owned && it.price > 0) {
    if (!open) acts.push(`<span class="st-why">${icon('lock')}Opens with ${esc(venue(it.venue).name)} at ${venue(it.venue).xp.toLocaleString()} XP</span>`);
    else if (s.coins < it.price) acts.push(`<span class="st-why tnum">Needs ${(it.price - s.coins).toLocaleString()} more coins</span>`);
    else acts.push(`<button class="btn btn-secondary btn-sm" data-act="sp-open:${it.id}">${icon('bag')}Buy in the Shop · ${it.price.toLocaleString()}</button>`);
  }
  const route = !owned && it.price <= 0 ? routeFor(it) : null;
  if (route && open) acts.push(`<button class="btn btn-ghost btn-sm" data-act="${route}">Show me ${icon('right')}</button>`);
  const gid = !owned ? pinGoalFor(it) : null;
  if (gid) {
    const pinned = s.pin === gid;
    if (pinned) acts.push(`<button class="btn btn-ghost btn-sm" data-act="st-pin:none" aria-pressed="true">${icon('target')}Pinned · unpin</button>`);
    else if (canPin(s, gid)) acts.push(`<button class="btn btn-ghost btn-sm" data-act="st-pin:${gid}">${icon('target')}Pin goal</button>`);
  }
  let art = '';
  if (it.slot === 'cue') art = `<div class="st-dcue">${cueInspect(it.id, 'full')}</div>`;
  else if (it.slot === 'balls')
    art = `<div class="st-dballs" data-balls="${it.id}"><canvas data-n="1" aria-hidden="true"></canvas><canvas data-n="9" aria-hidden="true"></canvas><canvas data-n="8" aria-hidden="true"></canvas></div>`;
  const pinNote = gid && s.pin === gid ? `<p class="st-note">${icon('target')} Pinned: ${esc(goal(gid)!.name)} shows on Home and in Club goals.</p>` : '';
  return `<div class="st-detail" id="st-detail-${it.id}">
    ${art}
    <p class="st-desc">${esc(it.desc)}</p>
    <dl class="st-cond"><div><dt>${it.price > 0 ? 'Price' : 'How to get it'}</dt><dd>${it.price > 0 ? coin(it.price) + ` · ${esc(venue(it.venue).name)}` : esc(conditionText(it))}</dd></div>${prog ? `<div><dt>Progress</dt><dd class="tnum">${esc(prog)}</dd></div>` : ''}<div><dt>Status</dt><dd>${eqd ? 'Equipped' : owned ? 'Owned' : 'Not owned'}${s.live && owned && !eqd ? ' · equipping applies from your next rack' : ''}</dd></div></dl>
    <div class="st-acts">${acts.join('')}</div>${pinNote}
  </div>`;
}

function row(s: SaveData, it: Item): string {
  const st = status(s, it);
  const open = ui.sel === it.id;
  const pv = ui.pv[it.slot as LoadoutSlot] === it.id;
  return `<li class="st-item${open ? ' open' : ''}"><button class="st-row ${st.cls}" data-act="st-sel:${it.id}" aria-expanded="${open}" aria-controls="st-detail-${it.id}">
      ${rowSwatch(it)}
      <span class="st-rt"><b>${esc(it.name)}</b><span class="st-sub">${esc(CAT_LABEL[catOf(it)])} · ${isCustomId(it.id) ? 'Cue Studio design' : esc(venue(it.venue).name)}${pv ? ' · <em>previewing</em>' : ''}</span><span class="st-cnd">${it.price > 0 ? `${it.price.toLocaleString()} coins` : esc(conditionText(it))}</span></span>
      <span class="st-st ${st.cls}">${st.cls === 'eq' ? icon('check') : st.cls === 'locked' ? icon('lock') : ''}${esc(st.cls === 'price' ? (s.coins >= it.price ? 'Buy' : 'Save up') : st.label)}</span>
    </button>${open ? detail(s, it) : ''}</li>`;
}

function stage(s: SaveData): string {
  const eq = previewEq(s, ui.pv);
  const pv = isPreviewing(s, ui.pv);
  const slots = PREVIEW_SLOTS.map((sl) => {
    const it = item(eq[sl]);
    const isPv = !!ui.pv[sl] && ui.pv[sl] !== s.equipped[sl];
    const owned = it ? s.owned.includes(it.id) : false;
    // V22: chalk and ferrule are optional; empty, the cue's own tip and ferrule show, so say so and show the colour
    const sw = sl === 'chalk' ? chalkSwatch(tipColor(eq.cue, eq.chalk), `${it?.name ?? 'Cue tip'} chalk colour`) : sl === 'ferrule' ? ferruleSwatch(ferruleColor(eq.cue, eq.ferrule), `${it?.name ?? 'Cue'} ferrule colour`, tipColor(eq.cue, eq.chalk)) : '';
    const nm = it?.name ?? (sw ? "Cue's own" : '');
    const cls = [isPv ? 'pv' : '', sw ? 'has-sw' : ''].filter(Boolean).join(' ');
    return `<li${cls ? ` class="${cls}"` : ''}><span>${SLOT_NAME[sl]}</span><b>${esc(nm)}</b>${isPv ? `<em>${owned ? 'preview · owned' : 'preview · not owned'}</em>` : '<em>equipped</em>'}${sw ? `<i class="st-sw">${sw}</i>` : ''}</li>`;
  }).join('');
  const live = s.live ? `<p class="st-note">${icon('info')} Rack in progress: it keeps the look it started with. Changes here apply from your next rack.</p>` : '';
  const cueId = eq.cue;
  const cv = ui.cueView;
  return `<section class="card st-stage${pv ? ' previewing' : ''}" aria-label="Table preview">
    <div class="st-mode" role="status">${pv ? `<span class="st-badge pv">${icon('target')}Previewing</span><span>Not equipped. Your equipped look is unchanged.</span>` : `<span class="st-badge eq">${icon('check')}Equipped look</span><span>This is what your next rack uses.</span>`}</div>
    <canvas class="st-table" role="img" aria-label="Table preview: ${esc(PREVIEW_SLOTS.map((sl) => `${SLOT_NAME[sl]} ${item(eq[sl])?.name ?? ''}`).join(', '))}"></canvas>
    <ul class="st-slots">${slots}</ul>
    <div class="st-closeups" data-balls="${eq.balls}" aria-label="Close-up of the 1, 9 and 8 in ${esc(item(eq.balls)?.name ?? '')}"><figure><canvas data-n="1" aria-hidden="true"></canvas><figcaption>1 · solid</figcaption></figure><figure><canvas data-n="9" aria-hidden="true"></canvas><figcaption>9 · stripe</figcaption></figure><figure><canvas data-n="8" aria-hidden="true"></canvas><figcaption>8</figcaption></figure></div>
    <div class="st-inspect" aria-label="Cue inspection">
      <div class="st-cuebox">${cueInspect(cueId, cv)}</div>
      <div class="st-seg" role="group" aria-label="Cue view">${CUE_VIEWS.map((v) => `<button class="chip-btn${cv === v ? ' on' : ''}" data-act="st-cueview:${v}" aria-pressed="${cv === v}">${v === 'full' ? 'Full cue' : v === 'grip' ? 'Grip' : v === 'inlay' ? 'Inlay' : 'Tip'}</button>`).join('')}<button class="chip-btn" data-act="st-demo">${icon('play')}Stroke demo</button></div>
    </div>
    ${live}
    <div class="st-stage-acts">${pv ? `<button class="btn btn-secondary btn-sm" data-act="st-pv-clear">Back to equipped look</button>` : ''}${ui.listScroll !== null ? `<button class="btn btn-ghost btn-sm" data-act="st-tolist">Back to list ${icon('right')}</button>` : ''}</div>
  </section>`;
}

function loadouts(s: SaveData): string {
  const cards = [0, 1, 2]
    .map((i) => {
      const lo = s.loadouts[i];
      const names = lo ? PREVIEW_SLOTS.map((sl) => `${SLOT_NAME[sl]}: ${lo.eq[sl] ? (item(lo.eq[sl]!)?.name ?? 'missing') : 'default'}`).join(' · ') : 'Empty';
      const renaming = ui.renaming === i && lo;
      return `<li class="st-lo">
        ${renaming ? `<label class="st-ren"><span class="sr-only">Loadout name</span><input id="st-ren-${i}" maxlength="18" value="${esc(lo!.name)}" autocomplete="off"></label><button class="btn btn-primary btn-sm" data-act="st-lo-ren-ok:${i}">Save name</button>` : `<b>${esc(lo?.name ?? `Loadout ${i + 1}`)}</b>`}
        <span class="st-lo-c">${esc(names)}</span>
        <span class="st-lo-acts">${lo ? `<button class="btn btn-primary btn-sm" data-act="st-lo-apply:${i}">Apply</button>` : ''}<button class="btn btn-secondary btn-sm" data-act="st-lo-save:${i}">${lo ? 'Save current here' : 'Save current'}</button>${lo && !renaming ? `<button class="btn btn-ghost btn-sm" data-act="st-lo-ren:${i}">Rename</button>` : ''}</span>
      </li>`;
    })
    .join('');
  return `<section class="card st-los" aria-label="Loadouts"><h2 class="section-h">Loadouts <small>cue · balls · felt · trim</small></h2><ul>${cards}</ul>
    <button class="btn btn-ghost btn-sm" data-act="st-default">${icon('retry')}Restore default look</button><p class="st-hint">Default look: ${esc(item(DEFAULT_EQUIPPED.balls!)?.name ?? '')} balls on ${esc(item(DEFAULT_EQUIPPED.felt!)?.name ?? '')} felt.</p></section>`;
}

/** V21: forged designs, first in the list whenever cues are shown (they never join ITEMS or the counts) */
function customSection(s: SaveData): string {
  const f = ui.f;
  if ((f.cat !== 'all' && f.cat !== 'cue') || f.own === 'not' || (f.src !== 'all' && f.src !== 'other') || f.venue !== 'all') return '';
  const q = f.q.trim().toLowerCase();
  const mine = customCues(s).filter((it) => !q || it.name.toLowerCase().includes(q));
  if (!mine.length) return '';
  return `<h2 class="section-h" id="st-mine-h">Your Cue Studio designs <small class="tnum">${mine.length}</small></h2><ul class="st-list st-mine" aria-labelledby="st-mine-h">${mine.map((it) => row(s, it)).join('')}</ul>`;
}

function studioScreen(app: PluginHost): string {
  const s = app.data;
  const list = filterItems(s, ui.f);
  // V10: the first 30 rows render up front; the rest fold so a growing catalogue stays quick to open
  const head = list.slice(0, 30);
  const rest = list.slice(30);
  const f = ui.f;
  // chip filters (no native dropdowns): category and owned; search stays for big collections
  const chip = (k: keyof Filters, v: string, l: string) => `<button class="chip-btn${f[k] === v ? ' on' : ''}" data-act="st-f:${k}:${v}" aria-pressed="${f[k] === v}">${esc(l)}</button>`;
  const isDefault = JSON.stringify(f) === JSON.stringify(STUDIO_FILTERS);
  const filtersHtml = `<section class="st-filters" aria-label="Search and filters">
    <div class="chip-row st-chips" role="group" aria-label="Show">${chip('own', 'owned', 'Owned')}${chip('own', 'not', 'Not owned')}${chip('own', 'all', 'Everything')}</div>
    <div class="chip-row st-chips" role="group" aria-label="Category">${chip('cat', 'all', 'All')}${CAT_ORDER.map((c) => chip('cat', c, CAT_LABEL[c])).join('')}</div>
    <label class="st-q"><span class="sr-only">Search by name</span><input id="st-q" type="search" placeholder="Search by name or venue" value="${esc(f.q)}" autocomplete="off" enterkeyhint="search"></label>
    <p class="st-count tnum" role="status">${list.length} item${list.length === 1 ? '' : 's'}${isDefault ? '' : ` · <button class="linkish" data-act="st-reset">Clear filters</button>`}</p>
  </section>`;
  return `<div class="screen studio has-nav"><div class="column">
    ${screenHeader({ title: 'Studio', back: 'nav:club' })}
    ${stage(s)}
    ${loadouts(s)}
    ${customSection(s)}
    <h2 class="section-h" id="st-list-h">Collection <small class="tnum">${s.owned.filter((id) => item(id) && !id.startsWith('cs-')).length}/${ITEMS.length} owned</small></h2>
    ${filtersHtml}
    <ul class="st-list" aria-labelledby="st-list-h">${head.map((it) => row(s, it)).join('') || '<li class="st-empty">Nothing matches. Try clearing a filter.</li>'}</ul>
    ${rest.length ? `<details class="more-locked st-more"${rest.some((it) => it.id === ui.sel) ? ' open' : ''}><summary class="row-btn collapsed"><span class="rb-ico" aria-hidden="true">${icon('brush')}</span><span><b class="tnum">Show ${rest.length} more</b><small>Or narrow the list with a filter or search</small></span>${icon('right')}</summary><ul class="st-list">${rest.map((it) => row(s, it)).join('')}</ul></details>` : ''}
  </div>${bottomNav('club')}</div>`;
}

/** the close-up canvases' width per window size (V22, as stageW) */
const closeW = new Map<string, number>();
function paintCloseups(root: HTMLElement, s: SaveData): void {
  const felt = item(previewEq(s, ui.pv).felt)?.colors?.felt ?? '#137d73';
  const clarity = !!s.settings?.clarity;
  const k = vpKey();
  const known = closeW.get(k);
  const all: [HTMLCanvasElement, string][] = [];
  root.querySelectorAll<HTMLElement>('[data-balls]').forEach((box) => {
    const setId = box.dataset.balls!;
    box.querySelectorAll<HTMLCanvasElement>('canvas[data-n]').forEach((cv) => {
      all.push([cv, setId]);
      ballCloseup(cv, setId, felt, Number(cv.dataset.n), known ?? Math.max(40, Math.round(cv.clientWidth || 64)), clarity);
    });
  });
  if (known === undefined || !all.length) return;
  deferPastSwap(() => {
    const real = Math.max(40, Math.round(all[0][0].clientWidth || 64));
    closeW.set(k, real);
    if (Math.abs(real - known) > 1) for (const [cv, setId] of all) if (cv.isConnected) ballCloseup(cv, setId, felt, Number(cv.dataset.n), real, clarity);
  });
}

function mount(app: PluginHost): void {
  const root = app.root;
  const s = app.data;
  const sc = root.querySelector('.screen.studio:not(.leaving)') as HTMLElement | null;
  if (!sc) return;
  cancelAnimationFrame(demoRaf);
  // Back from any screen restores the list where it was (filters live in `ui`). V22: a new screen is already at the
  // top, and writing scrollTop forces a layout inside the tap, so 0 is not written
  if (ui.scroll) sc.scrollTop = ui.scroll;
  sc.addEventListener(
    'scroll',
    () => {
      // a screen sliding out is re-inserted by the app (which zeroes its scroll): ignore that
      if (!sc.classList.contains('leaving') && sc.isConnected) ui.scroll = sc.scrollTop;
    },
    { passive: true },
  );
  const cv = root.querySelector('.st-table') as HTMLCanvasElement | null;
  if (cv) {
    try {
      const k = vpKey();
      const known = stageW.get(k);
      drawStage(cv, previewEq(s, ui.pv), s, 8, true, known);
      // the remembered width is checked once the swap has painted (a mismatch redraws at the real size)
      deferPastSwap(() => {
        if (!cv.isConnected) return;
        const real = Math.max(200, Math.round(cv.clientWidth || 360));
        stageW.set(k, real);
        if (known !== undefined && Math.abs(real - known) > 1) drawStage(cv, previewEq(app.data, ui.pv), app.data, 8, true, real);
      });
    } catch (e) {
      console.warn('[rackside] studio preview failed', e);
    }
  }
  paintCloseups(root, s);
  const q = root.querySelector('#st-q') as HTMLInputElement | null;
  let t = 0;
  q?.addEventListener('input', () => {
    clearTimeout(t);
    t = window.setTimeout(() => {
      ui.f = { ...ui.f, q: q.value.slice(0, 40) };
      ui.focus = '#st-q';
      app.render();
    }, 140);
  });
  root.querySelectorAll<HTMLSelectElement>('select[data-f]').forEach((sel) =>
    sel.addEventListener('change', () => {
      ui.f = { ...ui.f, [sel.dataset.f!]: sel.value } as Filters;
      ui.focus = `select[data-f="${sel.dataset.f}"]`;
      app.render();
    }),
  );
  const ren = ui.renaming !== null ? (root.querySelector(`#st-ren-${ui.renaming}`) as HTMLInputElement | null) : null;
  ren?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') app.root.querySelector<HTMLElement>(`[data-act="st-lo-ren-ok:${ui.renaming}"]`)?.click();
  });
  // keep focus where the player was across re-renders
  if (ui.focus) {
    const el = root.querySelector(ui.focus) as HTMLElement | null;
    if (el) {
      el.focus({ preventScroll: true });
      if (el instanceof HTMLInputElement && el.type !== 'checkbox') el.setSelectionRange(el.value.length, el.value.length);
    }
    ui.focus = null;
  } else if (ren) ren.focus({ preventScroll: true });
}

function rerender(app: PluginHost, focusAct?: string): void {
  if (focusAct) ui.focus = `[data-act="${focusAct}"]`;
  app.render();
}

function stageEl(app: PluginHost): HTMLElement | null {
  return app.root.querySelector('.st-stage');
}

// ---------------------------------------------------------------- screen, entry, actions
registerScreen('studio', { render: studioScreen, after: mount, tab: 'club' });

registerSlot('club-top', (s) => {
  const owned = s.owned.filter((id) => item(id) && !id.startsWith('cs-')).length;
  return `<button class="card st-entry" data-act="nav:studio"><span class="st-entry-ico" aria-hidden="true">${icon('brush')}</span><span><b>Collection Studio</b><span>Preview, compare and save loadouts · <span class="tnum">${owned}/${ITEMS.length}</span> owned</span></span>${icon('right')}</button>`;
});

registerAction('st-sel', (app, [id]) => {
  if (!item(id)) return;
  ui.sel = ui.sel === id ? null : id;
  // make sure the item is in the list (objectives can point past the current filters)
  if (ui.sel && !isCustomId(id) && !filterItems(app.data, ui.f).some((x) => x.id === id)) ui.f = { ...DEFAULT_FILTERS };
  rerender(app, `st-sel:${id}`);
  if (ui.sel)
    app.root
      .querySelector(`#st-detail-${id}`)
      ?.closest('.st-item')
      ?.scrollIntoView({
        block: 'nearest',
        behavior: app.reducedMotion() ? 'auto' : 'smooth',
      });
});

registerAction('st-pv', (app, [id]) => {
  const it = item(id);
  if (!it) return;
  ui.pv = togglePreview(ui.pv, it);
  const sc = app.root.querySelector('.screen.studio') as HTMLElement | null;
  const previewingNow = ui.pv[it.slot as LoadoutSlot] === id;
  if (previewingNow && sc) ui.listScroll = sc.scrollTop;
  rerender(app, previewingNow ? 'st-pv-clear' : `st-pv:${id}`);
  if (previewingNow)
    stageEl(app)?.scrollIntoView({
      block: 'start',
      behavior: app.reducedMotion() ? 'auto' : 'smooth',
    });
});
registerAction('st-pv-clear', (app) => {
  ui.pv = {};
  rerender(app);
});
registerAction('st-tolist', (app) => {
  const sc = app.root.querySelector('.screen.studio') as HTMLElement | null;
  const y = ui.listScroll;
  ui.listScroll = null;
  rerender(app, ui.sel ? `st-sel:${ui.sel}` : undefined);
  if (sc && y !== null) {
    const nsc = app.root.querySelector('.screen.studio') as HTMLElement | null;
    if (nsc) nsc.scrollTop = ui.scroll = y;
  }
});
registerAction('st-cueview', (app, [v]) => {
  if (!CUE_VIEWS.includes(v as CueView)) return;
  ui.cueView = v as CueView;
  const box = app.root.querySelector('.st-cuebox');
  if (box) box.innerHTML = cueInspect(previewEq(app.data, ui.pv).cue, ui.cueView);
  app.root.querySelectorAll<HTMLElement>('.st-seg [data-act^="st-cueview:"]').forEach((b) => {
    const on = b.dataset.act === `st-cueview:${v}`;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
});
registerAction('st-demo', (app) => {
  const cv = app.root.querySelector('.st-table') as HTMLCanvasElement | null;
  if (!cv) return;
  const s = app.data;
  const eq = previewEq(s, ui.pv);
  cancelAnimationFrame(demoRaf);
  if (app.reducedMotion()) {
    // static: show the cue drawn back, then at address, with no motion
    drawStage(cv, eq, s, 46, false);
    app.toast('Stroke demo: cue drawn back. Motion is reduced, so it stays still.');
    return;
  }
  const t0 = performance.now();
  const dur = 2400;
  const step = (t: number) => {
    if (!cv.isConnected) return;
    const k = Math.min(1, (t - t0) / dur);
    // three smooth strokes: slow backswing, quicker delivery to the cue ball, brief pause
    const ph = (k * 3) % 1;
    const pull = ph < 0.55 ? 6 + 44 * Math.sin((ph / 0.55) * (Math.PI / 2)) : ph < 0.75 ? 50 - 54 * ((ph - 0.55) / 0.2) : -4;
    drawStage(cv, eq, s, k >= 1 ? 8 : pull, false);
    if (k < 1) demoRaf = requestAnimationFrame(step);
  };
  demoRaf = requestAnimationFrame(step);
});

registerAction('st-equip', (app, [id]) => {
  const s = app.data;
  const it = item(id);
  if (!it || !s.owned.includes(id)) return;
  app.data = equip(s, id);
  if (ui.pv[it.slot as LoadoutSlot] === id) {
    const n = { ...ui.pv };
    delete n[it.slot as LoadoutSlot];
    ui.pv = n;
  }
  app.persist();
  rerender(app, `st-sel:${id}`);
  app.toast(`${it.name} equipped.${app.data.live ? ' Your rack in progress keeps its look; this applies from the next rack.' : ' You will see it in your next rack.'}`);
});

registerAction('st-buy', (app, [id]) => {
  const s = app.data;
  const it = item(id);
  if (!it || it.price <= 0 || s.owned.includes(id) || !isVenueOpen(s, it.venue) || s.coins < it.price) return;
  const html = `<div class="sheet-wrap" data-sheet="st-buy"><div class="card sheet st-confirm" role="dialog" aria-modal="true" aria-labelledby="st-buy-h">
      <h2 id="st-buy-h">Buy ${esc(it.name)}?</h2>
      <p class="tnum">Price ${coin(it.price)}. You have ${coin(s.coins)}; ${coin(s.coins - it.price)} left after buying.</p>
      <button class="btn btn-primary" data-act="st-buy-yes:${id}">Buy &amp; equip · ${it.price.toLocaleString()}</button>
      <button class="btn btn-ghost" data-act="close-sheet">Cancel</button>
    </div></div>`;
  const open = app.root.querySelector(':scope > .sheet-wrap:not(.closing)');
  if (open) swapSheet(open, html);
  else app.root.insertAdjacentHTML('beforeend', html);
  (app.root.querySelector('[data-act^="st-buy-yes"]') as HTMLElement | null)?.focus({ preventScroll: true });
});
registerAction('st-buy-yes', (app, [id]) => {
  dismissSheet(app.root.querySelector('[data-sheet="st-buy"]:not(.closing)'));
  const r = buy(app.data, id);
  if (!r.ok) {
    app.toast(r.reason);
    return;
  }
  // bought means in use: the same one-tap rule as the Pro Shop and Club
  app.data = equip(r.save, id);
  app.persist();
  ui.sel = id;
  rerender(app, `st-sel:${id}`);
  app.toast(`${item(id)?.name} bought and equipped.`);
});

registerAction('st-pin', (app, [gid]) => {
  const next = pin(app.data, gid === 'none' ? null : gid);
  app.data = next;
  app.persist();
  rerender(app, ui.sel ? `st-sel:${ui.sel}` : undefined);
  if (gid !== 'none') app.toast(next.pin === gid ? `Pinned: ${goal(gid)?.name}. It shows on Home and in Club goals.` : 'That goal cannot be pinned right now.');
});

registerAction('st-lo-save', (app, [i]) => {
  const n = Number(i);
  const name = app.data.loadouts[n]?.name ?? `Loadout ${n + 1}`;
  app.data = saveLoadout(app.data, n, name);
  app.persist();
  rerender(app, `st-lo-apply:${n}`);
  app.toast(`Saved your equipped look as ${app.data.loadouts[n]?.name ?? name}.`);
});
registerAction('st-lo-apply', (app, [i]) => {
  const r = swapLoadout(app.data, Number(i));
  app.data = r.save;
  app.persist();
  ui.pv = {};
  rerender(app, `st-lo-apply:${i}`);
  app.toast(r.message + (app.data.live ? ' Your rack in progress keeps its look.' : ''));
});
registerAction('st-lo-ren', (app, [i]) => {
  ui.renaming = Number(i);
  app.render();
});
registerAction('st-lo-ren-ok', (app, [i]) => {
  const n = Number(i);
  const inp = app.root.querySelector(`#st-ren-${n}`) as HTMLInputElement | null;
  app.data = renameLoadout(app.data, n, inp?.value ?? '');
  app.persist();
  ui.renaming = null;
  rerender(app, `st-lo-ren:${n}`);
});
registerAction('st-default', (app) => {
  app.data = restoreDefaultLook(app.data);
  app.persist();
  ui.pv = {};
  rerender(app, 'st-default');
  app.toast(`Default look restored: ${item(DEFAULT_EQUIPPED.balls!)?.name} balls on ${item(DEFAULT_EQUIPPED.felt!)?.name}.${app.data.live ? ' Your rack in progress keeps its look.' : ''}`);
});
registerAction('st-reset', (app) => {
  ui.f = { ...STUDIO_FILTERS };
  rerender(app);
});
/** chip filters: st-f:<key>:<value> */
registerAction('st-f', (app, [k, v]) => {
  if (k !== 'own' && k !== 'cat') return;
  ui.f = { ...ui.f, [k]: v } as Filters;
  rerender(app, `st-f:${k}:${v}`);
});

// test surface
export const __studio = { ui };

// Club decor tiles: paint each ball-set swatch (1, 10, 8) with the real ball renderer after any screen render
registerHook('screen-render', () => paintBallSwatches(document));
/**
 * Paint every ball-set swatch canvas under `root` (also used by sheets inserted after a render).
 * Painting builds a sprite sheet per ball set the first time (tens of ms each), so it runs from animation
 * frames, two canvases at a time, after the screen is already showing, instead of inside the tab switch.
 */
const swatchDone = new WeakMap<HTMLCanvasElement, string>();
const SW_BALLS = [1, 10, 8];
/** one queued swatch and how many of its balls are already drawn */
let swatchQueue: { cv: HTMLCanvasElement; k: number }[] = [];
let swatchRaf = 0;
/** draw the next ball of a swatch (a new ball set's first ball can take tens of ms to build, so one per frame) */
function paintSwatchBall(job: { cv: HTMLCanvasElement; k: number }): boolean {
  const { cv } = job;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const w = 78;
  const h = 26;
  const g = cv.getContext('2d');
  if (!g) return true;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (job.k === 0) {
    if (cv.width !== w * dpr) {
      cv.width = w * dpr;
      cv.height = h * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    g.clearRect(0, 0, w, h);
  }
  drawBallPreview(g, item(cv.dataset.set ?? '') ?? null, SW_BALLS[job.k], 13 + job.k * 26, 13, 11.5, undefined, { shadow: false });
  job.k++;
  if (job.k < SW_BALLS.length) return false;
  swatchDone.set(cv, cv.dataset.set ?? '');
  return true;
}
function pumpSwatches(): void {
  swatchRaf = 0;
  // V27: no swatch bakes inside a screen slide (each ball is a long frame under a slow CPU): wait it out
  if (menuBusy()) {
    swatchRaf = window.setTimeout(() => {
      swatchRaf = requestAnimationFrame(pumpSwatches);
    }, 150);
    return;
  }
  while (swatchQueue.length) {
    const job = swatchQueue[0];
    if (!job.cv.isConnected || swatchDone.get(job.cv) === (job.cv.dataset.set ?? '')) {
      swatchQueue.shift();
      continue;
    }
    if (paintSwatchBall(job)) swatchQueue.shift();
    break;
  }
  if (swatchQueue.length) swatchRaf = requestAnimationFrame(pumpSwatches);
}
export function paintBallSwatches(root: ParentNode): void {
  const cvs = root.querySelectorAll<HTMLCanvasElement>('canvas.ball-sw-cv[data-set]');
  if (!cvs.length) return;
  for (const cv of cvs) {
    if (swatchDone.get(cv) === cv.dataset.set || swatchQueue.some((j) => j.cv === cv)) continue;
    swatchQueue.push({ cv, k: 0 });
  }
  if (swatchQueue.length && !swatchRaf) swatchRaf = requestAnimationFrame(pumpSwatches);
}

/** a still of the player's table with `pv` tried on (the Pro Shop's product sheet uses the Studio stage) */
export function paintLook(cv: HTMLCanvasElement, s: SaveData, pv: Preview): void {
  drawStage(cv, previewEq(s, pv), s, 8, true);
}
