/**
 * First-run welcome, Velvet's voiced tutorial and one-time coach tips.
 * The coach never blocks the table: tutorial lines sit in their own slot above the felt, first-rack tips
 * sit inside the status band (the band grows and the table refits), every tip hides the moment the player
 * touches the table, and every line is shown once. Skip is always one tap away.
 *
 * V26: the welcome offers the soundtrack (AUD-1); the tutorial copy matches what the guide really draws
 * (ONB-1); step 2 teaches fine aim and the coach reads the miss (ONB-2); the done sheet fits every phone,
 * flies the welcome gift into a wallet and offers Table Clarity (ONB-4, A11Y-1).
 */
import { art } from '../art';
import { icon } from './icons';
import { softFocus } from './fx';
import { esc } from './screens';
import { audio } from '../audio/engine';
import { TUTORIAL } from '../game/tutorial';
import { POCKETS } from '../core/table';
import { markSeen } from '../game/story';
import { coinFlight, countTo, bump } from '../features/celebrate';
import { registerAction, type PluginHost } from './plugins';
import { haptic, HAPTIC, setHapticsSource } from './haptics';
import type { CoachEvent } from '../game/controller';
import type { SaveData } from '../game/save';
import './coach-v26.css';

export const WELCOME_GIFT = 100;
const NAMES = ['Ace', 'Rookie', 'Chalk', 'Lefty', 'Shark'];

export interface OnboardingHost {
  data: SaveData;
  root: HTMLElement;
  ctl: { mode: string; root: HTMLElement; tutorialStep: number; resumeFromOverlay?: () => void } | null;
  persist(): void;
  startMatch(opts: { mode: 'tutorial'; step: number } | { mode: 'quick'; rivalId: string }): void;
  go(screen: 'home'): void;
  leaveTutorial(): void;
  toast(msg: string): void;
  reducedMotion(): boolean;
}

/** the parts of the match controller the coach drives (all public on GameController) */
interface Ctl {
  mode: string;
  root: HTMLElement;
  tutorialStep: number;
  ang?: number;
  isHeld?: boolean;
  setAim?(a: number): void;
  scene?: { view?: { toScreen(x: number, y: number): { x: number; y: number } } };
  core?: { rules?: { groups?: (string | null)[] } } | null;
}

// ---------------------------------------------------------------- copy (tests read these)
/** first-rack tips: at most 70 characters of text each, key word in bold */
export const TIPS = {
  break: '<b>Your break!</b> Hit the rack firmly. Pot one to keep shooting.',
  bih: '<b>Ball in hand!</b> Drag the cue ball anywhere, then shoot.',
  on8: 'You’re on the 8! <b>Tap a pocket</b> to call it, then sink it.',
  group: (g: string | null) => (g === 'solid' || g === 'stripe' ? `<b>${g === 'solid' ? 'Solids' : 'Stripes'}</b> are yours. Hit a ${g} first, every shot.` : 'That group’s yours. Hit <b>your</b> balls first, every shot.'),
  spin: '<b>Pro move:</b> tap the spin ball to add draw or follow.',
  spinreset: '<b>Spin set.</b> Double-tap the spin ball to centre it again.',
} as const;

/** the tutorial's own lines (they describe the white guide line the game really draws) */
export const TUT = {
  aim: '<b>Drag to turn the cue</b>, or <b>tap the 1</b>. When the white line from the 1 runs into the glowing pocket, it’s going in.',
  power: (pull: boolean) => (pull ? 'Now <b>pull the power strip down</b> and let go. Easy does it.' : 'Now set the power and press <b>Shoot</b>. Easy does it.'),
  cut: 'A cut! <b>Nudge the cue with ‹ ›</b>. The white line shows where the 2 will roll.',
  eight: 'Last one: the 8. <b>Tap a pocket</b> to call it, then sink the 8 there.',
  hair: (side: 'left' | 'right') => `So close! Nudge it <b>a hair to the ${side}</b> with ${side === 'left' ? '‹' : '›'}, then go again.`,
  line: 'Good line! Go again, nice and smooth.',
  snap: (pull: boolean) => `<b>There, try that.</b> I lined it up for you. Now ${pull ? 'pull' : 'shoot'}.`,
  miss: 'No sweat, everybody misses. Line it up and go again.',
  nice: ['Oh, look at you! That’s exactly how it’s done.', 'Smooth. You’re a natural.'],
} as const;

