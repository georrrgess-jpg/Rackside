# V8 drills and rival profiles

This page records how the 16 World Tour drills (`src/game/drills8.ts`) and the 24 World Tour rival profiles (`src/game/chapters8.ts`) were checked. Everything below comes from the real physics, judge and AI planner. Nothing in `src/core/*` was changed.

Re-run the checks with:

- `npx vite-node scripts/solve-drills.ts <id>`: re-solves one drill and writes its witness to `src/game/witnesses.json`.
- `npx vitest run tests/drills8.test.ts`: checks witness replay, tolerance and near misses.
- `npx vite-node scripts/rival-check.ts 100 4`: about 9 minutes on 4 workers. It writes `docs/v8-rivals.json`.
- `npx vitest run tests/rivals8.test.ts`: cheap seeded spot checks, about 2 seconds.

## Part 1: drills

### Tolerance tiers

Each drill declares a check in `V8_DRILL_CHECKS`. The test re-runs the stored witness several ways on every step:

- aim at ±tier and at ±tier/2;
- power ×(1 ± tier);
- the declared near misses, which must all fail.

The tiers never get looser along the tour. The test asserts that.

| Venues | Aim tolerance | Power tolerance |
|---|---|---|
| Maple Rec, Bowling Annex | ±0.40° | ±15% |
| Brickworks, Sunset Motel | ±0.25° | ±10% |
| Cedar Lodge, Marble Gallery | ±0.15° | ±7% |
| Seabreak Ferry, Gilded Hotel | ±0.10° | ±5% |

Maple Rec and Bowling Annex drills are all single-shot, labelled "relaxed", and have no `guideMax`. The test asserts all of these. All 16 witnesses are labelled "relaxed", meaning ±0.0017 rad still succeeds.

Near misses are aim errors of ±2° (±4° for the kick), a power multiplier (×0.4, ×2.2, or ×0.15), and, on sequences, missing the first ball (`step 1`). On multi-step drills a power near miss applies only to the last step unless `step` says otherwise. Some pots cannot be missed by pace alone: a stun into the side, a combination, or a centred 8 ball succeed at almost any power. Those drills omit the power near miss instead of inventing one that cannot fail.

### Per drill

The windows below are measured from the stored witness. They are contiguous success ranges in 0.02° and 1% steps (`scratchpad win.ts`, same judge). "to max" means the stroke still works at full power.

| Drill | Venue | Goal (judge) | Measured window | Near misses that fail |
|---|---|---|---|---|
| Home Corner | Maple Rec | pot-zone: 1 in pocket 5, ring r110 | aim ±0.50°, power −62%/+61% | aim ±2°, power ×0.3, power ×2.2 |
| Follow Lane | Maple Rec | pot-zone: 2 in pocket 2, ring r95 (follow only) | aim ±0.54°, power ±19% | aim ±2°, ×0.4, ×2.2 |
| Split Lane | Bowling Annex | combo: 3 into 11, pocket 0 | aim ±1.46°, power −74%/to max | aim ±2°, ×0.15 |
| Headpin Leave | Bowling Annex | pot-zone + cueRail: 4 in pocket 4, ring r95 | aim −1.20°/+1.10°, power ±40% | aim ±2°, ×0.4, ×2.2 |
| Corner Iron | Brickworks | bank: 5 in pocket 2 | aim ±0.58°, power ±51% | aim ±2°, ×0.4 |
| Short Rail Stop | Brickworks | pot-zone: 6 in pocket 4, small ring r40 (stun) | aim −0.44°/+0.50°, power ±51% | aim ±2°, ×0.4, ×2.2 |
| Deep End | Sunset Motel | pot-zone: 7 in pocket 5, ring r70 (draw) | aim ±0.84°, power ±18% | aim ±2°, ×0.4, ×2.2 |
| Postcard Route | Sunset Motel | route: 1 in pocket 1, one cushion, ring r100 | aim −0.28°/+0.36°, power −14%/+13% | aim ±2°, ×0.4, ×2.2 |
| Shelter | Cedar Lodge | safety: hit the 2, rail, ring r80, hidden from the 12 | aim −0.38°/+0.32°, power ±27% | aim ±2°, ×0.4, ×2.2 |
| Cabin Escape | Cedar Lodge | kick: one rail before the 3 | aim −2.24°/+2.48°, power −43%/+45% | aim ±4°, ×0.4 |
| Traffic Study | Marble Gallery | breakout: 4 in pocket 3, cluster 12/13, 14 opened | aim −0.42°/+0.44°, power −51%/to max | aim ±2°, ×0.4 |
| Clean Frame | Marble Gallery | sequence 5 then 6 | step 1: aim ±0.54°, ±58%; step 2: aim −0.24°/+0.28°, ±77% | aim ±2°, ×0.15, missing the 5 |
| Twin Wake | Seabreak Ferry | route: 7 in pocket 2, two cushions, ring r100 | aim −0.22°/+0.20°, power −8%/+9% | aim ±2°, ×0.4, ×2.2 |
| Docking Angle | Seabreak Ferry | bank: 1 in pocket 3, ring r110 | aim −0.14°/+0.12°, power −7%/+6% | aim ±2°, ×0.4, ×2.2 |
| Private Room | Gilded Hotel | sequence 2 then 3, ring r110 | step 1: aim ±0.57°, to max; step 2: aim ±0.26°, ±14% | aim ±2°, ×0.4 / ×2.2, missing the 2 |
| Grand Closeout | Gilded Hotel | sequence 4 then called 8 | step 1: aim ±0.46°, to max; step 2: aim ±0.88°, to max | aim ±2°, ×0.15, missing the 4 |

