/** V11 "After Hours" progression: save namespace, one-operation payouts, unlock chain, purchase gates. */
import type { SaveData } from './save';
import type { SavedShot } from './savedShots';
import { LEAVE_LAYOUTS, BOARD_CARDS, ENCOUNTERS, type Medal } from './chapters-v11';
import { item } from './data';
import { clone, grantEarned, settleLevels, venuesOpenedBetween, type LevelUp } from './economy';

export type { Medal };
export interface V11State {
  lines: Record<string, { best: Medal; tries: number }>;
  board: Record<string, [Medal, Medal, Medal]>;
  wins: string[];
  claims: string[];
  shots: SavedShot[];
  shotSeq: number;
  seen?: string[];
}
export interface V11Reward {
  coins: number;
  xp: number;
  items: string[];
  claimed: string[];
  /** level-ups and venues this payout caused (level coins are paid on top of `coins`) */
  levelUp?: LevelUp | null;
  venues?: string[];
}
const BRONZE = { coins: 15, xp: 10 };
/** item id -> purchase gate ('earned' items can never be bought) */
const GATE: Record<string, string> = {
  'v11-cue-needle-drop': 'earned',
  'v11-felt-blue-hour': 'earned',
  'v11-frame-house-lights': 'earned',
  'v11-emblem-last-call': 'earned',
  'v11-chalk-pocket-mint': 'open',
  'v11-cue-corner-tape': 'open',
  'v11-trim-vinyl-edge': 'board',
  'v11-balls-midnight-ivory': 'final',
};
const FINAL = 'v11-velvet-final-side';
const MAX_SHOTS = 4;
const MAX_SHOT_JSON = 2400;

export function newV11(): V11State {
  return { lines: {}, board: {}, wins: [], claims: [], shots: [], shotSeq: 0, seen: [] };
}

/** Gameplay registers its own clip validator (savedShots.ts); until then a structural check applies */
const vh: { shot?: (x: unknown) => boolean; mid?: () => void } = {};
export const v11Hooks = vh;
export const setShotValidator = (fn: (x: unknown) => boolean): void => void (vh.shot = fn);

const medal = (v: unknown): Medal => (typeof v === 'number' && Number.isFinite(v) ? (Math.max(0, Math.min(3, Math.round(v))) as Medal) : 0);
const known = (list: { id: string }[], id: string) => /^[a-z0-9-]{1,48}$/.test(id) && (!list.length || list.some((x) => x.id === id));
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const uniq = (v: unknown, ok: (x: string) => boolean, max: number): string[] => [...new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && ok(x)) : [])].slice(0, max);
const claimOk = (k: string) => k === 'ah:open' || /^(ll:[a-z0-9-]{1,48}:[bs]|bd:[a-z0-9-]{1,48}|vw:[a-z0-9-]{1,48})$/.test(k);

function shotOk(x: unknown): boolean {
  try {
    const o = rec(x);
    if (typeof o.id !== 'number' || !Number.isInteger(o.id) || o.id < 1 || JSON.stringify(x).length > MAX_SHOT_JSON) return false;
    return vh.shot ? !!vh.shot(x) : true;
  } catch {
    return false;
  }
}

/** never throws: any garbage becomes a valid (possibly empty) namespace */
export function repairV11(v: unknown): V11State {
  const r = newV11();
  try {
    const o = rec(v);
    for (const [k, x] of Object.entries(rec(o.lines)).slice(0, 12)) if (known(LEAVE_LAYOUTS, k)) r.lines[k] = { best: medal(rec(x).best), tries: Math.max(0, Math.min(999, Math.round(Number(rec(x).tries) || 0))) };
    for (const [k, x] of Object.entries(rec(o.board)).slice(0, 8))
      if (known(BOARD_CARDS, k) && Array.isArray(x)) r.board[k] = [medal(x[0]), medal(x[1]), medal(x[2])];
    r.wins = uniq(o.wins, (x) => known(ENCOUNTERS, x), 6);
    r.claims = uniq(o.claims, claimOk, 48);
    r.seen = uniq(o.seen, (x) => /^[a-z0-9-]{1,24}$/.test(x), 24);
    if (Array.isArray(o.shots)) {
      let last = 0;
      for (const sh of o.shots) {
        // ids stay strictly increasing and unique: a repeat or out-of-order clip is dropped
        if (r.shots.length < MAX_SHOTS && shotOk(sh) && (sh as SavedShot & { id: number }).id > last) {
          r.shots.push(sh as SavedShot);
          last = (sh as SavedShot & { id: number }).id;
        }
      }
    }
    const top = r.shots.reduce((a, sh) => Math.max(a, (sh as SavedShot & { id: number }).id), 0);
    r.shotSeq = Math.max(top, Math.min(1e9, Math.round(Number(o.shotSeq) || 0)));
  } catch {
    return newV11();
  }
  return r;
}

