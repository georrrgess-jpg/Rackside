# V18 Ranked rework: rank floors, comeback cushion, faster climb

Request: "it's relatively difficult to rank up and if you get tilted and go on a losing streak you can go down a lot of ranks; drastically improve and balance the system."

Scope: `src/game/rating.ts`, `ranked.ts`, `economy.ts` (settleRanked), `save.ts` (repair), `src/features/ranked*.ts/.css`, the rules sheet, tests, and `scripts/ranked-sim.ts`. Not changed: placement (the first five racks are still plain Elo at exactly 50% odds), season points, ladder steps and rewards, the reveal and promotion sheets, `ranked-ratings.json` (the calibrated rival ratings), `SAVE_VERSION` (still 9).

## 1. The problems (measured on the V17 ladder, `git HEAD` before this change)

Seeded careers (2,000 per skill level, 200 racks, real matchmaker, calibrated rivals; tables below).

- **Climbing is slow for everyone below the very top of their band.** A 1000-skill player needs a median of **31 racks** to reach Phantom; a 900-skill player reaches it within 200 racks only **26%** of the time; a 700-skill player reaches Shark within 200 racks only **46%** of the time. Ratings settle only about +25 to +35 above true skill, so a lucky run is needed to step into the next rank.
- **A losing streak is expensive.** Five straight losses cost **72 to 87 points (max 93)**, ten cost **151 to 171 (max 180)**, which is one rank and 3 to 7 ladder steps. Over a 200-rack career the mean worst drawdown is **160 to 250 points** and a player spends up to **59% of their time (typically 20% to 50%) a rank or more below their own peak**. A loss streak also made the next K bigger (+10% a loss, up to +20%), so the bad run got worse.
- Nothing stopped a loss at a rank boundary, so a rank (and its colour, emblem and the feeling of having earned it) was never safe.

## 2. The new rules

| Rule | What it does | Constant |
|---|---|---|
| **Rank floors** | Once a rank is in `rk.tiers` (promoted into after placement, or the placed rank), the rating can never drop below that rank's first rating. The highest rank held sets the floor. A loss is clamped there ("Rank floor held"), so a loss at the floor costs 0. Applies to concessions too. | `rankFloor(tiers)` |
| **Comeback cushion** | After placement, the 1st, 2nd, 3rd and 4th-or-later loss in a row costs this share of the normal loss. A win resets the run. A concession counts toward the run but gets **no** cushion. Placement racks never count. Losing runs no longer add momentum. | `RATING.cushion = [0.85, 0.70, 0.50, 0.30]` |
| **Faster climb** | A rated win after placement is worth x1.2 (was x1.06). Win-streak momentum is unchanged (+0.2 a step, cap +0.6). Elo underdog scaling is unchanged. | `RATING.climb = 1.2` |
| **Top of the ladder** | From Phantom III (1050) to 1200 the climb bonus fades to x1.0, the step size shrinks to x0.5 and the cushion fades to 20% of its strength. Above 1200 the ladder is slow and close to pure Elo. This is what keeps Legend demanding. | `RATING.top = [1050, 1200]`, `topK = 0.5`, `topCushion = 0.2` |
| **Easier pairing after losses** | From the 2nd loss in a row, +4 points of win chance per loss beyond the first (+4, +8, +12 max). After 3+ wins in a row the odds nudge down 2 points, never below 50%. Base stays 54% (racks 6 to 15), 52% later, **50% in placement**. Runs are counted from the first rated rack. `pickOpponent` is deterministic and rotates styles exactly as before. | `easeStep = 0.04`, `easeMax = 3`, `winNudge = 0.02` |
| **Rough patch card** | After 3 losses in a row (post-placement) a short card on the Ranked screen and the Results screen: "Your rank is safe: you can't drop below Shark III. Losses are now cushioned." plus Practice and Break Lab buttons. Inline, not a popup, and Play Ranked stays available. | `roughRun(s) >= 3` |
| **Rank restored** | Old saves: a veteran whose rating is below the floor of a rank they hold (demoted by the old ladder) is lifted to that floor on load (`repair`), once and deterministically, and sees a one-time "Rank restored" note on the Ranked screen. | `s.ext['rk-restore'] = {from, to, seen}` |