Spin restrictions in the check (`spin`) keep the witness honest about the technique the text names:

- Follow Lane: follow only.
- Deep End: draw only.
- Home Corner, Split Lane and Short Rail Stop: centre ball only.
- Cabin Escape: centre, half draw or half follow.

### Layout and text changes

All goal kinds are unchanged. Text now matches what `judgeLesson` actually checks.

- **Home Corner:** ring moved and widened (560,260 r110). The hint now describes a centred stroke.
- **Split Lane:** cue ball moved so the combination is a clean half-ball line.
- **Headpin Leave:** new layout (cue 560,250, 4 at 480,400, ring 600,360 r95, cueRail). The old one needed full draw and had a ±0.15° window. The hint was rewritten.
- **Corner Iron:** cue 672,214, 5 at 700,300. The text no longer says "call it", because the bank judge does not use calls. The same wording was removed from Docking Angle.
- **Short Rail Stop:** small ring at 565,347 r40. The text says "stun the cue ball into the small ring".
- **Deep End:** ring 570,250 r70.
- **Shelter:** text names the cushion requirement (safety goals require a ball to reach a rail after contact).
- **Traffic Study:** new legal layout. The earlier version had touching cluster balls, and its witness potted off a jaw. Text: "so the 14 ends up clear of every other ball" (breakout gap ≥ 36).
- **Twin Wake:** "at least two different cushions" (the route judge counts distinct cushions).
- **Hints updated to describe their witnesses:** Postcard Route (draw off the bottom cushion), Clean Frame, Private Room, Grand Closeout, Traffic Study and Twin Wake.

### Solver change

`scripts/solve-drills.ts` gained a robust mode used only for drills with a `V8_DRILL_CHECKS` entry. Older drills still use the original search, so their witnesses are unaffected.

The original search returned the first success it found. Those witnesses often sat at the edge of their window, so tolerance checks failed. The robust mode works in three stages:

1. It grid-scores strokes by their aim and power window relative to the tier.
2. On non-final steps it looks ahead over the top 12 strokes, so a sequence leaves a playable next ball.
3. It centres aim and power three times.

This goes beyond "goal-shape support only". It was needed to get centred witnesses.

`tests/lessons.test.ts` now expects 48 drills.

## Part 2: rival profiles

### Method (`scripts/rival-check.ts`, `scripts/rival-spots.ts`)

**Racks against fixed references.** Each rival plays 100 racks (150 against Mia) using the real planner and `playHeadless`. Sides alternate the break, and every rival uses the same rack seeds (`50021 + 7g`). Common seeds remove most of the rack-luck difference between rivals. Win rate still moves about ±5–8 points between seed sets, so read close numbers as ties.

- Maple Rec and Bowling Annex play Mia, the 0 XP reference.
- Bowling Annex and every later venue play Sena.
- The early comparators (Mia, Jay, Mara, Leo, Dani, Dex, Ines) play Mia on the same seeds.