// ---------------------------------------------------------------- unlocks and gates
const st = (s: SaveData): V11State => s.v11 ?? newV11();
/** After Hours opens with tutorial completion, a finished rack, any XP or a cleared drill (same convention as rankedUnlocked, widened for established saves) */
export function leaveUnlocked(s: SaveData): boolean {
  return s.onboarding.tutorial !== 'pending' || s.stats.racks >= 1 || s.xp > 0 || Object.values(s.lessons).some((l) => l.cleared) || st(s).claims.includes('ah:open');
}
/** distinct layouts cleared at Bronze or better, from standalone lines or board slots */
function bronzeCount(s: SaveData): number {
  const v = st(s);
  const ids = new Set(Object.keys(v.lines).filter((k) => v.lines[k].best >= 1));
  for (const c of BOARD_CARDS) c.layouts.forEach((l, i) => (v.board[c.id]?.[i] ?? 0) >= 1 && ids.add(l));
  return ids.size;
}
export function encounterUnlocked(s: SaveData, id: string): boolean {
  const e = ENCOUNTERS.find((x) => x.id === id);
  if (!e || !leaveUnlocked(s)) return false;
  return e.unlock === 'two-bronze' ? bronzeCount(s) >= 2 : st(s).wins.includes(e.unlock);
}
export function cardProgress(s: SaveData, cardId: string): { slots: [Medal, Medal, Medal]; cleared: number; done: boolean; gold: boolean } {
  const slots = st(s).board[cardId] ?? [0, 0, 0];
  const cleared = slots.filter((m) => m >= 1).length;
  return { slots, cleared, done: cleared === 3 || st(s).claims.includes('bd:' + cardId), gold: slots.every((m) => m === 3) };
}
export const cardGold = (s: SaveData, cardId: string): boolean => cardProgress(s, cardId).gold;
export function collection(s: SaveData): { owned: number; total: number; ids: string[] } {
  const ids = Object.keys(GATE);
  return { owned: ids.filter((i) => s.owned.includes(i)).length, total: ids.length, ids };
}
/** 'open' = After Hours unlocked, 'board' = any card finished, 'final' = won Final Side, 'earned' = never purchasable */
export function v11Gate(s: SaveData, gate: string): boolean {
  const v = st(s);
  return gate === 'open' ? leaveUnlocked(s) : gate === 'board' ? v.claims.some((c) => c.startsWith('bd:')) : gate === 'final' ? v.wins.includes(FINAL) : false;
}
/** purchase check for the shop transaction: a refusal reason, or null when buying is allowed */
export function v11BuyBlock(s: SaveData, itemId: string): string | null {
  const g = GATE[itemId];
  if (!g || v11Gate(s, g)) return null;
  return g === 'earned' ? 'This one is earned in After Hours, not bought.' : g === 'open' ? 'Opens with After Hours.' : g === 'board' ? 'Finish a Midnight Board card first.' : 'Win Final Side first.';
}
export function markOpen(s: SaveData): void {
  const v = st(s);
  if (!v.claims.includes('ah:open')) s.v11 = { ...v, claims: [...v.claims, 'ah:open'] };
}

// ---------------------------------------------------------------- commits
/** run `fn` on a copy and publish it in one assignment: an exception leaves `s` untouched */
function tx<T>(s: SaveData, fn: (c: SaveData, v: V11State, rw: V11Reward) => T): { out: T; reward: V11Reward } {
  const { live, lastResult, ...rest } = s;
  const c = { ...clone(rest), live, lastResult } as SaveData;
  c.v11 = c.v11 ? repairV11(c.v11) : newV11();
  const rw: V11Reward = { coins: 0, xp: 0, items: [], claimed: [] };
  const have = new Set(c.owned);
  const out = fn(c, c.v11, rw);
  if (rw.claimed.length) {
    const xb = s.xp;
    c.coins += rw.coins;
    c.xp += rw.xp;
    grantEarned(c);
    rw.levelUp = settleLevels(c, xb);
    rw.venues = venuesOpenedBetween(xb, c.xp);
    rw.items = c.owned.filter((i) => !have.has(i));
  }
  vh.mid?.();
  Object.assign(s, c);
  return { out, reward: rw };
}
function claim(v: V11State, rw: V11Reward, key: string, coins: number, xp: number, itemId?: string, c?: SaveData): boolean {
  if (v.claims.includes(key)) return false;
  v.claims.push(key);
  rw.claimed.push(key);
  rw.coins += coins;
  rw.xp += xp;
  if (itemId && c && item(itemId) && !c.owned.includes(itemId)) c.owned.push(itemId);
  return true;
}

