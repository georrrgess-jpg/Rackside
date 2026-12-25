/**
 * Quest artwork, all code-drawn SVG (no images): one distinctive icon per quest kind, the chest and
 * the coin stack. Gradients live in one hidden defs block (QDEFS) that a screen includes once.
 */
export const QDEFS = `<svg class="qs-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>
<linearGradient id="qg-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset=".5" stop-color="#ffc45f"/><stop offset="1" stop-color="#d9831d"/></linearGradient>
<linearGradient id="qg-teal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9af5ea"/><stop offset=".55" stop-color="#49e4d2"/><stop offset="1" stop-color="#16867c"/></linearGradient>
<linearGradient id="qg-plum" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9b2ff"/><stop offset=".55" stop-color="#8a67d6"/><stop offset="1" stop-color="#4a2f86"/></linearGradient>
<linearGradient id="qg-red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb0a2"/><stop offset=".55" stop-color="#ff5f52"/><stop offset="1" stop-color="#a62030"/></linearGradient>
<linearGradient id="qg-ink" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a4a7e"/><stop offset="1" stop-color="#150f26"/></linearGradient>
<linearGradient id="qg-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2a15a"/><stop offset=".5" stop-color="#b56c2c"/><stop offset="1" stop-color="#6e3b16"/></linearGradient>
<radialGradient id="qg-ball" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/></radialGradient>
</defs></svg>`;

const ball = (cx: number, cy: number, r: number, fill: string) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#qg-ball)"/>`;

