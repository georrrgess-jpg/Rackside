import { profile as rankedProfile, rankedClock, rankedGuide, RANKED_CLOCK, RANKED_CLOCK_WARN } from './ranked';
import { PHY, POCKETS, HEAD_STRING, groupOf, FOOT_SPOT, ENGINE_VERSION } from '../core/table';
import { emit } from '../ui/plugins';
import { Ball, Sim, SimEvent, Strike, newSim, step, cloneBalls, applyStrike, strikeVecFor, rack, canPlace, nearestFree } from '../core/physics';
import { legalTargets, onEight, ShotCall, Judgement } from '../core/rules';
import { MatchCore, newRack, beginShot, resolveShot, abortPending, finishPending, placeCueBall, timeoutFoul } from '../core/match';
import { think, thinkSync, Decision, AiProfile } from '../core/ai';
import { guideGeometry, suggestPocket, castRail, nearestPocket, GuideGeom } from '../core/geometry';
import type { Zone as LZone } from './data';
import { mixSeed } from '../core/rng';
import { Scene, CueLook, DrawState, Zone } from '../render/scene';
import { comboLabel } from '../render/fx-v23';
import { isCustomId, customLook } from './cuestudio';
import { rival, lesson as getLesson, item, tipColor, ferruleColor, cup as getCup, cupRival, lessonTarget, lessonSteps, lessonOn8, night as getNight, encounterLesson, tour as getTour, Lesson, Night } from './data';
import { lessonBalls, judgeLesson } from './lessons';
import { TUTORIAL } from './tutorial';
import type { SaveData, LiveMatch, GuideMode, Mode } from './save';
import { sfx } from '../audio/engine';
import { art } from '../art';
import { tableLook, arenaLook } from '../render/look';
import { rkClock, rkTurn } from '../features/ranked-arena';
import { paintClock, CLOCK_FACE, stamp, rackLead, flyBall } from '../features/hud-polish';
import { rackEquipped } from '../features/studio';
import { icon } from '../ui/icons';
import { powerStep, powerColor, powerMilestone, pullIntent, spinLabel, spinStrength, traySlots } from '../ui/hud-math';
import { esc } from '../ui/screens';

const { R, W, H } = PHY;

export interface Host {
  save(): SaveData;
  setLive(l: LiveMatch | null): void;
  finishRack(l: LiveMatch): void;
  finishLesson(lessonId: string, success: boolean, message: string): void;
  /** Club Night encounter settled: success within the shot allowance or not */
  finishEncounter(success: boolean, message: string): void;
  /** last player stroke, kept in memory for Shot Review (never persisted, never replayed into play) */
  recordShot(shot: { pre: Ball[]; strike: Strike; mode: Mode; lessonId: string | null; step: number }): void;
  /** tutorial step settled */
  finishTutorialStep?(success: boolean, message: string): void;
  /** sandbox stroke settled (Turning Point, Table Workshop): the host decides what happens next */
  finishSandbox?(r: SandboxResult): void;
  /** coach hooks: the onboarding layer listens, gameplay never waits on it */
  coach?(ev: CoachEvent): void;
  recordPractice(shots: number, pots: number): void;
  leaveMatch(): void;
  openRules(): void;
  setSetting<K extends keyof SaveData['settings']>(k: K, v: SaveData['settings'][K]): void;
  reducedMotion(): boolean;
}

export type CoachEvent = { t: 'turn'; bih: boolean; brk?: boolean; on8: boolean; shots: number } | { t: 'aimed' } | { t: 'shot' } | { t: 'group' } | { t: 'spin' };

/** a settled player shot in a rack, for features that learn from the player's own decisions */
export interface TurnShot {
  matchId: string;
  mode: Mode;
  shotNo: number;
  engine: number;
  pre: Ball[];
  post: Ball[];
  strike: Strike;
  call: ShotCall;
  guide: GuideMode;
  /** rules state before the shot */
  rules: { open: boolean; groups: [string | null, string | null]; bih: string; isBreak: boolean; onEight: boolean };
  judgement: Judgement;
  events: SimEvent[];
}

/** one settled sandbox stroke */
export interface SandboxResult {
  success: boolean;
  /** the objective continues with another shot */
  next: boolean;
  message: string;
  step: number;
  pre: Ball[];
  post: Ball[];
  strike: Strike;
  events: SimEvent[];
  /** called pocket for the 8 (-1 when none) */
  call: number;
}
/** a self-contained table to play: positions, an objective (or 'free'), titles */
export interface SandboxOpts {
  lesson: Lesson;
  title: string;
  subtitle: string;
  /** label of the leave button in the pause sheet */
  leaveLabel?: string;
  /** extra HUD toggles: [action, label][] (actions route to the app) */
  toggles?: [string, string][];
  /** zones kept on the cloth for the whole drill (Leave Lines: outer and inner) */
  zones?: { x: number; y: number; r: number; color: string }[];
  /** ms between the settled stroke and finishSandbox (default 450) */
  delay?: number;
}

export interface StartOpts {
  sandbox?: SandboxOpts;
  /** tutorial step (mode 'tutorial') */
  step?: number;
  mode: Mode;
  rivalId?: string;
  venueId?: string;
  cupId?: string | null;
  live?: LiveMatch;
  lessonId?: string;
  seed?: number;
  nightId?: string;
  encounter?: number;
  /** District Tour stop (mode 'tour') */
  tour?: { tourId: string; stop: number };
  /** local, unsettled rack (modes 'versus' and 'breaklab'): never touches s.live, never settles */
  local?: LocalOpts;
}

/** one settled Break Lab break, read straight from the real judge */
export interface BreakShot {
  pre: Ball[];
  post: Ball[];
  events: SimEvent[];
  judgement: Judgement;
  strike: Strike;
  /** cue ball position at contact */
  cue: { x: number; y: number };
}

/**
 * Local rack hooks (V8 Local Versus and Break Lab). The feature owns persistence and the end of the
 * rack: the controller never calls host.setLive or host.finishRack for a local rack.
 */
export interface LocalOpts {
  kind: 'versus' | 'breaklab' | 'afterhours';
  /** the rack to play (a fresh newRack or a restored session) */
  live: LiveMatch;
  /** side names (versus) */
  names?: [string, string];
  title?: string;
  subtitle?: string;
  leaveLabel?: string;
  /** shared guide (versus): overrides the settings guide while this rack runs */
  guide?(): GuideMode;
  setGuide?(g: GuideMode): void;
  /** extra HUD toggles: [action, label][] */
  toggles?: [string, string][];
  /** series score text for the scoreboard */
  score?(): string;
  /** ball in hand: restrict the cue ball to an allowed circle (Break Lab presets) */
  zone?: { x: number; y: number; r: number };
  /** Break Lab: inputs to restore on start (one-tap Retry keeps the last setup) */
  prefill?: { x: number; y: number; ang: number; pow: number; a: number; b: number };
  /** persist the rack state (instead of s.live) */
  save(live: LiveMatch): void;
  /** versus: a turn is ready to aim (the feature shows the handoff and holds input) */
  onTurn?(side: 0 | 1): void;
  /** versus: the rack has a result */
  finish?(live: LiveMatch): void;
  /** Break Lab: the break settled */
  onBreak?(r: BreakShot): void;
  /** afterhours: the opponent's calibrated profile (the rack runs like any AI rack, unsettled) */
  ai?: AiProfile;
  /** afterhours: the player's settled stroke (pre balls, strike, call, rules, events, post) */
  onShot?(s: TurnShot): void;
  onLeave?(): void;
}

type Phase = 'aim' | 'stroke' | 'roll' | 'pace' | 'ai' | 'ai-move' | 'done' | 'lesson-end';

const FOUL_TEXT: Record<string, string> = {
  scratch: 'the cue ball dropped',
  'no-contact': 'the cue ball hit nothing',
  'wrong-first': 'the wrong ball was hit first',
  'no-rail': 'no ball reached a cushion after contact',
  clock: 'the shot clock ran out',
  'illegal-break': 'fewer than four balls reached a cushion',
};

const GUIDE_ORDER: GuideMode[] = ['full', 'short', 'pro'];
/** what each guide strength draws, for the toast when the Guide key changes (3, 2 or 1 bars) */
const GUIDE_NOTE: Record<GuideMode, string> = { full: 'long lines and bounces', short: 'shorter lines', pro: 'aim line only' };

/** a stroke in flight: presentation timeline around the unchanged strike (see MatchController.newStroke) */
interface StrokeAnim {
  t: number;
  dur: number;
  strike: Strike;
  call: ShotCall;
  ai: boolean;
  pull: number;
  from: number;
  prac: number;
  back: number;
  hold: number;
}

/**
 * Auto quality's resolution ceiling for this session. When shots keep rendering below ~50 fps (a phone
 * whose GPU cannot fill the canvas at 2x), it steps down a notch between shots, never below 1.5x.
 */
let autoDprCap = 2;
const AUTO_DPR_FLOOR = 1.5;

export class MatchController {
  host: Host;
  mode: Mode;
  root!: HTMLElement;
  scene!: Scene;
  live: LiveMatch | null = null;
  core: MatchCore | null = null;
  lesson: Lesson | null = null;
  balls: Ball[] = [];
  phase: Phase = 'aim';
  // aim state
  ang = 0;
  aimMoved = false;
  spinA = 0;
  spinB = 0;
  power = 0.55;
  pocket8 = -1;
  pocket8Manual = false;
  bankOn = false;
  bankPocket = -1;
  bankManual = false;
  safety = false;
  // simulation
  sim: Sim | null = null;
  acc = 0;
  evIdx = 0;
  prevX = new Float64Array(16);
  prevY = new Float64Array(16);
  ix = new Float64Array(16);
  iy = new Float64Array(16);
  /**
   * A stroke in flight (V10 presentation timeline; physics untouched): optional AI practice stroke `prac`,
   * an eased backswing `back` from the displayed pull `from` to `pull`, a short `hold`, then the forward
   * stroke `dur` (the V9 duration) that accelerates into the ball. Contact fires at prac + back + hold + dur.
   */
  private stroke: StrokeAnim | null = null;
  /** the pull shown when the pull strip was released: the forward stroke starts there (never jerks back) */
  private releasePull = -1;
  private pace: { t: number; dur: number; next: () => void } | null = null;
  private ai: { gen: Generator<void, Decision>; token: number; t: number; min: number; decision: Decision | null; skip: boolean } | null = null;
  private aiMove: { t: number; dur: number; from: number; to: number; place: { x: number; y: number } | null; decision: Decision } | null = null;
  private aiToken = 0;
  private drag: { kind: 'aim' | 'cue' | 'power' | 'spin' | 'wheel'; id: number; x0: number; y0: number; last: number; cancel?: boolean; fine?: boolean; t0?: number; moved?: number; lx?: number; ly?: number; lt?: number; spd?: number } | null = null;
  private fineTimer = 0;
  private fineDelay = 0;
  private fineDir = 0;
  ff = false;
  private clock = -1;
  /** V24: the length of the running shot clock (its ring drains from here) */
  private clockTotal = 0;
  /** V24: a fresh rack's "Rack 'em… Break!" lead-in waits for the intro card and the first warm frame */
  private leadPending = false;
  private leadShown = false;
  /** V24: potted balls still flying to their tray (their slot stays empty until they land) */
  private flying = new Set<number>();
  private time = 0;
  private suspended = false;
  private lastShotPre: Ball[] | null = null;
  private practiceShots = 0;
  private practicePots = 0;
  private lessonAttempt = 0;
  night: Night | null = null;
  sandbox: SandboxOpts | null = null;
  tutorialStep = 0;
  private playerShots = 0;
  private aimedSent = false;
  encounter = 0;
  /** strokes used in this Night encounter (allowance = encounter.shots) */
  nightShots = 0;
  private reviewPre: Ball[] | null = null;
  private praisePre: Ball[] | null = null;
  private clutch = false;
  /** current time scale while balls roll (slow motion near pockets on big shots) */
  private slow = 1;
  private lastStrike: Strike | null = null;
  /** resting spot of the white after a settled sandbox stroke (drawn as a ghost ring) and the stroke counter that voids a stale result */
  private leaveMark: { x: number; y: number } | null = null;
  private sbxGen = 0;
  private evPots = 0;
  lessonStep = 0;
  /** requested ball-in-hand spot when it had to be snapped elsewhere */
  private bihWant: { x: number; y: number } | null = null;
  private announceTimer = 0;
  private announcing = false;
  private guideCache: { key: string; g: GuideGeom } | null = null;
  private els: Record<string, HTMLElement> = {};
  private paused = false;
  /** a concede tapped while a shot was in play: applied the moment the table settles */
  private pendingConcede = false;
  private frameTimes: number[] = [];
  private longFrames = 0;
  private statsT = 0;
  rackOverAt = 0;
  /** V8 local rack (Local Versus, Break Lab) */
  local: LocalOpts | null = null;
  /** input ignored until this time (a handoff's Continue gesture never aims or shoots) */
  private inputAfter = 0;

  constructor(host: Host, opts: StartOpts) {
    this.host = host;
    this.mode = opts.mode;
    if (opts.mode === 'academy') {
      this.lesson = getLesson(opts.lessonId!) ?? null;
      this.balls = lessonBalls(this.lesson!);
    } else if (opts.mode === 'sandbox' && opts.sandbox) {
      this.sandbox = opts.sandbox;
      this.lesson = opts.sandbox.lesson;
      this.balls = lessonBalls(this.lesson);
    } else if (opts.mode === 'tutorial') {
      this.tutorialStep = opts.step ?? 0;
      this.lesson = TUTORIAL[this.tutorialStep];
      this.balls = lessonBalls(this.lesson);
    } else if (opts.mode === 'night') {
      this.night = getNight(opts.nightId!)!;
      this.encounter = opts.encounter ?? 0;
      this.lesson = encounterLesson(this.night, this.encounter);
      this.balls = lessonBalls(this.lesson);
    } else if (opts.mode === 'practice') {
      const pl = opts.lessonId ? getLesson(opts.lessonId) : undefined;
      if (pl) this.balls = lessonBalls(pl);
      else {
        this.balls = rack(opts.seed ?? (Date.now() & 0xffffff));
        this.balls[0].x = HEAD_STRING - 40;
      }
    } else if (opts.local) {
      // local rack: the feature supplies (and persists) the rack; s.live is never read or written
      this.local = opts.local;
      this.live = opts.local.live;
      this.core = this.live.core;
      this.balls = this.core.balls;
    } else if (opts.live) {
      this.live = opts.live;
      this.core = opts.live.core;
      this.balls = this.core.balls;
    } else {
      const s = host.save();
      const seed = opts.seed ?? ((Date.now() ^ (Math.random() * 1e9)) >>> 0);
      const cupRun = opts.mode === 'cup' && s.cupRun ? s.cupRun : null;
      // Ranked: the committed pairing fixes the rack id, seed and breaker, so re-entry replays nothing new
      const rp = opts.mode === 'ranked' ? s.ranked.pending : null;
      const rprof = rp ? rankedProfile(rp.profileId) : undefined;
      const id = cupRun ? cupRun.matchId : rp ? rp.matchId : `r${seed.toString(36)}`;
      const rackNo = cupRun ? cupRun.rackNo : 0;
      const breaker = cupRun ? ((cupRun.rackNo % 2) as 0 | 1) : rp ? rp.breaker : s.nextBreaker;
      // a cup rack id is unique per rack number, so re-entry never reuses a rack
      this.core = newRack(id, cupRun ? cupRun.seed : rp ? rp.seed : seed, rackNo, breaker);
      if (rp && rprof) opts = { ...opts, rivalId: rprof.rival, venueId: opts.venueId ?? rival(rprof.rival).venue };
      const cupDefStart = opts.cupId ? getCup(opts.cupId) : null;
      const stageRival = cupDefStart && cupRun ? cupRival(cupDefStart, cupRun.stage) : null;
      this.live = {
        mode: opts.mode,
        rivalId: stageRival ?? opts.rivalId ?? s.lastRival,
        venueId: opts.venueId ?? rival(opts.rivalId ?? s.lastRival).venue,
        cupId: opts.cupId ?? null,
        pinAtStart: s.pin,
        core: this.core,
        startedAt: Date.now(),
        ...(rp && rprof ? { ranked: { matchId: rp.matchId, profileId: rp.profileId, oppRating: rp.oppRating } } : {}),
        ...(opts.mode === 'tour' && opts.tour ? { tour: { tourId: opts.tour.tourId, stop: opts.tour.stop } } : {}),
      };
      this.balls = this.core.balls;
      host.setLive(this.live);
    }
  }

