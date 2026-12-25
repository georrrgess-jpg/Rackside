// V26 (workstream E): menu information architecture.
// - Club Goals as an actionable list: a pinned hero, an Active / Ready / Locked / Done filter, venue groups,
//   one collection row per venue instead of one card per shop item, compact locked rows (M2).
// - Trophies as a cabinet: record tiles, a medal row, cups on wood shelves (M3).
// - Settings truth: the "Play game music" link (AUD-1).
// screens.ts imports this module at the top; nothing here calls into screens.ts at module evaluation time.
import { GOALS, CUPS, TRACKS, VENUES, RIVALS, goal, item, venue, type Goal, type Item } from '../game/data';
import { goalView, trackValue, trackTier, TIER_NAMES, isVenueOpen, venueLedger, canPin, buy, equip, type GoalView } from '../game/economy';
import type { SaveData } from '../game/save';
import { registerAction, registerHook, type PluginHost } from './plugins';
import { icon } from './icons';
import { art } from '../art';
import { whenIdle } from './idle-gate';
import { esc, goalArt } from './screens';
import { audio, sfx } from '../audio/engine';
import './menus-v26.css';

// ---------------------------------------------------------------- goals model
export type GoalBucket = 'active' | 'ready' | 'locked' | 'done';
export const GOAL_FILTERS: readonly GoalBucket[] = ['active', 'ready', 'locked', 'done'];
const FILTER_LABEL: Record<GoalBucket, string> = { active: 'Active', ready: 'Ready', locked: 'Locked', done: 'Done' };

/** a per-item shop goal ("Gym Maple"): these collapse into one collection row per venue */
export const isItemGoal = (g: Goal): boolean => g.id.startsWith('item-');

/** while goalsTab builds its markup, each goal's view is computed once (it was 3-4 times per goal per render) */
let viewMemo: Map<string, GoalView | null> | null = null;
function gview(s: SaveData, id: string): GoalView | null {
  if (!viewMemo) return goalView(s, id);
  let v = viewMemo.get(id);
  if (v === undefined) viewMemo.set(id, (v = goalView(s, id)));
  return v;
}

/** exactly one bucket per goal: done, then locked, then ready (affordable now), else active */
export function goalBucket(s: SaveData, id: string): GoalBucket | null {
  const g = goal(id);
  const v = g ? gview(s, id) : null;
  if (!g || !v) return null;
  if (v.done) return 'done';
  if (!v.available) return 'locked';
  const rw = item(g.reward);
  if (g.kind === 'coins' && rw && !s.owned.includes(rw.id) && rw.price > 0 && s.coins >= rw.price) return 'ready';
  return 'active';
}

export function goalBuckets(s: SaveData): Record<GoalBucket, string[]> {
  const out: Record<GoalBucket, string[]> = { active: [], ready: [], locked: [], done: [] };
  for (const g of GOALS) {
    const b = goalBucket(s, g.id);
    if (b) out[b].push(g.id);
  }
  return out;
}

/** the filter to show: the stored one when valid, else the first non-empty of Ready, Active, Locked, Done */
export function goalFilter(raw: string, B: Record<GoalBucket, string[]>): GoalBucket {
  if ((GOAL_FILTERS as readonly string[]).includes(raw)) return raw as GoalBucket;
  if (B.active.length) return 'active';
  return (['ready', 'locked', 'done'] as GoalBucket[]).find((f) => B[f].length) ?? 'active';
}

const VENUE_ORDER = new Map(VENUES.map((v, i) => [v.id as string, i]));
function byVenue(ids: string[]): [string, string[]][] {
  const m = new Map<string, string[]>();
  for (const id of ids) {
    const g = goal(id)!;
    (m.get(g.venue) ?? m.set(g.venue, []).get(g.venue)!).push(id);
  }
  return [...m.entries()].sort((a, b) => (VENUE_ORDER.get(a[0]) ?? 0) - (VENUE_ORDER.get(b[0]) ?? 0));
}

