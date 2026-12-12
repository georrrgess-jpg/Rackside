/**
 * V20 Cue Studio model (pure: no DOM). The player designs a cue part by part and "forges" it into a design slot.
 * A forged design becomes a synthetic catalog item (id `cs-<slot>`, slot 'cue', price -1) that the cue renderer,
 * the Locker and the match resolve through `item()`; it never joins ITEMS, so counts, collections and the Shop
 * are untouched. Designs live in save.ext['cue-studio'] and are repaired on every load.
 *
 * Unlocks: a free base set; every other material, inlay, wrap and build option unlocks once the player owns any
 * catalog cue that uses it (collecting cues grows the studio); a few studio-exclusive parts (gold trim, rare
 * metallics) unlock by level or Ranked rank. Forging costs coins scaled to the parts used; the first forge is free.
 */
import { ITEMS, LEVELS, item, setCustomItems, type Item } from './data';
import * as CM from '../render/cuemodel';
import { cueBuildOf, cueTier, type CueTier } from '../render/cuemodel';
import { RANKS, LEGACY_RANK } from './rating';
import type { SaveData } from './save';

export const STUDIO_KEY = 'cue-studio';
export const FREE_SLOTS = 3;
export const MAX_SLOTS = 8;
/** coins for design slots 4..8 */
export const SLOT_PRICES = [1000, 1500, 2000, 2500, 3000] as const;
export const NAME_MAX = 18;

export type Trim = 'plain' | 'pearl' | 'gold';
export type ShaftKind = 'maple' | 'carbon' | 'stained';
export type JointKind = 'steel' | 'brass' | 'ivory' | 'black';
export type SleeveKind = 'plain' | 'checker' | 'stack';
export type ColorRole = 'butt' | 'wrap' | 'accent' | 'accent2' | 'shaft' | 'ferrule' | 'tip';
export const COLOR_ROLES: ColorRole[] = ['butt', 'wrap', 'accent', 'accent2', 'shaft', 'ferrule', 'tip'];

export interface CueDesign {
  name: string;
  mat: string;
  /** 'classic' = the four-point inlay (no pattern) */
  pattern: string;
  grip: string;
  shaft: ShaftKind;
  points: 0 | 4 | 6;
  joint: JointKind;
  sleeve: SleeveKind;
  trim: Trim;
  colors: Record<ColorRole, string>;
}
export interface StudioStore {
  v: 1;
  /** design slots owned (3 free, up to 8) */
  slots: number;
  /** forged designs by slot (null = empty) */
  designs: (CueDesign | null)[];
  /** forges done (the first is free) */
  forges: number;
  /** the studio was opened at least once (clears the "New" highlight) */
  seen: boolean;
  /** the slot being edited */
  cur: number;
  /** the unsaved work in progress */
  draft: CueDesign | null;
  /** V21: the guided first build was finished or skipped (optional in older saves) */
  guided?: boolean;
  /** V21: unlocked part count when the studio was last opened (-1 = never counted); drives "new parts" */
  known?: number;
}

// ---------------------------------------------------------------- part catalogs
const list = (k: string): string[] => {
  const v = (CM as unknown as Record<string, unknown>)[k];
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
};
const uniq = (a: string[]): string[] => [...new Set(a)];
/** every butt material the renderer draws (later lists, such as V20_CUE_MATS, join automatically) */
export const MATS = uniq(['maple', 'ash', 'walnut', 'ebony', 'lacquer', 'birch', 'cedar', 'teak', 'metal', 'stone', 'glass', 'burl', 'zebra', 'koa', 'carbon', ...list('V12_CUE_MATS'), ...list('V13_CUE_MATS'), ...list('V17_CUE_MATS'), ...list('V20_CUE_MATS')]);
export const PATTERNS = uniq(['classic', ...list('CUE_PATTERNS').filter((p) => p !== 'plain'), ...list('V20_CUE_PATTERNS')]);
export const GRIPS = uniq(['nylon', 'linen', 'leather', 'wrapless', 'woven', 'rope', 'velvet', 'stacked', ...list('V12_CUE_GRIPS'), ...list('V13_CUE_GRIPS'), ...list('V17_CUE_GRIPS'), ...list('V20_CUE_GRIPS')]);
export const SHAFTS: ShaftKind[] = ['maple', 'carbon', 'stained'];
export const POINTS: (0 | 4 | 6)[] = [0, 4, 6];
export const JOINTS: JointKind[] = ['steel', 'brass', 'ivory', 'black'];
export const SLEEVES: SleeveKind[] = ['plain', 'checker', 'stack'];
export const TRIMS: Trim[] = ['plain', 'pearl', 'gold'];

export type PartKey = 'mat' | 'pattern' | 'grip' | 'points' | 'sleeve' | 'trim' | 'joint' | 'shaft';
export const PART_OPTIONS: Record<PartKey, readonly (string | number)[]> = { mat: MATS, pattern: PATTERNS, grip: GRIPS, points: POINTS, sleeve: SLEEVES, trim: TRIMS, joint: JOINTS, shaft: SHAFTS };

