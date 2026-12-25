/**
 * Table Workshop: build a one- or two-shot challenge, prove it with normal controls, share a code,
 * and play friends' tables offline. Self-registers with ui/plugins; touches no economy, Career,
 * Ranked or Daily state. Saved tables live in save.ext.workshop.
 */
import { toBlobUrl } from '../art';
import './workshop/workshop.css';
import { registerScreen, registerAction, registerSlot, registerHook, type PluginHost } from '../ui/plugins';
import { idleSlice } from '../ui/cue';
import { dismissSheet, swapSheet } from '../ui/fx';
import { whenIdle } from '../ui/idle-gate';
import { icon } from '../ui/icons';
import { esc, bottomNav, screenHeader, modeTile } from '../ui/screens';
import { PHY, POCKETS } from '../core/table';
import { canPlace, nearestFree, type Ball } from '../core/physics';
import { lessonBalls } from '../game/lessons';
import { lessonTarget } from '../game/data';
import { View, RAIL } from '../render/view';
import { bakeTable } from '../render/table';
import { tableLook } from '../render/look';
import { BALL_COLORS } from '../render/balls';
import type { SandboxResult } from '../game/controller';
import { KINDS, KIND_LABEL, KIND_HELP, LIMITS, cleanName, validate, toLesson, replay, encode, decode, verifyCode, readStore, MAX_ITEMS, type WTable, type WStroke, type WKind, type WStore, type WEntry } from './workshop/model';
import { STARTERS, type Starter } from './workshop/starters';

type Draft = Omit<WTable, 'sol'>;
const R = PHY.R;

const ui = {
  view: 'home' as 'home' | 'edit',
  sel: null as number | null,
  share: null as { code: string; name: string } | null,
  importText: '',
  importMsg: null as { ok: boolean; text: string } | null,
  importBusy: false,
  confirmDel: null as string | null,
  playing: null as null | { label: string; entryId?: string; starterId?: string; table: WTable },
};

// ---------------------------------------------------------------- storage
function store(app: PluginHost): WStore {
  return readStore(app.data.ext.workshop);
}
function save(app: PluginHost, s: WStore): void {
  app.data.ext.workshop = s;
  app.persist();
}
function defaultDraft(): Draft {
  return { name: 'My table', kind: 'pot', target: 1, pocket: 5, balls: [[0, 230, 220], [1, 640, 300], [9, 560, 120]] };
}
function draftOf(app: PluginHost): Draft {
  return store(app).draft ?? defaultDraft();
}
function setDraft(app: PluginHost, d: Draft): void {
  const s = store(app);
  s.draft = d;
  save(app, s);
}
function newId(): string {
  return `t${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}
function addEntry(app: PluginHost, code: string, source: WEntry['source']): WEntry {
  const s = store(app);
  const have = s.items.find((e) => e.code === code);
  if (have) return have;
  const e: WEntry = { id: newId(), code, source, added: Date.now(), clears: 0 };
  s.items.unshift(e);
  if (s.items.length > MAX_ITEMS) s.items.length = MAX_ITEMS;
  save(app, s);
  return e;
}

// ---------------------------------------------------------------- drawing
function drawBall(g: CanvasRenderingContext2D, n: number, x: number, y: number, alpha = 1): void {
  g.globalAlpha = alpha;
  g.beginPath();
  g.arc(x, y, R, 0, Math.PI * 2);
  const stripe = n >= 9;
  g.fillStyle = stripe ? '#f7f3e8' : BALL_COLORS[n];
  g.fill();
  if (stripe) {
    g.save();
    g.clip();
    g.fillStyle = BALL_COLORS[n];
    g.fillRect(x - R, y - R * 0.55, 2 * R, R * 1.1);
    g.restore();
  }
  // soft highlight
  const hl = g.createRadialGradient(x - R * 0.35, y - R * 0.4, 1, x, y, R);
  hl.addColorStop(0, 'rgba(255,255,255,0.55)');
  hl.addColorStop(0.4, 'rgba(255,255,255,0)');
  hl.addColorStop(1, 'rgba(0,0,0,0.25)');
  g.fillStyle = hl;
  g.beginPath();
  g.arc(x, y, R, 0, Math.PI * 2);
  g.fill();
  if (n > 0) {
    g.beginPath();
    g.arc(x, y, R * 0.45, 0, Math.PI * 2);
    g.fillStyle = '#fff';
    g.fill();
    g.fillStyle = '#151319';
    g.font = `800 ${R * 0.62}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(n), x, y + 0.6);
  }
  g.globalAlpha = 1;
}