/** Velvet's prologue, told on the done sheet (the story's 'prologue' beat is marked seen there) */
export const PROLOGUE = ['New in the city? Good. The best rooms are up there. You start down here.', 'Beat Mia. Then Jay. Then we’ll talk.'];

/** plain text of a coach line (tags and entities stripped), for length checks */
export function plain(html: string): string {
  return html.replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, ' ');
}

/** left or right from the shooter's view: a positive turn (screen clockwise) moves the aim to the right */
export function nudgeSide(shot: number, want: number): 'left' | 'right' | null {
  let d = want - shot;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  if (Math.abs(d) < 0.0025) return null;
  return d > 0 ? 'right' : 'left';
}
/** step 1 opens 3.5° off the line, so dragging or tapping the 1 is a real lesson */
export const STEP1_OFFSET = 0.061;

// ---------------------------------------------------------------- welcome
export function welcomeScreen(s: SaveData, step: number): string {
  const bubble =
    step === 0
      ? `<p class="wl-line">Hey, you made it! I'm <b>Velvet</b>. I run this table, and tonight I'm teaching you to run it too.</p><p class="wl-sub">Two minutes, three shots, then you're playing for real.</p>`
      : `<p class="wl-line">First things first: what should I call you?</p>
         <label class="sr-only" for="wl-name">Your name</label>
         <input id="wl-name" class="wl-input" maxlength="14" autocomplete="nickname" placeholder="Your name" value="${esc(s.onboarding.name)}">
         <div class="wl-chips" role="group" aria-label="Name ideas">${NAMES.map((n) => `<button class="chip-btn" data-act="welcome-name:${n}">${n}</button>`).join('')}</div>`;
  // V26 (AUD-1): the first tap picks the night's sound, and it is a user gesture, so the theme starts right there
  const actions =
    step === 0
      ? `<div class="wl-sound card" role="group" aria-label="Choose your sound">
          <p class="wl-sound-k">${icon('note')}<span>Pick your sound</span></p>
          <button class="btn btn-primary wl-music" data-act="wl-music:on"><span class="wl-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="wl-music-t">Play the Rackside soundtrack</span>${icon('play')}</button>
          <button class="btn btn-ghost wl-own" data-act="wl-music:off">Keep my own music</button>
        </div>`
      : `<button class="btn btn-primary wl-go" data-act="welcome-start">Start the lesson ${icon('play')}</button>`;
  return `<div class="screen welcome${step === 0 ? ' wl-first' : ''}" style="--room:url('${art('home_room')}')">
    <div class="wl-bg" aria-hidden="true"></div>
    <div class="wl-top"><div class="wordmark sm" aria-label="Rackside"><span class="wm">RACKSIDE</span></div><button class="linkish wl-skip" data-act="tutorial-skip">Skip tutorial</button></div>
    <div class="wl-stage">
      <div class="wl-bubble card" role="dialog" aria-label="Velvet says">${bubble}<span class="wl-tail" aria-hidden="true"></span></div>
      <img class="wl-coach" src="${art('coach_wave')}" alt="Velvet, your coach, waving hello">
    </div>
    <div class="wl-actions">${actions}<div class="wl-dots" aria-hidden="true"><i class="${step === 0 ? 'on' : ''}"></i><i class="${step === 1 ? 'on' : ''}"></i><i></i></div></div>
  </div>`;
}

registerAction('wl-music', (app, [v]) => {
  const own = v === 'off';
  audio.unlock();
  app.data.settings.mixAudio = own;
  app.persist();
  audio.setMix(own);
  if (!own) audio.setContext('menu', true);
  audio.ui('confirm');
  haptic(HAPTIC.tick);
  // then the welcome moves on exactly as before (the app owns the step and Velvet's hello)
  (app as unknown as { action(a: string): void }).action('welcome-go');
});