The V12 promotion shield still works on top: it protects the **division** floor above the rank floor. When the rank floor already stops a loss (Division III, the lowest division of a rank) the shield is **not** spent, so nothing is paid twice. The loss amounts that the stakes card shows already include the cushion, the rank floor and the shield.

Order of operations for a settled loss: base step (K from games played, win streak does not apply to losses) x cushion (faded near the top) x Elo expectation, rounded, then clamped at the rank floor, then the shield. Everything derives from the save (games played, the last results, the highest rank held), so settlement is deterministic, and it still runs under the rack's result id, so a duplicate result applies nothing a second time.

## 3. Constants chosen

`kBase 24`, `kBoost 70`, `kTau 10`, `streakStep 0.2`, `streakCap 0.6` (all unchanged), `climb 1.06 -> 1.2`, `lossStreakStep/Cap` removed, `cushion [0.85, 0.7, 0.5, 0.3]`, `top [1050, 1200]`, `topK 0.5`, `topCushion 0.2`, `easeStep 0.04`, `easeMax 3`, `winNudge 0.02`. Tuned with `scripts/ranked-sim.ts --set=...` over climb 1.0 to 1.2, topK 0.5 to 1, topCushion 0.2 to 0.5, kBase 20 to 24 and several cushion tables: the cushion table is set by the streak targets (5 losses <= ~40 points, 10 losses <= ~70), the top band by Legend (below).

## 4. Results: before and after

### BEFORE (V17, `git HEAD`)

| Skill | Rating @50 | @100 | Equil. (racks 150-200) | vs skill | Win % (100+) | Median racks to Shark | Phantom | Legend |
|---|---|---|---|---|---|---|---|---|
| 650 | 679 | 678 | 675 | +25 | 47% | >200 | >200 | >200 |
| 700 | 734 | 728 | 727 | +27 | 48% | >200 | >200 | >200 |
| 750 | 783 | 782 | 778 | +28 | 49% | 24 | >200 | >200 |
| 800 | 831 | 827 | 830 | +30 | 50% | 11 | >200 | >200 |
| 850 | 876 | 876 | 877 | +27 | 49% | 7 | >200 | >200 |
| 900 | 923 | 924 | 926 | +26 | 48% | 6 | >200 | >200 |
| 950 | 969 | 980 | 976 | +26 | 47% | 5 | 97 | >200 |
| 1000 | 1018 | 1024 | 1025 | +25 | 47% | 5 | 31 | >200 |
| 1050 | 1063 | 1076 | 1079 | +29 | 47% | 5 | 18 | >200 |
| 1100 | 1115 | 1129 | 1130 | +30 | 50% | 5 | 12 | 99 |
| 1150 | 1169 | 1183 | 1184 | +34 | 54% | 5 | 10 | 40 |
| 1200 | 1215 | 1233 | 1235 | +35 | 60% | 5 | 8 | 23 |
| 1250 | 1266 | 1284 | 1286 | +36 | 64% | 5 | 8 | 17 |

Share of careers that reached each rank within 50 / 100 / 200 racks

