# V13 popup overlap pass

Scope: every place two transient or overlay elements can be on screen at once. Each row was reproduced
in a browser (Playwright, bounding boxes plus screenshots) at 390x844, 360x640, 320x568 and 844x390
unless noted.

## Overlaps found and fixed

| # | What collides | Where / when | Cause | Fix | Files |
|---|---------------|--------------|-------|-----|-------|
| 1 | App toast under a sheet | Any toast raised while a sheet is open: Daily claim (`+coins` toast with the Daily sheet open), shop buy/equip, quest claim, ranked tier tap, "nothing to claim" | Toast z-index 60, sheet layer 80 with a dim and blur: the toast showed dimmed and blurred behind the sheet | Toast is raised to z-index 95 while a sheet is open and placed in the larger free band above or below the card (centred), falling back to the top edge when the card fills the screen. Normal slot when no sheet is open | `src/ui/popups.ts`, `src/app.ts`, `src/styles.css` |
| 2 | Results: owed sheets left behind | Results with a placement reveal plus a venue unlock plus a level-up | Each sheet only checks "is a sheet open" when it is first asked. Closing the reveal asked for the level-up (blocked by the waiting unlock) and nothing asked for the unlock, so both stayed unshown until the next render | One queue (`sheet-queue.ts`): when the last sheet leaves Results, the next owed one opens in a fixed order (reveal, unlock, level-up, promotion). Uses the existing show functions, which are idempotent. Never opens over a story scene or during the pending tutorial | `src/features/sheet-queue.ts`, `src/features/index.ts` |
| 3 | Rival reaction card over the status line | Match, a rival reaction ("will take ball in hand, thanks") fires on the same shot as a foul line | Reaction card pinned at 64px from the top, which is the status row (55-95px) | Card is placed 48px below the top of the felt slot, under the status row and the streak badge | `src/features/cast.ts` |
| 4 | Rival reaction card over the "N in a row" badge | Third pot in a row: the reaction ("isn't enjoying this run") and the streak badge fire together | Both sat at the top of the felt | Same fix as 3 (reaction sits below the badge) | `src/features/cast.ts` |
| 5 | Coach tip over a rule or foul line | First-rack coach tip (top of the screen, up to 6 s) when a foul/rule line appears in the status row | Tip bottom (60px) reaches into the two-line status chip (starts at 52px) | A status announcement that would overlap the tip removes the tip; the rule or foul line outranks a hint | `src/game/controller.ts` |

## Checked, no overlap found

- Venue unlock to level-up to promotion on Results: now plays strictly one at a time (sampled every 250 ms).
- Story scenes: wait while a sheet is open, and the new queue will not open a sheet under a scene.
- Cast intro (z 60) over the coach tip (z 45): the tip waits underneath the dim and is visible once the intro closes.
- Pause, skip, rules, confirm and encounter sheets: single-instance by `data-sheet` and by the `.sheet-wrap` guards.
- Canvas praise popups: already stack in `addFloat`.
- Streak badge, status chip and landscape side column: separate regions at all four viewports.

## Not fixed or not verified

- The coach tip is designed to float over the scoreboard (pause button and turn badge) for up to 6 s on a real rack. It no longer collides with the status line, but it still covers the scoreboard; moving it would mean a new reserved row in the match layout.
- An app toast raised during a match has no element to show in (the match screen has no app toast), so it is silent. Not an overlap; left alone to avoid changing match HUD behaviour.
- An app toast raised while a story scene is playing sits under the scene (z 900). No current story path raises one.
- Canvas praise popups against the win banner: both are drawn near the centre only for a side-pocket 8; not reproducible without a scripted rack, so unverified.
- After Hours, Breaklab and Versus hand-off sheets are user-triggered inside modal sheets and cannot be opened over each other; not exercised end to end.

## Tests

`tests/v13-popups.test.ts` covers the toast band choice (`toastTop`) and the queue order and guards (`pickNext`).
