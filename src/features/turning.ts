/**
 * Turning Point feature: after a finished eligible rack, offer the one player decision that changed it,
 * rebuilt as an isolated practice table. Self-registers with ui/plugins on import.
 */
import { registerHook, registerAction, registerSlot, type PluginHost } from '../ui/plugins';
import type { TurnShot, SandboxResult } from '../game/controller';
import type { ResultSummary, LiveMatch } from '../game/save';
import { openReview } from '../ui/review';
import { dismissSheet, swapSheet } from '../ui/fx';
import { tableLook } from '../render/look';
import { cloneBalls, type Ball, type Strike } from '../core/physics';
import { candidateFrom, keepBest, pick, nextRun, readStored, recordRetry, momentLesson, momentBalls, classify, compare, kindLabel, type Moment } from './turning/core';
import { resultsCard, briefSheet, compareSheet } from './turning/ui';
import './turning/turning.css';

const RACK_MODES = ['career', 'quick', 'cup', 'ranked', 'tour'];

// ---------------------------------------------------------------- capture (memory only, per rack)
let rackKey = '';
let candidates: Moment[] = [];
let run = 0;

registerHook('match-start', (p: { mode: string; live: LiveMatch | null }) => {
  const k = p.live ? `${p.live.core.id}:${p.live.core.rackNo}` : '';
  if (k !== rackKey) {
    rackKey = k;
    candidates = [];
    run = 0;
  }
});

registerHook('turn-shot', (shot: TurnShot) => {
  if (!RACK_MODES.includes(shot.mode)) return;
  if (!rackKey.startsWith(`${shot.matchId}:`)) {
    rackKey = `${shot.matchId}:?`;
    candidates = [];
    run = 0;
  }
  const c = candidateFrom(shot, run);
  run = nextRun(run, shot);
  if (c) candidates = keepBest(candidates, c);
});

registerHook('rack-settled', (p: { summary: ResultSummary; live: LiveMatch; app: PluginHost }) => {
  const { summary, live, app } = p;
  const mine = candidates.filter((c) => c.matchId === live.core.id);
  candidates = [];
  run = 0;
  rackKey = '';
  const ext = app.data.ext;
  if (summary.kind !== 'rack' || !summary.eligible || summary.outcome === 'conceded') {
    if (ext.turning) {
      delete ext.turning;
      app.persist();
    }
    return;
  }
  const m = pick(mine);
  if (m) ext.turning = { v: 1, resultId: summary.id, moment: m, retries: 0, bestRetry: null };
  else delete ext.turning;
  app.persist();
});

// ---------------------------------------------------------------- Results entry
registerSlot('results-detail', (s, r) => {
  if (!r || r.kind !== 'rack') return '';
  const st = readStored(s.ext);
  return st && st.resultId === r.id ? resultsCard(st) : '';
});

// ---------------------------------------------------------------- flow
type Ctl = { root: HTMLElement; resetLesson(): void; mode: string } | null;
let resultsScroll = 0;
let lastRetry: { pre: Ball[]; strike: Strike } | null = null;

function current(app: PluginHost): Moment | null {
  const st = readStored(app.data.ext);
  return st && app.data.lastResult && st.resultId === app.data.lastResult.id ? st.moment : null;
}

function watch(app: PluginHost, pre: Ball[], strike: Strike): void {
  const ctl = app.ctl as Ctl;
  const host = ctl?.root ?? app.root;
  openReview(host, { pre, strike, mode: 'quick', lessonId: null, step: 0 }, tableLook(app.data), app.reducedMotion(), () => undefined);
}

function backToResults(app: PluginHost): void {
  app.sandboxOwner = null;
  lastRetry = null;
  app.go('results');
  const y = resultsScroll;
  const restore = () => {
    const sc = app.root.querySelector('.screen:not(.leaving)') as HTMLElement | null;
    if (sc) sc.scrollTop = y;
  };
  restore();
  requestAnimationFrame(() => {
    restore();
    setTimeout(restore, 260);
  });
}

registerAction('tp-go', (app) => {
  const m = current(app);
  if (!m) return app.toast('That moment is no longer available.');
  resultsScroll = (app.root.querySelector('.screen:not(.leaving)') as HTMLElement | null)?.scrollTop ?? 0;
  const open = app.root.querySelector(':scope > .sheet-wrap:not(.closing)');
  if (open) swapSheet(open, briefSheet(m));
  else app.root.insertAdjacentHTML('beforeend', briefSheet(m));
  (app.root.querySelector('[data-sheet="tp-brief"] .btn-primary') as HTMLElement | null)?.focus({ preventScroll: true });
});

registerAction('tp-watch', (app) => {
  const m = current(app);
  if (m) watch(app, momentBalls(m), m.strike);
});

registerAction('tp-watch-retry', (app) => {
  if (lastRetry) watch(app, lastRetry.pre, lastRetry.strike);
});

registerAction('tp-start', (app) => {
  const m = current(app);
  if (!m) return app.toast('That moment is no longer available.');
  if (!app.root.querySelector('.match')) resultsScroll = (app.root.querySelector('.screen:not(.leaving)') as HTMLElement | null)?.scrollTop ?? resultsScroll;
  app.sandboxOwner = {
    onResult(r: SandboxResult) {
      const ctl = app.ctl as Ctl;
      const retry = classify(r.events, r.post, m.group, m.onEight, r.call >= 0 ? r.call : m.call8);
      const st = recordRetry(app.data.ext, retry);
      app.persist();
      lastRetry = { pre: cloneBalls(r.pre), strike: { ...r.strike } };
      const cmp = compare(m, retry, r.strike);
      if (!ctl) return;
      const open = ctl.root.querySelector('[data-sheet="tp-compare"]:not(.closing)');
      if (open) swapSheet(open, compareSheet(m, retry, cmp, st?.retries ?? 1));
      else ctl.root.insertAdjacentHTML('beforeend', compareSheet(m, retry, cmp, st?.retries ?? 1));
      (ctl.root.querySelector('[data-sheet="tp-compare"] .btn-primary') as HTMLElement | null)?.focus({ preventScroll: true });
    },
    onExit() {
      backToResults(app);
    },
  };
  app.startMatch({
    mode: 'sandbox',
    sandbox: {
      lesson: momentLesson(m),
      title: 'Turning Point',
      subtitle: `Shot ${m.shotNo + 1} · ${kindLabel(m.kind)}`,
      leaveLabel: 'Back to results',
      toggles: [['tp-watch', 'Original'], ['tp-back', 'Results']],
    },
  });
});

registerAction('tp-retry', (app) => {
  const ctl = app.ctl as Ctl;
  if (!ctl || ctl.mode !== 'sandbox') return;
  dismissSheet(ctl.root.querySelector('[data-sheet="tp-compare"]:not(.closing)'));
  ctl.resetLesson();
});

registerAction('tp-back', (app) => {
  const ctl = app.ctl as Ctl;
  if (ctl && ctl.mode === 'sandbox') app.leaveMatch();
  else backToResults(app);
});
