/**
 * Feature plugins: lets self-contained features (Ranked, Turning Point, Table Workshop) add screens,
 * actions and small content slots to existing screens without editing the app hub or each other.
 *
 * - registerScreen('ranked', { render, after?, music? }) → app.go('ranked') renders it.
 * - registerAction('rk-go', (app, args, el) => ...) → any data-act="rk-go:..." routes here.
 * - registerSlot('home-play', (s) => html) → screens call slot('home-play', s) where they reserve space.
 */
import type { SaveData, ResultSummary } from '../game/save';
import type { MusicContext } from '../audio/engine';

/** the subset of the App a plugin may use (kept narrow on purpose) */
export interface PluginHost {
  data: SaveData;
  root: HTMLElement;
  screen: string;
  persist(): void;
  render(): void;
  go(screen: string): void;
  toast(msg: string): void;
  reducedMotion(): boolean;
  startMatch(opts: unknown): void;
  /** the running match controller, if any */
  ctl: unknown;
  /** last results summary shown */
  showResults(): void;
  /** register who handles sandbox results/exit before starting a sandbox match */
  sandboxOwner: { onResult(r: import('../game/controller').SandboxResult): void; onExit(): void } | null;
  /** stop the running match without settling anything */
  leaveMatch(): void;
  /** run `then` now, or after the player confirms conceding a saved rack */
  withLiveCheck(then: () => void): void;
}

export interface ScreenPlugin {
  render(app: PluginHost): string;
  /** called after the HTML is in the DOM (wire canvases, focus) */
  after?(app: PluginHost): void;
  /** music context while this screen shows (defaults to the menu theme) */
  music?: MusicContext;
  /** bottom nav tab this screen belongs to, for transitions */
  tab?: 'play' | 'career' | 'club' | 'shop';
}
export type ActionFn = (app: PluginHost, args: string[], el?: HTMLElement) => void;
export type SlotFn = (s: SaveData, r?: ResultSummary) => string;

export const SCREENS: Record<string, ScreenPlugin> = {};
export const ACTIONS: Record<string, ActionFn> = {};
const SLOTS: Record<string, SlotFn[]> = {};

export function registerScreen(name: string, p: ScreenPlugin): void {
  SCREENS[name] = p;
}
export function registerAction(name: string, fn: ActionFn): void {
  ACTIONS[name] = fn;
}
export function registerSlot(name: string, fn: SlotFn): void {
  (SLOTS[name] ??= []).push(fn);
}
/** html for a reserved slot; empty when no feature fills it */
export function slot(name: string, s: SaveData, r?: ResultSummary): string {
  const fs = SLOTS[name];
  if (!fs) return '';
  let out = '';
  for (const f of fs) {
    try {
      out += f(s, r);
    } catch (e) {
      console.warn('[rackside] slot failed', name, e);
    }
  }
  return out;
}

// ---------------------------------------------------------------- event hooks
export type HookFn = (payload: any) => void; // eslint-disable-line @typescript-eslint/no-explicit-any
const HOOKS: Record<string, HookFn[]> = {};
/**
 * Events: 'turn-shot' (a settled player shot in a rack: see TurnShot in game/controller),
 * 'rack-settled' ({ summary, live }), 'match-start' ({ mode, live }).
 */
export function registerHook(name: string, fn: HookFn): void {
  (HOOKS[name] ??= []).push(fn);
}
export function emit(name: string, payload: unknown): void {
  for (const f of HOOKS[name] ?? []) {
    try {
      f(payload);
    } catch (e) {
      console.warn('[rackside] hook failed', name, e);
    }
  }
}
