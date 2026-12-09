/**
 * V17 player-card art (owner: Content): the emblems and frames that carry a `pattern` below are drawn as small inline
 * SVGs in the item's three colours (a = main, b = deep, c = highlight) instead of the plain CSS badge. No image files;
 * every drawing is a short string built on demand and cached by the caller's markup.
 */
export const V17_EMBLEMS = ['laurel', 'comet', 'rack', 'eclipse'] as const;
export const V17_FRAMES = ['filigree', 'neonline', 'ticket', 'rope'] as const;

const r1 = (n: number): string => (Math.round(n * 10) / 10).toString();

function emblem(p: string, a: string, b: string, c: string, u: string): string {
  const defs = `<radialGradient id="${u}g" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="${c}"/><stop offset=".5" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`;
  let o = '';
  if (p === 'laurel') {
    for (const s of [-1, 1])
      for (let i = 0; i < 9; i++) {
        const t = (i / 8) * 1.9 - 0.2;
        const x = 80 + s * Math.sin(t + 0.5) * 30;
        const y = 66 - Math.cos(t + 0.5) * 32;
        const rot = s * (t * 57 + 20);
        o += `<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="3.2" ry="8" transform="rotate(${r1(rot)} ${r1(x)} ${r1(y)}) rotate(${s * 28} ${r1(x)} ${r1(y)})" fill="url(#${u}g)" stroke="${b}" stroke-width=".6"/>`;
      }
    o += `<circle cx="80" cy="54" r="16" fill="${b}" stroke="${c}" stroke-width="2"/><circle cx="80" cy="54" r="11.5" fill="${a}" opacity=".25"/><text x="80" y="61.2" text-anchor="middle" font-family="DM Sans,sans-serif" font-weight="900" font-size="22" fill="${c}">8</text>`;
  } else if (p === 'comet') {
    o += `<path d="M100 36L38 82L70 56L58 80L90 48Z" fill="${a}" opacity=".5"/><path d="M96 40L54 74L76 54L70 70L92 46Z" fill="${c}" opacity=".6"/><circle cx="100" cy="36" r="13" fill="${a}" opacity=".3"/><circle cx="100" cy="36" r="9" fill="url(#${u}g)" stroke="${c}" stroke-width="1.4"/>`;
    for (const [x, y, s] of [[52, 30, 3], [122, 66, 2.4], [70, 20, 2], [112, 82, 2.6], [38, 56, 2]]) o += `<path d="M${x} ${y - s * 2}L${x + s * 0.5} ${y - s * 0.5}L${x + s * 2} ${y}L${x + s * 0.5} ${y + s * 0.5}L${x} ${y + s * 2}L${x - s * 0.5} ${y + s * 0.5}L${x - s * 2} ${y}L${x - s * 0.5} ${y - s * 0.5}Z" fill="${c}"/>`;
  } else if (p === 'rack') {
    o += `<path d="M80 12L132 86Q134 90 129 90L31 90Q26 90 28 86Z" fill="${b}" stroke="${a}" stroke-width="3.2" stroke-linejoin="round"/>`;
    let k = 0;
    for (let row = 0; row < 4; row++)
      for (let i = 0; i <= row; i++) {
        const x = 80 + (i - row / 2) * 16;
        const y = 34 + row * 15;
        o += `<circle cx="${r1(x)}" cy="${y}" r="6" fill="${k++ % 3 === 1 ? c : a}" stroke="${b}" stroke-width=".8"/><circle cx="${r1(x - 1.8)}" cy="${y - 2}" r="1.6" fill="#fff" opacity=".7"/>`;
      }
  } else {
    for (let i = 0; i < 28; i++) {
      const t = (i / 28) * Math.PI * 2;
      o += `<path d="M${r1(80 + Math.cos(t) * 21)} ${r1(50 + Math.sin(t) * 21)}L${r1(80 + Math.cos(t) * (i % 2 ? 30 : 38))} ${r1(50 + Math.sin(t) * (i % 2 ? 30 : 38))}" stroke="${i % 2 ? a : c}" stroke-width="${i % 2 ? 1.4 : 2}" stroke-linecap="round"/>`;
    }
    o += `<circle cx="80" cy="50" r="24" fill="${a}" opacity=".3"/><circle cx="80" cy="50" r="20" fill="${b}" stroke="${c}" stroke-width="1.6"/><path d="M64 46Q80 38 96 46" stroke="${a}" stroke-width="1" fill="none" opacity=".6"/>`;
  }
  return `<svg viewBox="0 0 160 100" aria-hidden="true"><defs>${defs}</defs>${o}</svg>`;
}