/** done sheet: Table Clarity in one tap */
registerAction('tutorial-clarity', (app, _a, el) => {
  const on = !app.data.settings.clarity;
  const host = app as unknown as { setSetting?(k: 'clarity', v: boolean): void };
  if (host.setSetting) host.setSetting('clarity', on);
  else {
    app.data.settings.clarity = on;
    app.persist();
  }
  audio.ui('toggle');
  if (el) {
    el.setAttribute('aria-pressed', String(on));
    el.classList.toggle('on', on);
    const t = el.querySelector('.td-cl-state');
    if (t) t.textContent = on ? 'On' : 'Turn on';
  }
});

// ---------------------------------------------------------------- coach
interface Say {
  text: string;
  vo?: string;
  hand?: boolean;
  glow?: string;
  hideMs?: number;
  actions?: string;
}

export class Coach {
  private host: OnboardingHost;
  private misses = 0;
  private aimedOnce = false;
  private hideTimer = 0;
  private holdTimer = 0;
  private spoken = new Set<string>();
  /** true while the coach itself turns the cue (its own 'aimed' echo is ignored) */
  private snapping = false;
  /** the angle of the last missed shot, so a retry starts where the player left it */
  private lastShot: number | null = null;
  private lastLine = '';
  private touchRoots = new WeakSet<HTMLElement>();
  constructor(host: OnboardingHost) {
    this.host = host;
    // V26 (HAP-1): the one haptics gate reads the setting live (a cloud load may replace the save)
    setHapticsSource(() => !!this.host.data?.settings?.haptics);
  }

  get tutorialActive(): boolean {
    return this.host.ctl?.mode === 'tutorial';
  }
  private get c(): Ctl | null {
    return this.host.ctl as unknown as Ctl | null;
  }