export interface LeaveCommit { reward: V11Reward; newBest: boolean; firstBronze: boolean; firstSilver: boolean; cardDone: boolean }
/** Record a Leave Line attempt. Standalone (no ctx) updates `lines` and pays Bronze/Silver; a board attempt updates only that slot and the card payout. */
export function commitLeave(s: SaveData, layoutId: string, m: number, ctx: { card?: string; slot?: number } = {}): LeaveCommit {
  const L = LEAVE_LAYOUTS.find((l) => l.id === layoutId);
  const card = ctx.card ? BOARD_CARDS.find((b) => b.id === ctx.card) : undefined;
  const slot = ctx.slot ?? -1;
  const med = medal(m);
  const none = { reward: { coins: 0, xp: 0, items: [], claimed: [] } as V11Reward, newBest: false, firstBronze: false, firstSilver: false, cardDone: false };
  if (!L || !leaveUnlocked(s) || (ctx.card && (!card || ![0, 1, 2].includes(slot) || card.layouts[slot] !== layoutId))) return none;
  const { out, reward } = tx(s, (c, v, rw) => {
    const o = { newBest: false, firstBronze: false, firstSilver: false, cardDone: false };
    if (card) {
      const b = (v.board[card.id] ??= [0, 0, 0]);
      o.newBest = med > b[slot];
      b[slot] = Math.max(b[slot], med) as Medal;
      if (b.every((x) => x >= 1)) o.cardDone = claim(v, rw, 'bd:' + card.id, card.coins, card.xp, card.item, c);
    } else {
      const r = (v.lines[L.id] ??= { best: 0, tries: 0 });
      r.tries = Math.min(999, r.tries + 1);
      o.newBest = med > r.best;
      r.best = Math.max(r.best, med) as Medal;
      if (med >= 1) o.firstBronze = claim(v, rw, `ll:${L.id}:b`, BRONZE.coins, BRONZE.xp);
      if (med >= 2) o.firstSilver = claim(v, rw, `ll:${L.id}:s`, Math.max(0, L.coins - BRONZE.coins), Math.max(0, L.xp - BRONZE.xp));
    }
    return o;
  });
  return { ...out, reward };
}

/** First win of a Velvet encounter pays once (coins, XP, item). Repeats and locked encounters pay nothing. */
export function commitEncounterWin(s: SaveData, id: string): V11Reward {
  const e = ENCOUNTERS.find((x) => x.id === id);
  if (!e || !encounterUnlocked(s, id)) return { coins: 0, xp: 0, items: [], claimed: [] };
  return tx(s, (c, v, rw) => {
    if (!v.wins.includes(id)) v.wins.push(id);
    claim(v, rw, 'vw:' + id, e.coins, e.xp, e.item, c);
  }).reward;
}

// ---------------------------------------------------------------- Saved Shots storage (ids from a persisted sequence)
/** store a clip (replacing `replaceId` when the four slots are full); returns the new id or 0 when refused */
export function addShot(s: SaveData, shot: Omit<SavedShot, 'id'> | SavedShot, replaceId = 0): number {
  const v = (s.v11 = repairV11(s.v11));
  const rest = v.shots.filter((x) => (x as SavedShot & { id: number }).id !== replaceId);
  if (rest.length >= MAX_SHOTS) return 0;
  const clip = { ...shot, id: v.shotSeq + 1 } as SavedShot;
  if (!shotOk(clip)) return 0;
  s.v11 = { ...v, shots: [...rest, clip], shotSeq: v.shotSeq + 1 };
  return v.shotSeq + 1;
}
export function deleteShot(s: SaveData, id: number): boolean {
  const v = st(s);
  const shots = v.shots.filter((x) => (x as SavedShot & { id: number }).id !== id);
  if (shots.length === v.shots.length) return false;
  s.v11 = { ...v, shots };
  return true;
}
