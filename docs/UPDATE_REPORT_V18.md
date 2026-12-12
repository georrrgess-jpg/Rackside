# V18 update report: Ranked rework

Request: ranking up felt too hard, and a losing streak could drop a player many ranks. Full design, constants and before/after tables are in `docs/V18_RANKED.md`; calibration notes in `docs/RANKED_CALIBRATION.md`.

## What changed
- **Rank floors.** Once a rank is earned, the rating never drops below that rank's first rating. A loss at the floor costs 0 and says "Rank floor held". The old division shield still works above the floor.
- **Comeback cushion.** After placement, the 1st/2nd/3rd/4th+ loss in a row costs 85/70/50/30% of normal. A win resets it. Concessions get no cushion. The old rule that made losing runs worse is gone.
- **Faster climb.** A rated win after placement is worth x1.2 instead of x1.06. Between 1050 and 1200 this fades out so Legend stays demanding.
- **Kinder matchmaking.** From the 2nd loss in a row the win chance of the next rival rises 4 points per loss (max +12). After 3+ wins it drops 2 points (never below 50%). Placement stays exactly 50%.
- **Rough patch card.** After 3 losses in a row: "Your rank is safe", with Practice and Break Lab buttons. Inline on the Ranked and Results screens, never a popup.
- **UI.** Floor lock marker and "Safe at <rank>" on the rank card, lock chip on the ladder, real loss amounts on the stakes card, "Rank floor held" / "you lost X instead of Y" on the result card, rewritten rules sheet.
- **Old saves.** A veteran sitting below a rank they already hold is lifted to that rank's floor once, with a one-time "Rank restored" note. Save version is unchanged.
- Not changed: placement, season points, ladder rewards, rival ratings, save format.

## Simulation (2,000 seeded careers per skill, 650-1250, 200 racks)
| | Before | After |
|---|---|---|
| 5 straight losses, points lost (mean / max) | 72-87 / 93 | 10-38 / 43 |
| 10 straight losses, max points | 180 | 68 |
| Ranks lost in a streak | up to 1 | 0 |
| Mean worst drawdown in a career | 160-250 | 60-130 |
| Time spent a rank or more below the peak rank | 5-59% | 0% |
| 1000-skill median racks to Phantom | 31 | 21 |
| 900-skill reaching Phantom within 200 racks | 26% | 88% |
| 700-skill reaching Shark within 200 racks | 46% | 93% |
| Legend within 200 racks, skill 1100 / 1150 | 78% / 99% | 69% / 97% |

Legend is slightly harder than before on purpose.

## Verification
- tsc clean; vitest 925/925 (28 new tests in `tests/v18-ranked.test.ts`; nine old ranked expectations changed on purpose, listed in `docs/V18_RANKED.md`).
- `release/rackside-mobile.html`: 15,878,232 bytes (121,768 under the limit).
- Built file smoke test at 390x844, 320x568, 844x390: 0 errors.
- Screenshots of the Ranked screen, rough patch card, ladder, and result cards at 390 and 320 px in `docs/screenshots/v18/`; no horizontal overflow measured.

## Open items and caveats
- **Ratings now run above true skill.** Floors, the cushion and the bigger climb put a settled Hustler-to-Shark player about 100-160 points above their measured skill (before: about 30). Such a player wins roughly 35-40% of racks against rivals shown as about even, so the middle of the ladder will feel harder than the rating suggests. Easing `climb` to 1.1 trims 10-15 points; this needs real play data.
- A 5-loss streak costs up to 43 points (target was about 40).
- Real played racks settling through the Results flow were not exercised in a browser; settlement is covered by tests only.
- The simulation holds skill constant, so it does not model tilting or improving players.
- A pre-ladder save holding a mapped Phantom or Legend is lifted to 1050 or 1200 on load; a lucky 5-0 placement sets a high floor permanently.
- Layout sweep of the final build (core screens and sheets): 564 states, 0 issues. It uses its own fixtures, so the Rough patch and Rank restored cards were checked separately at 320 and 390 px.

## V18.1: ranks can be lost again
- Rank floors are switched off (`RATING.rankFloors = false` in `src/game/rating.ts`; `rankFloor()` returns 0). A rating that falls below a rank's first rating drops you to the rank below. The comeback cushion, the faster climb, easier pairing after losses and the division shield stay.
- Old saves are no longer lifted back to a floor on load; the "Rank restored" card never appears. The floor marker, "Safe at" line, ladder lock and "Rank floor held" lines are hidden because they only show when a floor exists. The Rough patch card says "A bad run costs less each time." and the rules sheet explains how a rank is lost.
- Simulation with floors off (1,000 careers per skill): 5 straight losses cost at most 44 points, 10 at most 75, and from a rank's lowest division 5 losses can drop a rank (one rank, one or two ladder steps). Ratings still settle above true skill (about +125 mid-ladder), so falling a rank takes a real losing run rather than a bad night.
- Tests: the floor tests in `tests/v18-ranked.test.ts` run with the switch on; new tests cover floors off. 947 tests pass.