  // ------------------------------------------------------------ bubble
  say(o: Say): void {
    const ctl = this.host.ctl;
    if (!ctl) return;
    this.clear(true);
    const slot = ctl.root.querySelector('.coach-slot') as HTMLElement | null;
    if (slot) {
      // the tutorial: Velvet has her own reserved slot above the table, so she never covers the felt
      const inner = `<img class="cb-face" src="${art('coach_velvet')}" alt=""><div class="cb-text"><b>Velvet</b>${this.pips(ctl.tutorialStep)}<p>${o.text}</p>${o.actions ?? ''}</div><button class="cb-x" data-act="coach-dismiss" aria-label="Hide tip">${icon('check')}</button>`;
      slot.innerHTML = `<div class="coach-inline" role="status" aria-live="polite">${inner}</div>`;
    } else {
      // V26 (PC-02): a first-rack tip lives inside the status band, never over the felt or the top pockets
      const el = document.createElement('div');
      el.className = 'coach-bubble coach-tip hud';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.innerHTML = `<img class="cb-face" src="${art('coach_velvet')}" alt=""><div class="cb-text"><b>Velvet</b><p>${o.text}</p></div><button class="cb-x" data-act="coach-dismiss" aria-label="Got it">${icon('check')}</button>`;
      // portrait: inside the band under the scoreboard; landscape (the band sits in the controls column):
      // a slim chip over the scoreboard strip, still clear of the felt
      const band = ctl.root.classList.contains('landscape') ? null : (ctl.root.querySelector('.mt-status') as HTMLElement | null);
      if (!band) el.classList.add('coach-float');
      (band ?? ctl.root).appendChild(el);
      this.armTouch(ctl.root);
    }
    if (o.hand && !this.host.reducedMotion()) {
      const h = document.createElement('div');
      h.className = 'coach-hand';
      h.setAttribute('aria-hidden', 'true');
      const slot = ctl.root.querySelector('.table-slot') as HTMLElement | null;
      if (slot) {
        const r = slot.getBoundingClientRect();
        const pr = ctl.root.getBoundingClientRect();
        h.style.left = `${r.left - pr.left + r.width * 0.42}px`;
        h.style.top = `${r.top - pr.top + r.height * 0.55}px`;
      }
      ctl.root.appendChild(h);
    }
    if (o.glow) ctl.root.querySelectorAll(o.glow).forEach((e) => e.classList.add('coach-glow'));
    if (o.vo && this.host.data.settings.voice && !this.spoken.has(o.vo)) {
      this.spoken.add(o.vo);
      audio.voice(o.vo);
    }
    if (o.hideMs) this.hideTimer = window.setTimeout(() => this.expire(), o.hideMs);
  }
  /** three pips: done, current, to come */
  private pips(step: number): string {
    return `<span class="cb-pips" aria-label="Step ${step + 1} of ${TUTORIAL.length}">${TUTORIAL.map((_, i) => `<i class="${i < step ? 'done' : i === step ? 'on' : ''}"></i>`).join('')}</span>`;
  }
  /**
   * The tip hides the moment the player touches the table. It only fades on touch: collapsing the band
   * mid-gesture would refit the table and cancel the drag, so it folds away when the finger lifts.
   */
  private armTouch(root: HTMLElement): void {
    if (this.touchRoots.has(root)) return;
    this.touchRoots.add(root);
    root.addEventListener(
      'pointerdown',
      (e) => {
        // a new primary pointer means every earlier one has lifted (a lost pointerup never pins the band)
        if (e.isPrimary) this.downs.clear();
        this.downs.add(e.pointerId);
        const t = e.target as Element | null;
        if (t?.closest?.('.match-canvas')) this.hideTip();
      },
      true,
    );
    if (this.liftArmed) return;
    this.liftArmed = true;
    const lift = (e: PointerEvent) => {
      if (!this.downs.delete(e.pointerId) || this.downs.size) return;
      // after this release's own handlers run: a release that fires the shot keeps the band (see 'shot')
      window.setTimeout(() => this.foldIfIdle(), 0);
    };
    window.addEventListener('pointerup', lift, true);
    window.addEventListener('pointercancel', lift, true);
  }
  /** fingers on the match right now (a hidden tip folds only once the last one lifts) */
  private downs = new Set<number>();
  private liftArmed = false;
  /** a shot is in flight: the hidden tip keeps its band space until the balls stop */
  private shotHold = 0;
  /** a tip is waiting for the table to be free: a hidden one keeps its space so the new one can take it */
  private queued = false;
  /** hide the first-rack tip this frame; its band space stays until foldIfIdle() */
  private hideTip(): boolean {
    const tip = this.host.ctl?.root.querySelector('.coach-tip');
    tip?.classList.add('gone');
    return !!tip;
  }
  /**
   * A hidden tip folds (the band shrinks and the table refits) only with no finger down and no ball moving:
   * a refit mid-drag would cancel the aim, and one mid-shot would re-bake the table while the balls roll.
   */
  private foldIfIdle(): void {
    if (this.downs.size || this.shotHold || this.queued) return;
    if (this.host.ctl?.root.querySelector('.coach-tip.gone')) this.clear();
  }
  /** after a shot: wait (a cheap timer, not a frame loop) until the balls have stopped, then fold */
  private holdForShot(): void {
    clearTimeout(this.shotHold);
    const ctl = this.host.ctl;
    const t0 = performance.now();
    const check = () => {
      this.shotHold = 0;
      const now = this.host.ctl;
      if (!now || now !== ctl) return;
      const ph = (now as unknown as { phase?: string }).phase;
      // 'pace' too: the next turn's tip (if any) is queued before the band would fold, so it swaps in place
      if ((ph === 'stroke' || ph === 'roll' || ph === 'pace') && performance.now() - t0 < 30000) {
        this.shotHold = window.setTimeout(check, 200);
        return;
      }
      this.foldIfIdle();
    };
    this.shotHold = window.setTimeout(check, 200);
  }
  /** a tip's own timer: it hides now and folds once nothing is touching or rolling */
  private expire(): void {
    if (this.hideTip()) this.foldIfIdle();
    else this.clear();
  }
  clear(replacing = false): void {
    clearTimeout(this.hideTimer);
    const ctl = this.host.ctl;
    const root = ctl?.root;
    if (!root) return;
    root.querySelectorAll('.coach-bubble, .coach-hand').forEach((e) => e.remove());
    root.querySelectorAll('.coach-glow').forEach((e) => e.classList.remove('coach-glow'));
    const slot = root.querySelector('.coach-slot') as HTMLElement | null;
    if (slot && !replacing) {
      const l = TUTORIAL[ctl!.tutorialStep];
      slot.innerHTML = `<div class="coach-inline idle" role="status" aria-live="polite"><img class="cb-face" src="${art('coach_velvet')}" alt=""><div class="cb-text"><b>Step ${ctl!.tutorialStep + 1} of ${TUTORIAL.length} · ${l.name}</b>${this.pips(ctl!.tutorialStep)}<p>${l.text}</p></div></div>`;
    }
  }

