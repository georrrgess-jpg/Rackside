/**
 * V15 venue themes: one small record per room that drives how the match stage is lit. Presentation only (no save,
 * no gameplay): the table bake (venue-light.ts), the glow around the table (scene.ts) and the room behind it
 * (src/features/venue-stage.ts) all read the same record, so a room looks like one place.
 */
import { RANKS } from '../game/rating';

export type LightStyle = 'pendants' | 'spot' | 'window' | 'cove' | 'neon' | 'edge';
export type RailMat = 'wood' | 'brass' | 'chrome' | 'stone';
/** the kind of slow accent drawn over the room (src/features/venue-stage.ts) */
export type Accent = 'dust' | 'neon' | 'rain' | 'fireflies' | 'sparks' | 'strings' | 'beam' | 'stars' | 'none';

export interface VenueTheme {
  /** key light that falls on the cloth (soft-light), a warm or cold colour */
  lamp: string;
  /** deep colour the corners fall into (multiply); never black, so the room's mood reaches the cloth */
  shade: string;
  /** colour of the light bounced around the table onto the floor and the rail edge */
  glow: string;
  /** a second colour for two-tone rooms (neon), else the glow */
  glow2?: string;
  mat: RailMat;
  style: LightStyle;
  accent: Accent;
  /** overall strength of the cloth lighting, 1 by default */
  k?: number;
  /** V23 Ranked arena: the rank colour for the cloth markings and the rail pinstripe (venue-light.ts) */
  arena?: string;
}

