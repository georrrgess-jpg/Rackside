# Rackside V14 update report: Locker and navigation

## Locker (Club, then Locker): picking cues, balls and felt
- **Showcase:** the equipped item for the open slot (cue, balls on your felt, cloth close-up, trim corner) sits at the top and never scrolls away. Only the grid scrolls. On phones under 620 px tall the showcase steps aside, and the equipped row at the top of the grid shows the same item.
- **Slot tabs:** Cue, Balls, Felt, Trim and More (Card, Room, Extras), with icons. They fit at 320 px with no sideways scrolling.
- **Grid order:** the equipped item first, then sections by tier (Legendary, Epic, Rare, Classic, Earned) with counts. Cues and trim use 2 columns; balls and felt use 3.
- **Owned / All switch:** All shows items you don't own in the same grid, dimmed and locked with a price or "Opens at…". Tapping a sold item opens its Shop sheet. Tapping an earned item explains how to earn it.
- **Equip in place:** one tap equips with no re-render, no scroll jump and no lost focus. The showcase and the badge update at once.
- **Moved down:** loadouts, the After Hours promo and Preview and compare (Studio) now sit at the end of the grid. A Compare link is also next to Owned / All.
- **Equip speed, measured at 390x844 with a third of items owned and 4x CPU throttle:** synchronous work fell from 45-66 ms to 17-37 ms. Tap to next frame went from 94-161 ms to typically 45-85 ms (32-150 ms range).
- Details are in `docs/V14_LOCKER.md`.

## Navigation: bottom bar and screen changes
- **One persistent bottom bar:** it is moved into each new screen instead of being rebuilt, so it never flickers. The highlight still glides between tabs.
- **Touch-down tabs:** tabs navigate on touch-down instead of finger-up.
- **Cross-fade:** a short cross-fade with a 28 px directional slide. The old screen keeps its scroll position while it fades, and old and new text no longer double up (text overlap fell from 0.84 to 0.13). Reduced motion swaps instantly.
- **Deferred painting:** heavy Shop painting waits until after the first frame.
- **Measured at 4x CPU throttle**, 36 tab switches across three saves:

| Tab switches | Before | After |
|---|---|---|
| Tap to frame, median / p90 | 395 / 651 ms | 183 / 302 ms |
| Longest task, median / max | 152 / 580 ms | 94 / 211 ms |
| Dropped frames per switch, median | 15 | 10 |

- Details are in `docs/V14_NAV.md`.

## Verification
- `tsc --noEmit` is clean. `vitest` passes 819 of 819 (42 files, including 17 new tests).
- `release/rackside-mobile.html` is 15,396,649 bytes, leaving 603,351 bytes of headroom.
- The built file loads at 390x844, 320x568 and 844x390 with no console errors.
- Each agent's layout sweep (`--core --match --sheets`) was clean: 0 issues across 660 states. The lead re-ran it after the 320 px change.

## Open items
- **Tap-to-frame target missed:** at 4x CPU throttle it is still about 180 ms, against a 100 ms target. The cost is laying out the full new screen in the tap's frame. Keeping tab screens alive between visits would be the next step.
- **Felt tab first open:** about 200 ms at 4x throttle. It could be warmed in idle time.
- **No "New" filter:** the save does not record when an item was bought.
- **Drill-ins** (Settings, Ranked, Back) still navigate on finger-up.
- **No real-phone testing.**
