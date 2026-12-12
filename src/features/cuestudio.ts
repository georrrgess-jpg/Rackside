/**
 * V20 Cue Studio (docs/V20_CUE_STUDIO.md): design your own cue part by part, forge it into a design slot and play
 * with it. The model (parts, unlocks, prices, synthetic items) is pure and lives in game/cuestudio.ts; this file is
 * the screen, its live preview and its animations.
 *
 * Performance: the hero is one inline SVG (crisp at any zoom); a part change patches it in place (cross-fade of the
 * new version over the old), never a screen re-render. Swatch previews are small SVG images built lazily for the
 * chips in view, a few per frame, and cached by look. The spark/ember canvas runs a rAF loop only while particles
 * live; idle motion is CSS (transform/opacity only) and stops under reduced motion. Leaving the screen stops it all.
 */
import { registerScreen, registerAction, registerSlot, registerHook, type PluginHost } from '../ui/plugins';
import { icon } from '../ui/icons';
import { esc, screenHeader, lockerTile } from '../ui/screens';
import { item } from '../game/data';
import { cueMarkup, cueTier, cueBuildOf, CUE_SECTIONS } from '../render/cuemodel';
import { sfx } from '../audio/engine';
import {
  COLOR_ROLES,
  GRIPS,
  JOINTS,
  MATS,
  METALLICS,
  PALETTES,
  PATTERNS,
  POINTS,
  ROLE_NAMES,
  SHAFTS,
  SLEEVES,
  TRIMS,
  NAME_MAX,
  buySlot,
  cleanName,
  customId,
  defaultDesign,
  designItem,
  equipDesign,
  forgeDesign,
  forgeLines,
  forgePrice,
  inspire,
  lockedParts,
  partLock,
  partName,
  repairDesign,
  slotPrice,
  storeOf,
  suggestName,
  swatchLock,
  syncStudioItems,
  unlockCtx,
  writeStore,
  type ColorRole,
  type CueDesign,
  type PartKey,
  type StudioStore,
  type Swatch,
  type UnlockCtx,
} from '../game/cuestudio';
import './cuestudio.css';

// ---------------------------------------------------------------- geometry (the locker's 400-unit cue)
const G = { len: 400, tipHalf: 3.6, buttHalf: 11, pad: 3 };
const H = 2 * (G.buttHalf + G.pad);
const CY = H / 2;
const F = CUE_SECTIONS;
const half = (x: number): number => {
  const t = x / G.len;
  const k = t < F.joint ? (t / F.joint) * 0.35 : 0.35 + ((t - F.joint) / (1 - F.joint)) * 0.65;
  return G.buttHalf + (G.tipHalf - G.buttHalf) * k;
};
const r2 = (n: number): number => Math.round(n * 100) / 100;
function silhouette(): string {
  const top: string[] = [];
  const bot: string[] = [];
  for (let i = 0; i <= 40; i++) {
    const x = (i / 40) * G.len;
    top.push(`${r2(x)} ${r2(CY - half(x))}`);
    bot.unshift(`${r2(x)} ${r2(CY + half(x))}`);
  }
  return `M${top.join('L')}L${bot.join('L')}Z`;
}
const SIL = silhouette();
/** a band that follows the taper: centre at CY + s * half(x), thickness w * half(x) */
function band(s: number, w: number): string {
  const a: string[] = [];
  const b: string[] = [];
  for (let i = 0; i <= 24; i++) {
    const x = (i / 24) * G.len;
    const h = half(x);
    a.push(`${r2(x)} ${r2(CY + (s - w / 2) * h)}`);
    b.unshift(`${r2(x)} ${r2(CY + (s + w / 2) * h)}`);
  }
  return `M${a.join('L')}L${b.join('L')}Z`;
}

// ---------------------------------------------------------------- tabs and regions
type TabId = 'mat' | 'pattern' | 'grip' | 'points' | 'sleeve' | 'joint' | 'shaft' | 'tip' | 'colors' | 'name';
interface Tab {
  id: TabId;
  name: string;
  /** region of the cue (fractions butt..tip) the tab zooms to */
  r: [number, number];
}
const TABS: Tab[] = [
  { id: 'mat', name: 'Butt', r: [0, 0.49] },
  { id: 'pattern', name: 'Inlay', r: [0.255, 0.5] },
  { id: 'grip', name: 'Wrap', r: [0.09, 0.285] },
  { id: 'points', name: 'Points', r: [0.255, 0.5] },
  { id: 'sleeve', name: 'Sleeve', r: [0, 0.125] },
  { id: 'joint', name: 'Joint', r: [0.43, 0.53] },
  { id: 'shaft', name: 'Shaft', r: [0.47, 1] },
  { id: 'tip', name: 'Tip', r: [0.9, 1] },
  { id: 'colors', name: 'Colours', r: [0, 1] },
  { id: 'name', name: 'Name', r: [0, 1] },
];
const tabOf = (id: string): Tab => TABS.find((t) => t.id === id) ?? TABS[0];
/** the region each part or colour lights up when it changes */
const PART_REGION: Record<PartKey | ColorRole | 'name', [number, number]> = {
  mat: [0, 0.486],
  pattern: [0.27, 0.468],
  grip: [0.108, 0.262],
  points: [0.27, 0.486],
  sleeve: [0.018, 0.1],
  trim: [0, 0.49],
  joint: [0.462, 0.5],
  shaft: [0.486, 0.974],
  butt: [0, 0.486],
  wrap: [0.108, 0.262],
  accent: [0.27, 0.468],
  accent2: [0.27, 0.468],
  ferrule: [0.96, 1],
  tip: [0.975, 1],
  name: [0, 1],
};
/** what a tap on the cue picks, by position */
function tabAt(f: number): TabId {
  if (f < 0.1) return 'sleeve';
  if (f < 0.27) return 'grip';
  if (f < 0.462) return 'pattern';
  if (f < 0.505) return 'joint';
  if (f < 0.955) return 'shaft';
  return 'tip';
}
/** crop box (viewBox) for a swatch preview of a region */
function crop(r: [number, number], tight = false): string {
  const x0 = r[0] * G.len;
  const x1 = r[1] * G.len;
  const h = Math.max(half(x0), half(x1));
  const pad = tight ? 1.6 : 2;
  const hh = Math.max(h + pad, (x1 - x0) / 4.4);
  return `${r2(x0)} ${r2(CY - hh)} ${r2(x1 - x0)} ${r2(hh * 2)}`;
}

// ---------------------------------------------------------------- session state
const ui = {
  tab: 'mat' as TabId,
  role: 'butt' as ColorRole,
  draft: null as CueDesign | null,
  undo: [] as CueDesign[],
  redo: [] as CueDesign[],
  zoom: 1,
  focus: 0.5,
  tilt: -9,
  roll: 0.9,
  entered: false,
  forging: false,
  lock: null as null | { text: string; via?: string },
  slotConfirm: false,
  hinted: false,
};
let ctxMemo: { s: unknown; xp: number; n: number; c: UnlockCtx } | null = null;
function ctxOf(app: PluginHost): UnlockCtx {
  const s = app.data;
  if (!ctxMemo || ctxMemo.s !== s || ctxMemo.xp !== s.xp || ctxMemo.n !== s.owned.length) ctxMemo = { s, xp: s.xp, n: s.owned.length, c: unlockCtx(s) };
  return ctxMemo.c;
}
const clone = (d: CueDesign): CueDesign => ({ ...d, colors: { ...d.colors } });
const same = (a: CueDesign | null | undefined, b: CueDesign | null | undefined): boolean => !!a && !!b && JSON.stringify(a) === JSON.stringify(b);
function draftOf(app: PluginHost, st: StudioStore = storeOf(app.data)): CueDesign {
  if (!ui.draft) ui.draft = clone(st.draft ?? st.designs[st.cur] ?? defaultDesign(st.cur + 1));
  return ui.draft;
}
const reduced = (app: PluginHost): boolean => app.reducedMotion() || document.documentElement.classList.contains('reduced');
const live = (app: PluginHost): HTMLElement | null => app.root.querySelector('.screen.cs:not(.leaving)');
let saveTimer = 0;
/** keep the work in progress in the save (debounced: typing a name or dragging through swatches writes once) */
function keepDraft(app: PluginHost): void {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    const st = storeOf(app.data);
    st.draft = ui.draft ? clone(ui.draft) : null;
    writeStore(app.data, st);
    app.persist();
  }, 400);
}

