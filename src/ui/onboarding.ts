/**
 * First-run welcome, Velvet's voiced tutorial and one-time coach tips.
 * The coach never blocks the table: bubbles sit above the felt, take no taps outside themselves,
 * hide as soon as the player acts, and every line is shown once. Skip is always one tap away.
 */
import { art } from '../art';
import { icon } from './icons';
import { softFocus } from './fx';
import { esc } from './screens';
import { audio } from '../audio/engine';
import { TUTORIAL } from '../game/tutorial';
import type { CoachEvent } from '../game/controller';
import type { SaveData } from '../game/save';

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

export function welcomeScreen(s: SaveData, step: number): string {
  const bubble =
    step === 0
      ? `<p class="wl-line">Hey, you made it! I'm <b>Velvet</b>. I run this table, and tonight I'm teaching you to run it too.</p><p class="wl-sub">Two minutes, three shots, then you're playing for real.</p>`
      : `<p class="wl-line">First things first: what should I call you?</p>
         <label class="sr-only" for="wl-name">Your name</label>
         <input id="wl-name" class="wl-input" maxlength="14" autocomplete="nickname" placeholder="Your name" value="${esc(s.onboarding.name)}">
         <div class="wl-chips" role="group" aria-label="Name ideas">${NAMES.map((n) => `<button class="chip-btn" data-act="welcome-name:${n}">${n}</button>`).join('')}</div>`;
  const actions =
    step === 0
      ? `<button class="btn btn-primary wl-go" data-act="welcome-go">Let's play! ${icon('play')}</button>`
      : `<button class="btn btn-primary wl-go" data-act="welcome-start">Start the lesson ${icon('play')}</button>`;
  return `<div class="screen welcome" style="--room:url('${art('home_room')}')">
    <div class="wl-bg" aria-hidden="true"></div>
    <div class="wl-top"><div class="wordmark sm" aria-label="Rackside"><span class="wm">RACKSIDE</span></div><button class="linkish wl-skip" data-act="tutorial-skip">Skip tutorial</button></div>
    <div class="wl-stage">
      <div class="wl-bubble card" role="dialog" aria-label="Velvet says">${bubble}<span class="wl-tail" aria-hidden="true"></span></div>
      <img class="wl-coach" src="${art('coach_wave')}" alt="Velvet, your coach, waving hello">
    </div>
    <div class="wl-actions">${actions}<div class="wl-dots" aria-hidden="true"><i class="${step === 0 ? 'on' : ''}"></i><i class="${step === 1 ? 'on' : ''}"></i><i></i></div></div>
  </div>`;
}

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
  private spoken = new Set<string>();
  constructor(host: OnboardingHost) {
    this.host = host;
  }

  get tutorialActive(): boolean {
    return this.host.ctl?.mode === 'tutorial';
  }

  // ------------------------------------------------------------ bubble
  say(o: Say): void {
    const ctl = this.host.ctl;
    if (!ctl) return;
    this.clear(true);
    const inner = `<img class="cb-face" src="${art('coach_velvet')}" alt=""><div class="cb-text"><b>Velvet</b><p>${o.text}</p>${o.actions ?? ''}</div><button class="cb-x" data-act="coach-dismiss" aria-label="Hide tip">${icon('check')}</button>`;
    // in the tutorial the coach has her own reserved slot above the table, so she never covers the felt
    const slot = ctl.root.querySelector('.coach-slot') as HTMLElement | null;
    if (slot) {
      slot.innerHTML = `<div class="coach-inline">${inner}</div>`;
    } else {
      const el = document.createElement('div');
      el.className = 'coach-bubble hud';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.innerHTML = inner;
      ctl.root.appendChild(el);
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
    if (o.glow) ctl.root.querySelector(o.glow)?.classList.add('coach-glow');
    if (o.vo && this.host.data.settings.voice && !this.spoken.has(o.vo)) {
      this.spoken.add(o.vo);
      audio.voice(o.vo);
    }
    if (o.hideMs) this.hideTimer = window.setTimeout(() => this.clear(), o.hideMs);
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
      slot.innerHTML = `<div class="coach-inline idle"><img class="cb-face" src="${art('coach_velvet')}" alt=""><div class="cb-text"><b>Step ${ctl!.tutorialStep + 1} of ${TUTORIAL.length} · ${l.name}</b><p>${l.text}</p></div></div>`;
    }
  }

  // ------------------------------------------------------------ tutorial
  startTutorial(step = 0): void {
    if (step === 0) {
      this.misses = 0;
      this.spoken.clear();
    }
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
    const tip = (id: string, o: Say) => {
      if (s.onboarding.tips.includes(id)) return;
      s.onboarding.tips.push(id);
      this.host.persist();
      this.say({ hideMs: 6000, ...o });
    };
    if (ev.t === 'group') tip('group', { text: "That group's yours now. Hit one of <b>your</b> balls first, every shot. Sink them all, then the 8.", vo: 'group', hideMs: 7000 });
    else if (ev.t === 'turn' && ev.brk) tip('break', { text: '<b>Your break!</b> Slide the cue ball along the line if you like, then hit the rack firmly. Pot anything to keep shooting.' });
    else if (ev.t === 'turn' && ev.bih) tip('bih', { text: '<b>Ball in hand!</b> Your rival fouled, so drag the cue ball anywhere you like first.' });
    else if (ev.t === 'turn' && ev.on8) tip('on8', { text: "You're on the 8! <b>Tap a pocket</b> to call it, then sink it there." });
    else if (ev.t === 'turn' && ev.shots >= 3) tip('spin', { text: '<b>Pro move:</b> tap the white spin ball to add draw (bottom) or follow (top). It changes where the cue ball ends up.' });
    else if (ev.t === 'spin') tip('spinreset', { text: '<b>Spin set.</b> The red dot is where the cue hits. <b>Double-tap</b> the spin ball to centre it again.', hideMs: 5000 });
    else if (ev.t === 'shot') this.clear();
  }

  private tutorialEvent(ev: CoachEvent, step: number): void {
    const pull = this.host.data.settings.input === 'pull';
    if (ev.t === 'shot') return this.clear();
    if (ev.t === 'turn') {
      if (step === 0) {
        this.aimedOnce = false;
        if (this.misses === 0) this.say({ text: '<b>Drag anywhere on the table</b> to turn the cue, or <b>tap the 1</b> to aim straight at it. When the line turns <b>green</b>, it\u2019s going in.', vo: 'aim', hand: true });
        else this.say({ text: TUTORIAL[0].hint, hideMs: 5000 });
      } else if (step === 1) {
        this.say({ text: 'This one’s at an angle. Put the <b>ghost ball</b> where it touches the 2 on the side away from the glowing pocket. The teal line shows where the 2 will roll.', vo: 'cut' });
      } else {
        this.say({ text: 'Last one: the 8. <b>Tap a pocket</b> to call it (it glows), then sink the 8 there. Call it wrong and it’s game over… no pressure.', vo: 'eight' });
      }
      return;
    }
    if (ev.t === 'aimed' && step === 0 && !this.aimedOnce) {
      this.aimedOnce = true;
      this.say({
        text: pull ? 'Now <b>pull the power strip down</b> and let go. Easy does it, you don’t need to smash it.' : 'Now set the power on the strip and press <b>Shoot</b>. Easy does it.',
        vo: 'power',
        glow: pull ? '.strip' : '.shoot',
      });
    }
  }

  /** a tutorial shot settled */
  stepDone(success: boolean): void {
    const ctl = this.host.ctl;
    if (!ctl) return;
    const step = ctl.tutorialStep;
    if (!success) {
      this.misses++;
      this.say({ text: this.misses === 1 ? 'No sweat, everybody misses. Line it up and try again.' : TUTORIAL[step].hint, vo: this.misses === 1 ? 'miss' : undefined, hideMs: 4500 });
      return;
    }
    this.misses = 0;
    if (step < TUTORIAL.length - 1) {
      this.say({ text: step === 0 ? 'Oh, look at you! That’s exactly how it’s done.' : 'Smooth. You’re a natural.', vo: step === 0 ? 'nice' : undefined });
      window.setTimeout(() => this.host.ctl?.mode === 'tutorial' && this.startTutorial(step + 1), 1700);
      return;
    }
    this.finish();
  }

  private finish(): void {
    const s = this.host.data;
    const first = s.onboarding.tutorial === 'pending';
    s.onboarding.tutorial = 'done';
    s.onboarding.welcomed = true;
    if (first) s.coins += WELCOME_GIFT;
    this.host.persist();
    this.clear();
    if (s.settings.voice) audio.voice('done');
    const root = this.host.ctl?.root ?? this.host.root;
    root.insertAdjacentHTML(
      'beforeend',
      `<div class="sheet-wrap hud" data-sheet="tutorial-done"><div class="card sheet tut-done" role="dialog" aria-modal="true" aria-label="Lesson complete">
        <img class="td-face" src="${art('coach_velvet')}" alt="">
        <h2>You're ready${s.onboarding.name ? `, ${esc(s.onboarding.name)}` : ''}!</h2>
        <p class="center" style="margin:0">Pot one ball and that group is yours: <b>solids</b> or <b>stripes</b>. Clear your set, then sink the <b>8</b>.</p>
        ${first ? `<div class="gift"><i class="coin lg"></i><span><b class="tnum">+${WELCOME_GIFT}</b> coins · welcome gift from Velvet</span></div>` : ''}
        <button class="btn btn-primary" data-act="tutorial-rack">Play your first rack vs Mia ${icon('play')}</button>
        <button class="btn btn-ghost" data-act="tutorial-home">Look around first</button>
      </div></div>`,
    );
    softFocus(root.querySelector('[data-sheet="tutorial-done"] .btn-primary') as HTMLElement | null);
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
