import { item } from '../game/data';
import type { SaveData } from '../game/save';
import type { TableLook } from './table';

/** The player's table look from equipped felt, rail and trim; Classic trim and any missing item fall back safely. */
export function tableLook(s: SaveData, override?: { trim?: string; felt?: string }): TableLook {
  const felt = item(override?.felt ?? s.equipped.felt ?? 'felt-teal')?.colors ?? { felt: '#137d73', dark: '#0d5c55' };
  const tid = override?.trim ?? s.equipped.trim ?? 'trim-classic';
  const t = tid !== 'trim-classic' ? item(tid) : undefined;
  const c = t?.slot === 'trim' ? t.colors : undefined;
  return {
    felt: felt.felt ?? '#137d73',
    feltDark: felt.dark ?? '#0d5c55',
    brass: !c && s.equipped.rail === 'brass-rail',
    trim: c ? { wood: c.wood, wood2: c.wood2, metal: c.metal, dia: c.dia } : null,
  };
}
