# V20 update report: Cue Studio, new cosmetics, Ranked rewards

Details: `docs/V20_CUE_STUDIO.md`, `docs/V20_CONTENT.md`, `docs/V20_RANKED.md`. Screenshots in `docs/screenshots/v20/`.

## Space
- The two title films were re-encoded at 30 fps (CRF 31), from 1.9 MB to 1.2 MB, which freed about 950 KB of the 16 MB file. The film looks the same apart from slightly softer detail.

## Cue Studio (new)
- Design your own cue part by part: butt material, inlay, wrap, points and veneer, sleeve and trim, joint, shaft, ferrule and tip, colours (12-16 swatches per colour plus metallics) and an engraved name.
- Lit workshop stage: drag to roll the light, pinch or wheel to zoom, tap a part to jump to it. Undo/redo and "Inspire me".
- Animations: the cue assembles on entry (butt and shaft slide together, collar screws in, sparks and chalk dust); a light sweep and a pulse on every change; a Forge sequence with glow, embers, a spin, the name engraved and a spark burst.
- Economy: a free base set of parts; other parts unlock when you own a shop cue that uses them; four exclusive trims/metallics come from level and Ranked rank. First forge free, then 100-750 coins by parts used. 3 free design slots, up to 8 (1,000-3,000 coins each).
- Custom cues are equipped from the studio or the Locker (tagged Custom) and play in matches. Entry tiles in Locker > Cue and in the Shop, with a New badge.

## New cosmetics (56 items, five collections)
- Koi Garden, Velvet Hour, Mesa Bloom, Deep Orbit, Tide Pool. 16 cues, 10 cloths, 10 ball sets, 6 trims, 3 chalks, 3 ferrules, 4 emblems, 4 frames; 6 of them are level rewards.
- New render parts: 8 inlays, 4 butt materials, 3 wraps (all also in the Cue Studio), 6 ball finishes, 6 cloth weaves, 6 trim finishes.
- Shop: new items sit under "New". Fixed: "Show N more" in the Shop never opened.

## Ranked
- Rewards: every division pays coins, XP and a cosmetic; each rank has an exclusive 4-piece set (cue, balls, cloth, frame). The ladder pays 1,680 coins / 890 XP in total (was 555 / 335). Already-claimed steps receive their new set pieces once on load.
- Season Cache: when a season closes, a chest pays by the season's peak rank (150-900 coins, plus a monthly emblem from Hustler and a frame from Phantom), if you played 5+ rated racks. Opens once, clock-safe.
- Animations: rank-up (crest charge, light rays, particles, rating count-up, pips filling, rewards flying in), division-up, a calm rank-drop card, rating counter on the result card, Season Cache unboxing.
- Menu: new hero rank card with the next reward, season card with the cache, folding ladder showing each rank set, a Rewards track sheet.

## Verification
- tsc clean; vitest 1001/1001 (52 new tests in three files). One placement-screen test in `v12-ranked.test.ts` failed once in an agent run and passed on rerun (the known flaky one).
- `release/rackside-mobile.html`: 15,088,184 bytes (911,816 under the limit).
- Built-file smoke test at 390x844, 320x568, 844x390: 0 errors.
- Layout sweep (core, match, sheets): 660 states; the only issue (the Cue Studio tile subtitle cut off at 320 px) was fixed and rechecked (no clipping, no overflow).
- Final size after the fix: 15,088,142 bytes.

## Open items
- Real-device touch (pinch zoom, drag) in the Cue Studio not tested on a phone.
- The studio's "roll" moves the light, not the inlay; there is no delete-slot action.
- Collection Studio cannot pick custom cues.
- Players who claimed ladder steps before V20 get the new set pieces but not the higher coin/XP amounts.
- No new sign, prop, shelf or rail items (those slots use image art).
- In matches the cue's forearm is mostly off-screen, so inlays show best in the Locker, Shop and Cue Studio.