| Skill | Shark | Phantom | Legend |
|---|---|---|---|
| 650 | 15% / 16% / 17% | 0% / 0% / 0% | 0% / 0% / 0% |
| 700 | 34% / 38% / 46% | 0% / 0% / 0% | 0% / 0% / 0% |
| 750 | 60% / 73% / 86% | 0% / 0% / 0% | 0% / 0% / 0% |
| 800 | 83% / 95% / 99% | 1% / 1% / 1% | 0% / 0% / 0% |
| 850 | 97% / 100% / 100% | 4% / 4% / 5% | 0% / 0% / 0% |
| 900 | 99% / 100% / 100% | 12% / 16% / 26% | 0% / 0% / 0% |
| 950 | 100% / 100% / 100% | 33% / 51% / 74% | 0% / 0% / 1% |
| 1000 | 100% / 100% / 100% | 64% / 88% / 98% | 2% / 3% / 4% |
| 1050 | 100% / 100% / 100% | 89% / 99% / 100% | 8% / 15% / 28% |
| 1100 | 100% / 100% / 100% | 98% / 100% / 100% | 27% / 51% / 78% |
| 1150 | 100% / 100% / 100% | 100% / 100% / 100% | 60% / 88% / 99% |
| 1200 | 100% / 100% / 100% | 100% / 100% / 100% | 85% / 99% / 100% |
| 1250 | 100% / 100% / 100% | 100% / 100% / 100% | 98% / 100% / 100% |

Worst drawdown inside a career (peak to later low) and time spent a rank or more below the peak rank

| Skill | Mean drop (pts) | p95 (pts) | Mean steps | p95 steps | Time below peak rank |
|---|---|---|---|---|---|
| 650 | 248 | 328 | 5.0 | 7 | 38% |
| 700 | 223 | 312 | 4.6 | 7 | 40% |
| 750 | 207 | 290 | 4.2 | 6 | 59% |
| 800 | 195 | 285 | 4.0 | 5 | 52% |
| 850 | 188 | 277 | 3.9 | 6 | 28% |
| 900 | 182 | 267 | 3.8 | 6 | 22% |
| 950 | 179 | 264 | 3.7 | 6 | 42% |
| 1000 | 179 | 264 | 4.2 | 6 | 48% |
| 1050 | 176 | 252 | 5.1 | 10 | 36% |
| 1100 | 176 | 258 | 6.7 | 9 | 43% |
| 1150 | 173 | 254 | 6.6 | 9 | 41% |
| 1200 | 168 | 248 | 5.7 | 7 | 19% |
| 1250 | 167 | 244 | 4.1 | 6 | 5% |

Consecutive losses from a set start (200 seeds each; the matchmaker pairs every rack): rating points lost mean / max, ranks lost max, ladder steps lost max

| Start | N=3 | N=5 | N=8 | N=10 |
|---|---|---|---|---|
| 700 (Hustler III) | 39 / 46 · 0r 0s | 73 / 79 · 1r 2s | 120 / 127 · 1r 3s | 151 / 157 · 1r 3s |
| 860 (Shark III) | 41 / 49 · 1r 2s | 77 / 88 · 1r 3s | 130 / 139 · 1r 3s | 163 / 177 · 1r 4s |
| 920 (Shark II) | 41 / 46 · 0r 1s | 78 / 89 · 1r 3s | 134 / 149 · 1r 4s | 169 / 181 · 1r 4s |
| 1000 (Shark I) | 40 / 50 · 0r 1s | 75 / 86 · 0r 2s | 129 / 140 · 0r 2s | 165 / 179 · 1r 4s |
| 1100 (Phantom II) | 38 / 45 · 0r 1s | 72 / 82 · 1r 3s | 124 / 137 · 1r 4s | 159 / 176 · 1r 4s |
| 1250 (Legend) | 50 / 53 · 1r 5s | 87 / 93 · 1r 5s | 138 / 145 · 1r 6s | 171 / 180 · 1r 7s |

Break-even: the skill that holds a rating without drifting (no floors), and the win rate it plays at against the paired rivals

| Rating | Break-even skill | Skill minus rating | Win rate vs paired rivals | Win rate vs the eight strongest rivals (avg 1117) |
|---|---|---|---|---|
| 1000 | 977 | -23 | 47% | 31% |
| 1100 | 1072 | -28 | 48% | 44% |
| 1200 | 1165 | -35 | 56% | 57% |

### AFTER (V18)

