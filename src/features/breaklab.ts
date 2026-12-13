/**
 * Break Lab (V8): practise the opening break on a complete, seeded standard rack.
 *
 * - Six authored presets (power control, centre-ball accuracy, cue-ball control, different legal
 *   starting positions), each with a fixed rack seed and a cue-ball start or allowed zone.
 * - The break is played through the normal match controller (same cloth, physics and judge) and
 *   read straight from the real judgement: legal break, pots (and the 8), scratch, balls left and a
 *   table-spread measure (mean nearest-neighbour distance in ball diameters).
 * - Best per preset is kept only for a legal, scratch-free break: more pots first, then spread;
 *   a tie keeps the earlier best. Stored in s.ext.breaklab (validated on read).
 * - No payouts, technique marks, Tour points or rank credit: nothing here settles anything.
 */
import { registerScreen, registerAction, type PluginHost } from '../ui/plugins';
import type { SaveData, LiveMatch } from '../game/save';
import type { BreakShot, StartOpts } from '../game/controller';
import { newRack, beginShot, resolveShot, placeCueBall, type MatchCore } from '../core/match';
import { run, cloneBalls, type Ball, type SimEvent, type Strike } from '../core/physics';
import type { Judgement } from '../core/rules';
import { PHY, FOOT_SPOT, HEAD_STRING } from '../core/table';
import { rival } from '../game/data';
import { icon } from '../ui/icons';
import { esc, screenHeader, bottomNav } from '../ui/screens';
import { tableSvg, ballSvg } from './afterhours-art';
import { ruleChips } from './v22-kit';
import './breaklab.css';

const { R, W, H } = PHY;
const D = 2 * R;

export interface Preset {
  id: string;
  name: string;
  /** one-line goal */
  goal: string;
  focus: 'Power control' | 'Centre-ball accuracy' | 'Cue-ball control' | 'Starting position';
  /** cue ball start */
  start: { x: number; y: number };
  /** allowed circle for the cue ball (r 0 = fixed start); absent = anywhere behind the head string */
  zone?: { x: number; y: number; r: number };
  seed: number;
  /** did this break meet the preset's goal (shown as a line, never rewarded) */
  met(r: BreakReport): boolean;
}

export const PRESETS: Preset[] = [
  {
    id: 'centre',
    name: 'Centre Break',
    goal: 'Fixed spot, centre ball, full on the head ball: make it legal.',
    focus: 'Centre-ball accuracy',
    start: { x: HEAD_STRING - 44, y: H / 2 },
    zone: { x: HEAD_STRING - 44, y: H / 2, r: 0 },
    seed: 81101,
    met: (r) => r.legal && !r.scratch,
  },
  {
    id: 'soft',
    name: 'Soft Touch',
    goal: 'A legal break at 65% power or less: control beats brute force.',
    focus: 'Power control',
    start: { x: HEAD_STRING - 50, y: H / 2 },
    zone: { x: HEAD_STRING - 50, y: H / 2, r: 30 },
    seed: 81102,
    met: (r) => r.legal && !r.scratch && r.pow <= 0.65,
  },
  {
    id: 'stun',
    name: 'Stun Break',
    goal: 'Park the cue ball within four ball widths of the table centre.',
    focus: 'Cue-ball control',
    start: { x: HEAD_STRING - 40, y: H / 2 },
    zone: { x: HEAD_STRING - 40, y: H / 2, r: 24 },
    seed: 81103,
    met: (r) => !r.scratch && r.cueCentre !== null && r.cueCentre <= 4,
  },
  {
    id: 'rail-top',
    name: 'Side-Rail Break',
    goal: 'Break from near the cushion and drive the second ball into the rack.',
    focus: 'Starting position',
    start: { x: HEAD_STRING - 60, y: 66 },
    zone: { x: HEAD_STRING - 60, y: 70, r: 40 },
    seed: 81104,
    met: (r) => r.legal && !r.scratch,
  },
  {
    id: 'rail-bottom',
    name: 'Opposite Rail',
    goal: 'The same idea from the other cushion: legal, no scratch, one ball down.',
    focus: 'Starting position',
    start: { x: HEAD_STRING - 60, y: H - 66 },
    zone: { x: HEAD_STRING - 60, y: H - 70, r: 40 },
    seed: 81105,
    met: (r) => r.legal && !r.scratch && r.potted >= 1,
  },
  {
    id: 'open',
    name: 'Open Kitchen',
    goal: 'Anywhere behind the line, full power allowed: find your best break.',
    focus: 'Power control',
    start: { x: HEAD_STRING - 40, y: H / 2 },
    seed: 81106,
    met: (r) => r.legal && !r.scratch && r.potted >= 2,
  },
];

