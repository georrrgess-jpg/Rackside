/** One coherent icon set (24px grid, rounded strokes). */
const P: Record<string, string> = {
  pause: '<rect x="6" y="5" width="4" height="14" rx="1.5" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1.5" fill="currentColor"/>',
  info: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="10.8" y="10.5" width="2.4" height="7" rx="1.2" fill="currentColor"/><circle cx="12" cy="7.4" r="1.5" fill="currentColor"/>',
  left: '<path d="M15 5 L8 12 L15 19" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  right: '<path d="M9 5 L16 12 L9 19" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  back: '<path d="M20 12 H5 M11 5 L4 12 L11 19" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  home: '<path d="M3.5 11.5 L12 4 L20.5 11.5 M6 10 V20 H10 V14.5 H14 V20 H18 V10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  gear: '<path fill="currentColor" fill-rule="evenodd" d="M10.3 2h3.4l.5 2.6a7.6 7.6 0 0 1 1.9.8l2.2-1.5 2.4 2.4-1.5 2.2c.35.6.6 1.25.8 1.9l2.6.5v3.4l-2.6.5a7.6 7.6 0 0 1-.8 1.9l1.5 2.2-2.4 2.4-2.2-1.5a7.6 7.6 0 0 1-1.9.8l-.5 2.6h-3.4l-.5-2.6a7.6 7.6 0 0 1-1.9-.8l-2.2 1.5-2.4-2.4 1.5-2.2a7.6 7.6 0 0 1-.8-1.9L2 13.7v-3.4l2.6-.5c.2-.65.45-1.3.8-1.9L3.9 5.7l2.4-2.4 2.2 1.5c.6-.35 1.25-.6 1.9-.8ZM12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8Z"/>',
  trophy: '<path d="M7 4h10v4a5 5 0 0 1-10 0V4Z" fill="#ffc45f"/><path d="M7 6H4.5a2.5 2.5 0 0 0 2.5 4M17 6h2.5a2.5 2.5 0 0 1-2.5 4" fill="none" stroke="#ffc45f" stroke-width="1.8"/><rect x="10.5" y="12.5" width="3" height="4" fill="#e0a42c"/><rect x="7.5" y="16.5" width="9" height="3" rx="1" fill="#ffc45f"/>',
  cap: '<path d="M12 4 L22 9 L12 14 L2 9 Z" fill="#ffc45f"/><path d="M6 11.5v4c0 1.5 3 3 6 3s6-1.5 6-3v-4l-6 3-6-3Z" fill="#e0a42c"/><path d="M20 9.5v5" stroke="#ffc45f" stroke-width="1.6" stroke-linecap="round"/>',
  club: '<circle cx="8" cy="8" r="3" fill="currentColor"/><circle cx="16" cy="8" r="3" fill="currentColor"/><path d="M2.5 18c0-3 2.5-5 5.5-5s5.5 2 5.5 5Z M10.5 18c0-3 2.5-5 5.5-5s5.5 2 5.5 5Z" fill="currentColor"/>',
  play: '<path d="M7 4.5 L19 12 L7 19.5 Z" fill="currentColor"/>',
  retry: '<path d="M19 12a7 7 0 1 1-2.05-4.95" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M19.5 3.5v5h-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
  brush: '<path d="M14.5 4.5l5 5-8 8-5-5Z" fill="currentColor"/><path d="M6 13.5c-2 0-3 1.5-3 3.5 0 1.5-.5 2.5-1 3 3 0 7-.5 7-4Z" fill="currentColor"/>',
  target: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2.4"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  star: '<path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8Z" fill="#ffc45f"/>',
  note: '<path d="M9 18.5V6l11-2.5V16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><circle cx="6.5" cy="18.5" r="2.8" fill="currentColor"/><circle cx="17.5" cy="16" r="2.8" fill="currentColor"/>',
  replay: '<path d="M5 12a7 7 0 1 0 2.05-4.95" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M4.5 3.5v5h5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M10.5 9.5l4.5 2.5-4.5 2.5Z" fill="currentColor"/>',
  mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4Z" fill="currentColor"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4Z" fill="currentColor"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  flame: '<path d="M12 2.5c.6 3.2 4.8 5 4.8 10a4.8 4.8 0 0 1-9.6 0c0-2.3 1.3-3.6 2.2-4.6.2 1.6 1 2.6 2 3 .1-3.3-.6-5.8.6-8.4Z" fill="currentColor"/>',
  shield: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>',
  bank: '<path d="M4 18l8-12 8 12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M2 20.5h20" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  run: '<circle cx="6" cy="12" r="3" fill="currentColor"/><circle cx="13" cy="12" r="3" fill="currentColor" opacity=".7"/><circle cx="20" cy="12" r="3" fill="currentColor" opacity=".4"/>',
  escape: '<path d="M3 20h18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M5 5l7 13 7-13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  combo: '<circle cx="8" cy="13" r="4.2" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="16.5" cy="9.5" r="4.2" fill="currentColor"/>',
  eight: '<circle cx="12" cy="12" r="9" fill="currentColor"/><circle cx="12" cy="12" r="4.4" fill="#fff"/><text x="12" y="14.6" text-anchor="middle" font-size="7" font-weight="800" font-family="system-ui,sans-serif" fill="#151319">8</text>',
  shelf: '<path d="M3 18h18M5 18V9h4v9M10 18V6h4v12M15 18v-7h4v7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>',
  coins: '<ellipse cx="10" cy="8" rx="6.5" ry="3" fill="currentColor"/><path d="M3.5 8v4c0 1.7 2.9 3 6.5 3s6.5-1.3 6.5-3V8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 16.5v2c0 1.7 2.9 3 6.5 3s6.5-1.3 6.5-3v-4" fill="none" stroke="currentColor" stroke-width="2"/>',
  sign: '<path d="M12 2.5v4M7 6.5h10l3 4-3 4H7z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M12 14.5V21" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  pauseSm: '<rect x="6.5" y="5" width="4" height="14" rx="1.5" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1.5" fill="currentColor"/>',
  rotate: '<rect x="7" y="3" width="10" height="18" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 9a9 9 0 0 1 4-5M21 15a9 9 0 0 1-4 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  home2: '<path d="M3.5 11.5L12 4l8.5 7.5V20h-5.5v-5h-6v5H3.5z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>',
  bag: '<path d="M5 8h14l-1.2 12.2a1.5 1.5 0 0 1-1.5 1.3H7.7a1.5 1.5 0 0 1-1.5-1.3z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M9 10.5V7a3 3 0 0 1 6 0v3.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
  // ---- V15 match HUD set: one 24px grid, 2px strokes, round caps and joins. Only the in-match HUD uses these.
  'hud-pause': '<path d="M8.4 6.2v11.6M15.6 6.2v11.6" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/>',
  'hud-info': '<path d="M12 3.2a8.8 8.8 0 1 0 .01 0z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 11v5.4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="12" cy="7.7" r="1.35" fill="currentColor"/>',
  'hud-safety': '<path d="M12 3.2l7 2.7v5.3c0 4.3-2.9 7.7-7 9.6-4.1-1.9-7-5.3-7-9.6V5.9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8.9 12.1l2.3 2.3 4-4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  'hud-bank': '<path d="M3.5 4.2h17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M5.6 17.4L11.6 6.2l7 11.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="5.2" cy="19" r="1.9" fill="currentColor"/><path d="M19.8 14.4l-.7 3.6-3.5-.9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  'hud-guide': '<path d="M2.8 12S6.2 6 12 6s9.2 6 9.2 6-3.4 6-9.2 6S2.8 12 2.8 12z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  'hud-ff': '<path class="c1" d="M4.5 6.5l6 5.5-6 5.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path class="c2" d="M12.5 6.5l6 5.5-6 5.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 7v10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  'hud-left': '<path d="M12.6 5.8L6.4 12l6.2 6.2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M18.6 8.4L15 12l3.6 3.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".5"/>',
  'hud-right': '<path d="M11.4 5.8l6.2 6.2-6.2 6.2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.4 8.4L9 12l-3.6 3.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".5"/>',
  'hud-bih': '<circle cx="9" cy="9" r="5.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6.8 7a3 3 0 0 1 2-1" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M13 12.4l8 3.2-3.4 1.4 2.4 3.6-1.9 1.2-2.4-3.6-2.8 2.4z" fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linejoin="round"/>',
  cue: '<path d="M3 21 L19 5" stroke="#e9c98f" stroke-width="3" stroke-linecap="round"/><path d="M3 21 L9 15" stroke="#6b3a24" stroke-width="4" stroke-linecap="round"/><circle cx="20" cy="4" r="1.6" fill="#3f78c8"/>',
};

