# V17 Physics: hit detection and the opening break

Scope: `src/core/physics.ts`, `src/core/geometry.ts`, `src/core/table.ts` (PHY constants), the strike hook in
`src/core/match.ts`, `src/game/controller.ts` (practice break) and `src/ui/review.ts` (replay). Table units: 880 x 440,
R = 12 (about 2.4 mm per unit).

## A. What disagreed, and why

Harness: `scripts/hit-audit-lib.ts`. It generates layouts biased toward thin cuts and grazes, asks the guide
(`guideGeometry`) where the cue ball first touches something, then plays the same shot through the controller's
fixed-step accumulator at 60 Hz, 30 Hz and a jittered frame rate, and compares the first real contact (ball, rail,
jaw, pocket, contact point, object-ball line).

| Cause | Symptom |
| --- | --- |
| Discrete overlap test at the end of each sub-step, with only "overlapping and closing" pairs getting an impulse | A graze whose centre path just clips the ghost ball (gap under about 0.1 unit) was missed, so "looks like a hit, slightly misses". 8.95% of all layouts, 80% of them at gaps under 0.1 unit |
| Cushion and ball contacts resolved in index order inside a sub-step | Phantom hits and wrong first ball near pocket mouths and cushions |
| The guide treated every cushion as a straight plane; the sim has real jaws and rounded ends | Rail point and bounce direction wrong at pocket mouths (rail-mismatch) |
| Pairs in a cluster resolved one at a time in index order | Result depended on ball numbers; breaks and frozen pairs were not physical |

Aim input was checked as well. The fine-aim steps are 0.00035 rad (keyboard fine), 0.0017 rad (arrows and wheel
taps) and 0.00105 rad per pixel (fine wheel). At 600 units that is 0.2 to 1 unit at the object ball, well under
a ball diameter, so no change was needed. In a live run the stroke's strike angle equalled the drawn aim angle to
the last bit, and the cue ball was at exactly the drawn position at release (`window.__rackside.app.ctl`, 390x844).
There is no aim magnetism anywhere; none was added.

### Fix

- `advance(sim, h)` in `physics.ts` replaces the per-sub-step overlap pass. For every approaching pair it solves the
  exact time of impact from `|rel + w s| = 2R`, handles the earliest one, advances all balls to that instant,
  applies the impulse, and repeats (at most 64 events per sub-step). Contacts within `PHY.WIN` (60 microseconds) are
  solved together with a projected Gauss-Seidel pass (24 iterations, accumulated impulses clamped at zero, so energy
  cannot be created). A cluster therefore behaves the same whatever the ball numbers.
- A cushion met earlier in the same sub-step is reflected first (`cushionTouch`, exact capsule hit over `SEGMENTS`).
- `castWall` in `geometry.ts` ray-casts exactly against the jaws and pocket circles near the pockets, and the guide's
  rail bounce is the general `d - 2(d.n)n`. `castRail` is kept for the controller's bank-suggestion code.
- The fixed step (`PHY.DT` = 1/120 s) and `MAX_SUB_TRAVEL` are unchanged. Sub-steps still follow the fastest ball.
  Nothing in the controller's frame loop changed, so it is still frame-rate independent.

### Measured (6000 layouts x 3 frame sources, `npx vite-node scripts/hit-audit.ts 6000 7`)

| | before | after |
| --- | --- | --- |
| Disagreements (guide vs sim) | 537 (8.95%) | 1 (0.017%) |
| missed-ball | 347 | 0 |
| wrong-ball | 94 | 0 |
| rail / jaw mismatch | 94 | 1 (a jaw-tip glance into the side pocket) |
| phantom-hit | 2 | 0 |
| Gap bucket [-0.02, 0) units | 274 of 534 wrong | 0 wrong |
| Different result at 30 Hz / jitter vs 60 Hz | 0 | 0 |
| Object-ball line error where contact agrees | 0 deg | 0 deg |

Seed 1 gives 2 of 6000 (0.033%): the same jaw case and one tie where the cue meets two touching balls within
0.02 unit of each other (a 0.0009-unit graze on one of them). Such ties are inherent to simultaneous contact.

## B. The opening break

Rack (`rack()` in `physics.ts`): apex on the foot spot, rows `D cos 30` apart with `D = 2R + PHY.RGAP`, so all 30
neighbour pairs sit a hairline apart but never overlap. Per-ball jitter is `PHY.RJIT`. The 8 is in the middle of the
third row; the two back corners hold one solid and one stripe (existing rule, unchanged). The cue ball starts behind
the head string.

Break power: `strikeVecFor(balls, strike)` multiplies the cue speed by `PHY.BREAKV` (1.3) only when the balls are the
untouched opening rack (`isOpeningRack`). Full HUD power is therefore 4160 units/s (about 9.9 m/s, about 22 mph);
any other shot is unchanged. `match.beginShot`, the practice path in the controller and the review replay all use it.

Cushion and ball restitution fall with impact speed (`restitution()`): full value up to `PHY.VE0` (2500 u/s), the
`EBH`/`ECH` value at `VE1` (4200 u/s). Ordinary shots (max 3200 u/s on a non-break) are barely affected; a hard break
rebounds less and the balls keep spreading instead of ricocheting.

### Constants

