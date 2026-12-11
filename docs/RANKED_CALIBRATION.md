# Ranked Rivals: calibration and matchmaking

## How opponent ratings are measured

Every Ranked opponent is a real cast member's play style (look-ahead, position weight, safeties, banks, spin, power, thin-cut and combo habits) at one of eleven fixed precision levels (aim error 0.8° down to 0.033°, power error 16% down to 3%). Profiles never change once a rack begins. Every shot uses the game's ordinary simulator, adjudicator and AI. Nothing is forced: no artificial misses, boosts or scripted outcomes.

Ratings come from offline self-play (`scripts/calibrate-ranked.ts`):

- 22 profiles. Each pair within two skill levels of each other plays 30 racks with alternating breaks: **87 pairs, 2,610 racks**.
- Fit: Bradley–Terry (Elo) maximum likelihood with half-game smoothing and a weak prior toward even level spacing.
- **Anchor (a modelling assumption):** the level-3 mean is pinned at 760, about the precision of the first Career rivals. A new player at 800 therefore meets opponents they should beat slightly more often than not. This anchor should be revisited once human Ranked results exist.
- Output: `src/game/ranked-ratings.json` (used by the game) and `docs/ranked-calibration.json` (per-profile win %, pots per shot, fouls and safeties per rack, best run, and every pair result).

| Profile | Rating | Pots/shot | Fouls/rack | Safeties/rack |
|---|---|---|---|---|
| Jay (L0) | 553 | 0.41 | 1.77 | 1.18 |
| Leo (L0) | 557 | 0.40 | 1.54 | 1.55 |
| Mia (L1) | 644 | 0.42 | 1.65 | 1.57 |
| Noor (L2) | 684 | 0.45 | 1.44 | 3.16 |
| Dani (L1) | 697 | 0.44 | 1.56 | 1.74 |
| Mara (L3) | 725 | 0.46 | 1.11 | 1.67 |
| Robin (L2) | 738 | 0.49 | 0.97 | 1.37 |
| Dex (L3) | 795 | 0.50 | 0.79 | 2.04 |
| Ines (L4) | 841 | 0.51 | 0.86 | 2.49 |
| Jae (L4) | 881 | 0.56 | 0.61 | 1.53 |
| Vale (L5) | 927 | 0.59 | 0.51 | 1.44 |
| Kit (L6) | 990 | 0.60 | 0.75 | 0.93 |
| June (L5) | 1013 | 0.60 | 0.52 | 1.30 |
| Jules (L6) | 1021 | 0.64 | 0.37 | 1.27 |
| Sena (L7) | 1088 | 0.67 | 0.35 | 0.92 |
| Rook (L8) | 1102 | 0.69 | 0.27 | 0.92 |
| Cleo (L7) | 1107 | 0.66 | 0.29 | 0.96 |
| Dante (L9) | 1107 | 0.71 | 0.33 | 0.70 |
| Sol (L8) | 1109 | 0.68 | 0.33 | 0.88 |
| Kira (L10) | 1118 | 0.70 | 0.25 | 0.93 |
| Sloane (L10) | 1148 | 0.69 | 0.27 | 0.98 |
| Cass (L9) | 1155 | 0.67 | 0.24 | 1.00 |

Styles are visible in the numbers. Noor and Ines play the most safeties. Dex and Robin sit above their precision level because they choose well.

### The top-end ceiling (known limit)

AI strength flattens above level 7: precision beyond 0.1° buys little, because the AI's shot selection and position play (not its aim) now limit it. I tested deeper search (72 simulations, 3 power options, 12 candidates), cleaner tip striking and both together against Sloane (L10). They scored 13/40, 16/40 and 22/40, so none was stronger, and I reverted the experiment. The strongest calibrated opponent is therefore about 1155.

Consequences, handled honestly rather than inflated:

