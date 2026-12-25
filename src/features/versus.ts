/**
 * Local Versus (V8): untimed pass-and-play 8-ball for two people on one device.
 *
 * - Both sides use the normal human input path; the AI never runs for either side.
 * - After every change of turn a handoff card names the next player and holds the table until
 *   Continue; that gesture is consumed (the controller ignores input for a moment after release).
 * - The opening breaker alternates across consecutive racks (and into a rematch).
 * - One session lives in s.ext.versus (names, series, shared guide, score, current rack), validated
 *   on read. It never reads, writes or settles s.live, and earns nothing.
 */
import { registerScreen, registerAction, registerSlot, type PluginHost } from '../ui/plugins';
import type { SaveData, LiveMatch, GuideMode } from '../game/save';
import type { StartOpts, MatchController } from '../game/controller';
import { newRack, newStats, type MatchCore, type RackResult } from '../core/match';
import { ENGINE_VERSION } from '../core/table';
import { onEight } from '../core/rules';
import { icon } from '../ui/icons';
import { esc, screenHeader, modeTile, bottomNav } from '../ui/screens';
import { ruleChips } from './v22-kit';
import { item } from '../game/data';
import { cueSvg } from '../ui/cue';
import './versus.css';

export type SeriesLen = 1 | 3 | 5;
export const SERIES: SeriesLen[] = [1, 3, 5];
export const GUIDES: GuideMode[] = ['full', 'short', 'pro'];
export const NAME_MAX = 14;
const VENUE = 'neighborhood';

export interface RackLog {
  winner: 0 | 1;
  reason: RackResult['reason'];
  breaker: 0 | 1;
}

export interface VsSession {
  v: 1;
  id: string;
  names: [string, string];
  series: SeriesLen;
  guide: GuideMode;
  score: [number, number];
  /** racks finished in this series */
  rackNo: number;
  /** who broke the first rack of this series */
  firstBreaker: 0 | 1;
  seed: number;
  /** the rack in progress (null between racks) */
  live: LiveMatch | null;
  log: RackLog[];
  done: boolean;
  startedAt: number;
}