// ---------------------------------------------------------------- SVG
const markCache = new Map<string, string>();
function sig(d: CueDesign): string {
  return JSON.stringify([d.mat, d.pattern, d.grip, d.shaft, d.points, d.joint, d.sleeve, d.trim, d.colors]);
}
let uidN = 0;
/** the cue body for a design (cached by look; each cached body has its own gradient ids) */
function body(d: CueDesign): string {
  const k = sig(d);
  let m = markCache.get(k);
  if (m) return m;
  const it = designItem(d, 0);
  const c = d.colors;
  m = cueMarkup({ butt: c.butt, wrap: c.wrap, shaft: c.shaft, accent: c.accent, accent2: c.accent2, ferrule: c.ferrule, tip: c.tip }, it.pattern, G, `cs${(uidN++).toString(36)}`, cueTier(it), cueBuildOf(it)).body;
  markCache.set(k, m);
  if (markCache.size > 60) markCache.delete(markCache.keys().next().value as string);
  return m;
}
const JX = F.joint * G.len;
function version(d: CueDesign, n: number): string {
  return `<g class="cs-ver"><defs><g id="csv${n}">${body(d)}</g></defs><use href="#csv${n}" class="cs-b" clip-path="url(#csClB)"/><use href="#csv${n}" class="cs-s" clip-path="url(#csClS)"/></g>`;
}
let verN = 0;
function heroSvg(d: CueDesign): string {
  return `<svg class="cs-cue" viewBox="0 0 ${G.len} ${H}" aria-hidden="true" overflow="visible">
    <defs>
      <clipPath id="csSil"><path d="${SIL}"/></clipPath>
      <clipPath id="csClB"><rect x="-2" y="-4" width="${r2(JX + 0.25)}" height="${H + 8}"/></clipPath>
      <clipPath id="csClS"><rect x="${r2(JX - 0.25)}" y="-4" width="${r2(G.len - JX + 4)}" height="${H + 8}"/></clipPath>
      <linearGradient id="csSwG" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    </defs>
    <g class="cs-vers">${version(d, verN++)}</g>
    <g clip-path="url(#csSil)" class="cs-light">
      <path class="cs-shade" d="${band(0.78, 0.5)}"/>
      <path class="cs-spec" d="${band(-0.45, 0.22)}"/>
      <rect class="cs-pulse" x="0" y="0" width="0" height="${H}"/>
      <rect class="cs-sweep" x="-90" y="-6" width="90" height="${H + 12}" fill="url(#csSwG)"/>
      <rect class="cs-flash" x="${r2(JX - 3)}" y="0" width="6" height="${H}"/>
    </g>
  </svg>`;
}

// ---------------------------------------------------------------- swatch previews (lazy, cached image URLs)
const artUrls = new Map<string, string>();
let artQueue: { el: HTMLElement; d: CueDesign; vb: string; key: string }[] = [];
let artRaf = 0;
function pumpArt(): void {
  artRaf = 0;
  const t0 = performance.now();
  while (artQueue.length && performance.now() - t0 < 7) {
    const j = artQueue.shift()!;
    if (!j.el.isConnected) continue;
    let u = artUrls.get(j.key);
    if (!u) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${j.vb}" width="240" height="96" preserveAspectRatio="xMidYMid meet">${body(j.d)}</svg>`;
      u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      artUrls.set(j.key, u);
      if (artUrls.size > 400) {
        const [k0, u0] = artUrls.entries().next().value as [string, string];
        URL.revokeObjectURL(u0);
        artUrls.delete(k0);
      }
    }
    j.el.innerHTML = `<img src="${u}" alt="" draggable="false" decoding="async">`;
  }
  if (artQueue.length) artRaf = requestAnimationFrame(pumpArt);
}
let artIo: IntersectionObserver | null = null;
const pending = new WeakMap<Element, { d: CueDesign; vb: string; key: string }>();
function queueArt(el: HTMLElement, d: CueDesign, vb: string): void {
  const key = `${sig(d)}|${vb}`;
  const u = artUrls.get(key);
  if (u) {
    el.innerHTML = `<img src="${u}" alt="" draggable="false">`;
    return;
  }
  pending.set(el, { d, vb, key });
  if (artIo) artIo.observe(el);
  else start(el);
}
function start(el: Element): void {
  const p = pending.get(el);
  if (!p) return;
  pending.delete(el);
  artQueue.push({ el: el as HTMLElement, ...p });
  if (!artRaf) artRaf = requestAnimationFrame(pumpArt);
}

// ---------------------------------------------------------------- markup
const PART_TABS: Partial<Record<TabId, { k: PartKey; title?: string }[]>> = {
  mat: [{ k: 'mat' }],
  pattern: [{ k: 'pattern' }],
  grip: [{ k: 'grip' }],
  points: [{ k: 'points' }],
  sleeve: [{ k: 'sleeve', title: 'Sleeve' }, { k: 'trim', title: 'Rings & trim' }],
  joint: [{ k: 'joint' }],
  shaft: [{ k: 'shaft' }],
};
const OPTS: Record<PartKey, readonly (string | number)[]> = { mat: MATS, pattern: PATTERNS, grip: GRIPS, points: POINTS, sleeve: SLEEVES, trim: TRIMS, joint: JOINTS, shaft: SHAFTS };
const PREVIEW: Record<PartKey, [number, number]> = {
  mat: [0.272, 0.445],
  pattern: [0.262, 0.476],
  grip: [0.1, 0.27],
  points: [0.262, 0.494],
  sleeve: [0.0, 0.13],
  trim: [0.0, 0.13],
  joint: [0.44, 0.53],
  shaft: [0.455, 0.64],
};
/** natural colouring per butt material and wrap, for the chip previews (unknown ones use the design's colour) */
const MAT_TONE: Record<string, string> = {
  maple: '#d9b47a', ash: '#e6d2a8', walnut: '#6a3f22', ebony: '#16131a', lacquer: '#9a1f2e', birch: '#ead9b4', cedar: '#a8552e', teak: '#9a6232',
  metal: '#8d96a4', stone: '#b9b4ad', glass: '#5fa8b8', burl: '#7a4424', zebra: '#c9a878', koa: '#a5652e', carbon: '#26282e', flame: '#b5652a',
  rosewood: '#5a1f1a', opal: '#cfd8e8', amber: '#d8892a', lapis: '#23408a', snakewood: '#8a3a1e', obsidian: '#100d16', malachite: '#1f7a52',
  damascus: '#6d7078', birdseye: '#e3c58e', meteorite: '#4a4a52',
};
const GRIP_TONE: Record<string, string> = {
  nylon: '#3a3648', linen: '#d9ccb0', leather: '#6a3a20', woven: '#4a5060', rope: '#b89a6a', velvet: '#6a1f44', stacked: '#7a4a28', cork: '#b8875a',
  braid: '#3e2e66', gator: '#3a6a34', python: '#9a8a62', ribbed: '#4a4258', shagreen: '#4d7a70', rattan: '#c9a66b', quilted: '#4a3874',
};
/** the swatch colours a part tab offers beside its parts */
const TAB_ROLES: Partial<Record<TabId, ColorRole[]>> = { mat: ['butt'], pattern: ['accent', 'accent2'], grip: ['wrap'], points: ['accent', 'accent2'], shaft: ['shaft'], tip: ['ferrule', 'tip'] };

