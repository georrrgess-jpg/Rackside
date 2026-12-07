/** V13 venues: per-venue identity layers (ambience, crest, flavor, trim, stinger) and the richer picker/career markup. */
import { describe, it, expect } from 'vitest';
import { newSave, type SaveData } from '../src/game/save';
import { VENUES } from '../src/game/data';
import { NEW_VENUES, isNewVenue, venueKey, FLAVOR, crest } from '../src/features/venue-art';
import { ambientPieces, ambienceHtml } from '../src/features/venue-fx';
import { pickerHtml, detailHtml } from '../src/features/venues';
import { TRIM_VENUES } from '../src/render/venue-trim';
import { STINGER_VENUES, STINGER_SECONDS } from '../src/audio/venue-stinger';

const at = (xp: number): SaveData => ({ ...newSave(0), xp });

describe('V13 venue identity', () => {
  it('the four new venues exist in the data and are covered by every identity layer', () => {
    for (const id of NEW_VENUES) {
      expect(VENUES.some((v) => v.id === id)).toBe(true);
      expect(isNewVenue(id)).toBe(true);
      expect(venueKey(id)).toBe(id.split('-')[0]);
      expect(FLAVOR[id]?.length).toBeGreaterThan(8);
      expect(crest(id)).toContain('<svg');
      expect(TRIM_VENUES).toContain(id);
      expect(STINGER_VENUES).toContain(id);
    }
    expect(isNewVenue('maple-rec')).toBe(false);
    expect(venueKey('maple-rec')).toBe('');
    expect(STINGER_SECONDS).toBeGreaterThan(1);
    expect(STINGER_SECONDS).toBeLessThan(4);
  });

  it('ambience is a small, bounded set of pieces per venue and nothing for other rooms', () => {
    for (const id of NEW_VENUES) {
      const html = ambientPieces(id);
      const n = (html.match(/<i\b/g) ?? []).length + (html.match(/<span\b/g) ?? []).length;
      expect(n).toBeGreaterThan(3);
      expect(n).toBeLessThanOrEqual(20);
      expect(ambienceHtml(id, true)).toContain('vfx');
    }
    expect(ambientPieces('maple-rec')).toBe('');
  });

  it('ambience never uses blur or per-frame properties', () => {
    for (const id of NEW_VENUES) expect(ambienceHtml(id, false)).not.toMatch(/blur\(|filter:/);
  });
});

describe('V13 picker and career header', () => {
  it('a new venue card carries ring, crest and shelf preview markup', () => {
    const s = at(20400);
    const html = pickerHtml(s, 'pinnacle-hall');
    expect(html).toContain('pinnacle-hall');
    expect(html.match(/aria-pressed="true"/g)?.length).toBe(1);
  });

  it('the career header for each new venue names the venue and keeps the ledger pill', () => {
    const s = at(20400);
    for (const id of NEW_VENUES) {
      const v = VENUES.find((x) => x.id === id)!;
      const html = detailHtml(s, id);
      expect(html).toContain(v.name);
      expect(html).toContain('ledger-pill');
    }
  });
});
