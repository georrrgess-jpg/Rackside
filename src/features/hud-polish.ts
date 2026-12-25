/**
 * V15 match HUD polish: the glass power tube, enamel keys, lit cue-ball spin control, status-chip accents
 * and ball trays are CSS over the controller's HUD markup (hud-polish.css). The markup and update code live in
 * game/controller.ts, the pure helpers in ui/hud-math.ts and the icon set in ui/icons.ts ('hud-*').
 *
 * V24 match feel: the countdowns (the cup shot clock face, the Ranked ring, the "Time!" stamp), the start-of-rack
 * lead-in, and the potted ball that flies into its tray. Pure helpers first (tested), then small DOM helpers the
 * controller and features/ranked-arena call. Everything animates transform and opacity (the clock ring drains with
 * one CSS animation per turn, never a per-frame write), nothing runs while idle, and Reduced Motion shows end states.
 */
import './hud-polish.css';
import './hud-v26.css';
import { sfx } from '../audio/engine';
import { rankEmblem } from './rank-emblem';

// ---------------------------------------------------------------- pure helpers

/** seconds at the end of a shot clock that tick and pop */
export const TICK_LAST = 5;

/**
 * How urgent a running shot clock is: 0 (calm) until twice the warning mark, rising to 1 (urgent) at three seconds
 * left. `total` only bounds the calm stretch for short clocks.
 */
export function clockUrgency(left: number, total: number, warn: number): number {
  if (!(left > 0)) return 1;
  const calm = Math.min(total, warn * 2);
  if (left >= calm) return 0;
  if (left <= 3) return 1;
  return Math.max(0, Math.min(1, (calm - left) / (calm - 3)));
}

/** the colour of a clock at an urgency: felt teal, through brass gold, to a hot red */
export function clockColor(u: number): string {
  const k = Math.max(0, Math.min(1, u));
  // teal (168) -> gold (42) -> red (358, reached by going down through 0)
  const h = k < 0.5 ? 168 - (168 - 42) * (k / 0.5) : 42 - 44 * ((k - 0.5) / 0.5);
  const s = k < 0.5 ? 70 + 30 * (k / 0.5) : 100 - 8 * ((k - 0.5) / 0.5);
  const l = k < 0.5 ? 58 + 4 * (k / 0.5) : 62 - 2 * ((k - 0.5) / 0.5);
  return `hsl(${Math.round((h + 360) % 360)} ${Math.round(s)}% ${Math.round(l)}%)`;
}

/** the state name a clock wears in CSS */
export function clockLevel(left: number, warn: number): 'calm' | 'warn' | 'urgent' {
  return left > warn ? 'calm' : left > TICK_LAST ? 'warn' : 'urgent';
}

/**
 * The second a running clock just ticked into, when it is one of the last few (5, 4, 3, 2, 1), else 0. A jump of
 * several seconds (a resumed tab) reports only the second it landed on, so a tick never stutters.
 */
export function tickSecond(prev: number, left: number, last = TICK_LAST): number {
  if (!(left > 0) || !(prev > left)) return 0;
  const a = Math.ceil(prev);
  const b = Math.ceil(left);
  return b < a && b <= last ? b : 0;
}

// ---------------------------------------------------------------- clock faces

interface DrainState {
  total: number;
  /** clock seconds left and the time they were synced (the CSS animation runs from there) */
  left: number;
  at: number;
  running: boolean;
  n: string;
  level: string;
  col: string;
  prev: number;
}
const drains = new WeakMap<Element, DrainState>();

/**
 * Drive one clock face: `ring` is an SVG circle (pathLength 100) that drains by one linear CSS animation per turn,
 * `num` shows the whole seconds (each change pops), `host` wears data-lvl and --cc (the ramp colour). Called a few
 * times a second; it only writes what changed and resyncs the ring when the clock was held or jumped.
 */