function chip(c: UnlockCtx, d: CueDesign, k: PartKey, v: string | number): string {
  const lk = partLock(c, k, v);
  const on = d[k] === v;
  const nm = partName(k, v);
  return `<button class="cs-chip${on ? ' on' : ''}${lk.open ? '' : ' locked'}" data-act="cs-part:${k}:${v}" aria-pressed="${on}" aria-label="${esc(nm)}${lk.open ? '' : `, locked. ${esc(lk.how)}`}"><span class="cs-chip-art" data-k="${k}" data-v="${esc(String(v))}"></span><span class="cs-chip-nm">${esc(nm)}</span>${lk.open ? '' : `<i class="cs-lk" aria-hidden="true">${icon('lock')}</i>`}${on ? `<i class="cs-ok" aria-hidden="true">${icon('check')}</i>` : ''}</button>`;
}
function swatches(c: UnlockCtx, d: CueDesign, role: ColorRole): string {
  const list: Swatch[] = [...PALETTES[role], ...METALLICS];
  const cur = d.colors[role];
  return `<div class="cs-pal" role="group" aria-label="${esc(roleName(role))} colour">${list
    .map((s) => {
      const lk = swatchLock(c, s);
      const on = cur === s.hex;
      return `<button class="cs-sw${s.metal ? ' metal' : ''}${on ? ' on' : ''}${lk.open ? '' : ' locked'}" style="--c:${s.hex}" data-act="cs-col:${role}:${s.hex.slice(1)}" aria-pressed="${on}" aria-label="${esc(s.name)}${lk.open ? '' : `, locked. ${esc(lk.how)}`}" title="${esc(s.name)}">${lk.open ? '' : icon('lock')}</button>`;
    })
    .join('')}</div>`;
}
const roleName = (r: ColorRole): string => (ui.tab === 'points' ? (r === 'accent' ? 'Points' : r === 'accent2' ? 'Veneer' : ROLE_NAMES[r]) : ROLE_NAMES[r]);
function roleBar(d: CueDesign, roles: ColorRole[], cur: ColorRole): string {
  return `<div class="cs-roles" role="tablist" aria-label="Colour to change">${roles
    .map((r) => `<button class="cs-role${r === cur ? ' on' : ''}" role="tab" aria-selected="${r === cur}" data-act="cs-role:${r}"><i style="--c:${d.colors[r]}"></i>${esc(roleName(r))}</button>`)
    .join('')}</div>`;
}
function lockBar(): string {
  if (!ui.lock) return '';
  const via = ui.lock.via ? item(ui.lock.via) : undefined;
  return `<div class="cs-lockbar" role="status">${icon('lock')}<span>${esc(ui.lock.text)}</span>${via ? `<button class="cs-see" data-act="sp-open:${esc(via.id)}">See cue${icon('right')}</button>` : ''}</div>`;
}
function panel(app: PluginHost): string {
  const c = ctxOf(app);
  const d = draftOf(app);
  const t = ui.tab;
  let html = lockBar();
  const parts = PART_TABS[t];
  if (parts)
    for (const p of parts) {
      const n = OPTS[p.k].filter((v) => partLock(c, p.k, v).open).length;
      html += `<section class="cs-sec"><h3 class="cs-h">${esc(p.title ?? tabOf(t).name)}<small class="tnum">${n}/${OPTS[p.k].length} unlocked</small></h3><div class="cs-chips">${OPTS[p.k].map((v) => chip(c, d, p.k, v)).join('')}</div></section>`;
    }
  const roles = t === 'colors' ? COLOR_ROLES.filter((r) => r !== 'shaft' || d.shaft === 'stained') : TAB_ROLES[t];
  if (roles?.length) {
    const role = roles.includes(ui.role) ? ui.role : roles[0];
    const title = t === 'points' ? 'Points & veneer' : t === 'tip' ? 'Ferrule & tip' : t === 'colors' ? 'Colours' : 'Colour';
    const note = t === 'shaft' && d.shaft !== 'stained' ? `<p class="cs-note">Shaft colour shows on a stained shaft.</p>` : '';
    html += `<section class="cs-sec"><h3 class="cs-h">${title}</h3>${roles.length > 1 ? roleBar(d, roles, role) : ''}${note}${swatches(c, d, role)}</section>`;
  }
  if (t === 'name')
    html += `<section class="cs-sec"><h3 class="cs-h">Name your cue</h3><div class="cs-name"><input class="cs-in" type="text" maxlength="${NAME_MAX}" value="${esc(d.name)}" aria-label="Cue name" autocomplete="off" spellcheck="false" enterkeyhint="done"><button class="btn btn-secondary btn-sm" data-act="cs-suggest">${icon('star')}Suggest</button></div><p class="cs-note">Up to ${NAME_MAX} letters. It is engraved when you forge.</p></section>`;
  html += summary(app);
  // short screens: the design slots scroll with the panel instead of taking a fixed row
  return slots(app, 'in') + html;
}
function summary(app: PluginHost): string {
  const d = draftOf(app);
  const st = storeOf(app.data);
  const rows: [string, string][] = [
    ['Butt', partName('mat', d.mat)],
    ['Inlay', partName('pattern', d.pattern)],
    ['Wrap', partName('grip', d.grip)],
    ['Points', partName('points', d.points)],
    ['Sleeve', partName('sleeve', d.sleeve)],
    ['Trim', partName('trim', d.trim)],
    ['Joint', partName('joint', d.joint)],
    ['Shaft', partName('shaft', d.shaft)],
  ];
  const forged = same(st.designs[st.cur], d);
  const lines = forged ? [] : forgeLines(d);
  const price = forgePrice(st, d);
  const locked = lockedParts(ctxOf(app), d);
  return `<section class="cs-sum card" aria-label="Build sheet"><h3 class="cs-h">Build sheet<small>Slot ${st.cur + 1}</small></h3>
    <dl class="cs-rows">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    <div class="cs-dots" aria-label="Colours">${COLOR_ROLES.map((r) => `<i style="--c:${d.colors[r]}" title="${ROLE_NAMES[r]}"></i>`).join('')}</div>
    <dl class="cs-bill tnum">${lines.map((l) => `<div><dt>${esc(l.label)}</dt><dd>${l.coins}</dd></div>`).join('')}<div class="tot"><dt>${forged ? 'Forged' : 'Forge price'}</dt><dd>${forged ? `${icon('check')}In slot ${st.cur + 1}` : price ? `<i class="coin sm" aria-hidden="true"></i>${price}` : 'Free'}</dd></div></dl>${forged ? '<p class="cs-note">Change any part to forge a new version into this slot.</p>' : ''}
    ${st.forges === 0 ? '<p class="cs-note">Your first forge is on the house.</p>' : ''}${locked.length ? `<p class="cs-note warn">${icon('lock')}Unlock first: ${esc(locked.join(', '))}</p>` : ''}
  </section>`;
}
function slots(app: PluginHost, where: 'top' | 'in' = 'top'): string {
  const st = storeOf(app.data);
  const eq = app.data.equipped.cue;
  const b = st.designs
    .map((d, i) => {
      const on = i === st.cur;
      const isEq = eq === customId(i);
      return `<button class="cs-slot${on ? ' on' : ''}${d ? '' : ' empty'}" data-act="cs-slot:${i}" aria-pressed="${on}" aria-label="Design slot ${i + 1}${d ? `: ${esc(d.name)}` : ', empty'}${isEq ? ', equipped' : ''}"><b class="tnum">${i + 1}</b>${d ? `<span class="cs-slot-art" data-slot="${i}"></span>` : '<span class="cs-slot-e">Empty</span>'}${isEq ? `<i class="cs-slot-eq" aria-hidden="true">${icon('check')}</i>` : ''}</button>`;
    })
    .join('');
  const p = slotPrice(st);
  const add = p === null ? '' : `<button class="cs-slot add${ui.slotConfirm ? ' confirm' : ''}" data-act="cs-buyslot" aria-label="${ui.slotConfirm ? `Confirm: buy design slot ${st.slots + 1} for ${p} coins` : `Buy design slot ${st.slots + 1}, ${p} coins`}"><b aria-hidden="true">+</b><span class="tnum">${ui.slotConfirm ? 'Buy?' : ''}<i class="coin sm" aria-hidden="true"></i>${p.toLocaleString()}</span></button>`;
  return `<div class="cs-slots ${where}" role="group" aria-label="Design slots">${b}${add}</div>`;
}
function foot(app: PluginHost): string {
  const st = storeOf(app.data);
  const d = draftOf(app);
  const saved = st.designs[st.cur];
  const price = forgePrice(st, d);
  const locked = lockedParts(ctxOf(app), d).length > 0;
  const forged = same(saved, d);
  const isEq = app.data.equipped.cue === customId(st.cur);
  const short = !locked && !forged && app.data.coins < price;
  const forge = forged
    ? `<button class="btn btn-secondary cs-forge" aria-disabled="true">${icon('check')}Forged</button>`
    : `<button class="btn btn-primary cs-forge" data-act="cs-forge"${locked || short ? ' aria-disabled="true"' : ''}>${locked ? `${icon('lock')}Locked parts` : short ? `${price - app.data.coins} more coins` : `${icon('flame')}Forge${price ? ` <span class="cs-price tnum"><i class="coin sm" aria-hidden="true"></i>${price}</span>` : ' free'}`}</button>`;
  const equip = forged ? `<button class="btn ${isEq ? 'btn-ghost' : 'btn-primary'} cs-equip" data-act="cs-equip"${isEq ? ' aria-disabled="true"' : ''}>${isEq ? `${icon('check')}Equipped` : `${icon('cue')}Equip`}</button>` : '';
  return `<footer class="cs-foot">${forged ? `${equip}<button class="btn btn-secondary cs-play" data-act="quick">${icon('play')}Play</button>` : forge}</footer>`;
}
function tabsBar(): string {
  return `<div class="cs-tabs" role="tablist" aria-label="Cue parts">${TABS.map((t) => `<button class="cs-tab${t.id === ui.tab ? ' on' : ''}" role="tab" aria-selected="${t.id === ui.tab}" data-act="cs-tab:${t.id}">${t.name}</button>`).join('')}</div>`;
}
function stage(app: PluginHost): string {
  const d = draftOf(app);
  return `<section class="cs-stage" aria-label="Cue preview. Drag up or down to roll it, pinch or use the wheel to zoom, tap a part to edit it.">
    <div class="cs-bg" aria-hidden="true"><i class="cs-lamp"></i><i class="cs-bench"></i></div>
    <div class="cs-rig"><div class="cs-float"><div class="cs-spin"><i class="cs-cast" aria-hidden="true"></i>${heroSvg(d)}</div></div></div>
    <canvas class="cs-fx" aria-hidden="true"></canvas>
    <div class="cs-plate" aria-live="polite"><span class="cs-plate-nm">${esc(d.name)}</span></div>
    <div class="cs-tools l"><button class="cs-tool" data-act="cs-undo" aria-label="Undo"${ui.undo.length ? '' : ' aria-disabled="true"'}>${UNDO}</button><button class="cs-tool" data-act="cs-redo" aria-label="Redo"${ui.redo.length ? '' : ' aria-disabled="true"'}>${REDO}</button></div>
    <div class="cs-tools r"><button class="cs-tool cs-insp" data-act="cs-inspire" aria-label="Inspire me: a random design">${DICE}<span>Inspire me</span></button></div>
    <button class="cs-tool cs-fit" data-act="cs-fit" aria-label="Show the whole cue"${ui.zoom > 1.05 ? '' : ' hidden'}>${FIT}</button>
    <p class="cs-hint${ui.hinted ? ' gone' : ''}" aria-hidden="true">Drag to roll · pinch to zoom · tap a part</p>
  </section>`;
}
const UNDO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7H15a5 5 0 0 1 0 10H9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M10 3L5.5 7 10 11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const REDO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 7H9a5 5 0 0 0 0 10h6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M14 3l4.5 4L14 11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const DICE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="8.5" cy="8.5" r="1.6" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.6" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.6" fill="currentColor"/></svg>';
const FIT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function studioScreen(app: PluginHost): string {
  const s = app.data;
  syncStudioItems(s.ext['cue-studio']);
  return `<div class="screen cs" data-tab="${ui.tab}"><div class="column cs-col">
    ${screenHeader({ title: 'Cue Studio', back: 'back', right: 'wallet', coins: s.coins, walletStatic: true })}
    <div class="cs-main">${stage(app)}${slots(app)}</div>
    <div class="cs-side">${tabsBar()}<div class="cs-panel" role="tabpanel" aria-label="${esc(tabOf(ui.tab).name)}">${panel(app)}</div>${foot(app)}</div>
  </div></div>`;
}

