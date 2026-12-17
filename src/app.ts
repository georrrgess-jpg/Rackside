import { makeStore, load, persist, Store, SaveData, LiveMatch, newSave, exportSave, importSave, Mode, ResultSummary } from './game/save';
import { settleRack, settleLesson, settleNight, buy, equip, unequip, pin, isVenueOpen, clone } from './game/economy';
import { rival, venue, VENUES, CUPS, LESSONS, ITEMS, item, cup as getCup, cupRival, night, encounterById } from './game/data';
import { MatchController, Host, StartOpts } from './game/controller';
import { homeScreen, careerScreen, academyScreen, clubScreen, settingsScreen, resultsScreen, rulesSheet, cupSheet, confirmSheet, ledgerSheet, defaultVenue, nowPlayingSheet, chestSheet, nightsScreen, nightSheet, encounterSheet, dailySheet, CareerUi, ClubUi, prewarmTrimArt, prewarmWeaves } from './ui/screens';
import { openReview, ReviewShot } from './ui/review';
import { enterScreen, leaveScreen, carryEnter, animateResults, screenDir, closeSheetAnimated, tabFade, softFocus, watchKeyboardFocus, revealSelectedChip, navOnPress, navPressSwallows } from './ui/fx';
import { Title } from './ui/title';
import { adoptNav } from './ui/glass';
import { levelOf } from './game/economy';
import { Coach, welcomeScreen } from './ui/onboarding';
import { SCREENS, ACTIONS, emit, type PluginHost } from './ui/plugins';
import type { CoachEvent, SandboxResult } from './game/controller';
import { tableLook, arenaLook } from './render/look';
import { prewarmCueArt } from './ui/cue';
import { CloudSave, type CloudState } from './game/cloud';
import { repair } from './game/save';
import { placeToast } from './ui/popups';
import { rackEquipped } from './features/studio';
import { recommendation } from './game/economy';
import { ensureDaily, claimQuest, openChest } from './game/daily';
import { sfx, audio, TRACKS as MUSIC, AUDIO_CREDITS } from './audio/engine';

declare const __BUILD_COMMIT__: string;
declare const __BUILD_TARGET__: string;

type Screen = 'home' | 'career' | 'academy' | 'club' | 'settings' | 'results' | 'match' | 'nights' | 'welcome' | (string & {});

/** local timestamp of the last save on this device, compared with the cloud copy's */
const SAVED_AT_KEY = 'rackside.savedAt';