/** free from the start */
const FREE: Record<PartKey, readonly (string | number)[]> = {
  mat: ['maple', 'ash', 'walnut', 'ebony', 'lacquer'],
  pattern: ['classic', 'bands', 'rings', 'stripe', 'dots', 'chevron'],
  grip: ['nylon', 'linen', 'leather', 'wrapless'],
  points: [0, 4],
  sleeve: ['plain'],
  trim: ['plain', 'pearl'],
  joint: ['steel', 'brass', 'black'],
  shaft: ['maple'],
};
/** studio-exclusive parts: a level or a Ranked rank (read from the save, never granted here) */
export interface Gate {
  level?: number;
  rank?: string;
}
const EXCLUSIVE: Partial<Record<PartKey, Record<string, Gate>>> = { trim: { gold: { rank: 'shark' } } };
/** a part no catalog cue uses yet (a brand-new list) opens at this level instead */
export const FALLBACK_LEVEL = 6;

const NAMES: Record<string, string> = {
  metal: 'Alloy', stone: 'Marble', glass: 'Glass', lacquer: 'Lacquer', classic: 'Four-point', wrapless: 'No wrap', stacked: 'Stacked leather', stack: 'Leather stack',
  checker: 'Checker', plain: 'Plain', pearl: 'Pearl', gold: 'Gold leaf', steel: 'Steel', brass: 'Brass', ivory: 'Ivory', black: 'Black', maple: 'Maple', carbon: 'Carbon', stained: 'Stained',
};
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
export function partName(k: PartKey, v: string | number): string {
  if (k === 'points') return v === 0 ? 'No points' : `${v} points`;
  if (k === 'sleeve' && v === 'plain') return 'Plain';
  if (k === 'trim' && v === 'plain') return 'House';
  return NAMES[String(v)] ?? cap(String(v));
}

// ---------------------------------------------------------------- palettes
export interface Swatch {
  hex: string;
  name: string;
  metal?: boolean;
  gate?: Gate;
}
const sw = (pairs: string): Swatch[] =>
  pairs.split(',').map((p) => {
    const [hex, name] = p.split(':');
    return { hex, name };
  });
export const METALLICS: Swatch[] = [
  { hex: '#d9dde6', name: 'Silver', metal: true },
  { hex: '#e8c25a', name: 'Gold', metal: true },
  { hex: '#e3a08e', name: 'Rose gold', metal: true, gate: { level: 5 } },
  { hex: '#5d646f', name: 'Gunmetal', metal: true, gate: { level: 9 } },
  { hex: '#eef3ff', name: 'Platinum', metal: true, gate: { rank: 'phantom' } },
];
export const PALETTES: Record<ColorRole, Swatch[]> = {
  butt: sw('#5a3420:Maple brown,#7a4a28:Chestnut,#3a2214:Walnut,#14121c:Ebony,#2a0d12:Oxblood,#7a1f2b:Cherry,#4f3b72:Plum,#1c1430:Midnight,#137d73:Teal,#0d1f33:Navy,#1f4f8a:Cobalt,#2f5a2a:Forest,#c2457a:Magenta,#c2662a:Copper,#e8d8b8:Bone,#f2f0ea:Ivory'),
  wrap: sw('#2a1810:Espresso,#171127:Ink,#0c0818:Black,#2d2a3a:Graphite,#2e214b:Plum,#0b2e2b:Deep teal,#081220:Navy,#120406:Oxblood,#2b1d05:Umber,#3a3f4a:Slate,#5a1a24:Wine,#173a1f:Moss,#8a2f52:Berry,#6a5640:Tan,#c9c3d6:Pewter,#e9e2d0:Linen'),
  accent: sw('#c48a4a:Amber,#ffc45f:Sun,#ffd76a:Gold,#ff5a2a:Ember,#ff6b6b:Coral,#ff8ac2:Pink,#b68cff:Violet,#9fd0ff:Ice,#49e4d2:Turquoise,#5fd16b:Lime,#2a7de1:Blue,#fff1b8:Cream,#ffffff:White,#14121c:Ebony,#7a1f2b:Ruby,#0d7a5f:Jade'),
  accent2: sw('#ffc45f:Sun,#fff1b8:Cream,#ffffff:White,#49e4d2:Turquoise,#ff8ac2:Pink,#b68cff:Violet,#9fd0ff:Ice,#ff5a2a:Ember,#5fd16b:Lime,#2a7de1:Blue,#c48a4a:Amber,#14121c:Ebony,#7a1f2b:Ruby,#0d7a5f:Jade,#c9c3d6:Pewter,#e3b98a:Sand'),
  shaft: sw('#e9c98f:Natural,#f4e4bc:Pale maple,#f0d9a8:Honey,#e8d3a8:Birch,#d9b47a:Golden,#b98a52:Amber stain,#8a5a32:Walnut stain,#5a3420:Dark stain,#2a1810:Ebonised,#1c1430:Midnight,#0d1f33:Navy stain,#3a2a5c:Plum stain,#137d73:Teal stain,#7a1f2b:Cherry stain'),
  ferrule: sw('#f4efe4:Ivory,#ffffff:White,#f4e4bc:Bone,#e8d8b8:Parchment,#14121c:Black,#2d2a3a:Graphite,#c9c3d6:Pewter,#9fd0ff:Ice,#49e4d2:Turquoise,#ff8ac2:Pink,#ffc45f:Sun,#7a1f2b:Ruby'),
  tip: sw('#3f78c8:Chalk blue,#2a5fa8:Navy chalk,#49e4d2:Teal chalk,#5fd16b:Green chalk,#ff8ac2:Pink chalk,#b68cff:Violet chalk,#ff5a2a:Red chalk,#ffc45f:Gold chalk,#8a5a32:Tan leather,#5a3420:Brown leather,#2a1810:Dark leather,#14121c:Black'),
};
export const ROLE_NAMES: Record<ColorRole, string> = { butt: 'Butt', wrap: 'Wrap', accent: 'Inlay', accent2: 'Inlay 2', shaft: 'Shaft', ferrule: 'Ferrule', tip: 'Tip' };