export function preset(id: string): Preset | undefined {
  return PRESETS.find((p) => p.id === id);
}

/** the break inputs a player chooses: cue ball spot, aim, power and spin */
export interface BreakInput {
  x: number;
  y: number;
  ang: number;
  pow: number;
  a: number;
  b: number;
}

/** what the read-out shows (and what is stored for Last / Best) */
export interface BreakReport {
  preset: string;
  /** the judge's legal break (a scratch makes it a foul) */
  legal: boolean;
  scratch: boolean;
  /** the cue ball touched a ball */
  contact: boolean;
  /** object balls potted, the 8 included */
  potted: number;
  eight: boolean;
  /** object balls left on the table after the judge settled the break (a respotted 8 counts) */
  remaining: number;
  /** mean nearest-neighbour distance of remaining object balls, in ball diameters; null below 2 balls */
  spread: number | null;
  /** object balls that reached a cushion */
  rails: number;
  /** the head ball was the first ball hit */
  head: boolean;
  /** cue ball distance from the table centre, in ball diameters (null after a scratch) */
  cueCentre: number | null;
  pow: number;
  input: BreakInput;
  at: number;
}

// ---------------------------------------------------------------- measurement (pure)
/** mean nearest-neighbour distance between remaining object balls, in ball diameters */
export function tableSpread(post: Ball[]): number | null {
  const obj = post.filter((b) => b.on && b.n !== 0);
  if (obj.length < 2) return null;
  let sum = 0;
  for (const a of obj) {
    let best = Infinity;
    for (const b of obj) {
      if (a === b) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < best) best = d;
    }
    sum += best;
  }
  return sum / obj.length / D;
}

/** the apex (head) ball of a racked table: the object ball nearest the foot spot */
export function headBall(pre: Ball[]): number {
  let best = -1;
  let bd = Infinity;
  for (const b of pre) {
    if (!b.on || b.n === 0) continue;
    const d = Math.hypot(b.x - FOOT_SPOT.x, b.y - FOOT_SPOT.y);
    if (d < bd) {
      bd = d;
      best = b.n;
    }
  }
  return best;
}

export function breakReport(presetId: string, shot: { pre: Ball[]; post: Ball[]; events: SimEvent[]; judgement: Judgement; strike: Strike; cue: { x: number; y: number } }, at = Date.now()): BreakReport {
  const j = shot.judgement;
  const rails = new Set<number>();
  for (const e of shot.events) if (e.t === 'cu' && e.a !== 0) rails.add(e.a);
  const cue = shot.post[0];
  return {
    preset: presetId,
    legal: j.legalBreak,
    scratch: j.scratched,
    contact: j.firstContact >= 0,
    potted: j.potted.length,
    eight: j.potted.includes(8),
    remaining: shot.post.filter((b) => b.on && b.n !== 0).length,
    spread: tableSpread(shot.post),
    rails: rails.size,
    head: j.firstContact >= 0 && j.firstContact === headBall(shot.pre),
    cueCentre: j.scratched || !cue.on ? null : Math.hypot(cue.x - W / 2, cue.y - H / 2) / D,
    pow: shot.strike.pow,
    input: { x: shot.cue.x, y: shot.cue.y, ang: shot.strike.ang, pow: shot.strike.pow, a: shot.strike.a, b: shot.strike.b },
    at,
  };
}

