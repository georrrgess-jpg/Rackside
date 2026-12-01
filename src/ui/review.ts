/**
 * Shot Review: an isolated replay of the player's last stroke.
 * It re-runs the deterministic simulator on a private copy of the pre-shot table, so it can never
 * move live balls, touch clocks, guides or results, or award anything. Nothing is persisted.
 */
import { PHY } from '../core/table';
import { Ball, Strike, cloneBalls, applyStrike, strikeVec, newSim, step, run, SimEvent } from '../core/physics';
import { bakeTable, TableLook } from '../render/table';
import { RAIL } from '../render/view';
import { BALL_COLORS } from '../render/balls';

export interface ReviewShot {
  pre: Ball[];
  strike: Strike;
  mode: string;
  lessonId: string | null;
  step: number;
}

const WALLS = ['top', 'bottom', 'left', 'right'];
const POCKET_NAMES = ['top-left corner', 'top side', 'top-right corner', 'bottom-left corner', 'bottom side', 'bottom-right corner'];

/** one factual line about contact and the leave, from the replayed events */
export function reviewFact(shot: ReviewShot): { fact: string; spin: string; power: number } {
  const B = cloneBalls(shot.pre);
  applyStrike(B, strikeVec(shot.strike));
  const sim = run(B);
  const ev = sim.events;
  const first = ev.find((e) => e.t === 'bb' && (e.a === 0 || e.b === 0)) as Extract<SimEvent, { t: 'bb' }> | undefined;
  const pk = ev.filter((e) => e.t === 'pk') as Extract<SimEvent, { t: 'pk' }>[];
  const cueRails = ev.filter((e) => e.t === 'cu' && e.a === 0 && !e.j) as Extract<SimEvent, { t: 'cu' }>[];
  const parts: string[] = [];
  if (!first) parts.push('The cue ball made no contact.');
  else {
    const fb = first.a === 0 ? first.b : first.a;
    const railsBefore = cueRails.filter((e) => e.k < first.k).length;
    parts.push(`First contact: the ${fb}${railsBefore ? ` after ${railsBefore} cushion${railsBefore > 1 ? 's' : ''}` : ''}.`);
  }
  const pots = pk.filter((e) => e.a !== 0);
  if (pots.length) parts.push(`Potted: ${pots.map((e) => `the ${e.a} (${POCKET_NAMES[e.p]})`).join(', ')}.`);
  if (pk.some((e) => e.a === 0)) parts.push('The cue ball dropped.');
  else {
    const after = first ? new Set(cueRails.filter((e) => e.k > first.k).map((e) => WALLS[e.w])) : new Set<string>();
    parts.push(after.size ? `The cue ball then used the ${[...after].join(' and ')} cushion${after.size > 1 ? 's' : ''}.` : 'The cue ball stayed off the cushions after contact.');
  }
  const { a, b } = shot.strike;
  const spin = Math.abs(a) < 0.05 && Math.abs(b) < 0.05 ? 'centre ball' : [b > 0.05 ? 'follow' : b < -0.05 ? 'draw' : '', a > 0.05 ? 'right side' : a < -0.05 ? 'left side' : ''].filter(Boolean).join(' + ');
  return { fact: parts.join(' '), spin, power: Math.round(shot.strike.pow * 100) };
}

