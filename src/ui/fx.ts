/**
 * Menu micro-animations: screen entrance and the Results count-up.
 * Menu-only (never runs during a rack) and fully skipped under reduced motion.
 */

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/** fade/slide a freshly rendered menu screen in (≤180 ms, CSS-driven) */
export function enterScreen(root: HTMLElement, reduced: boolean): void {
  if (reduced) return;
  const sc = root.querySelector('.screen') as HTMLElement | null;
  if (!sc) return;
  sc.classList.remove('enter');
  void sc.offsetWidth;
  sc.classList.add('enter');
  window.setTimeout(() => sc.classList.remove('enter'), 260);
}

/** tick every [data-count] number up from 0 and fill [data-fill] bars from their start width */
export function animateResults(root: HTMLElement, reduced: boolean): void {
  const nums = [...root.querySelectorAll<HTMLElement>('[data-count]')];
  const bars = [...root.querySelectorAll<HTMLElement>('[data-fill]')];
  if (reduced) return;
  const dur = 900;
  const delay = 220;
  nums.forEach((el) => (el.textContent = `${el.dataset.prefix ?? ''}0`));
  bars.forEach((b) => {
    b.style.transition = 'none';
    b.style.width = `${b.dataset.from ?? 0}%`;
  });
  const t0 = performance.now() + delay;
  const tick = (t: number) => {
    if (!root.isConnected) return;
    const k = Math.max(0, Math.min(1, (t - t0) / dur));
    const e = easeOut(k);
    nums.forEach((el) => {
      const to = Number(el.dataset.count) || 0;
      el.textContent = `${el.dataset.prefix ?? ''}${Math.round(to * e).toLocaleString()}`;
    });
    if (k < 1) requestAnimationFrame(tick);
    else nums.forEach((el) => el.classList.add('counted'));
  };
  requestAnimationFrame(tick);
  window.setTimeout(() => {
    bars.forEach((b) => {
      b.style.transition = 'width 1s cubic-bezier(0.2, 0.8, 0.2, 1)';
      b.style.width = `${b.dataset.fill}%`;
    });
  }, delay + 120);
}
