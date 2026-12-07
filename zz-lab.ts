import { ITEMS, item } from './src/game/data';
import { drawBallPreview } from './src/render/balls';
import { cueSvgString, cueTier, cueBuildOf } from './src/render/cuemodel';
import { weaveTile } from './src/render/table';

const q = new URLSearchParams(location.search);
const mode = q.get('m') ?? 'balls';
const dpr = Number(q.get('dpr') ?? 2);
const out = document.getElementById('out')!;
const ids = (q.get('ids') ?? '').split(',').filter(Boolean);
const zoom = Number(q.get('z') ?? 1);

function label(t: string) {
  const d = document.createElement('div');
  d.textContent = t;
  d.style.cssText = 'padding:2px 6px;color:#9bd';
  out.appendChild(d);
}

function rack(set: string, rcss: number, feltHex: string): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  const w = Math.ceil(rcss * 2 * 6);
  const h = Math.ceil(rcss * 2 * 5.2);
  cv.width = w * dpr;
  cv.height = h * dpr;
  cv.style.width = `${w * zoom}px`;
  cv.style.height = `${h * zoom}px`;
  cv.style.imageRendering = 'pixelated';
  const g = cv.getContext('2d')!;
  g.scale(dpr, dpr);
  g.fillStyle = feltHex;
  g.fillRect(0, 0, w, h);
  const it = item(set) ?? null;
  const order = [1, 10, 3, 9, 8, 11, 2, 14, 5, 12, 7, 13, 15, 4, 6];
  let k = 0;
  const x0 = w - rcss * 1.1;
  for (let col = 0; col < 5; col++)
    for (let row = 0; row <= col; row++) {
      const n = order[k++];
      const x = x0 - (4 - col) * rcss * 1.74 - 0;
      const y = h / 2 + (row - col / 2) * rcss * 2.02;
      drawBallPreview(g, it, n, x - rcss * 0.2, y, rcss, undefined, { felt: feltHex });
    }
  drawBallPreview(g, it, 0, rcss * 1.3, h / 2, rcss, undefined, { felt: feltHex });
  return cv;
}

if (mode === 'balls') {
  const r = Number(q.get('r') ?? 8);
  const felt = q.get('felt') ?? '#137d73';
  for (const id of ids.length ? ids : ITEMS.filter((i) => i.slot === 'balls' && /v12-|v13-/.test(i.id)).map((i) => i.id)) {
    label(id);
    out.appendChild(rack(id, r, felt));
  }
}
if (mode === 'cues') {
  const s = Number(q.get('s') ?? 0.67) * dpr;
  for (const id of ids.length ? ids : ITEMS.filter((i) => i.slot === 'cue' && /v12-|v13-/.test(i.id)).map((i) => i.id)) {
    const it = item(id)!;
    const c = it.colors!;
    const L = 470;
    const { svg, h } = cueSvgString({ butt: c.butt, wrap: c.wrap, shaft: c.shaft, accent: c.accent, accent2: c.accent2, ferrule: '#f4efe4', tip: '#3f78c8' }, it.pattern, { len: L, tipHalf: 2.6, buttHalf: 7.2, pad: 1 }, 'm', cueTier(it), cueBuildOf(it));
    const im = new Image();
    im.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = Math.ceil(L * s);
      cv.height = Math.ceil(h * s);
      cv.getContext('2d')!.drawImage(im, 0, 0, cv.width, cv.height);
      cv.style.background = '#137d73';
      cv.style.imageRendering = 'pixelated';
      cv.style.width = `${(cv.width / dpr) * zoom}px`;
      label(id);
      out.appendChild(cv);
    };
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
}
if (mode === 'felt') {
  for (const id of ids) {
    const it = item(id)!;
    const cv = document.createElement('canvas');
    cv.width = 360 * dpr;
    cv.height = 120 * dpr;
    cv.style.width = `${360 * zoom}px`;
    cv.style.height = `${120 * zoom}px`;
    cv.style.imageRendering = 'pixelated';
    const g = cv.getContext('2d')!;
    g.fillStyle = it.colors!.felt;
    g.fillRect(0, 0, cv.width, cv.height);
    const t = weaveTile(it.pattern!);
    if (t) {
      g.fillStyle = g.createPattern(t, 'repeat')!;
      g.fillRect(0, 0, cv.width, cv.height);
    }
    label(id);
    out.appendChild(cv);
  }
}
(window as unknown as { __ready: boolean }).__ready = true;
