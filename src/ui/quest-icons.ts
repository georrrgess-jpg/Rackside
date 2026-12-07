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
export function chestSvg(cls = '', open = false): string {
  return `<svg class="${cls} qs-chest-svg${open ? ' open' : ''}" viewBox="0 0 120 104" aria-hidden="true" focusable="false">
<ellipse cx="60" cy="97" rx="46" ry="6" fill="#0d0718" opacity=".55"/>
<g class="cs-glow"><ellipse cx="60" cy="52" rx="38" ry="14" fill="#fff0b8"/></g>
<rect x="14" y="48" width="92" height="46" rx="8" fill="url(#qg-wood)"/>
<path d="M14 62h92M14 78h92" stroke="#4a2410" stroke-width="1.6" opacity=".45"/>
<rect x="14" y="48" width="92" height="5" rx="2.5" fill="#fff" opacity=".18"/>
<rect x="26" y="48" width="9" height="46" fill="url(#qg-gold)"/><rect x="85" y="48" width="9" height="46" fill="url(#qg-gold)"/>
<rect x="14" y="48" width="92" height="46" rx="8" fill="none" stroke="#3a1c0c" stroke-width="2"/>
<g class="cs-lid"><path d="M14 52V42a28 28 0 0 1 28-28h36a28 28 0 0 1 28 28v10z" fill="url(#qg-wood)" stroke="#3a1c0c" stroke-width="2"/><path d="M24 36a20 20 0 0 1 20-17h18" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".28"/><rect x="26" y="16" width="9" height="36" fill="url(#qg-gold)"/><rect x="85" y="16" width="9" height="36" fill="url(#qg-gold)"/><rect x="14" y="46" width="92" height="7" rx="2" fill="url(#qg-gold)"/></g>
<g class="cs-lock"><rect x="50" y="44" width="20" height="22" rx="5" fill="url(#qg-gold)" stroke="#8a4f0f" stroke-width="1.6"/><circle cx="60" cy="53" r="3.2" fill="#3a1c0c"/><path d="M60 55v6" stroke="#3a1c0c" stroke-width="2.6" stroke-linecap="round"/></g>
</svg>`;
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