// ---------------------------------------------------------------- small venue thumbs (perf)
// Goals shows up to ~40 venue thumbs at 36-76px. Painting each from the full-size venue art cost ~1 s of raster and
// decode per tab tap at 4x CPU, so every thumb is baked once to a 96px image in idle time and reused at every size.
const THUMB = new Map<string, string>();
const THUMB_Q = new Set<string>();
const THUMB_PX = 96;
const THUMB_FALL = 'radial-gradient(circle at 40% 30%,#2d4542,#152321)';
/** the CSS background of a small venue thumb: the baked image when ready, else a quiet felt placeholder */
export function thumbBg(name: string): string {
  const u = THUMB.get(name);
  return u ? `url('${u}') center/cover no-repeat, ${THUMB_FALL}` : THUMB_FALL;
}
function bakeThumb(name: string): void {
  if (THUMB.has(name) || THUMB_Q.has(name) || typeof document === 'undefined' || typeof Image === 'undefined') return;
  const src = art(name);
  if (!src) return;
  THUMB_Q.add(name);
  THUMB_LINE.push(name);
  if (THUMB_LINE.length === 1) whenIdle(() => thumbStep(src, name), 4);
}
/** thumbs bake one at a time: decode off the main thread, then draw and encode in an idle slice */
const THUMB_LINE: string[] = [];
function thumbNext(): void {
  THUMB_LINE.shift();
  const n = THUMB_LINE[0];
  if (n) whenIdle(() => thumbStep(art(n), n), 4);
}
function thumbStep(src: string, name: string): void {
  {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    const done = (): void => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = THUMB_PX;
        const g = c.getContext('2d');
        const w = img.naturalWidth || 1;
        const h = img.naturalHeight || 1;
        const k = Math.min(w, h);
        g?.drawImage(img, (w - k) / 2, (h - k) / 2, k, k, 0, 0, THUMB_PX, THUMB_PX);
        c.toBlob((b) => {
          if (b) {
            THUMB.set(name, URL.createObjectURL(b));
            // patch the thumbs on screen in place (no re-render)
            document.querySelectorAll<HTMLElement>(`[data-vt="${CSS.escape(name)}"]`).forEach((el) => (el.style.background = thumbBg(name)));
          }
          thumbNext();
        }, 'image/webp', 0.85);
      } catch {
        thumbNext();
      }
    };
    img.decode().then(
      () => whenIdle(done, 6),
      () => {
        THUMB_Q.delete(name);
        thumbNext();
      },
    );
  }
}
/** a thumb span's attributes: the baked art (queued on first use) */
function vt(name: string): string {
  bakeThumb(name);
  return `data-vt="${esc(name)}" style="background:${thumbBg(name)}"`;
}

// ---------------------------------------------------------------- goals markup
function meter(value: number, need: number, cls = ''): string {
  const pct = need > 0 ? Math.max(0, Math.min(100, (value / need) * 100)) : 100;
  return `<span class="bar${cls}" role="progressbar" aria-valuenow="${value}" aria-valuemax="${need}"><i style="width:${pct}%"></i></span>`;
}

/** the one action a goal offers right now (same rules the V10 list used) */
function goalAct(s: SaveData, g: Goal, v: GoalView): string {
  const rw = item(g.reward);
  const owned = !!rw && s.owned.includes(rw.id);
  const equipped = !!rw && s.equipped[rw.slot] === rw.id;
  const pinned = s.pin === g.id;
  if (g.kind === 'coins' && rw && !owned && v.available && s.coins >= rw.price && rw.price > 0) return `<button class="btn btn-primary btn-sm" data-act="buy-equip:${rw.id}">Buy · ${rw.price.toLocaleString()}</button>`;
  if (rw && owned && !equipped && rw.slot === 'sign') return `<button class="btn btn-secondary btn-sm" data-act="apply-sign">Hang it</button>`;
  if (rw && owned && !equipped && (g.kind === 'coins' || g.kind === 'racks' || g.kind === 'track')) return `<button class="btn btn-secondary btn-sm" data-act="equip:${rw.id}">${rw.slot === 'cue' ? 'Equip' : rw.slot === 'shelf' ? 'Place' : 'Use'}</button>`;
  if (v.done) return `<span class="chip open sm">${icon('check')}Done</span>`;
  if (!v.available) return `<span class="chip locked sm">${icon('lock')}${esc(venue(g.venue).name)}</span>`;
  return pinned ? `<button class="btn btn-ghost btn-sm" data-act="pin:none" aria-pressed="true">${icon('target')}Pinned</button>` : `<button class="btn btn-secondary btn-sm" data-act="pin:${g.id}">Pin</button>`;
}