// ---------------------------------------------------------------- designs
export const HEX = /^#[0-9a-f]{6}$/i;
export function defaultDesign(n = 1): CueDesign {
  return {
    name: `My cue ${n}`,
    mat: 'walnut',
    pattern: 'classic',
    grip: 'linen',
    shaft: 'maple',
    points: 4,
    joint: 'steel',
    sleeve: 'plain',
    trim: 'pearl',
    colors: { butt: '#3a2214', wrap: '#171127', accent: '#ffc45f', accent2: '#fff1b8', shaft: '#e9c98f', ferrule: '#f4efe4', tip: '#3f78c8' },
  };
}
/** a name the UI can show anywhere: no markup characters, no control characters, single spaces, at most 18 chars */
export function cleanName(raw: unknown, fallback: string): string {
  const s = typeof raw === 'string' ? raw : '';
  const out = s
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[<>&"'`\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX)
    .trim();
  return out || fallback;
}
const pick = <T>(v: unknown, opts: readonly T[], d: T): T => (opts.includes(v as T) ? (v as T) : d);
/** repair one design: every field from its allowed list, colours as #rrggbb, name sanitised (null when not an object) */
export function repairDesign(raw: unknown, n = 1): CueDesign | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const d = defaultDesign(n);
  const c = (o.colors && typeof o.colors === 'object' ? o.colors : {}) as Record<string, unknown>;
  const colors = { ...d.colors };
  for (const r of COLOR_ROLES) if (typeof c[r] === 'string' && HEX.test(c[r] as string)) colors[r] = (c[r] as string).toLowerCase();
  return {
    name: cleanName(o.name, d.name),
    mat: pick(o.mat, MATS, d.mat),
    pattern: pick(o.pattern, PATTERNS, d.pattern),
    grip: pick(o.grip, GRIPS, d.grip),
    shaft: pick(o.shaft, SHAFTS, d.shaft),
    points: pick(o.points, POINTS, d.points),
    joint: pick(o.joint, JOINTS, d.joint),
    sleeve: pick(o.sleeve, SLEEVES, d.sleeve),
    trim: pick(o.trim, TRIMS, d.trim),
    colors,
  };
}
export function newStore(): StudioStore {
  return { v: 1, slots: FREE_SLOTS, designs: [null, null, null], forges: 0, seen: false, cur: 0, draft: null, guided: false, known: -1 };
}
/** repair the stored studio (anything malformed falls back; never throws) */
export function readStore(raw: unknown): StudioStore {
  const s = newStore();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return s;
  const o = raw as Record<string, unknown>;
  const n = Number(o.slots);
  s.slots = Number.isFinite(n) ? Math.max(FREE_SLOTS, Math.min(MAX_SLOTS, Math.floor(n))) : FREE_SLOTS;
  const ds = Array.isArray(o.designs) ? o.designs : [];
  s.designs = Array.from({ length: s.slots }, (_, i) => repairDesign(ds[i], i + 1));
  const f = Number(o.forges);
  s.forges = Number.isFinite(f) ? Math.max(0, Math.min(1e6, Math.floor(f))) : 0;
  if (s.forges === 0 && s.designs.some(Boolean)) s.forges = 1;
  s.seen = o.seen === true;
  const c = Number(o.cur);
  s.cur = Number.isFinite(c) ? Math.max(0, Math.min(s.slots - 1, Math.floor(c))) : 0;
  s.draft = repairDesign(o.draft, s.cur + 1);
  // V21 fields (absent in V20 saves): a player who already forged never gets the guided build pushed at them
  s.guided = o.guided === true || s.forges > 0;
  const k = Number(o.known);
  s.known = Number.isFinite(k) && k >= 0 ? Math.min(1e4, Math.floor(k)) : -1;
  return s;
}

