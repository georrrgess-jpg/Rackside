/**
 * V11 After Hours UI: hub (Leave Lines, Midnight Board, Velvet's Comeback Racks, collection), the
 * result strip, Saved Shots. Rules, judging and payouts live in game/afterHours.ts, game/v11.ts and
 * game/savedShots.ts; this file only presents them and wires input. Self-registers on import.
 * Animation is transform/opacity only (afterhours.css) and honours the reduced-motion class.
 */
import './afterhours.css';
import { registerScreen, registerAction, registerSlot, registerHook, ACTIONS, type PluginHost } from '../ui/plugins';
import { icon } from '../ui/icons';
import { esc, swatch, bottomNav, screenHeader, modeTile } from '../ui/screens';
import { art } from '../art';
import { item } from '../game/data';
import { equip } from '../game/economy';
import { LEAVE_LAYOUTS, BOARD_CARDS, ENCOUNTERS, type LeaveLayout, type Encounter } from '../game/chapters-v11';
import { judgeLeave, leaveSandbox, boardSpotlight, nextObjective, velvetLocal, reviveLive, type Objective, type RackSnap } from '../game/afterHours';
import { commitLeave, commitEncounterWin, addShot, deleteShot, cardProgress, collection, encounterUnlocked, leaveUnlocked, markOpen, v11BuyBlock, type V11Reward } from '../game/v11';
import { shotForReview, captureShot, clipProblem, restoreLesson, compareEnds, type SavedShot } from '../game/savedShots';
import type { SaveData, ResultSummary, LiveMatch } from '../game/save';
import type { SandboxResult } from '../game/controller';
import { levelUpSheet } from './levelup';
import { rewardCardHtml, walletChipHtml, stageBurst, coinsIntoWallet } from './reward-stage';
import { hubArt, layoutTable, shotTable, ghostTable, cardGlyph, medalDisc, medalLadder } from './afterhours-art';
import type { ReviewShot } from '../ui/review';
import { nextObjective as storyNext } from '../game/story';
import { lockedHero, lockedPreview } from './v22-kit';

type Host = PluginHost & { lastShot?: ReviewShot | null; clubUi?: { tab: string; sel: string | null; filter: string } };
type Enc = Encounter & { snapshot?: RackSnap };
const MED = ['No medal', 'Bronze', 'Silver', 'Gold'];
const LIVE_KEY = 'v11-live';

/** test hook: the hub's tab and last play context */
export const ahUi = {
  tab: 'lines' as 'lines' | 'board' | 'velvet',
  play: null as null | { id: string; card?: string; slot?: number; fails: number; hint: boolean; clip?: number },
  clip: null as SavedShot | null,
  lvl: null as V11Reward['levelUp'] | null,
};

// ---------------------------------------------------------------- small pieces
const lay = (id: string): LeaveLayout | undefined => LEAVE_LAYOUTS.find((l) => l.id === id);
const vs = (s: SaveData) => s.v11;
const best = (s: SaveData, id: string) => vs(s).lines[id]?.best ?? 0;
/** best medal for a layout across the standalone record and every Board slot */
function bestAny(s: SaveData, id: string): number {
  let m: number = best(s, id);
  for (const c of BOARD_CARDS) c.layouts.forEach((x, i) => x === id && (m = Math.max(m, vs(s).board[c.id]?.[i] ?? 0)));
  return m;
}
const pips = (m: number, big = false) => `<span class="ah-pips${big ? ' big' : ''}" role="img" aria-label="${MED[m]}">${[1, 2, 3].map((i) => `<i class="${m >= i ? `on m${i}` : ''}"></i>`).join('')}</span>`;
const coinChip = (c: number) => (c ? `<span class="ah-chip"><i class="coin sm" aria-hidden="true"></i>+${c} coins</span>` : '');
const xpChip = (x: number) => (x ? `<span class="ah-chip ah-xp">+${x} XP</span>` : '');
/** what a layout still pays from the standalone path: Bronze, then the Silver remainder */
function lineLeft(s: SaveData, l: LeaveLayout): { coins: number; xp: number } {
  const c = vs(s).claims;
  const b = c.includes(`ll:${l.id}:b`) ? 0 : 1;
  const sv = c.includes(`ll:${l.id}:s`) ? 0 : 1;
  return { coins: b * 15 + sv * Math.max(0, l.coins - 15), xp: b * 10 + sv * Math.max(0, l.xp - 10) };
}
function bronzeClears(s: SaveData): number {
  return new Set(LEAVE_LAYOUTS.filter((l) => bestAny(s, l.id) >= 1).map((l) => l.id)).size;
}
function lockWhy(s: SaveData, e: Encounter): string {
  if (e.unlock === 'two-bronze') return `Clear any two Leave Lines at Bronze (${Math.min(2, bronzeClears(s))}/2)`;
  return `Win ${ENCOUNTERS.find((x) => x.id === e.unlock)?.name ?? 'the rack before'}`;
}
const plain = (l: string) => l.replace(/^Next: /, '');
const portraitOf = (app: PluginHost) => !((app.ctl as { root?: HTMLElement } | null)?.root?.classList.contains('landscape'));
const matchRoot = (app: PluginHost) => (app.ctl as { root?: HTMLElement } | null)?.root ?? null;
const objAct = (o: Objective) => `ah-go:${o.kind}:${o.id}${o.card ? `:${o.card}:${o.slot}` : ''}`;
/** Locker group for an item slot (matches the Club's filter ids) */
const lockerGroup = (slot: string) => (slot === 'emblem' || slot === 'frame' ? 'card' : slot === 'chalk' || slot === 'ferrule' || slot === 'rail' ? 'extras' : slot === 'prop' || slot === 'sign' || slot === 'shelf' ? 'room' : slot);

