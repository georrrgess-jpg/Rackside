import type { MatchCore } from '../core/match';
import { ENGINE_VERSION } from '../core/table';
import { newDaily, type DailyState } from './daily';
import { DEFAULT_EQUIPPED, DEFAULT_OWNED, ITEMS, Slot, GOALS, LESSONS, CUPS, RIVALS, TRACKS, NIGHTS, item } from './data';

export const SAVE_VERSION = 5;
export const SAVE_KEY = 'rackside.save';
export const BACKUP_KEY = 'rackside.save.bak';

export type GuideMode = 'full' | 'short' | 'pro';
export type Mode = 'career' | 'quick' | 'cup' | 'academy' | 'practice' | 'night' | 'tutorial' | 'ranked' | 'sandbox';

export interface Settings {
  /** effects level (named sfx since v1) */
  sfx: number;
  ambience: number;
  /** music level (v4) */
  music: number;
  /** master mute (v4): keeps the levels underneath */
  muted: boolean;
  /** coach voice lines (v5) */
  voice: boolean;
  guide: GuideMode;
  hand: 'right' | 'left';
  input: 'pull' | 'shoot';
  motion: 'system' | 'reduced' | 'full';
  quality: 'auto' | 'high' | 'low';
  haptics: boolean;
  showStats: boolean;
  /** quick = minimal rival thinking pause; normal = short telegraph */
  rivalPace: 'quick' | 'normal';
}

export interface LiveMatch {
  mode: Mode;
  rivalId: string;
  venueId: string;
  cupId: string | null;
  /** project pinned at rack start: rack-count goals use this */
  pinAtStart: string | null;
  core: MatchCore;
  startedAt: number;
}

export interface CupRun {
  cupId: string;
  /** stage index (semifinal 0, final 1) */
  stage: number;
  wins: number;
  losses: number;
  rackNo: number;
  matchId: string;
  seed: number;
}

export interface Onboarding {
  welcomed: boolean;
  tutorial: 'pending' | 'done' | 'skipped';
  /** player nickname shown on the scoreboard */
  name: string;
  /** one-time coach tips already shown */
  tips: string[];
}

/** one Club Night attempt in progress; stars are transient until the set finishes */
export interface NightRun {
  nightId: string;
  index: number;
  stars: number[];
  /** strokes used in the current encounter */
  shots: number;
  attempt: string;
}
export interface NightRecord {
  /** best stars in one finished attempt */
  best: number;
  /** highest tier paid (0-3) */
  paid: number;
  plays: number;
  last: number[] | null;
}

export interface ResultSummary {
  id: string;
  kind: 'rack' | 'lesson' | 'night';
  mode: Mode;
  outcome: 'win' | 'loss' | 'cleared' | 'missed' | 'conceded' | 'restart';
  title: string;
  detail: string;
  eligible: boolean;
  coins: number;
  xp: number;
  xpBefore: number;
  xpAfter: number;
  venueOpened: string | null;
  goalId: string | null;
  goalBefore: number;
  goalAfter: number;
  goalNeed: number;
  goalDone: boolean;
  earned: string[];
  badge: string | null;
  trophy: string | null;
  cupBonus: number;
  cup: { id: string; wins: number; losses: number; over: boolean; won: boolean; stage?: number; advanced?: boolean } | null;
  levelBefore?: number;
  levelAfter?: number;
  /** technique tracks that moved this rack: id, before, after */
  tracks?: { id: string; before: number; after: number; tier?: string }[];
  records?: string[];
  rivalFirstWin?: boolean;
  decor?: string | null;
  night?: { id: string; stars: number[]; paidBefore: number; paidAfter: number; bestBefore: number };
  /** Daily Table quests completed by this result */
  daily?: string[];
  tip: string;
  rivalId: string | null;
  lessonId: string | null;
}

