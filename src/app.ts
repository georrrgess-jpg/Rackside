import { makeStore, load, persist, Store, SaveData, LiveMatch, newSave, exportSave, importSave, Mode, ResultSummary } from './game/save';
import { settleRack, settleLesson, buy, equip, unequip, pin, isVenueOpen, clone } from './game/economy';
import { rival, venue, VENUES, LESSONS, item, cup as getCup } from './game/data';
import { MatchController, Host, StartOpts } from './game/controller';
import { homeScreen, careerScreen, academyScreen, clubScreen, settingsScreen, resultsScreen, rulesSheet, cupSheet, confirmSheet } from './ui/screens';
import { sfx } from './audio/sfx';

declare const __BUILD_COMMIT__: string;
declare const __BUILD_TARGET__: string;

type Screen = 'home' | 'career' | 'academy' | 'club' | 'settings' | 'results' | 'match';

export class App implements Host {
  store: Store;
  data: SaveData;
  loadStatus: string;
  root: HTMLElement;
  screen: Screen = 'home';
  ctl: MatchController | null = null;
  careerSel = { venue: 'neighborhood', rival: 'mia' };
  clubUi: { tab: string; sel: string | null } = { tab: 'cues', sel: null };
  settingsUi: { exportText: string | null; msg: string } = { exportText: null, msg: '' };
  private raf = 0;
  private lastT = 0;
  private resultsAt = 0;
  private pendingConfirm: (() => void) | null = null;
  private toastTimer = 0;

  constructor(root: HTMLElement) {
    this.root = root;
    this.store = makeStore();
    const r = load(this.store);
    this.data = r.save;
    this.loadStatus = r.status;
    if (r.status !== 'ok' && r.status !== 'new') this.persist();
    const lr = rival(this.data.lastRival);
    this.careerSel = { venue: isVenueOpen(this.data, lr.venue) ? lr.venue : 'neighborhood', rival: isVenueOpen(this.data, lr.venue) ? lr.id : 'mia' };
    sfx.setVolumes(this.data.settings.sfx, this.data.settings.ambience);
    this.bindGlobal();
    this.applyMotion();
    this.render();
    if (r.status === 'recovered-backup' || r.status === 'reset-corrupt' || r.status === 'repaired') {
      this.toast(r.status === 'reset-corrupt' ? 'Your save could not be read, so a fresh one was started.' : 'Your save was repaired.');
    }
  }

  // ---------------------------------------------------------------- host
  save(): SaveData {
    return this.data;
  }
  private persist(): void {
    persist(this.store, this.data);
  }
  commit(next: SaveData): void {
    this.data = next;
    this.persist();
  }
  setLive(l: LiveMatch | null): void {
    this.data.live = l;
    this.persist();
  }
  finishRack(l: LiveMatch): void {
    const r = settleRack(this.data, l);
    this.commit(r.save);
    if (r.summary.outcome === 'win') sfx.chime();
    this.endMatch();
    this.showResults();
  }
  finishLesson(lessonId: string, success: boolean, message: string): void {
    const r = settleLesson(this.data, lessonId, success, `${Date.now().toString(36)}`);
    this.commit(r.save);
    if (success) {
      this.data.lastResult = { ...r.summary, detail: r.summary.eligible ? 'First clear pays once. Retries are always free.' : r.summary.detail };
      this.persist();
      this.endMatch();
      this.showResults();
      return;
    }
    // stay on the table: short sheet with Retry as the main action
    const ctl = this.ctl;
    if (!ctl) return;
    const l = LESSONS.find((x) => x.id === lessonId)!;
    const wrap = document.createElement('div');
    wrap.className = 'sheet-wrap hud';
    wrap.dataset.sheet = 'lesson';
    wrap.innerHTML = `<div class="card sheet" role="dialog" aria-modal="true" aria-label="Lesson result"><h2>Not yet</h2><p style="text-align:center;margin:0">${message}</p><p class="muted small" style="text-align:center">${l.hint}</p><button class="btn btn-primary" data-act="lesson-retry">Retry</button><button class="btn btn-secondary" data-act="practice-lesson">Practice this setup</button><button class="btn btn-ghost" data-act="nav:academy">Academy</button></div>`;
    ctl.root.appendChild(wrap);
    (wrap.querySelector('[data-act="lesson-retry"]') as HTMLElement).focus();
  }
  recordPractice(shots: number, pots: number): void {
    this.data.practice.shots += shots;
    this.data.practice.pots += pots;
    this.persist();
  }
  leaveMatch(): void {
    const academy = this.ctl?.mode === 'academy' || this.ctl?.mode === 'practice';
    this.endMatch();
    this.go(academy ? 'academy' : 'home');
  }
  openRules(): void {
    const host = this.ctl ? this.ctl.root : this.root;
    if (host.querySelector('[data-sheet="rules"]')) return;
    host.insertAdjacentHTML('beforeend', rulesSheet());
    (host.querySelector('[data-sheet="rules"] [data-act="close-sheet"]') as HTMLElement)?.focus({ preventScroll: true });
    const sh = host.querySelector('[data-sheet="rules"] .sheet');
    if (sh) sh.scrollTop = 0;
  }
  setSetting<K extends keyof SaveData['settings']>(k: K, v: SaveData['settings'][K]): void {
    this.data.settings[k] = v;
    this.persist();
    sfx.setVolumes(this.data.settings.sfx, this.data.settings.ambience);
    if (k === 'motion') this.applyMotion();
  }
  reducedMotion(): boolean {
    const m = this.data.settings.motion;
    if (m === 'reduced') return true;
    if (m === 'full') return false;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }
  private applyMotion(): void {
    document.documentElement.classList.toggle('reduced', this.reducedMotion());
  }