/** items a payout added: the real swatch and name, with Equip */
function itemRows(s: SaveData, ids: string[]): string {
  return ids
    .map((id) => item(id))
    .filter((it): it is NonNullable<ReturnType<typeof item>> => !!it)
    .map((it) => `<div class="ah-got"><span class="ah-sw">${swatch(it)}</span><span class="ah-got-t"><b>${esc(it.name)}</b><small>New in your collection</small></span>${s.equipped[it.slot] === it.id ? `<span class="chip open sm">${icon('check')}Equipped</span>` : `<button class="btn btn-secondary btn-sm" data-act="ah-equip:${it.id}">Equip</button>`}</div>`)
    .join('');
}
/** items a payout added (the claim's own item when the payout did not list it) */
const gained = (rw: V11Reward, own?: string, max = 3): string[] => [...new Set([...(own && rw.claimed.length ? [own] : []), ...rw.items])].slice(0, max);
function rewardChips(rw: V11Reward | undefined): string {
  if (!rw || !rw.claimed.length) return '';
  const lu = rw.levelUp;
  const lv = lu && (lu.levels.length || lu.stars) ? `<button class="ah-chip lvl" data-act="ah-lvl">${icon('star')}${lu.levels.length ? `Level ${lu.levels[lu.levels.length - 1].level}` : 'Club Mastery star'} · tap</button>` : '';
  return `${coinChip(rw.coins)}${xpChip(rw.xp)}${lv}`;
}

// ---------------------------------------------------------------- hub
function objectiveCard(s: SaveData): string {
  const o = nextObjective(s, Date.now());
  if (!o) return `<section class="card ah-obj done"><span class="kicker">All clear</span><b>Every After Hours objective is done.</b><small class="muted">Chase Gold on any layout or replay a Velvet rack.</small></section>`;
  // an action card: the kicker says what kind of thing it is, the title is only its name, the button is the verb
  const enc = o.kind === 'encounter' ? (ENCOUNTERS as Enc[]).find((e) => e.id === o.id) : undefined;
  const kind = o.kind === 'encounter' ? "Velvet's rack" : o.kind === 'board' ? 'Midnight Board' : 'Leave Line';
  const name = enc ? enc.name : plain(o.label);
  const verb = o.kind === 'encounter' ? 'Take it on' : 'Play';
  return `<section class="card ah-obj" aria-label="Next objective"><span class="kicker">Next up · ${kind}</span><b>${esc(name)}</b><button class="btn btn-primary ah-obj-go" data-act="${objAct(o)}">${icon('play')}${verb}</button></section>`;
}

function lineRow(s: SaveData, l: LeaveLayout, rec: boolean): string {
  const m = bestAny(s, l.id);
  const left = lineLeft(s, l);
  const tries = vs(s).lines[l.id]?.tries ?? 0;
  const reward = left.coins ? `${coinChip(left.coins)}${xpChip(left.xp)}` : `<span class="ah-chip done">${icon('check')}Paid in full</span>`;
  return `<button class="card ah-line${rec ? ' rec' : ''}" data-act="ah-line:${l.id}" aria-label="${esc(l.name)}, ${MED[m]}${rec ? ', recommended next' : ''}">
    <span class="ah-n tnum" aria-hidden="true"><span class="ah-lthumb">${layoutTable(l, m, '')}</span><em>${l.order}</em></span>
    <span class="ah-line-t"><b>${esc(l.name)}${rec ? '<em class="ah-tag">Next</em>' : ''}</b><small>${esc(l.tip)}</small><span class="ah-chips">${reward}</span></span>
    <span class="ah-line-r">${pips(m)}<small class="tnum">${tries ? `${tries} ${tries === 1 ? 'try' : 'tries'}` : 'New'}</small></span></button>`;
}

function linesTab(s: SaveData, o: Objective | null): string {
  const rec = o?.kind === 'line' ? o.id : '';
  return `<div class="ah-list">${[...LEAVE_LAYOUTS].sort((a, b) => a.order - b.order).map((l) => lineRow(s, l, l.id === rec)).join('') || '<p class="muted small">Layouts are loading.</p>'}</div>
    <p class="muted small center ah-note">Bronze: pot it. Silver: leave the white in the teal zone. Gold: the amber zone.</p>`;
}

function boardTab(s: SaveData, o: Objective | null): string {
  const spot = boardSpotlight(Date.now());
  const order = BOARD_CARDS.map((c, i) => ({ c, i })).sort((a, b) => Number(b.i === spot) - Number(a.i === spot));
  const cards = order
    .map(({ c, i }) => {
      const p = cardProgress(s, c.id);
      const slots = c.layouts
        .map((id, k) => {
          const l = lay(id);
          const hit = o?.kind === 'board' && o.card === c.id && o.slot === k;
          return `<button class="ah-slot${hit ? ' rec' : ''}" data-act="ah-slot:${c.id}:${k}" aria-label="Slot ${k + 1}: ${esc(l?.name ?? id)}, ${MED[p.slots[k]]}"><span class="ah-sthumb">${l ? layoutTable(l, p.slots[k], '') : ''}</span><small>Slot ${k + 1}</small><b>${esc(l?.name ?? id)}</b>${pips(p.slots[k])}</button>`;
        })
        .join('');
      const it = c.item ? item(c.item) : undefined;
      const rw = p.done ? `<span class="ah-chip done">${icon('check')}Completed</span>` : `${coinChip(c.coins)}${xpChip(c.xp)}${it ? `<span class="ah-chip">${esc(it.name)}</span>` : ''}`;
      return `<section class="card ah-card k${i}${i === spot ? ' spot' : ''}${p.gold ? ' gold' : ''}" aria-label="${esc(c.name)}">
        <header>${cardGlyph(c.id)}<span class="ah-card-t"><b>${esc(c.name)}</b>${i === spot ? '<em class="ah-tag">This week</em>' : ''}${p.gold ? '<em class="ah-tag gold">Gold card</em>' : ''}</span><small class="tnum">${p.cleared}/3 cleared</small></header>
        <div class="ah-slots">${slots}</div><div class="ah-chips">${rw}</div></section>`;
    })
    .join('');
  return `<h2 class="section-h">All cards</h2><p class="muted small ah-note">The spotlight changes each Monday (UTC). Every card stays open.</p><div class="ah-list">${cards || '<p class="muted small">Cards are loading.</p>'}</div>`;
}