const ART: Record<string, string> = {
  /** a ball dropping into a pocket */
  pots: `<ellipse cx="24" cy="38" rx="15" ry="6" fill="#0d0718"/><ellipse cx="24" cy="38" rx="15" ry="6" fill="none" stroke="url(#qg-gold)" stroke-width="2"/>${ball(24, 25, 10.5, 'url(#qg-teal)')}<path d="M9 38a15 6 0 0 0 30 0v-3a15 6 0 0 1-30 0z" fill="#0d0718"/><path d="M24 4v6m-4-2.5 4 4 4-4" fill="none" stroke="#fff2d8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>`,
  /** a trophy */
  wins: `<path d="M14 10H7v4c0 5 3.5 8 8 8.5M34 10h7v4c0 5-3.5 8-8 8.5" fill="none" stroke="url(#qg-gold)" stroke-width="3" stroke-linecap="round"/><path d="M13 6h22v13a11 11 0 0 1-22 0z" fill="url(#qg-gold)"/><path d="M17 8h5v12a8 8 0 0 1-5-7z" fill="#fff" opacity=".4"/><rect x="21" y="29" width="6" height="7" fill="url(#qg-gold)"/><rect x="14" y="36" width="20" height="6" rx="2.5" fill="url(#qg-plum)"/><rect x="14" y="36" width="20" height="2" rx="1" fill="#fff" opacity=".35"/>`,
  /** a racked triangle of balls */
  racks: `<path d="M24 5 43 40H5z" fill="rgba(255,255,255,.07)" stroke="url(#qg-gold)" stroke-width="3" stroke-linejoin="round"/>${ball(24, 17, 4.6, 'url(#qg-red)')}${ball(19.4, 26, 4.6, 'url(#qg-teal)')}${ball(28.6, 26, 4.6, 'url(#qg-gold)')}${ball(14.8, 34, 4.6, 'url(#qg-plum)')}${ball(24, 34, 4.6, 'url(#qg-ink)')}${ball(33.2, 34, 4.6, 'url(#qg-red)')}`,
  /** a target with an arrow in the gold */
  drills: `<circle cx="22" cy="26" r="16" fill="none" stroke="url(#qg-teal)" stroke-width="3.2"/><circle cx="22" cy="26" r="9.5" fill="none" stroke="url(#qg-plum)" stroke-width="3.2"/><circle cx="22" cy="26" r="3.6" fill="url(#qg-gold)"/><path d="M23 25 40 8" stroke="#fff2d8" stroke-width="2.6" stroke-linecap="round"/><path d="M34 7l7-1-1 7M37 12l5-5" fill="none" stroke="#ffc45f" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  /** a bank: ball off the rail and into the far pocket */
  banks: `<rect x="5" y="5" width="38" height="7" rx="3.5" fill="url(#qg-plum)"/><rect x="5" y="5" width="38" height="2.4" rx="1.2" fill="#fff" opacity=".35"/><path d="M12 36 26 14 38 35" fill="none" stroke="#49e4d2" stroke-width="2.6" stroke-dasharray="1 5.5" stroke-linecap="round"/><path d="m33.5 29.5 4.5 6.5-7.5-.5" fill="none" stroke="#49e4d2" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>${ball(11, 37, 5.5, '#fff2d8')}<ellipse cx="40" cy="39" rx="4.5" ry="3.4" fill="#0d0718" stroke="url(#qg-gold)" stroke-width="1.6"/>`,
  /** a star */
  stars: `<path d="m24 4 5.6 12.6 13.7 1.3-10.3 9.2 3 13.4L24 33.4 12 40.5l3-13.4L4.7 17.9l13.7-1.3z" fill="url(#qg-gold)" stroke="#ffe9a6" stroke-width="1.5" stroke-linejoin="round"/><path d="m24 9 3.6 8.4-3.6 1.6-3.7-1.6z" fill="#fff" opacity=".5"/><path d="M39 5v6M36 8h6" stroke="#fff2d8" stroke-width="2" stroke-linecap="round"/>`,
  /** a run: balls potted in a line */
  run: `<path d="M3 17h8M1 24h10M3 31h8" stroke="#49e4d2" stroke-width="2.6" stroke-linecap="round" opacity=".8"/>${ball(18, 24, 6.5, 'url(#qg-teal)')}${ball(31, 24, 6.5, 'url(#qg-gold)')}${ball(44, 24, 6.5, 'url(#qg-red)')}<path d="M18 36h26" stroke="#fff2d8" stroke-width="2" stroke-linecap="round" opacity=".5" stroke-dasharray="1 5"/>`,
  /** a combination: cue ball into a ball into a ball */
  combos: `${ball(9, 39, 5.4, '#fff2d8')}${ball(24, 25, 6.2, 'url(#qg-red)')}${ball(37, 10, 6.2, 'url(#qg-gold)')}<path d="m13.5 35 6-6M28.5 20.5l4-5" stroke="#fff2d8" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="1 4.5"/><path d="M4 22l4 3M3 30l5-1" stroke="#c9bde6" stroke-width="2" stroke-linecap="round" opacity=".6"/>`,
  /** the 8 ball */
  eight: `${ball(24, 24, 18, 'url(#qg-ink)')}<circle cx="24" cy="24" r="9" fill="#fff6e4"/><text x="24" y="29.4" text-anchor="middle" font-family="Barlow Condensed,Arial Narrow,sans-serif" font-weight="800" font-size="15" fill="#151319">8</text>`,
  /** a calendar with days checked */
  days: `<rect x="6" y="9" width="36" height="33" rx="6" fill="url(#qg-plum)"/><rect x="6" y="9" width="36" height="11" rx="5" fill="url(#qg-gold)"/><path d="M15 4v9M33 4v9" stroke="#fff2d8" stroke-width="3.2" stroke-linecap="round"/><g fill="#fff2d8" opacity=".85"><circle cx="15" cy="27" r="2.3"/><circle cx="24" cy="27" r="2.3"/><circle cx="33" cy="27" r="2.3"/><circle cx="15" cy="35" r="2.3"/></g><path d="m21.5 35 3 3 6-6.5" fill="none" stroke="#49e4d2" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`,
  chests: `<rect x="6" y="22" width="36" height="20" rx="4" fill="url(#qg-wood)"/><path d="M6 24v-5a11 11 0 0 1 11-11h14a11 11 0 0 1 11 11v5z" fill="url(#qg-wood)" stroke="#3a1c0c" stroke-width="1.4"/><rect x="11" y="10" width="4" height="32" fill="url(#qg-gold)"/><rect x="33" y="10" width="4" height="32" fill="url(#qg-gold)"/><rect x="20" y="21" width="8" height="9" rx="2.4" fill="url(#qg-gold)" stroke="#8a4f0f"/>`,
};
/** the weekly kinds the daily list does not have reuse the closest picture */
export function qIcon(kind: string, cls = 'qi-svg'): string {
  return `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${ART[kind] ?? ART.stars}</svg>`;
}

/** accent color per kind (turquoise, amber, purple family) */
export const QCOLOR: Record<string, string> = { pots: '#49e4d2', wins: '#ffc45f', racks: '#a98cff', drills: '#49e4d2', banks: '#a98cff', stars: '#ffc45f', run: '#ff8a5c', combos: '#ff6b8a', eight: '#9d8cc4', days: '#ffc45f', chests: '#ffc45f' };

/** the chest, front on; `open` lifts the lid and shows the glow inside (the lid is its own group so CSS can move it) */
/**
 * V26 (META-08): one richer, shaded chest shared by the daily chest (quests) and the Season Cache (ranked-v12 chestArt).
 * Self-contained gradients (unique ids per instance), plank grooves, gold bands with rivets, side shading, a rim-lit lid
 * (`.cs-lid`, also `.rk-chest-lid` for the cache), a lock and an inner glow (`.cs-glow`). `tint` washes the wood in
 * currentColor (the season colour).
 */
let czN = 0;
export function chestArtSvg(o: { cls?: string; open?: boolean; size?: number; tint?: boolean } = {}): string {
  czN = (czN + 1) % 1e6;
  const id = `cz${czN}`;
  const size = o.size ? ` width="${o.size}" height="${Math.round(o.size * 0.87)}"` : '';
  const body = 'M14 50h92v38a8 8 0 0 1-8 8H22a8 8 0 0 1-8-8Z';
  const lid = 'M12 52V38c0-14 12-25 27-25h42c15 0 27 11 27 25v14Z';
  const tint = (d: string) => (o.tint ? `<path d="${d}" fill="currentColor" opacity=".34"/>` : '');
  const rivets = [31.5, 88.5].map((x) => [58, 74, 90].map((y) => `<circle cx="${x}" cy="${y}" r="1.5" fill="#6a3a0c"/>`).join('')).join('');
  return `<svg class="${o.cls ?? ''} qs-chest-svg cz${o.open ? ' open' : ''}" viewBox="0 0 120 104"${size} aria-hidden="true" focusable="false"><defs>
<linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d0924e"/><stop offset=".45" stop-color="#94522a"/><stop offset="1" stop-color="#4a2410"/></linearGradient>
<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset=".35" stop-color="#ffcf6a"/><stop offset=".72" stop-color="#d98a1f"/><stop offset="1" stop-color="#8a4f0f"/></linearGradient>
<linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".38"/><stop offset=".22" stop-color="#000" stop-opacity="0"/><stop offset=".78" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></linearGradient>
<radialGradient id="${id}l" cx=".5" cy=".9" r=".75"><stop offset="0" stop-color="#fff8dc"/><stop offset=".45" stop-color="#ffd36b" stop-opacity=".75"/><stop offset="1" stop-color="#ffd36b" stop-opacity="0"/></radialGradient>
</defs>
<ellipse cx="60" cy="97" rx="46" ry="6" fill="#05030a" opacity=".5"/>
<g class="cs-glow"><ellipse cx="60" cy="44" rx="48" ry="30" fill="url(#${id}l)"/></g>
<path d="${body}" fill="url(#${id}w)"/>${tint(body)}
<path d="M14 64h92M14 80h92" stroke="#2a1206" stroke-width="1.4" opacity=".6"/><path d="M14 65.6h92M14 81.6h92" stroke="#f0bf88" stroke-width=".8" opacity=".28"/>
<path d="${body}" fill="url(#${id}s)"/>
<rect x="27" y="50" width="9" height="46" fill="url(#${id}g)"/><rect x="84" y="50" width="9" height="46" fill="url(#${id}g)"/>
<path d="M28.6 52v42M85.6 52v42" stroke="#fff" stroke-opacity=".5" stroke-width="1.1"/>${rivets}
<path d="${body}" fill="none" stroke="#22100a" stroke-width="2"/>
<g class="cs-lid rk-chest-lid"><path d="${lid}" fill="url(#${id}w)"/>${tint(lid)}<path d="${lid}" fill="url(#${id}s)"/>
<path d="M22 31q38-18 76 0" stroke="#fff" stroke-opacity=".3" stroke-width="3" fill="none" stroke-linecap="round"/>
<rect x="27" y="14" width="9" height="38" fill="url(#${id}g)"/><rect x="84" y="14" width="9" height="38" fill="url(#${id}g)"/>
<path d="M28.6 16v34M85.6 16v34" stroke="#fff" stroke-opacity=".5" stroke-width="1.1"/>
<rect x="10" y="45" width="100" height="8" rx="3" fill="url(#${id}g)" stroke="#6a3a0c" stroke-width="1.2"/><path d="M13 46.6h94" stroke="#fff" stroke-opacity=".55" stroke-width="1"/>
<path d="${lid}" fill="none" stroke="#22100a" stroke-width="2"/></g>
<g class="cs-lock"><path d="M50 46h20v18a4 4 0 0 1-4 4H54a4 4 0 0 1-4-4Z" fill="url(#${id}g)" stroke="#6a3a0c" stroke-width="1.6"/><circle cx="60" cy="54" r="3.2" fill="#2a1206"/><path d="M60 56v6" stroke="#2a1206" stroke-width="2.6" stroke-linecap="round"/><path d="M52.6 48.2h14.8" stroke="#fff" stroke-opacity=".6" stroke-width="1.2"/></g>
</svg>`;
}
/** the daily chest (the shared art; the lid lifts with `.open`) */
export function chestSvg(cls = '', open = false): string {
  return chestArtSvg({ cls, open });
}

/** a small stack of coins, for rewards */
export function coinStack(cls = ''): string {
  const c = (y: number) => `<ellipse cx="24" cy="${y}" rx="15" ry="6" fill="url(#qg-gold)" stroke="#a8601a" stroke-width="1.6"/><ellipse cx="24" cy="${y - 1.4}" rx="10" ry="3.4" fill="none" stroke="#fff0b8" stroke-width="1.4" opacity=".7"/>`;
  return `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M9 33v4c0 3.3 6.7 6 15 6s15-2.7 15-6v-4" fill="#c27a1c"/>${c(33)}<path d="M9 25v4c0 3.3 6.7 6 15 6s15-2.7 15-6v-4" fill="#c27a1c" opacity="0"/>${c(25)}${c(17)}<ellipse cx="24" cy="15.6" rx="5" ry="2" fill="#fff" opacity=".45"/></svg>`;
}