// ---------------------------------------------------------------- live patches (no re-render)
function fillArt(app: PluginHost, root: ParentNode): void {
  const d = draftOf(app);
  root.querySelectorAll<HTMLElement>('.cs-chip-art').forEach((el) => {
    const k = el.dataset.k as PartKey;
    const raw = el.dataset.v ?? '';
    const v = k === 'points' ? (Number(raw) as 0 | 4 | 6) : raw;
    const dv = { ...d, [k]: v } as CueDesign;
    // each chip shows what makes its part distinct: a material in its own natural colour with its grain,
    // a wrap in its own natural colour, the rest on the current design
    if (k === 'mat') Object.assign(dv, { pattern: 'grain', points: 0, colors: { ...d.colors, butt: MAT_TONE[String(v)] ?? d.colors.butt } });
    if (k === 'grip') dv.colors = { ...d.colors, wrap: GRIP_TONE[String(v)] ?? d.colors.wrap };
    // a stained shaft chip shows a stain even while the design's shaft colour is natural maple
    if (k === 'shaft' && v === 'stained' && d.shaft !== 'stained') dv.colors = { ...d.colors, shaft: '#8a5a32' };
    queueArt(el, dv, crop(PREVIEW[k], k === 'joint'));
  });
  const st = storeOf(app.data);
  root.querySelectorAll<HTMLElement>('.cs-slot-art').forEach((el) => {
    const dd = st.designs[Number(el.dataset.slot)];
    if (dd) queueArt(el, dd, `0 ${r2(CY - 11.5)} ${r2(G.len * 0.56)} 23`);
  });
}
function refreshPanel(app: PluginHost, keepScroll = true): void {
  const sc = live(app);
  const p = sc?.querySelector('.cs-panel') as HTMLElement | null;
  if (!sc || !p) return;
  const top = p.scrollTop;
  p.innerHTML = panel(app);
  p.setAttribute('aria-label', tabOf(ui.tab).name);
  if (keepScroll) p.scrollTop = top;
  else p.scrollTop = 0;
  wirePanel(app, p);
  fillArt(app, p);
}
function refreshChrome(app: PluginHost): void {
  const sc = live(app);
  if (!sc) return;
  const f = sc.querySelector('.cs-foot');
  if (f) f.outerHTML = foot(app);
  sc.querySelectorAll('.cs-slots').forEach((sl) => {
    const where = sl.classList.contains('in') ? 'in' : 'top';
    const box = sl.parentElement;
    sl.outerHTML = slots(app, where);
    if (box) fillArt(app, box);
  });
  const w = sc.querySelector('.hd-wallet');
  if (w) {
    w.innerHTML = `<i class="coin"></i>${app.data.coins.toLocaleString()}`;
    w.setAttribute('aria-label', `${app.data.coins} coins`);
  }
  const tl = sc.querySelector('.cs-tools.l');
  tl?.querySelectorAll<HTMLElement>('.cs-tool').forEach((b, i) => {
    const on = i === 0 ? ui.undo.length > 0 : ui.redo.length > 0;
    if (on) b.removeAttribute('aria-disabled');
    else b.setAttribute('aria-disabled', 'true');
  });
  const nm = sc.querySelector('.cs-plate-nm');
  if (nm) nm.textContent = draftOf(app).name;
}
/** swap the hero to the current draft: the new version fades in over the old, the changed region pulses */
function morph(app: PluginHost, region: [number, number] | null): void {
  const sc = live(app);
  const vers = sc?.querySelector('.cs-vers');
  if (!sc || !vers) return;
  const d = draftOf(app);
  const old = [...vers.querySelectorAll('.cs-ver')];
  vers.insertAdjacentHTML('beforeend', version(d, verN++));
  const nu = vers.lastElementChild as SVGGElement;
  const rm = reduced(app);
  for (const o of old) {
    if (rm) o.remove();
    else {
      o.classList.add('out');
      window.setTimeout(() => o.remove(), 380);
    }
  }
  if (!rm) {
    nu.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
    sweep(sc);
    if (region) pulse(sc, region);
  }
}
function restart(el: Element | null, cls: string): void {
  if (!el) return;
  el.classList.remove(cls);
  void (el as HTMLElement | SVGElement).getBoundingClientRect();
  el.classList.add(cls);
}
const sweep = (sc: Element): void => restart(sc.querySelector('.cs-sweep'), 'go');
function pulse(sc: Element, r: [number, number]): void {
  const p = sc.querySelector('.cs-pulse');
  if (!p) return;
  p.setAttribute('x', String(r2(r[0] * G.len)));
  p.setAttribute('width', String(r2((r[1] - r[0]) * G.len)));
  restart(p, 'go');
}