export interface SaveData {
  v: number;
  created: number;
  coins: number;
  xp: number;
  owned: string[];
  equipped: Record<Slot, string | null>;
  pin: string | null;
  /** rack counts per project id, kept across pin switches */
  projects: Record<string, number>;
  lessons: Record<string, { cleared: boolean; tries: number; clears: number }>;
  practice: { shots: number; pots: number; bestRun: number };
  badges: string[];
  trophies: string[];
  calledBanks: number;
  /** eligible rack wins per rival (prospective from v3) */
  rivalWins: Record<string, number>;
  /** technique track progress: counts, clean-run = best */
  mastery: Record<string, number>;
  records: { bestRun: number; fastestWin: number };
  cupsWon: string[];
  cupRun: CupRun | null;
  /** Club Nights (v4) */
  nights: Record<string, NightRecord>;
  nightRun: NightRun | null;
  /** Daily Table quests and streak (v5) */
  daily: DailyState;
  /** first-run welcome, tutorial and one-time coach tips (v5) */
  onboarding: Onboarding;
  /**
   * Feature data (v6): each feature owns one key (e.g. 'turning', 'workshop') and validates its own
   * value on read. Kept JSON-only and size-capped on repair.
   */
  ext: Record<string, unknown>;
  stats: { racks: number; wins: number; losses: number; pots: number; banks: number; combos: number; breakAndRuns: number; goldenBreaks: number; fouls: number };
  processed: string[];
  lastRival: string;
  nextBreaker: 0 | 1;
  settings: Settings;
  live: LiveMatch | null;
  lastResult: ResultSummary | null;
  seen: Record<string, boolean>;
  log: string[];
}

export function defaultSettings(): Settings {
  return { sfx: 0.8, ambience: 0.35, music: 0.55, muted: false, voice: true, guide: 'full', hand: 'right', input: 'pull', motion: 'system', quality: 'auto', haptics: false, showStats: false, rivalPace: 'normal' };
}

export function newSave(now = Date.now()): SaveData {
  return {
    v: SAVE_VERSION,
    created: now,
    coins: 0,
    xp: 0,
    owned: [...DEFAULT_OWNED],
    equipped: { ...DEFAULT_EQUIPPED },
    pin: null,
    projects: {},
    lessons: {},
    practice: { shots: 0, pots: 0, bestRun: 0 },
    badges: [],
    trophies: [],
    calledBanks: 0,
    rivalWins: {},
    mastery: {},
    records: { bestRun: 0, fastestWin: 0 },
    cupsWon: [],
    cupRun: null,
    nights: {},
    nightRun: null,
    daily: newDaily(),
    onboarding: { welcomed: false, tutorial: 'pending', name: '', tips: [] },
    ext: {},
    stats: { racks: 0, wins: 0, losses: 0, pots: 0, banks: 0, combos: 0, breakAndRuns: 0, goldenBreaks: 0, fouls: 0 },
    processed: [],
    lastRival: 'mia',
    nextBreaker: 0,
    settings: defaultSettings(),
    live: null,
    lastResult: null,
    seen: {},
    log: [],
  };
}

const num = (v: unknown, d: number, min = -Infinity, max = Infinity) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : d);
const int = (v: unknown, d: number, min = 0, max = 1e9) => Math.round(num(v, d, min, max));
const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d);
const oneOf = <T extends string>(v: unknown, opts: readonly T[], d: T): T => (opts.includes(v as T) ? (v as T) : d);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const strArr = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

function ballOk(b: unknown, n: number): boolean {
  if (!b || typeof b !== 'object') return false;
  const o = b as Record<string, unknown>;
  return o.n === n && ['x', 'y', 'vx', 'vy', 'ux', 'uy', 'es', 'pk'].every((k) => typeof o[k] === 'number' && Number.isFinite(o[k] as number)) && typeof o.on === 'boolean';
}

function ballsOk(B: unknown): boolean {
  return Array.isArray(B) && B.length === 16 && B.every((b, i) => ballOk(b, i));
}