/** only a legal, scratch-free break can be a best */
export function eligible(r: BreakReport): boolean {
  return r.legal && !r.scratch;
}

/** strictly better: more pots first, then a wider spread (not measured ranks lowest); ties keep the earlier best */
export function better(a: BreakReport, b: BreakReport | null | undefined): boolean {
  if (!eligible(a)) return false;
  if (!b) return true;
  if (a.potted !== b.potted) return a.potted > b.potted;
  return (a.spread ?? -1) > (b.spread ?? -1);
}

/** at most one measured suggestion (null when there is nothing specific to say) */
export function suggestion(r: BreakReport): string | null {
  if (r.scratch) return 'A touch of draw or less power keeps the cue ball out of the pockets.';
  if (!r.contact) return 'The cue ball missed the rack: aim at the head ball.';
  if (!r.legal) {
    if (r.pow < 0.6) return `Only ${r.rails} ${r.rails === 1 ? 'ball' : 'balls'} reached a cushion (four are needed): more power opens the rack.`;
    return `Only ${r.rails} ${r.rails === 1 ? 'ball' : 'balls'} reached a cushion: hit the head ball fuller so the force goes into the rack.`;
  }
  if (r.potted === 0) {
    if (!r.head) return 'The head ball was not hit first: a full hit on it spreads the rack and usually drops a ball.';
    if (r.pow < 0.85) return 'Legal but dry: a little more power usually drops a ball.';
    return null;
  }
  if (r.spread !== null && r.spread < 1.6) return 'The balls stayed bunched: a fuller hit on the head ball spreads them more.';
  return null;
}

// ---------------------------------------------------------------- the rack (pure, for tests and the table)
/** the seeded standard rack for a preset, cue ball on the preset's start spot */
export function presetRack(p: Preset): MatchCore {
  const m = newRack(`bl-${p.id}`, p.seed, 0, 0);
  placeCueBall(m, p.start.x, p.start.y);
  return m;
}

/** keep a cue ball spot inside the preset zone (the same rule the table applies) */
export function clampToZone(p: Preset, x: number, y: number): { x: number; y: number } {
  const z = p.zone;
  if (!z) return { x, y };
  const d = Math.hypot(x - z.x, y - z.y);
  if (d <= z.r) return { x, y };
  if (z.r <= 0 || d === 0) return { x: z.x, y: z.y };
  return { x: z.x + ((x - z.x) * z.r) / d, y: z.y + ((y - z.y) * z.r) / d };
}

/** play one break headless through the same core path the table uses */
export function simulateBreak(p: Preset, input: BreakInput): BreakReport {
  const m = presetRack(p);
  const z = clampToZone(p, input.x, input.y);
  placeCueBall(m, z.x, z.y);
  const strike: Strike = { ang: input.ang, pow: Math.max(0.02, Math.min(1, input.pow)), a: input.a, b: input.b };
  const cue = { x: m.balls[0].x, y: m.balls[0].y };
  beginShot(m, strike, { pocket8: -1, safety: false, bankPocket: -1 });
  const pre = cloneBalls(m.pending!.pre);
  const sim = run(m.balls);
  const j = resolveShot(m, sim);
  return breakReport(p.id, { pre, post: cloneBalls(m.balls), events: sim.events, judgement: j, strike, cue }, 0);
}

