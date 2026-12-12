/**
 * V17 player-card art (owner: Content): the emblems and frames that carry a `pattern` below are drawn as small inline
 * SVGs in the item's three colours (a = main, b = deep, c = highlight) instead of the plain CSS badge. No image files;
 * every drawing is a short string built on demand and cached by the caller's markup.
 */
export const V17_EMBLEMS = ['laurel', 'comet', 'rack', 'eclipse'] as const;
export const V17_FRAMES = ['filigree', 'neonline', 'ticket', 'rope'] as const;
/** V20 card art: emblems koi, fanfare, planet and mesa; frames deco, kintsugi, orbit and stitch */
export const V20_EMBLEMS = ['koi', 'fanfare', 'planet', 'mesa'] as const;
export const V20_FRAMES = ['deco', 'kintsugi', 'orbit', 'stitch'] as const;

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

/** V20 emblems on the same 160 x 100 plate (a = main, b = deep, c = highlight) */
function emblem20(p: string, a: string, b: string, c: string, u: string): string {
  const defs = `<radialGradient id="${u}g" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="${c}"/><stop offset=".5" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient>`;
  let o = '';
  if (p === 'koi') {
    // two koi chasing round a pond, nose to tail
    o += `<circle cx="80" cy="50" r="40" fill="${b}"/><circle cx="80" cy="50" r="40" fill="none" stroke="${c}" stroke-width="1.4" opacity=".6"/>`;
    for (const rot of [0, 180]) {
      o += `<g transform="rotate(${rot} 80 50)"><path d="M80 18C98 18 112 30 112 44C106 36 96 31 86 31C78 31 72 34 66 38L58 30L60 40C56 40 54 36 52 32C56 24 66 18 80 18Z" fill="url(#${u}g)" stroke="${b}" stroke-width=".8"/><path d="M58 30L48 24L52 34L46 42L58 38Z" fill="${c}" opacity=".9"/><ellipse cx="88" cy="24" rx="7" ry="3.4" fill="${c}" opacity=".85"/><ellipse cx="74" cy="26" rx="4" ry="2.2" fill="${c}" opacity=".7"/><circle cx="104" cy="32" r="1.6" fill="${b}"/><path d="M96 38L102 46L92 41Z" fill="${c}" opacity=".8"/></g>`;
    }
    o += `<circle cx="80" cy="50" r="5" fill="${c}" opacity=".35"/><circle cx="80" cy="50" r="10" fill="none" stroke="${c}" stroke-width=".8" opacity=".35"/>`;
  } else if (p === 'fanfare') {
    // an art-deco sunrise fan: stepped ribs opening over a stepped base, with a gem at the hinge
    for (let i = 0; i < 9; i++) {
      const t0 = Math.PI + (i * Math.PI) / 9;
      const t1 = t0 + Math.PI / 9;
      const R = i % 2 ? 40 : 46;
      o += `<path d="M80 74L${r1(80 + Math.cos(t0) * R)} ${r1(74 + Math.sin(t0) * R)}A${R} ${R} 0 0 1 ${r1(80 + Math.cos(t1) * R)} ${r1(74 + Math.sin(t1) * R)}Z" fill="${i % 2 ? b : `url(#${u}g)`}" stroke="${a}" stroke-width="1"/>`;
    }
    o += `<path d="M80 74m-30 0a30 30 0 0 1 60 0" fill="none" stroke="${c}" stroke-width="1.4"/><path d="M80 74m-18 0a18 18 0 0 1 36 0" fill="${b}" stroke="${a}" stroke-width="1.6"/><path d="M40 74H120V80H112V86H48V80H40Z" fill="${a}" stroke="${b}" stroke-width="1"/><path d="M80 60L86 68L80 76L74 68Z" fill="${c}"/>`;
  } else if (p === 'planet') {
    // a ringed planet with a moon, the ring passing behind and in front of the globe
    o += `<ellipse cx="80" cy="52" rx="56" ry="13" transform="rotate(-14 80 52)" fill="none" stroke="${a}" stroke-width="5" opacity=".55"/><circle cx="80" cy="52" r="26" fill="url(#${u}g)" stroke="${b}" stroke-width="1"/><path d="M58 44Q80 38 102 44M56 56Q80 50 104 56" stroke="${b}" stroke-width="2.4" fill="none" opacity=".35"/>`;
    o += `<path d="M24.6 65.5A56 13 -14 0 0 135.4 38.5" transform="rotate(0)" fill="none" stroke="${c}" stroke-width="3"/><circle cx="128" cy="24" r="6" fill="${c}"/><circle cx="126" cy="22.5" r="1.4" fill="${b}" opacity=".4"/>`;
    for (const [x, y] of [[30, 22], [44, 84], [140, 74], [112, 14]]) o += `<circle cx="${x}" cy="${y}" r="1.4" fill="${c}"/>`;
  } else {
    // mesa sunset: a striped sun sinking behind stepped desert mesas
    o += `<circle cx="80" cy="58" r="34" fill="url(#${u}g)"/>`;
    for (let i = 0; i < 4; i++) o += `<rect x="40" y="${62 + i * 7}" width="80" height="${2.2 + i * 0.6}" fill="${b}"/>`;
    o += `<path d="M18 92L34 64H58L66 74H74L84 52H108L124 92Z" fill="${b}" stroke="${a}" stroke-width="1.4" stroke-linejoin="round"/><path d="M86 60H106M88 68H110M40 72H56" stroke="${a}" stroke-width="1.2" opacity=".7"/><path d="M14 92H146" stroke="${c}" stroke-width="2"/>`;
  }
  return `<svg viewBox="0 0 160 100" aria-hidden="true"><defs>${defs}</defs>${o}</svg>`;
}

/** V20 frames */
function frame20(p: string, a: string, b: string, c: string, u: string): string {
  const defs = `<linearGradient id="${u}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}"/><stop offset=".5" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const body = `<rect x="22" y="14" width="116" height="72" rx="8" fill="rgba(255,255,255,.05)"/>`;
  let o = '';
  if (p === 'deco') {
    // stepped art-deco corners and a sunburst crest at the top and bottom
    o += `<path d="M30 12H130V18H138V26H144V74H138V82H130V88H30V82H22V74H16V26H22V18H30Z" fill="none" stroke="url(#${u}g)" stroke-width="3.2" stroke-linejoin="miter"/><rect x="26" y="20" width="108" height="60" fill="none" stroke="${c}" stroke-width=".9"/>`;
    for (const yy of [12, 88]) {
      const s = yy < 50 ? 1 : -1;
      for (let i = 0; i < 7; i++) {
        const t = Math.PI * (0.15 + (0.7 * i) / 6);
        o += `<path d="M80 ${yy}L${r1(80 + Math.cos(t) * 13)} ${r1(yy - s * Math.sin(t) * -9)}" stroke="${c}" stroke-width="1.2"/>`;
      }
      o += `<circle cx="80" cy="${yy}" r="3.2" fill="${a}" stroke="${b}" stroke-width="1"/>`;
    }
  } else if (p === 'kintsugi') {
    // a dark lacquer border broken and mended with gold seams
    o += `<rect x="20" y="12" width="120" height="76" rx="9" fill="none" stroke="${b}" stroke-width="9"/><rect x="15.5" y="7.5" width="129" height="85" rx="12" fill="none" stroke="${a}" stroke-width="1" opacity=".55"/><rect x="24.5" y="16.5" width="111" height="67" rx="5" fill="none" stroke="${a}" stroke-width="1" opacity=".55"/>`;
    for (const d of ['M32 7L36 11L33 13L38 17', 'M38 17L44 18', 'M96 7L92 11L97 13L94 17', 'M146 38L141 42L143 46L138 49', 'M141 42L139 36', 'M122 93L118 88L123 86L119 82', 'M56 93L60 88L55 86L59 82', 'M59 82L65 83', 'M14 64L19 60L17 56L23 53']) o += `<path d="${d}" stroke="${a}" stroke-width="2.6" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" stroke="${c}" stroke-width=".9" fill="none" stroke-linecap="round"/>`;
  } else if (p === 'orbit') {
    // two elliptical orbits round the card with a planet riding each one
    o += `<rect x="22" y="14" width="116" height="72" rx="10" fill="none" stroke="${a}" stroke-width="2"/><ellipse cx="80" cy="50" rx="66" ry="44" fill="none" stroke="${c}" stroke-width="1" stroke-dasharray="3 3" opacity=".8"/><ellipse cx="80" cy="50" rx="72" ry="36" fill="none" stroke="${a}" stroke-width="1" opacity=".6"/>`;
    o += `<circle cx="138" cy="34" r="5.5" fill="url(#${u}g)" stroke="${b}" stroke-width="1"/><circle cx="24" cy="70" r="4" fill="${c}"/><circle cx="58" cy="8" r="2" fill="${c}"/><circle cx="110" cy="92" r="2.6" fill="${a}"/>`;
  } else {
    // a flame-stitch border: stepped zigzag bands in the three colours
    let z1 = '';
    let z2 = '';
    for (let x = 20; x <= 140; x += 6) {
      const up = ((x - 20) / 6) % 2 === 0;
      z1 += `${x === 20 ? 'M' : 'L'}${x} ${up ? 10 : 16}`;
      z2 += `${x === 20 ? 'M' : 'L'}${x} ${up ? 90 : 84}`;
    }
    let s1 = '';
    let s2 = '';
    for (let y = 16; y <= 84; y += 6) {
      const up = ((y - 16) / 6) % 2 === 0;
      s1 += `${y === 16 ? 'M' : 'L'}${up ? 16 : 22} ${y}`;
      s2 += `${y === 16 ? 'M' : 'L'}${up ? 144 : 138} ${y}`;
    }
    o += `<rect x="20" y="13" width="120" height="74" rx="4" fill="none" stroke="${b}" stroke-width="7"/>`;
    for (const [d, col] of [[z1, a], [z2, a], [s1, c], [s2, c]]) o += `<path d="${d}" stroke="${col}" stroke-width="2.2" fill="none" stroke-linejoin="round"/>`;
    o += `<rect x="26" y="20" width="108" height="60" rx="3" fill="none" stroke="${c}" stroke-width=".8" opacity=".7"/>`;
  }
  return `<svg viewBox="0 0 160 100" aria-hidden="true"><defs>${defs}</defs>${body}${o}</svg>`;
}

/** the inline SVG for a V17 emblem or frame pattern, or '' when the pattern is not a V17 one (the CSS badge draws those) */
export function cardArt(slot: string, pattern: string | undefined, a: string, b: string, c: string, uid: string): string {
  const u = `ca${uid.replace(/[^a-z0-9]/gi, '')}`;
  if (slot === 'emblem' && (V17_EMBLEMS as readonly string[]).includes(pattern ?? '')) return emblem(pattern!, a, b, c, u);
  if (slot === 'frame' && (V17_FRAMES as readonly string[]).includes(pattern ?? '')) return frame(pattern!, a, b, c, u);
  if (slot === 'emblem' && (V20_EMBLEMS as readonly string[]).includes(pattern ?? '')) return emblem20(pattern!, a, b, c, u);
  if (slot === 'frame' && (V20_FRAMES as readonly string[]).includes(pattern ?? '')) return frame20(pattern!, a, b, c, u);
  return '';
}