// ---------------------------------------------------------------- synthetic items
export const customId = (slot: number): string => `cs-${slot + 1}`;
export const isCustomId = (id: string | null | undefined): boolean => typeof id === 'string' && /^cs-[1-8]$/.test(id);
export const slotOfId = (id: string): number => Number(id.slice(3)) - 1;
const TIER_OF_TRIM: Record<Trim, CueTier> = { plain: 'basic', pearl: 'premium', gold: 'legendary' };
/** the catalog item a forged design plays as (cueTier reads `earn`: a gold trim is legendary, pearl premium, house basic) */
export function designItem(d: CueDesign, slot: number): Item {
  const it: Item = {
    id: customId(slot),
    name: d.name,
    slot: 'cue',
    price: -1,
    venue: 'neighborhood',
    desc: 'Your own design, forged in the Cue Studio.',
    colors: { ...d.colors },
    mat: d.mat,
    grip: d.grip,
    shaft: d.shaft,
    points: d.points,
    joint: d.joint,
    sleeve: d.sleeve,
  };
  if (d.pattern !== 'classic') it.pattern = d.pattern;
  if (d.trim !== 'plain') it.earn = { kind: d.trim === 'gold' ? 'cup' : 'v11', id: 'cue-studio', text: 'Forged in the Cue Studio' };
  return it;
}
export const trimTier = (t: Trim): CueTier => TIER_OF_TRIM[t];
/** the fields a match look needs to draw a custom cue exactly (the scene otherwise matches looks against ITEMS) */
type LookExtra = { tier: CueTier; mat?: string; grip?: string; shaftKind?: ShaftKind; points?: number; joint?: JointKind; sleeve?: SleeveKind };
const lookMemo = new WeakMap<Item, LookExtra>();
export function customLook(it: Item | undefined): LookExtra | null {
  if (!it) return null;
  let l = lookMemo.get(it);
  if (!l) {
    const b = cueBuildOf(it);
    l = { tier: cueTier(it), mat: b.mat, grip: b.grip, shaftKind: b.shaft, points: b.points ?? 0, joint: b.joint, sleeve: b.sleeve };
    lookMemo.set(it, l);
  }
  return l;
}
let lastSync = '';
/** publish the forged designs of a stored studio to item() (cheap when nothing changed) */
export function syncStudioItems(raw: unknown): void {
  const st = readStore(raw);
  const key = JSON.stringify(st.designs);
  if (key === lastSync) return;
  lastSync = key;
  setCustomItems(st.designs.flatMap((d, i) => (d ? [designItem(d, i)] : [])));
}