/** open the review sheet over `host`; resolves when closed */
export function openReview(host: HTMLElement, shot: ReviewShot, look: TableLook, reduced: boolean, onClose: () => void): void {
  const info = reviewFact(shot);
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap hud review-wrap';
  wrap.dataset.sheet = 'review';
  wrap.innerHTML = `<div class="card sheet review" role="dialog" aria-modal="true" aria-label="Shot review">
    <h2>Shot review</h2>
    <div class="review-meta"><span class="pill tnum">Power ${info.power}%</span><span class="pill">${info.spin}</span><span class="pill review-speed">${reduced ? 'Path' : 'Normal speed'}</span></div>
    <canvas class="review-canvas" aria-label="Replay of your last shot"></canvas>
    <p class="review-fact">${info.fact}</p>
    <div class="row">
      <button class="btn btn-secondary btn-sm" data-r="play">Pause</button>
      <button class="btn btn-secondary btn-sm" data-r="slow" aria-pressed="false">Slow</button>
      <button class="btn btn-secondary btn-sm" data-r="again">Replay</button>
    </div>
    <button class="btn btn-primary" data-r="close">Done</button>
  </div>`;
  // the review sits alone on top: other sheets are hidden until it closes
  const hidden = [...host.querySelectorAll<HTMLElement>('.sheet-wrap')];
  hidden.forEach((h) => (h.style.display = 'none'));
  host.appendChild(wrap);
  const cv = wrap.querySelector('canvas') as HTMLCanvasElement;
  const W = PHY.W + 2 * RAIL;
  const H = PHY.H + 2 * RAIL;
  const cssW = Math.min(560, (wrap.querySelector('.review') as HTMLElement).clientWidth - 24);
  const scale = cssW / W;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.style.width = `${cssW}px`;
  cv.style.height = `${H * scale}px`;
  cv.width = Math.round(W * scale * dpr);
  cv.height = Math.round(H * scale * dpr);
  const g = cv.getContext('2d')!;
  const table = bakeTable(scale * dpr, look);

  // full deterministic trace (bounded: cue ball and moved balls, sampled every 4 steps)
  const trail: { x: number; y: number }[][] = Array.from({ length: 16 }, () => []);
  let balls: Ball[] = [];
  let sim = newSim([]);
  let playing = !reduced;
  let slow = false;
  let acc = 0;
  let done = false;
  let raf = 0;
  let last = performance.now();
  let stepN = 0;
  const reset = () => {
    balls = cloneBalls(shot.pre);
    applyStrike(balls, strikeVec(shot.strike));
    sim = newSim(balls);
    trail.forEach((t) => (t.length = 0));
    stepN = 0;
    done = false;
    acc = 0;
  };
  const drawBall = (b: Ball) => {
    const r = PHY.R;
    g.beginPath();
    g.arc(b.x, b.y, r, 0, Math.PI * 2);
    const stripe = b.n >= 9;
    g.fillStyle = stripe ? '#f7f3e8' : BALL_COLORS[b.n];
    g.fill();
    if (stripe) {
      g.save();
      g.clip();
      g.fillStyle = BALL_COLORS[b.n];
      g.fillRect(b.x - r, b.y - r * 0.55, 2 * r, r * 1.1);
      g.restore();
    }
    if (b.n > 0) {
      g.beginPath();
      g.arc(b.x, b.y, r * 0.42, 0, Math.PI * 2);
      g.fillStyle = '#fff';
      g.fill();
      g.fillStyle = '#151319';
      g.font = `bold ${r * 0.6}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(b.n), b.x, b.y + 0.5);
    }
  };
  const draw = () => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(table, 0, 0);
    g.setTransform(scale * dpr, 0, 0, scale * dpr, RAIL * scale * dpr, RAIL * scale * dpr);
    // start positions, faint
    g.globalAlpha = 0.28;
    for (const b of shot.pre) if (b.on) drawBall(b);
    g.globalAlpha = 1;
    for (let n = 0; n < 16; n++) {
      const t = trail[n];
      if (t.length < 2) continue;
      g.beginPath();
      g.moveTo(t[0].x, t[0].y);
      for (const p of t) g.lineTo(p.x, p.y);
      g.strokeStyle = n === 0 ? 'rgba(255,255,255,0.85)' : 'rgba(255,215,106,0.7)';
      g.lineWidth = n === 0 ? 2.4 : 1.6;
      g.setLineDash(n === 0 ? [] : [6, 5]);
      g.stroke();
    }
    g.setLineDash([]);
    for (const b of balls) if (b.on) drawBall(b);
  };
  const advance = (steps: number) => {
    for (let i = 0; i < steps && !done; i++) {
      const moving = step(sim);
      stepN++;
      if (stepN % 4 === 0) for (const b of balls) if (b.on && (b.vx || b.vy)) trail[b.n].push({ x: b.x, y: b.y });
      if (!moving || sim.time > PHY.MAX_SIM_T) done = true;
    }
  };
  const frame = (t: number) => {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (playing && !done) {
      acc += dt * (slow ? 0.4 : 1) * 120;
      const n = Math.floor(acc);
      acc -= n;
      advance(n);
    }
    draw();
    if (!done || playing) raf = requestAnimationFrame(frame);
  };
  reset();
  if (reduced) {
    advance(1e6); // static path: whole trace at once
    draw();
  } else raf = requestAnimationFrame(frame);

  const playBtn = wrap.querySelector('[data-r="play"]') as HTMLElement;
  const setPlayLabel = () => (playBtn.textContent = playing ? 'Pause' : 'Play');
  setPlayLabel();
  const close = () => {
    cancelAnimationFrame(raf);
    wrap.remove();
    hidden.forEach((h) => (h.style.display = ''));
    (hidden[hidden.length - 1]?.querySelector('[data-act="review"]') as HTMLElement | null)?.focus({ preventScroll: true });
    onClose();
  };
  wrap.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('[data-r]') as HTMLElement | null;
    if (!b) {
      if (e.target === wrap) close();
      return;
    }
    e.stopPropagation();
    const r = b.dataset.r;
    if (r === 'close') return close();
    if (r === 'play') {
      if (done) reset();
      playing = !playing;
    } else if (r === 'slow') {
      slow = !slow;
      b.classList.toggle('on', slow);
      b.setAttribute('aria-pressed', String(slow));
      (wrap.querySelector('.review-speed') as HTMLElement).textContent = slow ? 'Slow motion' : 'Normal speed';
    } else if (r === 'again') {
      reset();
      playing = true;
    }
    setPlayLabel();
    cancelAnimationFrame(raf);
    last = performance.now();
    raf = requestAnimationFrame(frame);
  });
  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    }
  });
  (wrap.querySelector('[data-r="close"]') as HTMLElement).focus({ preventScroll: true });
}