// ---------------------------------------------------------------- pure session rules
/** printable, short, no markup; empty falls back to the default */
export function sanitizeName(raw: unknown, fallback: string): string {
  const s = typeof raw === 'string' ? raw : '';
  const clean = s
    .replace(/[\u0000-\u001f\u007f<>&"'`\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX)
    .trim();
  return clean || fallback;
}

/** two clean names that can be told apart */
export function playerNames(a: unknown, b: unknown): [string, string] {
  const n1 = sanitizeName(a, 'Player 1');
  let n2 = sanitizeName(b, 'Player 2');
  if (n1.toLowerCase() === n2.toLowerCase()) n2 = n2 === 'Player 2' ? 'Player 2' : `${n2.slice(0, NAME_MAX - 2)} 2`;
  if (n1.toLowerCase() === n2.toLowerCase()) n2 = 'Player 2';
  return [n1, n2];
}

/** racks needed to win the series */
export function target(series: SeriesLen): number {
  return Math.floor(series / 2) + 1;
}

/** the opening breaker of rack `k` (0-based): alternates every rack */
export function breakerFor(sess: Pick<VsSession, 'firstBreaker'>, k: number): 0 | 1 {
  return ((sess.firstBreaker + k) % 2) as 0 | 1;
}

export function newSession(opts: { names: [string, string]; series: SeriesLen; guide: GuideMode; firstBreaker?: 0 | 1 }, now = Date.now()): VsSession {
  const seed = (now ^ Math.imul((now / 1000) | 0, 0x9e3779b1)) >>> 0;
  return {
    v: 1,
    id: `vs${now.toString(36)}`,
    names: playerNames(opts.names[0], opts.names[1]),
    series: SERIES.includes(opts.series) ? opts.series : 1,
    guide: GUIDES.includes(opts.guide) ? opts.guide : 'full',
    score: [0, 0],
    rackNo: 0,
    firstBreaker: opts.firstBreaker ?? 0,
    seed,
    live: null,
    log: [],
    done: false,
    startedAt: now,
  };
}

/** the rack to play now: the saved one, or a fresh rack with the right breaker */
export function rackFor(sess: VsSession, now = Date.now()): LiveMatch {
  // a saved rack (even one that ended before its result was counted: the table counts it on start)
  if (sess.live) return sess.live;
  const core = newRack(`${sess.id}-${sess.rackNo}`, sess.seed, sess.rackNo, breakerFor(sess, sess.rackNo));
  sess.live = { mode: 'versus', rivalId: 'local', venueId: VENUE, cupId: null, pinAtStart: null, core, startedAt: now };
  return sess.live;
}

/** a rack finished: count it once, then decide whether the series is over */
export function applyResult(sess: VsSession, live: LiveMatch): boolean {
  const r = live.core.result;
  if (!r || sess.done) return false;
  // only the rack the series is on, and only once (its id carries the rack number)
  if (live.core.id !== `${sess.id}-${sess.rackNo}` || sess.log.length !== sess.rackNo) return false;
  sess.score[r.winner]++;
  sess.log.push({ winner: r.winner, reason: r.reason, breaker: live.core.breaker });
  sess.rackNo++;
  sess.live = null;
  sess.done = sess.score[0] >= target(sess.series) || sess.score[1] >= target(sess.series);
  return true;
}

/** the same players, series and guide again; the break keeps alternating */
export function rematch(sess: VsSession, now = Date.now()): VsSession {
  const lastBreaker = sess.log.length ? sess.log[sess.log.length - 1].breaker : breakerFor(sess, Math.max(0, sess.rackNo - 1));
  return newSession({ names: sess.names, series: sess.series, guide: sess.guide, firstBreaker: (1 - lastBreaker) as 0 | 1 }, now);
}

/** a handoff card is due whenever the side to shoot is not the side that shot last */
export function needsHandoff(prev: number, side: number): boolean {
  return prev !== side;
}

// ---------------------------------------------------------------- persistence (s.ext.versus)
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const side = (v: unknown): v is 0 | 1 => v === 0 || v === 1;

function validBall(b: unknown, i: number): boolean {
  if (!b || typeof b !== 'object') return false;
  const o = b as Record<string, unknown>;
  return o.n === i && typeof o.on === 'boolean' && ['x', 'y', 'vx', 'vy', 'ux', 'uy', 'es', 'pk'].every((k) => o[k] === undefined || num(o[k])) && num(o.x) && num(o.y);
}
function validBalls(b: unknown): boolean {
  return Array.isArray(b) && b.length === 16 && b.every((x, i) => validBall(x, i));
}
function validRules(r: unknown): boolean {
  if (!r || typeof r !== 'object') return false;
  const o = r as Record<string, unknown>;
  const g = o.groups;
  const grp = (x: unknown) => x === null || x === 'solid' || x === 'stripe';
  return Array.isArray(g) && g.length === 2 && grp(g[0]) && grp(g[1]) && typeof o.open === 'boolean' && side(o.turn) && typeof o.isBreak === 'boolean' && ['none', 'kitchen', 'anywhere'].includes(o.bih as string) && (o.winner === -1 || side(o.winner));
}
/** a saved rack core, repaired where harmless; null when it cannot be trusted */
export function validCore(c: unknown): MatchCore | null {
  if (!c || typeof c !== 'object') return null;
  const o = c as Record<string, unknown>;
  if (o.engine !== ENGINE_VERSION || typeof o.id !== 'string' || !num(o.seed) || !num(o.rackNo) || !side(o.breaker) || !num(o.shotNo)) return null;
  if (!validBalls(o.balls) || !validRules(o.rules)) return null;
  const p = o.pending as Record<string, unknown> | null | undefined;
  if (p && (!validBalls(p.pre) || !validRules(p.rules) || !p.vec || !p.strike || !p.call)) return null;
  const res = o.result as Record<string, unknown> | null | undefined;
  if (res && !side(res.winner)) return null;
  const m = o as unknown as MatchCore;
  if (!m.stats || typeof m.stats !== 'object') m.stats = newStats();
  m.pending = p ? m.pending : null;
  m.result = res ? m.result : null;
  m.lastJudgement = m.lastJudgement ?? null;
  m.turnStartShot = num(m.turnStartShot) ? m.turnStartShot : 0;
  m.breakerOnlyTurn = typeof m.breakerOnlyTurn === 'boolean' ? m.breakerOnlyTurn : false;
  return m;
}

/** read the saved session (null when none or unreadable) */
export function readVersus(s: SaveData): VsSession | null {
  const raw = s.ext?.versus as Record<string, unknown> | undefined;
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return null;
  const names = raw.names;
  const score = raw.score;
  if (!Array.isArray(names) || names.length !== 2 || !Array.isArray(score) || score.length !== 2 || !score.every((x) => num(x) && x >= 0 && x <= 5)) return null;
  if (!SERIES.includes(raw.series as SeriesLen) || !GUIDES.includes(raw.guide as GuideMode) || !side(raw.firstBreaker) || !num(raw.seed) || !num(raw.rackNo) || typeof raw.id !== 'string') return null;
  const log = Array.isArray(raw.log) ? (raw.log as unknown[]).filter((l): l is RackLog => !!l && typeof l === 'object' && side((l as RackLog).winner) && side((l as RackLog).breaker) && typeof (l as RackLog).reason === 'string') : [];
  const sess: VsSession = {
    v: 1,
    id: raw.id,
    names: playerNames(names[0], names[1]),
    series: raw.series as SeriesLen,
    guide: raw.guide as GuideMode,
    score: [score[0] as number, score[1] as number],
    rackNo: raw.rackNo,
    firstBreaker: raw.firstBreaker,
    seed: raw.seed >>> 0,
    live: null,
    log,
    done: raw.done === true,
    startedAt: num(raw.startedAt) ? raw.startedAt : Date.now(),
  };
  const lv = raw.live as Record<string, unknown> | null | undefined;
  if (lv && typeof lv === 'object' && !sess.done) {
    const core = validCore(lv.core);
    // only the rack this series is on: anything else is dropped and the rack starts fresh
    if (core && core.id === `${sess.id}-${sess.rackNo}`) sess.live = { mode: 'versus', rivalId: 'local', venueId: VENUE, cupId: null, pinAtStart: null, core, startedAt: num(lv.startedAt) ? lv.startedAt : Date.now() };
  }
  return sess;
}

export function writeVersus(s: SaveData, sess: VsSession | null): void {
  if (sess) s.ext.versus = sess;
  else delete s.ext.versus;
}

/** a session worth offering Resume / Discard for */
export function resumable(sess: VsSession | null): sess is VsSession {
  return !!sess && !sess.done;
}

// ---------------------------------------------------------------- the table
let session: VsSession | null = null;
let lastSide = -1;

function ctlOf(app: PluginHost): MatchController | null {
  return (app.ctl as MatchController | null) ?? null;
}

function save(app: PluginHost): void {
  writeVersus(app.data, session);
  app.persist();
}

function scoreText(sess: VsSession): string {
  return sess.series === 1 ? 'Single rack' : `${sess.score[0]}–${sess.score[1]} · Bo${sess.series}`;
}

function playRack(app: PluginHost): void {
  const sess = session;
  if (!sess) return;
  const live = rackFor(sess);
  save(app);
  lastSide = -1;
  const opts: StartOpts = {
    mode: 'versus',
    local: {
      kind: 'versus',
      live,
      names: sess.names,
      leaveLabel: 'Leave · session stays saved',
      guide: () => sess.guide,
      setGuide: (g) => {
        sess.guide = g;
        save(app);
      },
      score: () => scoreText(sess),
      save: (l) => {
        if (session !== sess) return;
        sess.live = l;
        save(app);
      },
      onTurn: (sd) => onTurn(app, sd),
      finish: (l) => onFinish(app, l),
      onLeave: () => {
        app.leaveMatch();
        app.go('versus');
      },
    },
  };
  app.startMatch(opts);
}

function onTurn(app: PluginHost, sd: 0 | 1): void {
  const ctl = ctlOf(app);
  const sess = session;
  if (!ctl || !sess || !ctl.core) return;
  if (!needsHandoff(lastSide, sd)) return;
  lastSide = sd;
  ctl.hold(true);
  const c = ctl.core;
  const g = c.rules.groups[sd];
  const grp = c.rules.isBreak ? 'Opening break' : g ? (g === 'solid' ? 'Solids (1–7)' : 'Stripes (9–15)') : 'Open table';
  const notes: string[] = [];
  if (!c.rules.isBreak && c.rules.bih !== 'none') notes.push(c.rules.bih === 'kitchen' ? 'Ball in hand behind the line' : 'Ball in hand: place the cue ball anywhere');
  if (!c.rules.isBreak && onEight(c.rules, c.balls, sd)) notes.push('On the 8: call a pocket');
  ctl.root.querySelector('.vs-handoff')?.remove();
  ctl.root.insertAdjacentHTML(
    'beforeend',
    `<div class="vs-handoff hud" role="dialog" aria-modal="true" aria-labelledby="vs-ho-name">
      <div class="card vs-ho-card">
        <span class="kicker">${c.rules.isBreak ? 'To break' : 'Pass the device to'}</span>
        <h2 id="vs-ho-name"><span class="vs-tag">P${sd + 1}</span>${esc(sess.names[sd])}</h2>
        <p class="vs-ho-grp">${esc(grp)}${notes.length ? ` · <b>${esc(notes.join(' · '))}</b>` : ''}</p>
        <p class="vs-ho-score tnum">${esc(sess.names[0])} ${sess.score[0]} – ${sess.score[1]} ${esc(sess.names[1])}${sess.series > 1 ? ` · best of ${sess.series}` : ''}</p>
        <button class="btn btn-primary" data-act="vs-continue">${icon('play')}Continue as ${esc(sess.names[sd])}</button>
      </div>
    </div>`,
  );
  (ctl.root.querySelector('[data-act="vs-continue"]') as HTMLElement | null)?.focus({ preventScroll: true });
}

const REASON: Record<RackResult['reason'], (w: string, l: string) => string> = {
  '8-win': (w) => `${w} potted the 8`,
  'golden-break': (w) => `${w} dropped the 8 on the break`,
  'early-8': (_w, l) => `${l} potted the 8 too early`,
  'wrong-pocket': (_w, l) => `${l} put the 8 in the wrong pocket`,
  '8-on-foul': (_w, l) => `${l} potted the 8 on a foul`,
  conceded: (_w, l) => `${l} conceded`,
  restart: () => 'Rack restarted',
};

function onFinish(app: PluginHost, live: LiveMatch): void {
  const sess = session;
  const ctl = ctlOf(app);
  if (!sess) return;
  applyResult(sess, live);
  save(app);
  if (!ctl) return;
  ctl.root.querySelector('.vs-handoff')?.remove();
  ctl.root.querySelector('.vs-over')?.remove();
  setTimeout(() => ctl.root.insertAdjacentHTML('beforeend', overHtml(sess)), 0);
  setTimeout(() => (ctl.root.querySelector('.vs-over .btn-primary') as HTMLElement | null)?.focus({ preventScroll: true }), 30);
}

function overHtml(sess: VsSession): string {
  const last = sess.log[sess.log.length - 1];
  const w = last ? sess.names[last.winner] : '';
  const l = last ? sess.names[1 - last.winner] : '';
  const why = last ? REASON[last.reason]?.(w, l) ?? '' : '';
  const nextBreaker = sess.names[breakerFor(sess, sess.rackNo)];
  const champ = sess.done ? sess.names[sess.score[0] > sess.score[1] ? 0 : 1] : '';
  const summary = sess.done
    ? `<ol class="vs-sum">${sess.log.map((r, i) => `<li><span class="tnum">Rack ${i + 1}</span><span>${esc(sess.names[r.winner])}</span><small>${esc(REASON[r.reason]?.(sess.names[r.winner], sess.names[1 - r.winner]) ?? '')} · ${esc(sess.names[r.breaker])} broke</small></li>`).join('')}</ol>`
    : '';
  return `<div class="sheet-wrap hud vs-over" data-sheet="vs-over"><div class="card sheet" role="dialog" aria-modal="true" aria-label="${sess.done ? 'Series summary' : 'Rack over'}">
    <h2>${sess.done ? (sess.series === 1 ? `${esc(champ)} wins` : `${esc(champ)} takes the series`) : `${esc(w)} wins the rack`}</h2>
    <p class="vs-why">${esc(why)}</p>
    <div class="vs-board-big tnum" aria-label="Series score ${sess.score[0]} to ${sess.score[1]}"><span><small>P1</small><b>${esc(sess.names[0])}</b><i>${sess.score[0]}</i></span><span class="vs-dash">–</span><span><small>P2</small><b>${esc(sess.names[1])}</b><i>${sess.score[1]}</i></span></div>
    ${sess.series > 1 ? `<p class="muted small vs-fmt">Best of ${sess.series} · first to ${target(sess.series)}</p>` : ''}
    ${summary}
    <p class="muted small vs-free">Local play: nothing is earned or rated.</p>
    ${sess.done ? `<button class="btn btn-primary" data-act="vs-rematch">${icon('replay')}Rematch</button><button class="btn btn-secondary" data-act="vs-setup">New players or format</button>` : `<button class="btn btn-primary" data-act="vs-next">${icon('play')}Next rack · ${esc(nextBreaker)} breaks</button>`}
    <button class="btn btn-ghost" data-act="vs-home">Home</button>
  </div></div>`;
}

// ---------------------------------------------------------------- setup screen
function versusScreen(app: PluginHost): string {
  const saved = readVersus(app.data);
  const top = screenHeader({ title: 'Local Versus', back: 'nav:home' });
  const prev = saved;
  const n = prev?.names ?? ['Player 1', 'Player 2'];
  const ser = prev?.series ?? 1;
  const gd = prev?.guide ?? app.data.settings.guide;
  const resume = resumable(saved)
    ? `<section class="card vs-saved" aria-label="Saved session"><span class="kicker">Saved session</span><b>${esc(saved.names[0])} vs ${esc(saved.names[1])}</b><span class="tnum muted small">${saved.series === 1 ? 'Single rack' : `Best of ${saved.series} · ${saved.score[0]}–${saved.score[1]}`} · rack ${saved.rackNo + 1}${saved.live && saved.live.core.shotNo > 0 ? ' in progress' : ''}</span><div class="row"><button class="btn btn-primary" data-act="vs-resume">${icon('play')}Resume</button><button class="btn btn-ghost" data-act="vs-discard">Discard</button></div></section>`
    : '';
  const radio = (name: string, val: string, label: string, on: boolean) => `<label class="vs-opt"><input type="radio" name="${name}" value="${val}"${on ? ' checked' : ''}><span>${label}</span></label>`;
  return `<div class="screen vs-screen has-nav">${top}<div class="column">
    ${resume}
    <form class="card vs-setup" onsubmit="return false" aria-label="New local match">
      ${ruleChips(
        [
          { ic: 'club', t: '2 players' },
          { ic: 'rotate', t: 'Pass & play' },
          { ic: 'eight', t: 'Call the 8' },
          { ic: 'shield', t: 'No rewards' },
        ],
        '<p>Two players, one device. Untimed. Pass the device when the turn changes.</p><p>Player 1 breaks the first rack; the break alternates every rack. Fouls give ball in hand, the 8 must be called. Local play earns nothing and never touches your saved rack.</p>',
        'Local Versus rules',
      )}
      ${faceOff(app.data, n)}
      <fieldset class="vs-field"><legend>Series</legend><div class="vs-seg">${radio('vs-series', '1', 'Single rack', ser === 1)}${radio('vs-series', '3', 'Best of 3', ser === 3)}${radio('vs-series', '5', 'Best of 5', ser === 5)}</div></fieldset>
      <fieldset class="vs-field"><legend>Guide · shared by both players</legend><div class="vs-seg">${radio('vs-guide', 'full', 'Full', gd === 'full')}${radio('vs-guide', 'short', 'Short', gd === 'short')}${radio('vs-guide', 'pro', 'Pro', gd === 'pro')}</div><small class="muted">Same guide for both; change it at the table any time.</small></fieldset>
      <button class="btn btn-primary btn-lg" data-act="vs-start">${icon('play')}${resumable(saved) ? 'Start new (replaces saved)' : 'Start'}</button>
    </form>
  </div>${bottomNav('play')}</div>`;
}

/** V28: two facing player plates (P1 teal, P2 amber) around a brass VS stamp, plus the shared table cue */
function faceOff(s: SaveData, n: readonly string[]): string {
  const cue = s.equipped.cue ? item(s.equipped.cue) : undefined;
  const plate = (i: 0 | 1) => `<label class="vs-plate p${i + 1}"><span class="vs-ring" aria-hidden="true"><b>P${i + 1}</b></span><span class="vs-pk">${i ? 'Player 2' : 'Player 1 · breaks'}</span><input id="vs-n${i + 1}" type="text" maxlength="${NAME_MAX}" autocomplete="off" spellcheck="false" value="${esc(n[i])}" aria-label="Player ${i + 1} name"></label>`;
  return `<div class="vs-face" role="group" aria-label="Players">${plate(0)}<span class="vs-stamp" aria-hidden="true"><b>VS</b></span>${plate(1)}</div>${cue ? `<p class="vs-cue">${cueSvg(cue, 'cue-art vs-cue-art')}<span><small>Table cue · shared</small><b>${esc(cue.name)}</b></span></p>` : ''}`;
}

function readForm(app: PluginHost): { names: [string, string]; series: SeriesLen; guide: GuideMode } {
  const r = app.root;
  const v = (sel: string) => (r.querySelector(sel) as HTMLInputElement | null)?.value ?? '';
  const ser = Number(v('input[name="vs-series"]:checked')) as SeriesLen;
  const gd = v('input[name="vs-guide"]:checked') as GuideMode;
  return { names: playerNames(v('#vs-n1'), v('#vs-n2')), series: SERIES.includes(ser) ? ser : 1, guide: GUIDES.includes(gd) ? gd : 'full' };
}

registerScreen('versus', { render: versusScreen, tab: 'play' });

registerSlot('mode-versus', (s) => {
  const sv = readVersus(s);
  if (!resumable(sv)) return '';
  return modeTile({ act: 'vs-resume', ic: 'club', name: 'Versus', verb: `${sv.names[0]} vs ${sv.names[1]}`, state: sv.series === 1 ? 'Resume' : `Resume ${sv.score[0]}–${sv.score[1]}`, hot: true, cls: 'vs-home' });
});

registerAction('vs-open', (app) => app.go('versus'));
registerAction('vs-start', (app) => {
  const f = readForm(app);
  session = newSession(f);
  playRack(app);
});
registerAction('vs-resume', (app) => {
  const sv = readVersus(app.data);
  if (!resumable(sv)) {
    app.toast('No saved local match.');
    return app.go('versus');
  }
  session = sv;
  playRack(app);
});
registerAction('vs-discard', (app) => {
  session = null;
  writeVersus(app.data, null);
  app.persist();
  app.toast('Local match discarded.');
  app.render();
});
registerAction('vs-continue', (app) => {
  const ctl = ctlOf(app);
  if (!ctl) return;
  ctl.root.querySelector('.vs-handoff')?.remove();
  ctl.hold(false);
});
registerAction('vs-next', (app) => {
  if (!session || session.done) return app.go('versus');
  playRack(app);
});
registerAction('vs-rematch', (app) => {
  if (!session) return app.go('versus');
  session = rematch(session);
  playRack(app);
});
registerAction('vs-setup', (app) => {
  app.leaveMatch();
  app.go('versus');
});
registerAction('vs-home', (app) => {
  app.leaveMatch();
  app.go('home');
});