| Skill | Rating @50 | @100 | Equil. (racks 150-200) | vs skill | Win % (100+) | Median racks to Shark | Phantom | Legend |
|---|---|---|---|---|---|---|---|---|
| 650 | 777 | 794 | 811 | +161 | 35% | 186 | >200 | >200 |
| 700 | 850 | 854 | 862 | +162 | 35% | 40 | >200 | >200 |
| 750 | 870 | 880 | 890 | +140 | 37% | 15 | >200 | >200 |
| 800 | 912 | 923 | 935 | +135 | 37% | 10 | >200 | >200 |
| 850 | 953 | 979 | 999 | +149 | 35% | 6 | >200 | >200 |
| 900 | 1000 | 1050 | 1054 | +154 | 33% | 6 | 82 | >200 |
| 950 | 1055 | 1071 | 1080 | +130 | 35% | 5 | 36 | >200 |
| 1000 | 1089 | 1100 | 1103 | +103 | 39% | 5 | 21 | >200 |
| 1050 | 1116 | 1128 | 1140 | +90 | 43% | 5 | 14 | >200 |
| 1100 | 1150 | 1171 | 1186 | +86 | 48% | 5 | 10 | 130 |
| 1150 | 1192 | 1207 | 1215 | +65 | 54% | 5 | 9 | 52 |
| 1200 | 1212 | 1231 | 1240 | +40 | 60% | 5 | 8 | 30 |
| 1250 | 1241 | 1268 | 1281 | +31 | 64% | 5 | 7 | 20 |

Share of careers that reached each rank within 50 / 100 / 200 racks

| Skill | Shark | Phantom | Legend |
|---|---|---|---|
| 650 | 27% / 36% / 52% | 0% / 0% / 0% | 0% / 0% / 0% |
| 700 | 55% / 75% / 93% | 0% / 0% / 0% | 0% / 0% / 0% |
| 750 | 83% / 96% / 100% | 0% / 1% / 1% | 0% / 0% / 0% |
| 800 | 97% / 100% / 100% | 3% / 5% / 8% | 0% / 0% / 0% |
| 850 | 100% / 100% / 100% | 12% / 22% / 42% | 0% / 0% / 0% |
| 900 | 100% / 100% / 100% | 33% / 60% / 88% | 0% / 0% / 0% |
| 950 | 100% / 100% / 100% | 65% / 93% / 100% | 0% / 0% / 0% |
| 1000 | 100% / 100% / 100% | 90% / 100% / 100% | 1% / 2% / 3% |
| 1050 | 100% / 100% / 100% | 98% / 100% / 100% | 4% / 9% / 19% |
| 1100 | 100% / 100% / 100% | 100% / 100% / 100% | 18% / 40% / 69% |
| 1150 | 100% / 100% / 100% | 100% / 100% / 100% | 48% / 81% / 97% |
| 1200 | 100% / 100% / 100% | 100% / 100% / 100% | 76% / 98% / 100% |
| 1250 | 100% / 100% / 100% | 100% / 100% / 100% | 95% / 100% / 100% |

Worst drawdown inside a career (peak to later low) and time spent a rank or more below the peak rank

| Skill | Mean drop (pts) | p95 (pts) | Mean steps | p95 steps | Time below peak rank |
|---|---|---|---|---|---|
| 650 | 127 | 206 | 1.9 | 4 | 0% |
| 700 | 109 | 153 | 1.6 | 2 | 0% |
| 750 | 110 | 159 | 1.5 | 2 | 0% |
| 800 | 114 | 169 | 1.6 | 2 | 0% |
| 850 | 97 | 150 | 1.4 | 2 | 0% |
| 900 | 79 | 126 | 1.1 | 2 | 0% |
| 950 | 80 | 115 | 1.2 | 2 | 0% |
| 1000 | 91 | 128 | 1.5 | 2 | 0% |
| 1050 | 87 | 128 | 1.6 | 2 | 0% |
| 1100 | 67 | 109 | 1.2 | 2 | 0% |
| 1150 | 58 | 88 | 0.7 | 2 | 0% |
| 1200 | 68 | 106 | 0.4 | 1 | 0% |
| 1250 | 73 | 116 | 0.3 | 1 | 0% |

