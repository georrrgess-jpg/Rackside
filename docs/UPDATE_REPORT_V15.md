# Rackside V15 update report: venue stage, unlock reveal and aiming HUD

## Build
- `release/rackside-mobile.html`: 15,823,273 bytes, leaving 176,727 under the 16,000,000 limit. This update added about 427 KB, mostly the sharper venue images.
- `tsc --noEmit` is clean. `vitest` passes 827 of 827 (45 files).
- The layout sweep (`--core --match --sheets`) was clean (0 issues across 660 states), run by each agent on its own work before the merge.
- The built file loads at 390x844, 320x568 and 844x390 with no console errors.

## Venues
- **Match stage:** each venue's painting is baked once into a backdrop behind the table.
  - A key light falls on the felt, the corners take the room's colour, and the rail gets a wood, brass, chrome or stone sheen to match.
  - A room-coloured glow spills around the table. A few slow accents (dust, rain, fireflies, embers) use transform and opacity only.
  - Table Clarity halves the lighting. Gameplay, the rack snapshot and the save format are untouched.
- **Image quality:**
  - The pixelation came from drawing a 560x420 painting over a whole phone screen and pushing in 1.34x.
  - The 1168x880 originals were recovered from the Higgsfield history, using the job ids recorded in `ASSETS.md`. No credits were spent.
  - There are now 32 sharper hero images (672x504 AVIF, about 9 KB each). The old WebP files remain as thumbnails and fallback.
- **Unlock reveal (about 3.4 s, tap to skip, shorter for later venues in a pager):**
  - Light seam at the doors, a lock that breaks with a flash, and doors parting onto the room as it dollies back.
  - A "NEW VENUE" ribbon with a shine pass, a crest per room, and the name rising letter by letter.
  - A light sweep, then the rivals and shelf items popping in one by one. Each room has its own particles (embers, snow, neon, rain, stars, fireflies, glints, streaks or dust).
  - Reduced motion shows the settled card at once.
  - The reveal waits dark for up to 0.7 s until the hero is decoded, so it never pops in.

## Aiming HUD
- **Power:** a glass tube with 20 LED cells that shift teal to amber to red with power, a handle that glows in the current colour and shows the live number, and a release flare. Gestures, hit area and the power mapping are untouched.
- **Spin:** a sphere-shaded cue ball with a specular highlight, crosshair, dashed zone ring and ringed contact dot. The ring is the real spin limit.
- **Icons and trays:** nine new match-HUD icons (pause, info, safety, bank, guide, fast-forward, left, right, ball-in-hand), and scoreboard trays that fill with real miniature ball pips as balls are pocketed.
- **Buttons and status:** enamel buttons with a lit indicator and pressed feedback, a Guide key that shows strength as 1 to 3 bars, a knurled fine-aim roller, and a status line with an icon and accent per state.
- Details are in `docs/V15_HUD.md`; before and after screenshots are in `docs/screenshots/v15_hud/`.

## Performance (4x CPU throttle, 390x844)
- **Match:** aim and roll frame times are unchanged (p95 33 ms or better, p50 16.7 ms).
- **Match start:** adds about 40-90 ms inside the existing table-bake task.
- **Reveal:** frame p95 33-50 ms, about the same as the old reveal. Its first frame is about 180-200 ms (old one 150-170 ms).

## Not done or not checked
- No coloured rim light on balls.
- No Career banner or Results header treatment beyond the venue picker's detail card.
- In landscape the table fills the width, so less of the room shows; the glow and lit felt carry the venue there.
- Story scene backdrops still show stretched venue art and look pixelated. Not changed.
- After Hours and Practice HUDs were not screenshotted. They share the same markup, and the sweep covers the HUD.
- No real-phone testing.
