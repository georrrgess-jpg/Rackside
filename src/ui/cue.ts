import type { Item } from '../game/data';

/** Finished cue artwork drawn from item data: shaft, ferrule, joint, inlay pattern, wrap and butt. */
export function cueSvg(it: Item, cls = 'cue-art'): string {
  const c = it.colors ?? { butt: '#5a3420', wrap: '#2a1810', shaft: '#e9c98f', accent: '#c48a4a' };
  const a2 = c.accent2 ?? c.accent;
  const id = `g${it.id.replace(/[^a-z0-9]/gi, '')}`;
  // horizontal cue 0..400 x, centred on y=20, tip at the right; rotated by CSS
  const y = 20;
  const taper = (x: number) => 4.5 + (x / 400) * 9;
  const seg = (x0: number, x1: number, fill: string) =>
    `<path d="M${x0} ${y - taper(400 - x0)} L${x1} ${y - taper(400 - x1)} L${x1} ${y + taper(400 - x1)} L${x0} ${y + taper(400 - x0)} Z" fill="${fill}"/>`;
  const butt0 = 0;
  const butt1 = 150;
  let pat = '';
  const w = (x: number) => taper(400 - x);
  switch (it.pattern) {
    case 'bands':
      for (const x of [20, 46, 72, 98, 124]) pat += `<rect x="${x}" y="${y - w(x)}" width="5" height="${w(x) * 2}" fill="${c.accent}"/>`;
      break;
    case 'stripe':
      pat = `<path d="M${butt0 + 6} ${y - 2} L${butt1 - 4} ${y - 1.5} L${butt1 - 4} ${y + 1.5} L${butt0 + 6} ${y + 2} Z" fill="${c.accent}"/>`;
      break;
    case 'diamond':
      for (const x of [28, 62, 96, 130]) pat += `<path d="M${x - 10} ${y} L${x} ${y - w(x) + 1.5} L${x + 10} ${y} L${x} ${y + w(x) - 1.5} Z" fill="${c.accent}"/><circle cx="${x}" cy="${y}" r="2" fill="${a2}"/>`;
      break;
    case 'mosaic':
      for (let x = 10; x < butt1 - 6; x += 9) for (const dy of [-1, 1]) pat += `<rect x="${x}" y="${y + (dy < 0 ? -w(x) + 1.5 : 0.5)}" width="7" height="${w(x) - 2}" fill="${(x / 9 + (dy > 0 ? 1 : 0)) % 2 < 1 ? c.accent : a2}" opacity=".9"/>`;
      break;
    case 'circuit':
      pat = `<path d="M8 ${y - 3} H40 L48 ${y + 3} H90 L98 ${y - 3} H140" stroke="${c.accent}" stroke-width="1.6" fill="none"/>` + [40, 90, 140].map((x) => `<circle cx="${x}" cy="${y + (x === 90 ? 3 : -3)}" r="2.2" fill="${a2}"/>`).join('');
      break;
    case 'leaf':
      for (const x of [26, 58, 90, 122]) pat += `<ellipse cx="${x}" cy="${y - 2}" rx="9" ry="3" transform="rotate(-24 ${x} ${y - 2})" fill="${c.accent}"/><ellipse cx="${x + 8}" cy="${y + 2}" rx="8" ry="2.6" transform="rotate(24 ${x + 8} ${y + 2})" fill="${a2}"/>`;
      break;
    case 'chevron':
      for (const x of [20, 46, 72, 98, 124]) pat += `<path d="M${x} ${y - w(x) + 1} L${x + 10} ${y} L${x} ${y + w(x) - 1}" stroke="${c.accent}" stroke-width="2.6" fill="none"/>`;
      break;
    case 'dots':
      for (let x = 14; x < butt1 - 6; x += 14) pat += `<circle cx="${x}" cy="${y + ((x / 14) % 2 ? -2.5 : 2.5)}" r="2.4" fill="${(x / 14) % 3 < 1 ? a2 : c.accent}"/>`;
      break;
    case 'wave':
      pat = `<path d="M6 ${y} Q 20 ${y - 6} 34 ${y} T 62 ${y} T 90 ${y} T 118 ${y} T 146 ${y}" stroke="${c.accent}" stroke-width="2.2" fill="none"/>`;
      break;
    case 'rings':
      for (const x of [30, 36, 100, 106]) pat += `<rect x="${x}" y="${y - w(x)}" width="3" height="${w(x) * 2}" fill="${x > 60 ? a2 : c.accent}"/>`;
      break;
    case 'crown':
      for (const x of [24, 64, 104]) pat += `<path d="M${x} ${y + 4} L${x + 3} ${y - 4} L${x + 8} ${y + 1} L${x + 13} ${y - 4} L${x + 18} ${y + 1} L${x + 23} ${y - 4} L${x + 26} ${y + 4} Z" fill="${c.accent}"/>`;
      break;
  }
  return `<svg class="${cls}" viewBox="0 0 400 40" aria-hidden="true" preserveAspectRatio="xMidYMid meet">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient></defs>
    ${seg(0, 150, c.butt)}${seg(150, 158, c.accent)}${seg(158, 198, c.wrap)}${seg(198, 206, c.accent)}${seg(206, 386, c.shaft)}${seg(386, 396, '#f4efe4')}${seg(396, 400, '#3f78c8')}
    ${pat}
    <path d="M0 ${y - 10} L400 ${y - 3} L400 ${y + 3} L0 ${y + 10} Z" fill="url(#${id})"/>
  </svg>`;
}