export class App implements Host {
  store: Store;
  data: SaveData;
  loadStatus: string;
  /** the save kept in the player's private record on the published artifact (artifact build only) */
  cloud: CloudSave;
  cloudState: CloudState = 'off';
  root: HTMLElement;
  screen: Screen = 'home';
  ctl: MatchController | null = null;
  careerSel: CareerUi = { venue: 'neighborhood', rival: 'mia', allOpen: false };
  clubUi: ClubUi = { tab: 'cues', sel: null, filter: 'all' };
  settingsUi: { exportText: string | null; msg: string } = { exportText: null, msg: '' };
  private raf = 0;
  private lastT = 0;
  /** V22 idle match: the heartbeat timer while the frame loop sleeps, and what wakes it */
  private sleepTimer = 0;
  private loopFn: ((t: number) => void) | null = null;
  private inputAt = 0;
  private pointersDown = 0;
  private keysDown = new Set<string>();
  private wakeWired = false;
  private resultsAt = 0;
  private pendingConfirm: (() => void) | null = null;
  private toastTimer = 0;
  /** last player stroke for Shot Review (memory only) */
  lastShot: ReviewShot | null = null;
  /** audio files cached for offline play (hosted build) */
  offlineAudio = 0;
  /** free preview of one Night encounter: no stars, no rewards */
  nightPreview: { nightId: string; index: number } | null = null;
  coachMgr: Coach;
  private welcomeStep = 0;
  /** the once-a-day welcome-back line waits for the first tap (audio needs a gesture) */
  private pendingGreet = false;
  /** start-up title sequence (shown once per launch, above the already-rendered menu) */
  title: Title | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.store = makeStore();
    const r = load(this.store);
    this.data = r.save;
    this.loadStatus = r.status;
    this.lastJson = JSON.stringify(this.data);
    // the save's age as it was on disk: start-up bookkeeping (daily quests and the like) must not make an
    // older device's save look newer than the one in the cloud
    const bootAt = Number(this.store.read(SAVED_AT_KEY)) || 0;
    this.cloud = new CloudSave({
      json: () => JSON.stringify(this.data),
      isFresh: () => this.loadStatus === 'new' && this.data.xp === 0 && Object.keys(this.data.rivalWins).length === 0,
      localAt: () => bootAt,
      adopt: (json, at) => this.adoptCloud(json, at),
      onState: (st) => {
        this.cloudState = st;
        if (this.screen === 'settings') this.render();
      },
    });
    if (r.status !== 'ok' && r.status !== 'new') this.persist();
    this.resetCareerSel();
    this.coachMgr = new Coach(this);
    if (!this.data.onboarding.welcomed) this.screen = 'welcome';
    this.applyAudio();
    audio.setVoice(this.data.settings.voice);
    audio.onChange = () => {
      const st = this.root.querySelector('.audio-state');
      if (st) st.textContent = this.audioStatus();
      if (this.root.querySelector('[data-sheet="now-playing"]')) this.openNowPlaying();
    };
    this.bindGlobal();
    this.applyMotion();
    this.render();
    this.title = new Title(document.body, {
      reduced: this.reducedMotion(),
      name: this.data.onboarding.name,
      level: levelOf(this.data.xp),
      isNew: !this.data.onboarding.welcomed,
      onPlay: () => {
        // the Play tap is the gesture that lets audio start: the menu theme begins as the menu appears
        audio.unlock();
        if (this.pendingGreet && this.screen === 'home') {
          this.pendingGreet = false;
          if (this.data.settings.voice) setTimeout(() => audio.voice('daily'), 600);
        }
        this.title = null;
        // build the Club's cue artwork in idle time once the menu is up (never during the intro)
        setTimeout(() => {
          prewarmCueArt(ITEMS);
          prewarmTrimArt(ITEMS);
          prewarmWeaves(ITEMS);
          // V22 (item 7): screens with costly first-visit art (Workshop thumbnails, the Studio table) warm it too
          emit('menu-idle', { app: this });
        }, 1500);
      },
    });
    // runs during the intro, so a save from another device is in place before the menu is seen
    void this.cloud.start();
    if (r.status === 'recovered-backup' || r.status === 'reset-corrupt' || r.status === 'repaired') {
      this.toast(r.status === 'reset-corrupt' ? 'Your save could not be read, so a fresh one was started.' : r.status === 'repaired' ? 'Your save was updated for this version.' : 'Your save was restored from the last good backup.');
    }
  }

  /** Career opens on the newest open venue with its first unbeaten rival selected. */
  private resetCareerSel(venueId?: string, rivalId?: string): void {
    const v = venue(venueId ?? defaultVenue(this.data));
    const fresh = v.rivals.find((r) => !(this.data.rivalWins[r] ?? 0)) ?? v.rivals[0];
    this.careerSel = { venue: v.id, rival: rivalId && v.rivals.includes(rivalId) ? rivalId : fresh, allOpen: false };
  }

  // ---------------------------------------------------------------- host
  save(): SaveData {
    return this.data;
  }
  persist(): void {
    // one serialisation serves both the store and the change check (this runs on the strike frame)
    const json = JSON.stringify(this.data);
    persist(this.store, this.data, json);
    // only a real change counts as newer than the cloud copy (pagehide and visibility re-save unchanged data)
    if (json === this.lastJson) return;
    this.lastJson = json;
    this.store.write(SAVED_AT_KEY, String(Date.now()));
    this.cloud?.mark();
  }
  private lastJson = '';

  /** a newer save arrived from the cloud (another device, or browser storage was cleared) */
  private adoptCloud(json: string, at: number): boolean {
    let next: SaveData;
    try {
      next = repair(JSON.parse(json)).save;
    } catch {
      return false;
    }
    const fresh = this.loadStatus === 'new' && this.data.xp === 0;
    // a rack already under way on this device keeps its own progress (it is sent up instead)
    if (this.ctl && !fresh) return false;
    if (this.ctl) this.endMatch();
    this.data = next;
    this.loadStatus = 'ok';
    persist(this.store, this.data);
    this.lastJson = JSON.stringify(this.data);
    this.store.write(SAVED_AT_KEY, String(at));
    this.resetCareerSel();
    this.applyAudio();
    audio.setVoice(this.data.settings.voice);
    if (this.data.onboarding.welcomed && (this.screen === 'welcome' || this.screen === 'match')) this.screen = 'home';
    this.render();
    if (!this.title) this.toast('Progress restored from your saved game.');
    return true;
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
    if (!r.duplicate) emit('rack-settled', { summary: r.summary, live: l, app: this });
    this.endMatch();
    audio.setContext('results');
    audio.outcome(r.summary.trophy ? 'cup-title' : r.summary.earned.length ? 'unlock' : r.summary.outcome === 'win' ? 'win' : 'loss');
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
    wrap.innerHTML = `<div class="card sheet" role="dialog" aria-modal="true" aria-label="Lesson result"><h2>Not yet</h2><p style="text-align:center;margin:0">${message}</p><p class="muted small" style="text-align:center">${l.hint}</p><button class="btn btn-primary" data-act="lesson-retry">Retry</button><button class="btn btn-secondary" data-act="practice-lesson">Practice this setup</button>${this.lastShot ? `<button class="btn btn-ghost" data-act="review">Review last shot</button>` : ''}<button class="btn btn-ghost" data-act="nav:academy">Academy</button></div>`;
    ctl.root.appendChild(wrap);
    softFocus(wrap.querySelector('[data-act="lesson-retry"]') as HTMLElement | null);
  }
  /** Club Night: an encounter settled (cleared within its allowance, failed or skipped) */
  finishEncounter(success: boolean, message: string): void {
    const ctl = this.ctl;
    if (!ctl || !ctl.night) return;
    const n = ctl.night;
    const index = ctl.encounter;
    const preview = !!this.nightPreview;
    if (!preview) {
      const run = this.data.nightRun;
      if (run && run.nightId === n.id && run.index === index) {
        run.stars.push(success ? 1 : 0);
        run.index++;
        run.shots = 0;
        this.persist();
      }
    }
    audio.outcome(success ? 'unlock' : 'loss');
    ctl.root.querySelector('.sheet-wrap')?.remove();
    ctl.root.insertAdjacentHTML('beforeend', encounterSheet(this.data, { nightId: n.id, index, success, message, preview, review: !!this.lastShot }));
    softFocus(ctl.root.querySelector('[data-sheet="encounter"] .btn-primary') as HTMLElement | null);
  }
  recordShot(shot: ReviewShot): void {
    this.lastShot = shot;
  }
  private startNight(id: string, restart = false): void {
    const n = night(id);
    if (!n || this.data.xp < n.xp) return;
    this.nightPreview = null;
    let run = this.data.nightRun;
    if (!run || run.nightId !== id || restart) {
      run = { nightId: id, index: 0, stars: [], shots: 0, attempt: Date.now().toString(36) };
      this.data.nightRun = run;
      this.persist();
    }
    if (run.index >= 3) return this.settleNightRun();
    this.lastShot = null;
    this.startMatch({ mode: 'night', nightId: id, encounter: run.index });
  }
  private settleNightRun(): void {
    const run = this.data.nightRun;
    if (!run) return this.go('nights');
    const r = settleNight(this.data, run.nightId, run.stars, run.attempt);
    this.commit(r.save);
    this.endMatch();
    audio.setContext('results');
    if (r.summary.earned.length) audio.outcome('unlock');
    this.showResults();
  }
  private audioStatus(): string {
    const st = this.data.settings;
    if (st.muted) return 'Muted. Your levels are kept for when you turn sound back on.';
    switch (audio.state) {
      case 'off':
        return 'Sound starts with your first tap or key press.';
      case 'blocked':
        return 'This browser is holding sound back. Tap anywhere to enable audio.';
      case 'suspended':
        return 'Paused while the game is in the background.';
    }
    const np = audio.nowPlaying;
    const off = this.offlineAudio ? ' · Music saved for offline play.' : '';
    return (np ? `Playing: ${np.title}` : 'Sound on.') + off;
  }
  private openNowPlaying(): void {
    audio.unlock();
    const html = nowPlayingSheet(this.data, { tracks: MUSIC, now: audio.nowPlaying?.id ?? null, previewing: audio.previewing, state: this.audioStatus(), credits: AUDIO_CREDITS });
    const old = this.root.querySelector('[data-sheet="now-playing"]');
    if (old) old.outerHTML = html;
    else this.root.insertAdjacentHTML('beforeend', html);
  }
  private openReview(): void {
    const shot = this.lastShot;
    if (!shot) return this.toast('No shot to review yet.');
    // never during a live competitive turn: racks are settled before Results offers this
    if (this.ctl && this.ctl.live && !this.ctl.live.core.result) return this.toast('Review is available once the rack is over.');
    const host = this.ctl ? this.ctl.root : this.root;
    if (host.querySelector('[data-sheet="review"]')) return;
    const scroll = this.root.querySelector('.screen')?.scrollTop ?? 0;
    this.ctl?.suspend(true);
    openReview(host, shot, tableLook(this.data), this.reducedMotion(), () => {
      this.ctl?.suspend(document.hidden);
      this.lastT = performance.now();
      const sc = this.root.querySelector('.screen');
      if (sc) sc.scrollTop = scroll;
    });
  }
  recordPractice(shots: number, pots: number): void {
    this.data.practice.shots += shots;
    this.data.practice.pots += pots;
    this.persist();
  }
  finishTutorialStep(success: boolean): void {
    this.coachMgr.stepDone(success);
  }
  coach(ev: CoachEvent): void {
    this.coachMgr.onEvent(ev);
  }
  leaveTutorial(): void {
    this.endMatch();
    this.go('home');
  }
  /** the feature that owns the running sandbox match (Turning Point, Workshop) */
  sandboxOwner: { onResult(r: SandboxResult): void; onExit(): void } | null = null;
  finishSandbox(r: SandboxResult): void {
    this.sandboxOwner?.onResult(r);
  }
  leaveMatch(): void {
    if (this.ctl?.mode === 'tutorial') return this.coachMgr.skip();
    if (this.ctl?.mode === 'sandbox') {
      const own = this.sandboxOwner;
      this.endMatch();
      if (own) own.onExit();
      else this.go('home');
      return;
    }
    const academy = this.ctl?.mode === 'academy' || this.ctl?.mode === 'practice';
    const nightMode = this.ctl?.mode === 'night';
    const tourMode = this.ctl?.mode === 'tour' && !!SCREENS.tour;
    this.endMatch();
    this.nightPreview = null;
    this.go(nightMode ? 'nights' : academy ? 'academy' : tourMode ? 'tour' : 'home');
  }
  openRules(): void {
    const host = this.ctl ? this.ctl.root : this.root;
    if (host.querySelector('[data-sheet="rules"]')) return;
    host.insertAdjacentHTML('beforeend', rulesSheet());
    softFocus(host.querySelector('[data-sheet="rules"] [data-act="close-sheet"]') as HTMLElement | null);
    const sh = host.querySelector('[data-sheet="rules"] .sheet');
    if (sh) sh.scrollTop = 0;
  }
  setSetting<K extends keyof SaveData['settings']>(k: K, v: SaveData['settings'][K]): void {
    this.data.settings[k] = v;
    this.persist();
    if (k === 'sfx' || k === 'music' || k === 'ambience' || k === 'muted' || k === 'mixAudio') this.applyAudio();
    if (k === 'motion') this.applyMotion();
    if (k === 'clarity' && this.ctl) {
      // a live rack keeps its rack-start cloth, rails and balls (Collection Studio snapshot)
      const eq = rackEquipped(this.data, this.ctl.live);
      const look = tableLook(this.data, { felt: eq.felt ?? undefined, trim: eq.trim ?? undefined, balls: eq.balls ?? undefined });
      // V23: a Ranked rack keeps its Arena cloth
      this.ctl.scene.setLook(this.ctl.mode === 'ranked' ? arenaLook(look) : look);
    }
    if (k === 'voice') audio.setVoice(!!v);
  }
  private applyAudio(): void {
    const st = this.data.settings;
    audio.setMix(st.mixAudio);
    audio.setLevels({ music: st.music, sfx: st.sfx, ambience: st.ambience, muted: st.muted });
  }
  /** route music by screen; same track continues across menu pages */
  private musicFor(): void {
    const sc = this.screen;
    if (sc === 'match') {
      const c = this.ctl;
      if (!c) return;
      if (c.mode === 'cup') audio.setContext('cup');
      else if (c.mode === 'ranked') audio.setContext('ranked');
      else if (c.mode === 'academy' || c.mode === 'practice' || c.mode === 'night' || c.mode === 'tutorial' || c.mode === 'sandbox') audio.setContext('academy');
      else audio.setContext({ venue: c.live?.venueId ?? 'neighborhood' });
    } else if (sc === 'results') audio.setContext('results');
    else if (sc === 'academy' || sc === 'nights') audio.setContext('academy');
    else if (SCREENS[sc]?.music) audio.setContext(SCREENS[sc].music!);
    else audio.setContext('menu');
  }
  reducedMotion(): boolean {
    const m = this.data.settings.motion;
    if (m === 'reduced') return true;
    if (m === 'full') return false;
    return (this.motionMql ??= window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null)?.matches ?? false;
  }
  /** one MediaQueryList for the OS reduced-motion flag: the match loop asks several times per frame */
  private motionMql: MediaQueryList | null = null;
  private applyMotion(): void {
    document.documentElement.classList.toggle('reduced', this.reducedMotion());
  }

  // ---------------------------------------------------------------- navigation
  go(screen: Screen): void {
    // Settings opens from many screens: its Back returns to the one the gear was tapped on
    if (screen === 'settings' && this.screen !== 'settings' && this.screen !== 'match' && this.screen !== 'welcome') this.settingsFrom = this.screen;
    this.screen = screen;
    if (screen !== 'settings') this.settingsUi = { exportText: null, msg: '' };
    this.render();
  }

  render(): void {
    this.musicFor();
    if (this.screen === 'match') return;
    // V22: any other screen replaces the table, so a match still running here would loop on a detached canvas
    // (seen after Home taps that start a match, when a screen was opened without the nav action that ends it)
    if (this.ctl) this.endMatch();
    const s = this.data;
    let html = '';
    switch (this.screen) {
      case 'home':
        if (s.onboarding.tutorial !== 'pending') {
          const day = s.daily.day;
          ensureDaily(s, Date.now());
          if (s.daily.day !== day) this.persist();
          const tag = `dg:${s.daily.day}`;
          if (!s.onboarding.tips.includes(tag)) {
            const returning = s.onboarding.tips.some((t) => t.startsWith('dg:'));
            s.onboarding.tips = [...s.onboarding.tips.filter((t) => !t.startsWith('dg:')), tag];
            this.persist();
            if (returning) this.pendingGreet = true;
          }
        }
        html = homeScreen(s, this.store.available || this.cloudState === 'synced' || this.cloudState === 'saving');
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
        html = settingsScreen(s, { storageOk: this.store.available, cloud: this.cloudState, commit: __BUILD_COMMIT__, target: __BUILD_TARGET__, exportText: this.settingsUi.exportText, msg: this.settingsUi.msg, audio: this.audioStatus() });
        break;
      case 'results':
        html = s.lastResult ? resultsScreen(s, s.lastResult, !!this.lastShot) : homeScreen(s, this.store.available || this.cloudState === 'synced' || this.cloudState === 'saving');
        break;
      case 'nights':
        html = nightsScreen(s);
        break;
      case 'welcome':
        html = welcomeScreen(s, this.welcomeStep);
        break;
      default: {
        const plug = SCREENS[this.screen];
        html = plug ? plug.render(this as unknown as PluginHost) : homeScreen(s, this.store.available || this.cloudState === 'synced' || this.cloudState === 'saving');
      }
    }
    const cur = this.root.querySelector('.screen:not(.leaving)') as HTMLElement | null;
    const scroll = cur?.scrollTop ?? 0;
    const prev = this.root.dataset.screen ?? '';
    const keepScroll = prev === this.screen;
    const reduced = this.reducedMotion();
    // remember where the player was on the screen they are leaving
    if (prev && prev !== 'match' && prev !== this.screen) this.scrollMem[prev] = scroll;
    // fast navigation: drop any screen still dissolving out, so layers never stack (a same-screen re-render
    // mid-swap keeps it: the swap carries on)
    if (!keepScroll) this.root.querySelectorAll('.screen.leaving').forEach((e) => e.remove());
    // the outgoing screen stays attached while it fades (no detach and re-insert: that re-laid out and repainted
    // the whole old screen and reset its scroll to the top mid-fade)
    const old = !keepScroll && !reduced && prev && prev !== 'match' ? cur : null;
    // ONE bottom nav lives across renders: it is carried from screen to screen, so the lens glides, the icons
    // never re-mount, and its glass is not rebuilt (see adoptNav)
    const liveNav = (cur?.querySelector(':scope > .bottom-nav[data-lg]') as HTMLElement | null) ?? (this.navEl?.dataset.lg ? this.navEl : null);
    for (const ch of [...this.root.children]) if (ch !== old && !(keepScroll && ch.classList.contains('leaving'))) ch.remove();
    const tpl = document.createElement('template');
    tpl.innerHTML = html + '<div class="toast app-toast" role="status" aria-live="polite"></div>';
    const next = tpl.content.querySelector('.screen') as HTMLElement | null;
    const fresh = next?.querySelector(':scope > .bottom-nav') as HTMLElement | null;
    // moving the nav would drop keyboard focus from a tab: hand it back once the nav is in place
    const navFocus = liveNav?.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
    if (fresh && liveNav && adoptNav(liveNav, fresh)) fresh.replaceWith(liveNav);
    this.navEl = (next?.querySelector(':scope > .bottom-nav') as HTMLElement | null) ?? this.navEl;
    this.root.appendChild(tpl.content);
    this.root.dataset.screen = this.screen;
    if (navFocus?.isConnected && document.activeElement !== navFocus) navFocus.focus({ preventScroll: true });
    if (keepScroll) {
      if (next) next.scrollTop = scroll;
      if (!reduced) carryEnter(cur, next);
    } else {
      const dir = screenDir(prev, this.screen);
      // a simple back stack for Escape/back: drill-ins push, backs and tab switches unwind
      if (dir === 'fwd' && prev && prev !== 'match') this.backStack.push(prev);
      else if (dir === 'back' || dir === 'left' || dir === 'right') {
        const i = this.backStack.lastIndexOf(this.screen);
        this.backStack = i >= 0 ? this.backStack.slice(0, i) : [];
      }
      if (this.backStack.length > 12) this.backStack = this.backStack.slice(-12);
      if (old) {
        old.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
        leaveScreen(old, dir);
      }
      // coming back (tab switch, back, or out of a match/Results) restores the old position before the first
      // frame (no visible jump); drill-ins start at the top
      const restore = this.screen !== 'welcome' && dir !== 'fwd' && dir !== 'rise' && !(this.screen === 'results' && (prev === 'match' || !prev));
      const mem = this.scrollMem[this.screen];
      if (restore && mem && next) next.scrollTop = mem;
      enterScreen(this.root, reduced, dir);
    }
    this.updateRotateCard();
    revealSelectedChip(this.root);
    SCREENS[this.screen]?.after?.(this as unknown as PluginHost);
    emit('screen-render', { screen: this.screen, app: this });
  }

  /** per-screen scroll memory: restored on back, tab return and after a match */
  private scrollMem: Record<string, number> = {};
  /** the one bottom nav element, carried across renders (it waits detached while a screen without a nav shows) */
  private navEl: HTMLElement | null = null;
  /** a nav tab that already navigated on touch-down: the click ending the same press is swallowed */
  private navPress: { act: string; t: number } | null = null;
  private settingsFrom: Screen = 'home';
  private backStack: string[] = [];
  private rememberScroll(): void {
    const cur = this.root.dataset.screen;
    const sc = this.root.querySelector('.screen:not(.leaving)') as HTMLElement | null;
    if (cur && cur !== 'match' && sc) this.scrollMem[cur] = sc.scrollTop;
  }

  showResults(): void {
    this.resultsAt = performance.now();
    this.go('results');
    animateResults(this.root, this.reducedMotion());
  }

  /** Menus work in landscape too (a centred column), so the old rotate card is never shown. */
  private updateRotateCard(): void {
    this.root.classList.remove('show-rotate');
  }

  toast(msg: string): void {
    const t = this.root.querySelector('.app-toast') as HTMLElement | null;
    if (!t) return;
    t.textContent = msg;
    placeToast(this.root, t);
    t.classList.add('show', 'good');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.classList.remove('show'), 2600);
  }

  // ---------------------------------------------------------------- matches
  startMatch(opts: StartOpts): void {
    this.rememberScroll();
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
    emit('match-start', { mode: opts.mode, live: this.ctl.live, app: this });
    this.musicFor();
    this.lastT = performance.now();
    cancelAnimationFrame(this.raf);
    this.wireWake();
    const loop = (t: number) => {
      this.raf = 0;
      const ctl = this.ctl;
      if (!ctl) return;
      const dt = Math.max(0, (t - this.lastT) / 1000);
      this.lastT = t;
      ctl.frame(dt);
      if (this.ctl !== ctl) return;
      ctl.slowTick(dt);
      // V22: a table at rest with no input stops the frame loop (no frames, no canvas uploads); any input restarts
      // it in the same task, so the first frame after a touch is no later than with the loop running
      if (this.canSleep(ctl, t)) this.sleepLoop(ctl);
      else this.raf = requestAnimationFrame(loop);
    };
    this.loopFn = loop;
    this.raf = requestAnimationFrame(loop);
  }

  /** the table is still, nothing is held down, and the last input was a second ago */
  private canSleep(ctl: MatchController, now: number): boolean {
    return !document.hidden && now - this.inputAt > 1000 && this.pointersDown === 0 && this.keysDown.size === 0 && ctl.restful();
  }
  /** while asleep, a 10 Hz heartbeat runs the frame (shot clock, anything not started by input) and wakes the loop when the scene moves */
  private sleepLoop(ctl: MatchController): void {
    const beat = (): void => {
      this.sleepTimer = 0;
      if (this.ctl !== ctl) return;
      const now = performance.now();
      const dt = Math.max(0, (now - this.lastT) / 1000);
      this.lastT = now;
      ctl.frame(dt);
      if (this.ctl !== ctl) return;
      ctl.slowTick(dt);
      if (this.canSleep(ctl, now)) this.sleepTimer = window.setTimeout(beat, 100);
      else if (this.loopFn && !this.raf) this.raf = requestAnimationFrame(this.loopFn);
    };
    this.sleepTimer = window.setTimeout(beat, 100);
  }
  private wake(): void {
    if (!this.sleepTimer) return;
    clearTimeout(this.sleepTimer);
    this.sleepTimer = 0;
    if (this.ctl && this.loopFn && !this.raf) this.raf = requestAnimationFrame(this.loopFn);
  }
  /** input anywhere marks the time and wakes a sleeping match loop (capture phase: before the table's own handlers) */
  private wireWake(): void {
    if (this.wakeWired || typeof window === 'undefined') return;
    this.wakeWired = true;
    const mark = (): void => {
      this.inputAt = performance.now();
      this.wake();
    };
    const opt = { capture: true, passive: true };
    window.addEventListener('pointerdown', () => {
      this.pointersDown++;
      mark();
    }, opt);
    const up = (): void => {
      this.pointersDown = Math.max(0, this.pointersDown - 1);
      mark();
    };
    window.addEventListener('pointerup', up, opt);
    window.addEventListener('pointercancel', up, opt);
    for (const ev of ['pointermove', 'wheel', 'touchstart', 'touchmove', 'resize']) window.addEventListener(ev, mark, opt);
    window.addEventListener('keydown', (e) => {
      this.keysDown.add(e.code || e.key);
      mark();
    }, opt);
    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code || e.key);
      mark();
    }, opt);
    window.addEventListener('blur', () => {
      this.pointersDown = 0;
      this.keysDown.clear();
      mark();
    });
    document.addEventListener('visibilitychange', mark);
  }

  private endMatch(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    clearTimeout(this.sleepTimer);
    this.sleepTimer = 0;
    if (this.ctl) emit('match-end', { app: this });
    if (this.ctl) {
      this.ctl.destroy();
      this.ctl = null;
    }
  }

  /** keep an open Today sheet in step with a claim made from it */
  private refreshDailySheet(): void {
    const sh = this.root.querySelector('[data-sheet="daily"] .daily');
    if (!sh) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = dailySheet(this.data);
    const fresh = tmp.querySelector('.daily');
    if (fresh) sh.replaceWith(fresh);
  }

  private quickRival(): string {
    const r = rival(this.data.lastRival);
    return isVenueOpen(this.data, r.venue) ? r.id : 'mia';
  }

  /** Starting something new while a rack is saved concedes it (no award) after confirmation. */
  withLiveCheck(then: () => void): void {
    const live = this.data.live;
    if (!live) return then();
    // a Ranked rack nobody has shot in yet is simply set aside: no loss, and the pairing is kept
    if (live.mode === 'ranked' && live.core.shotNo === 0) {
      this.data.live = null;
      this.persist();
      return then();
    }
    this.pendingConfirm = () => {
      live.core.result = { winner: 1, reason: 'conceded', selfInflicted: true, breakAndRun: false };
      const r = settleRack(this.data, live);
      this.commit(r.save);
      then();
    };
    this.root.insertAdjacentHTML('beforeend', confirmSheet(live.mode === 'ranked' ? `You have a Ranked rack in progress against ${rival(live.rivalId).name}. Starting something else concedes it as a rated loss.` : `You have a rack in progress against ${rival(live.rivalId).name}. Starting a new one concedes it with no award.`, 'Concede and start', 'confirm-yes'));
  }

  // ---------------------------------------------------------------- actions
  action(act: string, el?: HTMLElement): void {
    const [a, b, c] = act.split(':');
    const s = this.data;
    const plugAct = ACTIONS[a];
    if (plugAct) {
      plugAct(this as unknown as PluginHost, act.split(':').slice(1), el);
      return;
    }
    switch (a) {
      case 'noop':
        return;
      case 'title-go':
        this.title?.play();
        return;
      case 'review':
        this.openReview();
        return;
      case 'welcome-go':
        audio.unlock();
        this.welcomeStep = 1;
        this.render();
        if (s.settings.voice) setTimeout(() => audio.voice('welcome'), 120);
        return;
      case 'welcome-name': {
        const inp = this.root.querySelector('#wl-name') as HTMLInputElement | null;
        if (inp) inp.value = b;
        return;
      }
      case 'welcome-start': {
        const inp = this.root.querySelector('#wl-name') as HTMLInputElement | null;
        s.onboarding.name = (inp?.value ?? '').replace(/[<>&"']/g, '').trim().slice(0, 14);
        s.onboarding.welcomed = true;
        this.persist();
        audio.stopVoice();
        this.coachMgr.startTutorial(0);
        return;
      }
      case 'tutorial-skip':
        audio.stopVoice();
        this.root.querySelector('.sheet-wrap')?.remove();
        this.coachMgr.skip();
        return;
      case 'tutorial-replay':
        this.coachMgr.startTutorial(0);
        return;
      case 'coach-dismiss':
        this.coachMgr.clear();
        return;
      case 'tutorial-rack':
        audio.stopVoice();
        this.data.lastRival = 'mia';
        this.withLiveCheck(() => this.startMatch({ mode: 'quick', rivalId: 'mia' }));
        return;
      case 'tutorial-home':
        audio.stopVoice();
        this.endMatch();
        this.go('home');
        return;
      case 'daily-claim': {
        const r = claimQuest(this.data, Number(b), Date.now());
        if (!r.ok) return this.toast(r.reason);
        this.persist();
        audio.outcome(r.item ? 'cup-title' : 'unlock');
        this.render();
        this.refreshDailySheet();
        this.toast(r.item ? `+${r.coins} coins · Seven-day streak! Hot Streak cue unlocked` : `+${r.coins} coins · +${r.xp} XP`);
        return;
      }
      case 'daily-chest': {
        const r = openChest(this.data, Date.now());
        if (!r.ok) return this.toast(r.reason);
        this.persist();
        audio.outcome('cup-title');
        this.render();
        this.root.querySelector('[data-sheet="daily"]')?.remove();
        this.root.insertAdjacentHTML('beforeend', chestSheet(r.coins, r.xp, this.data.daily.streak));
        softFocus(this.root.querySelector('[data-sheet="chest"] .btn-primary') as HTMLElement | null);
        return;
      }
      case 'daily-sheet':
        // V10 Home: the Today strip opens the full quest list as a sheet
        this.root.querySelector('.sheet-wrap')?.remove();
        this.root.insertAdjacentHTML('beforeend', dailySheet(s));
        return;
      case 'sound-toggle': {
        audio.unlock();
        // if the browser is holding audio back, the first tap enables it instead of muting
        if (!s.settings.muted && audio.state !== 'running') {
          this.toast('Sound on. If you still hear nothing, check the volume and the silent switch.');
          return;
        }
        this.setSetting('muted', !s.settings.muted);
        this.render();
        this.toast(s.settings.muted ? 'Sound muted' : 'Sound on');
        return;
      }
      case 'now-playing':
        this.openNowPlaying();
        return;
      case 'preview':
        audio.startPreview(b);
        this.openNowPlaying();
        return;
      case 'preview-stop':
        audio.stopPreview();
        this.openNowPlaying();
        return;
      case 'now-playing-close':
        audio.stopPreview();
        this.root.querySelector('[data-sheet="now-playing"]')?.remove();
        return;
      case 'night':
      case 'night-go':
        this.root.querySelector('.sheet-wrap')?.remove();
        this.withLiveCheck(() => this.startNight(b));
        return;
      case 'night-restart':
        this.root.querySelector('.sheet-wrap')?.remove();
        this.withLiveCheck(() => this.startNight(b, true));
        return;
      case 'night-sheet':
        if (this.ctl) {
          this.endMatch();
          this.nightPreview = null;
          this.go('nights');
        }
        this.root.querySelector('.sheet-wrap')?.remove();
        this.root.insertAdjacentHTML('beforeend', nightSheet(s, b));
        softFocus(this.root.querySelector('[data-sheet="night"] .btn-primary') as HTMLElement | null);
        return;
      case 'night-preview': {
        const enc = encounterById(b);
        if (!enc || s.xp < enc.night.xp) return;
        this.root.querySelector('.sheet-wrap')?.remove();
        this.withLiveCheck(() => {
          this.nightPreview = { nightId: enc.night.id, index: enc.index };
          this.lastShot = null;
          this.startMatch({ mode: 'night', nightId: enc.night.id, encounter: enc.index });
          this.nightPreview = { nightId: enc.night.id, index: enc.index };
        });
        return;
      }
      case 'night-next': {
        const run = s.nightRun;
        if (this.nightPreview || !run) return this.leaveMatch();
        if (run.index >= 3) return this.settleNightRun();
        this.lastShot = null;
        this.startMatch({ mode: 'night', nightId: run.nightId, encounter: run.index });
        return;
      }
      case 'night-leave':
        this.leaveMatch();
        return;
      case 'back':
        this.go(this.screen === 'settings' ? this.settingsFrom : this.backStack[this.backStack.length - 1] ?? 'home');
        return;
      case 'nav':
        if (this.ctl) this.endMatch();
        if (b === 'club' && c === 'goals') this.clubUi = { tab: 'goals', sel: null, filter: 'all' };
        else if (b === 'club') this.clubUi = { ...this.clubUi, sel: null };
        if (b === 'career' && !isVenueOpen(s, this.careerSel.venue)) this.resetCareerSel();
        this.go(b as Screen);
        return;
      case 'continue': {
        const rec = recommendation(s);
        const rid = rec && rec.act.startsWith('career-rival:') ? rec.act.split(':')[1] : this.quickRival();
        this.data.lastRival = rid;
        this.withLiveCheck(() => this.startMatch({ mode: 'career', rivalId: rid, venueId: rival(rid).venue }));
        return;
      }
      case 'visit-next':
        this.resetCareerSel();
        this.careerSel.allOpen = true;
        this.go('career');
        return;
      case 'career-rival': {
        const r = rival(b);
        if (!isVenueOpen(s, r.venue)) {
          this.toast(`${r.name} plays at ${venue(r.venue).name}, which opens at ${venue(r.venue).xp.toLocaleString()} XP.`);
          return;
        }
        this.root.querySelector('.sheet-wrap')?.remove();
        this.resetCareerSel(r.venue, r.id);
        this.go('career');
        return;
      }
      case 'ledger':
        this.root.querySelector('.sheet-wrap')?.remove();
        if (!isVenueOpen(s, b)) {
          this.toast(`${venue(b).name} opens at ${venue(b).xp.toLocaleString()} XP.`);
          return;
        }
        this.root.insertAdjacentHTML('beforeend', ledgerSheet(s, b));
        return;
      case 'filter':
        this.clubUi.filter = b;
        this.render();
        tabFade(this.root, this.reducedMotion());
        return;
      case 'close-sheet': {
        const sh = el?.closest('.sheet-wrap') as HTMLElement | null;
        if (sh) closeSheetAnimated(sh, this.reducedMotion());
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
      case 'play-rival': {
        // Home's Up next: start the named Career rival in one tap (falls back to Career when the venue is shut)
        const r = rival(b);
        if (!isVenueOpen(s, r.venue)) return this.action(`career-rival:${b}`);
        this.data.lastRival = r.id;
        this.resetCareerSel(r.venue, r.id);
        this.withLiveCheck(() => this.startMatch({ mode: 'career', rivalId: r.id, venueId: r.venue }));
        return;
      }
      case 'career-play': {
        const rid = this.careerSel.rival;
        if (!isVenueOpen(s, rival(rid).venue)) return;
        this.data.lastRival = rid;
        this.withLiveCheck(() => this.startMatch({ mode: 'career', rivalId: rid, venueId: rival(rid).venue }));
        return;
      }
      case 'venue':
        if (!isVenueOpen(s, b)) return;
        this.resetCareerSel(b);
        this.render();
        tabFade(this.root, this.reducedMotion());
        return;
      case 'rival':
        this.careerSel.rival = b;
        this.data.lastRival = b;
        this.persist();
        this.render();
        return;
      case 'visit':
        this.resetCareerSel(b);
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
            this.data.cupRun = { cupId: b, stage: 0, wins: 0, losses: 0, rackNo: 0, matchId: `c${seed.toString(36)}`, seed };
            this.persist();
          }
          this.startMatch({ mode: 'cup', rivalId: cupRival(cupDef, this.data.cupRun!.stage), venueId: cupDef.venue, cupId: b });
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
        if (r?.kind === 'night' && r.night) return this.startNight(r.night.id, true);
        if (s.live) return this.startMatch({ mode: s.live.mode, live: s.live });
        if (r?.cup && !r.cup.over && s.cupRun) {
          const cd = getCup(s.cupRun.cupId)!;
          return this.startMatch({ mode: 'cup', rivalId: cupRival(cd, s.cupRun.stage), venueId: cd.venue, cupId: cd.id });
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
        const part = b && s.owned.includes(b) ? b : s.lastResult?.earned[0];
        if (part) {
          this.commit(equip(s, part));
          this.toast(`${item(part)?.name} equipped. You will see it in your next rack.`);
        }
        this.clubUi = { tab: item(part ?? '')?.slot === 'cue' || item(part ?? '')?.slot === 'ferrule' ? 'cues' : 'decor', sel: part ?? null, filter: 'all' };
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
        this.clubUi = { tab: b, sel: null, filter: 'all' };
        this.render();
        const sc = this.root.querySelector('.screen');
        if (sc) sc.scrollTop = 0;
        tabFade(this.root, this.reducedMotion());
        return;
      case 'sel':
        this.clubUi.sel = b;
        this.render();
        // bring the selected item's card (with its single action) into view
        (this.root.querySelector('.item-hero') as HTMLElement | null)?.scrollIntoView({ block: 'nearest', behavior: this.reducedMotion() ? 'auto' : 'smooth' });
        return;
      case 'buy': {
        const r = buy(s, b);
        if (r.ok) {
          // one tap: a bought item is put straight to use (the old two-step buy-then-equip confused players)
          this.commit(equip(r.save, b));
          sfx.chime();
          this.toast(`${item(b)?.name} bought and ${item(b)?.slot === 'sign' ? 'applied' : 'equipped'}.`);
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
          this.pendingConfirm = () => {
            imp.live = null;
            this.commit(imp);
            this.resetCareerSel();
            this.settingsUi = { exportText: null, msg: 'Save imported.' };
            this.render();
          };
          this.root.insertAdjacentHTML('beforeend', confirmSheet(`Replace this device's progress with the imported save (${imp.coins} coins, ${imp.xp} XP)?`, 'Import', 'confirm-yes'));
          return;
        } else this.settingsUi = { exportText: box.value, msg: 'That code could not be read.' };
        this.render();
        return;
      }
      case 'reset':
        this.pendingConfirm = () => {
          this.commit(newSave());
          this.resetCareerSel();
          this.go('home');
        };
        this.root.insertAdjacentHTML('beforeend', confirmSheet('Reset all progress? Coins, XP, items and records will be erased.', 'Reset', 'confirm-yes', `<button class="btn btn-ghost" data-act="export-close">Export a backup first</button>`));
        return;
      case 'export-close':
        el?.closest('.sheet-wrap')?.remove();
        this.pendingConfirm = null;
        this.settingsUi = { exportText: exportSave(s), msg: 'Backup code below. Copy it before resetting.' };
        this.render();
        return;
      case 'rules':
        this.openRules();
        return;
    }
  }

  // ---------------------------------------------------------------- global events
  private bindGlobal(): void {
    watchKeyboardFocus();
    // bottom-nav tabs answer on touch-down: the lens is already moving (glass.ts) and the screen swaps in the
    // same frame, instead of waiting for the finger to lift; the click that ends the press is then swallowed
    this.root.addEventListener('pointerdown', (e) => {
      this.navPress = null;
      if (!e.isPrimary) return;
      const t = (e.target as HTMLElement).closest('.bottom-nav .nav-btn[data-act]') as HTMLElement | null;
      if (!t || !navOnPress(t.dataset.act!, t.classList.contains('on'), this.screen, e.button) || t.getAttribute('aria-disabled') === 'true') return;
      const act = t.dataset.act!;
      this.navPress = { act, t: performance.now() };
      sfx.unlock();
      audio.ui('select');
      this.action(act, t);
    });
    this.root.addEventListener('click', (e) => {
      sfx.unlock();
      const t = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
      if (!t) return;
      const act = t.dataset.act!;
      if (t.closest('.bottom-nav') && navPressSwallows(this.navPress, act, performance.now())) {
        this.navPress = null;
        return;
      }
      // match HUD actions are handled by the controller unless they are app-level
      if (this.screen === 'match' && this.ctl && t.closest('.match') && !/^(nav|close-sheet|lesson-retry|practice-lesson|confirm-yes|night-|review|tutorial-|coach-|rk-|tp-|ws-|bl-|vs-)/.test(act)) return;
      if (t.getAttribute('aria-disabled') === 'true') return;
      audio.ui(/^(close-sheet|now-playing-close|night-leave)/.test(act) || t.getAttribute('aria-label') === 'Back' ? 'back' : act.startsWith('set:') ? 'toggle' : t.classList.contains('btn-primary') ? 'confirm' : 'select');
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
      if (t.dataset.set) {
        this.setSetting(t.dataset.set as 'sfx' | 'ambience' | 'music', Number(t.value));
        const out = t.parentElement?.querySelector('output');
        if (out) out.textContent = `${Math.round(Number(t.value) * 100)}%`;
        t.setAttribute('aria-valuetext', `${Math.round(Number(t.value) * 100)} percent`);
      }
    });
    // audio may only start from a user gesture: any press or key unlocks it
    const gesture = () => {
      audio.unlock();
      if (this.pendingGreet && this.screen === 'home') {
        this.pendingGreet = false;
        if (this.data.settings.voice) setTimeout(() => audio.voice('daily'), 150);
      }
    };
    window.addEventListener('pointerdown', gesture, { capture: true, passive: true });
    // iOS only counts some events as user activation for audio: listen to all of them
    window.addEventListener('touchend', gesture, { capture: true, passive: true });
    window.addEventListener('click', gesture, { capture: true });
    window.addEventListener('keydown', gesture, { capture: true });
    window.addEventListener('keydown', (e) => {
      if (this.screen !== 'match' || !this.ctl) {
        if (e.key === 'Escape') {
          const sh = this.root.querySelector('.sheet-wrap');
          if (sh?.getAttribute('data-sheet') === 'now-playing') audio.stopPreview();
          if (sh) closeSheetAnimated(sh as HTMLElement, this.reducedMotion());
          else if (this.screen !== 'home') this.go(this.backStack.pop() ?? 'home');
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
      // never larger than the layout viewport: a host frame that grows to fit the page must not feed back into our height
      const vv = window.visualViewport;
      const h = Math.min(window.innerHeight, vv ? vv.height : window.innerHeight, document.documentElement.clientHeight || window.innerHeight);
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
      if (hidden) {
        this.persist();
        void this.cloud.flush();
      }
    });
    window.addEventListener('blur', () => this.ctl?.cancelGestures());
    window.addEventListener('pagehide', () => {
      this.persist();
      void this.cloud.flush();
    });
  }
}

export function debugApi(app: App) {
  return {
    app,
    audio,
    save: () => clone(app.data),
    venues: VENUES.map((v) => v.id),
    cups: CUPS.map((c) => c.id),
    items: ITEMS.map((i) => ({ id: i.id, slot: i.slot })),
  };
}

export type { ResultSummary };
