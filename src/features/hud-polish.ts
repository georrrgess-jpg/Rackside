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
import { sfx } from '../audio/engine';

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
    if (t) sfx.ui('toggle');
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
