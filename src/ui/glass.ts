/**
 * Liquid Glass for the bottom nav (and the shared glass material in glass.css).
 *
 * ONE nav element lives across menu renders: App.render() carries the bound nav into each new screen and
 * adoptNav() diff-updates it (active tab, labels, badges), so the lens glides from tab to tab, the icons never
 * re-mount and the glass is not rebuilt. A MutationObserver on #app re-attaches it to the new screen (scroll
 * condensing, lens target) before it is painted; a brand-new nav (first render) is bound the same way.
 *
 * Cost: one rAF loop that runs only while the lens or the press swell is moving, and writes
 * transform only. Layout is read once per new nav (and on resize), never per frame.
 */
import './glass.css';

type Axis = 'x' | 'y';
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const K = 400; // spring stiffness
const ZETA = 0.62; // damping ratio: a small, quick overshoot
const C = 2 * Math.sqrt(K) * ZETA;
const PK = 700; // press swell spring
const PC = 2 * Math.sqrt(PK) * 0.5;

// lens state, kept across renders (nav-local px, top-left of the lens)
const st = {
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  tx: 0,
  ty: 0,
  p: 0, // press swell 0..1
  vp: 0,
  tp: 0,
  ready: false,
  axis: 'x' as Axis,
  geo: '', // nav geometry signature; a change means snap instead of slide
};

let nav: HTMLElement | null = null;
let lens: HTMLElement | null = null;
let btns: HTMLElement[] = [];
let boxes: Box[] = [];
let raf = 0;
let last = 0;
let hot = -1;
let moving = false;
let ro: ResizeObserver | null = null;
let screenEl: HTMLElement | null = null;
let lastScroll = 0;
let mini = false;

// press / scrub
let press: { id: number; sx: number; sy: number; drag: boolean } | null = null;