// ---------------------------------------------------------------- unlocks
export interface UnlockCtx {
  level: number;
  /** index in RANKS of the best rank held (-1 = none) */
  rank: number;
  /** part values owned through catalog cues */
  have: Record<PartKey, Set<string>>;
}
const key = (v: string | number): string => String(v);
/** the build a catalog cue actually renders with (tier defaults filled in) */
export function effectiveBuild(it: Item): Record<PartKey, string> {
  const t = cueTier(it);
  const b = cueBuildOf(it);
  const T = t === 'basic' ? 0 : t === 'standard' ? 1 : t === 'premium' ? 2 : 3;
  return {
    mat: b.mat ?? (T >= 3 ? 'ebony' : T === 2 ? 'walnut' : 'maple'),
    grip: b.grip ?? (T === 0 ? 'nylon' : T >= 3 ? 'leather' : 'linen'),
    pattern: it.pattern && it.pattern !== 'plain' ? it.pattern : 'classic',
    shaft: b.shaft ?? 'maple',
    points: key(b.points ?? 0),
    joint: b.joint ?? 'steel',
    sleeve: b.sleeve ?? 'plain',
    trim: T >= 3 ? 'gold' : T === 2 ? 'pearl' : 'plain',
  };
}
const PARTS: PartKey[] = ['mat', 'pattern', 'grip', 'points', 'sleeve', 'trim', 'joint', 'shaft'];
let usedMemo: Record<PartKey, Map<string, Item[]>> | null = null;
/** for each part value, the catalog cues that use it */
function usedBy(): Record<PartKey, Map<string, Item[]>> {
  if (usedMemo) return usedMemo;
  const m = Object.fromEntries(PARTS.map((p) => [p, new Map<string, Item[]>()])) as Record<PartKey, Map<string, Item[]>>;
  for (const it of ITEMS) {
    if (it.slot !== 'cue') continue;
    const b = effectiveBuild(it);
    for (const p of PARTS) {
      const arr = m[p].get(b[p]) ?? [];
      arr.push(it);
      m[p].set(b[p], arr);
    }
  }
  usedMemo = m;
  return m;
}
export function rankIndex(s: SaveData): number {
  let best = -1;
  for (const id of s.ranked?.tiers ?? []) {
    const i = RANKS.findIndex((r) => r.id === (LEGACY_RANK[id] ?? id));
    if (i > best) best = i;
  }
  return best;
}
export function levelOfXp(xp: number): number {
  let lv = 1;
  for (let i = 0; i < LEVELS.length; i++) if (xp >= LEVELS[i]) lv = i + 1;
  return lv;
}
export function unlockCtx(s: SaveData): UnlockCtx {
  const have = Object.fromEntries(PARTS.map((p) => [p, new Set<string>()])) as Record<PartKey, Set<string>>;
  for (const id of s.owned) {
    if (isCustomId(id)) continue;
    const it = item(id);
    if (!it || it.slot !== 'cue') continue;
    const b = effectiveBuild(it);
    for (const p of PARTS) have[p].add(b[p]);
  }
  return { level: levelOfXp(s.xp), rank: rankIndex(s), have };
}
const gateOpen = (g: Gate, c: UnlockCtx): boolean => (g.level === undefined || c.level >= g.level) && (g.rank === undefined || c.rank >= RANKS.findIndex((r) => r.id === g.rank));
export function gateText(g: Gate): string {
  const parts: string[] = [];
  if (g.level !== undefined) parts.push(`Reach level ${g.level}`);
  if (g.rank !== undefined) parts.push(`Reach ${RANKS.find((r) => r.id === g.rank)?.name ?? g.rank} in Ranked`);
  return parts.join(' and ');
}
export interface PartLock {
  open: boolean;
  /** how it unlocks (empty when open) */
  how: string;
  /** a catalog cue that would unlock it (cheapest priced one, else an earned one) */
  via?: Item;
  exclusive?: boolean;
}
export function partLock(c: UnlockCtx, k: PartKey, v: string | number): PartLock {
  const ex = EXCLUSIVE[k]?.[key(v)];
  if (ex) return { open: gateOpen(ex, c), how: `Studio exclusive: ${gateText(ex)}`, exclusive: true };
  if (FREE[k].includes(v)) return { open: true, how: '' };
  if (c.have[k].has(key(v))) return { open: true, how: '' };
  const users = usedBy()[k].get(key(v)) ?? [];
  if (!users.length) {
    const g = { level: FALLBACK_LEVEL };
    return { open: gateOpen(g, c), how: gateText(g) };
  }
  const priced = users.filter((u) => u.price > 0).sort((a, b) => a.price - b.price);
  const via = priced[0] ?? users[0];
  return { open: false, how: `Own a cue with ${partName(k, v).toLowerCase()}`, via };
}
export function swatchLock(c: UnlockCtx, s: Swatch): PartLock {
  return s.gate ? { open: gateOpen(s.gate, c), how: `Studio exclusive: ${gateText(s.gate)}`, exclusive: true } : { open: true, how: '' };
}
/** every locked part a design uses (a forge needs them all open) */
export function lockedParts(c: UnlockCtx, d: CueDesign): string[] {
  const out: string[] = [];
  for (const p of PARTS) if (!partLock(c, p, d[p]).open) out.push(partName(p, d[p]));
  for (const r of COLOR_ROLES) {
    const m = METALLICS.find((x) => x.hex === d.colors[r]);
    if (m && !swatchLock(c, m).open) out.push(m.name);
  }
  return [...new Set(out)];
}

// ---------------------------------------------------------------- prices
export const FORGE_BASE = 100;
/** a collected (non-free) material, inlay or wrap */
export const PART_COST = 50;
const EXTRA: Partial<Record<PartKey, Record<string, number>>> = {
  points: { '6': 25 },
  sleeve: { checker: 40, stack: 40 },
  shaft: { carbon: 60, stained: 30 },
  joint: { ivory: 30 },
  trim: { pearl: 30, gold: 150 },
};
export const METAL_COST = 15;
export const RARE_METAL_COST = 40;
export const FORGE_MAX = 750;
export interface PriceLine {
  label: string;
  coins: number;
}
/** what forging this design costs, line by line (the first forge is free: see forgePrice) */
export function forgeLines(d: CueDesign): PriceLine[] {
  const lines: PriceLine[] = [{ label: 'Workshop time', coins: FORGE_BASE }];
  for (const p of ['mat', 'pattern', 'grip'] as const) if (!FREE[p].includes(d[p])) lines.push({ label: partName(p, d[p]), coins: PART_COST });
  for (const p of ['points', 'sleeve', 'shaft', 'joint', 'trim'] as const) {
    const c = EXTRA[p]?.[key(d[p])];
    if (c) lines.push({ label: partName(p, d[p]), coins: c });
  }
  const metals = new Set<string>();
  for (const r of COLOR_ROLES) {
    const m = METALLICS.find((x) => x.hex === d.colors[r]);
    if (m && !metals.has(m.name)) {
      metals.add(m.name);
      lines.push({ label: m.name, coins: m.gate ? RARE_METAL_COST : METAL_COST });
    }
  }
  return lines;
}
export function forgePrice(store: StudioStore, d: CueDesign): number {
  if (store.forges === 0) return 0;
  const sum = forgeLines(d).reduce((a, l) => a + l.coins, 0);
  return Math.min(FORGE_MAX, Math.round(sum / 5) * 5);
}
export function slotPrice(store: StudioStore): number | null {
  return store.slots >= MAX_SLOTS ? null : SLOT_PRICES[store.slots - FREE_SLOTS];
}