Consecutive losses from a set start (200 seeds each; the matchmaker pairs every rack): rating points lost mean / max, ranks lost max, ladder steps lost max

| Start | N=3 | N=5 | N=8 | N=10 |
|---|---|---|---|---|
| 700 (Hustler III) | 26 / 30 · 0r 0s | 36 / 39 · 0r 0s | 49 / 50 · 0r 0s | 50 / 50 · 0r 0s |
| 860 (Shark III) | 10 / 10 · 0r 0s | 10 / 10 · 0r 0s | 10 / 10 · 0r 0s | 10 / 10 · 0r 0s |
| 920 (Shark II) | 28 / 32 · 0r 1s | 38 / 43 · 0r 1s | 53 / 57 · 0r 1s | 62 / 68 · 0r 1s |
| 1000 (Shark I) | 27 / 33 · 0r 1s | 36 / 41 · 0r 1s | 50 / 57 · 0r 1s | 60 / 66 · 0r 1s |
| 1100 (Phantom II) | 24 / 29 · 0r 1s | 35 / 39 · 0r 1s | 50 / 50 · 0r 1s | 50 / 50 · 0r 1s |
| 1250 (Legend) | 23 / 24 · 0r 0s | 37 / 39 · 0r 0s | 50 / 50 · 0r 0s | 50 / 50 · 0r 0s |

Break-even: the skill that holds a rating without drifting (no floors), and the win rate it plays at against the paired rivals

| Rating | Break-even skill | Skill minus rating | Win rate vs paired rivals | Win rate vs the eight strongest rivals (avg 1117) |
|---|---|---|---|---|
| 1000 | 874 | -126 | 36% | 20% |
| 1100 | 1005 | -95 | 40% | 34% |
| 1200 | 1157 | -43 | 55% | 56% |

Notes on reading the tables:

- *Median racks to a rank* counts every career; `>200` means fewer than half got there. Placement counts as rack 5, so a 1000-skill player is already Shark at the end of placement (median 5).
- *Equilibrium rating vs skill* is the mean rating over racks 150 to 200. The "Break-even" table switches rank floors off and finds the skill whose rating no longer drifts.
- In the losing-streak table the 700 start (Hustler III, floor 650) and the 1100 and 1250 starts hit their rank floors (50 points) and 860 sits on its floor (10 points, the loss clamps at Shark III), so "ranks lost" is 0 everywhere. N=5 costs at most 43 points and N=10 at most 68 where the floor is not the limit.

### Headline numbers

| | BEFORE | AFTER |
|---|---|---|
| 1000-skill player: median racks to Shark / Phantom | 5 / 31 | 5 / 21 (Phantom 32% sooner, 90% there within 50 racks) |
| 900-skill player reaches Phantom within 200 racks | 26% | 88% |
| 700-skill player reaches Shark within 200 racks | 46% | 93% |
| 5 straight losses (set starts), points lost mean / max | 72 to 87 / 93 | 10 to 38 / 43 |
| 10 straight losses, points lost max | 180 | 68 |
| Ranks lost in any streak | up to 1 (4 to 7 division steps) | 0 (at most 1 division step) |
| Mean worst drawdown in a 200-rack career | about 160 to 250 points | about 60 to 130 points |
| Time spent a rank or more below the peak rank | 5% to 59% | 0% |
| Rating above true skill at equilibrium | about +25 to +35 | +160 (650) to +31 (1250), see open items |

## 5. Legend stays hard

Legend is 1200+, 45 above the strongest calibrated rival (Cass, 1155); the rival ratings are untouched. Because floors make a reached rank permanent, the top of the ladder is deliberately slow (the top band above).

