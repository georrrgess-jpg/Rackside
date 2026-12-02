# Rackside V5 update: report

Branch `claude/magical-dirac-de545t`. Screenshots in `docs/update-v5/screenshots/` (before: `match_before.jpg`).

## Bigger table

The match HUD was rebuilt (`src/match.css`, scoped to `.match.v5`):
- **Side column:** power and spin share a slim column beside the felt.
- **Control row:** fine aim, the new aim wheel and the toggles sit in one compact row under the table.
- **Rail and status line:** the wooden rail is slimmer (38 → 31 units) and the status line is shorter.
- **Landscape:** the status line moves into the controls column, so the table gets the full height.

| Screen (CSS px) | Table width before | After |
| --- | ---: | ---: |
| 390×664 (Claude app on a phone) | 249 | 279 (+12%) |
| 390×844 | 320 | 334 (+4%) |
| 844×390 landscape | 556 | 626 (+13%) |

## Easier play

- **Wider pocket mouths:** corners 31 → 34, sides 27 → 30, and pocket radii +2. Ball size and every layout are unchanged.
- **Solutions re-checked:** the 12 drill and Night solutions that no longer held (banks and kicks) were re-solved through the simulator, and every solution is replayed by the tests. The tutorial's aim windows grew from about 3° to 3.2–3.7°.
- **Pocket predictor (Full guide):** when the object ball's path runs into a pocket, the line turns green and that pocket glows. Over 4,000 random test shots at medium power, a green line potted 95% of the time; it flags about a third of all pots, so it errs on the side of caution.
- **Engine version bumped to 2.** A rack saved mid-game in an older version is dropped, not resumed on the new pockets.

## Aiming like other pool games

- **Touch:** touching the table never jumps the cue.
- **Drag:** dragging anywhere rotates the cue around the cue ball, relative to your finger.
  - Slow, deliberate drags are finer: 35% gain, rising to 1:1 for quick swipes.
  - Near the cue ball the lever is damped so it doesn't swing wildly.
- **Tap:** a quick tap aims straight at the tapped ball's centre (0.000° error in tests) or at the tapped spot.
- **Aim wheel:** a new ridged wheel between the arrows. Drag it sideways for 0.06° per pixel. The arrows still nudge and repeat when held.

## Power slider: bottom to top

- **Use:** drag up from the bottom of the bar and release to shoot. Slide back to the bottom or sideways to cancel.
- **Look:** the fill rises teal → amber → red, with a glow past 80% and a grip handle.
- **Shoot mode:** "Power + Shoot" also measures from the bottom.
- **Text:** tutorial text and Velvet's voice line were updated. The new line was generated with the same ElevenLabs voice.

## More exciting

- **Shot praise:** NICE, GREAT SHOT, SUPERB and INCREDIBLE, scored from distance, cut angle, banks, combinations and multi-ball pots. Big ones add a chime and haptic.
- **Streak badge:** "🔥 3 IN A ROW", then "ON FIRE" at five.
- **Slow motion:** the 8 slows to a third of normal speed as it nears a pocket on a clutch shot. Any ball creeping toward a pocket mouth slows to about half speed. It is visual only; the simulation steps are unchanged.
- **Rack won:** a confetti burst and a "RACK WON!" banner hold for two seconds before Results.
- **Reduced motion** turns off confetti, slow motion and pulses.

## Menus

A visual pass on every menu screen:
- **Depth and finish:** layered glass cards, glossy primary buttons with press states, and gold screen titles with accent section headers.
- **Navigation:** a glass bottom nav with an active glow, coloured icon chips on the Home tiles, and a time-of-day greeting.
- **Results:** coins and XP count up and pop, with a filling level bar.
- **Transitions:** 180 ms between screens.

All of it is off under reduced motion, and none of it runs during a match.

## Measurements

Headless Chromium, production build, 4× CPU throttle, DPR 2:

| Scenario | Frame interval p50 / p95 |
| --- | --- |
| Aim | 16.7 / 16.8 ms |
| Break | 16.7 / 16.8 ms |
| AI turn | 16.7 / 16.8 ms |

There were no long tasks in portrait and one 57 ms task in a landscape run, as before. Tests: 162 passing.

## Known gaps

- **Device testing:** the aim feel and gains were tuned in headless Chromium only, not on a phone. They may need a small adjustment once tried by hand.
- **Prediction accuracy:** the predictor ignores throw and spin, so heavy english can still miss a green line.
- **Not heard:** nobody has listened to the new voice line.