// ---------------------------------------------------------------- mode art (64x64, multi-colour)
// Detailed inline art for the Home mode medallions. Procedural SVG only (no images, no filters); every
// instance gets its own gradient ids ($ID is replaced per render) so repeated art never shares defs.
const STAR = 'M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8Z';
const SPARK = 'M0-4.5 1.1-1.1 4.5 0 1.1 1.1 0 4.5-1.1 1.1-4.5 0-1.1-1.1Z';
const GOLD = (id: string) => `<linearGradient id="$ID${id}" x1=".1" y1="0" x2=".9" y2="1"><stop offset="0" stop-color="#fff6cc"/><stop offset=".3" stop-color="#ffd86f"/><stop offset=".68" stop-color="#f6a82c"/><stop offset="1" stop-color="#bd680c"/></linearGradient>`;
const BALL = (cx: number, cy: number, r: number, c: string) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c}"/><circle cx="${cx + r * 0.28}" cy="${cy + r * 0.32}" r="${r * 0.78}" fill="#000" opacity=".14"/><circle cx="${cx - r * 0.34}" cy="${cy - r * 0.38}" r="${r * 0.3}" fill="#fff" opacity=".75"/>`;
const CUE = (rot: number) =>
  `<g transform="translate(32 32) rotate(${rot}) scale(.8) translate(-32 -32)"><rect x="30.7" y="1.5" width="2.6" height="3.4" rx=".9" fill="#5fb0ff"/><rect x="30.4" y="4.8" width="3.2" height="3.2" fill="#f5efe0"/><polygon points="30.6,8 33.4,8 34.4,40 29.6,40" fill="url(#$IDm)"/><polygon points="29.6,40 34.4,40 35.8,61 28.2,61" fill="url(#$IDw)"/><rect x="29.2" y="43" width="5.6" height="1.6" fill="#ffc45f"/><rect x="28.8" y="53" width="6.4" height="1.6" fill="#ffc45f"/><rect x="31.4" y="9" width=".9" height="29" rx=".4" fill="#fff" opacity=".55"/></g>`;