function velvetTab(s: SaveData, o: Objective | null): string {
  const stored = s.ext[LIVE_KEY] as { id?: string; live?: LiveMatch } | undefined;
  const winCount = vs(s).wins.length;
  const head = `<section class="card ah-velvet"><span class="ah-stage" role="img" aria-label="Velvet"><span class="ah-portrait" style="background-image:url('${art('coach_velvet')}')"></span><em>Velvet</em></span><span class="ah-velvet-t"><b>Velvet</b><small>The house coach who never leaves an easy out.</small><span class="ah-chip done tnum">${winCount} of ${ENCOUNTERS.length} racks won</span></span></section>`;
  const rows = (ENCOUNTERS as Enc[])
    .map((e) => {
      const open = encounterUnlocked(s, e.id);
      const won = vs(s).wins.includes(e.id);
      const it = item(e.item);
      const resume = open && stored?.id === e.id && !!reviveLive(stored.live, e.id)?.core && !reviveLive(stored.live, e.id)!.core.result;
      const rw = won ? `<span class="ah-chip done">${icon('check')}Won</span>` : `${coinChip(e.coins)}${xpChip(e.xp)}${it ? `<span class="ah-chip">${esc(it.name)}</span>` : ''}`;
      const go = !open
        ? `<span class="ah-lock">${icon('lock')}${esc(lockWhy(s, e))}</span>`
        : resume
          ? `<button class="btn btn-primary btn-sm" data-act="ah-enc-go:${e.id}:resume">Resume rack</button><button class="btn btn-ghost btn-sm" data-act="ah-enc:${e.id}">Restart</button>`
          : `<button class="btn ${won ? 'btn-secondary' : 'btn-primary'} btn-sm" data-act="ah-enc:${e.id}">${won ? 'Play again' : 'Take it on'}</button>`;
      return `<section class="card ah-enc${open ? '' : ' locked'}${o?.id === e.id ? ' rec' : ''}" aria-label="${esc(e.name)}"><header><b>${esc(e.name)}</b>${o?.id === e.id ? '<em class="ah-tag">Next</em>' : ''}</header><div class="ah-chips">${rw}</div><div class="ah-enc-go">${go}</div></section>`;
    })
    .join('');
  return `${head}<div class="ah-list">${rows}</div><p class="muted small center ah-note">Racks with no rating, Cup or Career change. Only your first win pays.</p>`;
}

function collectionCard(s: SaveData): string {
  const c = collection(s);
  const tiles = c.ids
    .map((id) => item(id))
    .filter((it): it is NonNullable<ReturnType<typeof item>> => !!it)
    .map((it) => {
      const own = s.owned.includes(it.id);
      const why = own ? '' : v11BuyBlock(s, it.id);
      const act = own ? (s.equipped[it.slot] === it.id ? 'noop' : `ah-equip:${it.id}`) : why ? `ah-why:${it.id}` : `sp-open:${it.id}`;
      const st = own ? (s.equipped[it.slot] === it.id ? 'Equipped' : 'Equip') : why ? (it.price > 0 ? 'Locked' : it.earn?.text ?? 'Earn it') : `${it.price.toLocaleString()} coins`;
      return `<button class="item lk-item ah-it${own ? '' : ' dim'}" data-act="${act}" aria-label="${esc(it.name)}: ${esc(own ? st : why || st)}"><span class="swatch">${swatch(it)}</span><span class="nm">${esc(it.name)}</span><span class="st">${esc(st)}</span></button>`;
    })
    .join('');
  return `<section class="ah-col"><h2 class="section-h">Collection<small class="tnum">After Hours ${c.owned} / ${c.total}</small></h2><div class="bar" role="progressbar" aria-valuenow="${c.owned}" aria-valuemax="${c.total}"><i style="width:${(c.owned / c.total) * 100}%"></i></div><div class="grid-items lk-grid ah-grid">${tiles}</div></section>`;
}

/** V22: the locked hub: Velvet over the late-night room, the one step left, and a dimmed look at the Leave Lines */
function lockedHub(s: SaveData): string {
  const o = storyNext(s);
  const hero = lockedHero({
    bg: `url('${art('venue_neighborhood')}') center 30%/cover no-repeat, linear-gradient(160deg,#3a2a5c,#120c22)`,
    faces: [art('coach_velvet')],
    kicker: 'After Hours',
    title: 'Velvet keeps a table late',
    lead: 'Finish the first lesson or your first rack to open After Hours.',
    done: 0,
    need: 1,
    line: '1 lesson or rack to go',
    cta: { act: o.act, label: o.label },
    tone: '#ffc45f',
  });
  const lines = LEAVE_LAYOUTS.slice(0, 2)
    .map((l) => `<div class="card ah-lp-line"><span class="ah-lp-tbl">${layoutTable(l, 0, '')}</span><span><span class="kicker">Leave Line</span><b>${esc(l.name)}</b><small>Pot it, then park the white in the gold ring</small></span></div>`)
    .join('');
  const more = `<div class="card ah-lp-more"><span class="ah-lp-medals">${medalDisc(1)}${medalDisc(2)}${medalDisc(3)}</span><span><b>Midnight Board · Velvet's Comeback Racks</b><small>Bronze, Silver and Gold on every line</small></span></div>`;
  return hero + lockedPreview('What opens', lines + more);
}