- **Equilibrium to ascend:** with floors off, the skill that holds 1200 is **1157** (BEFORE 1165). That player wins **55% against the racks the matchmaker pairs and 56% against the eight strongest rivals** (average rating 1117), i.e. the roughly 55 to 60% asked for. At 1264 against Cass a win gains +4 and a loss costs -7 (BEFORE +8 and -13): a Legend player needs about 64% against Cass alone to keep rising. Holding the rank itself is free (floor).
- **Who reaches Legend within 200 racks** (share of careers):

| Skill | 1000 | 1050 | 1100 | 1150 | 1200 | 1250 |
|---|---|---|---|---|---|---|
| BEFORE | 4% | 28% | 78% | 99% | 100% | 100% |
| AFTER | 3% | 19% | 69% | 97% | 100% | 100% |

Median racks to Legend: skill 1100 99 -> 130, 1150 40 -> 52, 1200 23 -> 30, 1250 17 -> 20. Legend is slightly harder than before, not easier.

## 6. UI changes (`src/features/ranked.ts`, `ranked-v12.ts`, `ranked.css`)

- **Rank card:** a small lock tick at the left end of the division meter and the line "Safe at Shark III" (rank floor).
- **Ladder:** a lock chip next to the rank whose first division is the floor.
- **Stakes card:** `+X / -Y` where Y is the real cost now (cushion, rank floor and shield included) with a small note under it: "Cushioned", "Rank floor holds" or "Shield holds". Hidden during placement as before.
- **Rough patch card** replaces the old "Warm up" card (Ranked screen after the rank card; Results `results-detail` slot).
- **Result card:** "Rank floor held. Nothing lost: safe at Shark III" and "Comeback cushion: you lost 7 instead of 13" (the second only when the cushion made a difference). The card wraps at 320 px width without horizontal scroll.
- **Rank restored** one-time card with a "Nice" button (action `rk-restore-ok`).
- **Rules sheet:** Ranks / Rank floors / Comeback cushion / Climbing / Easier after losses rewritten in plain short sentences.
- Reveal and promotion flows are untouched. No new popups: every V18 element is an inline card, so the V13 sheet queue (`sheet-queue.ts`) is unaffected.

Screenshots (`docs/screenshots/v18/`): rank card with floor lock and cushioned stakes, stakes at the floor (320 px), Rough patch card, ladder lock chip, result with the cushion line, result with "Rank floor held" (320 px).

## 7. Save data

`SAVE_VERSION` stays 9. New fields are optional: `RankedSummary.floor / cushion / rawLoss / floorHeld` (only on post-placement losses) and `s.ext['rk-restore']`. `repair()` applies the restore once: a save that already sits at or above its floor is untouched, a second load changes nothing, and a dismissed note (`seen: 1`) stays dismissed. Peak, history, rewards, ladder claims and Milestones are untouched. Rewards for ranks already held are still never paid twice.

One caveat on restoring: a pre-ladder save that holds a mapped rank (`master -> legend`, `diamond -> phantom`) is lifted to that rank's floor (1200 or 1050) even though the old ladder's thresholds were different. That follows the rule "the highest rank held is the floor"; see open items.

## 8. Tests

New `tests/v18-ranked.test.ts` (28 tests): rank floor clamp (at and near the floor, partial hold, settlement fields, milestone and season points still paid, shield not spent), the floor across 200 random losing runs (concessions mixed in) never below the held rank, placement unchanged, repair/restore (idempotent, dismissed stays dismissed, none when placing or already above), cushion multipliers by streak, placement racks not counting toward a run, a concession getting no cushion but counting toward the run, top-band fade, 5 and 10 loss caps through real settlement, stakes equal what settlement applies, the x1.2 win bonus with streak momentum intact, `targetOdds` (placement 0.50, base 0.54 / 0.52, +4 per loss from the 2nd up to +12, win-streak nudge never below 0.50, runs counted from the first rated rack), pairing determinism and rotation, settlement determinism and no double-apply on a duplicate result id, shield still working above the floor, and the Rough patch / floor marker / cushioned stakes / "Rank restored" markup (and nothing leaking during placement).

