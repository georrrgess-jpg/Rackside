/**
 * Rival Files: a compact detail sheet opened from the Career rival card.
 *
 * - Strength: venue tier plus a plain label from the profile's aim error.
 * - Tendencies: the rival's authored `tags` (V8 cast) or, for older rivals, tags derived from their
 *   real AiProfile numbers. Every tag lives in RIVAL_TAGS with an `agrees(ai)` check, so the text can
 *   never disagree with the profile the planner actually plays (tests enforce this for every rival).
 * - A counter tip and an Academy drill picked by the primary tag.
 * - Signature reward with its requirement and owned state.
 * - Records from s.rivalLog (v7+), told honestly on migrated saves.
 * - Play / Rematch starts the normal Career rack. Only static profile facts are shown: never the AI's
 *   plan for a turn in progress.
 */
import { registerAction } from '../ui/plugins';
import type { PluginHost } from '../ui/plugins';
import type { AiProfile } from '../core/ai';
import type { SaveData } from '../game/save';
import { rival, venue, item, LESSONS, VENUES, RIVALS, type Rival, type Lesson, type LessonGoal } from '../game/data';
import { isVenueOpen } from '../game/economy';
import { art } from '../art';
import { lockPill } from './v22-kit';
import { dismissSheet } from '../ui/fx';
import { icon } from '../ui/icons';
import { esc } from '../ui/screens';
import './rivalfiles.css';

type DrillKind = LessonGoal['kind'];
export interface RivalTag {
  label: string;
  /** does this profile really behave this way? (the only source of truth for the text) */
  agrees(ai: AiProfile): boolean;
  /** plain description of the tendency */
  text: string;
  /** what to do about it */
  counter: string;
  /** Academy drill kinds that train the counter, best first */
  drill: DrillKind[];
  /** may be derived from numbers for rivals without authored tags */
  derive: boolean;
}

const thin = (ai: AiProfile) => ai.thin ?? 0;