// ---------------------------------------------------------------- view: zoom, focus, tilt, roll
function applyView(app: PluginHost, animate = true): void {
  const sc = live(app);
  const rig = sc?.querySelector('.cs-rig') as HTMLElement | null;
  const svg = sc?.querySelector('.cs-cue') as SVGSVGElement | null;
  if (!sc || !rig || !svg) return;
  const W = svg.clientWidth || 300;
  const z = ui.zoom;
  const tilt = ui.tilt / (1 + (z - 1) * 0.8);
  const a = -(ui.focus - 0.5) * W * z;
  rig.classList.toggle('anim', animate && !reduced(app));
  rig.style.transform = `rotate(${tilt.toFixed(2)}deg) translateX(${a.toFixed(1)}px) scale(${z.toFixed(3)})`;
  const fit = sc.querySelector('.cs-fit') as HTMLElement | null;
  if (fit) fit.hidden = z <= 1.05;
  sc.querySelector('.cs-stage')?.classList.toggle('zoomed', z > 1.05);
}
function zoomTo(app: PluginHost, r: [number, number]): void {
  const w = r[1] - r[0];
  if (w >= 0.9) {
    ui.zoom = 1;
    ui.focus = 0.5;
  } else {
    ui.zoom = Math.max(1, Math.min(3.6, 0.82 / w));
    ui.focus = (r[0] + r[1]) / 2;
    clampFocus();
  }
  applyView(app);
}
function clampFocus(): void {
  const halfView = 0.5 / ui.zoom;
  ui.focus = Math.max(halfView - 0.04, Math.min(1.04 - halfView, ui.focus));
  if (ui.zoom <= 1.001) ui.focus = 0.5;
}
function applyRoll(sc: Element): void {
  // the light follows the roll: the highlight slides across the cylinder and the shade sits opposite it
  const s = Math.sin(ui.roll);
  const spec = sc.querySelector('.cs-spec');
  const shade = sc.querySelector('.cs-shade');
  spec?.setAttribute('d', band(-0.78 * s, 0.2 + 0.08 * Math.abs(Math.cos(ui.roll))));
  shade?.setAttribute('d', band(0.72 * s, 0.55));
  (spec as SVGElement | null)?.style.setProperty('opacity', String(0.12 + 0.3 * Math.max(0, Math.cos(ui.roll - 0.9))));
}

// ---------------------------------------------------------------- particles (rAF only while alive)
interface P {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
  c: string;
  k: 0 | 1 | 2 | 3;
  a: number;
}
let parts: P[] = [];
let fxRaf = 0;
let fxLast = 0;
let fxCv: HTMLCanvasElement | null = null;
function fxCanvas(app: PluginHost): HTMLCanvasElement | null {
  const cv = live(app)?.querySelector('.cs-fx') as HTMLCanvasElement | null;
  if (!cv) return null;
  const d = Math.min(2, window.devicePixelRatio || 1);
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) {
    cv.width = Math.round(w * d);
    cv.height = Math.round(h * d);
  }
  fxCv = cv;
  return cv;
}
/** a point of the hero cue (fraction along it) in the fx canvas' CSS pixels */
function cuePoint(app: PluginHost, f: number): { x: number; y: number } | null {
  const sc = live(app);
  const svg = sc?.querySelector('.cs-cue') as SVGSVGElement | null;
  const cv = sc?.querySelector('.cs-fx') as HTMLCanvasElement | null;
  const m = svg?.getScreenCTM();
  if (!svg || !cv || !m) return null;
  const pt = new DOMPoint(f * G.len, CY).matrixTransform(m);
  const r = cv.getBoundingClientRect();
  return { x: pt.x - r.left, y: pt.y - r.top };
}
const SPARK = ['#fff6d0', '#ffd76a', '#ffc45f', '#ff9a3c'];
const CONF = ['#ffc45f', '#49e4d2', '#ff8ac2', '#b68cff', '#fff2d8', '#ff6b6b'];
function burst(app: PluginHost, x: number, y: number, n: number, kind: 'spark' | 'dust' | 'ember' | 'confetti'): void {
  if (reduced(app) || !fxCanvas(app)) return;
  for (let i = 0; i < n && parts.length < 260; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = kind === 'spark' ? 90 + Math.random() * 260 : kind === 'dust' ? 15 + Math.random() * 50 : kind === 'ember' ? 10 + Math.random() * 30 : 120 + Math.random() * 240;
    const max = kind === 'spark' ? 0.35 + Math.random() * 0.4 : kind === 'dust' ? 0.9 + Math.random() * 0.7 : kind === 'ember' ? 1 + Math.random() * 1.2 : 1 + Math.random() * 0.8;
    parts.push({
      x: x + (kind === 'ember' ? (Math.random() - 0.5) * 220 : 0),
      y: y + (kind === 'ember' ? Math.random() * 30 : 0),
      vx: Math.cos(a) * sp * (kind === 'ember' ? 0.4 : 1),
      vy: kind === 'ember' ? -30 - Math.random() * 60 : kind === 'confetti' ? -Math.abs(Math.sin(a)) * sp - 60 : Math.sin(a) * sp,
      life: 0,
      max,
      r: kind === 'spark' ? 1 + Math.random() * 1.4 : kind === 'dust' ? 1.5 + Math.random() * 2.2 : kind === 'ember' ? 1.2 + Math.random() * 1.8 : 2.5 + Math.random() * 2.5,
      c: kind === 'dust' ? (Math.random() < 0.5 ? '#9fc4ff' : '#e9eef8') : kind === 'confetti' ? CONF[i % CONF.length] : SPARK[i % SPARK.length],
      k: kind === 'spark' ? 0 : kind === 'dust' ? 1 : kind === 'ember' ? 2 : 3,
      a: Math.random() * 6,
    });
  }
  if (!fxRaf) {
    fxLast = performance.now();
    fxRaf = requestAnimationFrame(fxStep);
  }
}
function fxStep(now: number): void {
  fxRaf = 0;
  const cv = fxCv;
  const g = cv?.getContext('2d');
  if (!cv || !g || !cv.isConnected) {
    parts = [];
    return;
  }
  const dt = Math.min(0.05, (now - fxLast) / 1000);
  fxLast = now;
  const d = cv.width / Math.max(1, cv.clientWidth);
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, cv.clientWidth, cv.clientHeight);
  g.globalCompositeOperation = 'lighter';
  parts = parts.filter((p) => (p.life += dt) < p.max);
  for (const p of parts) {
    const k = p.life / p.max;
    if (p.k === 0) {
      p.vy += 420 * dt;
      p.vx *= 0.985;
    } else if (p.k === 1) {
      p.vx *= 0.96;
      p.vy = p.vy * 0.96 - 8 * dt;
    } else if (p.k === 2) {
      p.vx += Math.sin(now / 300 + p.a) * 20 * dt;
    } else {
      p.vy += 380 * dt;
      p.vx *= 0.98;
      p.a += dt * 8;
    }
    const px = p.x + p.vx * dt;
    const py = p.y + p.vy * dt;
    g.globalAlpha = Math.max(0, 1 - k) * (p.k === 1 ? 0.28 : 1);
    g.fillStyle = p.c;
    if (p.k === 0) {
      g.strokeStyle = p.c;
      g.lineWidth = p.r;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(px - p.vx * 0.02, py - p.vy * 0.02);
      g.stroke();
    } else if (p.k === 3) {
      g.globalCompositeOperation = 'source-over';
      g.save();
      g.translate(px, py);
      g.rotate(p.a);
      g.fillRect(-p.r, -p.r * 0.45, p.r * 2, p.r * 0.9);
      g.restore();
      g.globalCompositeOperation = 'lighter';
    } else {
      g.beginPath();
      g.arc(px, py, p.r * (p.k === 1 ? 1 + k : 1), 0, Math.PI * 2);
      g.fill();
    }
    p.x = px;
    p.y = py;
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  if (parts.length) fxRaf = requestAnimationFrame(fxStep);
  else g.clearRect(0, 0, cv.clientWidth, cv.clientHeight);
}
function stopFx(): void {
  if (fxRaf) cancelAnimationFrame(fxRaf);
  fxRaf = 0;
  parts = [];
  fxCv = null;
}
const buzz = (p: number | number[]): void => {
  try {
    navigator.vibrate?.(p);
  } catch {
    /* no haptics */
  }
};