export function paintClock(host: HTMLElement, ring: Element | null, num: HTMLElement | null, left: number, total: number, running: boolean, warn: number, still: boolean, sound = true): void {
  let s = drains.get(host);
  if (!s) drains.set(host, (s = { total: 0, left: -1, at: 0, running: false, n: '', level: '', col: '', prev: -1 }));
  const now = performance.now();
  if (!(left > 0)) {
    s.left = -1;
    s.prev = -1;
    s.running = false;
    return;
  }
  // where the ring should be now if it kept running since the last sync
  const expect = s.running ? s.left - (now - s.at) / 1000 : s.left;
  const resync = s.total !== total || s.running !== running || Math.abs(expect - left) > 0.3;
  if (resync && ring) {
    const el = ring as SVGElement;
    const frac = Math.max(0, Math.min(1, left / total));
    if (still) {
      el.style.animation = 'none';
      el.style.strokeDashoffset = String(100 - frac * 100);
    } else {
      el.style.strokeDashoffset = '';
      el.style.animation = 'none';
      void (el as unknown as HTMLElement).getBoundingClientRect();
      // the animation spans the whole clock; a negative delay starts it at the seconds already gone
      el.style.animation = `v24-drain ${total}s linear ${(-(total - left)).toFixed(3)}s both`;
      el.style.animationPlayState = running ? 'running' : 'paused';
    }
  } else if (still && ring) (ring as SVGElement).style.strokeDashoffset = String(100 - Math.max(0, Math.min(1, left / total)) * 100);
  if (resync) {
    s.total = total;
    s.left = left;
    s.at = now;
    s.running = running;
  }
  const u = clockUrgency(left, total, warn);
  const col = clockColor(u);
  if (col !== s.col) {
    s.col = col;
    host.style.setProperty('--cc', col);
  }
  const level = clockLevel(left, warn);
  if (level !== s.level) {
    s.level = level;
    host.dataset.lvl = level;
  }
  const n = String(Math.ceil(left));
  if (n !== s.n && num) {
    s.n = n;
    // a fresh element per second: its pop animation plays once, with no reflow to restart it
    num.innerHTML = `<i class="v24-n${level === 'urgent' && !still ? ' hot' : ''}">${n}</i>`;
  }
  if (sound && running && s.prev > 0) {
    const t = tickSecond(s.prev, left);
    if (t) sfx.tick(t);
  }
  s.prev = running ? left : -1;
}

/** the markup of the cup shot clock face (a ring with the seconds inside) */
export const CLOCK_FACE = '<span class="v24-cf" aria-hidden="true"><svg viewBox="0 0 40 40"><circle class="t" cx="20" cy="20" r="17" pathLength="100"/><circle class="f" cx="20" cy="20" r="17" pathLength="100"/></svg><b class="v24-cfn tnum"></b></span>';

// ---------------------------------------------------------------- moments

/**
 * A short centred stamp over the table ("Time!"): pops in, holds and fades by itself (CSS), then it is removed.
 * `box` is the table slot in root coordinates.
 */
export function stamp(root: HTMLElement, box: { left: number; top: number; width: number; height: number }, text: string, kind: string, still: boolean, ms = 1300): void {
  if (typeof document === 'undefined' || !root?.appendChild) return;
  root.querySelector(`.v24-stamp.${kind}`)?.remove();
  const el = document.createElement('div');
  el.className = `v24-stamp ${kind}${still ? ' still' : ''}`;
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`;
  el.innerHTML = `<b>${text}</b>`;
  root.appendChild(el);
  window.setTimeout(() => el.remove(), ms);
}

/**
 * The start-of-rack lead-in over the table: "Rack 'em…" then "Break!" in under a second. It never holds input:
 * any touch on the match ends it at once. Returns false when it did not show (Reduced Motion, no DOM).
 */
export function rackLead(root: HTMLElement, box: { left: number; top: number; width: number; height: number }, who: string, still: boolean): boolean {
  if (still || typeof document === 'undefined' || !root?.appendChild) return false;
  root.querySelector('.v24-lead')?.remove();
  const el = document.createElement('div');
  el.className = 'v24-lead';
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`;
  el.innerHTML = `<span class="l1">Rack 'em<i>…</i></span><span class="l2">${who}</span><i class="flash"></i>`;
  root.appendChild(el);
  let done = false;
  const end = (): void => {
    if (done) return;
    done = true;
    root.removeEventListener('pointerdown', skip, true);
    window.clearTimeout(timer);
    el.remove();
  };
  const skip = (): void => {
    el.classList.add('skip');
    window.setTimeout(end, 120);
  };
  root.addEventListener('pointerdown', skip, true);
  const timer = window.setTimeout(end, 980);
  return true;
}

/**
 * A potted ball flies from its pocket into its tray slot on an arc (Web Animations: transform and opacity only), then
 * `land` runs so the tray can show its drop-in. Without a target or the Web Animations API it lands at once.
 */