/** marks shared by thumbnails and the editor: target ring, pocket, leave ring */
function drawMarks(g: CanvasRenderingContext2D, t: Draft, sel: number | null, k = 1): void {
  if (t.kind === 'leave' && t.zone) {
    g.setLineDash([7 * k, 6 * k]);
    g.lineWidth = 2.5 * k;
    g.strokeStyle = 'rgba(73,228,210,0.95)';
    g.fillStyle = 'rgba(73,228,210,0.12)';
    g.beginPath();
    g.arc(t.zone.x, t.zone.y, t.zone.r, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.setLineDash([]);
  }
  if (t.kind !== 'finish' && t.pocket >= 0 && t.pocket < 6) {
    const P = POCKETS[t.pocket];
    g.lineWidth = 3.5 * k;
    g.strokeStyle = 'rgba(255,196,95,0.95)';
    g.beginPath();
    g.arc(P.x, P.y, P.r + 7, 0, Math.PI * 2);
    g.stroke();
  }
  const tb = t.balls.find((b) => b[0] === t.target);
  if (tb) {
    g.lineWidth = 2.5 * k;
    g.strokeStyle = '#ffc45f';
    g.beginPath();
    g.arc(tb[1], tb[2], R + 5, 0, Math.PI * 2);
    g.stroke();
  }
  if (sel !== null) {
    const sb = t.balls.find((b) => b[0] === sel);
    if (sb) {
      g.lineWidth = 2 * k;
      g.strokeStyle = '#ffffff';
      g.setLineDash([4 * k, 4 * k]);
      g.beginPath();
      g.arc(sb[1], sb[2], R + 9, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
    }
  }
}

const THUMBS = new Map<string, string>();
let thumbTable: HTMLCanvasElement | null = null;
const thumbKey = (t: Draft): string => JSON.stringify([t.kind, t.balls, t.target, t.pocket, t.zone]);
const THUMB_S = 0.32;
function thumbCanvas(app: PluginHost, t: Draft): HTMLCanvasElement {
  const s = THUMB_S;
  const W = Math.round((PHY.W + 2 * RAIL) * s);
  const H = Math.round((PHY.H + 2 * RAIL) * s);
  thumbTable ??= bakeTable(s, tableLook(app.data, { trim: 'trim-classic' }));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.drawImage(thumbTable, 0, 0, W, H);
  g.setTransform(s, 0, 0, s, RAIL * s, RAIL * s);
  drawMarks(g, t, null, 1.4);
  for (const [n, x, y] of t.balls) drawBall(g, n, x, y);
  return c;
}
/** small landscape picture of a table, cached by layout */
function thumb(app: PluginHost, t: Draft): string {
  const key = thumbKey(t);
  const hit = THUMBS.get(key);
  if (hit) return hit;
  const c = thumbCanvas(app, t);
  let url = '';
  try {
    url = toBlobUrl(c.toDataURL('image/png'));
  } catch {
    url = '';
  }
  THUMBS.set(key, url);
  return url;
}

/**
 * V22 (item 7): the thumbnails (the table bake and ~10 PNG encodes, ~180 ms at 4x CPU) are built in idle time once
 * the menu is up, one per idle slice and encoded off the main thread, so the Workshop's first open finds them cached.
 */
let warming = false;
async function prewarmThumbs(app: PluginHost): Promise<void> {
  if (warming || typeof document === 'undefined') return;
  warming = true;
  try {
    const st = store(app);
    const list: Draft[] = [...STARTERS, ...st.items.flatMap((e) => {
      const d = decode(e.code);
      return d.ok ? [d.table] : [];
    })];
    for (const t of list) {
      const key = thumbKey(t);
      if (THUMBS.has(key)) continue;
      await idleSlice(thumbTable ? 8 : 14);
      if (THUMBS.has(key)) continue;
      const c = thumbCanvas(app, t);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
      if (blob && !THUMBS.has(key)) THUMBS.set(key, URL.createObjectURL(blob));
    }
  } catch {
    /* the screen bakes what is missing itself */
  } finally {
    warming = false;
  }
}
// V26 (PERF-2): only from the menus, and each step waits for the idle gate (idleSlice -> whenIdle)
registerHook('menu-idle', (p) => {
  if (typeof document !== 'undefined' && document.querySelector('.match')) return;
  whenIdle(() => void prewarmThumbs((p as { app: PluginHost }).app), 4);
});

// ---------------------------------------------------------------- pocket names as seen on screen
function pocketLabel(p: number, portrait: boolean): string {
  if (p < 0 || p > 5) return 'none';
  const v = new View();
  v.fit({ x: 0, y: 0, w: 1000, h: 1000 }, portrait);
  const P = POCKETS[p];
  const q = v.toScreen(P.x, P.y);
  const c = v.toScreen(PHY.W / 2, PHY.H / 2);
  const dx = q.x - c.x;
  const dy = q.y - c.y;
  if (P.corner) return `${dy < 0 ? 'top' : 'bottom'}-${dx < 0 ? 'left' : 'right'} corner`;
  return Math.abs(dx) < Math.abs(dy) ? `${dy < 0 ? 'top' : 'bottom'} side` : `${dx < 0 ? 'left' : 'right'} side`;
}
const isPortrait = () => window.innerHeight >= window.innerWidth;

// ---------------------------------------------------------------- screens
function top(title: string, back: string): string {
  return screenHeader({ title, back });
}
const kindChip = (k: WKind) => `<span class="ws-kind ws-kind-${k}">${esc(KIND_LABEL[k])}</span>`;

function homeView(app: PluginHost): string {
  const s = store(app);
  const draft = s.draft;
  const starters = STARTERS.map((t) => {
    const done = s.starters.includes(t.id);
    return `<article class="card ws-item">
      <img class="ws-thumb" src="${thumb(app, t)}" alt="${esc(t.name)} layout">
      <div class="ws-body"><div class="ws-row1"><b>${esc(t.name)}</b>${done ? `<span class="chip open sm">${icon('check')}Cleared</span>` : ''}</div>${kindChip(t.kind)}<small>${esc(t.blurb)}</small>
        <div class="ws-acts"><button class="btn btn-secondary btn-sm" data-act="ws-play:starter:${t.id}">${icon('play')}Play</button><button class="btn btn-ghost btn-sm" data-act="ws-copy:starter:${t.id}">Copy code</button></div></div>
    </article>`;
  }).join('');
  const mine = s.items
    .map((e) => {
      const d = decode(e.code);
      if (!d.ok) return '';
      const t = d.table;
      const del = ui.confirmDel === e.id;
      return `<article class="card ws-item">
        <img class="ws-thumb" src="${thumb(app, t)}" alt="${esc(t.name)} layout">
        <div class="ws-body"><div class="ws-row1"><b>${esc(t.name)}</b><span class="chip sm">${e.source === 'made' ? 'Made by you' : 'Imported'}</span></div>${kindChip(t.kind)}<small>${e.clears ? `Cleared ${e.clears}×` : 'Not cleared yet'}</small>
          <div class="ws-acts"><button class="btn btn-secondary btn-sm" data-act="ws-play:item:${esc(e.id)}">${icon('play')}Play</button><button class="btn btn-ghost btn-sm" data-act="ws-copy:item:${esc(e.id)}">Copy code</button><button class="btn btn-ghost btn-sm${del ? ' danger' : ''}" data-act="ws-del:${esc(e.id)}">${del ? 'Tap again to delete' : 'Delete'}</button></div></div>
      </article>`;
    })
    .join('');
  const msg = ui.importMsg ? `<p class="ws-msg ${ui.importMsg.ok ? 'ok' : 'bad'}" role="status">${esc(ui.importMsg.text)}</p>` : `<p class="ws-msg" role="status"></p>`;
  return `<div class="screen has-nav ws-screen"><div class="column">
    ${top('Table Workshop', 'nav:home')}
    <section class="card ws-hero">
      <span class="kicker">Build · prove · share</span>
      <h2>Make a shot a friend can play</h2>
      <p class="muted">Set up to six balls, pick a challenge, then sink it yourself to unlock a share code. Codes work offline, no account needed.</p>
      <div class="ws-hero-acts"><button class="btn btn-primary is-hero" data-act="ws-new">${icon('brush')}${draft ? 'Continue building' : 'Build a table'}</button>${draft ? `<button class="btn btn-ghost btn-sm" data-act="ws-new:fresh">Start a fresh table</button>` : ''}</div>
    </section>
    <h2 class="section-h">Play a friend's table</h2>
    <section class="card ws-import">
      <label for="ws-code" class="ws-label">Paste a table code</label>
      <div class="ws-code-row"><input id="ws-code" class="ws-code ws-code-in" type="text" inputmode="text" enterkeyhint="go" maxlength="${LIMITS.codeMax + 40}" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" placeholder="RW1-…" value="${esc(ui.importText)}"><button class="btn btn-secondary btn-sm ws-paste" type="button" data-act="ws-paste" aria-label="Paste a table code from the clipboard">Paste</button></div>
      <button class="btn btn-secondary" data-act="ws-import" ${ui.importBusy ? 'aria-disabled="true"' : ''}>${ui.importBusy ? 'Checking…' : 'Check and add table'}</button>
      ${msg}
    </section>
    <h2 class="section-h">My tables <small class="tnum">${s.items.length}/${MAX_ITEMS}</small></h2>
    ${mine || `<p class="muted small ws-empty">Tables you build or import appear here.</p>`}
    <h2 class="section-h">Starter challenges <small class="tnum">${s.starters.length}/${STARTERS.length}</small></h2>
    <div class="ws-list">${starters}</div>
  </div>${bottomNav('play')}</div>`;
}

function shareView(app: PluginHost, sh: { code: string; name: string }): string {
  const t = decode(sh.code);
  return `<div class="screen ws-screen"><div class="column">
    ${top('Share your table', 'ws-share-close')}
    <section class="card ws-share" aria-labelledby="ws-share-h">
      <span class="kicker">${icon('check')}Solved and verified</span>
      <h2 id="ws-share-h">${esc(sh.name)} is ready</h2>
      ${t.ok ? `<img class="ws-thumb" src="${thumb(app, t.table)}" alt="${esc(sh.name)} layout">` : ''}
      <p class="muted small" style="margin:0">Send this code to a friend. They paste it in Table Workshop to play it, even offline.</p>
      <label class="ws-label" for="ws-share-code">Share code</label>
      <textarea id="ws-share-code" class="ws-code ws-share-code" rows="4" readonly spellcheck="false">${esc(sh.code)}</textarea>
      <button class="btn btn-primary" data-act="ws-copy:code">Copy code</button>
      <p class="muted small" style="margin:0">Saved to My tables.</p>
      <div class="ws-acts"><button class="btn btn-secondary btn-sm" data-act="ws-edit">Keep editing</button><button class="btn btn-ghost btn-sm" data-act="ws-share-close">Done</button></div>
    </section>
  </div>${bottomNav('play')}</div>`;
}

function editView(app: PluginHost): string {
  const d = draftOf(app);
  if (ui.sel !== null && !d.balls.some((b) => b[0] === ui.sel)) ui.sel = null;
  const errs = validate(d);
  const portrait = isPortrait();
  const objs = d.balls.filter((b) => b[0] !== 0).map((b) => b[0]);
  const free = Array.from({ length: 15 }, (_, i) => i + 1).filter((n) => !objs.includes(n));
  const sel = ui.sel;
  const ballChip = (n: number, act: string, on = false) => `<button class="ws-ball${on ? ' on' : ''}" data-act="${act}" aria-label="${n === 0 ? 'Cue ball' : `Ball ${n}`}" aria-pressed="${on}" style="--bc:${BALL_COLORS[n]}"><span class="${n >= 9 ? 'st' : ''}">${n === 0 ? '' : n}</span></button>`;
  return `<div class="screen ws-screen ws-edit-screen"><div class="column ws-edit">
    ${top('Build a table', 'ws-home')}
    <div class="ws-stage">
      <div class="ws-canvas-wrap"><canvas class="ws-canvas" tabindex="0" role="application" aria-label="Table editor. Drag balls to move them, tap a pocket to mark it. Keyboard: N selects the next ball, arrow keys move it (Shift for fine steps), Delete removes it, T makes it the target, P picks the next pocket."></canvas></div>
      <p class="ws-status ${errs.length ? 'bad' : 'ok'}" role="status">${errs.length ? esc(errs[0]) : `Ready: ${esc(KIND_HELP[d.kind])}`}</p>
    </div>
    <div class="ws-panel">
      <section class="card ws-sec">
        <h3>Challenge</h3>
        <div class="seg ws-kinds" role="radiogroup" aria-label="Challenge type">${KINDS.map((k) => `<button role="radio" aria-checked="${d.kind === k}" class="${d.kind === k ? 'on' : ''}" data-act="ws-kind:${k}">${esc(KIND_LABEL[k])}</button>`).join('')}</div>
        <p class="muted small" style="margin:0">${esc(KIND_HELP[d.kind])}</p>
        <div class="ws-facts">
          <span>Target <b>${d.target}</b></span>
          ${d.kind !== 'finish' ? `<span>Pocket <b>${esc(pocketLabel(d.pocket, portrait))}</b></span>` : '<span>Then call the <b>8</b></span>'}
          ${d.kind === 'leave' && d.zone ? `<span class="ws-ring">Ring <button class="mini" data-act="ws-ring:-1" aria-label="Smaller ring">−</button><b class="tnum">${d.zone.r}</b><button class="mini" data-act="ws-ring:1" aria-label="Bigger ring">+</button></span>` : ''}
        </div>
        <p class="muted small" style="margin:0">Tap a pocket on the table to mark it${d.kind === 'leave' ? ', and drag the ring to where the cue ball should stop' : ''}.</p>
      </section>
      <section class="card ws-sec">
        <h3>Balls <small class="tnum">${objs.length}/${LIMITS.maxObjects}</small></h3>
        <div class="ws-balls" role="group" aria-label="Balls on the table">${ballChip(0, 'ws-sel:0', sel === 0)}${objs.map((n) => ballChip(n, `ws-sel:${n}`, sel === n)).join('')}</div>
        ${sel !== null ? `<div class="ws-selrow"><span class="muted small">${sel === 0 ? 'Cue ball' : `The ${sel}`} selected · arrows move it</span>${sel !== 0 ? `<button class="btn btn-ghost btn-sm" data-act="ws-target">Make target</button><button class="btn btn-ghost btn-sm" data-act="ws-remove">Remove</button>` : ''}</div>` : `<p class="muted small" style="margin:0">Tap a ball to select it.</p>`}
        ${objs.length < LIMITS.maxObjects ? `<details class="ws-add"><summary>Add a ball</summary><div class="ws-balls">${free.map((n) => ballChip(n, `ws-add:${n}`)).join('')}</div></details>` : ''}
      </section>
      <section class="card ws-sec">
        <label class="ws-label" for="ws-name">Table name</label>
        <input id="ws-name" class="ws-name" maxlength="${LIMITS.nameMax}" value="${esc(d.name)}" autocomplete="off">
      </section>
      <div class="ws-go">
        <button class="btn btn-primary" data-act="ws-solve" ${errs.length ? 'aria-disabled="true"' : ''}>${icon('play')}Sink it to share</button>
        <button class="btn btn-ghost btn-sm" data-act="ws-new:fresh">Reset layout</button>
      </div>
    </div>
  </div></div>`;
}

// ---------------------------------------------------------------- editor canvas
let editorCleanup: (() => void) | null = null;

function mountEditor(app: PluginHost): void {
  editorCleanup?.();
  editorCleanup = null;
  const cv = app.root.querySelector('.ws-canvas') as HTMLCanvasElement | null;
  const wrap = app.root.querySelector('.ws-canvas-wrap') as HTMLElement | null;
  if (!cv || !wrap) return;
  const g = cv.getContext('2d')!;
  const view = new View();
  let baked: HTMLCanvasElement | null = null;
  let bakedKey = '';
  const portrait = () => wrap.clientHeight > wrap.clientWidth * 1.05;
  const look = tableLook(app.data);
  const draw = () => {
    const d = draftOf(app);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
    }
    view.fit({ x: 4, y: 4, w: w - 8, h: h - 8 }, portrait());
    const key = `${view.s.toFixed(4)}|${dpr}`;
    if (key !== bakedKey) {
      baked = bakeTable(view.s * dpr, look);
      bakedKey = key;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    view.apply(g, dpr);
    g.drawImage(baked!, -RAIL, -RAIL, PHY.W + 2 * RAIL, PHY.H + 2 * RAIL);
    // head string, for reference
    g.strokeStyle = 'rgba(255,255,255,0.12)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(PHY.W / 4, 0);
    g.lineTo(PHY.W / 4, PHY.H);
    g.stroke();
    drawMarks(g, d, ui.sel, 1);
    for (const [n, x, y] of d.balls) drawBall(g, n, x, y);
  };
  const ballsOf = (d: Draft): Ball[] => lessonBalls(toLesson(d));
  /** place a ball at the closest legal integer spot */
  const settle = (d: Draft, n: number, x: number, y: number): [number, number] => {
    const B = ballsOf(d).map((b) => (b.n === n ? { ...b, on: false } : b));
    let p = canPlace(B, x, y, false) ? { x, y } : nearestFree(B, x, y, false);
    let px = Math.round(p.x);
    let py = Math.round(p.y);
    for (let k = 0; k < 8 && !canPlace(B, px, py, false); k++) {
      p = nearestFree(B, px + (k % 2 ? 1 : -1), py + (k % 3 ? 1 : -1), false);
      px = Math.round(p.x);
      py = Math.round(p.y);
    }
    return [px, py];
  };
  const pointer = (e: PointerEvent) => {
    const r = cv.getBoundingClientRect();
    return view.toTable(e.clientX - r.left, e.clientY - r.top);
  };
  let drag: null | { kind: 'ball'; n: number } | { kind: 'zone'; dx: number; dy: number } = null;
  const down = (e: PointerEvent) => {
    const d = draftOf(app);
    const p = pointer(e);
    const hitR = Math.max(R * 1.6, 22 / view.s);
    let best: number | null = null;
    let bd = hitR;
    for (const [n, x, y] of d.balls) {
      const dd = Math.hypot(x - p.x, y - p.y);
      if (dd < bd) {
        bd = dd;
        best = n;
      }
    }
    if (best !== null) {
      ui.sel = best;
      drag = { kind: 'ball', n: best };
      cv.setPointerCapture(e.pointerId);
      e.preventDefault();
      draw();
      return;
    }
    if (d.kind === 'leave' && d.zone && Math.hypot(d.zone.x - p.x, d.zone.y - p.y) < d.zone.r) {
      drag = { kind: 'zone', dx: d.zone.x - p.x, dy: d.zone.y - p.y };
      cv.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    // pockets: tap near one to mark it
    for (let i = 0; i < POCKETS.length; i++) {
      const P = POCKETS[i];
      if (Math.hypot(p.x - P.x, p.y - P.y) < Math.max(40, 30 / view.s) && d.kind !== 'finish') {
        d.pocket = i;
        setDraft(app, d);
        app.render();
        return;
      }
    }
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    const d = draftOf(app);
    const p = pointer(e);
    if (drag.kind === 'ball') {
      const b = d.balls.find((x) => x[0] === (drag as { n: number }).n);
      if (!b) return;
      b[1] = Math.max(R, Math.min(PHY.W - R, Math.round(p.x)));
      b[2] = Math.max(R, Math.min(PHY.H - R, Math.round(p.y)));
    } else if (d.zone) {
      d.zone.x = Math.max(0, Math.min(PHY.W, Math.round(p.x + drag.dx)));
      d.zone.y = Math.max(0, Math.min(PHY.H, Math.round(p.y + drag.dy)));
    }
    setDraftQuiet(app, d);
    draw();
  };
  const up = () => {
    if (!drag) return;
    const d = draftOf(app);
    if (drag.kind === 'ball') {
      const b = d.balls.find((x) => x[0] === (drag as { n: number }).n);
      if (b) [b[1], b[2]] = settle(d, b[0], b[1], b[2]);
    }
    drag = null;
    setDraft(app, d);
    app.render();
  };
  const key = (e: KeyboardEvent) => {
    const d = draftOf(app);
    const nums = d.balls.map((b) => b[0]);
    let handled = true;
    if (e.key === 'n' || e.key === 'N') {
      const i = ui.sel === null ? -1 : nums.indexOf(ui.sel);
      ui.sel = nums[(i + (e.shiftKey ? nums.length - 1 : 1) + nums.length) % nums.length];
    } else if (e.key.startsWith('Arrow') && ui.sel !== null) {
      const b = d.balls.find((x) => x[0] === ui.sel)!;
      const st = e.shiftKey ? 1 : e.altKey ? 16 : 4;
      // keys follow the screen: in portrait the table is rotated
      const sd = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]!;
      const dir = portrait() ? { x: -sd[1], y: sd[0] } : { x: sd[0], y: sd[1] };
      [b[1], b[2]] = settle(d, b[0], b[1] + dir.x * st, b[2] + dir.y * st);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && ui.sel !== null && ui.sel !== 0) {
      d.balls = d.balls.filter((b) => b[0] !== ui.sel);
      ui.sel = null;
    } else if ((e.key === 't' || e.key === 'T') && ui.sel !== null && ui.sel !== 0) {
      d.target = ui.sel;
    } else if ((e.key === 'p' || e.key === 'P') && d.kind !== 'finish') {
      d.pocket = (Math.max(-1, d.pocket) + 1) % 6;
    } else handled = false;
    if (!handled) return;
    e.preventDefault();
    setDraft(app, d);
    app.render();
    (app.root.querySelector('.ws-canvas') as HTMLElement | null)?.focus({ preventScroll: true });
  };
  cv.addEventListener('pointerdown', down);
  cv.addEventListener('pointermove', move);
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('keydown', key);
  const ro = new ResizeObserver(() => draw());
  ro.observe(wrap);
  const name = app.root.querySelector('#ws-name') as HTMLInputElement | null;
  const onName = () => {
    const d = draftOf(app);
    d.name = cleanName(name!.value) || 'My table';
    setDraftQuiet(app, d);
  };
  name?.addEventListener('change', onName);
  name?.addEventListener('blur', onName);
  draw();
  editorCleanup = () => {
    ro.disconnect();
    cv.removeEventListener('keydown', key);
  };
}
/** save without a re-render (during drags) */
function setDraftQuiet(app: PluginHost, d: Draft): void {
  const s = store(app);
  s.draft = d;
  app.data.ext.workshop = s;
}

// ---------------------------------------------------------------- play (sandbox)
function play(app: PluginHost, table: WTable, label: string, opts: { entryId?: string; starterId?: string; solving?: boolean }): void {
  const lesson = toLesson(table, opts.solving ? 'workshop-solve' : 'workshop');
  const strokes: WStroke[] = [];
  ui.playing = { label, entryId: opts.entryId, starterId: opts.starterId, table };
  app.sandboxOwner = {
    onResult(r: SandboxResult) {
      if (r.step === 0) strokes.length = 0;
      strokes.push({ ang: r.strike.ang, pow: r.strike.pow, a: r.strike.a, b: r.strike.b, call: lessonTarget(lesson, r.step) === 8 ? r.call : -1 });
      if (r.next) return;
      if (!r.success) {
        // instant retry: the table resets on its own
        window.setTimeout(() => (app.ctl as { resetLesson?: () => void } | null)?.resetLesson?.(), 1100);
        return;
      }
      if (opts.solving) return solved(app, table, strokes.slice());
      cleared(app, opts);
    },
    onExit() {
      ui.playing = null;
      app.sandboxOwner = null;
      ui.view = opts.solving ? 'edit' : 'home';
      app.go('workshop');
    },
  };
  app.startMatch({
    mode: 'sandbox',
    sandbox: {
      lesson,
      title: opts.solving ? 'Prove your table' : table.name,
      subtitle: opts.solving ? `${KIND_LABEL[table.kind]} · sink it to unlock the code` : `Workshop · ${KIND_LABEL[table.kind]}`,
      leaveLabel: 'Back to the Workshop',
      toggles: [['ws-exit', opts.solving ? 'Edit' : 'Workshop']],
    },
  });
}

function solved(app: PluginHost, base: WTable, strokes: WStroke[]): void {
  const table: WTable = { ...base, sol: strokes };
  const check = replay(table);
  if (!check.ok) {
    // should not happen (play and replay share the simulator), but never share an unverified code
    showMatchSheet(app, 'Not verified', 'That clear could not be replayed exactly. Try once more.', [['ws-again', 'Try again'], ['ws-exit', 'Back to editor']]);
    return;
  }
  const code = encode(table);
  addEntry(app, code, 'made');
  ui.share = { code, name: table.name };
  window.setTimeout(() => {
    if (app.ctl) app.leaveMatch();
  }, 900);
}

function cleared(app: PluginHost, opts: { entryId?: string; starterId?: string }): void {
  const s = store(app);
  if (opts.starterId && !s.starters.includes(opts.starterId)) s.starters.push(opts.starterId);
  if (opts.entryId) {
    const e = s.items.find((x) => x.id === opts.entryId);
    if (e) e.clears++;
  }
  save(app, s);
  showMatchSheet(app, 'Table cleared!', 'Nice shooting. Play it again or pick another table.', [['ws-again', 'Play again'], ['ws-exit', 'Back to the Workshop']]);
}

function showMatchSheet(app: PluginHost, title: string, text: string, acts: [string, string][]): void {
  const root = (app.ctl as { root?: HTMLElement } | null)?.root;
  if (!root) return;
  const html = `<div class="sheet-wrap hud" data-sheet="ws-done"><div class="card sheet ws-done" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${esc(title)}</h2><p class="center" style="margin:0">${esc(text)}</p>${acts.map(([a, l], i) => `<button class="btn ${i === 0 ? 'btn-primary' : 'btn-ghost'}" data-act="${a}">${esc(l)}</button>`).join('')}</div></div>`;
  const open = root.querySelector(':scope > .sheet-wrap:not(.closing)');
  if (open) swapSheet(open, html);
  else root.insertAdjacentHTML('beforeend', html);
}

// ---------------------------------------------------------------- actions
function copyText(app: PluginHost, text: string): void {
  const done = () => app.toast('Code copied. Paste it to a friend.');
  try {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done, () => fallbackCopy(app, text));
      return;
    }
  } catch {
    /* fall through */
  }
  fallbackCopy(app, text);
}
function fallbackCopy(app: PluginHost, text: string): void {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  app.toast(ok ? 'Code copied. Paste it to a friend.' : 'Copy blocked here: select the code and copy it by hand.');
}