/** an XP badge: a plum hex with a bolt-bright XP label */
export function xpBadge(cls = ''): string {
  return `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M24 3 42 13v22L24 45 6 35V13z" fill="url(#qg-teal)" stroke="#d9fff9" stroke-width="2" stroke-linejoin="round"/><path d="M24 7 38 15v8L24 15z" fill="#fff" opacity=".28"/><text x="24" y="30" text-anchor="middle" font-family="Barlow Condensed,Arial Narrow,sans-serif" font-weight="800" font-style="italic" font-size="17" fill="#0b3a35">XP</text></svg>`;
}

/** a flame for streaks: static layers; CSS flickers the wrapper with transform only */
export function flameSvg(cls = '', lit = true): string {
  return `<svg class="${cls}" viewBox="0 0 48 56" aria-hidden="true" focusable="false"><path d="M24 2c1.6 8.5 15 13.5 15 28.5C39 42 32.5 52 24 52S9 42 9 30.5c0-6.2 3.6-9.8 6.2-12.6.6 4.3 2.8 6.8 5.2 8C20.6 17 18.6 9.7 24 2z" fill="${lit ? '#ff7a2f' : '#4a3a68'}"/><path d="M24 14c1 6 9 9.3 9 18.5C33 41.5 29 48 24 48s-9-6.5-9-15.5c0-3.8 2-6 3.6-7.6.4 2.6 1.8 4.2 3.2 4.9C21 25 20.4 19.5 24 14z" fill="${lit ? '#ffb43c' : '#5d4d82'}"/><path d="M24 28c.6 3.6 5 5.3 5 10.5C29 43 26.8 46 24 46s-5-3-5-7.5c0-2.2 1.2-3.5 2.2-4.5.2 1.5 1 2.4 1.8 2.8-.3-3.4.1-6 1-8.8z" fill="${lit ? '#fff0b8' : '#7a6aa0'}"/></svg>`;
}