**Style pools.** Fixed positions are drawn from seeded random tables. Each rival makes one decision per position:

| Pool | Positions | Selected where | Measures |
|---|---|---|---|
| open | 40 | Sena has a pot with chance ≥ 0.6 | quality of the leave after the pot |
| contested | 60 | best pot chance 0.1–0.5 | how often the rival plays safe |
| contestedLate | 26 | the same, seen through Dante's eye | safety rate at the last three venues |
| bank | 40 | no good direct pot; a bank that actually drops | how often the rival tries the bank |
| combo | 40 | no good direct pot; a combination with chance ≥ 0.15 | how often the rival tries the combination |

Pace (planned pot power) and cut straightness (mean cut cosine) come from the racks.

**Checks.** The script has three kinds of check:

- Style: at least two same-venue differences per venue, with a 5-point margin on the rate checks.
- Difficulty: venue mean win rate rises with tour order.
- Accessibility:
  - Each Maple Rec rival's win rate against Mia is at most the mean of Mara, Leo and Dani (280 XP).
  - Each Bowling Annex rival's is at most the mean of Dex and Ines (420 XP).
  - By construction, both are above the 0 XP level of Mia and Jay.

Last run: **42 of 42 checks pass**, 530 s. Raw numbers are in `docs/v8-rivals.json`.

### Per-rival measurements (last run)

The bank, combo and safe columns are rates on the pools. Power, cut and leave come from the racks.

| Rival | Venue | aim° | vs Mia % | vs Sena % | pots/shot | fouls/rack | bank % | combo % | safe % | power | cut | leave |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Nell | Maple Rec | .37 | 26.7 | | .431 | 1.37 | 0 | 0 | 50.0 | .192 | .871 | .684 |
| Benny | Maple Rec | .35 | 40.0 | | .488 | 1.09 | 32.5 | 0 | 18.3 | .272 | .806 | .698 |
| Jo | Maple Rec | .33 | 47.3 | | .506 | 1.15 | 11.3 | 0 | 24.2 | .241 | .792 | .855 |
| Kitra | Bowling Annex | .215 | 70.7 | 29 | .583 | .64 | 23.8 | 0 | 8.3 | .275 | .792 | .895 |
| Milo | Bowling Annex | .21 | 74.7 | 33 | .598 | .45 | 36.3 | 90 | 10.8 | .254 | .803 | .879 |
| Piper | Bowling Annex | .22 | 72.0 | 34 | .596 | .42 | 35.0 | 0 | 28.3 | .258 | .790 | .927 |
| Rue | Brickworks | .135 | | 28 | .600 | .71 | 22.5 | 0 | 11.7 | .233 | .803 | .860 |
| Cal | Brickworks | .13 | | 36 | .599 | .68 | 12.5 | 0 | 15.8 | .227 | .797 | .881 |
| Vera | Brickworks | .125 | | 52 | .659 | .40 | 28.8 | 0 | 51.7 | .250 | .808 | .894 |
| Skye | Sunset Motel | .10 | | 32 | .604 | .42 | 7.5 | 0 | 25.8 | .220 | .788 | .888 |
| Marcel | Sunset Motel | .097 | | 42 | .669 | .42 | 37.5 | 0 | 7.5 | .264 | .791 | .919 |
| Tali | Sunset Motel | .092 | | 43 | .650 | .33 | 32.5 | 0 | 35.8 | .241 | .854 | .919 |
| Rhea | Cedar Lodge | .075 | | 42 | .653 | .43 | 32.5 | 0 | 33.3 | .262 | .788 | .919 |
| Hollis | Cedar Lodge | .072 | | 47 | .671 | .33 | 57.5 | 0 | 10.8 | .265 | .795 | .894 |
| Anton | Cedar Lodge | .068 | | 57 | .661 | .38 | 37.5 | 0 | 12.5 | .247 | .855 | .917 |
| Dahlia | Marble Gallery | .048 | | 39 | .629 | .70 | 12.5 | 0 | 28.8 | .244 | .780 | .893 |
| Ivo | Marble Gallery | .046 | | 55 | .680 | .26 | 27.5 | 97.5 | 23.1 | .292 | .762 | .891 |
| Zuri | Marble Gallery | .043 | | 58 | .669 | .39 | 0 | 0 | 23.1 | .278 | .782 | .912 |
| Lark | Seabreak Ferry | .03 | | 44 | .672 | .30 | 42.5 | 0 | 13.5 | .291 | .766 | .890 |
| Bram | Seabreak Ferry | .029 | | 55 | .670 | .41 | 35.0 | 0 | 23.1 | .296 | .762 | .864 |
| Uma | Seabreak Ferry | .027 | | 56 | .705 | .27 | 32.5 | 0 | 21.2 | .293 | .758 | .864 |
| Celeste | Gilded Hotel | .026 | | 58 | .683 | .28 | 40.0 | 0 | 32.7 | .248 | .880 | .885 |
| Dorian | Gilded Hotel | .025 | | 66 | .692 | .25 | 50.0 | 0 | 28.8 | .293 | .768 | .848 |
| Esme | Gilded Hotel | .021 | | 55 | .707 | .20 | 40.0 | 100 | 21.2 | .249 | .885 | .823 |