// ---------------------------------------------------------------- intro and forge sequences
const timers: number[] = [];
const later = (ms: number, fn: () => void): void => {
  timers.push(window.setTimeout(fn, ms));
};
function clearTimers(): void {
  while (timers.length) window.clearTimeout(timers.pop());
}
/** the cue assembles: butt and shaft slide together, the collar screws in, chalk dust and sparks */
function intro(app: PluginHost): void {
  const sc = live(app);
  if (!sc || reduced(app)) return;
  const b = sc.querySelector('.cs-ver .cs-b') as SVGElement | null;
  const s = sc.querySelector('.cs-ver .cs-s') as SVGElement | null;
  const spin = sc.querySelector('.cs-spin') as HTMLElement | null;
  if (!b || !s || !spin) return;
  const ease = 'cubic-bezier(.2,.9,.25,1)';
  b.animate([{ transform: 'translateX(-150px)', opacity: 0 }, { transform: 'translateX(-6px)', opacity: 1, offset: 0.75 }, { transform: 'translateX(0)' }], { duration: 640, easing: ease, delay: 120, fill: 'backwards' });
  s.animate([{ transform: 'translateX(190px)', opacity: 0 }, { transform: 'translateX(6px)', opacity: 1, offset: 0.75 }, { transform: 'translateX(0)' }], { duration: 640, easing: ease, delay: 120, fill: 'backwards' });
  later(700, () => {
    if (!live(app)) return;
    // the collar screws in: two quick twists, a flash on the joint
    spin.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-2.2deg)' }, { transform: 'rotate(1.4deg)' }, { transform: 'rotate(0)' }], { duration: 360, easing: 'ease-out' });
    restart(sc.querySelector('.cs-flash'), 'go');
    const p = cuePoint(app, F.joint);
    if (p) {
      burst(app, p.x, p.y, 26, 'spark');
      burst(app, p.x, p.y, 14, 'dust');
    }
    sfx.tap();
    buzz(10);
  });
  later(1040, () => live(app) && sweep(sc));
}
function forgeSeq(app: PluginHost, name: string, done: () => void): void {
  const sc = live(app);
  const st = sc?.querySelector('.cs-stage') as HTMLElement | null;
  const spin = sc?.querySelector('.cs-spin') as HTMLElement | null;
  if (!sc || !st || !spin || reduced(app)) {
    done();
    return;
  }
  ui.zoom = 1;
  ui.focus = 0.5;
  applyView(app);
  st.classList.add('forging');
  ui.hinted = true;
  sc.querySelector('.cs-hint')?.classList.add('gone');
  sc.querySelector('.cs-plate')?.classList.remove('engrave');
  // 0-700 ms: heat. Glow builds, embers rise from the bench
  const heat = window.setInterval(() => {
    const r = st.getBoundingClientRect();
    burst(app, r.width / 2, r.height * 0.78, 7, 'ember');
  }, 110);
  timers.push(heat);
  buzz([8, 60, 8]);
  // 600-1500 ms: the cue lifts and spins; it lands with a bounce
  later(600, () => {
    window.clearInterval(heat);
    spin.animate(
      [
        { transform: 'translateY(0) rotate(0) scale(1)' },
        { transform: 'translateY(-26px) rotate(200deg) scale(.62)', offset: 0.35 },
        { transform: 'translateY(-30px) rotate(560deg) scale(.6)', offset: 0.7 },
        { transform: 'translateY(4px) rotate(720deg) scale(1.04)', offset: 0.9 },
        { transform: 'translateY(0) rotate(720deg) scale(1)' },
      ],
      { duration: 1000, easing: 'cubic-bezier(.45,.05,.35,1)' },
    );
  });
  // 1500 ms: the landing. Sparks, confetti, the name engraved
  later(1520, () => {
    if (!live(app)) return;
    st.classList.remove('forging');
    st.classList.add('landed');
    const nm = sc.querySelector('.cs-plate-nm');
    if (nm) nm.textContent = name;
    restart(sc.querySelector('.cs-plate'), 'engrave');
    const r = st.getBoundingClientRect();
    burst(app, r.width / 2, r.height * 0.5, 40, 'spark');
    burst(app, r.width / 2, r.height * 0.45, 46, 'confetti');
    sweep(sc);
    sfx.outcome('unlock');
    buzz([20, 40, 30]);
  });
  later(2300, () => {
    st.classList.remove('landed');
    done();
  });
}

