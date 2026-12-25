/**
 * V20 ranked motion helpers: a small canvas particle burst, number counters and reward fly-ins (WAAPI).
 * Everything here is decoration on top of markup that is already complete: under reduced motion, or when the page is
 * hidden, each helper jumps to the finished state at once and starts nothing. Every loop stops when its element leaves
 * the page or the tab is hidden, so nothing runs in the background.
 */

/** true when motion should be skipped (the OS setting, the game's own .reduced class, or a hidden tab) */
export function calm(): boolean {
  if (typeof document === 'undefined') return true;
  if (document.hidden || document.documentElement.classList.contains('reduced') || document.body?.classList.contains('reduced')) return true;
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// pause every CSS ranked animation while the tab is hidden (html.rk-off, see ranked.css)
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => document.documentElement.classList.toggle('rk-off', document.hidden));
}

const ease = (p: number): number => 1 - Math.pow(1 - p, 3);

/** count `el`'s text from `from` to `to` (optionally with a prefix and suffix); the final value is always written */
export function countUp(el: HTMLElement, from: number, to: number, ms = 900, delay = 0, fmt: (n: number) => string = (n) => String(n)): void {
  el.textContent = fmt(to);
  if (calm() || from === to) return;
  el.textContent = fmt(from);
  const t0 = performance.now() + delay;
  const tick = (t: number): void => {
    if (!el.isConnected) return;
    // a skipped show (.still) or a hidden tab jumps to the end
    if (document.hidden || el.closest('.still')) {
      el.textContent = fmt(to);
      return;
    }
    const p = Math.max(0, Math.min(1, (t - t0) / ms));
    el.textContent = fmt(Math.round(from + (to - from) * ease(p)));
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  c: string;
  life: number;
  spin: number;
  a: number;
  star: boolean;
}
/**
 * A one-shot particle burst on a canvas laid over `host` (absolutely positioned, pointer-events none). Gold and the
 * rank colours fly out from the centre and fall; about 1.6 s, then the canvas removes itself.
 */
export function burst(host: HTMLElement, colors: string[], o: { n?: number; delay?: number; y?: number; power?: number } = {}): void {
  if (calm() || !host.isConnected) return;
  const cv = document.createElement('canvas');
  cv.className = 'rk-fx';
  cv.setAttribute('aria-hidden', 'true');
  host.appendChild(cv);
  const w = host.clientWidth || 300;
  const h = host.clientHeight || 200;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  const g = cv.getContext('2d');
  if (!g) return void cv.remove();
  const cx = w / 2;
  const cy = h * (o.y ?? 0.5);
  const pw = o.power ?? 1;
  const bits: Bit[] = Array.from({ length: o.n ?? 46 }, (_, i) => {
    const ang = (i / (o.n ?? 46)) * Math.PI * 2 + Math.random() * 0.4;
    const sp = (2.2 + Math.random() * 4.2) * pw;
    return { x: cx, y: cy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 1.4 * pw, r: 1.6 + Math.random() * 2.8, c: colors[i % colors.length], life: 1, spin: Math.random() * 6, a: Math.random() * 6, star: i % 3 === 0 };
  });
  const t0 = performance.now() + (o.delay ?? 0);
  let last = t0;
  const frame = (t: number): void => {
    if (!cv.isConnected || document.hidden) return void cv.remove();
    if (t < t0) return void requestAnimationFrame(frame);
    const dt = Math.min(3, (t - last) / 16.7);
    last = t;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    let alive = 0;
    for (const b of bits) {
      if (b.life <= 0) continue;
      alive++;
      b.vy += 0.09 * dt;
      b.vx *= Math.pow(0.985, dt);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= 0.012 * dt;
      b.a += b.spin * 0.02 * dt;
      g.globalAlpha = Math.max(0, Math.min(1, b.life * 1.4));
      g.fillStyle = b.c;
      if (b.star) {
        g.save();
        g.translate(b.x, b.y);
        g.rotate(b.a);
        const r = b.r * 1.9;
        g.beginPath();
        for (let k = 0; k < 8; k++) {
          const rr = k % 2 ? r * 0.36 : r;
          g.lineTo(Math.cos((k * Math.PI) / 4) * rr, Math.sin((k * Math.PI) / 4) * rr);
        }
        g.closePath();
        g.fill();
        g.restore();
      } else {
        g.beginPath();
        g.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        g.fill();
      }
    }
    if (alive && t - t0 < 2600) requestAnimationFrame(frame);
    else cv.remove();
  };
  requestAnimationFrame(frame);
}

/** reward rows fly from `from` (an element's centre) into their own places, one after another */
export function flyIn(items: HTMLElement[], from: HTMLElement, delay = 0, gap = 110): void {
  if (calm() || typeof (from as HTMLElement & { animate?: unknown }).animate !== 'function') return;
  const a = from.getBoundingClientRect();
  items.forEach((el, i) => {
    const b = el.getBoundingClientRect();
    if (!b.width) return;
    const dx = a.left + a.width / 2 - (b.left + b.width / 2);
    const dy = a.top + a.height / 2 - (b.top + b.height / 2);
    el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(.25)`, opacity: 0 },
        { transform: `translate(${dx * 0.35}px, ${dy * 0.35}px) scale(.9)`, opacity: 1, offset: 0.55 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 620, delay: delay + i * gap, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' },
    );
  });
}

/** the three division pips of an emblem's cartouche light one at a time (lit pips are re-lit with a pop) */
export function fillPips(root: ParentNode, delay = 0): void {
  if (calm()) return;
  root.querySelectorAll<HTMLElement>('.rk-pips-live i.on').forEach((p, i) => {
    p.animate?.([{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(1.5)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: delay + i * 160, easing: 'ease-out', fill: 'backwards' });
  });
}
