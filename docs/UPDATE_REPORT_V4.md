# Rackside V4 update: report

Branch `claude/magical-dirac-de545t`. Screenshots in `docs/update-v4/screenshots/`.

## Bugs fixed

- **Career "Play" button floating over the rival list (iOS).** WebKit places sticky elements inside a padded scroll area differently from Chromium, so the button stuck about 190 px too high. It is now fixed directly above the nav bar on every engine, and the Career screen reserves room so nothing hides behind it.
- **Cue Locker card.** The selected-cue card was pinned with a negative offset and a translucent background, so scrolled tiles showed through and above it. It is no longer pinned: it is solid, and tapping a cue scrolls its card into view.
- **Endless scrolling.** The app took its height from the visible screen height. When the host frame grows to fit the page, the app grew with it, round after round. The app is now pinned to the layout viewport (html/body fixed, no JS height), its height can never exceed the layout viewport, and scroll areas stop scroll chaining. Document height now equals viewport height on every screen tested (320×568, 390×664, 844×390).

## Onboarding and tutorial

- **Velvet**, an original coach character (a retired trick-shot champ), with new art and an ElevenLabs voice. The "Jessica" library voice was chosen for its natural, textured delivery; 11 lines.
- **First launch:** a warm welcome screen with Velvet waving and a speech bubble, then a quick nickname pick (shown on your scoreboard). **Skip tutorial** is on both screens.
- **Tutorial:** three short tables in real match UI, with the full guide forced on:
  1. **Straight in:** aim by dragging (an animated hand shows how), then pull the power strip (it glows).
  2. **The cut:** the ghost ball and object-ball line explained.
  3. **Call the 8:** tap a pocket, then sink it.

  Layouts were tuned so the success window is 2.8–3.2° of aim (tested ≥ 2°), about 2–4× the first drafts.
- **Not annoying:**
  - Velvet speaks from a reserved strip above the table, so she never covers the felt.
  - Each line plays once.
  - A miss gets a quick reassurance, then the table resets on its own. The second miss gives a hint, with no repeated voice.
  - A Skip tutorial button is always on the table.
  - Coach voice can be turned off in Settings, which also has **Replay tutorial**.
- **Finish:** "You're ready!" sheet with a one-time 100-coin welcome gift and a direct button into the first rack vs Mia.
- **First real racks:** one-time tips only, each shown once and auto-hiding, over the scoreboard rather than the table. They cover your break, group assignment (voiced), ball in hand after a foul, being on the 8, and spin (after a few shots).
- **Existing players** are marked as onboarded on migration and never see the welcome screen.

## New feature: Daily Table (quests, chest, streak)

- **Quests:** three quests a day, rolled from the local date (stable on reload, no network).
  - At least one quick volume quest, always finishable in a couple of racks.
  - The rest are drawn from pots, wins, racks, drills, bank shots, Club Night stars, runs, combinations and winning on the 8.
  - Targets scale with career progress.
- **Rewards:** each quest pays 40 coins and 15 XP when claimed. Claiming all three opens the chest: 120 coins and 30 XP, plus 15 coins per streak day (up to 7).
- **Streak:** grows for each consecutive day you claim a quest and resets after a missed day. A seven-day streak unlocks the exclusive **Hot Streak** cue.
- **What counts:** only eligible, settled play (never conceded racks).
- **Where it shows:** a card on Home with progress bars, Claim buttons, a pulsing chest and a flame streak counter. Results tells you when a quest completes. On returning days Velvet says "Fresh quests just dropped" once, on your first tap.

## Aim guide balance (leans easier)

| Mode | Object-ball line | Cue-ball line | Rebound | Ghost ball |
| --- | ---: | ---: | ---: | --- |
| Full (before → now) | 230 → 170 | 80 → 70 | 90 → 80 | yes |
| Short | 80 → 100 | 36 → 45 | 45 → 50 | yes |
| Pro | none | none | none | none → faint ghost ball |

Full no longer draws the line almost into the pocket, so you still judge the pot. Short and Pro got more help.

## Balls and animations

- **Balls:** a brighter, more saturated palette.
  - Soft wrap-around shading, a crisp highlight with a broad sheen and a second light.
  - Rim and felt bounce light, plus darkening where the ball meets the cloth.
  - Anti-aliased edges, stripes and numbers; a stronger rim on the 8.
  - Two-layer contact shadows.
  - Fixed a pre-existing mirrored-number bug.
- **Animations:**
  - Balls ease into the pocket, shrink and sink, with a glow and ripple (gold for the 8).
  - Impact rings and streaks scaled by speed; a faint trail on fast cue balls.
  - Cue follow-through, pop-in floating text and a pulsing ghost ball.
  - Reduced motion turns these off.

## Measurements

Headless Chromium, 390×844 at DPR 2, production build, 4× CPU throttle, measured after the parallel work finished:

| Scenario | Frame interval p50 / p95 |
| --- | --- |
| Aim | 16.7 / 16.8 ms |
| Break | 16.7 / 16.7 ms |
| AI turn | 16.7 / 16.7 ms |

No long tasks over 50 ms, landscape included. Tests: 162 passing (7 Daily Table, 3 tutorial).

## Known gaps

- The iOS sticky-position and frame-growth causes were diagnosed from your screenshot and WebKit behaviour. The fixes were verified in Chromium only, since this environment has no iPhone or WebKit.
- **Nobody has listened to any of the audio, Velvet's voice included.** The lines were checked by duration and loudness only.
- The Daily Table uses the device clock, so changing the clock can move days.