  // ---------------------------------------------------------------- navigation
  go(screen: Screen): void {
    this.screen = screen;
    if (screen !== 'settings') this.settingsUi = { exportText: null, msg: '' };
    this.render();
  }

  render(): void {
    if (this.screen === 'match') return;
    const s = this.data;
    let html = '';
    switch (this.screen) {
      case 'home':
        html = homeScreen(s, this.store.available);
        break;
      case 'career':
        html = careerScreen(s, this.careerSel);
        break;
      case 'academy':
        html = academyScreen(s);
        break;
      case 'club':
        html = clubScreen(s, this.clubUi);
        break;
      case 'settings':
        html = settingsScreen(s, { storageOk: this.store.available, commit: __BUILD_COMMIT__, target: __BUILD_TARGET__, exportText: this.settingsUi.exportText, msg: this.settingsUi.msg });
        break;
      case 'results':
        html = s.lastResult ? resultsScreen(s, s.lastResult) : homeScreen(s, this.store.available);
        break;
    }
    const scroll = this.root.querySelector('.screen')?.scrollTop ?? 0;
    const keepScroll = this.root.dataset.screen === this.screen;
    this.root.innerHTML = html + '<div class="toast app-toast" role="status" aria-live="polite"></div>';
    this.root.dataset.screen = this.screen;
    if (keepScroll) {
      const sc = this.root.querySelector('.screen');
      if (sc) sc.scrollTop = scroll;
    }
    this.updateRotateCard();
  }

  private showResults(): void {
    this.resultsAt = performance.now();
    this.go('results');
  }

  /** Home is portrait-only on handheld devices: show the rotate card when sideways. */
  private updateRotateCard(): void {
    const handheld = window.matchMedia?.('(pointer: coarse)').matches && Math.min(window.innerWidth, window.innerHeight) < 600;
    const landscape = window.innerWidth > window.innerHeight;
    this.root.classList.toggle('show-rotate', this.screen === 'home' && handheld && landscape);
  }

  toast(msg: string): void {
    const t = this.root.querySelector('.app-toast') as HTMLElement | null;
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show', 'good');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.classList.remove('show'), 2600);
  }