Existing expectations changed (all intentional):

| Test | Change | Why |
|---|---|---|
| `ranked.test.ts` "V13.1: a losing run gets much less momentum..." | Now "V18: a losing run adds no momentum at all" | The loss-streak boost is replaced by the cushion |
| `ranked.test.ts` "V13.1: rated wins after placement carry the climb bonus" | `w.k / l.k` is exactly 1.2 (was <= 1.1) | Climb x1.06 -> x1.2 |
| `ranked.test.ts` "settles with the dynamic step" | Expected rating uses `rate(..., {floor})` | Losses are floored at the highest rank held |
| `ranked.test.ts` "first promotion rewards once; a drop and re-promotion..." | Losses now stay >= 650; the legacy drop is simulated by setting rating 600 | Ranks can no longer be lost through play; the "no reward paid twice" part is kept |
| `ranked.test.ts` "settle near their true strength" | Bound is now -60..+140 around truth (was |error| < 110) | The ladder is deliberately generous (cushion, climb) |
| `ranked.test.ts` "a misplaced player converges faster than a flat step" | Only the 1100 and 1300 cases | The 620 case settles above its truth now, so distance to truth no longer measures speed |
| `v12-ranked.test.ts` promotion shield | Starts at 912 (division II) instead of 846 | At Shark III the rank floor and the division floor are the same line, and the floor (not the shield) holds it |
| `v12-ranked.test.ts` "leaves rated pairings unchanged" | Uses a 1-loss run instead of 2 | A 2-loss run now eases pairing |
| `v12-ranked.test.ts` "eases the next pairing..." | New values (0.52 / 0.56 / 0.60 / 0.64, cap 0.64) and the post-placement guard | New ease schedule |

## 9. How to rerun the simulation

```
npx vite-node scripts/ranked-sim.ts --careers=2000 --label=AFTER
# the old ladder: extract an older revision's game code and point --src at it
git archive <rev> src/game src/core | tar -x -C /tmp/old
npx vite-node scripts/ranked-sim.ts --src=/tmp/old/src --careers=2000 --label=BEFORE
# try other constants (arrays use ':')
npx vite-node scripts/ranked-sim.ts --careers=300 --set=climb=1.15,cushion=0.9:0.7:0.5:0.3
```

Each run takes about 10 seconds for 2,000 careers x 13 skill levels (650 to 1250) x 200 racks, plus the scripted loss-streak and break-even experiments. It uses `rate`, `rankFloor`, `pickOpponent` and the V12 shield from the game code, so it measures the shipped rules. Outcomes are drawn from the Elo probability of the skill level against the paired rival's calibrated rating. Seeds are fixed, so results are reproducible.

## 10. Open items

- **Ratings run above true skill.** Floors (a lucky run locks in a rank), the cushion and the climb bonus together lift a settled player's rating about **+100 to +160** above their measured skill in the Hustler to Shark range (BEFORE about +30), and such a player wins only about **35 to 40%** of their racks against pairings sold as roughly even. Players still climb and never fall, but they will lose more than they win in the middle of the ladder. The knobs, from the sim: `climb 1.1`, a softer cushion (0.9 / 0.75 / 0.55 / 0.35) and `kBase 20` each trim roughly 10 to 15 points; the softer cushion and the lower `kBase` also push 5-loss streaks above the 40-point target. Worth watching with real play data before tuning further.
- The sim treats skill as constant; real players improve and tilt, which the cushion is meant for but the sim does not model.
- A pre-ladder save that holds a mapped `legend`/`phantom` rank is lifted to that floor on load. Probably right (they earned the reward), but it could jump an old player up a rank or two.
- A lucky placement (for example 5-0) sets a high floor for good. Placement was left an honest, unmodified measurement as asked.
- A player at the floor with a weaker true skill plays at the same pairing odds; the +12 pairing ease after 4 losses is the only relief.
- The Season Track, ladder steps and Milestones are unchanged; floors do not change what they pay.