// ---------------------------------------------------------------- actions (in place on the given save)
export const storeOf = (s: SaveData): StudioStore => readStore(s.ext[STUDIO_KEY]);
export function writeStore(s: SaveData, st: StudioStore): void {
  s.ext[STUDIO_KEY] = JSON.parse(JSON.stringify(st));
  syncStudioItems(s.ext[STUDIO_KEY]);
}
export type ForgeResult = { ok: true; price: number; id: string } | { ok: false; reason: 'coins' | 'locked' | 'slot'; need?: number; parts?: string[] };
/** forge `d` into `slot`: pay, store, own and publish it as `cs-<slot>` */
export function forgeDesign(s: SaveData, slot: number, d0: CueDesign): ForgeResult {
  const st = storeOf(s);
  if (slot < 0 || slot >= st.slots) return { ok: false, reason: 'slot' };
  const d = repairDesign(d0, slot + 1)!;
  const locked = lockedParts(unlockCtx(s), d);
  if (locked.length) return { ok: false, reason: 'locked', parts: locked };
  const price = forgePrice(st, d);
  if (s.coins < price) return { ok: false, reason: 'coins', need: price - s.coins };
  s.coins -= price;
  st.designs[slot] = d;
  st.forges += 1;
  st.cur = slot;
  st.draft = { ...d, colors: { ...d.colors } };
  writeStore(s, st);
  const id = customId(slot);
  if (!s.owned.includes(id)) s.owned.push(id);
  return { ok: true, price, id };
}
export function buySlot(s: SaveData): { ok: boolean; price: number } {
  const st = storeOf(s);
  const price = slotPrice(st);
  if (price === null || s.coins < price) return { ok: false, price: price ?? 0 };
  s.coins -= price;
  st.slots += 1;
  st.designs.push(null);
  writeStore(s, st);
  return { ok: true, price };
}
/** equip a forged design (false when the slot is empty) */
export function equipDesign(s: SaveData, slot: number): boolean {
  const id = customId(slot);
  syncStudioItems(s.ext[STUDIO_KEY]);
  if (!storeOf(s).designs[slot] || !item(id)) return false;
  if (!s.owned.includes(id)) s.owned.push(id);
  s.equipped.cue = id;
  return true;
}

// ---------------------------------------------------------------- inspiration
const THEMES: [string, string, string, string][] = [
  ['#14121c', '#2d2a3a', '#ffd76a', '#fff1b8'],
  ['#0d1f33', '#081220', '#9fd0ff', '#ffffff'],
  ['#2a0d12', '#120406', '#ff5a2a', '#ffc45f'],
  ['#137d73', '#0b2e2b', '#ffc45f', '#fff1b8'],
  ['#4f3b72', '#171127', '#49e4d2', '#ff8ac2'],
  ['#5a3420', '#2a1810', '#c48a4a', '#e3b98a'],
  ['#f2f0ea', '#14121c', '#14121c', '#7a1f2b'],
  ['#7a1f2b', '#120406', '#ffd76a', '#ffffff'],
  ['#1c1430', '#0c0818', '#b68cff', '#49e4d2'],
  ['#2f5a2a', '#173a1f', '#e8c25a', '#fff1b8'],
  ['#c2457a', '#2e214b', '#ffc45f', '#fff1b8'],
  ['#1f4f8a', '#081220', '#ffffff', '#ff6b6b'],
];
const ADJ = ['Midnight', 'Velvet', 'Neon', 'Copper', 'Silent', 'Golden', 'Harbor', 'Crimson', 'Lucky', 'Iron', 'Royal', 'Smoke', 'Dusk', 'Ivory', 'Electric', 'Wild'];
const NOUN = ['Viper', 'Comet', 'Hustle', 'Crown', 'Rail', 'Shark', 'Break', 'Ghost', 'Spark', 'Echo', 'Fox', 'Bishop', 'Siren', 'Ace', 'Tide', 'Rogue'];
export function suggestName(rnd: () => number = Math.random): string {
  return cleanName(`${ADJ[Math.floor(rnd() * ADJ.length)]} ${NOUN[Math.floor(rnd() * NOUN.length)]}`, 'My cue');
}
/** a random, good-looking design from unlocked parts only */
export function inspire(c: UnlockCtx, rnd: () => number = Math.random, name?: string): CueDesign {
  const one = <T extends string | number>(k: PartKey, opts: readonly T[]): T => {
    const open = opts.filter((v) => partLock(c, k, v).open);
    return open[Math.floor(rnd() * open.length)] ?? opts[0];
  };
  const th = THEMES[Math.floor(rnd() * THEMES.length)];
  const shaft = rnd() < 0.8 ? 'maple' : one('shaft', SHAFTS);
  const d: CueDesign = {
    name: name ?? suggestName(rnd),
    mat: one('mat', MATS),
    pattern: one('pattern', PATTERNS),
    grip: one('grip', GRIPS),
    shaft,
    points: one('points', POINTS),
    joint: one('joint', JOINTS),
    sleeve: rnd() < 0.6 ? 'plain' : one('sleeve', SLEEVES),
    trim: one('trim', TRIMS),
    colors: { butt: th[0], wrap: th[1], accent: th[2], accent2: th[3], shaft: shaft === 'stained' ? '#5a3420' : '#e9c98f', ferrule: '#f4efe4', tip: '#3f78c8' },
  };
  return d;
}