  get isRack(): boolean {
    return !!this.core;
  }
  get rivalName(): string {
    if (this.local?.names) return this.local.names[1];
    if (this.versus) return 'Player 2';
    return this.live ? rival(this.live.rivalId).name : '';
  }
  /** Local Versus: both sides are human, the AI never runs */
  private get versus(): boolean {
    return this.local?.kind === 'versus';
  }
  private isHuman(side: number): boolean {
    return side === 0 || this.versus;
  }
  /** display name of a side ('You' / rival, or the two local player names) */
  private nameOf(side: number): string {
    if (this.versus) return this.local!.names?.[side] ?? `Player ${side + 1}`;
    return side === 0 ? 'You' : this.rivalName;
  }
  /** persist the rack: s.live for ordinary racks, the feature's own store for local racks */
  private saveLive(): void {
    if (this.local) {
      if (this.live) this.local.save(this.live);
    } else this.host.setLive(this.live);
  }
  private settings() {
    return this.host.save().settings;
  }
  private guideMode(): GuideMode {
    if (this.mode === 'tutorial') return 'full';
    if (this.local?.guide) return this.local.guide();
    let g = this.settings().guide;
    const c = this.live?.cupId ? getCup(this.live.cupId) : null;
    if (c && GUIDE_ORDER.indexOf(g) < GUIDE_ORDER.indexOf(c.guideMax)) g = c.guideMax;
    const lm = this.lesson?.guideMax;
    if (lm && GUIDE_ORDER.indexOf(g) < GUIDE_ORDER.indexOf(lm)) g = lm;
    const tm = this.live?.tour ? getTour(this.live.tour.tourId)?.guideMax : undefined;
    if (tm && GUIDE_ORDER.indexOf(g) < GUIDE_ORDER.indexOf(tm)) g = tm;
    // V23 Ranked: the guide is capped at Short (the saved setting is left as it is)
    if (this.mode === 'ranked') g = rankedGuide(g);
    return g;
  }

  // ---------------------------------------------------------------- mount
  mount(root: HTMLElement): void {
    this.root = root;
    const s = this.host.save();
    root.innerHTML = this.hudHtml();
    root.style.background = `url('${art('match_backdrop')}') center/cover no-repeat, #0b1616`;
    const q = (sel: string) => root.querySelector(sel) as HTMLElement;
    this.els = {
      canvas: q('.match-canvas'),
      slot: q('.table-slot'),
      status: q('.status-chip'),
      strip: q('.strip'),
      fill: q('.strip .fill'),
      handle: q('.strip .handle'),
      pval: q('.pval'),
      spin: q('.spin'),
      dot: q('.spin .dot'),
      me: q('.sb-side.me'),
      them: q('.sb-side.them'),
      myBalls: q('.mini-balls.mine'),
      theirBalls: q('.mini-balls.theirs'),
      clock: q('.clock'),
      ff: q('.ff'),
      toast: q('.toast'),
      stats: q('.stats-overlay'),
      cupscore: q('.cupscore'),
    };
    this.scene = new Scene(this.els.canvas as HTMLCanvasElement);
    this.scene.setBackground(q('.table-canvas') as HTMLCanvasElement);
    // a resumed rack keeps the cloth and rails it started with (rack-start snapshot, see features/studio)
    const eq0 = rackEquipped(s, this.live);
    const look0 = tableLook(s, { felt: eq0.felt ?? undefined, trim: eq0.trim ?? undefined, balls: eq0.balls ?? undefined });
    // V23: every Ranked rack is played on the Arena cloth (features/ranked-arena lights the arena around it)
    this.scene.setLook(this.mode === 'ranked' ? arenaLook(look0) : look0);
    this.bind();
    this.layout();
    this.start();
  }

  private hudHtml(): string {
    const s = this.host.save();
    const hand = s.settings.hand;
    const rv = this.live ? rival(this.live.rivalId) : null;
    const isNight = this.mode === 'night';
    const isTut = this.mode === 'tutorial';
    const isSandbox = this.mode === 'sandbox';
    const isLesson = this.mode === 'academy' || isNight || isTut || isSandbox;
    const isPractice = this.mode === 'practice';
    const shootBtn = s.settings.input === 'shoot' ? `<button class="btn btn-primary shoot" data-act="shoot">Shoot</button>` : '';
    const top = isLesson || isPractice
      ? `<div class="scoreboard" style="grid-template-columns:1fr"><div class="sb-side me active" style="justify-content:center"><div class="sb-info" style="align-items:center"><div class="nm">${isSandbox ? esc(this.sandbox!.title) : isTut ? 'Lesson with Velvet' : isNight ? this.night!.name : isLesson ? 'Academy' : 'Practice'}</div><div class="muted small">${isSandbox ? esc(this.sandbox!.subtitle) : isTut ? `Step ${this.tutorialStep + 1} of ${TUTORIAL.length} · ${this.lesson!.skill}` : isNight ? `Club Night · encounter ${this.encounter + 1} of 3` : isLesson ? this.lesson!.name : 'Free table · no awards'}</div></div></div></div>`
      : `<div class="scoreboard">
          <div class="sb-side me"><div class="avatar" style="background-image:url('${art('avatar_player')}')"></div><div class="sb-info"><div class="nm${(s.onboarding.name || '').length > 7 ? ' long' : ''}" title="${esc(s.onboarding.name || 'You')}" data-ellipsis-ok>${esc(s.onboarding.name || 'You')}</div><div class="mini-balls mine"></div></div></div>
          <div class="sb-mid"><span class="turn-badge">Your turn</span><span class="cupscore tnum"></span><span class="clock tnum"></span></div>
          <div class="sb-side r them"><div class="avatar" style="background-image:url('${art(rv!.portrait)}')"></div><div class="sb-info"><div class="nm" title="${esc(rv!.name)}">${rv!.name} <small>AI</small></div><div class="mini-balls theirs"></div></div></div>
        </div>`;
    const lessonCard = isTut
      ? `<div class="card lesson-card hud coach-slot" aria-live="polite"></div>`
      : isLesson
      ? `<div class="card lesson-card hud"><div class="lesson-row" style="grid-template-columns:44px 1fr"><div class="badge" style="width:44px;height:44px"><b>${lessonTarget(this.lesson!) >= 0 ? lessonTarget(this.lesson!) : '•'}</b></div><div><div class="kicker">${isNight ? `Encounter ${this.encounter + 1} · <span class="night-shots">${this.shotsLabel()}</span>` : `${this.lesson!.skill}${this.lesson!.precision === 'precise' ? ' · precise' : ''}`}</div><div class="lc-text">${this.lesson!.text}</div></div></div></div>`
      : '';
    const toggles = this.local?.kind === 'breaklab'
      ? `<button class="tg" data-act="guide">Guide</button>${(this.local.toggles ?? []).map(([a, l]) => `<button class="tg" data-act="${a}">${esc(l)}</button>`).join('')}`
      : isPractice
      ? `<button class="tg" data-act="guide">Guide</button><button class="tg" data-act="rerack">Re-rack</button><button class="tg" data-act="undo">Undo shot</button><button class="tg" data-act="review">Review</button>`
      : isSandbox
        ? `<button class="tg" data-act="guide">Guide</button><button class="tg" data-act="retry">Retry</button>${(this.sandbox!.toggles ?? []).map(([a, l]) => `<button class="tg" data-act="${a}">${esc(l)}</button>`).join('')}`
        : isTut
        ? `<button class="tg" data-act="tutorial-skip">Skip tutorial</button>`
        : isNight
        ? `<button class="tg" data-act="guide">Guide</button><button class="tg" data-act="skip-encounter">Skip</button>`
        : isLesson
        ? `<button class="tg" data-act="guide">Guide</button><button class="tg" data-act="hint">Hint</button><button class="tg" data-act="retry">Retry</button>`
        : `<button class="tg" data-act="safety" aria-pressed="false">${icon('hud-safety')}<span>Safety</span></button><button class="tg" data-act="bank" aria-pressed="false">${icon('hud-bank')}<span>Bank</span></button><button class="tg" data-act="guide">${icon('hud-guide')}<span>Guide</span></button>`;
    return `
      <canvas class="table-canvas" aria-hidden="true"></canvas>
      <canvas class="match-canvas" aria-label="Pool table. Drag on the table to aim."></canvas>
      <header class="mt-top hud">
        <button class="icon-btn" data-act="pause" aria-label="Pause">${icon('hud-pause')}</button>
        ${this.local ? this.localTop() : top}
        <button class="icon-btn" data-act="rules" aria-label="Rules">${icon('hud-info')}</button>
      </header>
      ${lessonCard}
      <div class="mt-status hud"><div class="status-chip">Your turn</div></div>
      <div class="table-slot"></div>
      <aside class="side hud">
        <div class="power" aria-label="Power">
          <span class="plabel">Power</span>
          <div class="strip" role="slider" aria-label="Power strip: pull down and release to shoot" aria-valuemin="0" aria-valuemax="100" tabindex="0"><div class="fill"></div><div class="echo"></div><div class="ticks"></div><div class="handle"><i></i><b class="hp tnum"></b></div></div>
          <span class="pval tnum"></span>
        </div>
        <div class="spin" role="group" aria-label="Spin: drag to set where the cue hits; double tap to reset"><div class="cb"><i class="zone"></i><i class="hl"></i><div class="dot"></div></div><span class="slbl">Spin</span></div>
      </aside>
      <div class="ctrl hud">
        <div class="ctrl-row">
          <button class="fine" data-fine="-1" aria-label="Fine aim left">${icon('hud-left')}</button>
          <div class="aimwheel" role="slider" aria-label="Fine aim wheel: drag sideways to rotate the cue a little" tabindex="0"><div class="aw-ridges"></div><span class="aw-label">Fine aim</span></div>
          <button class="fine" data-fine="1" aria-label="Fine aim right">${icon('hud-right')}</button>
        </div>
        <div class="toggles">${toggles}</div>
        ${shootBtn}
      </div>
      <i class="ff-fx" aria-hidden="true"><b></b><b></b><b></b><b></b><u></u></i>
      <button class="ff hud" aria-label="Hold to speed up" aria-pressed="false">${icon('hud-ff')}<span>Hold to speed up</span><em aria-hidden="true">3&times;</em></button>
      <div class="toast" role="status" aria-live="polite"></div>
      <div class="stats-overlay" style="display:${s.settings.showStats ? 'block' : 'none'}"></div>
    `.replace('<div class="ctrl hud">', `<div class="ctrl hud ${hand}">`);
  }

  /** scoreboard for a local rack: a titled single card (Break Lab) or two named players (Local Versus) */
  private localTop(): string {
    const l = this.local!;
    if (l.kind === 'breaklab') return `<div class="scoreboard" style="grid-template-columns:1fr"><div class="sb-side me active" style="justify-content:center"><div class="sb-info" style="align-items:center"><div class="nm">${esc(l.title ?? 'Break Lab')}</div><div class="muted small" title="${esc(l.subtitle ?? 'Practice · no awards')}" data-ellipsis-ok>${esc(l.subtitle ?? 'Practice · no awards')}</div></div></div></div>`;
    const side = (i: 0 | 1) => `<div class="sb-side ${i ? 'r them' : 'me'}"><div class="avatar vs-av${l.kind === 'afterhours' ? ' pic' : ''}" aria-hidden="true"${l.kind === 'afterhours' ? ` style="background-image:url('${art(i ? 'coach_velvet' : 'avatar_player')}');background-size:cover;background-position:center 15%"` : ''}>${l.kind === 'afterhours' ? '' : `P${i + 1}`}</div><div class="sb-info"><div class="nm">${esc(this.nameOf(i))}</div><div class="mini-balls ${i ? 'theirs' : 'mine'}"></div></div></div>`;
    return `<div class="scoreboard vs-board">${side(0)}<div class="sb-mid"><span class="turn-badge"></span><span class="cupscore tnum"></span><span class="clock tnum"></span></div>${side(1)}</div>`;
  }

  layout(): void {
    if (!this.root) return;
    this.stripLenCache = 0;
    const r = this.root.getBoundingClientRect();
    const portrait = r.height >= r.width;
    const hand = this.settings().hand;
    this.root.classList.toggle('portrait', portrait);
    this.root.classList.toggle('landscape', !portrait);
    this.root.classList.toggle('left', hand === 'left');
    this.root.classList.add('v5', 'hp');
    // the status line lives under the scoreboard in portrait and in the controls column in landscape
    const st = this.root.querySelector('.mt-status') as HTMLElement | null;
    const ctrlEl = this.root.querySelector('.ctrl') as HTMLElement | null;
    const slotEl = this.els.slot;
    if (st && ctrlEl) {
      if (!portrait && st.parentElement !== ctrlEl) ctrlEl.insertBefore(st, ctrlEl.firstChild);
      else if (portrait && st.parentElement !== this.root) this.root.insertBefore(st, slotEl);
    }
    const slot = this.els.slot.getBoundingClientRect();
    this.watchSlot(slot);
    const q = this.settings().quality;
    // Auto renders at up to 2x: on 3x phones a full-resolution canvas redrawn on every aim move is what made
    // dragging the cue stutter (2.25x the pixels for little visible gain). High keeps the device's full 3x.
    const dprMax = q === 'low' ? 1.25 : q === 'high' ? 3 : autoDprCap;
    const dpr = Math.min(window.devicePixelRatio || 1, dprMax);
    this.scene.layout(r.width, r.height, { x: slot.left - r.left, y: slot.top - r.top, w: slot.width, h: slot.height }, portrait, dpr);
    // any held aim or power gesture is cancelled by a layout change; nothing fires
    this.cancelGestures('Layout changed. Shot cancelled.');
    this.guideCache = null;
    this.updateHud();
  }

  // ---------------------------------------------------------------- flow
  private start(): void {
    if (this.core) {
      if (this.core.pending) {
        // reloaded mid-roll: finish the committed stroke silently, exactly once
        const j = finishPending(this.core);
        // finishPending replays from a copy of the pre-shot table: draw the settled balls, not the stale array
        this.balls = this.core.balls;
        this.saveLive();
        if (j) this.feedback(j, true);
      }
      if (this.core.result) {
        this.endRack();
        return;
      }
      this.beginTurn();
    } else {
      this.beginTurn();
    }
  }

  private beginTurn(): void {
    this.sim = null;
    this.stroke = null;
    this.pace = null;
    this.guideCache = null;
    this.spinA = this.spinB = 0;
    this.safety = false;
    this.bankOn = false;
    this.bankPocket = -1;
    this.bankManual = false;
    this.pocket8 = -1;
    this.pocket8Manual = false;
    this.aimMoved = false;
    this.ff = this.ffHeld;
    for (const b of this.balls) {
      this.prevX[b.n] = b.x;
      this.prevY[b.n] = b.y;
    }
    if (this.core) {
      const c = this.core;
      // V24: the opening break of a fresh rack gets a short lead-in (never in Break Lab, which is all breaks)
      if (!this.leadShown && c.rules.isBreak && c.shotNo === 0 && this.local?.kind !== 'breaklab') this.leadPending = this.leadShown = true;
      if (!c.balls[0].on || c.rules.bih !== 'none') {
        if (!c.balls[0].on) {
          const kitchen = c.rules.bih === 'kitchen';
          placeCueBall(c, kitchen ? HEAD_STRING - 60 : W / 4, H / 2);
        }
      }
      this.power = c.rules.isBreak ? 0.8 : 0.55;
      this.defaultAim();
      const pf = this.local?.prefill;
      if (pf && c.rules.isBreak) {
        // Break Lab Retry: the same setup as last time, still snapped to a legal spot in the zone
        const z = this.clampZone(pf.x, pf.y);
        placeCueBall(c, z.x, z.y);
        this.ang = pf.ang;
        this.aimMoved = true;
        this.power = Math.max(0.02, Math.min(1, pf.pow));
        this.spinA = pf.a;
        this.spinB = pf.b;
      }
      this.saveLive();
      if (this.isHuman(c.rules.turn)) {
        this.phase = 'aim';
        this.aimedSent = false;
        queueMicrotask(() => this.phase === 'aim' && this.host.coach?.({ t: 'turn', bih: this.bihActive() && !this.core?.rules.isBreak, brk: !!this.core?.rules.isBreak, on8: this.isOn8(), shots: this.playerShots }));
        const cupDef = this.live?.cupId ? getCup(this.live.cupId) : null;
        this.clock = cupDef && cupDef.clock > 0 ? cupDef.clock : this.mode === 'ranked' ? rankedClock(c.rules.isBreak) : -1;
        this.clockTotal = this.clock;
        if (this.mode === 'ranked') rkTurn(this.root, true, this.isOn8(), this.host.reducedMotion());
        this.updateCall();
        // Local Versus: the feature shows the handoff card and holds input until Continue
        if (this.versus) this.local!.onTurn?.(c.rules.turn);
      } else {
        if (this.mode === 'ranked') {
          this.clock = -1;
          rkTurn(this.root, false, false, true);
        }
        this.startAi();
      }
    } else {
      if (!this.balls[0].on) {
        const p = nearestFree(this.balls, HEAD_STRING - 40, H / 2, false);
        Object.assign(this.balls[0], { on: true, pk: -1, x: p.x, y: p.y });
      }
      this.power = 0.45;
      this.defaultAim();
      this.phase = 'aim';
      this.clock = -1;
      this.aimedSent = false;
      queueMicrotask(() => this.phase === 'aim' && this.host.coach?.({ t: 'turn', bih: this.bihActive() && !this.core?.rules.isBreak, brk: !!this.core?.rules.isBreak, on8: this.isOn8(), shots: this.playerShots }));
    }
    this.updateHud();
  }