export const THEMES: Record<string, VenueTheme> = {
  neighborhood: { lamp: '#ffc880', shade: '#1a0e30', glow: '#ff9a60', mat: 'wood', style: 'pendants', accent: 'strings' },
  'maple-rec': { lamp: '#ffd9a0', shade: '#2a1608', glow: '#e0a453', mat: 'wood', style: 'pendants', accent: 'dust' },
  rooftop: { lamp: '#ffb080', shade: '#200a30', glow: '#ff7ab0', mat: 'wood', style: 'window', accent: 'strings' },
  'corner-diner': { lamp: '#ffb070', shade: '#2a0808', glow: '#e07a4f', mat: 'chrome', style: 'pendants', accent: 'dust' },
  harbor: { lamp: '#ffcf8a', shade: '#120e2a', glow: '#ff9a6a', mat: 'wood', style: 'window', accent: 'strings' },
  'bowling-annex': { lamp: '#ffc678', shade: '#3a0d0a', glow: '#ff7a3a', mat: 'wood', style: 'pendants', accent: 'neon' },
  'vinyl-room': { lamp: '#f0b8ff', shade: '#1c0a28', glow: '#c99ad6', mat: 'wood', style: 'pendants', accent: 'dust' },
  championship: { lamp: '#ffd88a', shade: '#14082a', glow: '#b07aff', mat: 'brass', style: 'spot', accent: 'beam' },
  brickworks: { lamp: '#ffb27a', shade: '#2a0f0a', glow: '#c8643c', mat: 'wood', style: 'pendants', accent: 'dust' },
  'night-market': { lamp: '#ffc060', shade: '#1a0a30', glow: '#ff9a3a', mat: 'wood', style: 'pendants', accent: 'strings' },
  'skyline-arcade': { lamp: '#ff6fd8', shade: '#12062a', glow: '#ff3fb4', glow2: '#35d8ff', mat: 'chrome', style: 'neon', accent: 'neon' },
  'sunset-motel': { lamp: '#ffcfa8', shade: '#14283a', glow: '#ff9f6a', mat: 'chrome', style: 'window', accent: 'dust' },
  rainline: { lamp: '#ffc060', shade: '#060f20', glow: '#5ab0ff', glow2: '#ffb347', mat: 'chrome', style: 'window', accent: 'rain' },
  glasshouse: { lamp: '#fff0c0', shade: '#0a2a1a', glow: '#f0b86a', mat: 'brass', style: 'window', accent: 'fireflies' },
  'cedar-lodge': { lamp: '#ffb866', shade: '#10180c', glow: '#e08a3c', mat: 'wood', style: 'pendants', accent: 'sparks' },
  meridian: { lamp: '#ffbe70', shade: '#0a1030', glow: '#ffa860', mat: 'brass', style: 'spot', accent: 'stars' },
  'crown-room': { lamp: '#ffd070', shade: '#120408', glow: '#d4a03a', mat: 'brass', style: 'pendants', accent: 'dust' },
  'marble-gallery': { lamp: '#e8e0ff', shade: '#1c1830', glow: '#a08ae0', mat: 'stone', style: 'cove', accent: 'dust' },
  'ember-theater': { lamp: '#ffb868', shade: '#200808', glow: '#ff8a4c', mat: 'brass', style: 'spot', accent: 'sparks' },
  'aurora-club': { lamp: '#9fffe8', shade: '#120a2e', glow: '#7fe8d0', glow2: '#b48aff', mat: 'chrome', style: 'cove', accent: 'beam' },
  'seabreak-ferry': { lamp: '#ffd9a0', shade: '#0a1424', glow: '#d6a84e', mat: 'brass', style: 'window', accent: 'dust' },
  'gilded-hotel': { lamp: '#ffe0a0', shade: '#1a1008', glow: '#e6c27a', mat: 'brass', style: 'spot', accent: 'dust' },
  'lantern-library': { lamp: '#ffcf7a', shade: '#0a1a10', glow: '#3f8a5a', mat: 'wood', style: 'pendants', accent: 'dust' },
  'rinkside-lounge': { lamp: '#cfeaff', shade: '#04122a', glow: '#7fc8e8', mat: 'chrome', style: 'cove', accent: 'beam' },
  'clocktower-loft': { lamp: '#ffc060', shade: '#1a1006', glow: '#e8a33a', mat: 'brass', style: 'cove', accent: 'dust' },
  observatory: { lamp: '#ffcf90', shade: '#060c24', glow: '#c88a5a', mat: 'brass', style: 'spot', accent: 'stars' },
  'lighthouse-keep': { lamp: '#fff0b0', shade: '#0a1220', glow: '#e8d27a', mat: 'wood', style: 'window', accent: 'beam' },
  'grand-arena': { lamp: '#ffffff', shade: '#05050a', glow: '#cfd8ff', mat: 'chrome', style: 'spot', accent: 'beam', k: 1.1 },
  'monorail-lounge': { lamp: '#8ff0e0', shade: '#031a1e', glow: '#46d6c0', mat: 'brass', style: 'cove', accent: 'none' },
  'sapphire-vault': { lamp: '#9bbcff', shade: '#020a2a', glow: '#5a9aff', mat: 'brass', style: 'spot', accent: 'none' },
  'caldera-lounge': { lamp: '#ff9a50', shade: '#1a0502', glow: '#ff5a1e', mat: 'brass', style: 'edge', accent: 'none' },
  'pinnacle-hall': { lamp: '#fff2c8', shade: '#1a1228', glow: '#f4d27a', mat: 'stone', style: 'window', accent: 'none' },
};

/**
 * V23 Ranked arena, one per rank (and 'arena-hidden' through placement): a cool white spotlight on a dark
 * hall, the rank's colour in the glow around the table, its pinstripe and its cloth markings.
 */
const arena = (c: string): VenueTheme => ({ lamp: '#eef2ff', shade: '#03040a', glow: c, mat: 'chrome', style: 'spot', accent: 'none', k: 1.05, arena: c });
for (const r of RANKS) THEMES[`arena-${r.id}`] = arena(r.color);
THEMES['arena-hidden'] = arena('#9d8cc4');

export const venueTheme = (id: string): VenueTheme | null => THEMES[id] ?? null;