export function flyBall(root: HTMLElement, from: { x: number; y: number }, target: Element | null, css: string, land: () => void): void {
  if (typeof document === 'undefined' || !target || !root?.appendChild) return land();
  const rr = root.getBoundingClientRect();
  const tr = target.getBoundingClientRect();
  if (!tr.width) return land();
  const el = document.createElement('i');
  el.className = 'v24-fly';
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('style', `${css};left:${from.x - 9}px;top:${from.y - 9}px`);
  root.appendChild(el);
  if (typeof el.animate !== 'function') {
    el.remove();
    return land();
  }
  const dx = tr.left + tr.width / 2 - rr.left - from.x;
  const dy = tr.top + tr.height / 2 - rr.top - from.y;
  const end = Math.max(0.3, tr.width / 18);
  // a lift out of the pocket, then an arc that bows away from the straight line toward the top of the screen
  const lift = Math.min(70, 26 + Math.abs(dy) * 0.12);
  const a = el.animate(
    [
      { transform: 'translate(0,0) scale(0.55)', opacity: 0 },
      { transform: 'translate(0,-6px) scale(1.15)', opacity: 1, offset: 0.14 },
      { transform: `translate(${dx * 0.45}px,${dy * 0.45 - lift}px) scale(1)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px,${dy}px) scale(${end})`, opacity: 1 },
    ],
    { duration: 620, easing: 'cubic-bezier(0.45, 0, 0.35, 1)', fill: 'forwards' },
  );
  let landed = false;
  const fin = (): void => {
    if (landed) return;
    landed = true;
    el.remove();
    land();
  };
  a.onfinish = fin;
  a.oncancel = fin;
  // a hidden tab never finishes an animation: land anyway
  window.setTimeout(fin, 1200);
}

// ---------------------------------------------------------------- V26 moments (contract: game/controller.ts calls these)

/** a rect in root coordinates (the table slot) */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** the table's outer frame (rails included) is 1.867 long to 1 wide; the felt is about 84 % of it either way */
const TABLE_AR = 1.867;
const FELT = 0.84;

/**
 * The table inside its slot (the slot is often wider or taller than the table): centred, at the table's aspect,
 * long side along the slot's long side. Pure, so the moments size from the table, never from the slot or the screen.
 */
export function tableRect(box: Box): Box {
  const tall = box.height > box.width;
  const ar = tall ? 1 / TABLE_AR : TABLE_AR;
  let w = box.width;
  let h = w / ar;
  if (h > box.height) {
    h = box.height;
    w = h * ar;
  }
  return { left: box.left + (box.width - w) / 2, top: box.top + (box.height - h) / 2, width: w, height: h };
}

/** the felt (inside the rails) of a slot */
export function feltRect(box: Box): Box {
  const t = tableRect(box);
  const w = t.width * FELT;
  const h = t.height * FELT;
  return { left: t.left + (t.width - w) / 2, top: t.top + (t.height - h) / 2, width: w, height: h };
}

/** the rack banner plate's width for a table: the felt's width in portrait, about two thirds of it in landscape */
export function bannerWidth(box: Box): number {
  const f = feltRect(box);
  const tall = box.height > box.width;
  return Math.round(tall ? Math.min(f.width * 0.96, 360) : Math.min(f.width * 0.66, 440, f.height * 1.7));
}

/** the streak chip's tier (CSS data-tier): -1 hides it (no run), then 0 (2 in a row) up to 3 (7 or more) */
export function streakTier(run: number): number {
  return run < 2 ? -1 : run >= 7 ? 3 : run >= 5 ? 2 : run >= 3 ? 1 : 0;
}

const FLAME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.6 2.2c.5 3-1.2 4.6-2.8 6.3C8 10.4 6.4 12.4 6.4 15.3A5.6 5.6 0 0 0 12 21a5.6 5.6 0 0 0 5.6-5.7c0-2.4-1-4.1-2.1-5.6-.2 1.4-.8 2.5-1.9 3.1.4-3.6-.1-7.4-1-10.6z" fill="currentColor"/><path d="M12.2 12.6c-.9 1.3-2.3 2.2-2.3 4a2.1 2.1 0 0 0 4.2.2c.1-1.6-.8-2.8-1.9-4.2z" fill="#fff6d8" opacity=".9"/></svg>';
const HAND = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="9" r="5.4" fill="#fbf7ee" stroke="currentColor" stroke-width="1.6"/><path d="M13.4 12.6l7.4 3-3.2 1.3 2.2 3.4-1.8 1.1-2.2-3.4-2.6 2.2z" fill="currentColor"/></svg>';

/** the player's (0) or rival's (1) nameplate */
function plate(root: HTMLElement, side: 0 | 1): HTMLElement | null {
  return root?.querySelector?.<HTMLElement>(side ? '.sb-side.them' : '.sb-side.me') ?? null;
}