  private defaultAim(): void {
    const c = this.balls[0];
    if (this.core?.rules.isBreak) {
      this.ang = Math.atan2(FOOT_SPOT.y - c.y, FOOT_SPOT.x - c.x);
      return;
    }
    let targets: number[];
    if (this.core) targets = legalTargets(this.core.rules, this.balls, this.core.rules.turn);
    else if (this.lesson) {
      // a 'free' sandbox goal has no single target: aim at the nearest object ball instead
      const t = lessonTarget(this.lesson, this.lessonStep);
      targets = t >= 0 ? [t] : this.balls.filter((b) => b.on && b.n !== 0 && b.n !== 8).map((b) => b.n);
    }
    else targets = this.balls.filter((b) => b.on && b.n !== 0).map((b) => b.n);
    let best = -1;
    let bd = 1e18;
    for (const n of targets) {
      const b = this.balls[n];
      if (!b.on) continue;
      const d = (b.x - c.x) ** 2 + (b.y - c.y) ** 2;
      if (d < bd) {
        bd = d;
        best = n;
      }
    }
    if (best >= 0) this.ang = Math.atan2(this.balls[best].y - c.y, this.balls[best].x - c.x);
  }

  private bihActive(): boolean {
    if (this.phase !== 'aim') return false;
    if (this.mode === 'practice') return true;
    if (this.lesson) return !!this.lesson.place && this.lessonStep === 0;
    if (this.core) return this.isHuman(this.core.rules.turn) && this.core.rules.bih !== 'none';
    return false;
  }

  /** player shot */
  shoot(power: number): void {
    if (this.phase !== 'aim' || this.paused || this.suspended || this.held || performance.now() < this.inputAfter) return;
    if (!this.balls[0].on) return;
    const pow = Math.max(0.02, Math.min(1, power));
    const call: ShotCall = { pocket8: this.pocket8, safety: this.safety, bankPocket: this.bankOn ? this.bankPocket : -1 };
    this.stroke = this.newStroke({ ang: this.ang, pow, a: this.spinA, b: this.spinB }, call, false);
    this.phase = 'stroke';
    this.clock = -1;
    this.playerShots++;
    this.host.coach?.({ t: 'shot' });
    this.flare(pow);
    this.updateHud();
  }

  /** release flare on the power meter: an echo of the pulled fill and a handle ring fade out (opacity/transform only) */
  private flareTimer = 0;
  private flare(p: number): void {
    const st = this.els.strip;
    if (!st || this.host.reducedMotion()) return;
    const echo = st.querySelector<HTMLElement>('.echo');
    if (echo) echo.style.height = `${Math.round(p * this.stripLen())}px`;
    st.style.setProperty('--fc', powerColor(powerStep(p)));
    st.classList.remove('fire');
    void st.offsetWidth;
    st.classList.add('fire');
    clearTimeout(this.flareTimer);
    this.flareTimer = window.setTimeout(() => st.classList.remove('fire'), 640);
  }

  /**
   * Build the stroke timeline (presentation only; the strike itself is unchanged). A released pull strip
   * strokes forward from where the cue is shown; Power + Shoot and the rival take an eased 220-320 ms
   * backswing and a 50 ms hold first, and an unhurried rival adds one short practice stroke. Reduced
   * motion keeps the V9 timing (the cue stays still and contact follows the forward duration).
   */
  private newStroke(strike: Strike, call: ShotCall, ai: boolean): StrokeAnim {
    const pow = strike.pow;
    const dur = (0.15 - 0.075 * pow) * (ai ? 1.1 : 1);
    const pull = 20 + 70 * pow;
    const rm = this.host.reducedMotion();
    const from = this.releasePull;
    this.releasePull = -1;
    if (rm) return { t: 0, dur, strike, call, ai, pull, from: pull, prac: 0, back: 0, hold: 0 };
    if (from >= 0) return { t: 0, dur, strike, call, ai, pull: from, from, prac: 0, back: 0, hold: 0.04 };
    const prac = ai && this.settings().rivalPace !== 'quick' ? 0.46 : 0;
    return { t: 0, dur, strike, call, ai, pull, from: 0, prac, back: 0.22 + 0.1 * pow, hold: 0.05 };
  }

  /** the pull to draw for the stroke in flight (table units behind the cue ball; -4 = tip on the ball) */
  private strokePull(s: StrokeAnim): number {
    let t = s.t;
    if (t < s.prac) {
      // practice stroke: a slow, shallow feather back and through, stopping just short of the ball
      const u = t / s.prac;
      return (6 + 0.3 * s.pull) * (0.5 - 0.5 * Math.cos(u * Math.PI * 2));
    }
    t -= s.prac;
    if (t < s.back) {
      const u = t / s.back;
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      return s.from + (s.pull - s.from) * e;
    }
    t -= s.back;
    if (t < s.hold) return s.pull;
    t -= s.hold;
    // forward stroke: accelerates into the ball (a harder shot is a sharper, later burst)
    const k = Math.min(1, t / s.dur);
    const e = Math.pow(k, 1.5 + s.strike.pow);
    return s.pull * (1 - e) - 4 * e;
  }

  /** V23: pitch steps added to every pot of the current stroke (from the shooter's run) */
  private potHeat = 0;
  private contact(): void {
    const st = this.stroke!;
    this.stroke = null;
    this.scene.cueStrike(st.strike.pow, st.ai);
    // V23: the shooter's run going in escalates the pocket pops and their pitch (the rival's shots stay plain)
    this.potHeat = !st.ai && this.core ? Math.min(4, this.core.stats.curRun >> 1) : 0;
    this.scene.setHeat(!st.ai && this.core ? this.core.stats.curRun : 0);
    sfx.strike(st.strike.pow);
    this.haptic(12);
    if (!st.ai) {
      this.reviewPre = cloneBalls(this.balls);
      this.praisePre = this.reviewPre;
      this.lastStrike = { ...st.strike };
      // clutch shots (on the 8) get slow motion near the pocket
      this.clutch = this.isOn8();
    } else {
      this.praisePre = null;
      this.clutch = false;
    }
    this.slow = 1;
    if (this.core) {
      beginShot(this.core, st.strike, st.call);
      // persist the pre-shot snapshot and stroke at cue contact, before advancing
      this.saveLive();
    } else {
      this.lastShotPre = cloneBalls(this.balls);
      applyStrike(this.balls, strikeVecFor(this.balls, st.strike));
    }
    this.sim = newSim(this.balls);
    this.acc = 0;
    this.evIdx = 0;
    this.evPots = 0;
    for (const b of this.balls) {
      this.prevX[b.n] = b.x;
      this.prevY[b.n] = b.y;
    }
    this.phase = 'roll';
    this.spinA = this.spinB = 0;
    this.updateHud();
  }

  /** frame intervals (ms) while the balls roll, for Auto quality's step-down */
  private rollIv: number[] = [];
  private governQuality(): void {
    const iv = this.rollIv;
    this.rollIv = [];
    if (iv.length < 45 || this.settings().quality !== 'auto') return;
    if (autoDprCap <= AUTO_DPR_FLOOR || (window.devicePixelRatio || 1) <= AUTO_DPR_FLOOR) return;
    iv.sort((a, b) => a - b);
    const med = iv[iv.length >> 1];
    const p75 = iv[Math.floor(iv.length * 0.75)];
    // most frames late, not one hitch: a 60 Hz frame is 16.7 ms
    if (med < 19.5 && p75 < 26) return;
    autoDprCap = Math.max(AUTO_DPR_FLOOR, autoDprCap - 0.25);
    this.layout();
  }

  private onRollEnd(): void {
    const sim = this.sim!;
    this.ff = this.ffHeld;
    this.governQuality();
    if (this.core) {
      const c = this.core;
      if (sim.timedOut) {
        console.warn('[rackside] shot hit the 16 s safety bound; restoring the pre-shot table', c.id, c.shotNo);
        abortPending(c);
        this.balls = c.balls;
        this.saveLive();
        this.toast('That shot ran too long and was reset. Take it again.', 'foul');
        this.beginTurn();
        return;
      }
      const shooterSide = c.pending?.side ?? c.rules.turn;
      const brk = !!c.pending?.rules.isBreak;
      const pend = c.pending;
      const turnPre = shooterSide === 0 && pend ? cloneBalls(pend.pre) : null;
      const turnRules = pend ? { open: pend.rules.open, groups: [pend.rules.groups[0], pend.rules.groups[1]] as [string | null, string | null], bih: pend.rules.bih, isBreak: pend.rules.isBreak, onEight: onEight(pend.rules, pend.pre, 0) } : null;
      const turnCall = pend ? { ...pend.call } : null;
      const j = resolveShot(c, sim);
      if (this.local?.kind === 'breaklab' && pend && pend.rules.isBreak) {
        // Break Lab: one break, judged by the real rules, then the feature shows the read-out
        this.pushReview();
        this.balls = c.balls;
        this.saveLive();
        this.phase = 'lesson-end';
        if (j.legalBreak) sfx.chime();
        else sfx.foul();
        const cue = pend.pre[0];
        const r: BreakShot = { pre: cloneBalls(pend.pre), post: cloneBalls(c.balls), events: sim.events.slice(), judgement: j, strike: this.lastStrike ? { ...this.lastStrike } : { ...pend.strike }, cue: { x: cue.x, y: cue.y } };
        this.updateHud();
        setTimeout(() => this.local?.onBreak?.(r), 350);
        return;
      }
      if ((!this.local || this.local.onShot) && turnPre && turnRules && turnCall && this.lastStrike) {
        const shot: TurnShot = { matchId: c.id, mode: this.mode, shotNo: c.shotNo, engine: ENGINE_VERSION, pre: turnPre, post: cloneBalls(c.balls), strike: { ...this.lastStrike }, call: turnCall, guide: this.guideMode(), rules: turnRules, judgement: j, events: sim.events.slice() };
        if (this.local) this.local.onShot!(shot);
        else emit('turn-shot', shot);
      }
      this.pushReview();
      if (this.isHuman(shooterSide) && !brk) this.praise(j);
      else this.showStreak(0);
      this.balls = c.balls;
      this.saveLive();
      this.feedback(j, false);
      if (c.result) {
        this.phase = 'pace';
        const won = (c.result.winner === 0 || this.versus) && c.result.reason !== 'conceded';
        this.root.classList.add('rack-over');
        // V24: the rack-end banner owns the centre of the table: praise floats from this shot are cleared
        this.scene.clearFloats();
        // the match point moment ends with the rack (no heartbeat under the win banner)
        if (this.mode === 'ranked') rkTurn(this.root, false, false, true);
        if (won) {
          if (!this.host.reducedMotion()) this.scene.addConfetti(110);
          // V23: the winning ball blooms where it dropped, the screen edges catch the light, and a run-out says so
          this.scene.winFlash();
          let ro = '';
          if (!this.versus && c.result.winner === 0) {
            const run = c.stats.curRun;
            ro = c.result.breakAndRun ? 'Break &amp; run!' : run >= 4 ? 'Run out!' : '';
            if (ro) sfx.combo(5);
          }
          // V24: a run-out is said inside the banner (a float there would sit on top of it)
          this.root.insertAdjacentHTML('beforeend', `<div class="win-banner hud" role="status"><span>${this.versus ? `${esc(this.nameOf(c.result.winner))} wins the rack` : 'Rack won'}</span>${ro ? `<em class="wb-sub">${ro}</em>` : ''}</div>`);
          this.haptic(30);
        }
        else if (!this.versus && c.result.reason !== 'conceded' && !this.local) {
          // V24: a lost rack gets its own quieter banner, so the hand-off to Results reads the same either way
          this.root.insertAdjacentHTML('beforeend', `<div class="win-banner lose hud" role="status"><span>${esc(this.rivalName)} takes it</span></div>`);
        }
        this.pace = { t: 0, dur: won ? 2.0 : 1.5, next: () => this.endRack() };
      } else {
        const dur = j.foul ? 0.8 : j.continueTurn ? 0.28 : 0.4;
        this.phase = 'pace';
        this.pace = { t: 0, dur, next: () => this.beginTurn() };
      }
    } else if (this.lesson) {
      const out = judgeLesson(this.lesson, sim.events, this.balls, { step: this.lessonStep, call: this.pocket8 });
      const preShot = this.reviewPre;
      this.pushReview();
      if (this.mode === 'sandbox') {
        const r: SandboxResult = { success: out.success, next: !!(out.success && out.next), message: out.message, step: this.lessonStep, pre: preShot ? cloneBalls(preShot) : cloneBalls(this.balls), post: cloneBalls(this.balls), strike: this.lastStrike ? { ...this.lastStrike } : { ang: this.ang, pow: 0, a: 0, b: 0 }, events: sim.events.slice(), call: this.pocket8 };
        if (r.next) {
          this.lessonStep++;
          sfx.chime();
          this.announce(out.message, 'good');
          this.phase = 'pace';
          this.pace = { t: 0, dur: 0.35, next: () => this.beginTurn() };
        } else {
          this.phase = 'lesson-end';
          if (out.success) sfx.chime();
          else sfx.foul();
        }
        this.updateHud();
        const gen = this.sbxGen;
        // the white's resting spot stays marked (ghost ring) until Retry; a Retry before the host hears of the stroke drops it
        const b0 = this.balls[0];
        this.leaveMark = !r.next && this.sandbox!.zones && b0.on ? { x: b0.x, y: b0.y } : null;
        setTimeout(() => gen === this.sbxGen && this.host.finishSandbox?.(r), r.next ? 0 : this.sandbox!.delay ?? 450);
        return;
      }
      if (this.mode === 'tutorial') {
        if (out.success && out.next) {
          this.lessonStep++;
          sfx.chime();
          this.phase = 'pace';
          this.pace = { t: 0, dur: 0.35, next: () => this.beginTurn() };
          return;
        }
        if (out.success) {
          this.phase = 'lesson-end';
          sfx.chime();
          this.scene.addFloat('NICE!', W / 2, H / 2, '#49e4d2');
          setTimeout(() => this.host.finishTutorialStep?.(true, out.message), 1300);
        } else {
          // a miss never ends the lesson: the coach reacts and the table resets
          this.phase = 'pace';
          this.pace = { t: 0, dur: 1.1, next: () => this.resetLesson() };
          this.host.finishTutorialStep?.(false, out.message);
        }
        return;
      }
      if (this.night) {
        this.nightShots++;
        const allow = this.night.encounters[this.encounter].shots;
        const steps = lessonSteps(this.lesson);
        if (out.success && out.next) {
          this.lessonStep++;
          sfx.chime();
          this.announce(out.message, 'good');
          this.phase = 'pace';
          this.pace = { t: 0, dur: 0.35, next: () => this.beginTurn() };
          this.updateHud();
          return;
        }
        // a single-shot objective with spare allowance resets from its snapshot
        if (!out.success && steps === 1 && this.nightShots < allow) {
          sfx.foul();
          this.announce(`${out.message} ${allow - this.nightShots} shot left.`, 'foul');
          this.phase = 'pace';
          this.pace = { t: 0, dur: 0.9, next: () => this.resetLesson(true) };
          this.updateHud();
          return;
        }
        this.phase = 'lesson-end';
        if (out.success) {
          sfx.chime();
          this.scene.addFloat('★', W / 2, H / 2, '#ffd76a');
        } else sfx.foul();
        const msg = out.message;
        setTimeout(() => this.host.finishEncounter(out.success, msg), out.success ? 700 : 450);
        return;
      }
      if (out.success && out.next) {
        this.lessonStep++;
        sfx.chime();
        this.announce(out.message, 'good');
        this.phase = 'pace';
        this.pace = { t: 0, dur: 0.35, next: () => this.beginTurn() };
        this.updateHud();
        return;
      }
      this.lessonAttempt++;
      this.phase = 'lesson-end';
      if (out.success) {
        sfx.chime();
        this.scene.addFloat('CLEARED!', W / 2, H / 2, '#49e4d2');
      } else sfx.foul();
      const msg = out.message;
      setTimeout(() => this.host.finishLesson(this.lesson!.id, out.success, msg), out.success ? 700 : 350);
    } else {
      // practice
      this.pushReview();
      const pots = sim.events.filter((e) => e.t === 'pk' && e.a !== 0).length;
      this.practiceShots++;
      this.practicePots += pots;
      const cl = comboLabel(pots);
      if (cl) {
        this.scene.addFloat(cl.text, this.balls[0].x, this.balls[0].y, cl.color, cl.size);
        sfx.combo(pots - 1);
      } else if (pots) this.scene.addFloat('IN!', this.balls[0].x, this.balls[0].y, '#49e4d2');
      this.phase = 'pace';
      this.pace = { t: 0, dur: 0.3, next: () => this.beginTurn() };
    }
    this.updateHud();
  }

