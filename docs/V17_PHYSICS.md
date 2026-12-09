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

### Why the cue ball used to fly back to the head rail

In a first pass the cue ball ended in the head third in 92 to 98% of aimed full-power breaks. The cause was a double
hit. The cue strikes the apex ball, and the apex ball (pushed by the two balls behind it at 30 degrees) bounces
straight back, because a hard sphere meeting a tight pair reverses when its restitution is above 0.67. It then hit the
cue ball a second time, a few microseconds later, with full restitution, and drove it back down the table. Real balls
stay in contact for a few hundred microseconds, so they never really part and re-collide with a bounce. Restitution,
rack gap and jitter were not the cause (lowering restitution made the cue ball recoil more, not less).

Fix: the sim remembers when each pair last collided (`Sim.hit`). A pair that collides again within `PHY.CT` (0.2 ms)
keeps only `PHY.EAG` (85%) of the normal bounce. This is also a little more realistic for any frozen-ball double kiss.

### Constants

| Constant | Old | New | Meaning |
| --- | --- | --- | --- |
| `PHY.BREAKV` | none (1) | 1.3 | opening-rack strike multiplier |
| `PHY.WIN` | none | 0.00006 s | simultaneous-contact window |
| `PHY.CT` / `EAG` | none | 0.0002 s / 0.85 | re-hit inside CT keeps this share of the bounce |
| `PHY.VE0` / `VE1` | none | 2500 / 4200 u/s | restitution fall-off range |
| `PHY.EBH` / `ECH` | = EB / EC | 0.83 / 0.65 | ball / cushion restitution at VE1 |
| `PHY.RGAP` | 0 | 0.14 | gap between racked balls (units) |
| `PHY.RJIT` | 0 | 0.049 | rack jitter per axis (units) |

The break is very sensitive to the rack gap (0.05 gave 0.26 pots and 31% scratches off-centre; 0.2 gave 1.5 pots
but too few rail contacts) and to `WIN` (smaller windows cut the rail contacts from 6.5 to 3.5).

### Before / after (2000 seeded breaks per row, `npx vite-node scripts/break-run.ts 2000`)

"centre" aims at the apex ball. "off N" is N units to either side. "mixed" is a human-like break: cue spot anywhere in
the kitchen's middle, aim error about 5 units on average. Each cell is before / after (before = V16 physics).

| Setting | Pots mean | Scratch % | 8 on the break % | Reach foot rail % | Balls touching a rail | Apex ball momentum share |
| --- | --- | --- | --- | --- | --- | --- |
| 0.50 centre | 0.11 / 0.87 | 0.0 / 0.0 | 0.0 / 0.0 | 100 / 38 | 3.9 / 2.4 | 0.07 / 0.01 |
| 0.75 centre | 0.75 / 1.04 | 0.0 / 0.7 | 0.0 / 0.0 | 96 / 96 | 5.8 / 4.8 | 0.08 / 0.01 |
| 0.75 off 3 | 0.75 / 1.53 | 0.1 / 0.3 | 0.0 / 0.0 | 98 / 100 | 5.4 / 4.7 | 0.08 / 0.02 |
| 1.00 centre | 1.20 / 1.56 | 0.3 / 1.0 | 0.1 / 0.0 | 99 / 95 | 6.4 / 6.4 | 0.08 / 0.01 |
| 1.00 off 3 | 1.01 / 1.36 | 1.6 / 1.9 | 0.0 / 0.0 | 95 / 95 | 6.1 / 6.3 | 0.08 / 0.02 |
| 1.00 off 6 | 0.79 / 0.79 | 2.6 / 21.1 | 0.0 / 0.1 | 98 / 100 | 5.9 / 6.9 | - / 0.05 |
| 1.00 mixed | 0.96 / 1.16 | 3.3 / 9.6 | 0.1 / 0.1 | 96 / 98 | 6.3 / 6.6 | 0.08 / 0.04 |
| 0.85 mixed | 0.81 / 1.20 | 1.9 / 9.9 | 0.1 / 0.1 | 97 / 97 | 5.8 / 5.6 | 0.08 / 0.04 |

Final position of the cue ball (share of non-scratch breaks ending in the head / middle / foot third of the table,
x under 293 / under 587 / the rest). V17 first pass is the version before the double-hit fix above.

| Setting | V16 | V17 first pass | V17 now | Mean x now |
| --- | --- | --- | --- | --- |
| 1.00 centre | 0 / 98 / 2 | 93 / 5 / 2 | 23 / 74 / 3 | 369 |
| 1.00 off 3 | 11 / 60 / 29 | 87 / 11 / 3 | 33 / 64 / 3 | 328 |
| 1.00 off 6 | 11 / 26 / 63 | - | 21 / 37 / 42 | 488 |
| 1.00 mixed | 13 / 48 / 39 | 39 / 31 / 29 | 23 / 46 / 32 | 468 |
| 0.75 centre | 0 / 1 / 99 | 5 / 92 / 2 | 7 / 91 / 2 | 364 |

Read-out: full power pots 1.2 to 1.6 on average (0 to 3 for nearly every break, 3 or more in about 3%), a human-like
break scratches about 10% (an aimed one 1 to 2%), the 8 drops in about 0.1%, the balls reach and rebound off the far
cushion, and the apex ball no longer takes the momentum. The cue ball recoils a little and ends mostly mid-table with
roughly a quarter to a third in each outer third. A dead-centre hit is the most predictable, so it is the most
mid-table. A deliberate 6-unit offset (a quarter ball) scratches 21%, up from 2.6% under V16, because the cue ball now
deflects properly toward the side and corner pockets (in the mixed setting about two thirds of scratches go in the side pockets).
Overlaps and tunnelled balls: 0 in all breaks; the deepest transient overlap is under 1 unit (2 mm) in a cluster.

### AI breaks (1500 seeded racks per row, the rival AI's own break: random kitchen spot, aim noise `brk`)

| `brk` (degrees) | Pots / break | Scratch % | Legal break % | Keeps the turn % | 8 on the break % |
| --- | --- | --- | --- | --- | --- |
| 1.2 | 0.86 / 1.07 | 6.9 / 11.3 | 90.9 / 88.3 | 66.1 / 66.5 | 0.1 / 0.4 |
| 0.9 | 0.91 / 1.10 | 4.5 / 11.7 | 93.9 / 87.9 | 71.1 / 68.0 | 0.0 / 0.2 |
| 0.5 | 1.01 / 1.22 | 2.0 / 10.7 | 96.5 / 89.1 | 76.1 / 74.1 | 0.0 / 0.1 |

The chance to keep the turn is about the same (a point or two lower), but the strongest rivals now scratch about 11%
instead of 2%, so break skill matters less between rivals (the scratch rate no longer falls with a lower `brk`). The
AI pots more balls on average. Ranked calibration was not regenerated.

### Sim cost

Milliseconds of CPU per simulated second, best of several runs on a noisy machine (other work was running), same shots:

| Case | before | after |
| --- | --- | --- |
| 15-ball break, full power | about 1.10 | about 1.30 (the new break is struck 30% harder, so it takes more sub-steps) |
| 400 mid-game shots | about 0.56 | about 0.63 |

Mid-game is about +10 to 15%; the break is about +15 to 20% (the budget is 20%).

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