const reduced = (): boolean =>
  document.documentElement.classList.contains('reduced') || (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

function measure(): void {
  if (!nav) return;
  btns = [...nav.querySelectorAll<HTMLElement>('.nav-btn')];
  boxes = btns.map((b) => ({ x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight }));
  const a = boxes.length > 1 && Math.abs(boxes[1].y - boxes[0].y) > Math.abs(boxes[1].x - boxes[0].x) ? 'y' : 'x';
  const geo = `${a}:${boxes.map((b) => `${b.x},${b.y},${b.w},${b.h}`).join(';')}`;
  if (geo !== st.geo) st.ready = false;
  st.geo = geo;
  st.axis = a;
  if (lens && boxes[0]) {
    lens.style.width = `${boxes[0].w}px`;
    lens.style.height = `${boxes[0].h}px`;
  }
  syncMaps();
}

const activeIndex = (): number => Math.max(0, btns.findIndex((b) => b.classList.contains('on')));

function setTarget(i: number): void {
  const b = boxes[i];
  if (!b) return;
  st.tx = b.x;
  st.ty = b.y;
}

/** nav-local lens position for a finger, clamped between the first and last tab */
function follow(cx: number, cy: number): void {
  if (!nav || !boxes.length) return;
  const r = nav.getBoundingClientRect();
  const f = boxes[0];
  const l = boxes[boxes.length - 1];
  if (st.axis === 'x') st.tx = Math.max(f.x, Math.min(l.x, cx - r.left - f.w / 2));
  else st.ty = Math.max(f.y, Math.min(l.y, cy - r.top - f.h / 2));
}

function nearest(): number {
  let best = 0;
  let d = Infinity;
  boxes.forEach((b, i) => {
    const dd = Math.abs(st.axis === 'x' ? b.x - st.tx : b.y - st.ty);
    if (dd < d) {
      d = dd;
      best = i;
    }
  });
  return best;
}

function paint(): void {
  if (!lens) return;
  const v = st.axis === 'x' ? st.vx : st.vy;
  const stretch = reduced() ? 0 : Math.min(0.16, Math.abs(v) / 3600);
  const swell = 1 + 0.1 * st.p;
  const along = swell * (1 + stretch);
  const across = swell * (1 - stretch * 0.42);
  const sx = st.axis === 'x' ? along : across;
  const sy = st.axis === 'x' ? across : along;
  lens.style.transform = `translate3d(${st.x.toFixed(2)}px,${st.y.toFixed(2)}px,0) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
  // the tab under the lens centre takes the accent colour
  const b0 = boxes[0];
  if (b0) {
    const c = st.axis === 'x' ? st.x + b0.w / 2 : st.y + b0.h / 2;
    let h = -1;
    boxes.forEach((b, i) => {
      const lo = st.axis === 'x' ? b.x : b.y;
      const sz = st.axis === 'x' ? b.w : b.h;
      if (c >= lo - 3 && c <= lo + sz + 3) h = i;
    });
    if (h !== hot) {
      btns.forEach((b, i) => b.classList.toggle('lg-hot', i === h));
      hot = h;
    }
  }
  const mv = Math.abs(v) > 40 || st.p > 0.04;
  if (mv !== moving) {
    moving = mv;
    nav?.classList.toggle('lg-moving', mv);
  }
}

function tick(t: number): void {
  raf = 0;
  const dt = Math.min(1 / 30, Math.max(0.001, (t - last) / 1000 || 1 / 60));
  last = t;
  // semi-implicit Euler, two half steps for stability at low frame rates
  for (let k = 0; k < 2; k++) {
    const h = dt / 2;
    st.vx += (K * (st.tx - st.x) - C * st.vx) * h;
    st.vy += (K * (st.ty - st.y) - C * st.vy) * h;
    st.x += st.vx * h;
    st.y += st.vy * h;
    st.vp += (PK * (st.tp - st.p) - PC * st.vp) * h;
    st.p += st.vp * h;
  }
  const still =
    Math.abs(st.tx - st.x) < 0.2 && Math.abs(st.ty - st.y) < 0.2 && Math.abs(st.vx) < 4 && Math.abs(st.vy) < 4 && Math.abs(st.tp - st.p) < 0.005 && Math.abs(st.vp) < 0.05;
  if (still) {
    st.x = st.tx;
    st.y = st.ty;
    st.vx = st.vy = 0;
    st.p = st.tp;
    st.vp = 0;
  }
  paint();
  if (!still) raf = requestAnimationFrame(tick);
}

/**
 * V26 (MOT-04): a tap glides the lens with ONE Web Animation on the compositor (a linear() spring curve sampled
 * from the same spring the drag uses), started on pointerdown; no per-frame JS and no inline style writes per
 * navigation. Only a finger dragging along the bar runs the JS spring (it follows the finger).
 */
function springCurve(n = 28): string {
  const w = Math.sqrt(K);
  const wd = w * Math.sqrt(1 - ZETA * ZETA);
  const T = GLIDE_MS / 1000;
  const pts: string[] = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * T;
    const x = i === n ? 1 : 1 - Math.exp(-ZETA * w * t) * (Math.cos(wd * t) + ((ZETA * w) / wd) * Math.sin(wd * t));
    pts.push(x.toFixed(4));
  }
  return `linear(${pts.join(', ')})`;
}
const GLIDE_MS = 460;
let glideEase = '';
const easeFor = (): string => {
  if (!glideEase) glideEase = typeof CSS !== 'undefined' && CSS.supports?.('animation-timing-function', 'linear(0, 1)') ? springCurve() : 'cubic-bezier(0.3, 1.35, 0.5, 1)';
  return glideEase;
};
let lensAnim: Animation | null = null;
let swellAnim: Animation | null = null;
let glideTo = '';
let swellTo = 0;

/** where the lens is drawn right now (mid-glide included): nav-local px */
function visualPos(): { x: number; y: number } {
  if (!lens || !lensAnim || typeof DOMMatrixReadOnly === 'undefined') return { x: st.x, y: st.y };
  const m = new DOMMatrixReadOnly(getComputedStyle(lens).transform);
  return { x: m.m41, y: m.m42 };
}

/** a drag takes over from a glide: the lens stays where it is drawn, as an inline transform the spring drives */
function holdVisual(): void {
  if (!lensAnim) return;
  const v = visualPos();
  st.x = v.x;
  st.y = v.y;
  lensAnim.cancel();
  lensAnim = null;
  glideTo = '';
  paint();
}

function glide(): void {
  if (!lens) return;
  const to = `translate3d(${st.tx.toFixed(2)}px,${st.ty.toFixed(2)}px,0)`;
  if (to !== glideTo) {
    const from = lensAnim ? `translate3d(${visualPos().x.toFixed(2)}px,${visualPos().y.toFixed(2)}px,0)` : lens.style.transform || `translate3d(${st.x.toFixed(2)}px,${st.y.toFixed(2)}px,0)`;
    const a = lens.animate([{ transform: from }, { transform: to }], { duration: GLIDE_MS, easing: easeFor(), fill: 'forwards' });
    lensAnim?.cancel();
    lensAnim = a;
    glideTo = to;
    st.x = st.tx;
    st.y = st.ty;
    st.vx = st.vy = 0;
    // the tab the lens is heading for takes the accent at once
    const h = btns.findIndex((_, i) => boxes[i] && boxes[i].x === st.tx && boxes[i].y === st.ty);
    if (h !== hot) {
      btns.forEach((b, i) => b.classList.toggle('lg-hot', i === h));
      hot = h;
    }
    if (!moving) {
      moving = true;
      nav?.classList.add('lg-moving');
    }
    const n = nav;
    a.finished.then(
      () => {
        if (lensAnim !== a) return;
        moving = false;
        n?.classList.remove('lg-moving');
      },
      () => undefined,
    );
  }
  if (st.tp !== swellTo) {
    swellTo = st.tp;
    const s1 = 1 + 0.1 * st.tp;
    const s0 = swellAnim ? getComputedStyle(lens).scale : '1';
    const a = lens.animate([{ scale: s0 === 'none' ? '1' : s0 }, { scale: `${s1}` }], { duration: st.tp ? 160 : 320, easing: st.tp ? 'cubic-bezier(0.2, 0.8, 0.2, 1)' : easeFor(), fill: 'forwards' });
    swellAnim?.cancel();
    swellAnim = a;
  }
}

function kick(): void {
  // a finger dragging along the bar: the JS spring follows it
  if (press?.drag && !reduced()) {
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
    return;
  }
  if (!reduced() && lens && typeof lens.animate === 'function') {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    return glide();
  }
  if (reduced()) {
    st.x = st.tx;
    st.y = st.ty;
    st.vx = st.vy = 0;
    st.p = st.tp;
    st.vp = 0;
    paint();
    return;
  }
  if (!raf) {
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }
}

// ---------------------------------------------------------------- press, scrub, release
function onDown(e: PointerEvent): void {
  if (!nav || e.button > 0 || press) return;
  const b = (e.target as Element).closest('.nav-btn') as HTMLElement | null;
  if (!b) return;
  press = { id: e.pointerId, sx: e.clientX, sy: e.clientY, drag: false };
  const i = btns.indexOf(b);
  if (i >= 0) setTarget(i);
  st.tp = 1;
  nav.classList.add('lg-press');
  kick();
}

function onMove(e: PointerEvent): void {
  if (!press || e.pointerId !== press.id || !nav) return;
  if (!press.drag) {
    const d = st.axis === 'x' ? Math.abs(e.clientX - press.sx) : Math.abs(e.clientY - press.sy);
    if (d < 8) return;
    press.drag = true;
    try {
      nav.setPointerCapture(e.pointerId);
    } catch {
      /* capture is a nicety */
    }
  }
  holdVisual();
  follow(e.clientX, e.clientY);
  kick();
}

function onUp(e: PointerEvent): void {
  if (!press || e.pointerId !== press.id) return;
  const wasDrag = press.drag;
  press = null;
  nav?.classList.remove('lg-press');
  st.tp = 0;
  if (wasDrag && e.type === 'pointerup') {
    const i = nearest();
    setTarget(i);
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    glideTo = '';
    kick();
    // a drag ends on a different element than it started, so no native click: select here
    if (!btns[i]?.classList.contains('on')) btns[i]?.click();
    return;
  }
  if (e.type === 'pointercancel') setTarget(activeIndex());
  kick();
}

// ---------------------------------------------------------------- iOS 26: condense while scrolling down
function onScroll(): void {
  if (!screenEl || !nav) return;
  const y = screenEl.scrollTop;
  if (Number.isNaN(lastScroll)) {
    lastScroll = y;
    return;
  }
  const d = y - lastScroll;
  if (Math.abs(d) < 6) return;
  lastScroll = y;
  const want = y > 48 && d > 0 && !reduced();
  if (want !== mini) {
    mini = want;
    nav.classList.toggle('lg-mini', mini);
  }
}

// ---------------------------------------------------------------- SVG refraction (Chromium only)
const refracts = (): boolean => {
  const ua = navigator.userAgent;
  // desktop only: SVG filters inside backdrop-filter are not GPU-accelerated on phones, and re-running them
  // under a scrolling page cost frames on Android; phones get the same blur-and-rim glass as Safari
  const fine = typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;
  return fine && /Chrome\/\d+/.test(ua) && !/iPhone|iPad|iPod|Android/.test(ua) && (window.CSS?.supports?.('backdrop-filter', 'blur(1px)') ?? false);
};
let svgRoot: SVGSVGElement | null = null;
const mapCache = new Map<string, string>();

/** displacement map for a rounded rect: pixels within `band` of the edge sample inward (a lens rim) */
function rimMap(w: number, h: number, r: number, band: number): string {
  const key = `${w}x${h}r${r}b${band}`;
  const hit = mapCache.get(key);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const cx = cv.getContext('2d');
  if (!cx) return '';
  const img = cx.createImageData(w, h);
  const hw = w / 2;
  const hh = h / 2;
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const x = px + 0.5 - hw;
      const y = py + 0.5 - hh;
      const qx = Math.abs(x) - (hw - r);
      const qy = Math.abs(y) - (hh - r);
      let nx = 0;
      let ny = 0;
      let dist: number;
      if (qx > 0 && qy > 0) {
        const l = Math.hypot(qx, qy) || 1;
        nx = (qx / l) * Math.sign(x);
        ny = (qy / l) * Math.sign(y);
        dist = r - l;
      } else if (qx > qy) {
        nx = Math.sign(x);
        dist = hw - Math.abs(x);
      } else {
        ny = Math.sign(y);
        dist = hh - Math.abs(y);
      }
      const m = dist < band ? Math.pow(1 - Math.max(0, dist) / band, 2) : 0;
      const o = (py * w + px) * 4;
      img.data[o] = Math.round(255 * (0.5 - 0.5 * nx * m));
      img.data[o + 1] = Math.round(255 * (0.5 - 0.5 * ny * m));
      img.data[o + 2] = 128;
      img.data[o + 3] = 255;
    }
  }
  cx.putImageData(img, 0, 0);
  const url = cv.toDataURL('image/png');
  mapCache.set(key, url);
  return url;
}

const NS = 'http://www.w3.org/2000/svg';
function filterDef(id: string, scale: number): SVGFilterElement {
  const f = document.createElementNS(NS, 'filter');
  f.setAttribute('id', id);
  f.setAttribute('filterUnits', 'userSpaceOnUse');
  f.setAttribute('primitiveUnits', 'userSpaceOnUse');
  f.setAttribute('color-interpolation-filters', 'sRGB');
  f.setAttribute('x', '0');
  f.setAttribute('y', '0');
  const im = document.createElementNS(NS, 'feImage');
  im.setAttribute('result', 'map');
  im.setAttribute('preserveAspectRatio', 'none');
  im.setAttribute('x', '0');
  im.setAttribute('y', '0');
  const dm = document.createElementNS(NS, 'feDisplacementMap');
  dm.setAttribute('in', 'SourceGraphic');
  dm.setAttribute('in2', 'map');
  dm.setAttribute('scale', String(scale));
  dm.setAttribute('xChannelSelector', 'R');
  dm.setAttribute('yChannelSelector', 'G');
  f.append(im, dm);
  return f;
}

function ensureSvg(): void {
  if (svgRoot || !refracts()) return;
  svgRoot = document.createElementNS(NS, 'svg');
  svgRoot.setAttribute('aria-hidden', 'true');
  svgRoot.setAttribute('width', '0');
  svgRoot.setAttribute('height', '0');
  svgRoot.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  svgRoot.append(filterDef('lg-f-bar', 22));
  document.body.appendChild(svgRoot);
  document.documentElement.classList.add('lg-refract');
}

function sizeFilter(id: string, w: number, h: number, r: number, band: number): void {
  const f = svgRoot?.querySelector<SVGFilterElement>(`#${id}`);
  if (!f || w < 2 || h < 2) return;
  const key = `${w}x${h}`;
  if (f.dataset.size === key) return;
  f.dataset.size = key;
  f.setAttribute('width', String(w));
  f.setAttribute('height', String(h));
  const im = f.querySelector('feImage')!;
  im.setAttribute('width', String(w));
  im.setAttribute('height', String(h));
  im.setAttribute('href', rimMap(w, h, Math.min(r, w / 2, h / 2), band));
}

function syncMaps(): void {
  if (!svgRoot || !nav || !boxes[0]) return;
  const w = Math.round(nav.offsetWidth);
  const h = Math.round(nav.offsetHeight);
  const nr = parseFloat(getComputedStyle(nav).borderTopLeftRadius) || h / 2;
  sizeFilter('lg-f-bar', w, h, nr, Math.min(16, h / 3));
}

// ---------------------------------------------------------------- binding the nav
/** first sight of a nav element: listeners, resize watch, lens snapped to the active tab */
function bind(n: HTMLElement): void {
  n.dataset.lg = '1';
  nav = n;
  lens = n.querySelector<HTMLElement>('.lg-lens');
  if (!lens) {
    n.insertAdjacentHTML('afterbegin', '<span class="lg-bar" aria-hidden="true"></span><span class="lg-lens" aria-hidden="true"></span>');
    lens = n.querySelector<HTMLElement>('.lg-lens');
  }
  hot = -1;
  moving = false;
  n.classList.add('lg-live');
  measure();
  n.addEventListener('pointerdown', onDown);
  n.addEventListener('pointermove', onMove);
  n.addEventListener('pointerup', onUp);
  n.addEventListener('pointercancel', onUp);
  ro?.disconnect();
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => {
      if (nav !== n || !n.isConnected) return;
      measure();
      setTarget(activeIndex());
      if (!st.ready) {
        st.x = st.tx;
        st.y = st.ty;
        st.ready = true;
      }
      kick();
    });
    ro.observe(n);
  }
}