  private feedback(j: Judgement, silent: boolean): void {
    const c = this.core!;
    const shooter = c.rules.winner >= 0 ? (j.shooterWins ? c.rules.winner : 1 - c.rules.winner) : j.continueTurn ? c.rules.turn : 1 - c.rules.turn;
    const who = shooter === 0 ? 'You' : this.rivalName;
    const other = shooter === 0 ? this.rivalName : 'You';
    if (!silent) {
      const cb = this.balls[0];
      const fx = cb.on ? cb.x : W / 2;
      const fy = cb.on ? cb.y : H / 2;
      if (j.banks.length) this.scene.addFloat('BANK!', fx, fy);
      if (j.combos.length) this.scene.addFloat('COMBO!', fx, fy, '#b68cff');
      // V23: several balls in one stroke escalate (double, triple, quad) in colour, size and pitch
      const cl = j.potted.length >= 2 ? comboLabel(j.potted.length) : null;
      if (cl) {
        this.scene.addFloat(cl.text, fx, fy, cl.color, cl.size);
        if (!j.foul) sfx.combo(j.potted.length - 1);
      }
      if (j.calledBank) this.scene.addFloat('CALLED BANK ✓', fx, fy, '#ffc45f');
      if (j.goldenBreak) this.scene.addFloat('GOLDEN BREAK!', W / 2, H / 2);
    }
    if (this.versus) {
      // Local Versus: both players by name, the same fouls, groups, respot and safety lines
      const nx = c.rules.turn;
      if (j.foul && j.foulReason) {
        const bih = c.rules.bih === 'kitchen' ? 'ball in hand behind the line' : 'ball in hand';
        this.toast(`${this.nameOf(shooter)} fouled: ${FOUL_TEXT[j.foulReason]}. ${this.nameOf(nx)} has ${bih}.`, 'foul');
        if (!silent) sfx.foul();
      } else if (j.assigned) {
        const g0 = c.rules.groups[0];
        this.toast(`${this.nameOf(0)} is ${g0 === 'solid' ? 'solids (1‑7)' : 'stripes (9‑15)'}. ${this.nameOf(1)} is ${g0 === 'solid' ? 'stripes (9‑15)' : 'solids (1‑7)'}.`, 'good');
      } else if (j.respot8) {
        this.toast('The 8 dropped with a scratch on the break, so it goes back on the spot.', 'foul');
      } else if (j.safetyCalled) {
        this.toast(`${this.nameOf(shooter)} played a safety. ${this.nameOf(nx)} to shoot.`, 'good');
      }
      return;
    }
    if (j.foul && j.foulReason) {
      const t = FOUL_TEXT[j.foulReason];
      const bih = c.rules.bih === 'kitchen' ? 'ball in hand behind the line' : 'ball in hand';
      const msg = shooter === 0 ? `Foul: ${t}. ${other} ${other === 'You' ? 'have' : 'has'} ${bih}.` : `${who} fouled: ${t}. You have ${bih}.`;
      this.toast(msg, 'foul');
      if (!silent) sfx.foul();
    } else if (j.assigned) {
      const mine = c.rules.groups[0];
      if (!silent) this.host.coach?.({ t: 'group' });
      this.toast(`You are ${mine === 'solid' ? 'solids (1‑7)' : 'stripes (9‑15)'}. ${this.rivalName} is ${mine === 'solid' ? 'stripes' : 'solids'}.`, 'good');
    } else if (j.respot8) {
      this.toast('The 8 dropped with a scratch on the break, so it goes back on the spot.', 'foul');
    } else if (j.safetyCalled && shooter === 0) {
      this.toast('Safety played. Your turn ends.', 'good');
    }
  }

  private endRack(): void {
    if (!this.live || !this.core) return;
    this.phase = 'done';
    this.rackOverAt = performance.now();
    if (this.mode === 'ranked') rkTurn(this.root, false, false, true);
    if (this.local) {
      // a local rack is never settled: no coins, XP, records or rating
      this.updateHud();
      this.local.finish?.(this.live);
      return;
    }
    this.host.finishRack(this.live);
  }

  // ---------------------------------------------------------------- AI
  private startAi(): void {
    const c = this.core!;
    this.phase = 'ai';
    const token = ++this.aiToken;
    const seed = mixSeed(c.seed, c.rackNo, c.shotNo, 0xa1);
    const rk = this.live!.ranked ? rankedProfile(this.live!.ranked.profileId) : undefined;
    const prof = this.local?.ai ?? (rk ? rk.ai : rival(this.live!.rivalId).ai);
    const quick = this.settings().rivalPace === 'quick';
    this.ai = { gen: think(c.balls, c.rules, 1, prof, seed), token, t: 0, min: quick ? 0.12 : 0.45 + (seed % 100) / 400, decision: null, skip: this.ffHeld };
    this.updateHud();
  }

  private stepAi(dt: number): void {
    const a = this.ai!;
    a.t += dt * (this.ff ? 3 : 1);
    if (!a.decision) {
      const t0 = performance.now();
      while (performance.now() - t0 < 4) {
        const r = a.gen.next();
        if (r.done) {
          if (a.token === this.aiToken) a.decision = r.value;
          break;
        }
      }
    }
    // V24: the rival never strikes while the "Rack 'em… Break!" lead-in is still on the table
    if (a.decision && (a.t >= a.min || a.skip) && !this.leadOn()) {
      const d = a.decision;
      this.ai = null;
      const target = d.strike.ang;
      let from = this.ang;
      let diff = target - from;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      from = target - diff;
      const fast = a.skip || this.host.reducedMotion() || this.settings().rivalPace === 'quick';
      this.aiMove = { t: 0, dur: fast ? 0.14 : 0.38, from, to: target, place: d.place, decision: d };
      if (d.place && this.core) placeCueBall(this.core, d.place.x, d.place.y);
      this.phase = 'ai-move';
    }
  }

  // ---------------------------------------------------------------- frame
  frame(dtRaw: number): void {
    if (this.suspended || !this.scene) return;
    // a table held behind an intro card still finishes its staged first draws, so the table is ready when the card closes
    if (this.held) {
      if (!this.scene.warm) this.draw();
      return;
    }
    if (this.pendingConcede && this.phase !== 'roll' && this.phase !== 'stroke') {
      this.concede();
      if (this.phase === 'done') return;
    }
    const t0 = performance.now();
    const dt = Math.min(0.1, dtRaw);
    this.time += dt;
    if (this.leadPending) this.tryLead();
    let rolledDt = 0;
    switch (this.phase) {
      case 'aim':
        if (this.clock > 0 && !this.paused) {
          const was = this.clock;
          this.clock -= dt;
          if (this.clock <= 0) this.onClock();
          // V24: a new whole second pops (and in the last five, ticks) on the frame it starts, not up to 250 ms later
          else if (Math.ceil(was) !== Math.ceil(this.clock)) this.paintClockUi();
        }
        break;
      case 'stroke': {
        const s = this.stroke!;
        // the lead-in (practice, backswing, hold) hurries along with fast-forward; the forward stroke never does
        const pre = s.prac + s.back + s.hold;
        s.t += dt * (s.ai ? 0.9 : 1) * (this.ff && s.t < pre ? 3 : 1);
        if (s.t >= pre + s.dur) this.contact();
        break;
      }
      case 'roll': {
        const sim = this.sim!;
        if (dtRaw > 0 && dtRaw < 0.25) this.rollIv.push(dtRaw * 1000);
        const target = this.ff || this.host.reducedMotion() ? 1 : this.slowTarget();
        this.slow += (target - this.slow) * Math.min(1, dt * (target < this.slow ? 14 : 5));
        this.acc += dt * (this.ff ? 3 : this.slow);
        const maxSteps = this.ff ? 60 : 28;
        let n = 0;
        while (this.acc >= PHY.DT && n < maxSteps) {
          for (const b of this.balls) {
            this.prevX[b.n] = b.x;
            this.prevY[b.n] = b.y;
          }
          const moving = step(sim);
          this.processEvents();
          this.acc -= PHY.DT;
          n++;
          rolledDt += PHY.DT;
          if (!moving) {
            this.acc = 0;
            this.onRollEnd();
            break;
          }
        }
        if (n >= maxSteps) this.acc = Math.min(this.acc, PHY.DT);
        break;
      }
      case 'pace':
        this.pace!.t += dt * (this.ff ? 3 : 1);
        // V24: the rack's last moments ease the table back and fade the HUD so Results arrives softly
        if (this.core?.result && !this.local && this.pace!.dur - this.pace!.t < 0.42 && this.root?.classList && !this.root.classList.contains('rack-exit') && !this.host.reducedMotion()) this.root.classList.add('rack-exit');
        if (this.pace!.t >= this.pace!.dur) {
          const next = this.pace!.next;
          this.pace = null;
          next();
        }
        break;
      case 'ai':
        this.stepAi(dt);
        break;
      case 'ai-move': {
        const m = this.aiMove!;
        m.t += dt * (this.ff ? 3 : 1);
        const k = Math.min(1, m.t / m.dur);
        const e = k * k * (3 - 2 * k);
        this.ang = m.from + (m.to - m.from) * e;
        if (k >= 1) {
          const d = m.decision;
          this.aiMove = null;
          this.ang = d.strike.ang;
          this.stroke = this.newStroke(d.strike, d.call, true);
          // a skipped or quick rival goes straight into its stroke
          if (m.dur < 0.2) this.stroke.prac = 0;
          this.phase = 'stroke';
        }
        break;
      }
    }
    // rolling presentation
    if (rolledDt > 0) {
      const v = this.scene.view;
      for (const b of this.balls) {
        if (!b.on) continue;
        if (b.ux === 0 && b.uy === 0 && b.es === 0 && this.prevX[b.n] === b.x && this.prevY[b.n] === b.y) continue;
        const sd = v.dirToScreen(b.ux, b.uy);
        this.scene.painter.roll(b.n, sd.x, sd.y, b.es, rolledDt, R);
      }
    }
    this.scene.update(dt);
    this.draw();
    this.syncFf();
    this.trackFrame(performance.now() - t0, dtRaw);
  }

  private processEvents(): void {
    const sim = this.sim!;
    const ev = sim.events;
    const breakShot = !!this.core?.pending?.rules.isBreak;
    for (; this.evIdx < ev.length; this.evIdx++) {
      const e = ev[this.evIdx];
      if (e.t === 'bb') {
        sfx.ball(e.s);
        const a = this.balls[e.a];
        const b = this.balls[e.b];
        this.scene.addSpark((a.x + b.x) / 2, (a.y + b.y) / 2, e.s, b.x - a.x, b.y - a.y);
        if (breakShot && e.s > 900 && (e.a === 0 || e.b === 0) && !this.host.reducedMotion()) this.scene.addShake(0.6);
        // V24: any other hard contact gives the table a small nudge (scaled by the impact; off in reduced motion)
        else if (!breakShot && e.s > 1400 && !this.host.reducedMotion()) this.scene.addShake(Math.min(0.32, 0.1 + (e.s - 1400) / 4000));
      } else if (e.t === 'cu') {
        sfx.cushion(e.s, !!e.j);
        this.scene.addCushionHit(e.w, this.balls[e.a].x, this.balls[e.a].y, e.s);
      } else if (e.t === 'pk') {
        sfx.pocket(e.a, this.evPots === 0, this.evPots + this.potHeat);
        this.evPots++;
        this.haptic(8);
        this.scene.addPocket(e.a, this.prevX[e.a], this.prevY[e.a], e.p);
        this.flyToTray(e.a, e.p);
      }
    }
  }

  private draw(): void {
    const live = this.phase === 'roll';
    const alpha = live ? Math.min(1, this.acc / PHY.DT) : 1;
    for (const b of this.balls) {
      this.ix[b.n] = live ? this.prevX[b.n] + (b.x - this.prevX[b.n]) * alpha : b.x;
      this.iy[b.n] = live ? this.prevY[b.n] + (b.y - this.prevY[b.n]) * alpha : b.y;
    }
    const s = this.host.save();
    // the rack-start equipment (Collection Studio snapshot): equipping mid-rack waits for the next rack
    const eqd = rackEquipped(s, this.live);
    const cueItem = item(eqd.cue ?? 'cue-house')?.colors ?? {};
    const look: CueLook = {
      butt: cueItem.butt ?? '#5a3420',
      wrap: cueItem.wrap ?? '#2a1810',
      shaft: cueItem.shaft ?? '#e9c98f',
      accent: cueItem.accent ?? '#c48a4a',
      // V10: the equipped ferrule and chalk items carry their colors (no per-item special case)
      ferrule: ferruleColor(eqd.cue, eqd.ferrule),
      tip: tipColor(eqd.cue, eqd.chalk),
      pattern: item(eqd.cue ?? 'cue-house')?.pattern,
      accent2: cueItem.accent2,
      // V20 Cue Studio: a forged design carries its whole build (the scene can't find it in the catalog)
      ...(isCustomId(eqd.cue) ? customLook(item(eqd.cue ?? '')) : null),
    };
    let pull = 0;
    let showCue = false;
    if (this.phase === 'aim' || this.phase === 'ai' || this.phase === 'ai-move') {
      showCue = true;
      if (this.drag?.kind === 'power' && !this.drag.cancel) pull = 6 + 70 * this.dragPower();
    } else if (this.phase === 'stroke' && this.stroke) {
      showCue = true;
      pull = this.strokePull(this.stroke);
    }
    const playerAim = this.phase === 'aim' && (!this.core || this.isHuman(this.core.rules.turn));
    let guide: DrawState['guide'] = null;
    let own: number[] = [];
    if (playerAim && this.balls[0].on) {
      const g = this.guide();
      let legal = true;
      if (this.core && g.hit.kind === 'ball') legal = legalTargets(this.core.rules, this.balls, this.core.rules.turn).includes(g.hit.ball);
      if (this.lesson && g.hit.kind === 'ball') {
        const tgt = lessonTarget(this.lesson, this.lessonStep);
        legal = tgt < 0 || g.hit.ball === tgt;
      }
      const mode = this.guideMode();
      // no pocket highlight: the object-ball line alone shows where the ball goes (V9)
      const pot = -1;
      guide = { g, mode, legal, pot };
      if (this.core && !this.core.rules.open) {
        const grp = this.core.rules.groups[this.core.rules.turn];
        own = this.balls.filter((b) => b.on && groupOf(b.n) === grp).map((b) => b.n);
      }
    }
    const zones: Zone[] = [...(this.sandbox?.zones ?? [])];
    if (this.leaveMark) zones.push({ ...this.leaveMark, r: R, color: 'rgba(255,255,255,1)' });
    let targetPocket = -1;
    const lz = this.local?.zone;
    if (lz && lz.r > 0 && this.bihActive()) zones.push({ ...lz, color: 'rgba(73,228,210,1)' });
    if (this.lesson) {
      const g = this.lesson.goal;
      const z = (g as { zone?: LZone }).zone;
      if (z) zones.push({ ...z, color: 'rgba(73,228,210,1)' });
      const av = (g as { avoid?: LZone }).avoid;
      if (av) zones.push({ ...av, color: 'rgba(255,107,107,1)' });
      const gp = (g as { pocket?: number }).pocket;
      if (gp !== undefined && g.kind !== 'call8') targetPocket = gp;
    }
    const callKind: DrawState['callKind'] = this.pocket8 >= 0 && this.isOn8() ? '8' : this.bankOn && this.bankPocket >= 0 ? 'bank' : null;
    const showCall = callKind && (playerAim || this.phase === 'stroke' || this.phase === 'roll');
    this.scene.draw({
      balls: this.balls,
      px: this.ix,
      py: this.iy,
      cue: showCue ? { show: true, ang: this.ang, pull, alpha: 1, look, stroke: this.phase === 'stroke' } : null,
      guide,
      ownBalls: own,
      callPocket: showCall ? (callKind === '8' ? this.pocket8 : this.bankPocket) : -1,
      callKind: showCall ? callKind : null,
      bih: this.core ? this.core.rules.bih : this.lesson?.place === 'kitchen' ? 'kitchen' : 'anywhere',
      bihGhost: this.drag?.kind === 'cue' ? this.bihWant : null,
      bihHeld: this.drag?.kind === 'cue' && !this.drag.cancel,
      bihActive: this.bihActive(),
      zones,
      targetPocket,
      time: this.time,
      reducedMotion: this.host.reducedMotion(),
    });
  }

