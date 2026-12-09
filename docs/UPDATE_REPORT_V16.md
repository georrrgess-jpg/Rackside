# V16 update report: Pro Shop and Club Locker redesign

Detail: `V16_SHOP.md`, `V16_LOCKER.md`. Screenshots: `docs/screenshots/v16/`.

## Pro Shop
- Header: Earn pill, title, coin counter. The repeated "57 you can buy" counts are gone.
- Shelf bar: one slim, sticky pill bar (Top, Cues, Balls, Cloth, Trim, Extras) with a single dot for new stock instead of big count badges.
- Top tab: a swipeable spotlight of 2-4 slides (best affordable item, daily new arrival, next savings goal, next venue's pick) with page dots and a gentle auto-advance that pauses on touch and never runs under reduced motion; then a daily "Today's picks" grid, collections, new arrivals and the next venue. No more carousels cut off at the screen edge.
- Shelves: a uniform 2-column grid (3-4 on wide screens), one row of filter chips (edges fade to show it scrolls), and sections For sale, Yours, Opens later, Earned.
- Cards: fixed art shape (no jumping), name, tier and slot, and one state chip: price (gold when affordable), Owned, Equipped, Locked with reason, or Earned (never a price).
- Product sheet: big preview, round close button, one price line, one main button, small secondary actions. Buying plays a chime, counts the balance down and flips the card to Equipped.
- No price, economy or save changes. Daily picks are chosen from the date.

## Club Locker
- "Your setup" stage: a small table in your own cloth and trim with your ball set racked and your cue lined up, repainting only what changes when you equip.
- Slot tabs (Cue, Balls, Cloth, Trim, More) each show a thumbnail of what is equipped.
- Picker: a uniform 3-column grid with tier frames shared with the Shop; the equipped card leads its group. Cards are tighter: about 2.7 rows show at 390x844 (was about 1).
- "Get more" shelf: up to 6 Shop items for that slot (affordable first) and "Shop all".
- Removed duplicate rows (Owned/All, Compare, See all, Preview and compare). Studio is one button on the stage. Saved looks are a chip row with "+ Save current look".

## Also in this release
- iOS long-press magnifier fix (also shipped alone as Version 35).
- Cloth weaves are baked in idle time after the menu opens, so the first Cloth visit is quicker.

## Verification
- tsc clean; vitest 860/860 (18 new shop tests, locker suite 10 to 13).
- Built `release/rackside-mobile.html`: 15,839,203 bytes (160,797 under the 16,000,000 limit).
- Built-file smoke test at 390x844, 320x568, 844x390: 0 errors. Lead screenshots of the built file at 390 and 320 (Shop, sheet, Locker): no overlaps, 0 page errors.
- Agent sweeps: Shop 564 + 240 extended states, Locker 396 + 126 per-slot states, 0 issues.
- Perf (4x CPU throttle): Shop tab revisits 36-135 ms (was 72-209); first Cues visit 190-310 ms (was 530-780); long tasks in an 8-tab tour 13-16 (was 23-29). Locker equip 14-44 ms and slot switch 20-78 ms of synchronous work.

## Open items
- First visits to the Cues and Cloth shelves still exceed the 100 ms target (cue art and weave caches; weaves are now pre-baked).
- At 320x568 the Locker picker gets about 170 px of height under the header, Club tabs and stage.
- The Locker no longer lists earned-only rewards you don't own (they remain in the Shop and Goals/Trophies).
- Not tested on a real device: swipe-to-close, carousel touch pause, iOS magnifier fix.