/** restart a one-shot CSS class (a fresh animation) without leaving it on */
function pulseClass(el: Element, cls: string, ms: number): void {
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
  window.setTimeout(() => el.classList.remove(cls), ms);
}

/** the inner of a stamp: a title and an optional line under it */
function stampHtml(root: HTMLElement, box: Box, html: string, kind: string, still: boolean, ms: number): HTMLElement | null {
  if (typeof document === 'undefined' || !root?.appendChild) return null;
  root.querySelector(`.v24-stamp.${kind.split(' ')[0]}`)?.remove();
  const t = tableRect(box);
  const el = document.createElement('div');
  el.className = `v24-stamp ${kind}${still ? ' still' : ''}`;
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = `left:${Math.round(t.left)}px;top:${Math.round(t.top)}px;width:${Math.round(t.width)}px;height:${Math.round(t.height)}px;--fw:${Math.round(t.width * FELT)}px`;
  el.innerHTML = html;
  root.appendChild(el);
  window.setTimeout(() => el.remove(), ms);
  return el;
}

/** a foul said where it happened: a red-brass stamp ("Foul") with the rule under it ("Scratch") */
export function foulStamp(root: HTMLElement, box: Box, title: string, reason: string, still: boolean): void {
  stampHtml(root, box, `<div class="v26-sp"><b>${title}</b>${reason ? `<em>${reason}</em>` : ''}</div>`, 'v26-foul', still, 900);
}

/** an early outcome stamped the moment it is decided ("8 down!", "Early 8 · Rack lost") */
export function outcomeStamp(root: HTMLElement, box: Box, text: string, still: boolean): void {
  const bad = /lost|loses|foul|scratch|wrong/i.test(text);
  const [a, b] = text.split(/\s*·\s*/);
  stampHtml(root, box, `<div class="v26-sp"><b>${a}</b>${b ? `<em>${b}</em>` : ''}</div>`, `v26-out${bad ? ' bad' : ''}`, still, 900);
}

/** the break speed and its verdict, at the top of the felt, for 1.4 s */
export function breakChip(root: HTMLElement, box: Box, mph: number, verdict: string, still: boolean): void {
  if (typeof document === 'undefined' || !root?.appendChild) return;
  root.querySelector('.v26-break')?.remove();
  const f = feltRect(box);
  const el = document.createElement('div');
  el.className = `v26-break${still ? ' still' : ''}`;
  el.setAttribute('role', 'status');
  el.style.cssText = `left:${Math.round(f.left + f.width / 2)}px;top:${Math.round(f.top + Math.min(f.height * 0.06, 28))}px`;
  el.innerHTML = `<span class="bk-k">Break</span><b class="tnum">${Math.round(mph)}<small>mph</small></b>${verdict ? `<em>${verdict}</em>` : ''}`;
  root.appendChild(el);
  window.setTimeout(() => el.remove(), 1400);
}

/** "Ball in hand" on the named side's nameplate; null clears it */
export function bihChip(root: HTMLElement, side: 0 | 1 | null): void {
  if (typeof document === 'undefined' || !root?.querySelectorAll) return;
  root.querySelectorAll('.v26-bih').forEach((e) => e.remove());
  if (side === null) return;
  const p = plate(root, side)?.querySelector<HTMLElement>('.avatar') ?? plate(root, side);
  if (!p) return;
  p.insertAdjacentHTML('beforeend', `<span class="v26-bih${side ? ' them' : ''}" role="status">${HAND}<span class="l">Ball in hand</span><span class="s">In hand</span></span>`);
}