registerAction('ws-open', (app) => {
  ui.view = 'home';
  ui.importMsg = null;
  app.go('workshop');
});
registerAction('ws-home', (app) => {
  ui.view = 'home';
  ui.sel = null;
  app.render();
});
registerAction('ws-new', (app, args) => {
  if (args[0] === 'fresh' || !store(app).draft) setDraft(app, defaultDraft());
  ui.view = 'edit';
  ui.sel = null;
  ui.share = null;
  if (app.screen !== 'workshop') app.go('workshop');
  else app.render();
});
registerAction('ws-kind', (app, args) => {
  const k = args[0] as WKind;
  if (!KINDS.includes(k)) return;
  const d = draftOf(app);
  d.kind = k;
  if (k === 'leave' && !d.zone) {
    const t = d.balls.find((b) => b[0] === d.target);
    d.zone = { x: t ? Math.max(60, Math.min(PHY.W - 60, t[1] - 90)) : 440, y: t ? t[2] : 220, r: 50 };
  }
  if (k === 'finish') {
    if (!d.balls.some((b) => b[0] === 8)) {
      const [x, y] = freeSpot(d);
      d.balls.push([8, x, y]);
    }
  } else if (d.pocket < 0) d.pocket = 5;
  setDraft(app, d);
  app.render();
});
registerAction('ws-sel', (app, args) => {
  const n = Number(args[0]);
  ui.sel = ui.sel === n ? null : n;
  app.render();
});
registerAction('ws-target', (app) => {
  if (ui.sel === null || ui.sel === 0) return;
  const d = draftOf(app);
  d.target = ui.sel;
  setDraft(app, d);
  app.render();
});
registerAction('ws-remove', (app) => {
  if (ui.sel === null || ui.sel === 0) return;
  const d = draftOf(app);
  d.balls = d.balls.filter((b) => b[0] !== ui.sel);
  ui.sel = null;
  setDraft(app, d);
  app.render();
});
function freeSpot(d: Draft): [number, number] {
  const B = lessonBalls(toLesson(d));
  const p = nearestFree(B, PHY.W / 2 + 40, PHY.H / 2, false);
  return [Math.round(p.x), Math.round(p.y)];
}
registerAction('ws-add', (app, args) => {
  const n = Number(args[0]);
  const d = draftOf(app);
  if (!(n >= 1 && n <= 15) || d.balls.some((b) => b[0] === n) || d.balls.length > LIMITS.maxObjects) return;
  const [x, y] = freeSpot(d);
  d.balls.push([n, x, y]);
  ui.sel = n;
  setDraft(app, d);
  app.render();
});
registerAction('ws-ring', (app, args) => {
  const d = draftOf(app);
  if (!d.zone) return;
  d.zone.r = Math.max(LIMITS.zoneMin, Math.min(LIMITS.zoneMax, d.zone.r + Number(args[0]) * 5));
  setDraft(app, d);
  app.render();
});
registerAction('ws-solve', (app) => {
  const d = draftOf(app);
  const nm = app.root.querySelector('#ws-name') as HTMLInputElement | null;
  if (nm) d.name = cleanName(nm.value) || 'My table';
  setDraft(app, d);
  const errs = validate(d);
  if (errs.length) return app.toast(errs[0]);
  play(app, { ...d, sol: [] }, d.name, { solving: true });
});
registerAction('ws-play', (app, args) => {
  const [src, id] = args;
  if (src === 'starter') {
    const t = STARTERS.find((x) => x.id === id);
    if (t) play(app, t, t.name, { starterId: t.id });
    return;
  }
  const e = store(app).items.find((x) => x.id === id);
  const d = e ? decode(e.code) : null;
  if (!e || !d || !d.ok) return app.toast('That table could not be opened.');
  play(app, d.table, d.table.name, { entryId: e.id });
});
registerAction('ws-again', (app) => {
  const root = (app.ctl as { root?: HTMLElement } | null)?.root;
  dismissSheet(root?.querySelector('[data-sheet="ws-done"]:not(.closing)') ?? null);
  (app.ctl as { resetLesson?: () => void } | null)?.resetLesson?.();
});
registerAction('ws-exit', (app) => {
  app.leaveMatch();
});
registerAction('ws-copy', (app, args) => {
  const [src, id] = args;
  let code = '';
  if (src === 'code') code = ui.share?.code ?? '';
  else if (src === 'starter') {
    const t = STARTERS.find((x) => x.id === id) as Starter | undefined;
    if (t) code = encode(t);
  } else code = store(app).items.find((x) => x.id === id)?.code ?? '';
  if (code) copyText(app, code);
});
registerAction('ws-edit', (app) => {
  ui.share = null;
  ui.view = 'edit';
  app.render();
});
registerAction('ws-share-close', (app) => {
  ui.share = null;
  ui.view = 'home';
  app.render();
});
registerAction('ws-del', (app, args) => {
  const id = args[0];
  if (ui.confirmDel !== id) {
    ui.confirmDel = id;
    app.render();
    return;
  }
  const s = store(app);
  s.items = s.items.filter((e) => e.id !== id);
  ui.confirmDel = null;
  save(app, s);
  app.render();
});
// V22: Paste fills the one-line code field from the clipboard; where reading is blocked, it focuses the field
registerAction('ws-paste', (app) => {
  const inp = app.root.querySelector('#ws-code') as HTMLInputElement | null;
  if (!inp) return;
  const manual = (): void => {
    inp.focus();
    inp.select();
    app.toast('Clipboard blocked here: long-press the box and choose Paste.');
  };
  const fill = (raw: string): void => {
    const text = raw.trim().slice(0, LIMITS.codeMax + 40);
    if (!text) {
      app.toast('Your clipboard is empty. Copy a table code first.');
      return;
    }
    inp.value = text;
    ui.importText = text;
    ui.importMsg = null;
    inp.focus();
  };
  try {
    if (navigator.clipboard?.readText) {
      navigator.clipboard.readText().then(fill, manual);
      return;
    }
  } catch {
    /* fall through */
  }
  manual();
});
registerAction('ws-import', (app) => {
  if (ui.importBusy) return;
  const ta = app.root.querySelector('#ws-code') as HTMLInputElement | null;
  const text = (ta?.value ?? '').trim();
  ui.importText = text.slice(0, LIMITS.codeMax + 40);
  if (!text) {
    ui.importMsg = { ok: false, text: 'Paste a table code first.' };
    app.render();
    return;
  }
  ui.importBusy = true;
  ui.importMsg = { ok: true, text: 'Checking the layout and replaying the solution…' };
  app.render();
  // off the input/render path: parse, validate and replay after this frame
  window.setTimeout(() => {
    const r = verifyCode(text);
    ui.importBusy = false;
    if (r.ok) {
      const before = store(app).items.length;
      addEntry(app, encode(r.table), 'imported');
      const added = store(app).items.length > before;
      ui.importMsg = { ok: true, text: added ? `Added "${r.table.name}" (${KIND_LABEL[r.table.kind]}). It's in My tables.` : `"${r.table.name}" is already in My tables.` };
      ui.importText = '';
    } else ui.importMsg = { ok: false, text: r.error };
    if (app.screen === 'workshop') app.render();
  }, 30);
});