// ---------------------------------------------------------------- input wiring
function wireStage(app: PluginHost, sc: HTMLElement): void {
  const st = sc.querySelector('.cs-stage') as HTMLElement | null;
  const svg = sc.querySelector('.cs-cue') as SVGSVGElement | null;
  if (!st || !svg) return;
  const pts = new Map<number, { x: number; y: number }>();
  let start: { x: number; y: number; t: number; zoom: number; focus: number; tilt: number; roll: number; dist: number } | null = null;
  let moved = false;
  let raf = 0;
  const frame = (): void => {
    raf = 0;
    applyView(app, false);
    applyRoll(sc);
  };
  const kick = (): void => {
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const hideHint = (): void => {
    if (ui.hinted) return;
    ui.hinted = true;
    sc.querySelector('.cs-hint')?.classList.add('gone');
  };
  st.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button') || ui.forging) return;
    st.setPointerCapture?.(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const [a, b] = [...pts.values()];
    start = { x: e.clientX, y: e.clientY, t: performance.now(), zoom: ui.zoom, focus: ui.focus, tilt: ui.tilt, roll: ui.roll, dist: b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 };
    if (pts.size > 1) moved = true;
    else moved = false;
  });
  st.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !start) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const W = svg.clientWidth || 300;
    if (pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (start.dist > 0) {
        ui.zoom = Math.max(1, Math.min(4, start.zoom * (dist / start.dist)));
        clampFocus();
        hideHint();
        kick();
      }
      return;
    }
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!moved && Math.hypot(dx, dy) < 7) return;
    moved = true;
    hideHint();
    ui.roll = start.roll + dy / 38;
    if (ui.zoom > 1.05) {
      ui.focus = start.focus - dx / (W * ui.zoom);
      clampFocus();
    } else ui.tilt = Math.max(-30, Math.min(22, start.tilt + dx / 9));
    kick();
  });
  const up = (e: PointerEvent): void => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pts.size) return;
    const tap = !moved && start && performance.now() - start.t < 500;
    start = null;
    if (!tap) return;
    // a tap on the cue: edit that part (zoom to it); a tap off the cue: back to the whole cue
    const m = svg.getScreenCTM();
    if (!m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const f = p.x / G.len;
    const onCue = f >= -0.01 && f <= 1.01 && Math.abs(p.y - CY) <= half(Math.max(0, Math.min(G.len, p.x))) + 7;
    if (!onCue) {
      if (ui.zoom > 1.05) fit(app);
      return;
    }
    hideHint();
    const id = tabAt(f);
    if (id === ui.tab && ui.zoom > 1.05) fit(app);
    else setTab(app, id, true);
  };
  st.addEventListener('pointerup', up);
  st.addEventListener('pointercancel', (e) => {
    pts.delete(e.pointerId);
    if (!pts.size) start = null;
  });
  st.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      ui.zoom = Math.max(1, Math.min(4, ui.zoom * Math.exp(-e.deltaY / 400)));
      clampFocus();
      hideHint();
      kick();
    },
    { passive: false },
  );
}
function wirePanel(app: PluginHost, p: HTMLElement): void {
  const inp = p.querySelector('.cs-in') as HTMLInputElement | null;
  if (inp) {
    let before: CueDesign | null = null;
    inp.addEventListener('focus', () => (before = clone(draftOf(app))));
    inp.addEventListener('input', () => {
      const d = draftOf(app);
      d.name = cleanName(inp.value, '');
      const nm = live(app)?.querySelector('.cs-plate-nm');
      if (nm) nm.textContent = d.name || ' ';
      keepDraft(app);
    });
    inp.addEventListener('change', () => {
      const d = draftOf(app);
      d.name = cleanName(inp.value, `My cue ${storeOf(app.data).cur + 1}`);
      inp.value = d.name;
      if (before && before.name !== d.name) pushUndo(before);
      before = null;
      keepDraft(app);
      refreshChrome(app);
      const sum = p.querySelector('.cs-sum');
      if (sum) sum.outerHTML = summary(app);
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') inp.blur();
    });
  }
}
let io: IntersectionObserver | null = null;
function mount(app: PluginHost): void {
  const sc = live(app);
  if (!sc) return;
  const st = storeOf(app.data);
  if (!st.seen) {
    st.seen = true;
    writeStore(app.data, st);
    app.persist();
  }
  io?.disconnect();
  artIo = io =
    typeof IntersectionObserver === 'undefined'
      ? null
      : new IntersectionObserver(
          (es) => {
            for (const e of es)
              if (e.isIntersecting) {
                io?.unobserve(e.target);
                start(e.target);
              }
          },
          { root: null, rootMargin: '160px 0px' },
        );
  wireStage(app, sc);
  wirePanel(app, sc.querySelector('.cs-panel') as HTMLElement);
  applyView(app, false);
  applyRoll(sc);
  // previews after the screen's first frame (the swap animation keeps the main thread)
  requestAnimationFrame(() => requestAnimationFrame(() => fillArt(app, sc)));
  if (!ui.entered) {
    ui.entered = true;
    later(160, () => intro(app));
  }
}

// ---------------------------------------------------------------- edits
function pushUndo(prev: CueDesign): void {
  ui.undo.push(clone(prev));
  if (ui.undo.length > 40) ui.undo.shift();
  ui.redo = [];
}
function change(app: PluginHost, fn: (d: CueDesign) => void, region: [number, number] | null): void {
  if (ui.forging) return;
  const d = draftOf(app);
  const before = clone(d);
  fn(d);
  if (same(before, d)) return;
  pushUndo(before);
  keepDraft(app);
  morph(app, region);
  refreshPanel(app);
  refreshChrome(app);
}
function setTab(app: PluginHost, id: TabId, zoom = true): void {
  const sc = live(app);
  if (!sc) return;
  const changed = ui.tab !== id;
  ui.tab = id;
  if (changed) ui.lock = null;
  const roles = id === 'colors' ? COLOR_ROLES : TAB_ROLES[id];
  if (roles && !roles.includes(ui.role)) ui.role = roles[0];
  (sc as HTMLElement).dataset.tab = id;
  sc.querySelectorAll<HTMLElement>('.cs-tab').forEach((b) => {
    const on = b.dataset.act === `cs-tab:${id}`;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', String(on));
    if (on) {
      const bar = b.parentElement!;
      const left = bar.scrollLeft + (b.getBoundingClientRect().left - bar.getBoundingClientRect().left) - (bar.clientWidth - b.offsetWidth) / 2;
      bar.scrollTo({ left: Math.max(0, left), behavior: reduced(app) ? 'auto' : 'smooth' });
    }
  });
  if (changed) refreshPanel(app, false);
  if (zoom) zoomTo(app, tabOf(id).r);
}
function fit(app: PluginHost): void {
  ui.zoom = 1;
  ui.focus = 0.5;
  ui.tilt = -9;
  applyView(app);
}
function loadSlot(app: PluginHost, i: number): void {
  const st = storeOf(app.data);
  if (i < 0 || i >= st.slots || i === st.cur) return;
  const prev = clone(draftOf(app));
  st.cur = i;
  ui.draft = clone(st.designs[i] ?? { ...defaultDesign(i + 1), colors: { ...prev.colors }, name: `My cue ${i + 1}` });
  st.draft = clone(ui.draft);
  writeStore(app.data, st);
  app.persist();
  ui.undo = [];
  ui.redo = [];
  ui.lock = null;
  ui.slotConfirm = false;
  morph(app, [0, 1]);
  refreshPanel(app);
  refreshChrome(app);
}

// ---------------------------------------------------------------- actions
registerScreen('cuestudio', { render: studioScreen, after: mount, tab: 'club' });

