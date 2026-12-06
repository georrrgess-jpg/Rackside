# Rackside V11 "After Hours": runbook and interface contract

Baseline (before V11): 521 tests pass; `release/rackside-mobile.html` = 15,967,053 bytes; limit 16,000,000 bytes, target headroom >= 8,000 bytes. V11 therefore has about 24,900 bytes of raw growth available unless a size-recovery pass frees more (see owner W0).

Baseline friction found by reading the code (confirmed or refuted by playtest in the QA report):
- Academy and sandbox drills settle then return to a list; a miss resets after ~1.1 s but shows no "where the white stopped vs the target" and no medal. Retry exists in the HUD but Next does not.
- Results for drills use a toast/sheet that can cover the table before the player sees the leave.
- Shot Review has no way to keep a shot.

## Shared interfaces (all workers code to these; do not rename)

```ts
// src/game/chapters-v11.ts  (Content owner)
export interface LeaveLayout {
  id: string;                 // v11-leave-stop-line ...
  name: string; order: number;   // 1..6, recommended order
  kind: 'pot' | 'bank' | 'eight';
  ball: number; pocket: number;  // object ball and required pocket (0..5 POCKETS index)
  call?: number;                 // 'eight': called pocket (the 8 is live)
  balls: [number, number, number][]; // [n, x, y] object balls INCLUDING blockers; cue ball start in `cue`
  cue: [number, number];
  outer: Zone; inner: Zone;      // circles in table units (see Zone in data.ts); Silver = outer, Gold = inner
  bankWall?: Wall;               // 'bank': the object ball must touch a cushion before the pot (this wall is the intended one)
  tip: string;                   // one short aiming/speed cue shown before the shot
  hint: string;                  // optional hint offered after two unsuccessful attempts
  coins: number; xp: number;     // lifetime totals from the brief; Bronze pays 15/10, Silver pays the remainder
  gold: Strike[];                // verified deterministic Gold solution(s) (witness), 1 stroke each
  silver: Strike;                // verified deterministic Silver-only-or-better solution
}
export interface BoardCard { id: string; name: string; layouts: [string, string, string]; coins: number; xp: number; item?: string }
export interface Encounter { id: string; name: string; unlock: string; rating: 650 | 800 | 950; intro: string; win: string; coins: number; xp: number; item: string; snapshot: ... }
export const LEAVE_LAYOUTS: LeaveLayout[]; export const BOARD_CARDS: BoardCard[]; export const ENCOUNTERS: Encounter[];
```

```ts
// src/game/afterHours.ts  (Gameplay owner). Pure, deterministic.
export type Medal = 0 | 1 | 2 | 3;               // none, bronze, silver, gold
export interface LeaveVerdict { medal: Medal; pot: boolean; foul: boolean; bank: boolean; end: { x: number; y: number }; where: 'inner' | 'outer' | 'outside'; side: string; message: string }
export function judgeLeave(l: LeaveLayout, r: { events: SimEvent[]; post: Ball[]; call: number }): LeaveVerdict;
export function leaveLesson(l: LeaveLayout): Lesson;   // sandbox lesson whose success == Bronze (legal pot), so the controller treats a Bronze as a clear
export function boardSpotlight(nowMs: number): number;  // whole weeks from 2026-01-05T00:00Z, nonnegative modulo 4
export function nextObjective(s: SaveData, nowMs: number): { kind: string; id: string; label: string } | null;
// src/game/savedShots.ts  (Gameplay owner): compact encode/decode/validate/restore of up to 4 clips
```

```ts
// src/game/v11.ts  (Progression owner). Save version 7 -> 8, namespace s.v11
export interface V11State {
  lines: Record<string, { best: Medal; tries: number }>;
  board: Record<string, [Medal, Medal, Medal]>;       // per card, per slot best medal
  wins: string[];                                      // encounter ids with a first win
  claims: string[];                                    // bounded claim keys: ll:<id>:b, ll:<id>:s, bd:<card>, vw:<id>, ah:open
  shots: SavedShot[]; shotSeq: number;                 // <= 4 clips, persisted id sequence
  seen?: string[];                                     // onboarding "seen" flags, bounded
}
export function newV11(): V11State; export function repairV11(v: unknown): V11State;
export interface V11Reward { coins: number; xp: number; items: string[]; claimed: string[] }
export function commitLeave(s: SaveData, layoutId: string, medal: Medal, ctx: { card?: string; slot?: number }): { reward: V11Reward; newBest: boolean; firstBronze: boolean; firstSilver: boolean; cardDone: boolean };
export function commitEncounterWin(s: SaveData, id: string): V11Reward;
```

All payouts go through ONE save operation per result (progress + reward + claim keys together) and use the existing coin/XP/level machinery (`addCoins`/`addXp`-equivalents in economy.ts, level-ups and `grantEarned`). No retroactive payouts on migration. Totals: Leave Lines 280c/200xp, Board 280c/170xp, Velvet 300c/200xp = 860 coins, 570 XP, plus four earned cosmetics.

## Workstreams and file ownership

| Owner | Files |
|---|---|
| W0 size recovery | assets only (recompress or drop non-essential assets), `scripts/artifact.mjs` size gate |
| Content | `src/game/chapters-v11.ts`, `src/game/data.ts` (V11 entries only), `scripts/solve-v11.ts`, `tests/v11-content.test.ts` |
| Gameplay | `src/game/afterHours.ts`, `src/game/savedShots.ts`, controller hooks for Velvet racks, `tests/v11-gameplay.test.ts` |
| Progression | `src/game/v11.ts`, V11 parts of `src/game/save.ts` and `src/game/economy.ts`, `tests/v11-progress.test.ts` |
| UI | `src/features/afterhours.ts`, `src/features/afterhours.css`, Saved Shots screen, Home/Club entry points via slots |
| QA | `tests/v11-*.test.ts` additions, playtest scripts in the scratchpad, `docs/UPDATE_REPORT_V11.md` evidence |
| Integrator (main session) | `src/features/index.ts`, router/shared hooks, central results dispatch, builds, commits |

Rules for everyone: no commits; do not edit files you do not own except for minimal, named hooks; short final report only.