Safe % uses the contestedLate pool for the last three venues, so those numbers are not comparable with the first five.

Early comparators, measured against Mia on the same seeds:

| Rival | Gate | Win % against Mia |
|---|---|---|
| Mia | 0 XP | 52.0 |
| Jay | 0 XP | 53.3 |
| Mara | 280 XP | 52.7 |
| Leo | 280 XP | 71.3 |
| Dani | 280 XP | 75.3 |
| Dex | 420 XP | 81.3 |
| Ines | 420 XP | 72.0 |

The 280 XP mean is 66.4%. The 420 XP mean is 76.7%.

### Difficulty and accessibility

| Venue | Mean win rate | Against |
|---|---|---|
| Maple Rec | 38.0% | Mia |
| Bowling Annex | 72.4% | Mia |
| Bowling Annex | 32.0% | Sena |
| Brickworks | 38.7% | Sena |
| Sunset Motel | 39.0% | Sena |
| Cedar Lodge | 48.7% | Sena |
| Marble Gallery | 50.7% | Sena |
| Seabreak Ferry | 51.7% | Sena |
| Gilded Hotel | 59.7% | Sena |

The order holds. However, Brickworks to Sunset Motel (+0.3) and Marble Gallery to Seabreak Ferry (+1.0) are within seed noise. In practice those venue pairs are about level in strength. Mean aim, pots per shot and fouls per rack all still improve step by step along the tour.

Accessibility:

- **Maple Rec:** Nell 26.7%, Benny 40.0% and Jo 47.3% against Mia. All are below the 280 XP mean of 66.4%, and none is above the 0 XP band (Mia 52%, Jay 53%).
- **Bowling Annex:** Kitra 70.7%, Milo 74.7% and Piper 72.0% against Mia. All are below the 420 XP mean of 76.7%. Milo's margin (2 points) is inside seed noise, so he is "about as strong as Ines and Dex", not clearly weaker.

### Style evidence per venue

From the rack and pool checks; ✓ means the check passed. The last line in each block is the matching spot test in `tests/rivals8.test.ts`. The spot tests run three planner seeds on authored positions and require that A plays the move on at least two of three seeds and B on none.

**Maple Rec**
- ✓ Benny tries banks 32.5% of the time, Nell 0%.
- ✓ Benny hits harder (.272 vs .192).
- ✓ Nell picks straighter pots (.871 vs .806).
- ✓ Jo leaves a better next shot than Benny (.855 vs .698).
- Spots: on bank-early Benny banks and Nell kicks; on open-pot Benny is harder.

**Bowling Annex**
- ✓ Milo tries combinations 90% of the time, Kitra and Piper 0%.
- ✓ Kitra hits harder than Milo (.275 vs .254).
- ✓ Piper leaves a better next shot than Kitra (.927 vs .895).
- Spots: on combo-look only Milo plays the combination; on open-pot Kitra is harder.

**Brickworks**
- ✓ Rue banks more than Cal (22.5 vs 12.5).
- ✓ Vera plays safe more than Rue and Cal (51.7 vs 11.7 / 15.8).
- ✓ Vera moves the cue ball further than Cal (590 vs 472 px).
- Spots: on safety-mid Vera plays safe and Rue and Cal pot; on open-pot Vera is harder than Cal.