  private guide(): GuideGeom {
    const c = this.balls[0];
    const key = `${this.ang.toFixed(5)}|${c.x.toFixed(2)},${c.y.toFixed(2)}|${this.spinB.toFixed(2)}`;
    if (this.guideCache && this.guideCache.key === key) return this.guideCache.g;
    const g = guideGeometry(this.balls, this.ang, this.spinB);
    this.guideCache = { key, g };
    return g;
  }

  private confirmSkip(): void {
    if (this.root.querySelector('.sheet-wrap')) return;
    this.root.insertAdjacentHTML('beforeend', `<div class="sheet-wrap hud" data-sheet="skip"><div class="card sheet" role="dialog" aria-modal="true" aria-label="Skip encounter"><h2>Skip this encounter?</h2><p style="text-align:center;margin:0">A skipped encounter scores no star. The rest of the Night carries on.</p><button class="btn btn-primary" data-act="skip-yes">Skip encounter</button><button class="btn btn-ghost" data-act="close-sheet">Keep playing</button></div></div>`);
    (this.root.querySelector('[data-act="skip-yes"]') as HTMLElement)?.focus();
  }
  /** slow motion: the 8 approaching a pocket on a clutch shot, or any ball creeping toward a pocket mouth */
  private slowTarget(): number {
    if (!this.praisePre) return 1;
    let t = 1;
    for (const b of this.balls) {
      if (!b.on || b.n === 0) continue;
      const sp = Math.hypot(b.vx, b.vy);
      if (sp < 1) continue;
      for (const P of POCKETS) {
        const d = Math.hypot(b.x - P.x, b.y - P.y);
        // only balls actually moving toward the pocket
        const toward = ((P.x - b.x) * b.vx + (P.y - b.y) * b.vy) / (d * sp + 1e-6);
        if (toward < 0.6) continue;
        if (this.clutch && b.n === 8 && d < 110) t = Math.min(t, 0.32);
        else if (d < 52 && sp < 170) t = Math.min(t, 0.55);
      }
    }
    return t;
  }

  /** praise for difficult player pots: long, thin, banked, combined or several balls at once */
  private praise(j: Judgement): void {
    const pre = this.praisePre;
    const c = this.core;
    if (!pre || !c || j.foul || !j.pottedOwn.length) return;
    const ev = this.sim?.events ?? [];
    const first = ev.find((e) => e.t === 'bb' && (e.a === 0 || e.b === 0)) as Extract<SimEvent, { t: 'bb' }> | undefined;
    if (!first) return;
    const fb = first.a === 0 ? first.b : first.a;
    const pk = ev.find((e) => e.t === 'pk' && e.a === fb) as Extract<SimEvent, { t: 'pk' }> | undefined;
    let score = 0;
    const cb = pre[0];
    const ob = pre[fb];
    if (pk) {
      const P = POCKETS[pk.p];
      const d1 = Math.hypot(ob.x - cb.x, ob.y - cb.y);
      const d2 = Math.hypot(P.mx - ob.x, P.my - ob.y);
      const a1 = Math.atan2(ob.y - cb.y, ob.x - cb.x);
      const a2 = Math.atan2(P.my - ob.y, P.mx - ob.x);
      let cut = Math.abs(a1 - a2);
      if (cut > Math.PI) cut = 2 * Math.PI - cut;
      score += d1 / 380 + d2 / 380 + (cut * 180) / Math.PI / 28;
    } else score += 1.2; // potted something other than the first ball: combination or carom
    score += j.banks.length * 1.6 + j.combos.length * 1.3 + Math.max(0, j.pottedOwn.length - 1) * 0.9;
    const run = c.stats.curRun;
    const W2 = PHY.W / 2;
    const H2 = PHY.H * 0.38;
    let tier = '';
    if (score >= 3.3) tier = 'INCREDIBLE!';
    else if (score >= 2.4) tier = 'SUPERB!';
    else if (score >= 1.6) tier = 'GREAT SHOT!';
    else if (score >= 1.05 && run < 2) tier = 'NICE!';
    if (tier) {
      const big = score >= 2.4;
      this.scene.addFloat(tier, W2, H2, big ? '#ffd76a' : '#9fffd6', big ? 1.75 : 1.35);
      if (big) {
        sfx.chime();
        this.haptic(18);
      }
    }
    this.showStreak(run);
  }

  private showStreak(run: number): void {
    let el = this.root.querySelector('.streak-badge') as HTMLElement | null;
    if (run < 2) {
      el?.classList.remove('show');
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.className = 'streak-badge hud';
      el.setAttribute('role', 'status');
      this.root.appendChild(el);
    }
    const slot = this.els.slot.getBoundingClientRect();
    const pr = this.root.getBoundingClientRect();
    el.style.top = `${slot.top - pr.top + 8}px`;
    el.textContent = run >= 5 ? `🔥 ${run} IN A ROW · ON FIRE` : `🔥 ${run} IN A ROW`;
    // V23: the badge heats up with the run (match.css)
    el.dataset.tier = run >= 7 ? '3' : run >= 5 ? '2' : run >= 3 ? '1' : '0';
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(this.streakTimer);
    this.streakTimer = window.setTimeout(() => el?.classList.remove('show'), 2200);
  }
  private streakTimer = 0;

  /** pocket name as the player sees it on screen (the portrait table is rotated) */
  private pocketName(i: number): string {
    const v = this.scene?.view;
    const P = POCKETS[i];
    if (!v || !P) return 'pocket';
    const p = v.toScreen(P.x, P.y);
    const c = v.toScreen(W / 2, H / 2);
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    if (P.corner) return `${dy < 0 ? 'top' : 'bottom'}-${dx < 0 ? 'left' : 'right'} corner`;
    return Math.abs(dx) < Math.abs(dy) ? `${dy < 0 ? 'top' : 'bottom'} side` : `${dx < 0 ? 'left' : 'right'} side`;
  }

  private shotsLabel(): string {
    if (!this.night) return '';
    const allow = this.night.encounters[this.encounter].shots;
    return `shot ${Math.min(allow, this.nightShots + 1)} of ${allow}`;
  }
  private pushReview(): void {
    if (!this.reviewPre || !this.sim) return;
    const strike = this.lastStrike;
    // sandbox retakes never replace the rack's last shot shown by Results "Review"
    if (strike && this.mode !== 'sandbox') this.host.recordShot({ pre: this.reviewPre, strike, mode: this.mode, lessonId: this.lesson?.id ?? null, step: this.lessonStep });
    this.reviewPre = null;
  }

  private isOn8(): boolean {
    if (this.lesson) return this.phase !== 'ai' && lessonOn8(this.lesson, this.lessonStep);
    return !!this.core && this.isHuman(this.core.rules.turn) && onEight(this.core.rules, this.balls, this.core.rules.turn);
  }

  /** auto-suggest the 8 call or bank pocket from geometry unless the player overrode it */
  private updateCall(): void {
    if (this.lesson && this.isOn8()) {
      if (!this.pocket8Manual) {
        const g = this.guide();
        const b8 = this.balls[8];
        this.pocket8 = g.hit.kind === 'ball' && g.hit.ball === 8 ? suggestPocket(b8.x, b8.y, g.ox, g.oy) : nearestPocket(b8.x, b8.y);
      }
      return;
    }
    if (!this.core || !this.isHuman(this.core.rules.turn)) return;
    const g = this.guide();
    if (this.isOn8()) {
      if (!this.pocket8Manual) {
        const b8 = this.balls[8];
        if (g.hit.kind === 'ball' && g.hit.ball === 8) this.pocket8 = suggestPocket(b8.x, b8.y, g.ox, g.oy);
        else this.pocket8 = nearestPocket(b8.x, b8.y);
      }
    } else this.pocket8 = -1;
    if (this.bankOn && !this.bankManual && g.hit.kind === 'ball') {
      const ob = this.balls[g.hit.ball];
      const r = castRail(ob.x, ob.y, g.ox, g.oy);
      const rx = r.nx !== 0 ? -g.ox : g.ox;
      const ry = r.ny !== 0 ? -g.oy : g.oy;
      this.bankPocket = suggestPocket(r.x, r.y, rx, ry);
    }
  }

  // ---------------------------------------------------------------- V24 countdowns and match moments
  /** the table slot in root coordinates */
  private slotBox(): { left: number; top: number; width: number; height: number } {
    const s = this.els.slot.getBoundingClientRect();
    const r = this.root.getBoundingClientRect();
    return { left: s.left - r.left, top: s.top - r.top, width: s.width, height: s.height };
  }

  /** the opening lead-in is waiting to show or still showing */
  private leadOn(): boolean {
    return this.leadPending || !!this.root?.querySelector?.('.v24-lead');
  }

  /** the "Rack 'em… Break!" lead-in, once the intro card (or a story scene) is gone and the table is drawn */
  private tryLead(): void {
    if (!this.root?.querySelector || !this.els.slot || typeof document === 'undefined') {
      this.leadPending = false;
      return;
    }
    if (!this.scene.warm || this.root.querySelector('.cast-intro') || document.querySelector('.st-scene')) return;
    this.leadPending = false;
    if (this.phase !== 'aim' && this.phase !== 'ai') return;
    if (rackLead(this.root, this.slotBox(), 'Break!', this.host.reducedMotion())) sfx.ui('confirm');
  }

  /** the shot clock: the Ranked avatar ring, or the cup clock face in the scoreboard (ring, seconds, colour ramp, ticks) */
  private paintClockUi(): void {
    if (!this.root) return;
    const running = this.clock > 0 && this.phase === 'aim' && !this.paused;
    if (this.mode === 'ranked') {
      rkClock(this.root, this.clock, RANKED_CLOCK, running, this.clock > 0 && this.phase === 'aim', this.host.reducedMotion());
      return;
    }
    const el = this.els.clock;
    if (!el?.classList) return;
    const on = this.clock > 0 && this.phase === 'aim';
    if (on) {
      if (!el.querySelector('.v24-cf')) el.innerHTML = CLOCK_FACE;
      if (!el.classList.contains('on')) {
        el.classList.add('on');
        this.root.classList.add('clk-on');
      }
      el.classList.toggle('low', this.clock < RANKED_CLOCK_WARN);
      el.setAttribute('aria-label', `Shot clock: ${Math.ceil(this.clock)} seconds`);
      paintClock(el, el.querySelector('.f'), el.querySelector('.v24-cfn'), this.clock, this.clockTotal > 0 ? this.clockTotal : this.clock, running, RANKED_CLOCK_WARN, this.host.reducedMotion());
    } else if (el.classList.contains('on')) {
      el.classList.remove('on', 'low');
      this.root.classList.remove('clk-on');
      el.removeAttribute('aria-label');
      paintClock(el, null, null, -1, 1, false, RANKED_CLOCK_WARN, true);
    }
  }

  /** a potted object ball flies from its pocket into its owner's tray (when the groups are set and the slot is shown) */
  private flyToTray(n: number, p: number): void {
    if (!this.core || n === 0 || n === 8 || this.host.reducedMotion() || typeof document === 'undefined' || !this.root?.querySelector) return;
    const slot = this.root.querySelector(`.mini-balls .mb[data-n="${n}"]`);
    const P = POCKETS[p];
    if (!slot || !P || this.flying.has(n)) return;
    this.flying.add(n);
    const from = this.scene.view.toScreen(P.x, P.y);
    flyBall(this.root, from, slot, ballCss(n), () => {
      this.flying.delete(n);
      this.renderMiniBalls();
    });
  }

  private onClock(): void {
    if (!this.core) return;
    this.cancelGestures();
    timeoutFoul(this.core);
    this.saveLive();
    this.toast(`Foul: the shot clock ran out. ${this.rivalName} has ball in hand.`, 'foul');
    sfx.timeUp();
    // V24: the clock's last moment: a "Time!" stamp over the table and a buzz
    this.paintClockUi();
    if (this.root && this.els.slot) stamp(this.root, this.slotBox(), 'Time!', 'time', this.host.reducedMotion());
    this.haptic(40);
    this.phase = 'pace';
    this.pace = { t: 0, dur: 1.0, next: () => this.beginTurn() };
  }