/** stable tag table shared with chapters8 `tags` (ids never change) */
export const RIVAL_TAGS: Record<string, RivalTag> = {
  combos: {
    label: 'Combinations',
    agrees: (a) => !!a.combo,
    text: 'Looks for two-ball combinations and takes them when they are on.',
    counter: 'Keep your balls from lining up with theirs near a pocket, and break up pairs early.',
    drill: ['combo'],
    derive: true,
  },
  breakouts: {
    label: 'Breakouts',
    agrees: (a) => !!a.combo && a.pos >= 0.8,
    text: 'Opens clusters while potting and plans the follow-up.',
    counter: 'Leave them tied-up balls that need two shots to open.',
    drill: ['breakout'],
    derive: false,
  },
  traps: {
    label: 'Snookers',
    agrees: (a) => a.safe >= 0.4 && a.sTry >= 14,
    text: 'Searches hard for snookers behind blockers at the first doubt.',
    counter: 'You will be hooked often: learn the cushion-first kick.',
    drill: ['kick', 'safety'],
    derive: true,
  },
  safeties: {
    label: 'Safeties',
    agrees: (a) => a.safe >= 0.25,
    text: 'Plays safe whenever the pot looks doubtful (a high safety threshold).',
    counter: 'Expect hooked cue balls. Kick practice pays off, and so do your own safeties.',
    drill: ['kick', 'safety'],
    derive: true,
  },
  kicks: {
    label: 'Kicks',
    agrees: (a) => a.bank >= 1.2 && a.safe >= 0.25,
    text: 'Escapes with measured kicks and banks off the rail.',
    counter: 'Hooks alone will not hold them: hide the cue ball at distance as well.',
    drill: ['safety', 'kick'],
    derive: true,
  },
  'two-way': {
    label: 'Two-way shots',
    agrees: (a) => a.safe >= 0.25 && a.pos >= 0.75,
    text: 'Pots and hides in the same shot when it can.',
    counter: 'Take the table only when the next two shots are clear; otherwise play safe first.',
    drill: ['safety'],
    derive: true,
  },
  patterns: {
    label: 'Patterns',
    agrees: (a) => a.look >= 8 && a.pos >= 0.95,
    text: 'Reads several balls ahead with a deep look-ahead.',
    counter: 'Open tables suit them. Leave clusters and awkward pairs to solve.',
    drill: ['breakout', 'sequence'],
    derive: true,
  },
  'rail-position': {
    label: 'Rail position',
    agrees: (a) => a.bank >= 1.05 && a.pos >= 0.8,
    text: 'Uses cushions on purpose to reach the next ball.',
    counter: 'Leave balls near cushions blocked by others: rail routes need clear lanes.',
    drill: ['route'],
    derive: true,
  },
  banks: {
    label: 'Banks',
    agrees: (a) => a.bank >= 1.2,
    text: 'Weighs bank shots heavily and plays them early.',
    counter: 'A ball near a cushion is a bank chance for them: leave it near the middle instead.',
    drill: ['bank'],
    derive: true,
  },
  'no-banks': {
    label: 'Avoids banks',
    agrees: (a) => a.bank <= 0.5,
    text: 'Rarely plays a bank; prefers a safety when the direct pot is gone.',
    counter: 'Hide the direct pot and they push out rather than bank.',
    drill: ['safety'],
    derive: true,
  },
  position: {
    label: 'Position',
    agrees: (a) => a.pos >= 0.7,
    text: 'Plans where the cue ball stops for the next shot.',
    counter: 'Break up their run: two-way shots and clusters cost them more than misses.',
    drill: ['pot-zone', 'safety'],
    derive: true,
  },
  closeouts: {
    label: 'Closeouts',
    agrees: (a) => a.psig <= 0.04 && a.look >= 8,
    text: 'Very consistent pace; closes out from good positions.',
    counter: 'Never leave a makeable 8. On your last ball, play safe if in doubt.',
    drill: ['call8', 'sequence'],
    derive: true,
  },
  follow: {
    label: 'Follow',
    agrees: (a) => a.pos >= 0.7,
    text: 'Rolls through with follow to the next ball.',
    counter: 'Follow needs a straight path: leave blockers past the object ball.',
    drill: ['pot-zone'],
    derive: false,
  },
  draw: {
    label: 'Draw',
    agrees: (a) => a.pos >= 0.7 && a.spin,
    text: 'Uses draw and spin for short, controlled leaves.',
    counter: 'Leave the cue ball far from the object ball: draw dies over distance.',
    drill: ['pot-zone'],
    derive: false,
  },
  stun: {
    label: 'Stun',
    agrees: (a) => a.pos >= 0.75 && a.power <= 0.95,
    text: 'Controlled stun position that keeps the cue ball central.',
    counter: 'Central leaves are easy to defend from: pin the cue ball to a cushion when you play safe.',
    drill: ['safety'],
    derive: false,
  },
  cuts: {
    label: 'Cut shots',
    agrees: (a) => thin(a) <= 0.2,
    text: 'Happy to take thin cuts that others pass on.',
    counter: 'They will try marginal cuts: leave a hard cut rather than a safe-looking nothing, and wait for the miss.',
    drill: ['safety'],
    derive: false,
  },
  'straight-pots': {
    label: 'Straight pots',
    agrees: (a) => thin(a) >= 0.5,
    text: 'Takes the straight, obvious pot and passes on thin cuts.',
    counter: 'Leave only thin cuts: they often hand the table back.',
    drill: ['safety', 'pot-zone'],
    derive: true,
  },
  'firm-speed': {
    label: 'Firm pace',
    agrees: (a) => a.power >= 1.05,
    text: 'Hits firmly, so the cue ball travels a long way.',
    counter: 'Firm pace scratches more. Cover the pockets near their cue-ball path and be ready to take over.',
    drill: ['pot-zone'],
    derive: true,
  },
  'soft-speed': {
    label: 'Soft pace',
    agrees: (a) => a.power <= 0.92,
    text: 'Rolls the ball in at gentle pace.',
    counter: 'Soft pace struggles from distance: leave long shots.',
    drill: ['pot-zone'],
    derive: true,
  },
  'loose-leaves': {
    label: 'Loose leaves',
    agrees: (a) => a.pos <= 0.3,
    text: 'Pays little attention to where the cue ball stops.',
    counter: 'Stay patient: their misses leave open tables. Practise turning those into runs.',
    drill: ['sequence', 'pot-zone'],
    derive: true,
  },
  break: {
    label: 'Break',
    agrees: (a) => a.brk <= 0.6,
    text: 'Accurate, hard break that often drops a ball.',
    counter: 'Expect them to keep the table after the break: be ready to defend a spread rack.',
    drill: ['safety'],
    derive: true,
  },
  balanced: {
    label: 'Balanced',
    agrees: () => true,
    text: 'No strong bias in the numbers: mixes pots and safeties at a typical rate.',
    counter: 'Play your own game: clean position beats them more than tricks.',
    drill: ['pot-zone'],
    derive: false,
  },
};

