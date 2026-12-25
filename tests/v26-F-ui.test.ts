import { describe, it, expect } from 'vitest';
import { chestArtSvg, chestSvg } from '../src/ui/quest-icons';
import { chestArt } from '../src/features/ranked-v12';
import { chestReveal } from '../src/features/quests';

describe('V26 F: shared chest art and the two-step chest', () => {
  it('the daily chest and the Season Cache draw the same shaded chest', () => {
    const q = chestSvg('qr-chest');
    const r = chestArt(72);
    for (const h of [q, r]) {
      expect(h).toContain('qs-chest-svg cz');
      expect(h).toContain('class="cs-lid rk-chest-lid"');
      expect(h).toContain('class="cs-lock"');
      expect(h).toContain('<radialGradient');
    }
    expect(r).toContain('rk-chest');
    expect(r).toContain('fill="currentColor"');
    // each instance carries its own gradient ids
    const a = chestArtSvg().match(/id="(cz\d+)w"/)![1];
    const b = chestArtSvg().match(/id="(cz\d+)w"/)![1];
    expect(a).not.toBe(b);
  });
  it('the chest sheet opens closed (wallet at the pre-claim count) and Reduced Motion shows the end state', () => {
    const live = chestReveal(120, 30, 0, 'x', null, false, 900, false);
    expect(live).toContain('qs-reveal v26');
    expect(live).toMatch(/qs-reveal v26[^"]* closed/);
    expect(live).toContain('data-act="qs-chest-open"');
    expect(live).toContain('data-qrw>900<');
    const still = chestReveal(120, 30, 0, 'x', null, false, 900, true);
    expect(still).toMatch(/qs-reveal v26[^"]* open revealed/);
    expect(still).toContain('data-qrw>1,020<');
  });
});