- The old Diamond (1300) and Master (1500) tiers sat above every opponent and were reachable only through the fallback below. The new ladder stops at 1200, 45 points above the strongest opponent, so the top rank is reachable by out-rating every rival.
- When no profile lies within the band of the target, the nearest one is used and the card shows the true odds (for example "Slight edge · 65% win chance").
- At 1264 against Cass, a win gains about 4 and a loss costs about 7 (V18: the top band halves the step and removes the climb bonus), so climbing inside Legend needs a win rate near 64% against Cass alone, and about 55 to 56% against the eight strongest rivals taken together. That is hard by design, and the numbers are never fudged. Since V18 a reached rank is a floor, so holding Legend is free; reaching it is the hard part (see `docs/V18_RANKED.md`).

## Ranks

Five ranks cover the calibrated spread (553 to 1155). Each rank except the top has three divisions (III, II, I) of equal width; Legend shows the raw rating.

| Rank | Rating | Divisions | Opponents inside the band | First-promotion reward |
|---|---|---|---|---|
| Chalk | 450 to 649 | III 450, II 517, I 583 | Jay, Leo, Mia | Chalk Emblem |
| Hustler | 650 to 849 | III 650, II 717, I 783 | Noor, Dani, Mara, Robin, Dex, Ines | Brushed Silver frame |
| Shark | 850 to 1049 | III 850, II 917, I 983 | Jae, Vale, Kit, June, Jules | Gold Standard cue |
| Phantom | 1050 to 1199 | III 1050, II 1100, I 1150 | Sena, Rook, Cleo, Dante, Sol, Kira, Sloane, Cass | Midnight Alloy trim + Diamond Inlay cue |
| Legend | 1200+ | (raw rating) | above every rival | Legend Crest + Club display trophy |

**Rank floors (V18).** Once a rank is in the save's `tiers` (the placed rank, or any rank promoted into later), the rating can never drop below that rank's first rating: you can lose divisions inside a rank, never the rank. The highest rank held is the floor; a loss at the floor costs 0 and the result says "Rank floor held". A veteran the older ladder had pushed below a rank they hold is lifted to that floor when the save loads (once, with a "Rank restored" note). Rewards, ladder steps, season points and Milestones are unaffected.

Why these edges: a new player (800) lands inside Hustler, the three softest rivals define Chalk, and Phantom is the plateau where the eight strongest rivals sit (1088 to 1155). Legend starts 45 above the best opponent, so a Legend is rated higher than every rival. Every reward from the six earlier tiers is still earned: Master's Crest and trophy moved to Legend, Platinum and Diamond share Phantom.

**Migration.** Older saves held `bronze, silver, gold, platinum, diamond, master`. On load each id is mapped (bronze to chalk, silver to hustler, gold to shark, platinum and diamond to phantom, master to legend). Rating, peak, history, games and Milestones are untouched. At the next rated rack, any reward belonging to a rank already on the save that is still missing is credited once (for example Diamond Inlay for a player who had Platinum); anything owned is never paid twice. No save version bump is needed because the mapping is idempotent.

## Placement is hidden, then revealed

During the five placement racks the screen never shows the rating, the opponent's rating, win percentages, rating deltas or "before to after". It shows Placement n/5 with win and loss pips, a qualitative difficulty label (Even match, Slight edge and so on) and a mystery rank slot. After the fifth rack the Results screen (and the Ranked screen after a reload) opens a reveal sheet: the emblem animates in, then rank, division, rating and every reward up to that rank. The reveal is shown until it is dismissed, once; the shown-state is `s.ext['rk-reveal']` holding the placing rack's id. Until then Home, Ranked and Results keep the numbers hidden.

## Matchmaking

- **Target odds:** 50% for the five placement racks (opponents within 95 points of the provisional rating, so each rack measures the same level), 54% for the next ten racks, 52% after that. V18: from the second loss in a row the odds ease by 4 points per loss beyond the first (up to +12), and after three wins in a row they nudge down 2 points (never below 50%). Runs count from the first rated rack, never placement racks.
- **Band:** profiles within 120 rating points (95 in placement) of the rating that gives those odds, weighted toward the target (Gaussian, sigma 70).
- **Variety:** the last three rivals faced are skipped when the band has others.
- **Fallback:** the nearest profile, showing the real difficulty.
- **Committed pairing:** before play, the match id, opponent profile, opponent rating, seed, breaker, starting rating, placement flag and rules version are saved. A reload never rerolls it. Leaving before the first shot keeps it and costs nothing.
- **Difficulty cue:**

  | Cue | Win chance |
  |---|---|
  | Favourable | 70% or more |
  | Slight edge | 58% or more |
  | Even match | 45% or more |
  | Tough match | 32% or more |
  | Very tough | below 32% |