/** derivation order for rivals without authored tags (most distinctive first) */
const DERIVE_ORDER = [
  'combos',
  'traps',
  'banks',
  'no-banks',
  'safeties',
  'patterns',
  'closeouts',
  'rail-position',
  'two-way',
  'position',
  'straight-pots',
  'firm-speed',
  'soft-speed',
  'loose-leaves',
  'kicks',
  'break',
];

/** a rival's tags: authored when present, otherwise derived from the real profile (max 3) */
export function rivalTags(r: Rival): string[] {
  if (r.tags?.length) return r.tags.filter((t) => RIVAL_TAGS[t]);
  const out: string[] = [];
  for (const t of DERIVE_ORDER) {
    if (out.length >= 3) break;
    const def = RIVAL_TAGS[t];
    if (!def.derive || !def.agrees(r.ai)) continue;
    // skip a tag that only repeats one already chosen (kicks implies banks + safeties, two-way implies safeties)
    if (t === 'safeties' && out.includes('traps')) continue;
    if (t === 'position' && (out.includes('patterns') || out.includes('rail-position') || out.includes('two-way'))) continue;
    out.push(t);
  }
  return out.length ? out : ['balanced'];
}

/** plain strength label from aim error (degrees of std); the planner and physics are the same for everyone */
export function strengthLabel(ai: AiProfile): string {
  if (ai.aim >= 0.3) return 'Gentle';
  if (ai.aim >= 0.2) return 'Club player';
  if (ai.aim >= 0.12) return 'Strong';
  if (ai.aim >= 0.07) return 'Expert';
  if (ai.aim >= 0.04) return 'Elite';
  return 'Master';
}
export function venueTier(r: Rival): { tier: number; of: number } {
  const order = [...VENUES].sort((a, b) => a.xp - b.xp);
  return {
    tier: order.findIndex((v) => v.id === r.venue) + 1,
    of: order.length,
  };
}

/** the real numbers, each read in plain words */
export function profileLines(ai: AiProfile): [string, string][] {
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  return [
    ['Aim error', `${ai.aim.toFixed(3)}° · ${ai.aim >= 0.2 ? 'misses fairly often' : ai.aim >= 0.08 ? 'reliable' : 'rarely misses'}`],
    ['Plays safe below', `${pct(ai.safe)} pot chance · ${ai.safe >= 0.3 ? 'very defensive' : ai.safe >= 0.2 ? 'sometimes' : 'rarely'}`],
    ['Bank weight', `×${ai.bank.toFixed(2)} · ${ai.bank >= 1.2 ? 'loves banks' : ai.bank <= 0.5 ? 'avoids banks' : 'normal'}`],
    ['Position weight', `${ai.pos.toFixed(2)} · ${ai.pos >= 0.85 ? 'plans ahead' : ai.pos <= 0.3 ? 'loose' : 'some planning'}`],
    ['Power', `×${ai.power.toFixed(2)} · ${ai.power >= 1.05 ? 'firm' : ai.power <= 0.92 ? 'soft' : 'medium'}`],
    ['Thin-cut dislike', `${thin(ai).toFixed(2)} · ${thin(ai) >= 0.5 ? 'avoids thin cuts' : thin(ai) > 0.2 ? 'a little wary' : 'takes them'}`],
    ['Combinations', ai.combo ? 'looks for them' : 'not considered'],
    ['Side spin', ai.spin ? 'uses it for position' : 'plays centre ball'],
  ];
}

