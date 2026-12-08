import { describe, it, expect } from 'vitest';
import { readdirSync, statSync } from 'node:fs';
import { VENUES } from '../src/game/data';

describe('V15 venue hero art', () => {
  const files = new Set(readdirSync('src/assets/hero').filter((f) => f.endsWith('.avif')));
  it('every venue has a hero image', () => {
    for (const v of VENUES) expect(files.has(`${v.art.replace('venue_', 'hero_')}.avif`), v.id).toBe(true);
  });
  it('heroes stay small (single-file budget)', () => {
    let total = 0;
    for (const f of files) {
      const n = statSync(`src/assets/hero/${f}`).size;
      expect(n, f).toBeLessThan(12_000);
      total += n;
    }
    expect(total).toBeLessThan(300_000);
  });
});