export function hubScreen(app: PluginHost): string {
  const s = app.data;
  const head = screenHeader({ title: 'After Hours', back: 'nav:home', right: 'info', info: { act: 'ah-info', label: 'How After Hours works' } });
  if (!leaveUnlocked(s)) return `<div class="screen afterhours has-nav"><div class="column">${head}${lockedHub(s)}</div>${bottomNav('play')}</div>`;
  const o = nextObjective(s, Date.now());
  const tabs: [typeof ahUi.tab, string][] = [['lines', 'Leave Lines'], ['board', 'Midnight Board'], ['velvet', 'Velvet']];
  const body = ahUi.tab === 'board' ? boardTab(s, o) : ahUi.tab === 'velvet' ? velvetTab(s, o) : linesTab(s, o);
  const n = vs(s).shots.length;
  return `<div class="screen afterhours has-nav"><div class="column">${head}
    <div class="ah-hero" data-sweep-skip>${hubArt()}</div>
    <p class="ah-sub">Pot the ball. Leave the cue ball somewhere useful.</p>
    ${objectiveCard(s)}
    <div class="tabs ah-tabs" role="tablist" aria-label="After Hours sections">${tabs.map(([t, n2]) => `<button class="tab${ahUi.tab === t ? ' on' : ''}" role="tab" aria-selected="${ahUi.tab === t}" data-act="ah-tab:${t}">${n2}</button>`).join('')}</div>
    ${body}
    <button class="card row-btn ah-shots-row" data-act="nav:ah-shots"><span class="rb-ico" aria-hidden="true">${icon('target')}</span><span><b>Saved Shots</b><small class="tnum">${n} of 4 saved · retake a shot you want another try at</small></span>${icon('right')}</button>
    ${collectionCard(s)}
  </div>${bottomNav('play')}</div>`;
}

registerScreen('afterhours', {
  render: hubScreen,
  tab: 'play',
  after(app) {
    const s = app.data;
    if (leaveUnlocked(s) && !vs(s).claims.includes('ah:open')) {
      markOpen(s);
      app.persist();
    }
  },
});

// ---------------------------------------------------------------- Home, Club and objective surfaces
registerSlot('mode-afterhours', (s) => {
  const ok = leaveUnlocked(s);
  const done = LEAVE_LAYOUTS.filter((l) => bestAny(s, l.id) >= 1).length;
  return modeTile({ act: 'nav:afterhours', ic: 'star', art: 'afterhours', tone: 'afterhours', name: 'After Hours', verb: 'Leave the white well', state: ok ? `${done}/${LEAVE_LAYOUTS.length || 6} Bronze+` : 'Locked', unlock: 'Opens after your first lesson or rack', locked: !ok, hot: ok && !vs(s).claims.includes('ah:open'), progress: LEAVE_LAYOUTS.length ? done / LEAVE_LAYOUTS.length : 0 });
});
registerSlot('home-ah', (s) => {
  if (!leaveUnlocked(s)) return '';
  const o = nextObjective(s, Date.now());
  return o ? `<button class="ah-home-chip" data-act="${objAct(o)}" aria-label="After Hours objective: ${esc(o.label)}"><span class="ah-moon" aria-hidden="true"></span><span><small>After Hours · next up</small><b>${esc(plain(o.label))}</b></span>${icon('right')}</button>` : '';
});
registerSlot('club-ah', (s) => {
  const c = collection(s);
  if (!c.total || !leaveUnlocked(s)) return '';
  return `<button class="card row-btn ah-club" data-act="nav:afterhours"><span class="rb-ico" aria-hidden="true">${icon('star')}</span><span><b>After Hours <span class="tnum">${c.owned} / ${c.total}</span></b><small>Cues, felt, frame and more from the late room</small></span>${icon('right')}</button>`;
});

// ---------------------------------------------------------------- Leave Lines play
function playLine(app: PluginHost, id: string, card?: string, slot?: number): void {
  const l = lay(id);
  if (!l || !leaveUnlocked(app.data)) return;
  const same = ahUi.play?.id === id && ahUi.play.card === card && ahUi.play.slot === slot;
  ahUi.play = { id, card, slot, fails: same ? ahUi.play!.fails : 0, hint: false };
  const bc = card ? BOARD_CARDS.find((c) => c.id === card) : undefined;
  app.sandboxOwner = {
    onResult: (r) => onLineResult(app, l, r),
    onExit() {
      app.sandboxOwner = null;
      ahUi.tab = bc ? 'board' : 'lines';
      ahUi.play = null;
      app.go('afterhours');
    },
  };
  app.startMatch({ mode: 'sandbox', sandbox: leaveSandbox(l, { subtitle: bc ? `Midnight Board · ${bc.name}` : 'Leave Lines', leaveLabel: 'Back to After Hours', toggles: [['ah-next', 'Next']] }) });
}