function goalRow(s: SaveData, id: string, bucket: GoalBucket): string {
  const g = goal(id)!;
  const v = gview(s, id)!;
  const label = bucket === 'ready' ? 'Ready to buy' : v.label;
  return `<div class="card goal-row gl-row${bucket === 'ready' ? ' ready' : ''}${bucket === 'done' ? ' done' : ''}" data-gid="${esc(id)}">${goalArt(s, id)}<button type="button" class="g-body gl-x" data-act="goal-x:${esc(id)}" aria-expanded="false"><b>${esc(g.name)}</b><small class="tnum">${esc(label)}</small>${bucket === 'done' ? '' : meter(v.value, v.need)}<small class="gl-desc">${esc(v.desc)}</small></button>${goalAct(s, g, v)}</div>`;
}

/** one dot colour per item: a cue's butt, a cloth's felt, a ball set's first colour */
const DOT = (it: Item | undefined): string => {
  const c = it?.colors;
  if (!c) return '#c9a27a';
  return c.butt ?? c.felt ?? c.a ?? c.accent ?? c.tip ?? c.ferrule ?? Object.values(c)[0] ?? '#c9a27a';
};

/** every item goal of a venue, as one row: "Maple Rec collection 1 / 4" with mini thumbs */
function collectionRow(s: SaveData, venueId: string, ids: string[], bucket: GoalBucket): string {
  const all = GOALS.filter((g) => isItemGoal(g) && g.venue === venueId);
  const owned = all.filter((g) => s.owned.includes(g.reward)).length;
  const v = venue(venueId);
  const sub = bucket === 'ready' ? `${ids.length} ready to buy` : bucket === 'done' ? `${owned} owned` : `${owned} / ${all.length} owned`;
  const thumbs = all
    .slice(0, 5)
    .map((g) => `<i class="${s.owned.includes(g.reward) ? 'on' : ''}" style="--c:${DOT(item(g.reward))}"></i>`)
    .join('');
  return `<button type="button" class="card goal-row gl-coll${bucket === 'ready' ? ' ready' : ''}" data-act="coll:${esc(venueId)}"><span class="thumb gl-cthumb" ${vt(v.art)} aria-hidden="true"></span><span class="g-body"><b>${esc(v.name)} collection</b><small class="tnum">${esc(sub)}</small>${meter(owned, all.length)}</span><span class="gl-mini" aria-hidden="true">${thumbs}${all.length > 5 ? `<em>+${all.length - 5}</em>` : ''}</span></button>`;
}