/** Validate every number in a saved match before it is trusted. */
export function liveOk(l: unknown): l is LiveMatch {
  if (!l || typeof l !== 'object') return false;
  const o = l as LiveMatch;
  if (!['career', 'quick', 'cup', 'ranked'].includes(o.mode)) return false;
  if (typeof o.rivalId !== 'string' || typeof o.venueId !== 'string') return false;
  const c = o.core as MatchCore;
  if (!c || typeof c !== 'object' || c.engine !== ENGINE_VERSION) return false;
  if (typeof c.id !== 'string' || !Number.isFinite(c.seed) || !Number.isFinite(c.shotNo)) return false;
  if (!ballsOk(c.balls)) return false;
  const r = c.rules;
  if (!r || ![0, 1].includes(r.turn) || !['none', 'kitchen', 'anywhere'].includes(r.bih) || typeof r.open !== 'boolean' || typeof r.isBreak !== 'boolean') return false;
  if (!Array.isArray(r.groups) || r.groups.length !== 2 || !r.groups.every((g) => g === null || g === 'solid' || g === 'stripe')) return false;
  if (c.pending) {
    const p = c.pending;
    if (!ballsOk(p.pre) || !p.vec || !['vx', 'vy', 'ux', 'uy', 'es'].every((k) => Number.isFinite((p.vec as unknown as Record<string, number>)[k]))) return false;
    if (!p.call || typeof p.call.pocket8 !== 'number') return false;
  }
  if (!c.stats || typeof c.stats.playerTurnsCompleted !== 'number') return false;
  // v2 in-flight racks: add the v3 technique counters (prospective only)
  const st = c.stats as unknown as Record<string, unknown>;
  for (const k of ['curRun', 'bestRun', 'escapes', 'comboPots', 'safeties']) if (typeof st[k] !== 'number') st[k] = 0;
  for (const k of ['pendingSafety', 'eightWin']) if (typeof st[k] !== 'boolean') st[k] = false;
  return true;
}