/** an Academy drill that trains the counter to this tag: open and uncleared first, same venue first */
export function counterDrill(s: SaveData, r: Rival, tag: string): { lesson: Lesson; open: boolean } | null {
  const kinds = RIVAL_TAGS[tag]?.drill ?? ['pot-zone'];
  for (const k of kinds) {
    const all = LESSONS.filter((l) => l.goal.kind === k);
    if (!all.length) continue;
    const open = all.filter((l) => isVenueOpen(s, l.venue));
    const pick = open.find((l) => l.venue === r.venue && !s.lessons[l.id]?.cleared) ?? open.find((l) => !s.lessons[l.id]?.cleared) ?? open[0];
    if (pick) return { lesson: pick, open: true };
  }
  for (const k of kinds) {
    const l = LESSONS.find((x) => x.goal.kind === k);
    if (l) return { lesson: l, open: false };
  }
  return null;
}

const fmtDate = (t: number) =>
  new Date(t).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

export interface RivalRecordView {
  firstWin: string;
  recorded: string;
  w: number;
  l: number;
  recent: ('W' | 'L')[];
  /** honest note about wins from before records began (migrated saves) */
  note: string;
}
/** records as shown: never invents dates or results that were not recorded */
export function recordView(s: SaveData, rivalId: string): RivalRecordView {
  const log = s.rivalLog[rivalId];
  const total = s.rivalWins[rivalId] ?? 0;
  const w = log?.w ?? 0;
  const l = log?.l ?? 0;
  let firstWin: string;
  if (log && log.first > 0) firstWin = fmtDate(log.first);
  else if (total > 0) firstWin = 'Before records began';
  else firstWin = 'Not yet';
  const migrated = s.rivalLogSince > s.created + 60_000;
  const earlier = Math.max(0, total - w);
  let note = '';
  if (earlier > 0)
    note = `${earlier} earlier win${earlier > 1 ? 's' : ''} from before ${fmtDate(s.rivalLogSince)} ${earlier > 1 ? 'count' : 'counts'} toward Career progress but ${earlier > 1 ? 'were' : 'was'} not recorded here, and losses from then were never tracked.`;
  else if (migrated && !log) note = `Results are recorded from ${fmtDate(s.rivalLogSince)}. Earlier racks were not tracked.`;
  return {
    firstWin,
    recorded: `Since ${fmtDate(s.rivalLogSince)}`,
    w,
    l,
    recent: (log?.recent ?? []).slice(-10),
    note,
  };
}

function recentStrip(rec: ('W' | 'L')[]): string {
  if (!rec.length) return `<p class="muted small">No recorded racks yet.</p>`;
  const txt = rec.map((x) => (x === 'W' ? 'win' : 'loss')).join(', ');
  return `<ol class="rf-strip" aria-label="Last ${rec.length} results, oldest first: ${txt}">${rec.map((x) => `<li class="rf-${x}" aria-hidden="true">${x}</li>`).join('')}</ol><p class="muted small rf-strip-key">Oldest left, newest right · W win, L loss</p>`;
}