// ---------------------------------------------------------------- screen + entry
let lastViewKey = '';
/** the screen shown before this Workshop render (V22, see after) */
let prevScreen = '';
registerHook('screen-render', (p) => {
  const sc = (p as { screen: string }).screen;
  if (sc !== 'workshop') prevScreen = sc;
});
registerScreen('workshop', {
  tab: 'play',
  music: 'academy',
  render(app) {
    if (ui.share) return shareView(app, ui.share);
    if (ui.view === 'edit') return editView(app);
    return homeView(app);
  },
  after(app) {
    // switching views inside the Workshop starts the new view at the top
    const viewKey = ui.share ? 'share' : ui.view;
    if (viewKey !== lastViewKey) {
      lastViewKey = viewKey;
      // V22: only a view switched while here (or across a rack) needs the reset: arriving from any other screen the
      // new screen already starts where the app put it, and writing scrollTop forced a layout inside the tap
      const sc = app.root.querySelector('.screen:not(.leaving)') as HTMLElement | null;
      if (sc && ['workshop', 'match', 'results'].includes(prevScreen)) sc.scrollTop = 0;
    }
    prevScreen = 'workshop';
    if (ui.share) {
      editorCleanup?.();
      editorCleanup = null;
      const inp = app.root.querySelector('#ws-share-code') as HTMLTextAreaElement | null;
      inp?.addEventListener('focus', () => inp.select());
    } else if (ui.view === 'edit') {
      mountEditor(app);
    } else {
      editorCleanup?.();
      editorCleanup = null;
      const ta = app.root.querySelector('#ws-code') as HTMLInputElement | null;
      ta?.addEventListener('input', () => (ui.importText = ta.value.slice(0, LIMITS.codeMax + 40)));
      // Enter (the keyboard's Go) checks the code, like the button
      ta?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          app.root.querySelector<HTMLElement>('[data-act="ws-import"]')?.click();
        }
      });
    }
  },
});

registerSlot('mode-workshop', (s) => {
  if (s.onboarding.tutorial === 'pending') return '';
  const w = readStore(s.ext.workshop);
  return modeTile({ act: 'ws-open', ic: 'brush', name: 'Workshop', verb: 'Build a shot', state: w.items.length ? `${w.items.length} saved` : 'Build', cls: 'ws-tile' });
});