/** Repair a save on read: wrong or missing fields get defaults, unknown items fall back. */
export function repair(raw: unknown, now = Date.now()): { save: SaveData; repaired: boolean } {
  const d = newSave(now);
  if (!raw || typeof raw !== 'object') return { save: d, repaired: raw !== null && raw !== undefined };
  const o = raw as Record<string, unknown>;
  let repaired = false;
  const version = int(o.v, 0);
  if (version > SAVE_VERSION) repaired = true;
  const s: SaveData = { ...d };
  s.created = num(o.created, now);
  s.coins = int(o.coins, 0);
  s.xp = int(o.xp, 0);
  const owned = new Set([...DEFAULT_OWNED, ...strArr(o.owned).filter((id) => !!item(id))]);
  s.owned = [...owned];
  const eq = (o.equipped && typeof o.equipped === 'object' ? o.equipped : {}) as Record<string, unknown>;
  s.equipped = { ...DEFAULT_EQUIPPED };
  (Object.keys(DEFAULT_EQUIPPED) as Slot[]).forEach((slot) => {
    const id = eq[slot];
    if (typeof id === 'string' && owned.has(id) && item(id)?.slot === slot) s.equipped[slot] = id;
    else if (id !== undefined && id !== null && id !== DEFAULT_EQUIPPED[slot]) repaired = true;
  });
  s.pin = typeof o.pin === 'string' && GOALS.some((g) => g.id === o.pin) ? (o.pin as string) : null;
  s.projects = {};
  if (o.projects && typeof o.projects === 'object')
    for (const [k, v] of Object.entries(o.projects as Record<string, unknown>)) if (GOALS.some((g) => g.id === k)) s.projects[k] = int(v, 0, 0, 999);
  s.lessons = {};
  if (o.lessons && typeof o.lessons === 'object')
    for (const [k, v] of Object.entries(o.lessons as Record<string, unknown>)) {
      if (!LESSONS.some((l) => l.id === k) || !v || typeof v !== 'object') continue;
      const lv = v as Record<string, unknown>;
      s.lessons[k] = { cleared: bool(lv.cleared, false), tries: int(lv.tries, 0), clears: int(lv.clears, 0) };
    }
  const pr = (o.practice ?? {}) as Record<string, unknown>;
  s.practice = { shots: int(pr.shots, 0), pots: int(pr.pots, 0), bestRun: int(pr.bestRun, 0) };
  s.badges = strArr(o.badges);
  s.trophies = strArr(o.trophies);
  s.calledBanks = int(o.calledBanks, 0);
  s.rivalWins = {};
  if (o.rivalWins && typeof o.rivalWins === 'object')
    for (const [k, v] of Object.entries(o.rivalWins as Record<string, unknown>)) if (RIVALS.some((r) => r.id === k)) s.rivalWins[k] = int(v, 0);
  s.mastery = {};
  if (o.mastery && typeof o.mastery === 'object')
    for (const [k, v] of Object.entries(o.mastery as Record<string, unknown>)) if (TRACKS.some((t) => t.id === k)) s.mastery[k] = int(v, 0);
  // Called Banks continues the legacy bank counter
  s.mastery.banks = Math.max(s.mastery.banks ?? 0, s.calledBanks);
  const rec = (o.records ?? {}) as Record<string, unknown>;
  s.records = { bestRun: int(rec.bestRun, 0), fastestWin: int(rec.fastestWin, 0) };
  s.cupsWon = strArr(o.cupsWon);
  const cr = o.cupRun as Record<string, unknown> | null;
  s.cupRun =
    cr && typeof cr === 'object' && CUPS.some((c) => c.id === cr.cupId)
      ? { cupId: cr.cupId as string, stage: int(cr.stage, 0, 0, 3), wins: int(cr.wins, 0, 0, 3), losses: int(cr.losses, 0, 0, 3), rackNo: int(cr.rackNo, 0, 0, 20), matchId: str(cr.matchId, 'cup'), seed: int(cr.seed, 1, 0, 2 ** 32) }
      : null;
  s.nights = {};
  if (o.nights && typeof o.nights === 'object')
    for (const [k, v] of Object.entries(o.nights as Record<string, unknown>)) {
      if (!NIGHTS.some((n) => n.id === k) || !v || typeof v !== 'object') continue;
      const nv = v as Record<string, unknown>;
      const last = Array.isArray(nv.last) && nv.last.length === 3 && nv.last.every((x) => x === 0 || x === 1) ? (nv.last as number[]) : null;
      s.nights[k] = { best: int(nv.best, 0, 0, 3), paid: int(nv.paid, 0, 0, 3), plays: int(nv.plays, 0), last };
    }
  const nr = o.nightRun as Record<string, unknown> | null;
  s.nightRun =
    nr && typeof nr === 'object' && NIGHTS.some((n) => n.id === nr.nightId) && Array.isArray(nr.stars) && nr.stars.every((x) => x === 0 || x === 1)
      ? { nightId: nr.nightId as string, index: int(nr.index, 0, 0, 2), stars: (nr.stars as number[]).slice(0, 3), shots: int(nr.shots, 0, 0, 9), attempt: str(nr.attempt, 'n0') }
      : null;
  if (s.nightRun && s.nightRun.stars.length !== s.nightRun.index) s.nightRun = null;
  const dl = (o.daily ?? {}) as Record<string, unknown>;
  const KINDS = ['pots', 'wins', 'racks', 'drills', 'banks', 'stars', 'run', 'combos', 'eight'];
  const qs = Array.isArray(dl.quests) ? (dl.quests as Record<string, unknown>[]).filter((q) => q && KINDS.includes(q.kind as string)).slice(0, 3) : [];
  s.daily = {
    day: typeof dl.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dl.day) && qs.length === 3 ? dl.day : '',
    quests: qs.length === 3 ? qs.map((q) => ({ kind: q.kind as DailyState['quests'][number]['kind'], need: int(q.need, 1, 1, 99), progress: int(q.progress, 0, 0, 99), claimed: bool(q.claimed, false) })) : [],
    chest: bool(dl.chest, false),
    streak: int(dl.streak, 0, 0, 9999),
    lastClaimDay: typeof dl.lastClaimDay === 'string' ? dl.lastClaimDay : '',
    bestStreak: int(dl.bestStreak, 0, 0, 9999),
  };
  const ob = (o.onboarding ?? {}) as Record<string, unknown>;
  const hasProgress = s.xp > 0 || int(((o.stats ?? {}) as Record<string, unknown>).racks, 0) > 0 || Object.keys(s.lessons).length > 0;
  s.onboarding = {
    welcomed: bool(ob.welcomed, version < 5 ? hasProgress : false),
    tutorial: oneOf(ob.tutorial, ['pending', 'done', 'skipped'] as const, version < 5 && hasProgress ? 'done' : 'pending'),
    name: str(ob.name, '').replace(/[<>&"']/g, '').slice(0, 14),
    tips: strArr(ob.tips).slice(0, 40),
  };
  s.ext = {};
  if (o.ext && typeof o.ext === 'object' && !Array.isArray(o.ext)) {
    for (const [k, v] of Object.entries(o.ext as Record<string, unknown>)) {
      if (!/^[a-z][a-z0-9-]{0,23}$/.test(k)) continue;
      try {
        const j = JSON.stringify(v);
        if (j !== undefined && j.length <= 64_000) s.ext[k] = JSON.parse(j);
      } catch {
        /* drop anything that is not plain JSON */
      }
    }
  }
  const st = (o.stats ?? {}) as Record<string, unknown>;
  (Object.keys(d.stats) as (keyof SaveData['stats'])[]).forEach((k) => (s.stats[k] = int(st[k], 0)));
  s.stats = { ...s.stats };
  s.processed = strArr(o.processed).slice(-300);
  s.lastRival = str(o.lastRival, 'mia');
  s.nextBreaker = o.nextBreaker === 1 ? 1 : 0;
  const se = (o.settings ?? {}) as Record<string, unknown>;
  const ds = defaultSettings();
  s.settings = {
    sfx: num(se.sfx, ds.sfx, 0, 1),
    ambience: num(se.ambience, ds.ambience, 0, 1),
    // v4: music is new. Older saves that turned effects fully off keep silence; otherwise a gentle default
    music: num(se.music, version < 4 && se.sfx === 0 ? 0 : ds.music, 0, 1),
    voice: bool(se.voice, true),
    muted: bool(se.muted, version < 4 ? se.sfx === 0 && (se.ambience === 0 || se.ambience === undefined) : false),
    guide: oneOf(se.guide, ['full', 'short', 'pro'] as const, ds.guide),
    hand: oneOf(se.hand, ['right', 'left'] as const, ds.hand),
    input: oneOf(se.input, ['pull', 'shoot'] as const, ds.input),
    motion: oneOf(se.motion, ['system', 'reduced', 'full'] as const, ds.motion),
    quality: oneOf(se.quality, ['auto', 'high', 'low'] as const, ds.quality),
    haptics: bool(se.haptics, ds.haptics),
    showStats: bool(se.showStats, ds.showStats),
    rivalPace: oneOf(se.rivalPace, ['quick', 'normal'] as const, ds.rivalPace),
  };
  if (o.live !== undefined && o.live !== null) {
    if (liveOk(o.live)) s.live = o.live as LiveMatch;
    else repaired = true;
  }
  s.lastResult = o.lastResult && typeof o.lastResult === 'object' && typeof (o.lastResult as ResultSummary).id === 'string' ? (o.lastResult as ResultSummary) : null;
  s.seen = {};
  if (o.seen && typeof o.seen === 'object') for (const [k, v] of Object.entries(o.seen as Record<string, unknown>)) if (v === true) s.seen[k] = true;
  s.log = strArr(o.log).slice(-30);
  // migrate v1 (prototype) saves: they used `wallet` for coins
  if (version < 2 && typeof o.wallet === 'number' && !('coins' in o)) s.coins = int(o.wallet, 0);
  // v3 migration grants, idempotent: a recorded Gold bank badge already earns its gold finish
  if (s.badges.includes('badge-bank-gold') && !s.owned.includes('cue-brass-angle')) s.owned.push('cue-brass-angle');
  if (version !== SAVE_VERSION) repaired = true;
  s.v = SAVE_VERSION;
  // never keep equipped items that are not owned
  for (const it of ITEMS) if (s.equipped[it.slot] === it.id && !s.owned.includes(it.id)) s.equipped[it.slot] = DEFAULT_EQUIPPED[it.slot];
  return { save: s, repaired };
}

// ---------- storage ----------

export interface Store {
  available: boolean;
  read(key: string): string | null;
  write(key: string, value: string): boolean;
  remove(key: string): void;
}

export function makeStore(): Store {
  let ls: Storage | null = null;
  try {
    ls = window.localStorage;
    const k = '__rackside_probe__';
    ls.setItem(k, '1');
    ls.removeItem(k);
  } catch {
    ls = null;
  }
  const mem = new Map<string, string>();
  return {
    available: !!ls,
    read(key) {
      try {
        return ls ? ls.getItem(key) : mem.get(key) ?? null;
      } catch {
        return mem.get(key) ?? null;
      }
    },
    write(key, value) {
      mem.set(key, value);
      try {
        if (ls) ls.setItem(key, value);
        return !!ls;
      } catch {
        return false;
      }
    },
    remove(key) {
      mem.delete(key);
      try {
        ls?.removeItem(key);
      } catch {
        /* ignore */
      }
    },
  };
}

export function memoryStore(): Store {
  const mem = new Map<string, string>();
  return {
    available: true,
    read: (k) => mem.get(k) ?? null,
    write: (k, v) => {
      mem.set(k, v);
      return true;
    },
    remove: (k) => void mem.delete(k),
  };
}

export interface LoadResult {
  save: SaveData;
  status: 'new' | 'ok' | 'repaired' | 'recovered-backup' | 'reset-corrupt';
}

/** Load the canonical save; fall back to the last known good backup when it is unreadable. */
export function load(store: Store): LoadResult {
  const raw = store.read(SAVE_KEY);
  if (raw === null) {
    const bak = store.read(BACKUP_KEY);
    if (bak) {
      try {
        return { save: repair(JSON.parse(bak)).save, status: 'recovered-backup' };
      } catch {
        /* fall through */
      }
    }
    return { save: newSave(), status: 'new' };
  }
  try {
    const { save, repaired } = repair(JSON.parse(raw));
    return { save, status: repaired ? 'repaired' : 'ok' };
  } catch {
    const bak = store.read(BACKUP_KEY);
    if (bak) {
      try {
        return { save: repair(JSON.parse(bak)).save, status: 'recovered-backup' };
      } catch {
        /* ignore */
      }
    }
    return { save: newSave(), status: 'reset-corrupt' };
  }
}

/** Atomic single-key write. The previous good save becomes the backup. */
export function persist(store: Store, s: SaveData): boolean {
  const json = JSON.stringify(s);
  const prev = store.read(SAVE_KEY);
  if (prev && prev !== json) {
    try {
      JSON.parse(prev);
      store.write(BACKUP_KEY, prev);
    } catch {
      /* do not back up a corrupt save */
    }
  }
  return store.write(SAVE_KEY, json);
}

export function exportSave(s: SaveData): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify({ ...s, live: null }))));
}

export function importSave(text: string): SaveData | null {
  try {
    const json = decodeURIComponent(escape(atob(text.trim())));
    return repair(JSON.parse(json)).save;
  } catch {
    return null;
  }
}
