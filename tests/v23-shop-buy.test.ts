/** V23 shop: the charging buy button is decoration only; the purchase never depends on the button surviving. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { newSave, type SaveData } from '../src/game/save';
import { shopState, FOR_SALE } from '../src/ui/shop-model';
import { ACTIONS, type PluginHost } from '../src/ui/plugins';
import '../src/features/shop';

/** a host away from the Shop screen (no rendering), with a buy button that a re-render can detach */
function fakeApp(s: SaveData) {
  const btn = { isConnected: true, classList: { add: vi.fn() }, setAttribute: vi.fn() };
  const app = {
    data: s,
    screen: 'studio',
    root: { querySelector: (sel: string) => (sel.includes('sp-buy:') && btn.isConnected ? btn : null) },
    reducedMotion: () => false,
    persist: vi.fn(),
    toast: vi.fn(),
  };
  return { app, btn };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
});
afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('V23 shop purchase', () => {
  it('commits at the tap and survives a re-render during the charge', () => {
    const s: SaveData = { ...newSave(), xp: 0, coins: 50_000 };
    const it = FOR_SALE().find((i) => shopState(s, i) === 'buy')!;
    const { app, btn } = fakeApp(s);
    ACTIONS['sp-buy'](app as unknown as PluginHost, [it.id]);
    // the save already holds the purchase while the button charges
    expect(btn.classList.add).toHaveBeenCalledWith('sp-charge');
    expect(app.data.owned).toContain(it.id);
    expect(app.data.equipped[it.slot]).toBe(it.id);
    expect(app.data.coins).toBe(50_000 - it.price);
    expect(app.persist).toHaveBeenCalled();
    // a re-render drops the charging button, and the player has moved on, before the beat ends
    btn.isConnected = false;
    app.screen = 'home';
    vi.advanceTimersByTime(400);
    expect(app.data.owned).toContain(it.id);
    expect(app.toast).toHaveBeenCalledWith(expect.stringContaining('bought and equipped'));
  });
  it('charges nothing and says why when the item cannot be bought', () => {
    const s: SaveData = { ...newSave(), xp: 0, coins: 0 };
    const it = FOR_SALE().find((i) => i.price > 0 && shopState({ ...s, coins: 1e6 }, i) === 'buy')!;
    const { app, btn } = fakeApp(s);
    ACTIONS['sp-buy'](app as unknown as PluginHost, [it.id]);
    expect(btn.classList.add).not.toHaveBeenCalled();
    expect(app.data.owned).not.toContain(it.id);
    expect(app.toast).toHaveBeenCalled();
    vi.advanceTimersByTime(400);
    expect(app.toast).toHaveBeenCalledTimes(1);
  });
});