function frame(p: string, a: string, b: string, c: string, u: string): string {
  const defs = `<linearGradient id="${u}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}"/><stop offset=".5" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><filter id="${u}f" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.2"/></filter>`;
  const body = `<rect x="22" y="14" width="116" height="72" rx="8" fill="rgba(255,255,255,.05)"/>`;
  let o = '';
  if (p === 'filigree') {
    o += `<rect x="20" y="12" width="120" height="76" rx="9" fill="none" stroke="url(#${u}g)" stroke-width="4"/><rect x="26" y="18" width="108" height="64" rx="5" fill="none" stroke="${c}" stroke-width="1"/>`;
    for (const [x, y, sx, sy] of [[26, 18, 1, 1], [134, 18, -1, 1], [26, 82, 1, -1], [134, 82, -1, -1]])
      o += `<path d="M${x} ${y + sy * 16}Q${x + sx * 2} ${y + sy * 2} ${x + sx * 16} ${y}" stroke="${a}" stroke-width="1.6" fill="none"/><circle cx="${x + sx * 7}" cy="${y + sy * 7}" r="4.2" fill="none" stroke="${c}" stroke-width="1.4"/><circle cx="${x + sx * 7}" cy="${y + sy * 7}" r="1.5" fill="${a}"/>`;
    o += `<path d="M70 12L80 8L90 12L80 16Z" fill="${c}"/><path d="M70 88L80 92L90 88L80 84Z" fill="${c}"/>`;
  } else if (p === 'neonline') {
    o += `<rect x="20" y="12" width="120" height="76" rx="10" fill="none" stroke="${a}" stroke-width="5" opacity=".8" filter="url(#${u}f)"/><rect x="20" y="12" width="120" height="76" rx="10" fill="none" stroke="${a}" stroke-width="2.4"/><rect x="25" y="17" width="110" height="66" rx="6" fill="none" stroke="${c}" stroke-width="1" opacity=".9"/>`;
    for (const [x, y, sx, sy] of [[14, 6, 1, 1], [146, 6, -1, 1], [14, 94, 1, -1], [146, 94, -1, -1]]) o += `<path d="M${x} ${y + sy * 12}L${x} ${y}L${x + sx * 12} ${y}" stroke="${c}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  } else if (p === 'ticket') {
    o += `<path d="M18 12H142V40A8 8 0 0 0 142 56V88H18V56A8 8 0 0 0 18 40Z" fill="none" stroke="url(#${u}g)" stroke-width="3.6" stroke-linejoin="round"/><path d="M28 21H132M28 79H132" stroke="${c}" stroke-width="1.2" stroke-dasharray="4 3"/><path d="M26 28V72M134 28V72" stroke="${a}" stroke-width="1" stroke-dasharray="2 3"/>`;
    for (let i = 0; i < 5; i++) o += `<circle cx="${40 + i * 20}" cy="9" r="1.6" fill="${c}"/><circle cx="${40 + i * 20}" cy="91" r="1.6" fill="${c}"/>`;
  } else {
    o += `<rect x="21" y="13" width="118" height="74" rx="9" fill="none" stroke="${b}" stroke-width="6.4"/><rect x="21" y="13" width="118" height="74" rx="9" fill="none" stroke="${a}" stroke-width="5" stroke-dasharray="5 3.2"/><rect x="21" y="13" width="118" height="74" rx="9" fill="none" stroke="${c}" stroke-width="1" stroke-dasharray="2 6.2" opacity=".8"/>`;
    for (const [x, y] of [[21, 13], [139, 13], [21, 87], [139, 87]]) o += `<circle cx="${x}" cy="${y}" r="5.4" fill="${b}" stroke="${a}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="1.8" fill="${c}"/>`;
  }
  return `<svg viewBox="0 0 160 100" aria-hidden="true"><defs>${defs}</defs>${body}${o}</svg>`;
}

/** the inline SVG for a V17 emblem or frame pattern, or '' when the pattern is not a V17 one (the CSS badge draws those) */
export function cardArt(slot: string, pattern: string | undefined, a: string, b: string, c: string, uid: string): string {
  const u = `ca${uid.replace(/[^a-z0-9]/gi, '')}`;
  if (slot === 'emblem' && (V17_EMBLEMS as readonly string[]).includes(pattern ?? '')) return emblem(pattern!, a, b, c, u);
  if (slot === 'frame' && (V17_FRAMES as readonly string[]).includes(pattern ?? '')) return frame(pattern!, a, b, c, u);
  return '';
}