  // ------------------------------------------------------------ tutorial
  startTutorial(step = 0): void {
    if (step === 0) this.spoken.clear();
    this.misses = 0;
    this.lastShot = null;
    this.aimedOnce = false;
    this.host.startMatch({ mode: 'tutorial', step });
  }

  onEvent(ev: CoachEvent): void {
    const s = this.host.data;
    const ctl = this.host.ctl;
    if (!ctl) return;
    if (this.tutorialActive) return this.tutorialEvent(ev, ctl.tutorialStep);
    // one-time tips during the first few real racks
    if (s.onboarding.tutorial === 'pending' || s.stats.racks >= 3) return;
    if (ctl.mode !== 'quick' && ctl.mode !== 'career') return;
    // fingers are tracked from the first real turn, so a tip never lands (and refits the table) mid-drag
    this.armTouch(ctl.root);
    if (ev.t === 'shot') {
      clearTimeout(this.holdTimer);
      clearTimeout(this.hideTimer);
      this.queued = false;
      // gone this frame, but its band space stays until the balls stop (no refit or re-bake mid-shot)
      if (this.hideTip()) this.holdForShot();
      return;
    }
    const tip = (id: string, o: Say) => {
      if (s.onboarding.tips.includes(id)) return;
      this.queued = true;
      this.whenFree(() => {
        this.queued = false;
        if (!s.onboarding.tips.includes(id)) {
          s.onboarding.tips.push(id);
          this.host.persist();
          // a new tip takes the hidden one's place in the same frame: the band keeps its height
          this.say({ hideMs: 6000, ...o });
        }
        this.foldIfIdle();
      });
    };
    const c = this.c;
    if (ev.t === 'group') tip('group', { text: TIPS.group(c?.core?.rules?.groups?.[0] ?? null), vo: 'group', hideMs: 7000 });
    else if (ev.t === 'turn' && ev.brk) tip('break', { text: TIPS.break });
    else if (ev.t === 'turn' && ev.bih) tip('bih', { text: TIPS.bih });
    else if (ev.t === 'turn' && ev.on8) tip('on8', { text: TIPS.on8 });
    else if (ev.t === 'turn' && ev.shots >= 3) tip('spin', { text: TIPS.spin });
    else if (ev.t === 'spin') tip('spinreset', { text: TIPS.spinreset, hideMs: 5000 });
  }
  /** run `fn` once the rival intro (or any hold) has let go of the table; gives up after ~20 s */
  private whenFree(fn: () => void, tries = 0): void {
    clearTimeout(this.holdTimer);
    const c = this.c;
    if (!c) return;
    // the rival intro takes hold a moment after the first turn begins: always look again after a beat;
    // a finger on the match waits too (a tip that grew the band mid-drag would refit the table under it)
    const busy = c.isHeld || !!c.root.querySelector('.ci-go') || tries === 0 || this.downs.size > 0;
    if (busy && tries < 70) {
      this.holdTimer = window.setTimeout(() => {
        if (this.host.ctl === (c as unknown)) this.whenFree(fn, tries + 1);
        else this.queued = false;
      }, 300);
      return;
    }
    if (c.isHeld) {
      this.queued = false;
      this.foldIfIdle();
      return;
    }
    fn();
  }

  /** turn the cue without the coach's own 'aimed' echo counting as the player's aim */
  private snapAim(a: number): void {
    const c = this.c;
    if (!c?.setAim || !Number.isFinite(a)) return;
    this.snapping = true;
    try {
      c.setAim(a);
    } finally {
      this.snapping = false;
    }
    // the next real aim still counts as the player's first
    const raw = c as unknown as Record<string, unknown>;
    if ('aimedSent' in raw) raw.aimedSent = false;
  }