| Constant | Old | New | Meaning |
| --- | --- | --- | --- |
| `PHY.BREAKV` | none (1) | 1.3 | opening-rack strike multiplier |
| `PHY.WIN` | none | 0.00006 s | simultaneous-contact window |
| `PHY.VE0` / `VE1` | none | 2500 / 4200 u/s | restitution fall-off range |
| `PHY.EBH` / `ECH` | = EB / EC | 0.86 / 0.65 | ball / cushion restitution at VE1 |
| `PHY.RGAP` | 0 | 0.14 | gap between racked balls (units) |
| `PHY.RJIT` | 0 | 0.049 | rack jitter per axis (units) |

The break is very sensitive to the rack gap (0.05 gave 0.26 pots and 31% scratches off-centre; 0.2 gave 1.5 pots
but too few rail contacts). Cushion restitution at break speed (`ECH`) barely changes the results.

### Before / after (2000 seeded breaks per row, `npx vite-node scripts/break-run.ts 2000`)

"centre" aims at the apex ball. "off 3" is 3 units to either side. "mixed" is a human-like break: cue spot anywhere in
the kitchen's middle, aim error about 6 units.

| Setting | Pots mean (before / after) | Scratch % | 8 on the break % | Reach foot rail % | Rail contacts (balls) | Apex ball momentum share | Cue ball ends in head half % |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0.50 centre | 0.11 / 0.87 | 0.0 / 0.0 | 0.0 / 0.0 | 100 / 38 | 3.9 / 2.4 | 0.07 / 0.01 | 0 / 0 |
| 0.50 off 3 | 0.11 / 1.00 | 0.0 / 0.0 | 0.0 / 0.0 | 100 / 100 | 4.0 / 2.6 | 0.07 / 0.03 | 0 / 0 |
| 0.75 centre | 0.75 / 1.02 | 0.0 / 0.8 | 0.0 / 0.0 | 96 / 96 | 5.8 / 4.8 | 0.08 / 0.01 | 0 / 98 |
| 0.75 off 3 | 0.75 / 1.49 | 0.1 / 0.1 | 0.0 / 0.0 | 98 / 100 | 5.4 / 4.7 | 0.08 / 0.02 | 7 / 98 |
| 1.00 centre | 1.20 / 1.50 | 0.3 / 0.3 | 0.1 / 0.0 | 99 / 96 | 6.4 / 6.7 | 0.08 / 0.01 | 2 / 97 |
| 1.00 off 3 | 1.01 / 1.26 | 1.6 / 4.3 | 0.0 / 0.1 | 95 / 96 | 6.1 / 6.3 | 0.08 / 0.02 | 23 / 92 |
| 1.00 mixed | 0.96 / 1.13 | 3.3 / 12.8 | 0.1 / 0.1 | 96 / 98 | 6.3 / 6.8 | 0.08 / 0.04 | 21 / 55 |
| 0.85 mixed | 0.81 / 1.20 | 1.9 / 10.9 | 0.1 / 0.1 | 97 / 97 | 5.8 / 5.7 | 0.08 / 0.04 | 12 / 56 |

Read-out: full power now pots 1.1 to 1.5 balls on average (0 to 3 for nearly all breaks, 3+ at about 3%), scratches
about 11 to 13% for a human-like break (0.3 to 4% when aimed dead centre), pots the 8 in about 0.1%, and the balls reach
and rebound off the far cushion. The apex ball no longer takes the momentum. The cue ball now recoils off the cluster and
ends in the head half (92 to 98% of aimed breaks) instead of following through to the foot half, as it did before. Before, a 0.5 power break potted nothing (0.11); now it pots about
one ball. Overlaps and tunnelled balls: 0 in all 16,000 breaks; deepest transient overlap 0.65 units (1.5 mm) in a
cluster at full power, resolved within the same step.

### Sim cost

Milliseconds of CPU per simulated second, median of 5 runs, same machine, same shots (the machine is noisy, so treat
the ratio as 5 to 15%):

| Case | before | after |
| --- | --- | --- |
| 15-ball break, full power | about 1.1 | about 1.2 |
| 400 mid-game shots | about 0.57 | about 0.61 |

Both are inside the 20% budget. The break takes a few more sub-steps (the boost raises the opening speed).

## Compatibility notes

- `ENGINE_VERSION` is still 2. Saved clips and turning moments recorded before V17 may replay slightly differently
  (grazes and break clusters now resolve differently). Bump it if old clips should be invalidated.
- Rewritten test expectations: Break Lab `CLEAN` and `SCRATCH` strike offsets, the Local Versus break-scratch helper
  (its angle offset, and the handoff test now compares `bihActive()` with the stored `rules.bih`), and the stored
  witnesses of Cut and Settle, Two-Rail Route and Green Room 2 (regenerated with `scripts/solve-drills.ts`).
- `docs/ranked-calibration.json` was not regenerated. AI breaks now use the boosted strike, so the ranked AI's break
  results shift a little; rerun the calibration if the numbers matter.
- No save-format change.

## Rerun

```
npx vite-node scripts/hit-audit.ts 6000 7        # hit audit: layouts, seed
npx vite-node scripts/break-run.ts 2000          # break table and sim cost
npx vitest run tests/v17-hits.test.ts tests/v17-break.test.ts
npx vite-node scripts/solve-drills.ts <drill-id> # re-solve a drill witness after a physics change
```