/** the next layout (or board slot) after the current one; null = back to the hub */
function following(app: PluginHost): { id: string; card?: string; slot?: number } | null {
  const p = ahUi.play;
  if (!p) return null;
  if (p.card) {
    const c = BOARD_CARDS.find((x) => x.id === p.card);
    const k = (p.slot ?? 0) + 1;
    return c && k < 3 ? { id: c.layouts[k], card: c.id, slot: k } : null;
  }
  const by = [...LEAVE_LAYOUTS].sort((a, b) => a.order - b.order);
  const n = by[by.findIndex((l) => l.id === p.id) + 1];
  return n ? { id: n.id } : null;
}

function showStrip(app: PluginHost, html: string): void {
  const root = matchRoot(app);
  if (!root) return;
  root.querySelector('.ah-strip')?.remove();
  root.insertAdjacentHTML('beforeend', html);
  // lay the strip exactly over the lesson card and status line (no layout shift: the table keeps its size)
  const st = root.querySelector('.ah-strip') as HTMLElement | null;
  const lc = root.querySelector('.lesson-card') as HTMLElement | null;
  if (st && lc) {
    const a = root.getBoundingClientRect();
    const b = lc.getBoundingClientRect();
    st.style.cssText = `left:${Math.round(b.left - a.left)}px;top:${Math.round(b.top - a.top)}px;width:${Math.round(b.width)}px`;
  }
  const chip = root.querySelector('.status-chip');
  if (chip) chip.textContent = 'Retry or move on';
}

/**
 * Match HUD clicks never reach the app's action router for names it does not list, so every table in
 * this feature (Leave Lines, Velvet, Try This Shot) routes its own ah-* clicks here. Retry and Next
 * also clear the result strip once the click has finished.
 */
registerHook('match-start', ({ app }: { app: PluginHost }) => {
  const root = matchRoot(app);
  if (!root) return;
  root.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    const act = t?.dataset.act ?? '';
    if (t && /^(retry|ah-next)$/.test(act)) setTimeout(() => root.querySelector('.ah-strip')?.remove(), 0);
    if (!t || !(act.startsWith('ah-') || act === 'lvl-close') || t.getAttribute('aria-disabled') === 'true') return;
    e.stopPropagation();
    const [name, ...args] = act.split(':');
    ACTIONS[name]?.(app, args, t);
  });
});

function onLineResult(app: PluginHost, l: LeaveLayout, r: SandboxResult): void {
  const p = ahUi.play;
  if (!p || p.id !== l.id) return;
  const v = judgeLeave(l, { events: r.events, post: r.post, call: r.call }, portraitOf(app));
  const res = commitLeave(app.data, l.id, v.medal, { card: p.card, slot: p.slot });
  app.persist();
  p.fails = v.medal ? 0 : p.fails + 1;
  ahUi.lvl = res.reward.levelUp ?? null;
  const rw = res.reward;
  const s = app.data;
  const o = v.medal ? nextObjective(s, Date.now()) : null;
  const bc = p.card ? BOARD_CARDS.find((c) => c.id === p.card) : undefined;
  const hintBtn = p.fails >= 2 && !p.hint ? `<button class="ah-chip lvl as-hintbtn" data-act="ah-hint">${icon('target')}Need a hint?</button>` : '';
  const sub = p.fails >= 2 && p.hint ? `<small class="as-obj">${esc(l.hint)}</small>` : o ? `<small class="as-obj">Next up: ${esc(plain(o.label))}</small>` : '';
  const nx = following(app);
  const nextLabel = nx ? 'Next' : p.card ? 'Card' : 'Hub';
  const up = v.medal > 0;
  showStrip(
    app,
    `<div class="ah-strip hud${v.medal ? ` m${v.medal}` : ' miss'}" role="status" aria-live="polite">
      <div class="as-main">${medalDisc(v.medal)}<span class="as-msg">${esc(v.message)}${sub}${medalLadder(v.medal)}</span><button class="as-x" data-act="ah-dismiss" aria-label="Hide result"><span aria-hidden="true">&times;</span></button></div>
      ${itemRows(s, gained(rw, res.cardDone ? bc?.item : undefined, 1))}
      <div class="as-row"><div class="as-chips">${rewardChips(rw)}${res.cardDone ? `<span class="ah-chip best">${esc(bc?.name ?? 'Card')} complete</span>` : ''}${hintBtn}</div><div class="as-btns"><button class="btn ${up ? 'btn-secondary' : 'btn-primary'} btn-sm" data-act="retry">${icon('retry')}Retry</button><button class="btn ${up ? 'btn-primary' : 'btn-secondary'} btn-sm" data-act="ah-next">${nextLabel}${icon('right')}</button></div></div>
    </div>`,
  );
}

registerAction('ah-next', (app) => {
  const n = following(app);
  if (n) playLine(app, n.id, n.card, n.slot);
  else {
    ahUi.tab = ahUi.play?.card ? 'board' : 'lines';
    ahUi.play = null;
    leaveTo(app, 'afterhours');
  }
});
registerAction('ah-hint', (app) => {
  const l = ahUi.play && lay(ahUi.play.id);
  if (!l || !ahUi.play) return;
  ahUi.play.hint = true;
  const root = matchRoot(app);
  root?.querySelector('.as-hintbtn')?.remove();
  const m = root?.querySelector('.as-msg');
  if (m) m.querySelector('.as-obj')?.remove(), m.insertAdjacentHTML('beforeend', `<small class="as-obj">${esc(l.hint)}</small>`);
});
registerAction('ah-dismiss', (app) => void matchRoot(app)?.querySelector('.ah-strip')?.remove());
registerAction('ah-lvl', (app) => {
  const root = matchRoot(app) ?? app.root;
  if (ahUi.lvl && !root.querySelector('[data-sheet="levelup"]')) root.insertAdjacentHTML('beforeend', levelUpSheet({ levelUp: ahUi.lvl } as ResultSummary, app.data.xp));
});

