# V23 update report: UI overhaul, game feel, distinct Ranked

The plan is in `docs/PLAN_V23.md`. Five build agents did the work, then a critic agent reviewed the finished update, and two fix agents closed what it found.

## Look and buttons
- **Design system** (`src/ui/ui-v23.css`): new colour and depth tokens.
  - Primary buttons are beveled gold with a shine sweep and a pressed-in state. Secondary buttons are glass; there are also ghost and danger styles, plus loading and icon buttons.
  - The bottom nav now uses a sliding pill, and headers are refreshed. The menu backdrop drifts gently.
- **Touch feedback** (`src/ui/press.ts`): every button presses in, shows a ripple and gives a light haptic tick when haptics are on.
- **Screen transitions**: content enters in a stagger and drifts out on exit.
- **Screens** (`src/ui/screens-v23.css`, `src/features/menu-v23.ts`):
  - Home, Career, Club, Quests, Settings, Academy and Nights are restyled.
  - Numbers count up.
  - The venue path has new nodes.
- **Shop**: sliding shelf pill, rarity frames, and a purchase moment with a charge, coin flight and an Owned stamp.
- **Results**: win, loss and even moods, a staged reveal, and a wallet chip that counts up.
  - The level-up roll and unlock card flips are new.
  - Sheets spring in.

## Gameplay feel
- **New effects layer** (`src/render/fx-v23.ts`): pooled sparks, impact rings, cushion dust, pocket glows, bloom and an edge glow on a won rack.
- **Popups and streaks**: DOUBLE!, TRIPLE! and QUAD! combo popups, and RUN OUT! and BREAK & RUN! popups. Streaks have three heat tiers.
- **Sound and power**: pocket sounds rise in pitch, and a combo sound plays. The power strip glows while you charge a shot.
- All effects have finite lifetimes, are skipped under Reduced Motion, and let the idle loop sleep.

## Ranks and Ranked
- **New rank emblems**: SVG for every rank, with gradients, rim light and a shine. The ladder hero has a pedestal and light beam, and there is a new versus card.
- **Arena table**: Ranked racks use their own cloth, rails and lighting, and a surround. A Clarity change keeps the Arena look, and it never carries into other modes.
- **Ranked HUD**: a clock ring, rank badges, a stakes chip and a Match point banner with a heartbeat vignette.
- **Ranked rules** (shown in the Rules sheet from the header or from Pause):
  - **45 s shot clock**: off on the break and on the rival's turn, and held while paused. A seconds pill turns red under 10 s.
  - **Aim guide capped at Short.**
- The Ranked intro is longer and more dramatic.

## Critic findings, all fixed
| # | Finding | Fix |
|---|---|---|
| 1 | Level-up sheet covered the Results reveal; coins flew over it | Level-up waits until the reveal and flight end. Coins are skipped while a sheet is open. The burst is centred on the number. |
| 2 | Wallet chip covered the rank crest on Ranked Results | Wallet moved left; the headline has padding at 320 px. |
| 3 | Arena rules missing from Pause → Rules | Both routes show them. |
| 4 | Power strip glowed all the time in Power + Shoot mode | Glow and shimmer show only during a drag. |
| 5 | Landscape Ranked Play button covered cards | In short landscape the button sits in the page flow. |
| 6 | 320x568 Home Play button under the nav | Compact wallet row on short screens. |
| 7 | Shop purchase lost if the screen redrew during the charge | The buy is saved at the tap; the charge is decoration only. |
| 8 | Sheets sprang in again on every redraw | They spring only on first open. |
| 9 | Match point stayed on after the 8-ball dropped | Cleared at rack end; the banner is always removed. |
| 10 | Shot clock was hard to read and the RANKED tag touched the top edge | Seconds pill and proper top inset. |

The critic found no page errors, no long tasks and no idle animation loops on menus or in a match under Reduced Motion.

## Verification
- `tsc` clean. Vitest: 1041 tests pass. The new tests are `v23-press`, `v23-ranked`, `v23-celebrate` and `v23-shop-buy`.
- A flaky Ranked test is fixed: a random blob URL id sometimes contained the rating's digits.
- `release/rackside-mobile.html`: 15,311,506 bytes (limit 16,000,000).
- Smoke tests at 390x844, 320x568 and 844x390: 0 errors.
- Layout sweep: the full sweep (660 states) found one issue. At 320 px the "Placement rack" kicker on the Ranked versus card was cut off, so it now wraps. A core re-sweep after that fix (204 states) found 0 issues.