export function rivalFileSheet(s: SaveData, id: string): string {
  const r = rival(id);
  const v = venue(r.venue);
  const tags = rivalTags(r);
  const vt = venueTier(r);
  const primary = tags[0];
  const drill = counterDrill(s, r, primary);
  const rw = r.reward ? item(r.reward) : undefined;
  const owned = !!rw && s.owned.includes(rw.id);
  const rv = recordView(s, id);
  const open = isVenueOpen(s, r.venue);
  const live = s.live && s.live.rivalId === id && s.live.mode === 'career' ? s.live : null;
  const beaten = (s.rivalWins[id] ?? 0) > 0;
  const playLabel = live ? 'Resume rack' : beaten || rv.w + rv.l > 0 ? 'Rematch' : `Play ${r.name}`;
  const tagRows = tags
    .map((t) => {
      const d = RIVAL_TAGS[t];
      return `<li><b>${esc(d.label)}</b><span>${esc(d.text)}</span></li>`;
    })
    .join('');
  const prof = profileLines(r.ai)
    .map(([k, val]) => `<li><span>${esc(k)}</span><span class="tnum">${esc(val)}</span></li>`)
    .join('');
  const drillHtml = drill
    ? drill.open
      ? `<button class="btn btn-secondary btn-sm" data-act="lesson:${drill.lesson.id}">${icon('cap')}Drill: ${esc(drill.lesson.name)}</button>`
      : `<p class="rf-drill">${lockPill(`Drill: <b>${esc(drill.lesson.name)}</b> opens with ${esc(venue(drill.lesson.venue).name)}`)}</p>`
    : '';
  const reward = rw
    ? `<section class="rf-sec rf-reward" aria-label="Signature reward"><h3 class="kicker">Signature reward</h3><p><b>${esc(rw.name)}</b> ${owned ? `<span class="chip open sm">${icon('check')}Owned</span>` : `<span class="chip gold sm">Not yet earned</span>`}</p><p class="small">${esc(rw.earn?.text ?? `Win your first eligible rack against ${r.name}`)}.</p></section>`
    : '';
  return `<div class="sheet-wrap" data-sheet="rival-file"><div class="card sheet rfile" role="dialog" aria-modal="true" aria-labelledby="rf-title">
    <header class="rf-head"><span class="avatar lg" style="background-image:url('${art(r.portrait)}')" aria-hidden="true"></span>
      <span><span class="kicker">Rival File · ${esc(v.name)}</span><h2 id="rf-title">${esc(r.name)}</h2><span class="rf-str"><span class="chip sm">${esc(strengthLabel(r.ai))}</span><span class="muted small tnum">Venue tier ${vt.tier} of ${vt.of}</span></span></span>
    </header>
    <section class="rf-sec" aria-label="Tendencies"><h3 class="kicker">Tendencies</h3><ul class="rf-tags">${tagRows}</ul>
      <details class="rf-prof"><summary><span>Profile numbers</span><small>How this rival is tuned</small></summary><ul>${prof}</ul><p class="muted small">Fixed style numbers. Physics and rules are the same for everyone.</p></details></section>
    <section class="rf-sec" aria-label="Counter"><h3 class="kicker">How to beat ${esc(r.name)}</h3><p>${esc(RIVAL_TAGS[primary].counter)}</p>${drillHtml}</section>
    ${reward}
    <section class="rf-sec" aria-label="Records"><h3 class="kicker">Records</h3>
      <dl class="rf-rec"><div><dt>First eligible win</dt><dd>${esc(rv.firstWin)}</dd></div><div><dt>Recorded ${esc(rv.recorded.replace(/^Since/, 'since'))}</dt><dd class="rf-wl"><b>${rv.w}</b><i>W</i><span aria-hidden="true">·</span><b>${rv.l}</b><i>L</i></dd></div></dl>
      ${recentStrip(rv.recent)}
      ${rv.note ? `<p class="muted small rf-note">${esc(rv.note)}</p>` : ''}
    </section>
    <div class="rf-actions">
      ${open ? `<button class="btn btn-primary" data-act="rf-play:${r.id}">${icon('play')}${esc(playLabel)}</button>` : `<p class="muted small">${esc(v.name)} opens at ${v.xp.toLocaleString()} XP.</p>`}
      <button class="btn btn-ghost" data-act="close-sheet">Back</button>
    </div>
  </div></div>`;
}

// ---------------------------------------------------------------- actions
registerAction('rf-open', (app: PluginHost, args: string[]) => {
  const id = args[0];
  if (!RIVALS.some((r) => r.id === id)) return;
  app.root.querySelector('[data-sheet="rival-file"]')?.remove();
  app.root.insertAdjacentHTML('beforeend', rivalFileSheet(app.data, id));
  const sh = app.root.querySelector('[data-sheet="rival-file"]') as HTMLElement | null;
  // return focus to the opener when the sheet closes
  const opener = app.root.querySelector(`[data-act="rf-open:${id}"]`) as HTMLElement | null;
  if (sh && opener) {
    new MutationObserver((_m, obs) => {
      if (!sh.isConnected) {
        obs.disconnect();
        opener.focus({ preventScroll: true });
      }
    }).observe(app.root, { childList: true });
  }
  (sh?.querySelector('.rf-actions .btn') as HTMLElement | null)?.focus({
    preventScroll: true,
  });
});

registerAction('rf-play', (app: PluginHost, args: string[]) => {
  const id = args[0];
  const r = rival(id);
  if (r.id !== id || !isVenueOpen(app.data, r.venue)) return;
  dismissSheet(app.root.querySelector('[data-sheet="rival-file"]'));
  const s = app.data;
  if (s.live && s.live.mode === 'career' && s.live.rivalId === id) {
    app.startMatch({ mode: 'career', live: s.live });
    return;
  }
  s.lastRival = id;
  app.withLiveCheck(() => app.startMatch({ mode: 'career', rivalId: id, venueId: r.venue }));
});