**Sunset Motel**
- ✓ Marcel hits harder than Skye (.264 vs .220).
- ✓ Tali plays safe more than Skye (35.8 vs 25.8).
- ✓ Marcel banks more than Skye (37.5 vs 7.5).
- Spots: on bank-early Marcel banks and Skye kicks; on safety-sunset Tali plays safe; on open-pot Marcel is harder.

**Cedar Lodge**
- ✓ Rhea plays safe more than Anton and Hollis (33.3 vs 12.5 / 10.8).
- ✓ Hollis banks more than Anton (57.5 vs 37.5).
- ✓ Anton picks straighter pots than Rhea (.855 vs .788).
- Spots: on safety-mid and safety-late Rhea plays safe; Anton and Hollis pot.

**Marble Gallery**
- ✓ Ivo tries combinations 97.5% of the time, Dahlia and Zuri 0%.
- ✓ Dahlia banks and Zuri never does (12.5 vs 0).
- ✓ Ivo hits harder than Dahlia (.292 vs .244).
- Spots: on combo-look only Ivo plays the combination; on open-pot Ivo is harder.

**Seabreak Ferry**
- ✓ Bram and Uma play safe more than Lark (23.1 / 21.2 vs 13.5).
- ✓ Lark banks more than Uma (42.5 vs 32.5).
- Spots: on safety-late Bram and Uma play safe and Lark pots; on bank-late Lark banks and Uma plays safe.

**Gilded Hotel**
- ✓ Dorian banks more than Celeste (50 vs 40).
- ✓ Esme tries combinations 100% of the time, Celeste 0%.
- ✓ Celeste picks straighter pots (.880 vs .768).
- Spots: on bank-late Dorian banks and Celeste plays safe; on combo-look Esme plays the combination; on open-pot Dorian is harder.

### Profile changes

Only `ai` numbers were changed. Every change still satisfies the tag constraints in `src/features/rivalfiles.ts`.

| Rival | Change | Why |
|---|---|---|
| Benny | pos .12 → 0 | His "loose leaves" style did not show: any pos > 0 already picks the best-leave spin. |
| Rhea | power .9 → default 1 | At .9 she was weaker than Skye and broke the venue order. Her safety style is unchanged. |
| Rue | bank 1.55 → 2, power .9 → .92 | She did not bank measurably more than Cal. Power stays ≤ .92, inside the soft-speed tag. |
| Tali | safe .28 → .36, sTry 12 → 14 | She did not play safe measurably more than Skye. |
| Hollis | bank 1.3 → 2.2 | He did not bank measurably more than Anton. |
| Zuri | bank .35 → .2 | Her "no banks" style needs the planner's bank switch off (≤ .2). |
| Lark | bank 1.1 → 1.6 | Rail routes did not show against Uma. |
| Dorian | bank 1.5 → 2.2 | He did not bank more than Celeste. |
| Piper | aim .2 → .22 | She was 80.7% against Mia, above the 420 XP cap of 76.7%. At .22 she is 72.0%. Her tags (break, position) do not constrain aim. |

### Planner caveats

These explain why some intended differences are weak or were not tested:

- **Leave quality saturates.** Any pos > 0 picks the best-leave spin, so pos only separates players near 0. The Cedar Lodge check "Anton leaves a better next shot than Rhea" measured .917 vs .919. It was replaced with "Anton picks straighter pots", which reflects his thin-cut aversion.
- **The bank multiplier is mostly a switch.** The planner considers banks only when bank > 0.2, and above that the multiplier changes how often a bank wins the ranking. Bank appetite is measured on positions where a bank really drops under the planner's own spin and pace trials. With centre ball only, about 0.05% of planned banks drop; with the planner's trials, about 11% do.
- **Celeste plays safe more than Dorian.** Her refusal of thin cuts pushes her into safeties, so no "Dorian plays safe more" check is made.
- **Win rates are noisy.** With 100–150 racks, win rates move about ±5–8 points between seed sets. Treat close orderings (Brickworks to Sunset, Marble to Seabreak, Milo against the 420 cap) as ties rather than strong separations.