  // ---------------------------------------------------------------- matches
  startMatch(opts: StartOpts): void {
    this.endMatch();
    this.screen = 'match';
    this.root.innerHTML = '';
    this.root.dataset.screen = 'match';
    this.root.classList.remove('show-rotate');
    const el = document.createElement('div');
    el.className = 'match';
    this.root.appendChild(el);
    this.ctl = new MatchController(this, opts);
    this.ctl.mount(el);
    this.lastT = performance.now();
    cancelAnimationFrame(this.raf);
    const loop = (t: number) => {
      const ctl = this.ctl;
      if (!ctl) return;
      const dt = (t - this.lastT) / 1000;
      this.lastT = t;
      ctl.frame(dt);
      if (this.ctl !== ctl) return;
      ctl.slowTick(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private endMatch(): void {
    cancelAnimationFrame(this.raf);
    if (this.ctl) {
      this.ctl.destroy();
      this.ctl = null;
    }
  }

  private quickRival(): string {
    const r = rival(this.data.lastRival);
    return isVenueOpen(this.data, r.venue) ? r.id : 'mia';
  }

  /** Starting something new while a rack is saved concedes it (no award) after confirmation. */
  private withLiveCheck(then: () => void): void {
    const live = this.data.live;
    if (!live) return then();
    this.pendingConfirm = () => {
      live.core.result = { winner: 1, reason: 'conceded', selfInflicted: true, breakAndRun: false };
      const r = settleRack(this.data, live);
      this.commit(r.save);
      then();
    };
    this.root.insertAdjacentHTML('beforeend', confirmSheet(`You have a rack in progress against ${rival(live.rivalId).name}. Starting a new one concedes it with no award.`, 'Concede and start', 'confirm-yes'));
  }

  // ---------------------------------------------------------------- actions
  action(act: string, el?: HTMLElement): void {
    const [a, b, c] = act.split(':');
    const s = this.data;
    switch (a) {
      case 'noop':
        return;
      case 'nav':
        if (this.ctl) this.endMatch();
        if (b === 'club' && c === 'goals') this.clubUi = { tab: 'goals', sel: null };
        else if (b === 'club') this.clubUi = { tab: this.clubUi.tab, sel: null };
        this.go(b as Screen);
        return;
      case 'close-sheet': {
        const sh = el?.closest('.sheet-wrap');
        sh?.remove();
        this.pendingConfirm = null;
        this.ctl?.resumeFromOverlay();
        return;
      }
      case 'confirm-yes': {
        el?.closest('.sheet-wrap')?.remove();
        const f = this.pendingConfirm;
        this.pendingConfirm = null;
        f?.();
        return;
      }
      case 'resume':
        if (s.live) this.startMatch({ mode: s.live.mode, live: s.live });
        return;
      case 'quick':
        this.withLiveCheck(() => this.startMatch({ mode: 'quick', rivalId: this.quickRival() }));
        return;
      case 'quick-new':
        this.withLiveCheck(() => this.startMatch({ mode: 'quick', rivalId: this.quickRival() }));
        return;
      case 'career-play': {
        const rid = this.careerSel.rival;
        if (!isVenueOpen(s, rival(rid).venue)) return;
        this.data.lastRival = rid;
        this.withLiveCheck(() => this.startMatch({ mode: 'career', rivalId: rid, venueId: rival(rid).venue }));
        return;
      }
      case 'venue':
        if (!isVenueOpen(s, b)) return;
        this.careerSel.venue = b;
        if (rival(this.careerSel.rival).venue !== b) this.careerSel.rival = venue(b).rivals[0];
        this.render();
        return;
      case 'rival':
        this.careerSel.rival = b;
        this.data.lastRival = b;
        this.persist();
        this.render();
        return;
      case 'visit':
        this.careerSel = { venue: b, rival: venue(b).rivals[0] };
        this.go('career');
        return;
      case 'cup':
        this.root.insertAdjacentHTML('beforeend', cupSheet(s, b));
        return;
      case 'cup-start': {
        const cupDef = getCup(b);
        if (!cupDef || !isVenueOpen(s, cupDef.venue)) return;
        el?.closest('.sheet-wrap')?.remove();
        const go = () => {
          if (!this.data.cupRun || this.data.cupRun.cupId !== b) {
            const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
            this.data.cupRun = { cupId: b, wins: 0, losses: 0, rackNo: 0, matchId: `c${seed.toString(36)}`, seed };
            this.persist();
          }
          this.startMatch({ mode: 'cup', rivalId: cupDef.rival, venueId: cupDef.venue, cupId: b });
        };
        if (s.live && s.live.cupId === b) this.startMatch({ mode: 'cup', live: s.live });
        else this.withLiveCheck(go);
        return;
      }
      case 'lesson':
        this.withLiveCheck(() => this.startMatch({ mode: 'academy', lessonId: b }));
        return;
      case 'lesson-retry':
        el?.closest('.sheet-wrap')?.remove();
        this.ctl?.resetLesson();
        return;
      case 'practice':
        this.startMatch({ mode: 'practice' });
        return;
      case 'practice-lesson': {
        const lid = this.ctl?.lesson?.id ?? s.lastResult?.lessonId ?? undefined;
        this.startMatch({ mode: 'practice', lessonId: lid });
        return;
      }
      case 'next-lesson': {
        const cur = s.lastResult?.lessonId;
        const idx = LESSONS.findIndex((l) => l.id === cur);
        const next = LESSONS.slice(idx + 1).find((l) => isVenueOpen(s, l.venue) && !s.lessons[l.id]?.cleared) ?? LESSONS.slice(idx + 1).find((l) => isVenueOpen(s, l.venue));
        if (next) this.startMatch({ mode: 'academy', lessonId: next.id });
        else this.go('academy');
        return;
      }
      case 'again': {
        if (performance.now() - this.resultsAt < 700) return; // a held tap or key cannot start a rack
        const r = s.lastResult;
        if (r?.kind === 'lesson' && r.lessonId) return this.startMatch({ mode: 'academy', lessonId: r.lessonId });
        if (s.live) return this.startMatch({ mode: s.live.mode, live: s.live });
        if (r?.cup && !r.cup.over && s.cupRun) {
          const cd = getCup(s.cupRun.cupId)!;
          return this.startMatch({ mode: 'cup', rivalId: cd.rival, venueId: cd.venue, cupId: cd.id });
        }
        const rid = r?.rivalId && isVenueOpen(s, rival(r.rivalId).venue) ? r.rivalId : this.quickRival();
        const mode: Mode = r?.mode === 'career' ? 'career' : 'quick';
        this.startMatch({ mode, rivalId: rid, venueId: rival(rid).venue });
        return;
      }
      case 'pin':
        this.commit(pin(s, b === 'none' ? null : b));
        this.render();
        return;
      case 'apply-sign':
        this.commit(equip(s, 'wall-sign'));
        sfx.chime();
        this.render();
        this.toast('Wall Sign applied. It now hangs in your lounge.');
        return;
      case 'equip-earned': {
        const part = s.lastResult?.earned.find((e) => e.startsWith('brass'));
        if (part) this.commit(equip(s, part));
        this.clubUi = { tab: item(part ?? '')?.slot === 'ferrule' ? 'cues' : 'decor', sel: part ?? null };
        this.go('club');
        return;
      }
      case 'buy-equip': {
        const r = buy(s, b);
        if (r.ok) {
          this.commit(equip(r.save, b));
          sfx.chime();
          this.toast(`${item(b)?.name} equipped. You'll see it in your next rack.`);
        }
        this.render();
        return;
      }
      case 'tab':
        this.clubUi = { tab: b, sel: null };
        this.render();
        return;
      case 'sel':
        this.clubUi.sel = b;
        this.render();
        return;
      case 'buy': {
        const r = buy(s, b);
        if (r.ok) {
          this.commit(r.save);
          sfx.chime();
          this.toast(`Bought ${item(b)?.name}. Equip it to use it.`);
        } else this.toast(r.reason);
        this.render();
        return;
      }
      case 'equip':
        this.commit(equip(s, b));
        this.toast(`${item(b)?.name} ${item(b)?.slot === 'sign' ? 'applied' : 'equipped'}.`);
        this.render();
        return;
      case 'unequip':
        this.commit(unequip(s, b as never));
        this.render();
        return;
      case 'set': {
        const key = b as keyof SaveData['settings'];
        let v: unknown = c;
        if (c === 'true') v = true;
        if (c === 'false') v = false;
        this.setSetting(key, v as never);
        this.render();
        return;
      }
      case 'export':
        this.settingsUi = { exportText: exportSave(s), msg: '' };
        this.render();
        return;
      case 'import': {
        const box = this.root.querySelector('#savebox') as HTMLTextAreaElement | null;
        if (!box) {
          this.settingsUi = { exportText: '', msg: 'Paste a save code below, then press Import again.' };
          this.render();
          return;
        }
        const imp = importSave(box.value);
        if (imp) {
          imp.live = null;
          this.commit(imp);
          this.settingsUi = { exportText: null, msg: 'Save imported.' };
        } else this.settingsUi = { exportText: box.value, msg: 'That code could not be read.' };
        this.render();
        return;
      }
      case 'reset':
        this.pendingConfirm = () => {
          this.commit(newSave());
          this.careerSel = { venue: 'neighborhood', rival: 'mia' };
          this.go('home');
        };
        this.root.insertAdjacentHTML('beforeend', confirmSheet('Reset all progress? Coins, XP, items and records will be erased.', 'Reset', 'confirm-yes'));
        return;
      case 'rules':
        this.openRules();
        return;
    }
  }

  // ---------------------------------------------------------------- global events
  private bindGlobal(): void {
    this.root.addEventListener('click', (e) => {
      sfx.unlock();
      const t = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
      if (!t) return;
      const act = t.dataset.act!;
      // match HUD actions are handled by the controller unless they are app-level
      if (this.screen === 'match' && this.ctl && t.closest('.match') && !/^(nav|close-sheet|lesson-retry|practice-lesson|confirm-yes)/.test(act)) return;
      if (t.getAttribute('aria-disabled') === 'true') return;
      sfx.tap();
      this.action(act, t);
    });
    this.root.addEventListener('keydown', (e) => {
      const t = e.target as HTMLElement;
      if ((e.key === 'Enter' || e.key === ' ') && t.getAttribute('role') === 'button' && t.dataset.act) {
        e.preventDefault();
        this.action(t.dataset.act, t);
      }
    });
    this.root.addEventListener('input', (e) => {
      const t = e.target as HTMLInputElement;
      if (t.dataset.set) this.setSetting(t.dataset.set as 'sfx' | 'ambience', Number(t.value));
    });
    window.addEventListener('keydown', (e) => {
      if (this.screen !== 'match' || !this.ctl) {
        if (e.key === 'Escape') {
          const sh = this.root.querySelector('.sheet-wrap');
          if (sh) sh.remove();
          else if (this.screen !== 'home') this.go('home');
        }
        return;
      }
      const tag = (e.target as HTMLElement).tagName;
      if ((e.key === ' ' || e.key === 'Enter') && (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA')) return;
      if (this.ctl.root.querySelector('.sheet-wrap') && e.key !== 'Escape') return;
      if (this.ctl.onKey(e, true)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => {
      if (this.ctl) this.ctl.onKey(e, false);
    });
    const relayout = () => {
      const vv = window.visualViewport;
      const h = vv ? vv.height : window.innerHeight;
      document.documentElement.style.setProperty('--vh', `${h / 100}px`);
      this.updateRotateCard();
      if (this.ctl) {
        this.ctl.suspend(true);
        requestAnimationFrame(() => {
          if (!this.ctl) return;
          this.ctl.layout();
          this.ctl.suspend(document.hidden);
          this.lastT = performance.now();
        });
      }
    };
    window.addEventListener('resize', relayout);
    window.addEventListener('orientationchange', relayout);
    window.visualViewport?.addEventListener('resize', relayout);
    relayout();
    document.addEventListener('visibilitychange', () => {
      const hidden = document.hidden;
      sfx.suspend(hidden);
      if (this.ctl) {
        this.ctl.suspend(hidden);
        this.lastT = performance.now();
      }
      if (hidden) this.persist();
    });
    window.addEventListener('blur', () => this.ctl?.cancelGestures());
    window.addEventListener('pagehide', () => this.persist());
  }
}

export function debugApi(app: App) {
  return {
    app,
    save: () => clone(app.data),
    venues: VENUES.map((v) => v.id),
  };
}

export type { ResultSummary };