// ---------------------------------------------------------------- V21: presets, colour schemes, slot actions
export interface Preset {
  id: string;
  name: string;
  tag: string;
  d: Omit<CueDesign, 'name'>;
}
const C = (butt: string, wrap: string, accent: string, accent2: string, shaft: string, ferrule: string, tip: string): Record<ColorRole, string> => ({ butt, wrap, accent, accent2, shaft, ferrule, tip });
/** style starting points: most use only free parts; Royal and Stealth each carry one collected part (the lock flow) */
export const PRESETS: Preset[] = [
  { id: 'classic', name: 'Classic', tag: 'Walnut, pearl points', d: { mat: 'walnut', pattern: 'classic', grip: 'linen', shaft: 'maple', points: 4, joint: 'steel', sleeve: 'plain', trim: 'pearl', colors: C('#3a2214', '#171127', '#ffc45f', '#fff1b8', '#e9c98f', '#f4efe4', '#3f78c8') } },
  { id: 'neon', name: 'Neon', tag: 'Night-club glow', d: { mat: 'ebony', pattern: 'chevron', grip: 'nylon', shaft: 'maple', points: 4, joint: 'black', sleeve: 'plain', trim: 'pearl', colors: C('#1c1430', '#0c0818', '#49e4d2', '#ff8ac2', '#e9c98f', '#ffffff', '#b68cff') } },
  { id: 'royal', name: 'Royal', tag: 'Plum and gold crowns', d: { mat: 'ebony', pattern: 'crown', grip: 'leather', shaft: 'maple', points: 4, joint: 'brass', sleeve: 'plain', trim: 'pearl', colors: C('#4f3b72', '#171127', '#ffd76a', '#fff1b8', '#e9c98f', '#f4efe4', '#b68cff') } },
  { id: 'stealth', name: 'Stealth', tag: 'Black on black, carbon', d: { mat: 'ebony', pattern: 'stripe', grip: 'nylon', shaft: 'carbon', points: 0, joint: 'black', sleeve: 'plain', trim: 'plain', colors: C('#14121c', '#0c0818', '#ffffff', '#c9c3d6', '#e9c98f', '#2d2a3a', '#14121c') } },
  { id: 'ember', name: 'Ember', tag: 'Oxblood and fire', d: { mat: 'lacquer', pattern: 'chevron', grip: 'leather', shaft: 'maple', points: 4, joint: 'black', sleeve: 'plain', trim: 'pearl', colors: C('#2a0d12', '#120406', '#ff5a2a', '#ffc45f', '#e9c98f', '#14121c', '#ff5a2a') } },
  { id: 'ocean', name: 'Ocean', tag: 'Cobalt and ice bands', d: { mat: 'ash', pattern: 'bands', grip: 'linen', shaft: 'maple', points: 4, joint: 'steel', sleeve: 'plain', trim: 'pearl', colors: C('#1f4f8a', '#081220', '#9fd0ff', '#ffffff', '#e9c98f', '#ffffff', '#49e4d2') } },
  { id: 'tuxedo', name: 'Tuxedo', tag: 'Ivory with ebony rings', d: { mat: 'maple', pattern: 'rings', grip: 'leather', shaft: 'maple', points: 4, joint: 'black', sleeve: 'plain', trim: 'pearl', colors: C('#f2f0ea', '#0c0818', '#14121c', '#7a1f2b', '#f4e4bc', '#14121c', '#2a5fa8') } },
  { id: 'garden', name: 'Garden', tag: 'Forest green, brass', d: { mat: 'walnut', pattern: 'dots', grip: 'linen', shaft: 'maple', points: 0, joint: 'brass', sleeve: 'plain', trim: 'pearl', colors: C('#2f5a2a', '#173a1f', '#ffd76a', '#fff1b8', '#e9c98f', '#f4efe4', '#5fd16b') } },
  { id: 'sunset', name: 'Sunset', tag: 'Magenta, sun and teal', d: { mat: 'ash', pattern: 'stripe', grip: 'nylon', shaft: 'maple', points: 4, joint: 'steel', sleeve: 'plain', trim: 'pearl', colors: C('#c2457a', '#2e214b', '#ffc45f', '#49e4d2', '#f0d9a8', '#ffffff', '#ff8ac2') } },
];
export const presetOf = (id: string): Preset | undefined => PRESETS.find((p) => p.id === id);
/** a preset applied over a design (the name is kept) */
export function applyPreset(d: CueDesign, p: Preset): CueDesign {
  return { ...p.d, colors: { ...p.d.colors }, name: d.name };
}
export interface Scheme {
  id: string;
  name: string;
  c: Record<ColorRole, string>;
}
/** "Palettes": harmonised colour schemes that set every colour role at once (all from the role swatch lists) */
export const SCHEMES: Scheme[] = [
  { id: 'tournament', name: 'Tournament', c: C('#3a2214', '#171127', '#ffc45f', '#fff1b8', '#e9c98f', '#f4efe4', '#3f78c8') },
  { id: 'midnight', name: 'Midnight gold', c: C('#1c1430', '#0c0818', '#ffd76a', '#fff1b8', '#e9c98f', '#14121c', '#ffc45f') },
  { id: 'neon', name: 'Neon night', c: C('#1c1430', '#171127', '#49e4d2', '#ff8ac2', '#e9c98f', '#ffffff', '#b68cff') },
  { id: 'crimson', name: 'Crimson', c: C('#7a1f2b', '#120406', '#ffd76a', '#ffffff', '#e9c98f', '#f4efe4', '#ff5a2a') },
  { id: 'arctic', name: 'Arctic', c: C('#0d1f33', '#081220', '#9fd0ff', '#ffffff', '#f4e4bc', '#ffffff', '#2a5fa8') },
  { id: 'emerald', name: 'Emerald', c: C('#2f5a2a', '#173a1f', '#ffd76a', '#fff1b8', '#f0d9a8', '#f4e4bc', '#5fd16b') },
  { id: 'sunset', name: 'Sunset', c: C('#c2457a', '#2e214b', '#ffc45f', '#49e4d2', '#f0d9a8', '#ffffff', '#ff8ac2') },
  { id: 'tuxedo', name: 'Tuxedo', c: C('#f2f0ea', '#0c0818', '#14121c', '#7a1f2b', '#f4e4bc', '#14121c', '#14121c') },
  { id: 'velvet', name: 'Velvet', c: C('#4f3b72', '#2e214b', '#b68cff', '#fff1b8', '#e9c98f', '#f4efe4', '#b68cff') },
  { id: 'copper', name: 'Copper', c: C('#c2662a', '#2a1810', '#fff1b8', '#14121c', '#d9b47a', '#f4efe4', '#8a5a32') },
];
export function applyScheme(d: CueDesign, sc: Scheme): CueDesign {
  return { ...d, colors: { ...sc.c } };
}
/** every part value and swatch that is open now (the studio compares it with store.known for "new parts") */
export function unlockedCount(c: UnlockCtx): number {
  let n = 0;
  for (const p of PARTS) for (const v of PART_OPTIONS[p]) if (partLock(c, p, v).open) n++;
  for (const m of METALLICS) if (swatchLock(c, m).open) n++;
  return n;
}
/** parts opened since the studio was last visited (0 when it was never counted) */
export function newParts(s: SaveData): number {
  const st = storeOf(s);
  if (st.known === undefined || st.known < 0) return 0;
  return Math.max(0, unlockedCount(unlockCtx(s)) - st.known);
}
/** clear a design slot: the design, its owned item and (when equipped) the equipped cue, which falls back to the default */
export function deleteDesign(s: SaveData, slot: number, fallbackCue: string): boolean {
  const st = storeOf(s);
  if (slot < 0 || slot >= st.slots || !st.designs[slot]) return false;
  st.designs[slot] = null;
  if (st.cur === slot) st.draft = null;
  writeStore(s, st);
  const id = customId(slot);
  s.owned = s.owned.filter((x) => x !== id);
  if (s.equipped.cue === id) s.equipped.cue = fallbackCue;
  return true;
}
/** copy a forged design into the first empty slot as an unforged draft ("<name> II"); -1 when no slot is free */
export function duplicateDesign(s: SaveData, from: number): number {
  const st = storeOf(s);
  const d = st.designs[from];
  const to = st.designs.findIndex((x) => !x);
  if (!d || to < 0) return -1;
  st.cur = to;
  st.draft = { ...d, colors: { ...d.colors }, name: cleanName(`${d.name.slice(0, NAME_MAX - 3)} II`, `My cue ${to + 1}`) };
  writeStore(s, st);
  return to;
}
// ---------------------------------------------------------------- V21: the turntable roll
/** fraction of the roll period [0, 1): 0 at the hero angle; the drawn face spans half a turn */
export function rollFrac(roll: number, hero: number): number {
  const f = (roll - hero) / Math.PI;
  return f - Math.floor(f);
}
/** the nearest hero angle (snap target) */
export function heroSnap(roll: number, hero: number): number {
  return hero + Math.round((roll - hero) / Math.PI) * Math.PI;
}
/**
 * The shear that scrolls the butt's surface by `frac` of its circumference on a tapered butt whose half thickness is
 * a + b * x: y' = y + 2 * frac * (a + b * x). Two copies (frac and frac - 1) tile the face with no seam at any x.
 */
export function rollMatrix(frac: number, a: number, b: number): [number, number, number, number, number, number] {
  return [1, 2 * frac * b, 0, 1, 0, 2 * frac * a];
}