/** the group call: a SOLIDS / STRIPES chip slides from the table into each pill, then the tray balls pop in */
export function groupMoment(root: HTMLElement, group: 'solids' | 'stripes', still: boolean): void {
  if (typeof document === 'undefined' || !root?.querySelectorAll) return;
  root.querySelectorAll('.v26-group').forEach((e) => e.remove());
  ([0, 1] as const).forEach((side) => {
    const p = plate(root, side);
    if (!p) return;
    const g = side ? (group === 'solids' ? 'stripes' : 'solids') : group;
    const el = document.createElement('span');
    el.className = `v26-group ${g}${side ? ' them' : ''}${still ? ' still' : ''}`;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<i></i>${g === 'solids' ? 'Solids' : 'Stripes'}`;
    p.appendChild(el);
    window.setTimeout(() => el.remove(), 2300);
  });
  if (still) return;
  // the trays fill in one ball at a time (the controller may rebuild them on this frame: wait one)
  requestAnimationFrame(() => {
    root.querySelectorAll('.mini-balls').forEach((tray) => {
      tray.querySelectorAll<HTMLElement>('.mb').forEach((b, i) => b.style.setProperty('--i', String(i)));
      pulseClass(tray, 'v26-pop', 900);
    });
  });
}

/** one scale pulse of the player's nameplate when the turn comes back */
export function turnPulse(root: HTMLElement, still: boolean): void {
  const p = plate(root, 0);
  if (!p || still) return;
  pulseClass(p, 'v26-pulse', 700);
}

/** the pot streak as a flame chip in the player's nameplate; a run under 2 clears it */
export function streakChip(root: HTMLElement, run: number, still: boolean): void {
  const pl = plate(root, 0);
  // a badge on the player's avatar: it never covers the name or the ball tray
  const p = pl?.querySelector<HTMLElement>('.avatar') ?? pl;
  if (!p) return;
  let el = p.querySelector<HTMLElement>('.v26-streak');
  const tier = streakTier(run);
  if (tier < 0) {
    if (el) {
      el.classList.add('out');
      const gone = el;
      window.setTimeout(() => gone.remove(), still ? 0 : 260);
    }
    return;
  }
  if (!el || el.classList.contains('out')) {
    el?.remove();
    el = document.createElement('span');
    el.setAttribute('role', 'status');
    p.appendChild(el);
  }
  el.className = `v26-streak${still ? ' still' : ''}`;
  el.dataset.tier = String(tier);
  el.setAttribute('aria-label', `${run} in a row`);
  el.innerHTML = `${FLAME}<b class="tnum">${run}</b><small>in a row</small>`;
  if (!still) pulseClass(el, 'pop', 600);
}

/** the rack-end banner: a brass ribbon over a felt plate, sized from the table; Ranked and loss variants */
export function rackBanner(root: HTMLElement, box: Box, o: { win: boolean; title: string; sub?: string; chips?: string[]; portrait?: string; rankId?: string; still: boolean }): void {
  if (typeof document === 'undefined' || !root?.appendChild) return;
  root.querySelector('.v26-banner')?.remove();
  const t = tableRect(box);
  const w = bannerWidth(box);
  // a Ranked rack: the caller's rankId, else the crest ranked-arena put on the match (data-rk)
  const m = root.classList?.contains('match') ? root : root.querySelector<HTMLElement>('.match');
  const rankId = o.rankId ?? (m?.classList.contains('rk-match') ? m.dataset.rk : undefined);
  o = { ...o, rankId: rankId || undefined };
  const el = document.createElement('div');
  el.className = `v26-banner ${o.win ? 'win' : 'lose'}${o.rankId ? ' ranked' : ''}${o.still ? ' still' : ''}`;
  el.setAttribute('role', 'status');
  el.style.cssText = `left:${Math.round(t.left)}px;top:${Math.round(t.top)}px;width:${Math.round(t.width)}px;height:${Math.round(t.height)}px;--bw:${w}px`;
  const chips = (o.chips ?? []).filter(Boolean);
  const pic = o.portrait ? (/^(url\(|data:|https?:|\/|\.)/.test(o.portrait) || o.portrait.includes('/') ? o.portrait : '') : '';
  const emblem = o.rankId ? `<span class="rb-emblem">${rankEmblem(o.rankId, 56, { label: '' })}</span>` : '';
  el.innerHTML = `<div class="rb-plate">${emblem}<div class="rb-ribbon"><span class="rb-title">${o.title}</span></div>${o.sub ? `<div class="rb-sub">${o.sub}</div>` : ''}${chips.length ? `<div class="rb-chips">${chips.map((c, i) => `<span class="rb-chip" style="--i:${i}">${c}</span>`).join('')}</div>` : ''}<div class="rb-react${pic ? ' on' : ''}">${pic ? `<span class="cr-pic" style="background-image:url('${pic.replace(/^url\(['"]?|['"]?\)$/g, '')}')"></span>` : ''}</div></div>`;
  root.appendChild(el);
  try {
    sfx.outcome(o.win ? 'win' : 'loss');
  } catch {
    /* audio is optional */
  }
}

/** true while a centre moment (a stamp, the lead-in, the Ranked match point, a rack banner) owns the middle of the table */
export function centreBusy(root: HTMLElement): boolean {
  return !!root?.querySelector?.('.v24-stamp, .v24-lead, .rk-mp-banner, .win-banner, .v26-banner');
}