// ---------------------------------------------------------------- Velvet encounters
const encOf = (id: string): Enc | undefined => (ENCOUNTERS as Enc[]).find((e) => e.id === id);

function sheet(app: PluginHost, name: string, body: string, hud = false): void {
  const host = (hud && matchRoot(app)) || app.root;
  host.querySelector(`[data-sheet="${name}"]`)?.remove();
  host.insertAdjacentHTML('beforeend', `<div class="sheet-wrap${hud ? ' hud' : ''}" data-sheet="${name}"><div class="card sheet ah-sheet" role="dialog" aria-modal="true" aria-label="${name}">${body}</div></div>`);
  (host.querySelector(`[data-sheet="${name}"] .btn-primary`) as HTMLElement | null)?.focus({ preventScroll: true });
}
const velvetFace = `<span class="ah-stage ah-face" role="img" aria-label="Velvet"><span class="ah-portrait" style="background-image:url('${art('coach_velvet')}')"></span><em>Velvet</em></span>`;

function openIntro(app: PluginHost, id: string): void {
  const e = encOf(id);
  if (!e || !encounterUnlocked(app.data, id)) return;
  sheet(app, 'ah-intro', `<div class="ah-scene">${velvetFace}<blockquote class="ah-line-say">${esc(e.intro)}<cite>Velvet</cite></blockquote></div><h2>${esc(e.name)}</h2><p class="muted small center">You shoot first. Same rules and physics for both of us. No rating change.</p><button class="btn btn-primary" data-act="ah-enc-go:${id}">${icon('play')}Start the rack</button><button class="btn btn-ghost" data-act="close-sheet">Not now</button>`);
}
registerAction('ah-enc', (app, [id]) => openIntro(app, id));

registerAction('ah-enc-go', (app, [id, mode]) => {
  const e = encOf(id);
  if (!e?.snapshot || !encounterUnlocked(app.data, id)) return;
  app.root.querySelector('[data-sheet="ah-intro"]')?.remove();
  const stored = app.data.ext[LIVE_KEY] as { id?: string; live?: LiveMatch } | undefined;
  let live = mode === 'resume' && stored?.id === id ? reviveLive(stored.live, id) : null;
  if (live?.core.result) live = null;
  startEncounter(app, e as Enc & { snapshot: RackSnap }, live);
});

function startEncounter(app: PluginHost, e: Enc & { snapshot: RackSnap }, live: LiveMatch | null): void {
  if (!live) {
    delete app.data.ext[LIVE_KEY];
    app.persist();
  }
  app.startMatch({
    mode: 'versus',
    local: velvetLocal(e, {
      live,
      save(l) {
        app.data.ext[LIVE_KEY] = { id: e.id, live: l };
        app.persist();
      },
      onShot: captureShot,
      finish: (r) => onEncounterDone(app, e, r.won, r.last),
      onLeave() {
        app.leaveMatch();
        ahUi.tab = 'velvet';
        app.go('afterhours');
      },
    }),
  });
}

function onEncounterDone(app: PluginHost, e: Enc & { snapshot: RackSnap }, won: boolean, last: ReviewShot | null): void {
  const h = app as Host;
  if (last) h.lastShot = last;
  delete app.data.ext[LIVE_KEY];
  const back = `<button class="btn btn-ghost" data-act="ah-back:velvet">Back to After Hours</button>`;
  if (!won) {
    app.persist();
    sheet(app, 'ah-end', `<div class="ah-scene">${velvetFace}<blockquote class="ah-line-say">Not this time. The table's still there.<cite>Velvet</cite></blockquote></div><h2>${esc(e.name)}</h2><button class="btn btn-primary" data-act="ah-runback:${e.id}">${icon('retry')}Runback</button>${last ? `<button class="btn btn-secondary" data-act="review">${icon('target')}Review last shot</button>` : ''}${back}`, true);
    return;
  }
  const rw = commitEncounterWin(app.data, e.id);
  app.persist();
  ahUi.lvl = rw.levelUp ?? null;
  const first = rw.claimed.length > 0;
  const got = gained(rw, e.item);
  const nx = (ENCOUNTERS as Enc[]).find((x) => !vs(app.data).wins.includes(x.id) && encounterUnlocked(app.data, x.id));
  // V27 (META-13): a first win pays on the reward stage: rays and sparks behind Velvet, big item cards with Equip,
  // and the coins flying into a wallet chip; a replay keeps the plain sheet
  const after = app.data.coins;
  const before = Math.max(0, after - (first ? rw.coins : 0));
  const cards = got.map((id) => rewardCardHtml(app.data, id)).join('');
  sheet(
    app,
    'ah-end',
    `<div class="ah-scene">${velvetFace}<blockquote class="ah-line-say">${esc(e.win)}<cite>Velvet</cite></blockquote></div><h2>${esc(e.name)} cleared</h2>
    <div class="ah-chips center">${first ? `${rewardChips(rw)}${walletChipHtml(before)}` : '<span class="ah-chip done">Already won · no new reward</span>'}</div>${first && cards ? `<div class="ah-win-cards">${cards}</div>` : itemRows(app.data, got)}
    ${got[0] ? `<button class="btn btn-ghost btn-sm" data-act="ah-club:${got[0]}">${icon('club')}View in Club</button>` : ''}
    ${nx ? `<button class="btn btn-primary" data-act="ah-enc:${nx.id}">${icon('play')}Next: ${esc(nx.name)}</button>` : ''}<button class="btn ${nx ? 'btn-secondary' : 'btn-primary'}" data-act="ah-runback:${e.id}">${icon('retry')}Play again</button>${back}`,
    true,
  );
  if (first) winStage(app, before, after);
}
/** the stage motion on a first-win sheet (under Reduced Motion: the rays at rest and the total at once) */
function winStage(app: PluginHost, before: number, after: number): void {
  const host = matchRoot(app) || app.root;
  const sh = host.querySelector<HTMLElement>('[data-sheet="ah-end"] .ah-sheet');
  if (!sh) return;
  sh.classList.add('ah-win');
  const still = app.reducedMotion();
  stageBurst(host, sh.querySelector('.ah-face'), '#ffd27a', still);
  coinsIntoWallet(host, sh.querySelector('.ah-chips .coin'), sh, before, after, still ? 0 : 420);
}
registerAction('ah-runback', (app, [id]) => {
  const e = encOf(id);
  if (!e?.snapshot) return;
  matchRoot(app)?.querySelector('[data-sheet="ah-end"]')?.remove();
  startEncounter(app, e as Enc & { snapshot: RackSnap }, null);
});

