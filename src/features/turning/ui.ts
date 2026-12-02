/** Turning Point markup: the Results card, the briefing sheet and the comparison sheet. */
import { esc } from '../../ui/screens';
import { icon } from '../../ui/icons';
import { kindLabel, potText, foulText, leaveText, type Moment, type Stored, type Outcome, type Comparison } from './core';

const RETAKE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.05-4.95" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M4.5 3.5v5h5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/></svg>';

/** Results card: the moment, why it mattered, and the two ways in */
export function resultsCard(st: Stored): string {
  const m = st.moment;
  const record = st.retries ? `<p class="tp-record">Retakes: ${st.retries}${st.bestRetry ? ` · best: ${esc(potText(st.bestRetry))}, ${esc(foulText(st.bestRetry).toLowerCase())}` : ''}</p>` : '';
  return `<section class="card tp-card" aria-label="Turning Point">
    <div class="tp-head"><span class="tp-ico" aria-hidden="true">${RETAKE}</span><div class="tp-title"><span class="kicker">Turning Point</span><b>Shot ${m.shotNo + 1} · ${esc(kindLabel(m.kind))}</b></div></div>
    <p class="tp-why">${esc(m.why)}</p>
    ${record}
    <div class="tp-acts"><button class="btn btn-secondary btn-sm" data-act="tp-go">${icon('play')}Retake the shot</button><button class="btn btn-ghost btn-sm" data-act="tp-watch">Watch it</button></div>
  </section>`;
}

function factRows(o: Outcome): string {
  return `<li><span>Pot</span><b>${esc(potText(o))}</b></li><li><span>Foul</span><b class="${o.foul ? 'bad' : 'ok'}">${esc(foulText(o))}</b></li><li><span>Leave</span><b>${esc(leaveText(o))}</b></li>`;
}

/** briefing before the retake: what actually happened */
export function briefSheet(m: Moment): string {
  return `<div class="sheet-wrap tp-sheet" data-sheet="tp-brief"><div class="card sheet" role="dialog" aria-modal="true" aria-label="Turning Point">
    <span class="kicker center">Turning Point · shot ${m.shotNo + 1}</span>
    <h2>${esc(kindLabel(m.kind))}</h2>
    <p class="center tp-why" style="margin:0">${esc(m.why)}</p>
    <h3 class="tp-sub">What happened</h3>
    <ul class="tp-facts">${factRows(m.result)}</ul>
    <p class="muted small center" style="margin:0">The table is rebuilt exactly as it was. Retakes are practice: they never change the rack, your rating, quests or rewards.</p>
    <button class="btn btn-primary" data-act="tp-start">${icon('play')}Take the shot</button>
    <button class="btn btn-secondary" data-act="tp-watch">Watch what happened</button>
    <button class="btn btn-ghost" data-act="close-sheet">Not now</button>
  </div></div>`;
}

/** after a retake: side by side, one difference, one tip */
export function compareSheet(m: Moment, retry: Outcome, cmp: Comparison, retries: number): string {
  const verdict = cmp.better ? 'Better than the original' : cmp.same ? 'Same as the original' : 'Not quite';
  return `<div class="sheet-wrap hud tp-sheet" data-sheet="tp-compare"><div class="card sheet" role="dialog" aria-modal="true" aria-label="Retake result">
    <span class="kicker center">Turning Point · retake ${retries}</span>
    <h2 class="${cmp.better ? 'tp-good' : ''}">${verdict}</h2>
    <div class="tp-compare" role="table" aria-label="Original versus retake">
      <div class="tp-col" role="rowgroup"><h3>Original</h3><ul class="tp-facts">${factRows(m.result)}</ul></div>
      <div class="tp-col now" role="rowgroup"><h3>Retake</h3><ul class="tp-facts">${factRows(retry)}</ul></div>
    </div>
    <p class="tp-diff">${esc(cmp.difference)}</p>
    <p class="tp-tip"><b>Tip</b> ${esc(cmp.tip)}</p>
    <button class="btn btn-primary" data-act="tp-retry">${RETAKE}Retake again</button>
    <div class="row tp-row"><button class="btn btn-secondary btn-sm" data-act="tp-watch-retry">Watch your retake</button><button class="btn btn-ghost btn-sm" data-act="tp-back">Back to results</button></div>
  </div></div>`;
}