  // ---------------------------------------------------------------- input
  private bind(): void {
    this.bindCanvas();
    this.bindHud();
    this.root.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
      if (!t) return;
      sfx.unlock();
      sfx.tap();
      this.action(t.dataset.act!);
    });
  }

  private bindCanvas(): void {
    const cv = this.els.canvas;
    cv.addEventListener('pointerdown', (e) => this.onTableDown(e));
    cv.addEventListener('pointermove', (e) => this.onTableMove(e));
    cv.addEventListener('pointerup', (e) => this.onTableUp(e));
    cv.addEventListener('pointercancel', () => this.cancelGestures());
    cv.addEventListener('lostpointercapture', (e) => {
      if (this.drag && this.drag.id === e.pointerId && (this.drag.kind === 'aim' || this.drag.kind === 'cue')) this.drag = null;
    });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener(
      'wheel',
      (e) => {
        if (this.phase !== 'aim' || !this.playerTurn()) return;
        e.preventDefault();
        this.nudge(Math.sign(e.deltaY) * (e.shiftKey ? 0.00087 : 0.0044));
      },
      { passive: false },
    );
  }

  private bindHud(): void {
    // power strip
    const strip = this.els.strip;
    strip.addEventListener('pointerdown', (e) => this.onPowerDown(e));
    strip.addEventListener('pointermove', (e) => this.onPowerMove(e));
    strip.addEventListener('pointerup', (e) => this.onPowerUp(e));
    strip.addEventListener('pointercancel', () => this.cancelPower('Shot cancelled.'));
    strip.addEventListener('lostpointercapture', (e) => {
      if (this.drag?.kind === 'power' && this.drag.id === e.pointerId) this.cancelPower('Shot cancelled.');
    });
    // spin
    const spin = this.els.spin;
    let lastTap = 0;
    spin.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      sfx.unlock();
      const now = performance.now();
      if (now - lastTap < 300) {
        this.setSpin(0, 0);
        lastTap = 0;
        spin.classList.remove('reset');
        void spin.offsetWidth;
        spin.classList.add('reset');
        return;
      }
      lastTap = now;
      spin.setPointerCapture(e.pointerId);
      this.drag = { kind: 'spin', id: e.pointerId, x0: e.clientX, y0: e.clientY, last: 0 };
      this.spinFromEvent(e);
    });
    spin.addEventListener('pointermove', (e) => {
      if (this.drag?.kind === 'spin' && this.drag.id === e.pointerId) this.spinFromEvent(e);
    });
    const endSpin = (e: PointerEvent) => {
      if (this.drag?.kind === 'spin' && this.drag.id === e.pointerId) {
        this.drag = null;
        // the first time spin is set off-centre, the tips system says how to undo it
        if (this.spinA !== 0 || this.spinB !== 0) this.host.coach?.({ t: 'spin' });
      }
    };
    spin.addEventListener('pointerup', endSpin);
    spin.addEventListener('pointercancel', endSpin);
    // fine-aim wheel: drag sideways, 0.06 degrees per pixel, ridges roll under the finger
    const wheel = this.root.querySelector('.aimwheel') as HTMLElement | null;
    if (wheel) {
      const ridges = wheel.querySelector('.aw-ridges') as HTMLElement;
      let off = 0;
      wheel.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        sfx.unlock();
        if (this.phase !== 'aim' || !this.playerTurn() || this.paused) return;
        wheel.setPointerCapture(e.pointerId);
        this.drag = { kind: 'wheel', id: e.pointerId, x0: e.clientX, y0: e.clientY, last: e.clientX };
        wheel.classList.add('on');
      });
      wheel.addEventListener('pointermove', (e) => {
        const d = this.drag;
        if (!d || d.kind !== 'wheel' || d.id !== e.pointerId) return;
        const dx = e.clientX - d.last;
        d.last = e.clientX;
        this.nudge(dx * 0.00105);
        off += dx;
        ridges.style.backgroundPositionX = `${off}px`;
      });
      const endWheel = (e: PointerEvent) => {
        if (this.drag?.kind === 'wheel' && this.drag.id === e.pointerId) this.drag = null;
        wheel.classList.remove('on');
      };
      wheel.addEventListener('pointerup', endWheel);
      wheel.addEventListener('pointercancel', endWheel);
    }
    // fine aim with hold-to-repeat
    this.root.querySelectorAll<HTMLElement>('[data-fine]').forEach((b) => {
      const dir = Number(b.dataset.fine);
      const stop = () => {
        this.fineDir = 0;
      };
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        sfx.unlock();
        this.nudge(dir * 0.0017);
        this.fineDir = dir;
        this.fineHeld = 0;
        this.fineDelay = 0.35;
        this.fineTimer = 0;
      });
      b.addEventListener('pointerup', stop);
      b.addEventListener('pointercancel', stop);
      b.addEventListener('pointerleave', stop);
    });
    // hold to speed up: the finger is captured, so sliding off the button (or the page scrolling) never drops it
    const ff = this.els.ff;
    let ffId = -1;
    const ffOff = (e?: Event) => {
      if (e && 'pointerId' in e && (e as PointerEvent).pointerId !== ffId) return;
      ffId = -1;
      this.ffHeld = false;
      this.ff = false;
    };
    ff.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      sfx.unlock();
      ffId = e.pointerId;
      try {
        ff.setPointerCapture(e.pointerId);
      } catch {
        /* a pointer that is already gone */
      }
      this.ffHeld = true;
      this.ff = true;
      if (this.ai) this.ai.skip = true;
      try {
        navigator.vibrate?.(8);
      } catch {
        /* no haptics */
      }
    });
    ff.addEventListener('pointerup', ffOff);
    ff.addEventListener('pointercancel', ffOff);
    ff.addEventListener('lostpointercapture', ffOff);
    ff.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private fineHeld = 0;
  tickFine(dt: number): void {
    if (!this.fineDir) return;
    this.fineDelay -= dt;
    if (this.fineDelay > 0) return;
    this.fineTimer += dt;
    this.fineHeld += dt;
    // holding an arrow speeds up: x1 for the first second, x2 to 2.2 s, then x3
    const gain = this.fineHeld < 1 ? 1 : this.fineHeld < 2.2 ? 2 : 3;
    while (this.fineTimer >= 0.06) {
      this.fineTimer -= 0.06;
      this.nudge(this.fineDir * 0.0017 * gain);
    }
  }

  action(act: string): void {
    switch (act) {
      case 'pause':
        this.openPause();
        break;
      case 'rules':
        this.paused = true;
        this.host.openRules();
        break;
      case 'shoot':
        this.shoot(this.power);
        break;
      case 'safety':
        if (this.phase === 'aim' && this.playerTurn() && !this.core?.rules.isBreak) {
          this.safety = !this.safety;
          this.toast(this.safety ? 'Safety on · your turn ends after this shot, even if you pot' : 'Safety off', 'good');
          this.updateHud();
        }
        break;
      case 'bank':
        if (this.phase === 'aim' && this.playerTurn() && !this.core?.rules.isBreak && !this.isOn8()) {
          this.bankOn = !this.bankOn;
          this.bankManual = false;
          this.updateCall();
          this.toast(this.bankOn ? 'Bank on · tap a pocket · the ball must hit a rail first' : 'Bank off', 'good');
          this.updateHud();
        }
        break;
      case 'guide': {
        if (this.local?.guide && this.local.setGuide) {
          // Local Versus: one guide shared by both players
          const nx = GUIDE_ORDER[(GUIDE_ORDER.indexOf(this.local.guide()) + 1) % 3];
          this.local.setGuide(nx);
          this.toast(`Guide for both players: ${cap(nx)} · ${GUIDE_NOTE[nx]}`, 'good');
          this.updateHud();
          break;
        }
        const i = GUIDE_ORDER.indexOf(this.settings().guide);
        const next = GUIDE_ORDER[(i + 1) % 3];
        this.host.setSetting('guide', next);
        const eff = this.guideMode();
        this.toast(eff !== next ? `Guide: ${cap(next)}. ${this.mode === 'ranked' ? 'Ranked' : 'This cup'} allows ${cap(eff)} at most.` : `Guide: ${cap(next)} · ${GUIDE_NOTE[next]}`, 'good');
        this.updateHud();
        break;
      }
      case 'hint':
        if (this.lesson) this.toast(this.lesson.hint, 'good');
        break;
      case 'retry':
        this.resetLesson();
        break;
      case 'skip-encounter':
        if (this.night && (this.phase === 'aim' || this.phase === 'pace')) this.confirmSkip();
        break;
      case 'skip-yes':
        this.closeSheet();
        if (this.night && this.phase !== 'roll' && this.phase !== 'stroke' && this.phase !== 'lesson-end') {
          this.phase = 'lesson-end';
          this.host.finishEncounter(false, 'Skipped. No star for this encounter.');
        }
        break;
      case 'rerack':
        if (this.phase === 'aim' || this.phase === 'pace') {
          this.balls = rack((Date.now() & 0xffffff) >>> 0);
          this.balls[0].x = HEAD_STRING - 40;
          this.lastShotPre = null;
          this.beginTurn();
        }
        break;
      case 'undo':
        if (this.lastShotPre && (this.phase === 'aim' || this.phase === 'pace')) {
          this.balls = cloneBalls(this.lastShotPre);
          this.lastShotPre = null;
          this.scene.painter.markAll();
          this.beginTurn();
        }
        break;
      case 'resume':
        this.closeSheet();
        break;
      case 'concede':
        this.closeSheet();
        this.concede();
        break;
      case 'concede-ask': {
        // conceding throws the rack away (and in Ranked is a rated loss): it needs a second, explicit tap
        const b = this.root.querySelector('[data-act="concede-ask"]') as HTMLElement | null;
        if (b) {
          b.dataset.act = 'concede';
          b.textContent = this.mode === 'ranked' ? 'Tap again to concede · rated loss' : 'Tap again to concede · no award';
          b.classList.add('confirming');
          b.focus();
        }
        break;
      }
      case 'leave':
        this.closeSheet();
        if (this.local?.onLeave) this.local.onLeave();
        else this.host.leaveMatch();
        break;
      case 'pause-rules':
        this.closeSheet();
        this.paused = true;
        this.host.openRules();
        break;
      case 'set-input-pull':
      case 'set-input-shoot':
        this.host.setSetting('input', act === 'set-input-pull' ? 'pull' : 'shoot');
        this.remount();
        break;
      case 'set-hand':
        this.host.setSetting('hand', this.settings().hand === 'right' ? 'left' : 'right');
        this.closeSheet();
        this.layout();
        this.openPause();
        break;
    }
  }

  resetLesson(keepShots = false): void {
    if (!this.lesson || this.phase === 'roll' || this.phase === 'stroke') return;
    this.balls = lessonBalls(this.lesson);
    this.lessonStep = 0;
    this.leaveMark = null;
    this.sbxGen++;
    if (!keepShots) this.nightShots = 0;
    this.scene.clearFx();
    this.scene.painter.markAll();
    this.beginTurn();
  }

  private remount(): void {
    const sheetOpen = !!this.root.querySelector('.sheet-wrap');
    const keep = { ang: this.ang, spinA: this.spinA, spinB: this.spinB };
    this.root.innerHTML = '';
    const root = this.root;
    root.innerHTML = this.hudHtml();
    const q = (sel: string) => root.querySelector(sel) as HTMLElement;
    const canvas = this.scene.canvas;
    q('.match-canvas').replaceWith(canvas);
    this.scene.setBackground(q('.table-canvas') as HTMLCanvasElement);
    this.els = {
      canvas,
      slot: q('.table-slot'),
      status: q('.status-chip'),
      strip: q('.strip'),
      fill: q('.strip .fill'),
      handle: q('.strip .handle'),
      pval: q('.pval'),
      spin: q('.spin'),
      dot: q('.spin .dot'),
      me: q('.sb-side.me'),
      them: q('.sb-side.them'),
      myBalls: q('.mini-balls.mine'),
      theirBalls: q('.mini-balls.theirs'),
      clock: q('.clock'),
      ff: q('.ff'),
      toast: q('.toast'),
      stats: q('.stats-overlay'),
      cupscore: q('.cupscore'),
    };
    this.bindHud();
    Object.assign(this, keep);
    this.layout();
    if (sheetOpen) this.openPause();
  }

  private openPause(): void {
    if (this.root.querySelector('.sheet-wrap')) return;
    this.paused = true;
    this.cancelGestures();
    const s = this.settings();
    const isRack = !!this.core;
    const wrap = document.createElement('div');
    wrap.className = 'sheet-wrap hud';
    wrap.innerHTML = `<div class="card sheet" role="dialog" aria-modal="true" aria-label="Paused">
      <h2>Paused</h2>
      <button class="btn btn-primary" data-act="resume">Resume</button>
      <button class="btn btn-secondary" data-act="pause-rules">Rules</button>
      <div class="set-row"><label>Controls</label><div class="seg"><button class="${s.input === 'pull' ? 'on' : ''}" data-act="set-input-pull">Pull strip</button><button class="${s.input === 'shoot' ? 'on' : ''}" data-act="set-input-shoot">Power + Shoot</button></div></div>
      <div class="set-row"><label>Controls side</label><div class="seg"><button class="${s.hand === 'left' ? 'on' : ''}" data-act="${s.hand === 'left' ? 'noop' : 'set-hand'}" aria-pressed="${s.hand === 'left'}">Left</button><button class="${s.hand === 'right' ? 'on' : ''}" data-act="${s.hand === 'right' ? 'noop' : 'set-hand'}" aria-pressed="${s.hand === 'right'}">Right</button></div></div>
      ${this.local ? `<button class="btn btn-ghost" data-act="leave">${esc(this.local.leaveLabel ?? 'Leave')}</button>${this.versus && this.core && !this.core.result ? `<button class="btn btn-ghost btn-concede" data-act="concede-ask">${esc(this.nameOf(this.core.rules.turn))} concedes the rack</button>` : ''}` : isRack && this.mode === 'ranked' ? `<button class="btn btn-ghost" data-act="leave">${this.core && this.core.shotNo === 0 ? 'Leave · no loss, pairing kept' : 'Leave · rack stays saved'}</button><button class="btn btn-ghost btn-concede" data-act="concede-ask">Concede · counts as a rated loss</button>` : isRack ? `<button class="btn btn-ghost" data-act="leave">Leave · rack stays saved</button><button class="btn btn-ghost btn-concede" data-act="concede-ask">Concede rack · no award</button>` : `<button class="btn btn-ghost" data-act="leave">${this.mode === 'academy' ? 'Back to Academy' : this.mode === 'night' ? 'Leave · this Night resumes later' : this.sandbox?.leaveLabel ?? 'Leave practice'}</button>`}
    </div>`;
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) this.closeSheet();
    });
    this.root.appendChild(wrap);
    (wrap.querySelector('[data-act="resume"]') as HTMLElement).focus();
  }

  closeSheet(): void {
    this.root.querySelector('.sheet-wrap')?.remove();
    this.paused = false;
  }

  resumeFromOverlay(): void {
    this.paused = false;
  }

  private concede(): void {
    if (!this.core || !this.live || this.core.result) {
      this.pendingConcede = false;
      return;
    }
    if (this.phase === 'roll' || this.phase === 'stroke') {
      // never drop the tap: the sheet is already closed, so finish the concede when the shot ends
      this.pendingConcede = true;
      this.toast('Conceding as soon as this shot ends.', 'good');
      return;
    }
    this.pendingConcede = false;
    // Local Versus: the player at the table concedes; everywhere else the player concedes to the rival
    this.core.result = { winner: this.versus ? (this.core.rules.turn === 0 ? 1 : 0) : 1, reason: 'conceded', selfInflicted: true, breakAndRun: false };
    this.ai = null;
    this.aiToken++;
    this.endRack();
  }

  private playerTurn(): boolean {
    // a held table (handoff card, rival intro) and the moment after Continue take no aim or shot input
    if (this.held || performance.now() < this.inputAfter) return false;
    return !this.core || this.isHuman(this.core.rules.turn);
  }

  private toTable(e: PointerEvent): { x: number; y: number; inside: boolean } {
    const r = this.els.canvas.getBoundingClientRect();
    const X = e.clientX - r.left;
    const Y = e.clientY - r.top;
    const o = this.scene.view.outer();
    const m = 24;
    const inside = X >= o.x - m && X <= o.x + o.w + m && Y >= o.y - m && Y <= o.y + o.h + m;
    const p = this.scene.view.toTable(X, Y);
    return { ...p, inside };
  }

  private onTableDown(e: PointerEvent): void {
    sfx.unlock();
    if (this.paused) return;
    if (this.phase === 'ai' && this.ai) {
      this.ai.skip = true;
      return;
    }
    // tap during the rival's practice stroke: go straight to the real one
    if (this.phase === 'stroke' && this.stroke?.ai) {
      if (this.stroke.t < this.stroke.prac) this.stroke.t = this.stroke.prac;
      return;
    }
    if (this.phase === 'pace' && this.pace) {
      this.pace.t = Math.max(this.pace.t, this.pace.dur - 0.05);
      return;
    }
    if (this.phase !== 'aim' || !this.playerTurn() || this.drag) return;
    const p = this.toTable(e);
    if (!p.inside) return;
    // pocket call has priority when a call is active
    if (this.isOn8() || this.bankOn) {
      const pk = this.pocketAt(p.x, p.y);
      if (pk >= 0) {
        if (this.isOn8()) {
          this.pocket8 = pk;
          this.pocket8Manual = true;
        } else {
          this.bankPocket = pk;
          this.bankManual = true;
        }
        sfx.tap();
        this.updateHud();
        return;
      }
    }
    const c = this.balls[0];
    const s = this.scene.view.s;
    if (this.bihActive() && Math.hypot(p.x - c.x, p.y - c.y) < Math.max(2.4 * R, 30 / s)) {
      this.els.canvas.setPointerCapture(e.pointerId);
      this.drag = { kind: 'cue', id: e.pointerId, x0: e.clientX, y0: e.clientY, last: 0 };
      return;
    }
    this.els.canvas.setPointerCapture(e.pointerId);
    const fine = e.pointerType === 'mouse' && (e.shiftKey || e.button === 2);
    const a = Math.atan2(p.y - c.y, p.x - c.x);
    // pool-game aiming: touching never jumps the cue; dragging rotates it relative to the finger,
    // and a quick tap (no drag) aims straight at the tapped ball or spot
    this.drag = { kind: 'aim', id: e.pointerId, x0: e.clientX, y0: e.clientY, last: a, fine, t0: performance.now(), moved: 0, lx: e.clientX, ly: e.clientY, lt: performance.now() };
  }

  private onTableMove(e: PointerEvent): void {
    if (!this.drag || this.drag.id !== e.pointerId) return;
    const p = this.toTable(e);
    if (this.drag.kind === 'cue') {
      this.moveCueBall(p.x, p.y);
      return;
    }
    if (this.drag.kind === 'aim') {
      const d0 = this.drag;
      const c = this.balls[0];
      const a = Math.atan2(p.y - c.y, p.x - c.x);
      const now = performance.now();
      const px = Math.hypot(e.clientX - (d0.lx ?? e.clientX), e.clientY - (d0.ly ?? e.clientY));
      d0.moved = (d0.moved ?? 0) + px;
      const fine = d0.fine || (e.pointerType === 'mouse' && e.shiftKey);
      let d = a - d0.last;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      // close to the cue ball the angle swings fast; keep a usable minimum lever
      const lever = Math.hypot(p.x - c.x, p.y - c.y) * this.scene.view.s;
      if (lever < 36) d *= lever / 36;
      // slow, deliberate drags are finer (precision mode), quick swipes turn the cue 1:1
      // speed is smoothed (about 60 ms) so the gain does not jump between pointer events: the cue turns at an even rate
      const dt = Math.max(1, now - (d0.lt ?? now));
      const raw = px / dt;
      const k = Math.min(1, dt / 60);
      const speed = (d0.spd = d0.spd === undefined ? raw : d0.spd + (raw - d0.spd) * k);
      const gain = fine ? 0.15 : speed < 0.12 ? 0.35 : speed < 0.35 ? 0.35 + ((speed - 0.12) / 0.23) * 0.65 : 1;
      if ((d0.moved ?? 0) > 4 && d !== 0) this.setAim(this.ang + d * gain);
      d0.last = a;
      d0.lx = e.clientX;
      d0.ly = e.clientY;
      d0.lt = now;
    }
  }

  private onTableUp(e: PointerEvent): void {
    if (!this.drag || this.drag.id !== e.pointerId) return;
    const d0 = this.drag;
    if (d0.kind === 'aim' && (d0.moved ?? 0) < 9 && performance.now() - (d0.t0 ?? 0) < 400 && this.phase === 'aim') {
      // tap to aim: a ball near the tap gets aimed at dead centre, otherwise the tapped spot
      const p = this.toTable(e);
      const c = this.balls[0];
      let best = -1;
      let bd = Math.max(2.2 * R, 22 / this.scene.view.s);
      for (const b of this.balls) {
        if (!b.on || b.n === 0) continue;
        const dd = Math.hypot(b.x - p.x, b.y - p.y);
        if (dd < bd) {
          bd = dd;
          best = b.n;
        }
      }
      const tx = best >= 0 ? this.balls[best].x : p.x;
      const ty = best >= 0 ? this.balls[best].y : p.y;
      if (Math.hypot(tx - c.x, ty - c.y) > R) {
        this.setAim(Math.atan2(ty - c.y, tx - c.x));
        sfx.tap();
      }
    }
    if (d0.kind === 'cue' || d0.kind === 'aim') this.drag = null;
    this.bihWant = null;
  }

  private pocketAt(x: number, y: number): number {
    for (let i = 0; i < POCKETS.length; i++) {
      const P = POCKETS[i];
      if (Math.hypot(x - P.x, y - P.y) < 44 || Math.hypot(x - P.mx, y - P.my) < 34) return i;
    }
    return -1;
  }

  private moveCueBall(x: number, y: number): void {
    let p: { x: number; y: number };
    if (this.local?.zone) ({ x, y } = this.clampZone(x, y));
    if (this.core) {
      p = placeCueBall(this.core, x, y);
    } else {
      const kitchen = this.lesson?.place === 'kitchen';
      const others = this.balls.map((b) => (b.n === 0 ? { ...b, on: false } : b));
      p = canPlace(others, x, y, kitchen) ? { x, y } : nearestFree(others, x, y, kitchen);
      Object.assign(this.balls[0], { x: p.x, y: p.y, on: true, pk: -1, vx: 0, vy: 0, ux: 0, uy: 0, es: 0 });
    }
    // show where the finger is when that spot is illegal, so the snap is obvious and recoverable
    this.bihWant = Math.hypot(p.x - x, p.y - y) > 6 ? { x, y } : null;
    this.guideCache = null;
    this.updateCall();
  }

  /** Break Lab: keep a requested cue ball spot inside the preset's allowed circle */
  private clampZone(x: number, y: number): { x: number; y: number } {
    const z = this.local?.zone;
    if (!z) return { x, y };
    const d = Math.hypot(x - z.x, y - z.y);
    if (d <= z.r) return { x, y };
    if (z.r <= 0 || d === 0) return { x: z.x, y: z.y };
    return { x: z.x + ((x - z.x) * z.r) / d, y: z.y + ((y - z.y) * z.r) / d };
  }

  setAim(a: number): void {
    this.ang = a;
    this.aimMoved = true;
    if (!this.aimedSent && this.phase === 'aim') {
      this.aimedSent = true;
      this.host.coach?.({ t: 'aimed' });
    }
    this.guideCache = null;
    const p8 = this.pocket8;
    const pb = this.bankPocket;
    this.updateCall();
    // the HUD only shows the called pocket: leave it alone unless that changed
    if (this.pocket8 !== p8 || this.bankPocket !== pb) this.updateCallHud();
  }

  nudge(d: number): void {
    if (this.phase !== 'aim' || !this.playerTurn() || this.paused) return;
    this.setAim(this.ang + d);
  }

  private onPowerDown(e: PointerEvent): void {
    e.preventDefault();
    sfx.unlock();
    if (this.phase !== 'aim' || !this.playerTurn() || this.paused || this.drag) return;
    this.els.strip.setPointerCapture(e.pointerId);
    this.stripLenCache = 0;
    this.drag = { kind: 'power', id: e.pointerId, x0: e.clientX, y0: e.clientY, last: e.clientY, t0: performance.now(), moved: 0 };
    this.milestone = 0;
    if (this.settings().input === 'shoot') this.setPowerFromY(e.clientY);
    this.updatePower();
  }

  private onPowerMove(e: PointerEvent): void {
    const d = this.drag;
    if (!d || d.kind !== 'power' || d.id !== e.pointerId) return;
    d.last = e.clientY;
    if (this.settings().input === 'shoot') {
      this.setPowerFromY(e.clientY);
    } else {
      // wrong-axis gestures and backing off to the top cancel the pull
      const side = Math.abs(e.clientX - d.x0);
      d.cancel = side > 70 || this.dragPower() < 0.03;
      d.moved = Math.max(d.moved ?? 0, this.dragPower());
      // a short tick as the pull crosses 25, 50, 75 and 100 % (a longer one at the top)
      const ms = d.cancel ? 0 : powerMilestone(this.dragPower());
      if (ms !== this.milestone) {
        if (ms > this.milestone) this.haptic(ms === 4 ? 14 : 6);
        this.milestone = ms;
      }
    }
    this.updatePower();
  }

  private onPowerUp(e: PointerEvent): void {
    const d = this.drag;
    if (!d || d.kind !== 'power' || d.id !== e.pointerId) return;
    this.drag = null;
    if (this.settings().input === 'pull') {
      const p = this.pullPower(e.clientY, d);
      const side = Math.abs(e.clientX - d.x0);
      const intent = pullIntent(p, performance.now() - (d.t0 ?? 0), d.moved ?? 0, !!d.cancel || side > 70);
      if (intent === 'slip') {
        // a brief graze of the strip is not a shot: say so, and keep the aim
        this.toast('Pull down further to shoot', 'good');
        this.flick('slip', p);
      } else if (intent === 'shoot') {
        this.power = p;
        // stroke forward from the pull the player sees (never a jump back on release)
        this.releasePull = this.scene.shownPull > 0 ? this.scene.shownPull : 6 + 70 * p;
        this.shoot(p);
        this.releasePull = -1;
      } else if (p > 0.005) {
        this.toast('Pull cancelled · pull down, then let go to shoot', 'good');
        this.flick('cancel', p);
      }
    }
    this.updatePower();
  }

  private milestone = 0;
  /** one-shot strip cue for a cancelled or slipped pull: the fill drops back with a short red/grey wipe */
  private flick(kind: 'cancel' | 'slip', p: number): void {
    const st = this.els.strip;
    if (!st || this.host.reducedMotion()) return;
    const echo = st.querySelector<HTMLElement>('.echo');
    if (echo) echo.style.height = `${Math.round(Math.max(0.04, p) * this.stripLen())}px`;
    st.dataset.flick = kind;
    st.classList.remove('flick');
    void st.offsetWidth;
    st.classList.add('flick');
    clearTimeout(this.flickTimer);
    this.flickTimer = window.setTimeout(() => st.classList.remove('flick'), 360);
  }
  private flickTimer = 0;
  /** strip length in CSS px, measured once per layout / gesture (a rect read every frame forced a layout after each HUD write) */
  private stripLenCache = 0;
  private stripLen(): number {
    if (this.stripLenCache > 0) return this.stripLenCache;
    const r = this.els.strip.getBoundingClientRect();
    return (this.stripLenCache = Math.max(60, r.height - 22));
  }
  private pullPower(clientY: number, from?: { y0: number }): number {
    const d = from ?? this.drag;
    const y0 = d ? d.y0 : clientY;
    return Math.max(0, Math.min(1, (clientY - y0) / this.stripLen()));
  }
  private dragPower(): number {
    const d = this.drag;
    if (!d || d.kind !== 'power') return 0;
    if (this.settings().input === 'shoot') return this.power;
    return this.pullPower(d.last);
  }
  private setPowerFromY(clientY: number): void {
    const r = this.els.strip.getBoundingClientRect();
    this.power = Math.max(0.02, Math.min(1, (clientY - r.top - 11) / this.stripLen()));
  }

  private cancelPower(msg?: string): void {
    if (this.drag?.kind === 'power') {
      const had = this.settings().input === 'pull' && this.dragPower() > 0.03;
      this.drag = null;
      if (had && msg) this.toast(msg, 'good');
      this.updatePower();
    }
  }

  /** Cancel uncommitted aim, power and placement gestures. Never fires a shot. */
  cancelGestures(msg?: string): void {
    this.cancelPower(msg);
    this.drag = null;
    this.fineDir = 0;
    this.ff = this.ffHeld;
  }

  private spinFromEvent(e: PointerEvent): void {
    const r = this.els.spin.getBoundingClientRect();
    const rad = r.width * 0.38;
    let a = (e.clientX - (r.left + r.width / 2)) / rad;
    let b = -(e.clientY - (r.top + r.height / 2)) / rad;
    const l = Math.hypot(a, b);
    if (l > 1) {
      a /= l;
      b /= l;
    }
    this.setSpin(Math.round(a * 20) / 20, Math.round(b * 20) / 20);
  }

  setSpin(a: number, b: number): void {
    this.spinA = Math.max(-1, Math.min(1, a));
    this.spinB = Math.max(-1, Math.min(1, b));
    this.guideCache = null;
    this.updateSpinHud();
  }

  // ---------------------------------------------------------------- keys
  onKey(e: KeyboardEvent, down: boolean): boolean {
    if (this.paused || (this.held && this.local)) return false;
    const k = e.key;
    if (!down) {
      if (k === ' ' || k === 'Enter') this.ff = this.ffHeld = false;
      return false;
    }
    const aim = this.phase === 'aim' && this.playerTurn();
    if (k === ' ' || k === 'Enter') {
      if (e.repeat) {
        if (!aim) this.ff = this.ffHeld = true;
        return true;
      }
      if (aim) {
        if (this.aimMoved) this.shoot(this.power);
        else this.toast('Aim first: drag on the table or use the arrow keys.', 'good');
      } else {
        this.ff = this.ffHeld = true;
        if (this.ai) this.ai.skip = true;
      }
      return true;
    }
    if (k === 'Escape') {
      if (this.root.querySelector('.sheet-wrap')) this.closeSheet();
      else this.openPause();
      return true;
    }
    if (!aim) return false;
    const fine = e.shiftKey;
    switch (k) {
      case 'ArrowLeft':
        this.nudge(-(fine ? 0.00035 : 0.00175));
        return true;
      case 'ArrowRight':
        this.nudge(fine ? 0.00035 : 0.00175);
        return true;
      case 'ArrowUp':
        this.power = Math.min(1, this.power + 0.05);
        this.updatePower();
        return true;
      case 'ArrowDown':
        this.power = Math.max(0.05, this.power - 0.05);
        this.updatePower();
        return true;
      case 'w':
      case 'W':
        this.setSpin(this.spinA, this.spinB + 0.15);
        return true;
      case 's':
      case 'S':
        this.setSpin(this.spinA, this.spinB - 0.15);
        return true;
      case 'a':
      case 'A':
        this.setSpin(this.spinA - 0.15, this.spinB);
        return true;
      case 'd':
      case 'D':
        this.setSpin(this.spinA + 0.15, this.spinB);
        return true;
      case 'r':
      case 'R':
        this.setSpin(0, 0);
        return true;
      case 'g':
      case 'G':
        this.action('guide');
        return true;
    }
    if (/^[1-6]$/.test(k) && (this.isOn8() || this.bankOn)) {
      const pk = Number(k) - 1;
      if (this.isOn8()) {
        this.pocket8 = pk;
        this.pocket8Manual = true;
      } else {
        this.bankPocket = pk;
        this.bankManual = true;
      }
      this.updateHud();
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- hud
  updateHud(): void {
    if (!this.root || !this.els.status) return;
    const c = this.core;
    const st = this.els.status;
    let text = '';
    let foul = false;
    const playerAim = this.phase === 'aim' && this.playerTurn();
    if (c && this.versus) {
      // Local Versus: every line names the player; the active side is also marked in the scoreboard
      const side = c.rules.turn;
      const nm = this.nameOf(side);
      const g = c.rules.groups[side];
      const grp = g ? (g === 'solid' ? 'Solids' : 'Stripes') : 'Open table';
      if (this.held) text = `Pass to ${nm}`;
      else if (this.phase === 'roll' || this.phase === 'pace' || this.phase === 'stroke') text = `${nm} · shot in play`;
      else if (playerAim) {
        if (c.rules.isBreak) text = `${nm} breaks · place the cue ball`;
        else if (c.rules.bih !== 'none') text = `${nm} · ball in hand`;
        else if (this.isOn8()) text = this.pocket8 >= 0 ? `${nm} on the 8 · ${this.pocketName(this.pocket8)} called` : `${nm} on the 8 · tap a pocket`;
        else if (this.bankOn) text = this.bankPocket >= 0 ? `${nm} · bank, ${this.pocketName(this.bankPocket)} pocket` : `${nm} · bank: tap a pocket`;
        else if (this.safety) text = `${nm} · ${grp} · safety on`;
        else text = `${nm} · ${grp}`;
      }
      if (this.phase === 'done') text = c.result ? `${this.nameOf(c.result.winner)} wins the rack` : 'Rack over';
      this.els.me?.classList.toggle('active', side === 0 && this.phase !== 'done');
      this.els.them?.classList.toggle('active', side === 1 && this.phase !== 'done');
      this.els.me?.setAttribute('aria-current', String(side === 0 && this.phase !== 'done'));
      this.els.them?.setAttribute('aria-current', String(side === 1 && this.phase !== 'done'));
      this.renderMiniBalls();
      if (this.els.cupscore) this.els.cupscore.textContent = this.local!.score?.() ?? '';
    } else if (c) {
      const g = c.rules.groups[0];
      const grp = g ? (g === 'solid' ? 'Solids' : 'Stripes') : 'Open table';
      if (this.phase === 'ai' || this.phase === 'ai-move' || (this.phase === 'stroke' && this.stroke?.ai)) text = `${this.rivalName} is thinking · tap to skip`;
      else if (this.phase === 'roll' || this.phase === 'pace') text = c.rules.turn === 0 ? `${grp} · your shot` : `${this.rivalName}'s shot`;
      else if (playerAim) {
        if (c.rules.isBreak) text = 'Your break · place the cue ball';
        else if (c.rules.bih !== 'none') text = c.rules.bih === 'kitchen' ? 'Ball in hand · behind the line' : 'Ball in hand · place the cue ball';
        else if (this.isOn8()) text = this.pocket8 >= 0 ? `On the 8 · ${this.pocketName(this.pocket8)} called` : 'On the 8 · tap a pocket to call it';
        else if (this.bankOn) text = this.bankPocket >= 0 ? `Bank · ${this.pocketName(this.bankPocket)} pocket` : 'Bank · tap a pocket to call it';
        else if (this.safety) text = `${grp} · safety on`;
        else text = `${grp} · your shot`;
      }
      if (this.phase === 'done') text = c.result?.winner === 0 ? 'Rack won!' : `${this.rivalName} wins the rack`;
      this.els.me?.classList.toggle('active', c.rules.turn === 0 && this.phase !== 'done');
      this.els.them?.classList.toggle('active', c.rules.turn === 1 && this.phase !== 'done');
      this.renderMiniBalls();
      if (this.els.cupscore && this.live?.cupId) {
        const run = this.host.save().cupRun;
        this.els.cupscore.textContent = run ? `${run.wins} – ${run.losses}` : '';
      }
    } else if (this.lesson) {
      if (this.night) {
        const ns = this.root.querySelector('.night-shots');
        if (ns) ns.textContent = this.shotsLabel();
      }
      if (this.phase !== 'aim') text = 'Watching the shot…';
      else if (this.isOn8()) text = this.pocket8 >= 0 ? `${this.pocketName(this.pocket8)} called · tap a pocket to change` : 'Tap a pocket to call the 8';
      else if (this.bihActive()) text = 'Ball in hand: drag the cue ball behind the line';
      // the objective is already in the card above (or Velvet's slot): the status line just says whose move it is
      else text = lessonSteps(this.lesson) > 1 ? `Shot ${this.lessonStep + 1} of ${lessonSteps(this.lesson)} · your shot` : 'Your shot · drag to aim, pull to shoot';
    } else {
      text = this.phase === 'aim' ? 'Practice · drag the cue ball anywhere' : 'Rolling…';
    }
    if (this.local?.kind === 'breaklab' && this.phase === 'lesson-end') text = 'Break settled · see the read-out';
    // accent per state (your turn / ball in hand / rival / shot rolling): presentation only, read by hud-polish.css
    const kind = this.phase === 'done' || this.phase === 'lesson-end'
      ? 'done'
      : this.phase === 'ai' || this.phase === 'ai-move' || (this.phase === 'stroke' && this.stroke?.ai) || (c && !this.versus && (this.phase === 'roll' || this.phase === 'pace') && c.rules.turn !== 0)
      ? 'opp'
      : this.phase === 'roll' || this.phase === 'pace' || this.phase === 'stroke'
      ? 'roll'
      : playerAim && ((c && c.rules.bih !== 'none') || (!c && this.bihActive()))
      ? 'bih'
      : 'you';
    if (st.dataset.k !== kind) {
      st.dataset.k = kind;
      // V24: a new state (your turn, the rival's, a shot in play) slides in like a message
      if (!this.announcing) st.dataset.ann = st.dataset.ann === 'a' ? 'b' : 'a';
    }
    if (!this.announcing) {
      st.textContent = text;
      st.classList.toggle('foul', foul);
    }
    const tb = this.root.querySelector('.turn-badge') as HTMLElement | null;
    if (tb && c) {
      const mine = c.rules.turn === 0;
      // compact on purpose: the name lives in the scoreboard (and the active side is lit), so the badge never grows with it
      const [t, short, full] = this.phase === 'done' ? ['Rack over', 'Over', 'Rack over'] : this.versus ? [mine ? '\u25C0 Turn' : 'Turn \u25B6', mine ? '\u25C0' : '\u25B6', `${this.nameOf(c.rules.turn)}'s turn`] : mine ? ['Your turn', 'You', 'Your turn'] : ['Their turn', 'Them', `${this.rivalName}'s turn`];
      if (tb.dataset.k !== t) {
        tb.dataset.k = t;
        tb.innerHTML = `<span class="tb-l">${t}</span><span class="tb-s" aria-hidden="true">${short}</span>`;
        tb.setAttribute('aria-label', full);
        tb.title = full;
      }
      tb.classList.toggle('them', !mine);
    }
    // toggles
    // V10 HUD: toggles expose their state (aria-pressed), written only when it changes
    for (const [act, on] of [['safety', this.safety], ['bank', this.bankOn]] as const) {
      const tg = this.root.querySelector(`[data-act="${act}"]`);
      if (tg && tg.getAttribute('aria-pressed') !== String(on)) {
        tg.classList.toggle('on', on);
        tg.setAttribute('aria-pressed', String(on));
      }
    }
    const gb = this.root.querySelector('[data-act="guide"]');
    if (gb) {
      // the label names the control and its state ("Guide: Full"), so it never reads like an action
      const label = `Guide: ${cap(this.guideMode())}`;
      const gm = this.guideMode();
      if ((gb as HTMLElement).dataset.g !== gm) (gb as HTMLElement).dataset.g = gm;
      const sp = gb.querySelector('span');
      if (sp) {
        if (sp.textContent !== label) sp.textContent = label;
        if (gb.getAttribute('aria-label') !== label) gb.setAttribute('aria-label', label);
      } else if (gb.textContent !== label) gb.textContent = label;
    }
    // available through the rival's whole turn and while a shot plays; the player's own aim ends a hold
    const humanAim = this.phase === 'aim' && (!this.core || this.isHuman(this.core.rules.turn));
    const live = this.phase === 'roll' || this.phase === 'ai' || this.phase === 'ai-move' || this.phase === 'pace' || this.phase === 'stroke' || (this.phase === 'aim' && !humanAim);
    if (humanAim || this.phase === 'done' || this.phase === 'lesson-end') this.ffHeld = false;
    const ffShow = live && !humanAim && (this.phase !== 'stroke' || !!this.stroke?.ai || this.ffHeld);
    this.els.ff.classList.toggle('show', ffShow || this.ffHeld);
    // a hidden button can no longer be released by the finger: let go for it
    if (!ffShow && !this.ffHeld) this.ff = false;
    else if (!this.ffHeld && this.ff && humanAim) this.ff = false;
    // the power strip, spin ball and fine-aim row rest (dimmed in CSS) while a shot plays or the rival is at the table
    const hudState = playerAim && !this.held ? 'aim' : 'wait';
    if (this.root.dataset.hud !== hudState) this.root.dataset.hud = hudState;
    const shootBtn = this.root.querySelector('[data-act="shoot"]') as HTMLButtonElement | null;
    if (shootBtn) shootBtn.disabled = !playerAim;
    this.updatePower();
    this.updateSpinHud();
  }

  private updateCallHud(): void {
    if (this.isOn8() || this.bankOn) this.updateHud();
  }

  /** balls already shown in each tray (so only a freshly pocketed ball plays its drop-in) */
  private trayShown: [Set<number>, Set<number>] = [new Set(), new Set()];
  private renderMiniBalls(): void {
    const c = this.core;
    if (!c || !this.els.myBalls) return;
    const draw = (el: HTMLElement, side: 0 | 1) => {
      const g = c.rules.groups[side];
      let html = '';
      if (!g) {
        for (let i = 0; i < 7; i++) html += `<i class="mb slot"></i>`;
        this.trayShown[side] = new Set();
      } else {
        // a ball still flying to the tray keeps its slot empty until it lands (then it drops in)
        const slots = traySlots(g, (n) => this.balls[n].on || this.flying.has(n), this.trayShown[side]);
        for (const t of slots) html += `<i class="mb slot${t.filled ? ` in${t.striped ? ' st' : ''}${t.fresh ? ' fresh' : ''}` : ''}" data-n="${t.n}" style="--bc:${t.color}"></i>`;
        const left = slots.filter((t) => !t.filled).length;
        html += `<b class="left tnum" aria-label="${left} ${g === 'solid' ? 'solids' : 'stripes'} left">${left === 0 ? '8' : left}</b>`;
        this.trayShown[side] = new Set(slots.filter((t) => t.filled).map((t) => t.n));
      }
      // 'fresh' only differs on the render that follows a pocket, so it never rewrites a tray that is mid drop-in
      const key = html.split(' fresh').join('');
      if (el.dataset.k !== key) {
        el.dataset.k = key;
        el.innerHTML = html;
      }
    };
    draw(this.els.myBalls, 0);
    draw(this.els.theirBalls, 1);
  }

  private pStep = -1;
  private pPx = -1;
  private updatePower(): void {
    const fill = this.els.fill;
    if (!fill) return;
    const pull = this.settings().input === 'pull';
    const d = this.drag?.kind === 'power' ? this.drag : null;
    const p = pull ? (d ? this.dragPower() : 0) : this.power;
    const len = this.stripLen();
    const strip = this.els.strip;
    // writes only when the pixel position changes: pointermove runs faster than the screen refreshes
    const px = Math.round(p * len);
    if (px !== this.pPx) {
      this.pPx = px;
      fill.style.height = `${px}px`;
      this.els.handle.style.transform = `translateY(${px}px)`;
    }
    // the fill is painted against the whole strip, so each colour always means the same power
    if (this.pStepLen !== len) {
      this.pStepLen = len;
      strip.style.setProperty('--len', `${len}px`);
    }
    const step = powerStep(p);
    if (step !== this.pStep) {
      this.pStep = step;
      // on the .power wrapper so the strip's handle glow and the % readout below it share one colour
      (strip.parentElement ?? strip).style.setProperty('--pc', powerColor(step));
      // V23: the charge glow ramps with the pull (read by hud-polish.css; one write per 5 % step)
      strip.style.setProperty('--pw', String(step / 20));
    }
    strip.classList.toggle('hot', p > 0.8);
    strip.classList.toggle('act', p > 0.005);
    // V23: the charge glow and full-power shimmer belong to a live pull (in Power + Shoot the preset power never clears)
    strip.classList.toggle('drag', !!d);
    strip.classList.toggle('cancel', !!d?.cancel && pull);
    const vn = String(Math.round(p * 100));
    if (strip.getAttribute('aria-valuenow') !== vn) strip.setAttribute('aria-valuenow', vn);
    if (!this.hpEl?.isConnected) this.hpEl = this.els.handle.querySelector<HTMLElement>('.hp');
    const hp = this.hpEl;
    const ht = d?.cancel && pull ? '\u00d7' : String(Math.round(p * 100));
    if (hp && hp.textContent !== ht) hp.textContent = ht;
    // one power label: the strip says "Power"; the value only shows while pulling (no extra "Pull" word)
    const pv = d && pull ? (d.cancel ? 'Cancel' : `${Math.round(p * 100)}%`) : pull ? '' : `${Math.round(this.power * 100)}%`;
    if (this.els.pval.textContent !== pv) this.els.pval.textContent = pv;
  }
  private pStepLen = 0;
  private hpEl: HTMLElement | null = null;

  private updateSpinHud(): void {
    const dot = this.els.dot;
    if (!dot) return;
    // the contact dot travels inside the zone ring: the unit disc the spin is clamped to (|a,b| <= 1)
    const r = 15;
    dot.style.transform = `translate(${this.spinA * r}px, ${-this.spinB * r}px)`;
    const off = Math.abs(this.spinA) + Math.abs(this.spinB) > 0.05;
    if (this.els.spin.classList.contains('set') !== off) this.els.spin.classList.toggle('set', off);
    const lbl = this.els.spin.querySelector('.slbl');
    const name = spinLabel(this.spinA, this.spinB);
    if (lbl && lbl.textContent !== (name || 'Spin')) {
      lbl.textContent = name || 'Spin';
      // the strike point in words for screen readers: "Spin: top-left, medium. Double tap to reset"
      this.els.spin.setAttribute('aria-label', name ? `Spin: ${name.toLowerCase()}, ${spinStrength(this.spinA, this.spinB)}. Drag to change, double tap to reset` : 'Spin: centre. Drag to set where the cue hits; double tap to reset');
    }
  }

  private toastTimer = 0;
  toast(msg: string, kind: 'foul' | 'good' = 'good'): void {
    this.announce(msg, kind);
  }
  /** One-line explanations live in the reserved status slot outside the felt. */
  announce(msg: string, kind: 'foul' | 'good' = 'good'): void {
    const st = this.els.status;
    if (!st) return;
    this.announcing = true;
    st.textContent = msg;
    st.classList.toggle('foul', kind === 'foul');
    st.classList.toggle('good', kind === 'good');
    st.classList.add('announce');
    // V24: each message slides in (the flip restarts the animation without a reflow)
    st.dataset.ann = st.dataset.ann === 'a' ? 'b' : 'a';
    // a real-rack coach tip floats over the top of the table: a rule or foul line outranks it
    const tip = this.root.querySelector<HTMLElement>('.coach-bubble');
    if (tip && tip.offsetTop + tip.offsetHeight > st.getBoundingClientRect().top - this.root.getBoundingClientRect().top + 1) tip.remove();
    clearTimeout(this.announceTimer);
    this.announceTimer = window.setTimeout(() => {
      this.announcing = false;
      st.classList.remove('announce', 'foul', 'good');
      this.updateHud();
    }, kind === 'foul' ? 3400 : 2600);
  }

  private haptic(ms: number): void {
    if (this.settings().haptics && navigator.vibrate) {
      try {
        navigator.vibrate(ms);
      } catch {
        /* unsupported */
      }
    }
  }

  // ---------------------------------------------------------------- lifecycle
  /** a feature overlay (rival intro) holding the table; independent of app-level suspend */
  private held = false;
  hold(on: boolean): void {
    if (on) this.cancelGestures();
    else if (this.held) {
      // the gesture that released the hold (Continue) is consumed: nothing aims or fires for a moment
      this.cancelGestures();
      this.inputAfter = performance.now() + 250;
      setTimeout(() => this.updateHud(), 270);
    }
    this.held = on;
    this.updateHud();
  }
  get isHeld(): boolean {
    return this.held;
  }
  /**
   * V22: the table is at rest and nothing on it can change without input: the player's own aim, no gesture, and
   * the scene has skipped (nothing new to draw) for half a second. The app's frame loop may sleep while this holds.
   */
  restful(): boolean {
    if (this.suspended || this.held || this.phase !== 'aim' || this.drag || !this.scene) return false;
    if (this.core && !this.isHuman(this.core.rules.turn)) return false;
    return this.scene.idleFrames >= 30;
  }

  suspend(on: boolean): void {
    if (on) this.cancelGestures();
    this.suspended = on;
  }

  /** Clock text and performance overlay are refreshed a few times a second, not every frame. */
  slowTick(dt: number): void {
    this.tickFine(dt);
    this.statsT += dt;
    if (this.statsT < 0.25) return;
    this.statsT = 0;
    this.paintClockUi();
    if (this.settings().showStats && this.els.stats) {
      const f = [...this.frameTimes].sort((a, b) => a - b);
      const med = f[Math.floor(f.length / 2)] ?? 0;
      const p95 = f[Math.floor(f.length * 0.95)] ?? 0;
      this.els.stats.textContent = `frame ${med.toFixed(1)} / p95 ${p95.toFixed(1)} ms\nlong>50ms ${this.longFrames}\n${this.phase} dpr ${this.scene.dpr.toFixed(2)}`;
    }
  }

  /**
   * Re-fit the table whenever its slot changes size without a window resize (a wrapped status line,
   * browser toolbars sliding in or out): otherwise the table keeps the old size and its bottom pockets
   * slide under the controls.
   */
  private slotWatch: { el: Element; ro: ResizeObserver; w: number; h: number; raf: number } | null = null;
  private watchSlot(r: DOMRect): void {
    const el = this.els.slot;
    let sw = this.slotWatch;
    if (sw && sw.el !== el) {
      sw.ro.disconnect();
      cancelAnimationFrame(sw.raf);
      sw = this.slotWatch = null;
    }
    if (typeof ResizeObserver === 'undefined') return;
    if (!sw) {
      const ro = new ResizeObserver(() => {
        const w0 = this.slotWatch;
        if (!w0 || w0.raf) return;
        w0.raf = requestAnimationFrame(() => {
          w0.raf = 0;
          if (!this.slotWatch || this.slotWatch !== w0) return;
          const b = w0.el.getBoundingClientRect();
          if (Math.abs(b.width - w0.w) > 0.5 || Math.abs(b.height - w0.h) > 0.5) this.layout();
        });
      });
      ro.observe(el);
      sw = this.slotWatch = { el, ro, w: r.width, h: r.height, raf: 0 };
    }
    sw.w = r.width;
    sw.h = r.height;
  }

  /** the speed-up control is held (finger or key): it stays on across every shot until the player's own aim begins */
  private ffHeld = false;
  /** speed-up effect: the table gets speed lines and the button lights up while fast-forward is held */
  private syncFf(): void {
    const on = this.ff;
    const r = this.root;
    if (r.classList.contains('ff-on') === on) return;
    r.classList.toggle('ff-on', on);
    this.els.ff?.setAttribute('aria-pressed', on ? 'true' : 'false');
    const sp = this.els.ff?.querySelector('span');
    if (sp) sp.textContent = on ? 'Fast forward' : 'Hold to speed up';
  }

  private workTimes: number[] = [];
  private trackFrame(work: number, interval: number): void {
    this.frameTimes.push(interval * 1000);
    this.workTimes.push(work);
    if (this.frameTimes.length > 240) this.frameTimes.shift();
    if (this.workTimes.length > 240) this.workTimes.shift();
    if (work > 50) this.longFrames++;
  }

  frameStats(): { median: number; p95: number; long: number; n: number; workMedian: number; workP95: number } {
    const f = [...this.frameTimes].sort((a, b) => a - b);
    const w = [...this.workTimes].sort((a, b) => a - b);
    return { median: f[Math.floor(f.length / 2)] ?? 0, p95: f[Math.floor(f.length * 0.95)] ?? 0, long: this.longFrames, n: f.length, workMedian: w[Math.floor(w.length / 2)] ?? 0, workP95: w[Math.floor(w.length * 0.95)] ?? 0 };
  }
  resetStats(): void {
    this.frameTimes = [];
    this.workTimes = [];
    this.longFrames = 0;
  }

  /** Test hook: let a rival profile choose the player's stroke, then play it through the normal pipeline. */
  debugAutoShot(prof: AiProfile = rival('vale').ai): boolean {
    if (this.phase !== 'aim' || !this.playerTurn() || !this.core) return false;
    const c = this.core;
    const d = thinkSync(c.balls, c.rules, c.rules.turn, prof, mixSeed(c.seed, c.shotNo, 0x51));
    if (d.place) placeCueBall(c, d.place.x, d.place.y);
    this.setAim(d.strike.ang);
    this.setSpin(d.strike.a, d.strike.b);
    if (d.call.pocket8 >= 0) {
      this.pocket8 = d.call.pocket8;
      this.pocket8Manual = true;
    }
    this.safety = d.call.safety;
    this.shoot(d.strike.pow);
    return true;
  }

  /** Test hook: play the drill's stored witness for the current step through the normal input path. */
  debugLessonShot(): boolean {
    const w = this.lesson?.witness?.[this.lessonStep];
    if (!w || this.phase !== 'aim') return false;
    if (w.place) this.moveCueBall(w.place[0], w.place[1]);
    this.setAim(w.ang);
    this.setSpin(w.a, w.b);
    if (w.call !== undefined) {
      this.pocket8 = w.call;
      this.pocket8Manual = true;
    }
    this.shoot(w.pow);
    return true;
  }

  destroy(): void {
    this.aiToken++;
    this.ai = null;
    if (this.mode === 'practice' && this.practiceShots) this.host.recordPractice(this.practiceShots, this.practicePots);
    clearTimeout(this.toastTimer);
    this.slotWatch?.ro.disconnect();
    this.slotWatch = null;
  }
}

function cap(s: string): string {
  return s[0].toUpperCase() + s.slice(1);
}

const MB: Record<number, string> = { 1: '#f5c400', 2: '#1f4fc8', 3: '#e0302a', 4: '#7a2fb5', 5: '#f26a1b', 6: '#13914b', 7: '#8a2a1c', 8: '#151319' };
export function ballCss(n: number): string {
  const c = MB[n > 8 ? n - 8 : n];
  if (n > 8) return `background:linear-gradient(180deg,#f7f3e8 0 28%,${c} 28% 72%,#f7f3e8 72%)`;
  return `background:${c}`;
}