// ---------------------------------------------------------------- shared actions
function leaveTo(app: PluginHost, screen: string): void {
  app.sandboxOwner = null;
  app.leaveMatch();
  app.go(screen);
}
registerAction('ah-back', (app, [tab]) => {
  if (tab === 'velvet' || tab === 'board' || tab === 'lines') ahUi.tab = tab;
  leaveTo(app, tab === 'shots' ? 'ah-shots' : 'afterhours');
});
registerAction('ah-tab', (app, [t]) => {
  if (t === 'lines' || t === 'board' || t === 'velvet') ahUi.tab = t;
  app.render();
});
registerAction('ah-line', (app, [id]) => playLine(app, id));
registerAction('ah-slot', (app, [card, k]) => {
  const c = BOARD_CARDS.find((x) => x.id === card);
  const i = Number(k);
  if (c && i >= 0 && i < 3) playLine(app, c.layouts[i], card, i);
});
registerAction('ah-go', (app, [kind, id, card, slot]) => {
  if (kind === 'encounter') {
    ahUi.tab = 'velvet';
    if (app.screen !== 'afterhours') app.go('afterhours');
    else app.render();
    openIntro(app, id);
  } else playLine(app, id, kind === 'board' ? card : undefined, kind === 'board' ? Number(slot) : undefined);
});
registerAction('ah-info', (app) =>
  sheet(app, 'ah-info', `<h2>How After Hours works</h2><ul class="ah-rules"><li><b>Bronze</b> a legal pot into the marked pocket.</li><li><b>Silver</b> also leave the white inside the teal zone.</li><li><b>Gold</b> leave it inside the amber zone.</li><li>A scratch or foul earns no medal. Bank shots must touch a cushion first.</li><li>Rewards pay once per milestone. Retry as often as you like.</li></ul><button class="btn btn-primary" data-act="close-sheet">Got it</button>`),
);
registerAction('ah-equip', (app, [id]) => {
  const next = equip(app.data, id);
  if (next === app.data) return;
  app.data = next;
  app.persist();
  const it = item(id);
  app.toast(`${it?.name ?? 'Item'} equipped. You will see it in your next rack.`);
  const host = matchRoot(app);
  if (host) host.querySelectorAll(`[data-act="ah-equip:${id}"]`).forEach((b) => (b.outerHTML = `<span class="chip open sm">${icon('check')}Equipped</span>`));
  else app.render();
});
registerAction('ah-club', (app, [id]) => {
  const it = item(id);
  const h = app as Host;
  if (it) h.clubUi = { tab: 'locker', sel: id, filter: lockerGroup(it.slot) };
  leaveTo(app, 'club');
});
registerAction('ah-why', (app, [id]) => app.toast(v11BuyBlock(app.data, id) ?? item(id)?.earn?.text ?? 'Earn it in After Hours.'));