// ---------------------------------------------------------------- V13: illustrated card headers
const S = (inner: string) => inner;
const dots = (pts: [number, number][], fill: string, r = 1.6, op = 0.9) => pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" opacity="${op}"/>`).join('');
const spark = (x: number, y: number, k = 1, fill = '#fff6d6') => `<path d="M${x} ${y - 5 * k}l${1.4 * k} ${3.6 * k} ${3.6 * k} ${1.4 * k}-${3.6 * k} ${1.4 * k}-${1.4 * k} ${3.6 * k}-${1.4 * k}-${3.6 * k}-${3.6 * k}-${1.4 * k} ${3.6 * k}-${1.4 * k}z" fill="${fill}"/>`;
const felt = `<rect x="0" y="41" width="200" height="15" fill="#0e6a62"/><rect x="0" y="41" width="200" height="15" fill="url(#qg-ink)" opacity=".25"/><rect x="0" y="39.6" width="200" height="2.6" fill="url(#qg-gold)" opacity=".85"/>`;
const rim = (x: number, y: number, rx: number, ry: number) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#0b0615"/><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="none" stroke="url(#qg-gold)" stroke-width="1.8"/>`;

/** one wide scene per quest kind, 200x56, drawn to the right of the card header (the tag sits on the left) */
const SCENE: Record<string, string> = {
  pots: `${felt}${rim(150, 47, 22, 6.5)}<path d="M62 41Q106 -4 150 22" fill="none" stroke="#9af5ea" stroke-width="2" stroke-dasharray="1 5.5" stroke-linecap="round"/>${ball(150, 25, 9.5, 'url(#qg-teal)')}<path d="M128 47a22 6.5 0 0 0 44 0v-2a22 6.5 0 0 1-44 0z" fill="#0b0615"/>${ball(72, 42, 7, 'url(#qg-gold)')}${ball(98, 44, 6, 'url(#qg-red)')}${spark(180, 14, 1)}`,
  wins: `<g stroke="#ffe08a" stroke-width="2" opacity=".28" stroke-linecap="round"><path d="M150 30 96 6M150 30 120 2M150 30 150-2M150 30 182 2M150 30 206 8M150 30 92 30M150 30 208 34"/></g><rect x="112" y="38" width="28" height="18" fill="url(#qg-plum)"/><rect x="140" y="28" width="32" height="28" fill="url(#qg-gold)"/><rect x="172" y="42" width="28" height="14" fill="url(#qg-plum)"/><rect x="140" y="28" width="32" height="4" fill="#fff" opacity=".35"/><path d="M146 8h20v9a10 10 0 0 1-20 0zM146 11h-5v3a5 5 0 0 0 5 5M166 11h5v3a5 5 0 0 1-5 5" fill="url(#qg-gold)" stroke="#a8601a" stroke-width="1" stroke-linejoin="round"/><rect x="154" y="23" width="4" height="5" fill="url(#qg-gold)"/>${dots([[106, 14], [198, 12], [120, 24], [186, 22]], '#49e4d2', 2)}${dots([[126, 8], [178, 6], [100, 34]], '#ff6b8a', 2)}${spark(104, 22, 0.9)}${spark(194, 30, 0.8)}`,
  racks: `<path d="M150 5 186 52H114z" fill="rgba(255,255,255,.07)" stroke="url(#qg-gold)" stroke-width="3" stroke-linejoin="round"/>${ball(150, 21, 5.6, 'url(#qg-red)')}${ball(144, 32, 5.6, 'url(#qg-teal)')}${ball(156, 32, 5.6, 'url(#qg-gold)')}${ball(138, 43, 5.6, 'url(#qg-plum)')}${ball(150, 43, 5.6, 'url(#qg-ink)')}${ball(162, 43, 5.6, 'url(#qg-red)')}${ball(76, 44, 6.4, '#fff2d8')}<path d="M86 44h20" stroke="#fff2d8" stroke-width="2" stroke-dasharray="1 5" stroke-linecap="round" opacity=".7"/><path d="M52 52 70 47" stroke="#e2a15a" stroke-width="3" stroke-linecap="round"/>`,
  drills: `<circle cx="150" cy="30" r="25" fill="rgba(73,228,210,.07)" stroke="url(#qg-teal)" stroke-width="3.2"/><circle cx="150" cy="30" r="16" fill="none" stroke="url(#qg-plum)" stroke-width="3.2"/><circle cx="150" cy="30" r="7" fill="url(#qg-gold)"/><path d="M96 30h26M178 30h26M150 0v-0M150 58" stroke="#9af5ea" stroke-width="1.6" stroke-dasharray="1 4.5" stroke-linecap="round" opacity=".6"/><path d="M151 29 184 6" stroke="#fff2d8" stroke-width="2.6" stroke-linecap="round"/><path d="M176 5l9-2-2 9M180 10l6-6" fill="none" stroke="#ffc45f" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>${spark(110, 12, 0.9)}`,
  banks: `<rect x="40" y="3" width="160" height="9" rx="4.5" fill="url(#qg-plum)"/><rect x="40" y="3" width="160" height="3" rx="1.5" fill="#fff" opacity=".3"/><path d="M72 49 118 13 172 46" fill="none" stroke="#9af5ea" stroke-width="2.4" stroke-dasharray="1 5.5" stroke-linecap="round"/><path d="m165 38 8 9-11 0" fill="none" stroke="#9af5ea" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>${ball(66, 48, 6.4, '#fff2d8')}${rim(184, 49, 12, 5)}${spark(118, 28, 0.9)}`,
  stars: `${spark(112, 16, 1.2)}<path d="m150 5 7 15.6 17 1.6-12.8 11.4 3.8 16.6L150 41l-15 9.2 3.8-16.6L126 22.2l17-1.6z" fill="url(#qg-gold)" stroke="#ffe9a6" stroke-width="1.6" stroke-linejoin="round"/><path d="m150 11 4.4 10.2-4.4 2-4.5-2z" fill="#fff" opacity=".5"/><path d="m186 10 3.4 7.4 8 .8-6 5.4 1.8 7.8-7.2-4.2-7.2 4.2 1.8-7.8-6-5.4 8-.8z" fill="url(#qg-gold)" opacity=".85"/>${spark(106, 40, 0.9)}${spark(198, 44, 1)}`,
  run: `<path d="M44 16h40M38 28h48M44 40h40" stroke="#ff8a5c" stroke-width="2.6" stroke-linecap="round" opacity=".75"/>${ball(112, 28, 7, 'url(#qg-teal)')}${ball(130, 28, 7, 'url(#qg-gold)')}${ball(148, 28, 7, 'url(#qg-red)')}${ball(166, 28, 7, 'url(#qg-plum)')}${ball(184, 28, 7, 'url(#qg-ink)')}<path d="M110 42h76" stroke="#fff2d8" stroke-width="2" stroke-linecap="round" stroke-dasharray="1 5" opacity=".55"/>`,
  combos: `${ball(80, 45, 6.4, '#fff2d8')}${ball(132, 31, 7.4, 'url(#qg-red)')}${ball(180, 13, 7.4, 'url(#qg-gold)')}<path d="m88 42 36-9M142 28l30-12" stroke="#fff2d8" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="1 5"/>${spark(106, 34, 1)}${spark(156, 19, 1)}<path d="M50 30l12 4M46 40l14-1" stroke="#c9bde6" stroke-width="2" stroke-linecap="round" opacity=".6"/>`,
  eight: `<circle cx="150" cy="29" r="30" fill="rgba(157,140,196,.14)"/><circle cx="150" cy="29" r="26" fill="none" stroke="#c9bde6" stroke-width="1.4" stroke-dasharray="2 5" opacity=".6"/>${ball(150, 29, 22, 'url(#qg-ink)')}<circle cx="150" cy="29" r="10.5" fill="#fff6e4"/><text x="150" y="35" text-anchor="middle" font-family="Barlow Condensed,Arial Narrow,sans-serif" font-weight="800" font-size="17" fill="#151319">8</text>${spark(108, 14, 1)}${spark(196, 40, 0.9)}<rect x="72" y="34" width="14" height="14" rx="3" fill="#49e4d2" opacity=".85" transform="rotate(-14 79 41)"/>`,
  days: `<rect x="116" y="9" width="70" height="46" rx="7" fill="url(#qg-plum)"/><rect x="116" y="9" width="70" height="13" rx="6" fill="url(#qg-gold)"/><path d="M132 4v10M170 4v10" stroke="#fff2d8" stroke-width="3.2" stroke-linecap="round"/><g fill="#fff2d8" opacity=".85"><circle cx="132" cy="31" r="2.6"/><circle cx="151" cy="31" r="2.6"/><circle cx="170" cy="31" r="2.6"/><circle cx="132" cy="44" r="2.6"/></g><path d="m146 44 4.4 4.4 8.8-9.6" fill="none" stroke="#49e4d2" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>${spark(104, 18, 1)}${spark(196, 40, 0.9)}`,
  chests: `<g transform="translate(120 6) scale(.98)"><rect x="6" y="22" width="36" height="20" rx="4" fill="url(#qg-wood)"/><path d="M6 24v-5a11 11 0 0 1 11-11h14a11 11 0 0 1 11 11v5z" fill="url(#qg-wood)" stroke="#3a1c0c" stroke-width="1.4"/><rect x="11" y="10" width="4" height="32" fill="url(#qg-gold)"/><rect x="33" y="10" width="4" height="32" fill="url(#qg-gold)"/><rect x="20" y="21" width="8" height="9" rx="2.4" fill="url(#qg-gold)" stroke="#8a4f0f"/></g>${spark(108, 20, 1.1)}${spark(190, 14, 0.9)}${dots([[100, 44], [196, 40], [112, 8]], '#ffc45f', 2.2)}`,
};
export function questScene(kind: string): string {
  return `<svg class="qs-scene" viewBox="0 0 200 56" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">${S(SCENE[kind] ?? SCENE.stars)}</svg>`;
}
/** the label on a card header */
export const QTAG: Record<string, string> = { pots: 'Potting', wins: 'Winning', racks: 'Racks', drills: 'Academy', banks: 'Bank shots', stars: 'Club Nights', run: 'Runs', combos: 'Combinations', eight: 'The 8 ball', days: 'Habit', chests: 'Habit' };