/** the nav (new or carried over) now sits in this screen: aim the lens at its active tab and follow this screen's scroll */
function attach(n: HTMLElement): void {
  if (nav !== n) {
    nav = n;
    lens = n.querySelector<HTMLElement>('.lg-lens');
    btns = [...n.querySelectorAll<HTMLElement>('.nav-btn')];
    if (!boxes.length) measure();
  }
  setTarget(activeIndex());
  if (!st.ready) {
    st.x = st.tx;
    st.y = st.ty;
    st.vx = st.vy = 0;
    st.ready = true;
  }
  // a release mid-press (the click that rendered this screen) lets the swell settle
  if (!press) st.tp = 0;
  // V26: a carried-over lens already gliding (or resting) at this target is left alone: no style writes
  if (!lens?.style.transform) paint();
  kick();
  const sc = n.closest('.screen') as HTMLElement | null;
  if (sc !== screenEl) {
    screenEl?.removeEventListener('scroll', onScroll);
    screenEl = sc;
    // no scrollTop read here: that forced a layout of the new screen inside the swap. The first scroll event
    // takes the baseline, and a new screen always starts with the full bar.
    lastScroll = NaN;
    sc?.addEventListener('scroll', onScroll, { passive: true });
    if (mini) {
      mini = false;
      n.classList.remove('lg-mini');
    }
  }
}

