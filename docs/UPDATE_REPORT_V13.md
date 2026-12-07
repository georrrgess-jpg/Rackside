# Rackside V13 update report

V13 reworks everything V11 and V12 added (Ranked, Quests/Home, Shop and cosmetics, Venues, After Hours) and ends with a full review pass for overlaps and broken UI.

## Build
- `release/rackside-mobile.html`: 15,367,191 bytes. The limit is 16,000,000, so headroom is 632,809 bytes.
- Headroom was recovered by lowering the music bitrate from 72 to 64 kbps (772,700 bytes freed; trade-offs and revert steps in `docs/V13_SIZE.md`).
- `tsc --noEmit` is clean. `vitest run` passes 794 of 794 across 39 files.
- Layout sweep (`--core --match --sheets`): 0 issues across 660 states.
- The built file loads at 390x844, 320x568 and 844x390 with no console errors.

## What changed
- **Ranked:** new state module, reworked rank emblems and art, a rewritten reveal, a rating-history line, a fixed sticky play button and a corrected results footer.
- **Quests/Home:** polished quest cards, a Today strip on Home, a 30-day streak ladder and chest reveal, and two new streak items.
- **Shop:** four new ball finishes (stained, magma, zigzag, tessera), four new felt weaves (brocade, scallop, seersucker, trellis), four new cue patterns (rose, chain, piano, compass), plus swatch frames and a new `V13_SHOP_ITEMS` set.
- **Venues:** new ambient effects, trim art and a stinger, a reworked unlock/arrival panel, and career rival cards.
- **After Hours/Global:** a scoreboard HUD and turn badge, a results footer, a cue-sheet and aim-wheel label pass, and the layout sweep extended to cover them.
- **Review fixes** (details in `docs/V13_REVIEW.md`):
  - Ranked CTA clip.
  - Today strip overlap under 375px.
  - Shop sticky bar height.
  - Swatch overflow.
  - Venue arrival chevron overlapping LATER.
  - Shop sheet-open slowdown: median 233 ms down to 50 ms at 4x CPU throttle. Scroll p95 is at or below V12.
  - Match-start backdrop bake is async, which removed about 250 ms.

## Not verified or still open
- **Worst-frame target not met.** At 4x throttle there are isolated spikes at stroke start (100-217 ms), AI think start (100-167 ms) and one occasional roll frame on Sapphire Vault (133-233 ms). They look pre-existing, and V12 shows similar ones. They were not bisected.
- **Match-start ball bake** is still one task of about 450-530 ms at 4x throttle (about 120 ms unthrottled). V12 has the same bake. The app prewarm 1.5 s after Play mitigates it.
- **Club locker:** the `.card-sw` fix could not be confirmed there because no such swatch appears in Club. Shop Extras is verified.
- **No real-phone testing.** All timings are emulated CPU throttling.
- **Carry-overs:**
  - A one-time 1,600-coin level 31-38 bump for late-game V11 saves.
  - The V11 Final Side difficulty decision.
  - Velvet custom art and voice are not included.
  - Two extra V13 venues were skipped.