const ART: Record<string, string> = {
  ranked: `<defs>${GOLD('g')}<linearGradient id="$IDd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e59a2e"/><stop offset="1" stop-color="#7a410a"/></linearGradient><path id="$IDl" d="M0 0C2.6-3.4 6.6-3.6 9-1.2 6.6 1.9 2.6 2.4 0 0Z"/></defs>
<g id="$IDwr" fill="#9ff7ea" opacity=".8"><use href="#$IDl" transform="translate(23.4 53.5) rotate(-160)"/><use href="#$IDl" transform="translate(14.3 47.7) rotate(-135)"/><use href="#$IDl" transform="translate(8.5 38.6) rotate(-110)"/><use href="#$IDl" transform="translate(7.1 27.8) rotate(-85)"/><use href="#$IDl" transform="translate(10.3 17.5) rotate(-60)"/></g>
<g transform="translate(64 0) scale(-1 1)" fill="#9ff7ea" opacity=".8"><use href="#$IDl" transform="translate(23.4 53.5) rotate(-160)"/><use href="#$IDl" transform="translate(14.3 47.7) rotate(-135)"/><use href="#$IDl" transform="translate(8.5 38.6) rotate(-110)"/><use href="#$IDl" transform="translate(7.1 27.8) rotate(-85)"/><use href="#$IDl" transform="translate(10.3 17.5) rotate(-60)"/></g>
<path d="M20 15H15.5C15.5 22 18 26 23 27.5M44 15h4.5C48.5 22 46 26 41 27.5" fill="none" stroke="url(#$IDg)" stroke-width="3.2" stroke-linecap="round"/>
<path d="M20 9H44V21C44 30 38.6 36.5 32 36.5S20 30 20 21Z" fill="url(#$IDg)" stroke="#b9680c" stroke-width=".8"/>
<path d="M24.5 12.5C23.6 21 25.4 28 30 32.5" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.2" stroke-linecap="round"/>
<path d="M29 36.5h6l1.4 7.5H27.6Z" fill="url(#$IDd)"/>
<path d="M23 44h18l2.4 6.5H20.6Z" fill="url(#$IDg)" stroke="#b9680c" stroke-width=".7"/>
<rect x="17.5" y="50.5" width="29" height="6" rx="2" fill="url(#$IDd)"/><rect x="17.5" y="50.5" width="29" height="2" rx="1" fill="#fff" opacity=".35"/>
<g transform="translate(32 21.5) scale(.72) translate(-12 -12)"><path d="${STAR}" fill="#fff8dc" stroke="#d98a1c" stroke-width="1.2" stroke-linejoin="round"/></g>
<g transform="translate(52 10) scale(1.1)"><path class="tw" d="${SPARK}" fill="#fff8dc"/></g><g transform="translate(11 45) scale(.8)"><path class="tw tw2" d="${SPARK}" fill="#fff8dc"/></g>`,
  nights: `<defs>${GOLD('g')}<linearGradient id="$IDb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d0" stop-opacity=".95"/><stop offset="1" stop-color="#ffd27a" stop-opacity=".04"/></linearGradient><radialGradient id="$IDp"><stop offset="0" stop-color="#fff3c0" stop-opacity=".95"/><stop offset="1" stop-color="#ffb84a" stop-opacity="0"/></radialGradient></defs>
<path d="M27 10 37 10 59 56H5Z" fill="url(#$IDb)"/><ellipse cx="32" cy="56" rx="26" ry="5.2" fill="url(#$IDp)"/>
<rect x="23" y="2.5" width="18" height="9.5" rx="3.2" fill="#4b3a78"/><rect x="23" y="2.5" width="18" height="3" rx="1.5" fill="#7a63b0"/><rect x="25.5" y="10" width="13" height="3.6" rx="1.6" fill="#fff4bd"/><rect x="29.5" y="0" width="5" height="3" rx="1" fill="#2a1d4a"/>
<g transform="translate(13.5 14.5) scale(1.55)"><path d="${STAR}" fill="url(#$IDg)" stroke="#b9680c" stroke-width=".7" stroke-linejoin="round"/><path d="M12 5.6l1.7 3.9" stroke="#fff" stroke-opacity=".7" stroke-width="1" stroke-linecap="round"/></g>
<g transform="translate(5 30) scale(.55)"><path class="tw" d="${STAR}" fill="url(#$IDg)"/></g><g transform="translate(46 24) scale(.6)"><path class="tw tw2" d="${STAR}" fill="url(#$IDg)"/></g>
<path d="M8 56c8-3 40-3 48 0" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.4" stroke-linecap="round"/>`,
  tours: `<defs><linearGradient id="$IDp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6e0"/><stop offset="1" stop-color="#e8d2a2"/></linearGradient><linearGradient id="$IDq" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0dcae"/><stop offset="1" stop-color="#d4b97c"/></linearGradient><linearGradient id="$IDr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff8f9c"/><stop offset=".55" stop-color="#ee4a62"/><stop offset="1" stop-color="#a3182f"/></linearGradient></defs>
<ellipse cx="32" cy="58" rx="24" ry="3" fill="#000" opacity=".25"/>
<path d="M6 27 20 22 34 27 48 22 58 25V54L48 58 34 53 20 58 6 54Z" fill="url(#$IDp)" stroke="#b38f4c" stroke-width=".8" stroke-linejoin="round"/>
<path d="M20 22 34 27V53L20 58Z" fill="url(#$IDq)"/><path d="M48 22 58 25V54L48 58Z" fill="url(#$IDq)"/>
<path d="M20 22V58M34 27V53M48 22V58" stroke="#b38f4c" stroke-opacity=".5" stroke-width=".7"/>
<path d="M9 36c4 .5 5-4 9-2.5s2 7 7 6.5 5-6 9-5 3 5 8 3 4-6 4-6" fill="none" stroke="#2bb8a8" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="3.4 3.6"/>
<circle cx="10" cy="37" r="2.4" fill="#ffc45f" stroke="#a8641a" stroke-width=".8"/><circle cx="31" cy="38.5" r="2.4" fill="#49e4d2" stroke="#157a70" stroke-width=".8"/>
<path d="M46 31C46 31 38 23.5 38 17.2A8 8 0 0 1 54 17.2C54 23.5 46 31 46 31Z" fill="url(#$IDr)" stroke="#7a1022" stroke-width=".8"/>
<circle cx="46" cy="17.2" r="3.3" fill="#fff4e6"/><circle cx="44.8" cy="12.8" r="1.6" fill="#fff" opacity=".7"/>
<g transform="translate(56 8) scale(.9)"><path class="tw" d="${SPARK}" fill="#fff8dc"/></g>`,
  academy: `<defs><linearGradient id="$IDc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6c58a8"/><stop offset="1" stop-color="#2a1d4a"/></linearGradient><linearGradient id="$IDt" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3a2a66"/><stop offset="1" stop-color="#1c1236"/></linearGradient>${GOLD('g')}</defs>
<path d="M17 29V40C17 45 24 49 32 49S47 45 47 40V29L32 36Z" fill="url(#$IDt)" stroke="#ffc45f" stroke-width=".9" stroke-linejoin="round"/>
<path d="M32 8 59 21 32 34 5 21Z" fill="url(#$IDc)" stroke="#ffc45f" stroke-width="1.4" stroke-linejoin="round"/>
<path d="M32 8 59 21 32 21Z" fill="#fff" opacity=".16"/>
<path d="M32 21 55 24.6V39" fill="none" stroke="url(#$IDg)" stroke-width="1.8" stroke-linecap="round"/>
<circle cx="32" cy="21" r="2.8" fill="url(#$IDg)" stroke="#a8641a" stroke-width=".6"/>
<path d="M55 38.5 52.6 47.5H57.4Z" fill="url(#$IDg)"/><rect x="53" y="36" width="4" height="3.4" rx="1.2" fill="url(#$IDg)"/>
<path d="M45 49.5 53 46.2 61 49.5 53 52.8Z" fill="#a9d4ff"/><path d="M45 49.5 53 52.8V61L45 57.8Z" fill="#3f78c8"/><path d="M53 52.8 61 49.5V57.8L53 61Z" fill="#2a56a0"/>
<ellipse cx="53" cy="49.6" rx="3.2" ry="1.2" fill="#fff" opacity=".4"/>
<g transform="translate(41 44) scale(.7)"><path class="tw" d="${SPARK}" fill="#9ff7ea"/></g><g transform="translate(10 12) scale(.8)"><path class="tw tw2" d="${SPARK}" fill="#fff8dc"/></g>`,
  workshop: `<defs><linearGradient id="$IDs" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9fb2c6"/><stop offset=".5" stop-color="#eaf2fa"/><stop offset="1" stop-color="#7c90a6"/></linearGradient><linearGradient id="$IDw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e8a24a"/><stop offset="1" stop-color="#8a4a18"/></linearGradient><linearGradient id="$IDb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7ff3e3"/><stop offset="1" stop-color="#e0589a"/></linearGradient></defs>
<g transform="translate(32 32) rotate(42) translate(-32 -32)"><rect x="29" y="14" width="6" height="42" rx="3" fill="url(#$IDs)"/><path d="M26.4 7.6A7.4 7.4 0 1 0 37.6 7.6" fill="none" stroke="url(#$IDs)" stroke-width="5" stroke-linecap="round"/><circle cx="32" cy="51" r="1.5" fill="#4a5a6c"/><rect x="30.6" y="16" width="1.2" height="30" rx=".6" fill="#fff" opacity=".6"/></g>
<g transform="translate(32 32) rotate(-42) translate(-32 -32)"><rect x="29.4" y="24" width="5.2" height="34" rx="2.6" fill="url(#$IDw)"/><rect x="28" y="17.5" width="8" height="8" rx="1.4" fill="url(#$IDs)"/><path d="M28.4 17.5C27.6 10 29.8 5.4 32 2.6 34.2 5.4 36.4 10 35.6 17.5Z" fill="url(#$IDb)"/><path d="M30 15C29.6 10 30.6 7 32 5" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.1" stroke-linecap="round"/></g>
<g transform="translate(52 14) scale(.9)"><path class="tw" d="${SPARK}" fill="#fff8dc"/></g><circle cx="10" cy="52" r="2" fill="#ffc45f"/>`,
  versus: `<defs><linearGradient id="$IDm" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f6dfa8"/><stop offset="1" stop-color="#cfa65c"/></linearGradient><linearGradient id="$IDw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a4a2c"/><stop offset="1" stop-color="#3a1c10"/></linearGradient>${GOLD('g')}</defs>
${CUE(42)}${CUE(-42)}
<circle cx="54.5" cy="9" r="5.6" fill="#3f78c8"/><circle cx="55.9" cy="10.4" r="4.4" fill="#000" opacity=".16"/><circle cx="52.6" cy="6.8" r="1.7" fill="#fff" opacity=".8"/>
<circle cx="9.5" cy="9" r="5.6" fill="#ffd34d"/><circle cx="10.9" cy="10.4" r="4.4" fill="#000" opacity=".14"/><circle cx="7.6" cy="6.8" r="1.7" fill="#fff" opacity=".8"/>
<circle cx="32" cy="32" r="11" fill="url(#$IDg)" stroke="#fff4d0" stroke-width="1.6"/><circle cx="32" cy="32" r="8.6" fill="none" stroke="#b9680c" stroke-opacity=".5" stroke-width=".8"/>
<text x="32" y="36.4" text-anchor="middle" font-size="12.5" font-weight="800" font-style="italic" font-family="'Barlow Condensed','Arial Narrow',sans-serif" fill="#3a1c10">VS</text>
<g transform="translate(32 56) scale(.8)"><path class="tw" d="${SPARK}" fill="#fff8dc"/></g>`,
  career: `<defs>${GOLD('g')}<linearGradient id="$IDs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f7fb"/><stop offset="1" stop-color="#8d9cb4"/></linearGradient><linearGradient id="$IDz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0b27a"/><stop offset="1" stop-color="#a45a22"/></linearGradient></defs>
<rect x="5" y="36" width="17" height="21" rx="2.4" fill="url(#$IDs)"/><rect x="24" y="26" width="17" height="31" rx="2.4" fill="url(#$IDg)"/><rect x="43" y="42" width="16" height="15" rx="2.4" fill="url(#$IDz)"/>
<g font-family="'Barlow Condensed',sans-serif" font-weight="800" font-style="italic" font-size="13" text-anchor="middle" fill="#3a2a5c"><text x="13.5" y="52">2</text><text x="32.5" y="46">1</text><text x="51" y="54">3</text></g>
<rect x="5" y="36" width="17" height="3" rx="1.5" fill="#fff" opacity=".5"/><rect x="24" y="26" width="17" height="3" rx="1.5" fill="#fff" opacity=".5"/><rect x="43" y="42" width="16" height="3" rx="1.5" fill="#fff" opacity=".4"/>
<g transform="translate(20.5 3) scale(1.05)"><path d="${STAR}" fill="url(#$IDg)" stroke="#b9680c" stroke-width=".7" stroke-linejoin="round"/></g>
<g transform="translate(52 20) scale(.9)"><path class="tw" d="${SPARK}" fill="#fff8dc"/></g>`,
  quick: `<defs>${GOLD('g')}</defs>
<path d="M6 22h12M3 32h14M8 42h11" stroke="#fff" stroke-opacity=".55" stroke-width="2.6" stroke-linecap="round"/>
<path d="M39 3 15 36h14l-5 25 26-37H35Z" fill="url(#$IDg)" stroke="#b9680c" stroke-width="1.4" stroke-linejoin="round"/>
<path d="M37 9 22 31" stroke="#fff" stroke-opacity=".7" stroke-width="2" stroke-linecap="round"/>
<g transform="translate(53 12) scale(1)"><path class="tw" d="${SPARK}" fill="#fff8dc"/></g><g transform="translate(52 52) scale(.7)"><path class="tw tw2" d="${SPARK}" fill="#fff8dc"/></g>`,
  practice: `<defs><linearGradient id="$IDm" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f6dfa8"/><stop offset="1" stop-color="#cfa65c"/></linearGradient><linearGradient id="$IDw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a4a2c"/><stop offset="1" stop-color="#3a1c10"/></linearGradient></defs>
<circle cx="32" cy="32" r="27" fill="#f6f1e4"/><circle cx="32" cy="32" r="21" fill="#2bb8a8"/><circle cx="32" cy="32" r="15" fill="#f6f1e4"/><circle cx="32" cy="32" r="9" fill="#ef5d5d"/><circle cx="32" cy="32" r="3.6" fill="#ffc45f"/>
<ellipse cx="25" cy="21" rx="9" ry="4" transform="rotate(-35 25 21)" fill="#fff" opacity=".3"/>
<g transform="translate(32 32) rotate(45) scale(.72) translate(-32 -2)"><rect x="30.7" y="1.5" width="2.6" height="3.4" rx=".9" fill="#5fb0ff"/><rect x="30.4" y="4.8" width="3.2" height="3.2" fill="#f5efe0"/><polygon points="30.6,8 33.4,8 34.4,40 29.6,40" fill="url(#$IDm)"/><polygon points="29.6,40 34.4,40 35.8,61 28.2,61" fill="url(#$IDw)"/><rect x="29.2" y="43" width="5.6" height="1.6" fill="#ffc45f"/></g>`,
  afterhours: `<defs><linearGradient id="$IDm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe3a0"/><stop offset="1" stop-color="#e0a23c"/></linearGradient></defs>
<path d="M40 8A24 24 0 1 0 56 40 19 19 0 0 1 40 8Z" fill="url(#$IDm)"/><path d="M22 18C16 26 16 38 24 46" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2.4" stroke-linecap="round"/>
<circle cx="45" cy="44" r="9" fill="#f6f1e4"/><circle cx="45" cy="44" r="9" fill="none" stroke="#49e4d2" stroke-width="2.2" stroke-dasharray="3.4 3"/><circle cx="42.4" cy="41" r="2.4" fill="#fff" opacity=".8"/>`,
  breaklab: `<defs><linearGradient id="$IDw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2d9a0"/><stop offset="1" stop-color="#b98a46"/></linearGradient></defs>
<path d="M32 6 58 54H6Z" fill="#000" opacity=".16"/><path d="M32 6 58 54H6Z" fill="none" stroke="url(#$IDw)" stroke-width="3.6" stroke-linejoin="round"/>
${BALL(32, 22, 5.6, '#ffd34d')}${BALL(26, 33, 5.6, '#3f78c8')}${BALL(38, 33, 5.6, '#ef5d5d')}${BALL(20, 44, 5.6, '#8a5fd0')}${BALL(32, 44, 5.6, '#1d1d28')}${BALL(44, 44, 5.6, '#ee8a2c')}
<path d="M17 11 13 7M47 11l4-4M10 22 5 20M54 22l5-2" stroke="#fff" stroke-opacity=".6" stroke-width="2" stroke-linecap="round"/>
<g transform="translate(56 40) scale(.8)"><path class="tw" d="${SPARK}" fill="#fff8dc"/></g>`,
};