/** Locked: one compact 56px row per closed venue (its goals rolled up), plus single locked goals in open venues */
function lockedRows(s: SaveData, ids: string[]): string {
  return byVenue(ids)
    .map(([vid, list]) => {
      const v = venue(vid);
      if (isVenueOpen(s, vid)) {
        return list.map((id) => `<div class="card gl-lock"><span class="gl-li" aria-hidden="true">${icon('lock')}</span><span class="gl-lt"><b>${esc(goal(id)!.name)}</b><small>${esc(gview(s, id)!.label)}</small></span><span class="chip locked sm">${icon('lock')}Soon</span></div>`).join('');
      }
      const items = list.filter((id) => isItemGoal(goal(id)!)).length;
      const other = list.length - items;
      const what = [other ? `${other} goal${other > 1 ? 's' : ''}` : '', items ? `${items} item${items > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');
      return `<div class="card gl-lock"><span class="gl-li gl-vart" ${vt(v.art)} aria-hidden="true"></span><span class="gl-lt"><b>${esc(v.name)}</b><small>${what}</small></span><span class="chip locked sm tnum">${icon('lock')}${xpShort(v.xp)} XP</span></div>`;
    })
    .join('');
}

const xpShort = (n: number): string => (n >= 10000 ? `${Math.round(n / 1000)}k` : n.toLocaleString());

const isTrackGoal = (g: Goal): boolean => g.kind === 'track' || g.kind === 'badge';

/** the six technique goals as one row (their medals live in Trophies) */
function techniqueRow(s: SaveData, ids: string[]): string {
  const tiers = TRACKS.map((t) => trackTier(t, trackValue(s, t)));
  const gold = tiers.filter((t) => t >= 3).length;
  const discs = tiers.map((t) => `<i class="tm t-${TIER_CLS[t]}"></i>`).join('');
  return `<button type="button" class="card goal-row gl-coll gl-tech" data-act="tab:trophies"><span class="thumb medal-thumb tier${Math.max(...tiers)}" aria-hidden="true">${icon('bank')}</span><span class="g-body"><b>Technique medals</b><small class="tnum">${ids.length} in progress · ${gold} / ${TRACKS.length} gold</small>${meter(tiers.reduce((a, t) => a + t, 0), TRACKS.length * 3)}</span><span class="gl-mini gl-tm" aria-hidden="true">${discs}</span></button>`;
}

/** a venue's head row: its art, name and completion; it opens the venue ledger (and stands in for the ledger goal) */
function venueHead(s: SaveData, vid: string, count: number): string {
  const v = venue(vid);
  const L = venueLedger(s, vid);
  return `<button type="button" class="gl-vrow" data-act="ledger:${esc(vid)}" aria-label="${esc(v.name)}: ${L.done} of ${L.total} complete"><span class="gl-vthumb" ${vt(v.art)} aria-hidden="true"></span><span class="gl-lt"><b>${esc(v.name)}</b><small class="tnum">${L.complete ? 'Venue complete' : `Venue ${L.done} / ${L.total}`}${count ? ` · ${count} more` : ''}</small></span><span class="gl-vring tnum${L.complete ? ' done' : ''}" style="--p:${Math.round((L.done / Math.max(1, L.total)) * 100)}%" aria-hidden="true">${L.complete ? icon('check') : `${L.done}/${L.total}`}</span>${icon('right')}</button>`;
}

function groupedRows(s: SaveData, ids: string[], bucket: GoalBucket): string {
  return byVenue(ids)
    .map(([vid, list]) => {
      const v = venue(vid);
      const gs = list.map((id) => goal(id)!);
      const singles = gs.filter((g) => !isItemGoal(g) && !isTrackGoal(g) && g.kind !== 'ledger').map((g) => g.id);
      const tracks = gs.filter(isTrackGoal).map((g) => g.id);
      const items = gs.filter(isItemGoal).map((g) => g.id);
      const rows = singles.map((id) => goalRow(s, id, bucket)).join('') + (tracks.length ? techniqueRow(s, tracks) : '') + (items.length ? collectionRow(s, vid, items, bucket) : '');
      const extra = singles.length + (tracks.length ? 1 : 0) + (items.length ? 1 : 0);
      return `<section class="gl-venue" aria-label="${esc(v.name)}">${venueHead(s, vid, rows ? extra : 0)}${rows ? `<div class="gl-vbody">${rows}</div>` : ''}</section>`;
    })
    .join('');
}

/** the pinned goal as a hero: big art, a fat bar, the description and Unpin */
function pinnedHero(s: SaveData): string {
  const id = s.pin;
  const g = id ? goal(id) : undefined;
  const v = g ? gview(s, g.id) : null;
  if (!g || !v || v.done) return `<p class="gl-invite">${icon('target')}<span>Pin a goal and Home tracks it for you.</span></p>`;
  const rw = item(g.reward);
  const buy = g.kind === 'coins' && rw && !s.owned.includes(rw.id) && s.coins >= rw.price && rw.price > 0 ? `<button class="btn btn-primary btn-sm" data-act="buy-equip:${rw.id}">Buy · ${rw.price.toLocaleString()}</button>` : '';
  return `<div class="card gl-hero"><div class="gl-hart">${goalArt(s, g.id)}</div><div class="gl-hb"><span class="kicker">${icon('target')}Pinned goal</span><b class="gl-hn">${esc(g.name)}</b><small class="tnum">${esc(v.label)}</small>${meter(v.value, v.need, ' gl-hbar')}<p class="gl-hd">${esc(v.desc)}</p><span class="gl-ha">${buy}<button class="btn btn-ghost btn-sm" data-act="pin:none">Unpin</button></span></div></div>`;
}

export function goalsTab(s: SaveData, rawFilter: string): string {
  viewMemo = new Map();
  try {
    return goalsMarkup(s, rawFilter);
  } finally {
    viewMemo = null;
  }
}
function goalsMarkup(s: SaveData, rawFilter: string): string {
  const B = goalBuckets(s);
  const f = goalFilter(rawFilter, B);
  const pinId = s.pin && goalBucket(s, s.pin) !== 'done' ? s.pin : null;
  const ids = B[f].filter((id) => id !== pinId);
  const seg = `<div class="seg gl-seg" role="radiogroup" aria-label="Show goals">${GOAL_FILTERS.map((k) => `<button role="radio" aria-checked="${k === f}" class="${k === f ? 'on' : ''}" data-act="filter:${k}">${FILTER_LABEL[k]}<em class="tnum">${B[k].length}</em></button>`).join('')}</div>`;
  const empty: Record<GoalBucket, string> = {
    active: 'Nothing in progress. Pick a goal from Ready or open a new venue.',
    ready: 'Nothing to buy yet. Win racks to build your coins.',
    locked: 'Every venue is open.',
    done: 'Finished goals land here.',
  };
  const list = ids.length ? (f === 'locked' ? lockedRows(s, ids) : groupedRows(s, ids, f)) : `<p class="muted small center gl-empty">${empty[f]}</p>`;
  return `<div class="gl26" data-filter="${f}">${pinnedHero(s)}${seg}<div class="gl-list">${list}</div></div>`;
}

/** a venue's whole collection as a sheet: every item with its state and one action */
export function collectionSheet(s: SaveData, venueId: string, just = '', still = false): string {
  const v = venue(venueId);
  const gs = GOALS.filter((g) => isItemGoal(g) && g.venue === venueId);
  const owned = gs.filter((g) => s.owned.includes(g.reward)).length;
  const rows = gs
    .map((g) => {
      const it = item(g.reward);
      const gv = goalView(s, g.id)!;
      // Buy stays inside the sheet: coll-buy buys, equips and redraws this sheet in place
      const act = goalAct(s, g, gv).replace('data-act="buy-equip:', `data-act="coll-buy:${esc(venueId)}:`);
      const own = !!it && s.owned.includes(it.id);
      return `<li class="gl-ci${own ? ' on' : ''}${just === g.reward ? ' just' : ''}" data-item="${esc(g.reward)}"><i class="gl-cdot" style="--c:${DOT(it)}" aria-hidden="true"></i><span><b>${esc(g.name)}</b><small class="tnum">${it ? `${esc(it.slot === 'balls' ? 'Ball set' : it.slot === 'felt' ? 'Cloth' : it.slot[0].toUpperCase() + it.slot.slice(1))} · ${own ? 'Owned' : it.price.toLocaleString()}` : ''}</small></span>${act}${just === g.reward ? '<span class="gl-stamp" aria-hidden="true">Owned</span>' : ''}</li>`;
    })
    .join('');
  return `<div class="sheet-wrap${still ? ' gl-still' : ''}" data-sheet="collection"><div class="card sheet gl-csheet" role="dialog" aria-modal="true" aria-label="${esc(v.name)} collection">
    <span class="kicker">Collection</span><h2>${esc(v.name)}</h2>
    <p class="muted center tnum gl-cn">${owned} / ${gs.length} owned</p>${meter(owned, gs.length)}
    <ul class="gl-clist">${rows}</ul>
    <button class="btn btn-secondary" data-act="nav:shop">Open the Shop</button>
    <button class="btn btn-ghost" data-act="close-sheet">Close</button>
  </div></div>`;
}

// ---------------------------------------------------------------- trophies: a cabinet
const TRACK_ICON: Record<string, string> = { banks: 'bank', 'clean-run': 'run', safety: 'shield', escape: 'escape', combo: 'combo', closeout: 'eight' };
const TIER_CLS = ['none', 'bronze', 'silver', 'gold'];
/** one procedural trophy cup: bowl, handles, stem and plinth (fills come from CSS) */
const CUP_SVG = `<svg class="tc-cup" viewBox="0 0 48 56" aria-hidden="true"><path class="tc-h" d="M11 9H4c0 9 3 15 10 16M37 9h7c0 9-3 15-10 16" fill="none" stroke-width="3.2" stroke-linecap="round"/><path class="tc-b" d="M10 5h28v6c0 11-6 18-14 18S10 22 10 11z"/><path class="tc-b" d="M21 28h6v9h-6z"/><path class="tc-b" d="M15 37h18l2 6H13z"/><rect class="tc-p" x="10" y="43" width="28" height="8" rx="1.5"/><path class="tc-s" d="M15 8h5c-.6 8 .4 13 3 17-5-2-8-8-8-17z"/></svg>`;
export const SHINE_KEY = 'v26-cab-seen';
/** cups whose shine is in the DOM now (written to the save after the render) and cups that already shone this session */
const shinePending = new Set<string>();
const shineShown = new Set<string>();

/** earned trophies not yet seen in the cabinet: these get the one-time shine */
export function freshTrophies(s: SaveData): string[] {
  const seen = String(s.ext[SHINE_KEY] ?? '').split(',');
  return CUPS.filter((c) => s.trophies.includes(c.trophy) && !seen.includes(c.trophy)).map((c) => c.trophy);
}

export function trophiesTab(s: SaveData): string {
  const beaten = Object.keys(s.rivalWins).filter((k) => s.rivalWins[k] > 0).length;
  const tiles: [string, string][] = [
    [String(s.records.bestRun), 'Best run'],
    [s.records.fastestWin ? String(s.records.fastestWin) : '–', 'Fastest win'],
    [`${beaten}/${RIVALS.length}`, 'Rivals beaten'],
    [`${s.stats.wins}–${s.stats.losses}`, 'Won–lost'],
  ];
  const records = `<div class="tc-recs tnum" role="list" aria-label="Records">${tiles.map(([n, l]) => `<span class="tc-rec" role="listitem"><b>${esc(n)}</b><small>${esc(l)}</small></span>`).join('')}</div>`;
  const medals = TRACKS.map((t) => {
    const tier = trackTier(t, trackValue(s, t));
    return `<button type="button" class="tc-medal t-${TIER_CLS[tier]}" data-act="medal:${esc(t.id)}" aria-label="${esc(t.name)}: ${tier ? TIER_NAMES[tier] : 'not started'}"><span class="tc-disc">${icon(TRACK_ICON[t.id] ?? 'star')}</span><small>${esc(t.name)}</small></button>`;
  }).join('');
  const fresh = new Set(freshTrophies(s).filter((id) => !shineShown.has(id)));
  const won = CUPS.filter((c) => s.trophies.includes(c.trophy)).length;
  const cups = CUPS.map((c) => {
    const has = s.trophies.includes(c.trophy);
    const open = isVenueOpen(s, c.venue);
    const cls = `tc-cell${has ? ' won' : ''}${fresh.has(c.trophy) ? ' shine' : ''}`;
    const label = has ? c.trophyName : venue(c.venue).name;
    const inner = `<span class="tc-lamp" aria-hidden="true"></span>${CUP_SVG}<small>${esc(label)}</small>`;
    const aria = `${c.trophyName}, ${venue(c.venue).name}: ${has ? 'won' : 'not won'}`;
    return open ? `<button type="button" class="${cls}" data-act="cup:${esc(c.id)}" aria-label="${esc(aria)}">${inner}</button>` : `<span class="${cls}" role="img" aria-label="${esc(aria)}">${inner}</span>`;
  }).join('');
  // the after-render hook below writes these to the save (this function stays free of side effects on the save)
  for (const id of fresh) shinePending.add(id);
  return `<div class="tc26">${records}
    <h2 class="section-h tc-h2">Technique medals</h2><div class="tc-medals">${medals}</div>
    <h2 class="section-h tc-h2">Cup cabinet<small class="tnum">${won} / ${CUPS.length}</small></h2>
    <div class="tc-shelf">${cups}</div>
  </div>`;
}

/** pin (or show pinned) for a goal from inside a sheet */
export function pinBtn(s: SaveData, id: string): string {
  if (!goal(id) || !canPin(s, id)) return '';
  return s.pin === id ? `<button class="btn btn-secondary" data-act="pin:none" aria-pressed="true">${icon('target')}Pinned · tap to unpin</button>` : `<button class="btn btn-secondary" data-act="pin:${esc(id)}">${icon('target')}Pin this goal</button>`;
}

export function medalSheet(s: SaveData, trackId: string): string {
  const t = TRACKS.find((x) => x.id === trackId);
  if (!t) return '';
  const v = trackValue(s, t);
  const tier = trackTier(t, v);
  const steps = t.tiers
    .map((need, i) => `<li class="${tier > i ? 'on' : ''} t-${TIER_CLS[i + 1]}"><i aria-hidden="true"></i><span><b>${TIER_NAMES[i + 1]}</b><small class="tnum">${Math.min(v, need)} / ${need}</small></span>${tier > i ? icon('check') : ''}</li>`)
    .join('');
  const cueName = item(t.cue)?.name;
  return `<div class="sheet-wrap" data-sheet="medal"><div class="card sheet tc-msheet" role="dialog" aria-modal="true" aria-label="${esc(t.name)}">
    <span class="tc-medal big t-${TIER_CLS[tier]}" aria-hidden="true"><span class="tc-disc">${icon(TRACK_ICON[t.id] ?? 'star')}</span></span>
    <h2>${esc(t.name)}</h2>
    <p class="center">${esc(t.desc)}</p>
    <ul class="tc-steps">${steps}</ul>
    ${cueName ? `<p class="muted small center">Gold earns the ${esc(cueName)} cue.</p>` : ''}
    ${pinBtn(s, t.id === 'banks' ? 'bank-mastery' : `track-${t.id}`)}
    <button class="btn btn-ghost" data-act="close-sheet">Close</button>
  </div></div>`;
}

// ---------------------------------------------------------------- actions
function openSheet(app: PluginHost, sel: string, html: string): void {
  if (!html) return;
  app.root.querySelector(`[data-sheet="${sel}"]`)?.remove();
  app.root.insertAdjacentHTML('beforeend', html);
  (app.root.querySelector(`[data-sheet="${sel}"] .btn`) as HTMLElement | null)?.focus({ preventScroll: true });
}

/** expand a goal row in place to show its description (no re-render) */
registerAction('goal-x', (app, args) => {
  const row = app.root.querySelector(`.gl-row[data-gid="${CSS.escape(args[0] ?? '')}"]`);
  if (!row) return;
  const on = row.classList.toggle('open');
  row.querySelector('.gl-x')?.setAttribute('aria-expanded', String(on));
});
registerAction('coll', (app, args) => {
  if (!VENUES.some((v) => v.id === args[0])) return;
  openSheet(app, 'collection', collectionSheet(app.data, args[0]));
});
registerAction('medal', (app, args) => openSheet(app, 'medal', medalSheet(app.data, args[0] ?? '')));

/** Buy inside the collection sheet: buy and equip, redraw the screen, then put the sheet back without its entrance,
 *  with the bought row stamped Owned and focus kept on the list */
registerAction('coll-buy', (app, args) => {
  const [vid, id] = args;
  if (!vid || !id || !VENUES.some((v) => v.id === vid)) return;
  const list = app.root.querySelector<HTMLElement>('[data-sheet="collection"] .gl-clist');
  const top = list?.scrollTop ?? 0;
  const r = buy(app.data, id);
  if (!r.ok) {
    app.toast(r.reason);
    return;
  }
  app.data = equip(r.save, id);
  app.persist();
  sfx.chime();
  app.render();
  app.root.querySelector('[data-sheet="collection"]')?.remove();
  app.root.insertAdjacentHTML('beforeend', collectionSheet(app.data, vid, id, true));
  const sh = app.root.querySelector<HTMLElement>('[data-sheet="collection"]');
  const nl = sh?.querySelector<HTMLElement>('.gl-clist');
  if (nl) nl.scrollTop = top;
  const row = sh?.querySelector<HTMLElement>(`.gl-ci[data-item="${CSS.escape(id)}"]`);
  const next = row?.querySelector<HTMLElement>('.btn') ?? sh?.querySelector<HTMLElement>('.gl-ci .btn-primary') ?? sh?.querySelector<HTMLElement>('.btn');
  next?.focus({ preventScroll: true });
  app.toast(`${item(id)?.name ?? 'Item'} bought and equipped.`);
});

/** after a render: mark the cups that just shone as seen, once, and persist that */
registerHook('screen-render', (p: { screen: string; app: PluginHost }) => {
  if (p.screen === 'club') for (const v of VENUES) if (isVenueOpen(p.app.data, v.id)) bakeThumb(v.art);
  if (!shinePending.size) return;
  const s = p.app.data;
  const seen = String(s.ext[SHINE_KEY] ?? '').split(',').filter(Boolean);
  for (const id of shinePending) shineShown.add(id);
  s.ext[SHINE_KEY] = [...new Set([...seen, ...shinePending])].join(',');
  shinePending.clear();
  p.app.persist();
});

/** AUD-1: Settings' "Play game music": turn off Keep my music, start the soundtrack, persist, re-render */
export function playGameMusic(app: PluginHost): void {
  app.data.settings.mixAudio = false;
  audio.setMix(false);
  app.persist();
  app.render();
}
registerAction('play-music', (app) => playGameMusic(app));

/** HAP-1: is there a vibration motor API at all (iOS Safari has none) */
export const canVibrate = (): boolean => typeof navigator !== 'undefined' && typeof (navigator as { vibrate?: unknown }).vibrate === 'function';

