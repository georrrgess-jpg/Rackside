/**
 * V13 After Hours art, all code-drawn SVG (no image bytes): the hub header, mini tables for the Leave Lines,
 * the Midnight Board slots and Saved Shots, board card glyphs, and the result medal. Motion lives in
 * afterhours.css (transform and opacity only). Everything here is decorative or carries its own label.
 */
import { PHY, POCKETS } from '../core/table';
import { BALL_COLORS } from '../render/balls';
import type { LeaveLayout } from '../game/chapters-v11';

let uid = 0;
const nid = (p: string) => `${p}${++uid}`;

/** a ball at table units: solid colour, white stripe band for 9..15, soft highlight; r defaults to a readable thumbnail size */
export function ballSvg(n: number, x: number, y: number, clip: string, r = PHY.R * 1.35): string {
  const col = BALL_COLORS[n] ?? '#ddd';
  const stripe = n >= 9;
  const body = n === 0 ? `<circle r="${r}" fill="#fbfbf8"/>` : stripe ? `<circle r="${r}" fill="#f7f3e8"/><g clip-path="url(#${clip})"><rect x="${-r}" y="${-r * 0.5}" width="${r * 2}" height="${r}" fill="${col}"/></g>` : `<circle r="${r}" fill="${col}"/>`;
  return `<g transform="translate(${x} ${y})">${body}<circle r="${r}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="2.4"/><ellipse cx="${-r * 0.35}" cy="${-r * 0.4}" rx="${r * 0.34}" ry="${r * 0.22}" fill="#fff" opacity=".75"/></g>`;
}