/** the weekly board's banner: bunting over a trophy, all code-drawn */
export function weekBanner(): string {
  const flags = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => {
    const x = 14 + i * 28;
    const y = 6 + Math.sin((i / 11) * Math.PI) * 12;
    return `<path d="M${x} ${y.toFixed(1)}l9 0-4.5 11z" fill="${['#ffc45f', '#49e4d2', '#a98cff', '#ff6b8a'][i % 4]}" opacity=".9"/>`;
  }).join('');
  return `<svg class="qw-banner" viewBox="0 0 340 74" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><path d="M0 8Q170 40 340 8" fill="none" stroke="#c9bde6" stroke-width="1.4" opacity=".55"/>${flags}<g transform="translate(266 18)"><path d="M10 0h28v16a14 14 0 0 1-28 0z" fill="url(#qg-gold)" stroke="#a8601a" stroke-width="1.2"/><path d="M10 4H3v4a7 7 0 0 0 7 7M38 4h7v4a7 7 0 0 1-7 7" fill="none" stroke="url(#qg-gold)" stroke-width="3" stroke-linecap="round"/><rect x="21" y="29" width="6" height="8" fill="url(#qg-gold)"/><rect x="13" y="36" width="22" height="7" rx="3" fill="url(#qg-plum)"/><path d="M14 4h6v13a9 9 0 0 1-6-8z" fill="#fff" opacity=".35"/></g>${spark(250, 30, 1.2)}${spark(330, 58, 1)}${spark(40, 56, 0.9)}</svg>`;
}

/** a small coin-edge medal for the weekly track's end (the bonus) */
export function medalSvg(cls = ''): string {
  return `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M14 2h8l4 14h-8zM34 2h-8l-4 14h8z" fill="url(#qg-red)"/><circle cx="24" cy="30" r="15" fill="url(#qg-gold)" stroke="#a8601a" stroke-width="1.8"/><circle cx="24" cy="30" r="10.5" fill="none" stroke="#fff0b8" stroke-width="1.6" opacity=".75"/><path d="m24 22.5 2.3 5 5.4.5-4.1 3.6 1.2 5.3-4.8-2.8-4.8 2.8 1.2-5.3-4.1-3.6 5.4-.5z" fill="#fff6d6"/></svg>`;
}

/** shop rarity colours and names, shared by the Quests screen and Home's Today strip */
export type QTier = 'common' | 'rare' | 'epic' | 'legend';
export const TIER_COL: Record<QTier, string> = { common: '#49e4d2', rare: '#6aa8ff', epic: '#b68cff', legend: '#ffc45f' };
export const TIER_NAME: Record<QTier, string> = { common: 'Classic', rare: 'Rare', epic: 'Epic', legend: 'Legendary' };
