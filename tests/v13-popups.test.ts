import { describe, it, expect } from 'vitest';
import { toastTop } from '../src/ui/popups';
import { pickNext, ORDER } from '../src/features/sheet-queue';

describe('toast placement beside an open sheet', () => {
  it('centres in the larger free band above the card', () => {
    const y = toastTop({ top: 400, bottom: 600 }, 844, 44);
    expect(y).not.toBeNull();
    expect(y! + 44).toBeLessThanOrEqual(400 - 8);
    expect(y!).toBeGreaterThanOrEqual(8);
  });
  it('uses the band below when it is larger', () => {
    const y = toastTop({ top: 100, bottom: 300 }, 844, 44)!;
    expect(y).toBeGreaterThanOrEqual(300 + 8);
    expect(y + 44).toBeLessThanOrEqual(844 - 8);
  });
  it('falls back to the other band when the larger one is the only one that fits', () => {
    expect(toastTop({ top: 70, bottom: 840 }, 844, 44)).not.toBeNull();
  });
  it('reports no room when the card fills the screen', () => {
    expect(toastTop({ top: 12, bottom: 832 }, 844, 44)).toBeNull();
  });
});

describe('results sheet queue', () => {
  it('plays reveal, Champion, level-up, unlock, promotion in that order', () => {
    expect(ORDER).toEqual(['reveal', 'champion', 'levelup', 'unlock', 'promo']);
    expect(pickNext({ promo: true, levelup: true, unlock: true, reveal: true, champion: true }, false)).toBe('reveal');
    expect(pickNext({ promo: true, levelup: true, unlock: true, champion: true }, false)).toBe('champion');
    expect(pickNext({ promo: true, levelup: true, unlock: true }, false)).toBe('levelup');
    expect(pickNext({ promo: true, unlock: true }, false)).toBe('unlock');
    expect(pickNext({ promo: true }, false)).toBe('promo');
  });
  it('never opens over an open sheet and is idle when nothing is owed', () => {
    expect(pickNext({ reveal: true }, true)).toBeNull();
    expect(pickNext({}, false)).toBeNull();
  });
});