  private tutorialEvent(ev: CoachEvent, step: number): void {
    const pull = this.host.data.settings.input === 'pull';
    if (ev.t === 'shot') return this.clear();
    if (ev.t === 'aimed' && this.snapping) return;
    const w = TUTORIAL[step]?.witness?.[0]?.ang;
    if (ev.t === 'turn') {
      this.aimedOnce = false;
      // retries start where the last shot went, so "a hair to the left" means something;
      // after two misses Velvet lines it up herself
      if (this.misses >= 2 && w !== undefined && step < 2) {
        this.snapAim(w);
        this.say({ text: TUT.snap(pull), glow: pull ? '.strip' : '.shoot' });
        this.aimedOnce = true;
        return;
      }
      if (this.misses >= 1 && this.lastShot !== null && step < 2) {
        this.snapAim(this.lastShot);
        this.aimedOnce = true;
        this.say({ text: this.lastLine || TUT.miss, glow: '.fine' });
        return;
      }
      if (step === 0) {
        if (w !== undefined) this.snapAim(w + STEP1_OFFSET);
        this.say({ text: TUT.aim, hand: true });
      } else if (step === 1) {
        this.say({ text: TUT.cut, glow: '.fine' });
      } else {
        this.say({ text: TUT.eight, vo: 'eight' });
      }
      return;
    }
    if (ev.t === 'aimed' && step === 0 && !this.aimedOnce) {
      this.aimedOnce = true;
      this.say({ text: TUT.power(pull), vo: 'power', glow: pull ? '.strip' : '.shoot' });
    }
  }

  /** a tutorial shot settled */
  stepDone(success: boolean): void {
    const ctl = this.host.ctl;
    if (!ctl) return;
    const step = ctl.tutorialStep;
    if (!success) {
      this.misses++;
      const c = this.c;
      const w = TUTORIAL[step]?.witness?.[0]?.ang;
      const shot = c?.ang;
      let line: string = TUT.miss;
      if (step < 2 && w !== undefined && shot !== undefined) {
        this.lastShot = shot;
        const side = nudgeSide(shot, w);
        line = side ? TUT.hair(side) : TUT.line;
      }
      this.lastLine = line;
      this.say({ text: line, vo: this.misses === 1 ? 'miss' : undefined, glow: step < 2 ? '.fine' : undefined });
      return;
    }
    this.misses = 0;
    this.lastShot = null;
    this.lastLine = '';
    this.sparkle(step);
    if (step < TUTORIAL.length - 1) {
      const vo = step === 0 ? 'nice' : undefined;
      this.say({ text: TUT.nice[step === 0 ? 0 : 1] });
      // ONB-6: move on when Velvet finishes her line, or at 1.7 s, whichever is later (never more than 5 s)
      const t0 = performance.now();
      let went = false;
      const next = () => {
        if (went) return;
        went = true;
        if (this.host.ctl?.mode === 'tutorial' && this.host.ctl.tutorialStep === step) this.startTutorial(step + 1);
      };
      const later = () => window.setTimeout(next, Math.max(0, 1700 - (performance.now() - t0)));
      window.setTimeout(next, 5000);
      if (vo && this.host.data.settings.voice && !this.spoken.has(vo)) {
        this.spoken.add(vo);
        audio.voice(vo, later);
      } else later();
      return;
    }
    this.finish();
  }

  /** a ring of sparks over the pocket the ball just dropped into, and the step's pip lights */
  private sparkle(step: number): void {
    const c = this.c;
    const root = c?.root;
    if (!root) return;
    haptic(HAPTIC.pot);
    const pip = root.querySelectorAll('.cb-pips i')[step];
    pip?.classList.add('done', 'pop');
    if (this.host.reducedMotion()) return;
    const goal = TUTORIAL[step]?.goal as { pocket?: number } | undefined;
    const p = goal?.pocket !== undefined ? POCKETS[goal.pocket] : null;
    const v = c?.scene?.view;
    if (!p || !v) return;
    const cv = root.querySelector('.match-canvas') as HTMLElement | null;
    const rr = root.getBoundingClientRect();
    const cr = cv ? cv.getBoundingClientRect() : rr;
    const s = v.toScreen(p.x, p.y);
    const el = document.createElement('div');
    el.className = 'tut-spark';
    el.setAttribute('aria-hidden', 'true');
    el.style.left = `${cr.left - rr.left + s.x}px`;
    el.style.top = `${cr.top - rr.top + s.y}px`;
    el.innerHTML = '<i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><b></b>';
    root.appendChild(el);
    window.setTimeout(() => el.remove(), 1100);
  }