// ---------------------------------------------------------------- persistence (s.ext.breaklab)
export interface LabState {
  v: 1;
  best: Record<string, BreakReport>;
  last: Record<string, BreakReport>;
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function validReport(o: unknown, id: string): BreakReport | null {
  if (!o || typeof o !== 'object') return null;
  const r = o as Record<string, unknown>;
  const i = r.input as Record<string, unknown> | undefined;
  if (r.preset !== id || typeof r.legal !== 'boolean' || typeof r.scratch !== 'boolean' || typeof r.contact !== 'boolean' || typeof r.eight !== 'boolean' || typeof r.head !== 'boolean') return null;
  if (!num(r.potted) || !num(r.remaining) || !num(r.rails) || !num(r.pow) || !num(r.at)) return null;
  if (r.spread !== null && !num(r.spread)) return null;
  if (r.cueCentre !== null && !num(r.cueCentre)) return null;
  if (!i || !num(i.x) || !num(i.y) || !num(i.ang) || !num(i.pow) || !num(i.a) || !num(i.b)) return null;
  if (r.potted < 0 || r.potted > 15 || r.remaining < 0 || r.remaining > 15) return null;
  return r as unknown as BreakReport;
}

/** read s.ext.breaklab, dropping anything malformed or for an unknown preset */
export function readLab(s: SaveData): LabState {
  const raw = s.ext?.breaklab as Record<string, unknown> | undefined;
  const out: LabState = { v: 1, best: {}, last: {} };
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return out;
  for (const key of ['best', 'last'] as const) {
    const m = raw[key];
    if (!m || typeof m !== 'object') continue;
    for (const p of PRESETS) {
      const r = validReport((m as Record<string, unknown>)[p.id], p.id);
      if (r && (key === 'last' || eligible(r))) out[key][p.id] = r;
    }
  }
  return out;
}

/** record a break: always the Last; the Best only when strictly better and eligible */
export function recordBreak(st: LabState, r: BreakReport): { state: LabState; newBest: boolean; prevBest: BreakReport | null } {
  const prevBest = st.best[r.preset] ?? null;
  const newBest = better(r, prevBest);
  const state: LabState = { v: 1, best: { ...st.best }, last: { ...st.last, [r.preset]: r } };
  if (newBest) state.best[r.preset] = r;
  return { state, newBest, prevBest };
}

// ---------------------------------------------------------------- table
let current: { presetId: string } | null = null;

function startBreak(app: PluginHost, p: Preset, prefill?: BreakInput): void {
  const s = app.data;
  const core = presetRack(p);
  const rid = s.lastRival;
  const live: LiveMatch = { mode: 'breaklab', rivalId: rid, venueId: rival(rid).venue, cupId: null, pinAtStart: null, core, startedAt: Date.now() };
  current = { presetId: p.id };
  const opts: StartOpts = {
    mode: 'breaklab',
    local: {
      kind: 'breaklab',
      live,
      title: `Break Lab · ${p.name}`,
      subtitle: p.goal,
      leaveLabel: 'Back to Break Lab',
      toggles: [
        ['bl-retry', 'Retry'],
        ['bl-presets', 'Presets'],
      ],
      zone: p.zone,
      prefill,
      // a single break is never saved as a rack: nothing to resume, nothing to settle
      save: () => undefined,
      onBreak: (shot) => onBreak(app, p, shot),
      onLeave: () => {
        app.leaveMatch();
        app.go('breaklab');
      },
    },
  };
  app.startMatch(opts);
}

function onBreak(app: PluginHost, p: Preset, shot: BreakShot): void {
  const r = breakReport(p.id, shot);
  const res = recordBreak(readLab(app.data), r);
  app.data.ext.breaklab = res.state;
  app.persist();
  const ctl = app.ctl as { root?: HTMLElement } | null;
  const root = ctl?.root;
  if (!root) return;
  root.querySelector('.bl-sheet')?.remove();
  root.insertAdjacentHTML('beforeend', readoutHtml(p, r, res.state.best[p.id] ?? null, res.newBest));
  (root.querySelector('.bl-sheet [data-act="bl-retry"]') as HTMLElement | null)?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- html
const yes = (v: boolean) => (v ? 'Yes' : 'No');
function spreadText(v: number | null): string {
  return v === null ? 'not measured' : `${v.toFixed(2)} ball widths`;
}
function legalText(r: BreakReport): string {
  if (r.legal) return 'Yes';
  if (r.scratch) return 'No · scratch';
  if (!r.contact) return 'No · missed the rack';
  return 'No · under four balls to a cushion';
}
function pottedText(r: BreakReport): string {
  return `${r.potted}${r.eight ? (r.scratch ? ' · 8 dropped (respotted)' : ' · 8 dropped') : ''}`;
}

function compareRows(last: BreakReport | null, best: BreakReport | null): string {
  const cell = (r: BreakReport | null, f: (r: BreakReport) => string) => `<td class="tnum">${r ? esc(f(r)) : '–'}</td>`;
  const row = (label: string, f: (r: BreakReport) => string) => `<tr><th scope="row">${label}</th>${cell(last, f)}${cell(best, f)}</tr>`;
  return `<table class="bl-cmp"><thead><tr><th></th><th scope="col">Last</th><th scope="col">Best</th></tr></thead><tbody>
    ${row('Legal', (r) => yes(r.legal))}
    ${row('Potted', (r) => `${r.potted}${r.eight ? ' (8)' : ''}`)}
    ${row('Scratch', (r) => yes(r.scratch))}
    ${row('Spread', (r) => (r.spread === null ? 'not measured' : r.spread.toFixed(2)))}
    ${row('Power', (r) => `${Math.round(r.pow * 100)}%`)}
  </tbody></table>`;
}

function readoutHtml(p: Preset, r: BreakReport, best: BreakReport | null, newBest: boolean): string {
  const tip = suggestion(r);
  const goal = p.met(r);
  return `<section class="bl-sheet card hud" role="dialog" aria-modal="false" aria-label="Break read-out">
    <div class="bl-top"><span class="bl-verdict ${r.legal ? 'ok' : 'bad'}">${r.legal ? icon('check') : '✕'} ${r.legal ? 'Legal break' : 'Not a legal break'}</span>${newBest ? '<span class="chip gold sm">New best</span>' : ''}</div>
    <dl class="bl-stats">
      <div><dt>Legal break</dt><dd>${legalText(r)}</dd></div>
      <div><dt>Potted</dt><dd class="tnum">${pottedText(r)}</dd></div>
      <div><dt>Scratch</dt><dd>${yes(r.scratch)}</dd></div>
      <div><dt>Left on table</dt><dd class="tnum">${r.remaining}</dd></div>
      <div class="bl-spread"><dt>Table spread</dt><dd class="tnum">${spreadText(r.spread)}</dd></div>
    </dl>
    <p class="bl-goal"><b>Goal ${goal ? 'met' : 'not yet'}</b> · ${esc(p.goal)}</p>
    ${compareRows(r, best)}
    ${tip ? `<p class="bl-tip" role="note">${esc(tip)}</p>` : ''}
    ${!eligible(r) ? '<p class="muted small bl-note">Only a legal, scratch-free break can be saved as your best.</p>' : ''}
    <div class="bl-acts"><button class="btn btn-primary" data-act="bl-retry">${icon('retry')}Retry</button><button class="btn btn-secondary" data-act="bl-presets">New preset</button></div>
  </section>`;
}

/** V22: each preset's setup as a small table: the seeded rack, the cue ball spot, its zone and the head string */
let diagN = 0;
export function presetDiagram(p: Preset): string {
  const m = presetRack(p);
  const clip = `bld${++diagN}`;
  const rk = m.balls.filter((b) => b.n !== 0 && b.on);
  const rack = rk.map((b) => ballSvg(b.n, b.x, b.y, clip, R * 1.15)).join('');
  const cue = p.start;
  const z = p.zone;
  const zone = z
    ? z.r > 0
      ? `<circle cx="${z.x}" cy="${z.y}" r="${z.r + R}" fill="rgba(73,228,210,.18)" stroke="#49e4d2" stroke-width="4" stroke-dasharray="9 7"/>`
      : ''
    : `<rect x="4" y="4" width="${HEAD_STRING - 8}" height="${H - 8}" rx="8" fill="rgba(73,228,210,.12)" stroke="#49e4d2" stroke-width="4" stroke-dasharray="9 7"/>`;
  const head = `<path d="M${HEAD_STRING} 0V${H}" stroke="#fff" stroke-opacity=".28" stroke-width="3" stroke-dasharray="10 10"/>`;
  const apex = rk.reduce((a, b) => (b.x < a.x ? b : a), rk[0]);
  const aim = apex ? `<path d="M${cue.x + R * 1.6} ${cue.y}L${apex.x - R * 2} ${apex.y + (cue.y - apex.y) * 0.08}" stroke="#ffc45f" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 12"/>` : '';
  return tableSvg(`${zone}${head}${aim}${rack}${ballSvg(0, cue.x, cue.y, clip, R * 1.3)}`, { cls: 'bl-diag', label: `${p.name} setup`, clip });
}

const LAB_CHIPS = [
  { ic: 'cue', t: 'Full seeded rack' },
  { ic: 'target', t: 'Place, aim, shoot' },
  { ic: 'shield', t: 'Practice only' },
  { ic: 'star', t: 'Best legal break kept' },
];

function labScreen(app: PluginHost): string {
  const st = readLab(app.data);
  const top = screenHeader({ title: 'Break Lab', back: 'nav:academy' });
  const cards = PRESETS.map((p) => {
    const b = st.best[p.id];
    const l = st.last[p.id];
    const best = b ? `Best: ${b.potted} potted${b.eight ? ' (8)' : ''} · spread ${b.spread === null ? 'not measured' : b.spread.toFixed(2)}` : 'No best yet · set the first';
    return `<button class="card bl-preset" data-act="bl-start:${p.id}">
      <span class="bl-p-diag" aria-hidden="true">${presetDiagram(p)}</span>
      <span class="bl-p-head"><span class="kicker">${esc(p.focus)}</span><b>${esc(p.name)}</b></span>
      <small class="bl-p-goal">${esc(p.goal)}</small>
      <small class="bl-p-best tnum">${esc(best)}${l && l !== b ? ` · last ${l.legal ? 'legal' : 'not legal'}${l.scratch ? ', scratch' : ''}` : ''}</small>
      ${icon('play')}
    </button>`;
  }).join('');
  return `<div class="screen breaklab has-nav">${top}<div class="column">
    <section class="card bl-intro">${ruleChips(LAB_CHIPS, '<p>Practise the opening break on a full, seeded rack. Set the cue ball behind the line, aim, choose power and spin, then shoot. Same cloth, rules and physics as a real rack.</p><p>Practice only: no coins, XP, technique marks, Tour points or rank. Your best per preset is kept for legal, scratch-free breaks.</p>', 'How Break Lab works')}</section>
    <div class="bl-list stagger">${cards}</div>
  </div>${bottomNav('play')}</div>`;
}

registerScreen('breaklab', { render: labScreen, tab: 'play', music: 'academy' });

registerAction('bl-open', (app) => app.go('breaklab'));
registerAction('bl-start', (app, args) => {
  const p = preset(args[0] ?? '');
  if (p) startBreak(app, p);
});
registerAction('bl-retry', (app) => {
  // one tap: same preset, same rack, the last setup restored
  const p = current ? preset(current.presetId) : undefined;
  if (!p) return app.go('breaklab');
  const last = readLab(app.data).last[p.id];
  const ctl = app.ctl as { phase?: string } | null;
  if (ctl && (ctl.phase === 'roll' || ctl.phase === 'stroke')) return;
  startBreak(app, p, last?.input);
});
registerAction('bl-presets', (app) => {
  app.leaveMatch();
  app.go('breaklab');
});