/** Home hero backdrop: a cue lining up a rack, soft and cropped by the card (decorative, no filters) */
const HERO = `<defs><linearGradient id="$IDm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6dfa8"/><stop offset="1" stop-color="#cfa65c"/></linearGradient><linearGradient id="$IDw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a4a2c"/><stop offset="1" stop-color="#3a1c10"/></linearGradient></defs>
<g transform="translate(108 84) rotate(-20)"><rect x="-3" y="-1.7" width="3" height="3.4" rx="1" fill="#5fb0ff"/><rect x="-9" y="-1.8" width="6" height="3.6" fill="#f5efe0"/><polygon points="-9,-1.8 -90,-3 -90,3 -9,1.8" fill="url(#$IDm)"/><polygon points="-90,-3 -240,-4.6 -240,4.6 -90,3" fill="url(#$IDw)"/><rect x="-96" y="-3.4" width="3.2" height="6.8" fill="#ffc45f"/><rect x="-170" y="-4.2" width="3.2" height="8.4" fill="#ffc45f"/></g>
${BALL(122, 84, 14, '#ffd34d')}${BALL(148, 69, 14, '#3f78c8')}${BALL(148, 99, 14, '#ef5d5d')}${BALL(174, 54, 14, '#8a5fd0')}${BALL(174, 84, 14, '#1d1d28')}${BALL(174, 114, 14, '#ee8a2c')}${BALL(200, 39, 14, '#3fa86a')}${BALL(200, 69, 14, '#a8312f')}${BALL(200, 99, 14, '#ffd34d')}
<circle cx="174" cy="84" r="5.4" fill="#fff"/><text x="174" y="87.6" text-anchor="middle" font-size="9" font-weight="800" font-family="'Barlow Condensed',sans-serif" fill="#1d1d28">8</text>`;

let artSeq = 0;
/** the 64x64 art for a Home mode medallion (also reachable as icon('art-<name>')) */
export function modeArt(name: string, cls = ''): string {
  const body = ART[name];
  if (!body) return '';
  const id = `m${(artSeq = (artSeq + 1) % 1e6).toString(36)}`;
  return `<svg viewBox="0 0 64 64" aria-hidden="true" class="mt-art${cls ? ` ${cls}` : ''}">${body.split('$ID').join(id)}</svg>`;
}
export function heroArt(): string {
  const id = `h${(artSeq = (artSeq + 1) % 1e6).toString(36)}`;
  return `<svg viewBox="0 0 220 150" preserveAspectRatio="xMaxYMid meet" aria-hidden="true" class="un-art-svg">${HERO.split('$ID').join(id)}</svg>`;
}
export const MODE_ART = Object.keys(ART);

export function icon(name: string, cls = ''): string {
  if (name.startsWith('art-') && ART[name.slice(4)]) return modeArt(name.slice(4), cls);
  return `<svg viewBox="0 0 24 24" aria-hidden="true" class="${cls}">${P[name] ?? ''}</svg>`;
}
