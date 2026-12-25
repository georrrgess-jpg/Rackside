/**
 * V26 (PERF-2, MOT-08): the one gate for background art work (prewarms, bakes, encodes).
 *
 * Work only runs when nobody can feel it: never while a match or the title sequence is on screen, never within
 * 600 ms of a touch, and only in short slices (≤ 8 ms of a requestIdleCallback deadline). A job that cannot run
 * now waits; it is never forced in by a timeout while a match is running (a stalled frame there is a missed aim).
 */

const INPUT_QUIET_MS = 600;
const SLICE_MS = 8;

let inputAt = -1e9;
/** a screen entrance in flight (title -> Home): prewarm waits for it to end */
let holdUntil = 0;

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** the player touched something: hold background work off for a moment */
export function noteInput(): void {
  inputAt = now();
}

/** hold background work off until `ms` from now (an entrance animation is running) */
export function holdIdle(ms: number): void {
  holdUntil = Math.max(holdUntil, now() + ms);
}

/** pure core of idleOk, for tests */
export function idleOkAt(t: number, o: { match: boolean; title: boolean; inputAt: number; holdUntil?: number; hidden?: boolean }): boolean {
  if (o.match || o.title || o.hidden) return false;
  if (t - o.inputAt < INPUT_QUIET_MS) return false;
  return t >= (o.holdUntil ?? 0);
}

/** true when background work may run now */
export function idleOk(): boolean {
  if (typeof document === 'undefined') return true;
  return idleOkAt(now(), {
    match: !!document.querySelector('.match'),
    title: !!document.querySelector('.title-screen'),
    inputAt,
    holdUntil,
    hidden: document.visibilityState === 'hidden',
  });
}

type Job = { fn: () => void; budget: number };
const queue: Job[] = [];
let pumping = false;

type Deadline = { timeRemaining(): number; didTimeout?: boolean };
const ric: ((cb: (d: Deadline) => void, o?: { timeout: number }) => number) | null =
  typeof window !== 'undefined' && typeof (window as unknown as { requestIdleCallback?: unknown }).requestIdleCallback === 'function'
    ? (window as unknown as { requestIdleCallback: (cb: (d: Deadline) => void, o?: { timeout: number }) => number }).requestIdleCallback.bind(window)
    : null;

function later(cb: (d: Deadline) => void): void {
  if (ric) ric(cb);
  else window.setTimeout(() => {
    const t0 = now();
    cb({ timeRemaining: () => Math.max(0, 12 - (now() - t0)) });
  }, 50);
}

function pump(d: Deadline): void {
  pumping = false;
  const t0 = now();
  // a slice runs while the gate is open and the frame still has idle time; one job per check (jobs are small)
  while (queue.length && idleOk()) {
    const job = queue[0];
    const left = Math.min(d.timeRemaining(), SLICE_MS - (now() - t0));
    if (left < Math.min(job.budget, SLICE_MS) * 0.5 && now() - t0 > 0) break;
    queue.shift();
    try {
      job.fn();
    } catch (e) {
      console.warn('idle job failed', e);
    }
    if (now() - t0 >= SLICE_MS) break;
  }
  if (queue.length) schedule();
}

function schedule(): void {
  if (pumping || typeof window === 'undefined') return;
  pumping = true;
  // the gate closed (match, title, touch): look again in a moment rather than spinning idle callbacks
  if (!idleOk()) {
    window.setTimeout(() => {
      pumping = false;
      schedule();
    }, 400);
    return;
  }
  later(pump);
}

/**
 * Run `fn` when the main thread is idle and the gate is open. `budgetMs` is the job's expected cost: it is only
 * started when that much (up to the 8 ms slice) of the idle period is left. Jobs run in order.
 */
export function whenIdle(fn: () => void, budgetMs = 4): void {
  if (typeof window === 'undefined') return fn();
  queue.push({ fn, budget: budgetMs });
  schedule();
}

/** jobs still waiting (tests, diagnostics) */
export function idlePending(): number {
  return queue.length;
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', noteInput, { capture: true, passive: true });
  window.addEventListener('keydown', noteInput, { capture: true, passive: true });
}
