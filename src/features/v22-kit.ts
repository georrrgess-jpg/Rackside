/**
 * V22 polish kit: small shared pieces for the mode screens (stateless).
 *
 * - lockedHero / lockedPreview: a locked mode shows hero art, a progress line ("1 rack to go") with the next
 *   step, and a dimmed preview of what opens, instead of a single sentence on an empty page.
 * - ruleChips: rules as compact icon chips; the full text sits in a native <details> sheet behind (i).
 * - lockPill: the one lock marker a card carries.
 * - Career: registers the 'career-picker' chips (see the bottom of this file).
 * Styling lives in v22-kit.css; the art-only overrides (chalk cubes, the Club More tile, Settings) in v22-art.css.
 */
import { icon } from '../ui/icons';
import { esc } from '../ui/screens';
import { registerSlot, registerAction } from '../ui/plugins';
import './v22-kit.css';
import './v22-art.css';

/** "1 rack to go", "3 lessons to go" */
export function toGo(n: number, unit: string, plural = `${unit}s`): string {
  return `${n} ${n === 1 ? unit : plural} to go`;
}

export interface LockedHeroOpts {
  /** CSS background for the art band */
  bg: string;
  /** portrait urls fanned over the art (rivals, a coach) */
  faces?: string[];
  /** an extra decorative layer drawn over the art (code-drawn SVG) */
  deco?: string;
  kicker: string;
  title: string;
  lead: string;
  /** progress toward the unlock */
  done: number;
  need: number;
  /** the progress line, e.g. toGo(1, 'rack') */
  line: string;
  cta: { act: string; label: string; ic?: string };
  alt?: { act: string; label: string; ic?: string };
  /** accent colour (defaults to teal) */
  tone?: string;
}

export function lockedHero(o: LockedHeroOpts): string {
  const pct = o.need > 0 ? Math.max(0, Math.min(100, (o.done / o.need) * 100)) : 0;
  const faces = (o.faces ?? []).filter(Boolean).slice(0, 3);
  return `<section class="card lh" aria-label="${esc(o.title)}"${o.tone ? ` style="--lh-tone:${o.tone}"` : ''}>
    <div class="lh-art" style="background:${o.bg}" aria-hidden="true">
      <i class="lh-shade"></i>${o.deco ?? ''}
      ${faces.length ? `<span class="lh-faces">${faces.map((u, i) => `<img src="${u}" alt="" class="lh-face f${i}" decoding="async">`).join('')}</span>` : ''}
      <span class="lh-lock">${icon('lock')}<span>Locked</span></span>
    </div>
    <div class="lh-body">
      <span class="kicker">${esc(o.kicker)}</span>
      <h2 class="lh-title">${esc(o.title)}</h2>
      <p class="lh-lead">${esc(o.lead)}</p>
      <div class="lh-prog"><span class="lh-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${o.need}" aria-valuenow="${o.done}" aria-label="${esc(o.line)}"><i style="width:${Math.max(pct, 4)}%"></i></span><b class="tnum">${esc(o.line)}</b></div>
      <div class="lh-acts"><button class="btn btn-primary" data-act="${esc(o.cta.act)}">${icon(o.cta.ic ?? 'play')}${esc(o.cta.label)}</button>${o.alt ? `<button class="btn btn-ghost btn-sm" data-act="${esc(o.alt.act)}">${o.alt.ic ? icon(o.alt.ic) : ''}${esc(o.alt.label)}</button>` : ''}</div>
    </div>
  </section>`;
}

/** a dimmed, non-interactive preview of what the unlock opens */
export function lockedPreview(label: string, inner: string): string {
  return `<section class="lh-prev" aria-label="${esc(label)}"><h2 class="lh-prev-k">${icon('eye')}<span>${esc(label)}</span></h2><div class="lh-prev-body" aria-hidden="true" inert>${inner}</div></section>`;
}

export interface RuleChip {
  /** icon name from ui/icons */
  ic: string;
  /** a few words */
  t: string;
}

/** rules as icon chips; tapping (i) opens the full text in place */
export function ruleChips(chips: RuleChip[], full: string, label = 'How it works'): string {
  return `<details class="rx-rules"><summary aria-label="${esc(label)}: show the full rules"><span class="rx-chips">${chips.map((c) => `<span class="rx-chip">${icon(c.ic)}<span>${esc(c.t)}</span></span>`).join('')}</span><span class="rx-i" aria-hidden="true">${icon('info')}</span></summary><div class="rx-full">${full}</div></details>`;
}

/** one lock pill per card */
export function lockPill(text: string): string {
  return `<span class="rx-lock">${icon('lock')}<span>${text}</span></span>`;
}

// ---------------------------------------------------------------- Career: the intro line as chips
// Registered here (this module loads with Ranked, ahead of the venue picker) so the chips sit at the top of Career;
// v22-kit.css hides the old hint paragraph on that screen. The full text stays one tap away.
const CAREER_RULES = '<p>Beat rivals for coins and XP. XP opens new venues; each cup is the final test.</p><p>Each venue has its own rivals and a cup. First wins against a rival can pay a cue.</p>';

/** a returning player's Career (3+ racks): no chip strip; the (i) sits in the Venues heading (venues.ts) */
export const careerChipsHidden = (s: { stats?: { racks?: number } } | undefined): boolean => (s?.stats?.racks ?? 0) >= 3;

registerSlot('career-picker', (s) => {
  // V26 (M9): short chips that wrap; a returning player keeps only the (i), which venues.ts puts in the heading row
  // (an empty marker stays so v22-kit.css still hides the old hint paragraph)
  if (careerChipsHidden(s)) return '<div class="rx-career rx-min" hidden></div>';
  return `<div class="rx-career">${ruleChips(
    [
      { ic: 'target', t: 'Beat rivals' },
      { ic: 'lock', t: 'XP unlocks' },
      { ic: 'trophy', t: 'Win the cup' },
    ],
    CAREER_RULES,
    'How Career works',
  )}</div>`;
});

/** the heading (i) for a returning player: a small round button that opens the rules as a sheet */
export function careerInfoBtn(): string {
  return `<button type="button" class="rx-hi" data-act="career-rules" aria-label="How Career works">${icon('info')}</button>`;
}
registerAction('career-rules', (app) => {
  app.root.querySelector('[data-sheet="career-rules"]')?.remove();
  app.root.insertAdjacentHTML(
    'beforeend',
    `<div class="sheet-wrap" data-sheet="career-rules"><div class="card sheet rx-sheet" role="dialog" aria-modal="true" aria-labelledby="rx-sheet-t"><span class="kicker">Career</span><h2 id="rx-sheet-t">How Career works</h2><div class="rx-full">${CAREER_RULES}</div><button class="btn btn-secondary" data-act="close-sheet">Got it</button></div></div>`,
  );
  (app.root.querySelector('[data-sheet="career-rules"] .btn') as HTMLElement | null)?.focus({ preventScroll: true });
});