  private finish(): void {
    const s = this.host.data;
    const first = s.onboarding.tutorial === 'pending';
    const before = s.coins;
    s.onboarding.tutorial = 'done';
    s.onboarding.welcomed = true;
    if (first) s.coins += WELCOME_GIFT;
    // ONB-3: Velvet's prologue is told here, before the first rack, not over the first win's Results
    try {
      markSeen(s, ['prologue']);
    } catch {
      /* no story state yet: the story module fills it on the next screen */
    }
    this.host.persist();
    this.clear();
    if (s.settings.voice) audio.voice('done');
    const root = this.host.ctl?.root ?? this.host.root;
    const clarity = !!s.settings.clarity;
    root.insertAdjacentHTML(
      'beforeend',
      `<div class="sheet-wrap hud" data-sheet="tutorial-done"><div class="card sheet tut-done" role="dialog" aria-modal="true" aria-label="Lesson complete">
        ${first ? `<div class="td-wallet" aria-label="Coins"><i class="coin sm"></i><b class="tnum" data-coins>${(first ? before : s.coins).toLocaleString('en-US')}</b></div>` : ''}
        <div class="td-a">
          <img class="td-face" src="${art('coach_velvet')}" alt="">
          <h2>You're ready${s.onboarding.name ? `, ${esc(s.onboarding.name)}` : ''}!</h2>
          <p class="td-rule">Pot one ball and that group is yours: <b>solids</b> or <b>stripes</b>. Clear your set, then sink the <b>8</b>.</p>
          <div class="td-say" aria-label="Velvet says"><p>“${PROLOGUE[0]}”</p><p><b>“${PROLOGUE[1]}”</b></p></div>
        </div>
        <div class="td-b">
          ${first ? `<div class="gift"><i class="coin lg"></i><span><b class="tnum">+${WELCOME_GIFT}</b> coins · welcome gift from Velvet</span></div>` : ''}
          <button class="td-clarity${clarity ? ' on' : ''}" data-act="tutorial-clarity" aria-pressed="${clarity}"><span>Hard to tell balls apart? <b>Table Clarity</b></span><span class="td-cl-state">${clarity ? 'On' : 'Turn on'}</span></button>
          <button class="btn btn-primary td-go" data-act="tutorial-rack">Play Mia ${icon('play')}</button>
          <button class="btn btn-ghost td-later" data-act="tutorial-home">Look around first</button>
        </div>
      </div></div>`,
    );
    softFocus(root.querySelector('[data-sheet="tutorial-done"] .td-go') as HTMLElement | null);
    if (first) this.giftFlight(root, before, s.coins);
  }

  /** the welcome gift arcs from its row into the wallet chip, a coin tink per landing, and the count rolls up */
  private giftFlight(root: HTMLElement, from: number, to: number): void {
    const sheet = root.querySelector('[data-sheet="tutorial-done"]') as HTMLElement | null;
    const gift = sheet?.querySelector('.gift .coin') ?? null;
    const chip = sheet?.querySelector('.td-wallet') ?? null;
    const num = sheet?.querySelector('[data-coins]') ?? null;
    if (!sheet || !chip || !num) return;
    const settle = () => {
      num.textContent = to.toLocaleString('en-US');
    };
    if (this.host.reducedMotion()) return settle();
    window.setTimeout(() => {
      if (!sheet.isConnected) return;
      const n = 7;
      const flew = coinFlight(sheet, gift, chip, n, (i, total) => {
        audio.coin(i);
        if (i === 0) {
          haptic(HAPTIC.coin);
          countTo(num, from, to, 520);
        }
        bump(chip);
        if (i === total - 1) window.setTimeout(settle, 560);
      });
      if (!flew) settle();
    }, 650);
  }

  skip(): void {
    const s = this.host.data;
    if (s.onboarding.tutorial === 'pending') s.onboarding.tutorial = 'skipped';
    s.onboarding.welcomed = true;
    this.host.persist();
    this.clear();
    audio.unlock();
    if (s.settings.voice) audio.voice('skip');
    this.host.leaveTutorial();
    this.host.toast('Tutorial skipped. Replay it any time from Settings.');
  }
}

/** PluginHost is what registerAction hands us; keep the import used for type clarity */
export type { PluginHost };
