/**
 * V23 menus: numbers that changed since the player last saw them tick up in place (XP and coins on Home, the
 * header wallet everywhere). Each `[data-cu="key"]` number remembers the last value shown for its key; when a
 * screen renders a larger value, it counts from the old one with a short glow. Text writes only (no layout reads),
 * one rAF loop per number, nothing under Reduced Motion.
 */
import { registerHook, type PluginHost } from '../ui/plugins';

const seen: Record<string, number> = {};
const live = new WeakSet<HTMLElement>();

function tick(el: HTMLElement, from: number, to: number, ms: number, delay: number): void {
  live.add(el);
  el.classList.add('cu-run');
  const t0 = performance.now() + delay;
  el.textContent = from.toLocaleString();
  const step = (t: number) => {
    if (!el.isConnected) return;
    const k = Math.max(0, Math.min(1, (t - t0) / ms));
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = Math.round(from + (to - from) * e).toLocaleString();
    if (k < 1) requestAnimationFrame(step);
    else {
      el.classList.remove('cu-run');
      el.classList.add('cu-done');
      live.delete(el);
    }
  };
  requestAnimationFrame(step);
}

registerHook('screen-render', (p: { screen: string; app: PluginHost }) => {
  const els = p.app.root.querySelectorAll<HTMLElement>('.screen:not(.leaving) [data-cu]');
  const now: Record<string, number> = {};
  for (const el of els) {
    const key = el.dataset.cu ?? '';
    const to = Number((el.textContent ?? '').replace(/[^\d]/g, ''));
    if (!key || !Number.isFinite(to)) continue;
    const from = seen[key];
    now[key] = to;
    if (from === undefined || from >= to || live.has(el) || p.app.reducedMotion()) continue;
    tick(el, from, to, Math.min(1100, 500 + (to - from) * 2), 360);
  }
  Object.assign(seen, now);
});
