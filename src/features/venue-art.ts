/**
 * V13 venue identity for the four rooms past the Grand Arena: a crest glyph, a one-line flavor and the
 * palette keys every surface shares (picker card, Career banner, arrival sequence, cup sheet, the match
 * ambience). Code-drawn SVG only; nothing here reads or changes the save.
 */
export const NEW_VENUES = ['monorail-lounge', 'sapphire-vault', 'caldera-lounge', 'pinnacle-hall'] as const;
export const isNewVenue = (id: string): boolean => (NEW_VENUES as readonly string[]).includes(id);

/** short class suffix used by CSS (`v-monorail`, ...) */
export const venueKey = (id: string): string => (isNewVenue(id) ? id.split('-')[0] : '');

export const FLAVOR: Record<string, string> = {
  'monorail-lounge': 'Night-train lounge',
  'sapphire-vault': 'Behind the vault door',
  'caldera-lounge': 'Lava-light resort',
  'pinnacle-hall': 'Above the clouds',
};

/** crest glyphs on a 48 box, drawn with currentColor; `fill` parts use the room accent through opacity */
const CREST: Record<string, string> = {
  // a monorail car seen head-on: roof, windscreen, headlamps and the beam it rides
  'monorail-lounge':
    '<path d="M9 36V19c0-6 4-10 15-10s15 4 15 10v17z" fill="currentColor" opacity=".22"/><path d="M9 36V19c0-6 4-10 15-10s15 4 15 10v17z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><path d="M14 18h20v8H14z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="15" cy="31" r="2.2" fill="currentColor"/><circle cx="33" cy="31" r="2.2" fill="currentColor"/><path d="M4 41h40" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M12 41v3M36 41v3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  // a vault wheel: rim, bolts, spokes and hub
  'sapphire-vault':
    '<circle cx="24" cy="24" r="18" fill="currentColor" opacity=".2"/><circle cx="24" cy="24" r="18" fill="none" stroke="currentColor" stroke-width="2.6"/><circle cx="24" cy="24" r="11.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M24 6v8M24 34v8M6 24h8M34 24h8M11.3 11.3l5.6 5.6M31.1 31.1l5.6 5.6M36.7 11.3l-5.6 5.6M16.9 31.1l-5.6 5.6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="24" cy="24" r="4" fill="currentColor"/>',
  // a volcano with a lava plume and two embers
  'caldera-lounge':
    '<path d="M5 40 18 17h12l13 23z" fill="currentColor" opacity=".24"/><path d="M5 40 18 17h12l13 23z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><path d="M19 17c1-4 4-5 5-9 2 3 5 4 5 9" fill="currentColor"/><path d="M24 40v-9l-3-4M24 31l4-3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/><circle cx="12" cy="11" r="1.7" fill="currentColor"/><circle cx="37" cy="9" r="1.4" fill="currentColor"/>',
  // twin peaks under a sun, on a laurel line
  'pinnacle-hall':
    '<circle cx="24" cy="12" r="5" fill="currentColor"/><path d="M3 40 17 18l7 9 6-12 15 25z" fill="currentColor" opacity=".24"/><path d="M3 40 17 18l7 9 6-12 15 25z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/><path d="M3 44h42" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M24 2v3M12 5l2 2M36 5l-2 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};

export function crest(id: string, cls = 'v-crest'): string {
  const body = CREST[id];
  return body ? `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${body}</svg>` : '';
}