/** the table frame shared by every mini table: wood rail, felt with a lamp glow, pockets, diamonds */
export function tableSvg(inner: string, o: { cls?: string; label: string; clip?: string; felt?: [string, string] } = { label: '' }): string {
  const g = nid('ahf');
  const c = o.clip ?? nid('ahc');
  const [f1, f2] = o.felt ?? ['#1f8c7e', '#0f564e'];
  const W = PHY.W;
  const H = PHY.H;
  const pockets = POCKETS.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="${p.r + 8}" fill="#0b0814"/>`).join('');
  const diamonds = [1, 2, 3, 5, 6, 7].map((i) => `<rect x="${(W / 8) * i - 5}" y="-23" width="10" height="10" transform="rotate(45 ${(W / 8) * i} -18)" fill="#e9cf98" opacity=".7"/><rect x="${(W / 8) * i - 5}" y="${H + 13}" width="10" height="10" transform="rotate(45 ${(W / 8) * i} ${H + 18})" fill="#e9cf98" opacity=".7"/>`).join('');
  return `<svg class="ah-tbl ${o.cls ?? ''}" viewBox="-40 -40 ${W + 80} ${H + 80}" role="img" aria-label="${o.label}" preserveAspectRatio="xMidYMid meet">
    <defs><radialGradient id="${g}" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="${f1}"/><stop offset="1" stop-color="${f2}"/></radialGradient><clipPath id="${c}"><circle r="${PHY.R * 1.35}"/></clipPath></defs>
    <rect x="-40" y="-40" width="${W + 80}" height="${H + 80}" rx="46" fill="#5a2f22"/><rect x="-34" y="-34" width="${W + 68}" height="${H + 68}" rx="40" fill="#7b4430"/><rect x="-14" y="-14" width="${W + 28}" height="${H + 28}" rx="20" fill="#10554d"/>
    <rect width="${W}" height="${H}" rx="6" fill="url(#${g})"/>${diamonds}${pockets}${inner}</svg>`;
}

/** a Leave Line drawn on its own table: object balls, white, the path, the silver (teal) and gold (amber) zones */
export function layoutTable(l: LeaveLayout, medal = 0, label = ''): string {
  const clip = nid('ahc');
  const pk = POCKETS[l.pocket];
  const tgt = l.balls.find((b) => b[0] === l.ball) ?? l.balls[0];
  const path = `<path d="M${l.cue[0]} ${l.cue[1]}L${tgt[1]} ${tgt[2]}${pk ? `L${Math.max(0, Math.min(PHY.W, pk.mx))} ${Math.max(0, Math.min(PHY.H, pk.my))}` : ''}" fill="none" stroke="#fff" stroke-opacity=".42" stroke-width="6" stroke-dasharray="14 16" stroke-linecap="round"/>`;
  const zones = `<circle cx="${l.outer.x}" cy="${l.outer.y}" r="${l.outer.r * 1.5}" fill="rgba(73,228,210,.18)" stroke="#49e4d2" stroke-width="5" stroke-dasharray="12 9"/><circle cx="${l.inner.x}" cy="${l.inner.y}" r="${l.inner.r * 1.5}" fill="rgba(255,196,95,.3)" stroke="#ffc45f" stroke-width="5"/>`;
  const balls = l.balls.map((b) => ballSvg(b[0], b[1], b[2], clip)).join('') + ballSvg(0, l.cue[0], l.cue[1], clip);
  const ring = medal ? `<circle cx="${l.inner.x}" cy="${l.inner.y}" r="${l.inner.r * 1.5 + 14}" fill="none" stroke="${medal === 3 ? '#ffc45f' : medal === 2 ? '#d3dbec' : '#d79552'}" stroke-width="7" opacity=".9"/>` : '';
  return tableSvg(`${zones}${ring}${path}${balls}`, { cls: 'ah-lay', label: label || `${l.name} layout`, clip });
}

/** a saved shot on a proper table: where everything stood, and the amber ring where the white finished */
export function shotTable(balls: [number, number, number][], white: [number, number] | null, end: [number, number] | null, label: string): string {
  const clip = nid('ahc');
  const path = white && end ? `<path d="M${white[0]} ${white[1]}L${end[0]} ${end[1]}" stroke="#ffc45f" stroke-opacity=".7" stroke-width="6" stroke-dasharray="10 14" stroke-linecap="round"/>` : '';
  const ring = end ? `<circle cx="${end[0]}" cy="${end[1]}" r="${PHY.R * 2.4}" fill="rgba(255,196,95,.22)" stroke="#ffc45f" stroke-width="6" stroke-dasharray="16 11"/>` : '';
  return tableSvg(`${ring}${path}${balls.filter((b) => b[0]).map((b) => ballSvg(b[0], b[1], b[2], clip)).join('')}${white ? ballSvg(0, white[0], white[1], clip) : ''}`, { cls: 'ah-shot', label, clip });
}

/** an empty slot: the table outline with nothing on it */
export const ghostTable = (): string => tableSvg('', { cls: 'ah-ghost', label: '', felt: ['#2c2447', '#1c1530'] }).replace('role="img"', 'aria-hidden="true"');

/** one 40px glyph per Midnight Board card: a record, a skyline, a market lantern, a last-call glass */
export function cardGlyph(id: string): string {
  const k = id.replace('v11-board-', '');
  const body =
    k === 'vinyl-warmup'
      ? `<circle cx="20" cy="20" r="16" fill="#171127" stroke="#c9bde6" stroke-width="1.5"/><circle cx="20" cy="20" r="11" fill="none" stroke="#c9bde6" stroke-opacity=".4"/><circle cx="20" cy="20" r="6.5" fill="#ffc45f"/><circle cx="20" cy="20" r="1.6" fill="#171127"/><path d="M9 11a14 14 0 0 1 8-5" stroke="#fff" stroke-opacity=".55" stroke-width="1.6" fill="none" stroke-linecap="round"/>`
      : k === 'rooftop-angles'
        ? `<path d="M3 36V22h6V14h5v8h4V8l5-5 5 5v14h4v-6h5v20z" fill="#2b1f47" stroke="#c9bde6" stroke-width="1.4" stroke-linejoin="round"/><path d="M23 3v-2" stroke="#ffc45f" stroke-width="1.6"/><g fill="#ffc45f"><rect x="6" y="26" width="2.5" height="2.5"/><rect x="12" y="26" width="2.5" height="2.5"/><rect x="21.5" y="14" width="2.5" height="2.5"/><rect x="21.5" y="22" width="2.5" height="2.5"/><rect x="29" y="26" width="2.5" height="2.5"/></g>`
        : k === 'night-market-run'
          ? `<path d="M20 3v4" stroke="#c9bde6" stroke-width="1.6"/><ellipse cx="20" cy="21" rx="11" ry="13" fill="#e8242a"/><ellipse cx="20" cy="21" rx="6" ry="13" fill="#ff6b4a"/><path d="M13 9h14M13 33h14" stroke="#ffc45f" stroke-width="2.4" stroke-linecap="round"/><path d="M20 34v4" stroke="#ffc45f" stroke-width="1.6"/>`
          : `<path d="M9 5h22l-3 12a8 8 0 0 1-16 0z" fill="rgba(73,228,210,.25)" stroke="#49e4d2" stroke-width="1.6" stroke-linejoin="round"/><circle cx="20" cy="16" r="5" fill="#ffc45f"/><path d="M20 24v10M13 36h14" stroke="#49e4d2" stroke-width="2" stroke-linecap="round"/>`;
  return `<svg class="ah-glyph" viewBox="0 0 40 40" aria-hidden="true">${body}</svg>`;
}

/** hub header: a night room with the lamp over the table and the two leave zones breathing under it */
export function hubArt(): string {
  const stars = [[22, 14], [58, 30], [96, 12], [140, 26], [214, 10], [262, 24], [300, 12], [338, 30]].map(([x, y], i) => `<circle class="tw t${i % 3}" cx="${x}" cy="${y}" r="1.3" fill="#fff"/>`).join('');
  const win = (x: number, y: number) => `<rect class="wl" x="${x}" y="${y}" width="3" height="4" fill="#ffc45f"/>`;
  const sky = `<path d="M0 66h18V52h12v10h10V40h14v26h12V48h10v18h16V36h12v30h14V54h12v12h20V44h14v22h12V56h16v10h14V46h12v20h18V38h14v28h12V52h16v14h14V58h10v8h24V50h14v16H0z" fill="#150f26"/>`;
  const lights = [win(24, 54), win(46, 44), win(70, 52), win(120, 42), win(150, 58), win(176, 50), win(224, 46), win(262, 58), win(300, 44), win(330, 52)].join('');
  return `<svg class="ah-hero-art" viewBox="0 0 360 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <defs><linearGradient id="ahsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1a58"/><stop offset=".7" stop-color="#4a2a7a"/><stop offset="1" stop-color="#6a3a78"/></linearGradient>
    <radialGradient id="ahcone" cx="50%" cy="0%" r="90%"><stop offset="0" stop-color="#ffe2a0" stop-opacity=".55"/><stop offset="1" stop-color="#ffe2a0" stop-opacity="0"/></radialGradient>
    <linearGradient id="ahfelt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f8c7e"/><stop offset="1" stop-color="#0c4a43"/></linearGradient></defs>
    <rect width="360" height="120" fill="url(#ahsky)"/>${stars}
    <circle cx="302" cy="26" r="13" fill="#ffd78a"/><circle cx="308" cy="22" r="12" fill="#3a2060"/>
    ${sky}${lights}
    <path d="M110 0h140l36 92H74z" fill="url(#ahcone)"/>
    <path d="M180 0v22" stroke="#c9bde6" stroke-opacity=".6" stroke-width="1.5"/><path d="M158 34a22 12 0 0 1 44 0z" fill="#2b1f47" stroke="#ffc45f" stroke-width="1.5"/><ellipse cx="180" cy="34" rx="22" ry="3" fill="#ffe2a0"/>
    <path d="M52 120l22-30h212l22 30z" fill="url(#ahfelt)"/><path d="M52 120l22-30h212l22 30" fill="none" stroke="#7b4430" stroke-width="5" stroke-linejoin="round"/>
    <g class="ah-rings"><ellipse class="r1" cx="214" cy="106" rx="30" ry="7" fill="rgba(73,228,210,.22)" stroke="#49e4d2" stroke-width="1.4" stroke-dasharray="4 3"/><ellipse class="r2" cx="214" cy="106" rx="14" ry="3.4" fill="rgba(255,196,95,.35)" stroke="#ffc45f" stroke-width="1.4"/></g>
    <circle cx="128" cy="104" r="5" fill="#fbfbf8"/><circle cx="126.5" cy="102.5" r="1.6" fill="#fff"/><circle cx="162" cy="100" r="4.4" fill="#e8242a"/><circle cx="176" cy="102" r="4.4" fill="#ffc21a"/><circle cx="169" cy="96" r="4.4" fill="#141218"/>
    <path d="M128 104l34-4" stroke="#fff" stroke-opacity=".45" stroke-width="1.2" stroke-dasharray="3 3"/>
  </svg>`;
}

/** the result medal: a disc with a ribbon, a shine pass and (gold) sparks. Animates by transform/opacity in CSS. */
export function medalDisc(m: number): string {
  if (!m) return `<span class="ah-medal miss" aria-hidden="true"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="19" fill="#2a1e46" stroke="#7f63b3" stroke-width="2.5"/><path d="M16 24a8 8 0 0 1 14-5.3M32 24a8 8 0 0 1-14 5.3" stroke="#c9bde6" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M31 14v6h-6M17 34v-6h6" stroke="#c9bde6" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;
  const c = ([['#f3b27a', '#a35f2c'], ['#f4f7ff', '#98a6c4'], ['#ffe08a', '#d98a14']] as const)[m - 1];
  const rib = ['#d79552', '#7fa3e8', '#e8242a'][m - 1];
  const g = nid('ahm');
  const sparks = m === 3 ? `<span class="ah-sparks" aria-hidden="true">${[0, 1, 2, 3, 4, 5].map((i) => `<i style="--a:${i * 60 + 20}deg;--d:${i * 0.05}s"></i>`).join('')}</span>` : '';
  return `<span class="ah-medal m${m}" aria-hidden="true">${sparks}<svg viewBox="0 0 48 48"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient></defs><path d="M14 30l-5 15 8-4 4 6 3-14zM34 30l5 15-8-4-4 6-3-14z" fill="${rib}"/><circle cx="24" cy="21" r="17" fill="url(#${g})" stroke="rgba(0,0,0,.28)" stroke-width="1.6"/><circle cx="24" cy="21" r="12.5" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.6"/><path d="M24 13l2.5 5.3 5.8.8-4.2 4.1 1 5.8-5.1-2.7-5.1 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="rgba(60,30,0,.55)"/></svg><b class="ah-shine"></b></span>`;
}

/** Bronze, Silver, Gold: the three medal steps as a thin ladder under the result message */
export function medalLadder(m: number): string {
  const names = ['Bronze', 'Silver', 'Gold'];
  const next = m < 3 ? names[m] : '';
  return `<span class="ah-ladder" role="img" aria-label="${m ? `${names[m - 1]} reached` : 'No medal'}${next ? `, ${next} next` : ''}">${[1, 2, 3].map((i) => `<i class="s${i}${m >= i ? ' on' : m + 1 === i ? ' next' : ''}" style="--i:${i}"></i>`).join('')}</span>`;
}
