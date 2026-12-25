/**
 * V26 Champion moment (META-05): the first sheet a won cup final opens on Results (sheet-queue.ts 'champion'). A
 * trophy lifted under a spotlight with rays and confetti, the cup and trophy names, the first-title bonus counting
 * into the wallet, the cue reward card with Equip and the cup-title stinger. Read-only: the title, the bonus and
 * the cue were settled with the rack. Shown once per result (s.ext['champ-shown'] = result id).
 */
import { registerAction, type PluginHost } from '../ui/plugins';
import type { SaveData, ResultSummary } from '../game/save';
import { cup, item } from '../game/data';
import { esc } from '../ui/screens';
import { dismissSheet } from '../ui/fx';
import { audio } from '../audio/engine';
import { haptic, HAPTIC } from '../ui/haptics';
import { confetti, finishFlights } from './celebrate';
import { rewardCardHtml, stageBurst, walletChipHtml, coinsIntoWallet } from './reward-stage';
import { TROPHY_SVG } from './results-v26';

export const CHAMP_KEY = 'champ-shown';

/** a won cup final whose Champion sheet has not been shown */
export function championOwed(s: SaveData, r: ResultSummary): boolean {
  return r.kind === 'rack' && !!r.cup?.won && !!cup(r.cup.id) && s.ext[CHAMP_KEY] !== r.id;
}

export function championSheet(s: SaveData, r: ResultSummary, still: boolean): string {
  const c = r.cup ? cup(r.cup.id) : undefined;
  if (!c) return '';
  const cues = r.earned.filter((id) => item(id)?.slot === 'cue');
  const others = r.earned.filter((id) => item(id) && item(id)!.slot !== 'cue').slice(0, 2);
  const cards = [...cues, ...others].map((id) => rewardCardHtml(s, id)).join('');
  const bonus = r.cupBonus > 0 ? `<p class="lvl-pay ch-pay tnum"><i class="coin" aria-hidden="true"></i><b>+${r.cupBonus.toLocaleString()}</b> first-title coins</p>` : `<p class="muted small ch-again">Title won again. Racks keep paying as usual.</p>`;
  return `<div class="sheet-wrap ch-wrap" data-sheet="champion" data-act="ch-tap"><div class="card sheet lvl-sheet lvl26 ch-sheet${still ? ' still' : ''}" role="dialog" aria-modal="true" aria-label="Champion: ${esc(c.trophyName)}">
    <div class="lvl-l">
    ${r.cupBonus > 0 ? walletChipHtml(Math.max(0, s.coins - r.cupBonus)) : ''}
    <span class="kicker">${esc(c.name)} · Champion</span>
    <div class="ch-stage" aria-hidden="true"><i class="ch-spot"></i><span class="ch-lift">${TROPHY_SVG}</span>${still ? '' : confetti(26)}</div>
    </div><div class="lvl-rt">
    <h2 class="ch-title">Champion</h2>
    <p class="ch-cup"><b>${esc(c.trophyName)}</b></p>
    ${bonus}
    ${cards ? `<div class="lvl-cards">${cards}</div>` : ''}
    <button class="btn btn-primary" data-act="ch-close">Continue</button>
    </div>
  </div></div>`;
}

/** open the Champion sheet for the result on screen (false when not owed or another sheet is open) */
export function showChampion(app: PluginHost): boolean {
  const s = app.data;
  const r = s.lastResult;
  if (!r || !championOwed(s, r) || app.root.querySelector(':scope > .sheet-wrap:not(.closing)')) return false;
  const still = app.reducedMotion();
  const html = championSheet(s, r, still);
  if (!html) return false;
  finishFlights(app.root);
  s.ext[CHAMP_KEY] = r.id;
  app.persist();
  app.root.insertAdjacentHTML('beforeend', html);
  const w = app.root.querySelector<HTMLElement>('[data-sheet="champion"]');
  if (!w) return false;
  w.dataset.at = String(performance.now());
  const sheet = w.querySelector('.ch-sheet');
  const lift = sheet?.querySelector('.ch-lift') ?? null;
  const stinger = (): void => {
    if (!w.isConnected) return;
    stageBurst(app.root, sheet?.querySelector('.ch-stage') ?? null, '#ffd27a', still);
    audio.outcome('cup-title');
    haptic(HAPTIC.win);
  };
  if (still) stinger();
  else window.setTimeout(stinger, 620);
  if (r.cupBonus > 0) coinsIntoWallet(app.root, sheet?.querySelector('.ch-pay .coin') ?? lift, sheet ?? null, Math.max(0, s.coins - r.cupBonus), s.coins, still ? 0 : 1500);
  (w.querySelector('.btn-primary') as HTMLElement | null)?.focus({ preventScroll: true });
  return true;
}

registerAction('ch-close', (app) => dismissSheet(app.root.querySelector('[data-sheet="champion"]')));
registerAction('ch-tap', (app) => {
  const w = app.root.querySelector<HTMLElement>('[data-sheet="champion"]:not(.closing)');
  if (w && performance.now() - Number(w.dataset.at ?? 0) > 1200) dismissSheet(w);
});