## Rating

- **Elo:** expected = 1/(1+10^((opp-player)/400)). Start 800, floor 450. Rounded to whole points; never below the floor.
- **Dynamic step (K):** `K = (24 + 70 * exp(-games/10)) * momentum`. The first rack moves up to 94 points, rack 5 about 66, rack 10 about 50, rack 25 about 29, and a settled player 24. Win momentum is +20% for each extra win in a row (the second in a row gets +20%), capped at +60%. A losing run adds no momentum (V18). Both inputs come from the save (games played and the last results), so settlement stays deterministic.
- **Climb bonus (V18):** after placement a rated win is worth x1.2. It fades to x1.0 between 1050 and 1200, where the step size also shrinks to x0.5 (the top of the ladder is slow on purpose).
- **Comeback cushion (V18):** after placement the 1st, 2nd, 3rd and 4th-or-later loss in a row costs 85%, 70%, 50% and 30% of the normal loss (the cushion fades to 20% of its strength between 1050 and 1200). A win resets the run; a concession counts as a loss in the run but gets no cushion.
- **Stakes shown:** once the rank is known the opponent card shows what a win and a loss would move the rating, with the cushion, the rank floor and the promotion shield already counted.
- **Rated outcomes:** a confirmed concession is a rated loss. A restart is not rated.
- **Keeping rewards:** rewards and peak rank are kept (and since V18 the rating itself cannot fall out of a rank you hold). A repeat promotion credits nothing.
- **Ranked Milestones:** +2 per win, +1 per eligible completed loss, 0 for a concession or an ineligible early-8 loss. Rewards at 5 (Chalkline emblem), 15 (Dusk Circuit frame), 35 (Night Shift cue) and 65 (Copper Crown trim).
- **Settlement:** happens inside the normal rack settlement under the same result id, so a replayed or duplicated settlement credits nothing twice. Coins and XP pay exactly as in any rack. Ranked wins never count toward Career rival progress or signature cues.

Why dynamic: with a flat 48/24 step, a beginner (true 600) was still 686 after 20 racks and an expert (true 1350) was 1026. Tuned over 120 simulated players of seven true strengths (600 to 1250), the error against true strength (RMS, in points) fell from 198, 134 and 54 at racks 5, 20 and 80 to about 152, 82 and 54, with the same steadiness once settled (spread of 50 to 55 points at 80 racks).

## Convergence simulation (V13 numbers; V18 before/after tables are in `docs/V18_RANKED.md`)

Simulated players of known true strength play 80 rated racks against the real matchmaker and calibrated ratings, with outcomes sampled from the true odds. Each row averages 300 runs. Old = flat K (48 then 24) with the 58% newcomer edge.

| Player | After 5 (old) | After 20 (old) | After 80 (old) | Win rate | Offered odds | Out of band |
|---|---|---|---|---|---|---|
| Beginner (600) | 705 (741) | 638 (686) | 600 (610) | 44.5% | 48.9% | 0% |
| Intermediate (900) | 844 (827) | 884 (855) | 898 (891) | 53.9% | 52.0% | 0% |
| Good (1050) | 906 (861) | 999 (929) | 1042 (1032) | 55.6% | 50.0% | 0% |
| Expert (1350) | 1000 (891) | 1227 (1026) | 1358 (1294) | 78.1% | 67.0% | 50% |
| Improving (650 to 1045) | 732 (758) | 721 (741) | 923 (914) | 60.2% | 52.2% | 0% |

A misplaced player now reaches their level in roughly half the racks: the expert is Legend by about rack 20 instead of never. An improving player still lags the true level by about 120 points, which is the price of a steady rating for settled players. Regression tests for these cases are in `tests/ranked.test.ts`.
