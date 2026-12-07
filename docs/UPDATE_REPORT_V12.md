# Rackside V12 update report

## Build
- Artifact `release/rackside-mobile.html`: 15,955,870 bytes (limit 16,000,000; headroom 44,130).
- `tsc` clean; 744 tests across 37 files pass (603 before).

## What shipped
- **Ranked:** division-up and rank-up rewards paid once from saved peak; 20-tier monthly Season Track (UTC month, claim in any order, 5 cosmetics rotating monthly); streak, Comeback, run-out and Upset bonuses with result breakdown; promotion shield; rebuilt Ranked screen (season banner, next reward above Play, ladder, history); 14 new earned cosmetics. Max per season: 1,585 coins, 525 XP. Save version 9, `s.v12`.
- **Quests:** new polished Quests screen (day ring, drawn icons, claim animations, chest reveal, streak ladder at 7/14/30, weekly challenge with three goals plus bonus). State in `s.ext['v12-quests']`.
- **Catalog:** 40 new shop items (16 cues, 12 felts, 12 ball sets) with new code-drawn looks: 12 ball finishes, 12 felt weaves, 8 cue inlays; per-frame cost unchanged.
- **Venues:** Monorail Lounge, Sapphire Vault, Caldera Lounge, The Pinnacle (levels 31/33/35/37; level table now to 38); 12 rivals, 8 drills, 4 cups, 2 tours, shelves and a story chapter.

## Verification
Real browser, touch: fresh, migrated established and late-game V11 saves (nothing lost, nothing retroactive except level 31-38 coins, 200 each); full ranked racks, track claims, reload; quest claims, chest, weekly goals; a real rack in a new venue; all new items start a match with no console errors. Frame pacing at 4x throttle matches V11; only a one-time bake hitch at match start (about 50-190 ms on a real device).

## Open
- Late-game V11 saves get a one-time 1,600-coin bump for levels 31-38.
- No real-phone test. Cue inlays and fine ball weaves not checked by eye at match scale.
- Quests and Ranked sticky blocks cover part of small screens until scrolled; "Play placement rack 1" clips at 320-360 wide (also in V11).
