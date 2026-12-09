# V17 update report: new gear, higher prices, hit detection, realistic break, faster starts

Detail: `V17_CONTENT.md`, `V17_PHYSICS.md`, `V17_PERF.md`. Screenshots: `docs/screenshots/v17/`.

## New gear (44 items)
- 8 cues, 8 ball sets, 8 cloths, 6 trims, 4 chalks, 2 ferrules, 4 emblems, 4 frames; 37 for coins and 7 earned as level rewards (levels 20 to 33).
- New looks, all drawn in code: 6 cue inlays (sunburst, knot, feather, constellation, filigree, ripple), 4 cue materials, 2 wraps; 5 ball finishes (terrazzo, topo, vinyl, lattice, aurora); 5 cloth weaves (seigaiha, honeycomb, meander, sashiko, bamboo); 6 trim finishes (burl, zebra, carbon, brushed, inlay, marble); drawn emblem and frame art.
- Five new outfits (Indigo Tide, Naturalist, Gilded Age, Night Sky, Sunday Market). Coin items are spread over about 25 venues so every stage has something to buy.

## Prices
- Most existing items cost more: classic +38%, rare +45%, epic +52%, legendary +60% on average (199 items; whole catalogue +51.5%). Rewards and free defaults are untouched; starter items stay cheap (cap 350). Done in one place (`src/game/prices.ts`) with the old prices kept for reference.
- Coin rewards are unchanged, so buying takes longer. This changes the pace of progression; see the analysis in `V17_CONTENT.md`.

## Hit detection
- Cause: the simulation only tested for overlap at the end of each tiny step, so a graze that clips the ghost ball was missed. It also resolved touching balls one at a time, and the guide treated cushions near pockets as flat.
- Fix: exact time-of-impact collisions solved in order, simultaneous contacts solved together, and a guide that bounces off the real pocket jaws.
- Measured over 6,000 random layouts at 60 Hz, 30 Hz and jittered frame rates: disagreements between the guide and the real result fell from 537 (8.95%) to 1 (0.017%); missed balls 347 to 0. The one case left is a jaw-tip glance into a side pocket.

## Break
- Real-style rack (hairline gaps, 8 in the centre), a harder opening strike (full power about 22 mph), speed-dependent bounce, and a fix for a double hit inside the rack that used to fling the cue ball straight back.
- 2,000 seeded breaks per setting: full-power breaks pot about 1.2 to 1.6 balls, the 8-ball goes down in about 0.1%, mixed full-power scratches are 9.6%, the cue ball mostly ends mid-table, no overlaps or tunnelling.

## Speed
- Rematch first frame: 400-630 ms down to 90-280 ms at 4x CPU slowdown; longest task 330-530 ms down to 70-130 ms. First match after launch: 540-990 ms down to 400-700 ms.
- Measured break and hit frame times did not change measurably in my tests (headless Chrome draws in software, so it cannot show a phone's graphics speed). Menu switches were not improved; a revisit still takes about 150 to 170 ms at 4x.

## Verification
- tsc clean; vitest 897/897 (a ranked test failed once and passed on rerun, as in earlier runs).
- `release/rackside-mobile.html`: 15,873,575 bytes (126,425 under the limit).
- Built file smoke test at 390x844, 320x568, 844x390: 0 errors; a break in the built file spreads the rack and pots balls with no errors.
- Agent layout sweep of the Shop (564 states): 0 issues. Lead sweep of the full build: see the result in the final message.

## Open items and caveats
- Break and hit lag is NOT fixed by anything I can measure; it needs a test on a real phone. Ideas not tried: stop redrawing while idle, defer music loading, slice the table bake.
- AI rivals now scratch on about 11% of breaks whatever their skill (was 2-7% and fell with skill), so break skill separates the rivals less.
- A deliberate 6-unit off-centre break now scratches 21% (was 2.6%).
- Old saved clips may replay slightly differently (physics engine version was not bumped); ranked calibration was not regenerated; the title demo and a few tools still use the unboosted strike.
- Break physics adds about 15-20% to the simulation's CPU cost (still about 1.3 ms per simulated second).
- Not checked: Studio and Versus screens with the new gear; no real-device testing.

## V17.1: every price raised again
- All coin-priced items (the 44 new V17 items included, which were exempt before) cost 25% more on top of the V17 scale, rounded to 25 coins (50 above 1,000); the shelf tiers moved with them so no item changed shelf. Rewards and free defaults are untouched. Done in `src/game/prices.ts` (`ALL_RAISE`, `raiseAll`).
- Against the pre-V17 prices that is about +72% (classic) to +100% (legendary). The coin catalogue totals 383,750 coins (was 171,965 before V17, 305,850 after the first raise); the cheapest item is 250 and the dearest 4,700.
- Early game: the first shop cue (Club Colors) is now 350, so one more rack is needed than before (four losses pay 300, five pay 375). Coin rewards were not changed.