/**
 * Carry the live nav into a freshly rendered screen: copy what the new markup says (active tab, aria-current,
 * labels, badge markup, the --i lens guess) onto the live element in place. Glass state classes (lg-*) stay.
 * Returns false when the two do not line up (different tabs), and the caller keeps the fresh nav instead.
 */
export function adoptNav(live: HTMLElement, fresh: HTMLElement): boolean {
  const lb = live.querySelectorAll<HTMLElement>('.nav-btn');
  const fb = fresh.querySelectorAll<HTMLElement>('.nav-btn');
  if (lb.length !== fb.length || !lb.length) return false;
  const i = fresh.style.getPropertyValue('--i');
  if (live.style.getPropertyValue('--i') !== i) live.style.setProperty('--i', i);
  for (const a of ['aria-label', 'class']) {
    if (a === 'class') {
      // keep the glass state classes, take everything else from the fresh markup
      const want = [...fresh.classList, ...[...live.classList].filter((c) => c.startsWith('lg-'))];
      if (want.join(' ') !== [...live.classList].join(' ')) live.className = want.join(' ');
    } else syncAttr(live, fresh, a);
  }
  lb.forEach((l, k) => {
    const f = fb[k];
    const hotNow = l.classList.contains('lg-hot');
    const cls = f.className + (hotNow ? ' lg-hot' : '');
    if (l.className !== cls) l.className = cls;
    for (const a of ['data-act', 'aria-current', 'aria-label', 'aria-disabled']) syncAttr(l, f, a);
    if (l.innerHTML !== f.innerHTML) l.innerHTML = f.innerHTML;
  });
  return true;
}
function syncAttr(l: Element, f: Element, a: string): void {
  const v = f.getAttribute(a);
  if (v === null) {
    if (l.hasAttribute(a)) l.removeAttribute(a);
  } else if (l.getAttribute(a) !== v) l.setAttribute(a, v);
}

function scan(root: HTMLElement): void {
  const n = root.querySelector<HTMLElement>('.screen:not(.leaving) > .bottom-nav, .screen:not(.leaving) .bottom-nav');
  if (n) {
    if (!n.dataset.lg) bind(n);
    attach(n);
  } else if (nav && !nav.isConnected) {
    press = null;
  }
}

export function installGlass(root: HTMLElement): void {
  if (typeof MutationObserver === 'undefined') return;
  ensureSvg();
  new MutationObserver(() => scan(root)).observe(root, { childList: true });
  scan(root);
}

if (typeof document !== 'undefined') {
  const go = () => {
    const root = document.getElementById('app');
    if (root) installGlass(root);
  };
  if (document.getElementById('app')) go();
  else document.addEventListener('DOMContentLoaded', go, { once: true });
}