// ---------------------------------------------------------------- Saved Shots
const rowOf = (c: SavedShot) => c as SavedShot & { id: number };
function clipThumb(c: SavedShot): string {
  const w = c.p.find((b) => !b[0]);
  return shotTable(c.p.filter((b) => b[0]).map((b) => [b[0], b[1] / 10, b[2] / 10] as [number, number, number]), w ? [w[1] / 10, w[2] / 10] : null, c.z ? [c.z[0] / 10, c.z[1] / 10] : null, 'Table when you shot, with the amber ring where the white finished');
}
export function shotsScreen(app: PluginHost): string {
  const s = app.data;
  const clips = vs(s).shots;
  const cards = [0, 1, 2, 3]
    .map((i) => {
      const c = clips[i];
      if (!c) return `<section class="card ah-clip empty"><span class="ah-clip-ghost" aria-hidden="true">${ghostTable()}</span><b>Empty slot ${i + 1}</b><small class="muted">Open Shot Review after a rack and tap Save Shot.</small></section>`;
      const bad = clipProblem(c);
      const k = rowOf(c);
      const pow = c.s[1] / 10;
      return `<section class="card ah-clip${bad ? ' bad' : ''}" aria-label="Saved shot ${i + 1}">${bad ? '' : `<span class="ah-clip-fr">${clipThumb(c)}<em class="ah-clip-n tnum">${i + 1}/4</em></span>`}<div class="ah-clip-t"><b>${esc(c.l || 'Saved shot')}</b><small class="tnum">${bad ? esc(bad) : `Shot #${k.id} · Power ${Math.round(pow)}% · white ${c.z ? `ended at ${Math.round(c.z[0] / 10)}, ${Math.round(c.z[1] / 10)}` : 'dropped'}`}</small></div>
        <div class="ah-clip-b">${bad ? '' : `<button class="btn btn-primary btn-sm" data-act="ah-try:${k.id}">${icon('play')}Try This Shot</button>`}<button class="btn btn-ghost btn-sm" data-act="ah-del:${k.id}"><span aria-hidden="true">&times;</span>Delete Shot</button></div></section>`;
    })
    .join('');
  return `<div class="screen ah-shots has-nav"><div class="column">${screenHeader({ title: 'Saved Shots', back: 'nav:afterhours' })}<p class="ah-sub">Keep up to four shots to retake. Practice pays nothing and never touches your rack.</p>${cards}</div>${bottomNav('play')}</div>`;
}
registerScreen('ah-shots', { render: shotsScreen, tab: 'play' });
const clipById = (app: PluginHost, id: string) => vs(app.data).shots.find((c) => String(rowOf(c).id) === id);

registerAction('ah-try', (app, [id]) => {
  const c = clipById(app, id);
  if (!c || clipProblem(c)) return;
  ahUi.clip = c;
  app.sandboxOwner = {
    onResult(r) {
      const cmp = compareEnds(c, r.post);
      showStrip(app, `<div class="ah-strip hud try" role="status" aria-live="polite"><div class="as-main"><span class="as-msg">${esc(cmp.text)}</span><button class="as-x" data-act="ah-dismiss" aria-label="Hide result"><span aria-hidden="true">&times;</span></button></div><small class="as-obj">Practice only: no coins, no XP.</small><div class="as-row"><div class="as-btns"><button class="btn btn-primary btn-sm" data-act="retry">${icon('retry')}Try again</button><button class="btn btn-secondary btn-sm" data-act="ah-back:shots">Saved Shots</button></div></div></div>`);
    },
    onExit() {
      app.sandboxOwner = null;
      app.go('ah-shots');
    },
  };
  app.startMatch({ mode: 'sandbox', sandbox: { lesson: restoreLesson(c), title: 'Try This Shot', subtitle: 'Saved Shots · practice, no payout', leaveLabel: 'Back to Saved Shots', delay: 60 } });
});
registerAction('ah-del', (app, [id]) => {
  if (clipById(app, id)) sheet(app, 'ah-del', `<h2>Delete this shot?</h2><p class="center muted">Only this saved clip is removed. This cannot be undone.</p><button class="btn btn-primary" data-act="ah-del-yes:${id}">Delete Shot</button><button class="btn btn-ghost" data-act="close-sheet">Keep it</button>`);
});
registerAction('ah-del-yes', (app, [id]) => {
  const c = clipById(app, id);
  if (c && deleteShot(app.data, rowOf(c).id)) app.persist();
  app.root.querySelector('[data-sheet="ah-del"]')?.remove();
  app.render();
});

/** Save Shot (from Shot Review): empty slot, or an explicit replacement when four are saved */
function saveHost(app: PluginHost): HTMLElement {
  return (app.root.querySelector('[data-sheet="review"]')?.parentElement as HTMLElement | null) ?? app.root;
}
function saveSheet(app: PluginHost, body: string): void {
  const host = saveHost(app);
  host.querySelector('[data-sheet="ah-save"]')?.remove();
  host.insertAdjacentHTML('beforeend', `<div class="sheet-wrap hud" data-sheet="ah-save"><div class="card sheet ah-sheet" role="dialog" aria-modal="true" aria-label="Save Shot">${body}</div></div>`);
}
registerAction('ah-save-shot', (app) => {
  const clip = shotForReview((app as Host).lastShot ?? null);
  if (!clip) return saveSheet(app, `<h2>This shot can't be saved</h2><p class="center muted">Only a player stroke from a rack on the current table engine can be replayed exactly. Breaks and practice drills are not saved.</p><button class="btn btn-primary" data-act="ah-save-x">OK</button>`);
  ahUi.clip = clip;
  const have = vs(app.data).shots;
  if (have.length < 4) return saveDone(app, addShot(app.data, clip));
  saveSheet(app, `<h2>Four shots are saved</h2><p class="center muted">Choose one to replace, or cancel.</p>${have.map((c) => `<button class="btn btn-secondary ah-rep" data-act="ah-save-rep:${rowOf(c).id}"><span>${esc(c.l || 'Saved shot')}</span><small>Replace</small></button>`).join('')}<button class="btn btn-ghost" data-act="ah-save-x">Cancel</button>`);
});
function saveDone(app: PluginHost, id: number): void {
  if (!id) return saveSheet(app, `<h2>Could not save</h2><p class="center muted">That shot could not be stored. Your saved shots are unchanged.</p><button class="btn btn-primary" data-act="ah-save-x">OK</button>`);
  app.persist();
  saveSheet(app, `<h2>Shot saved</h2><p class="center muted">Find it under After Hours, Saved Shots. Saving pays nothing.</p><button class="btn btn-primary" data-act="ah-save-x">Done</button>`);
}
registerAction('ah-save-rep', (app, [id]) => {
  if (!ahUi.clip) return;
  const old = clipById(app, id);
  saveDone(app, old ? addShot(app.data, ahUi.clip, rowOf(old).id) : 0);
});
registerAction('ah-save-x', (app) => void saveHost(app).querySelector('[data-sheet="ah-save"]')?.remove());
