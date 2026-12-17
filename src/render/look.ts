import { item } from '../game/data';
import type { SaveData } from '../game/save';
import type { TableLook } from './table';
import { ballSpec } from './balls';

/**
 * The player's table look from equipped felt, rail, trim and ball set, plus Table Clarity.
 * Classic trim, Classic balls and any missing item fall back safely.
 */
export function tableLook(s: SaveData, override?: { trim?: string; felt?: string; balls?: string }): TableLook {
  const fi = item(override?.felt ?? s.equipped.felt ?? 'felt-teal');
  const felt = fi?.colors ?? { felt: '#137d73', dark: '#0d5c55' };
  const tid = override?.trim ?? s.equipped.trim ?? 'trim-classic';
  const t = tid !== 'trim-classic' ? item(tid) : undefined;
  const c = t?.slot === 'trim' ? t.colors : undefined;
  const bi = item(override?.balls ?? s.equipped.balls ?? 'balls-classic');
  return {
    felt: felt.felt ?? '#137d73',
    feltDark: felt.dark ?? '#0d5c55',
    brass: !c && s.equipped.rail === 'brass-rail',
    trim: c ? { wood: c.wood, wood2: c.wood2, metal: c.metal, dia: c.dia, sight: t?.sight, cap: t?.cap, finish: t?.pattern } : null,
    weave: fi?.slot === 'felt' ? fi.pattern : undefined,
    balls: ballSpec(bi),
    clarity: !!s.settings?.clarity,
  };
}

/**
 * V23 Ranked arena cloth: every Ranked rack is played on the same deep graphite-navy tournament cloth (explained in
 * the Ranked rules), whatever cloth is equipped. The player's trim, rail, balls and cue still apply.
 */
export const ARENA_CLOTH = { felt: '#1e2a45', feltDark: '#111a2e' };
export function arenaLook(look: TableLook): TableLook {
  return { ...look, felt: ARENA_CLOTH.felt, feltDark: ARENA_CLOTH.feltDark, weave: 'fine' };
}
