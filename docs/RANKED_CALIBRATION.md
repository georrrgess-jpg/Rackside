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

- **Gold and Platinum** (900 and 1100) have in-band opponents.
- **Diamond and Master** (1300 and 1500) are reached by beating the strongest profiles consistently. When no profile lies within 120 of the target, the nearest one is used and the card shows the true odds (for example "Favourable · 71% win chance").
- At 1300 against Cass, a win gains about 7 and a loss costs about 17, so holding Master needs roughly an 88% win rate against the best rivals. That is hard by design, and the numbers are never fudged.

## Matchmaking

- **Target odds:** 58% for a player's first 10 rated racks, 55% to 25 racks, 53% after that.
- **Band:** profiles within 120 rating points of the rating that gives those odds, weighted toward the target (Gaussian, σ 70).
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

- **Elo:** expected = 1/(1+10^((opp−player)/400)). Start 800, floor 450.
- **K factor:** 48 for the 5 placement racks, then 24. Rounded to whole points.
- **Rated outcomes:** a confirmed concession is a rated loss. A restart is not rated.
- **Tiers and first-promotion rewards:**

  | Tier | From | Reward |
  |---|---|---|
  | Bronze | 450 | Bronze emblem |
  | Silver | 700 | Brushed Silver frame |
  | Gold | 900 | Gold Standard cue |
  | Platinum | 1100 | Midnight Alloy trim |
  | Diamond | 1300 | Diamond Inlay cue |
  | Master | 1500 | Master Crest plus Club trophy |

- **Placement:** tiers are hidden during placement. At the end of placement, every tier up to the placed rank is credited once.
- **Keeping rewards:** rewards and peak rank are kept when the rating drops. A repeat promotion credits nothing.
- **Ranked Milestones:** +2 per win, +1 per eligible completed loss, 0 for a concession or an ineligible early-8 loss. Rewards at 5 (Chalkline emblem), 15 (Dusk Circuit frame), 35 (Night Shift cue) and 65 (Copper Crown trim).
- **Settlement:** happens inside the normal rack settlement under the same result id, so a replayed or duplicated settlement credits nothing twice. Coins and XP pay exactly as in any rack. Ranked wins never count toward Career rival progress or signature cues.

## Convergence simulation

Simulated players of known true strength play 80 rated racks against the real matchmaker and calibrated ratings, with outcomes sampled from the true odds. Each row averages 200 runs.

| Player | Rating after 20 | Rating after 80 | Win rate | Offered odds | Out of band |
|---|---|---|---|---|---|
| Beginner (600) | 687 | 609 | 42.9% | 51.4% | 0% |
| Intermediate (900) | 857 | 891 | 58.4% | 54.4% | 0% |
| Expert (1350) | 1025 | 1291 | 82.3% | 59.1% | 7.3% |
| Improving (650 → 1045) | 742 | 912 | 61.2% | 54.2% | 0% |

Beginners and intermediates settle within about 10 points. An expert climbs steadily but slowly once above the strongest opponents. That is the cost of the ceiling above, and a reason to collect real player data before raising K or adding stronger profiles. Regression tests for these cases are in `tests/ranked.test.ts`.