registerAction('cs-tab', (app, [id]) => {
  if (TABS.some((t) => t.id === id)) setTab(app, id as TabId);
});
registerAction('cs-part', (app, [k, raw]) => {
  if (!(k in OPTS)) return;
  const key = k as PartKey;
  const v = key === 'points' ? Number(raw) : raw;
  if (!OPTS[key].includes(v)) return;
  const lk = partLock(ctxOf(app), key, v);
  ui.lock = lk.open ? null : { text: `${partName(key, v)}: ${lk.how}${lk.via ? ` (${lk.via.name} has it)` : ''}. Try it here; forge it once unlocked.`, via: lk.via?.id };
  change(app, (d) => ((d as unknown as Record<string, unknown>)[key] = v), PART_REGION[key]);
  if (!lk.open) refreshPanel(app);
});
registerAction('cs-role', (app, [r]) => {
  if (!COLOR_ROLES.includes(r as ColorRole)) return;
  ui.role = r as ColorRole;
  refreshPanel(app);
  if (ui.tab === 'colors') zoomTo(app, PART_REGION[ui.role]);
});
registerAction('cs-col', (app, [r, hex]) => {
  const role = r as ColorRole;
  const h = `#${hex}`.toLowerCase();
  const sw = [...(PALETTES[role] ?? []), ...METALLICS].find((x) => x.hex === h);
  if (!COLOR_ROLES.includes(role) || !sw) return;
  ui.role = role;
  const lk = swatchLock(ctxOf(app), sw);
  ui.lock = lk.open ? null : { text: `${sw.name}: ${lk.how}. Try it here; forge it once unlocked.` };
  change(app, (d) => (d.colors[role] = h), PART_REGION[role]);
  if (!lk.open) refreshPanel(app);
});
registerAction('cs-suggest', (app) => {
  const n = suggestName();
  change(app, (d) => (d.name = n), null);
  const inp = live(app)?.querySelector('.cs-in') as HTMLInputElement | null;
  if (inp) inp.value = n;
});
registerAction('cs-inspire', (app) => {
  const d = inspire(ctxOf(app));
  ui.lock = null;
  change(
    app,
    (x) => {
      Object.assign(x, { ...d, name: x.name, colors: { ...d.colors } });
    },
    [0, 1],
  );
  const sc = live(app);
  const p = cuePoint(app, 0.5);
  if (sc && p) burst(app, p.x, p.y, 18, 'dust');
});
registerAction('cs-undo', (app) => {
  const prev = ui.undo.pop();
  if (!prev || ui.forging) return;
  ui.redo.push(clone(draftOf(app)));
  ui.draft = prev;
  ui.lock = null;
  keepDraft(app);
  morph(app, [0, 1]);
  refreshPanel(app);
  refreshChrome(app);
});
registerAction('cs-redo', (app) => {
  const nx = ui.redo.pop();
  if (!nx || ui.forging) return;
  ui.undo.push(clone(draftOf(app)));
  ui.draft = nx;
  keepDraft(app);
  morph(app, [0, 1]);
  refreshPanel(app);
  refreshChrome(app);
});
registerAction('cs-fit', (app) => fit(app));
registerAction('cs-slot', (app, [i]) => loadSlot(app, Number(i)));
registerAction('cs-buyslot', (app) => {
  const st = storeOf(app.data);
  const p = slotPrice(st);
  if (p === null) return;
  if (app.data.coins < p) {
    app.toast(`A new design slot costs ${p.toLocaleString()} coins. You have ${app.data.coins.toLocaleString()}.`);
    return;
  }
  if (!ui.slotConfirm) {
    ui.slotConfirm = true;
    refreshChrome(app);
    later(4000, () => {
      if (!ui.slotConfirm) return;
      ui.slotConfirm = false;
      refreshChrome(app);
    });
    return;
  }
  ui.slotConfirm = false;
  if (!buySlot(app.data).ok) return;
  app.persist();
  app.toast(`Design slot ${st.slots + 1} is yours.`);
  loadSlot(app, st.slots);
  refreshChrome(app);
});
registerAction('cs-forge', (app) => {
  if (ui.forging) return;
  const st = storeOf(app.data);
  const d = draftOf(app);
  d.name = cleanName(d.name, `My cue ${st.cur + 1}`);
  const r = forgeDesign(app.data, st.cur, d);
  if (!r.ok) {
    if (r.reason === 'locked') app.toast(`Unlock first: ${r.parts?.join(', ')}.`);
    else if (r.reason === 'coins') app.toast(`You need ${r.need} more coins to forge this.`);
    return;
  }
  ui.draft = repairDesign(d, st.cur + 1);
  app.persist();
  ui.forging = true;
  ui.lock = null;
  live(app)?.classList.add('busy');
  forgeSeq(app, draftOf(app).name, () => {
    ui.forging = false;
    live(app)?.classList.remove('busy');
    refreshChrome(app);
    refreshPanel(app);
    app.toast(r.price ? `${draftOf(app).name} forged for ${r.price} coins.` : `${draftOf(app).name} forged. The first one is free.`);
    (live(app)?.querySelector('.cs-equip') as HTMLElement | null)?.focus({ preventScroll: true });
  });
});
registerAction('cs-equip', (app) => {
  const st = storeOf(app.data);
  if (!equipDesign(app.data, st.cur)) return;
  app.persist();
  refreshChrome(app);
  const p = cuePoint(app, 0.97);
  if (p) burst(app, p.x, p.y, 16, 'dust');
  buzz(12);
  app.toast(`${item(customId(st.cur))?.name ?? 'Your cue'} equipped.${app.data.live ? ' Your rack in progress keeps its cue; this applies from the next rack.' : ' You will play with it in your next rack.'}`);
});

// leaving the screen stops every timer, loop and observer
registerHook('screen-render', (p: { screen: string; app: PluginHost }) => {
  if (p?.screen === 'cuestudio') return;
  if (ui.entered) {
    ui.entered = false;
    ui.zoom = 1;
    ui.focus = 0.5;
    ui.tilt = -9;
    ui.forging = false;
    ui.lock = null;
    ui.slotConfirm = false;
    clearTimers();
    stopFx();
    io?.disconnect();
    io = artIo = null;
    artQueue = [];
    if (artRaf) cancelAnimationFrame(artRaf);
    artRaf = 0;
  }
});

// ---------------------------------------------------------------- entry points
function isNew(s: PluginHost['data']): boolean {
  return !storeOf(s).seen;
}
const ANVIL =
  '<svg viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="csAnv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9b3c9"/><stop offset="1" stop-color="#4a4458"/></linearGradient><linearGradient id="csCq" x1="0" x2="1"><stop offset="0" stop-color="#3a2214"/><stop offset=".5" stop-color="#7a4a28"/><stop offset=".52" stop-color="#e9c98f"/><stop offset="1" stop-color="#f4e4bc"/></linearGradient></defs><path d="M8 24h26c4 0 7-3 8-6H14c-3 0-6 2-6 6Z" fill="url(#csAnv)"/><path d="M17 24h12l3 9H14Z" fill="#5a5368"/><rect x="11" y="33" width="24" height="5" rx="2" fill="#3a3448"/><path d="M5 13 L43 6" stroke="url(#csCq)" stroke-width="3.2" stroke-linecap="round"/><circle cx="43.4" cy="5.9" r="1.6" fill="#3f78c8"/><g fill="#ffc45f"><circle cx="30" cy="16" r="1.2"/><circle cx="35" cy="14" r=".9"/><circle cx="26" cy="13" r=".8"/></g></svg>';
function entry(s: PluginHost['data'], where: 'locker' | 'shop'): string {
  const st = storeOf(s);
  const n = st.designs.filter(Boolean).length;
  const sub = n ? `${n} design${n > 1 ? 's' : ''} · ${st.slots} slots` : 'Design and forge your own cue';
  return `<button class="cs-entry ${where}${isNew(s) ? ' new' : ''}" data-act="nav:cuestudio"><span class="cs-entry-art">${ANVIL}</span><span class="cs-entry-tx"><b>Cue Studio${isNew(s) ? '<em class="cs-new">New</em>' : ''}</b><span>${esc(sub)}</span></span>${icon('right')}</button>`;
}
registerSlot('lk-cue-top', (s) => {
  syncStudioItems(s.ext['cue-studio']);
  const st = storeOf(s);
  const tiles = st.designs.flatMap((d, i) => {
    const it = d ? item(customId(i)) : undefined;
    return it && s.owned.includes(it.id) ? [lockerTile(s, it)] : [];
  });
  return `${entry(s, 'locker')}${tiles.length ? `<section class="lk-sec cs-mine" aria-label="Your designs"><h4 class="lk-h t-custom">Your designs<small class="tnum">${tiles.length}</small></h4><div class="lk-grid">${tiles.join('')}</div></section>` : ''}`;
});
registerSlot('shop-studio', (s) => entry(s, 'shop'));
