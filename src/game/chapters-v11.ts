/**
 * V11 "After Hours" content: Leave Lines layouts, Midnight Board cards, Velvet's Comeback Racks.
 * Types are the shared interface (docs/V11_RUNBOOK.md); the Content owner fills the arrays.
 */
import type { Strike } from '../core/physics';
import type { Zone, Wall } from './data';

export type Medal = 0 | 1 | 2 | 3;

export interface LeaveLayout {
  id: string;
  name: string;
  /** 1..6, the recommended play order */
  order: number;
  kind: 'pot' | 'bank' | 'eight';
  ball: number;
  /** required pocket index */
  pocket: number;
  /** 'eight': the called pocket (the 8 is live) */
  call?: number;
  /** [n, x, y] object balls including blockers; the cue ball starts at `cue` */
  balls: [number, number, number][];
  cue: [number, number];
  /** Silver = outer, Gold = inner (circles, table units) */
  outer: Zone;
  inner: Zone;
  bankWall?: Wall;
  /** one short aiming/speed cue shown before the shot */
  tip: string;
  /** optional hint offered after two unsuccessful attempts */
  hint: string;
  /** lifetime totals: Bronze pays 15 coins / 10 XP, Silver pays the remainder */
  coins: number;
  xp: number;
  /** verified deterministic solutions (one stroke each) */
  gold: Strike[];
  silver: Strike;
}

export interface BoardCard {
  id: string;
  name: string;
  layouts: [string, string, string];
  coins: number;
  xp: number;
  item?: string;
}

export interface Encounter {
  id: string;
  name: string;
  /** rule: 'two-bronze' | previous encounter id */
  unlock: string;
  /** nearest calibrated Ranked profile rating: 650 | 800 | 950 */
  rating: 650 | 800 | 950;
  intro: string;
  win: string;
  coins: number;
  xp: number;
  item: string;
}

export const LEAVE_LAYOUTS: LeaveLayout[] = [];
export const BOARD_CARDS: BoardCard[] = [];
export const ENCOUNTERS: Encounter[] = [];
