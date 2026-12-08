# V15: venues come to the match

## The problem
The 32 painted rooms never showed where players spend their time. In a portrait match the table fills the phone, the margins were the same dark purple everywhere, and Corner Diner, Glasshouse and Grand Arena looked identical. Only the Sapphire Vault had a small edge tint.

## What changed
Every venue now lights the table and the space around it from one small theme record (`src/render/venue-theme.ts`: key light, shadow colour, glow colours, rail material, light style, ambient accent).

1. **Venue-lit table** (`src/render/venue-light.ts`, called from `bakeTable`, baked once with the table, no per-frame cost). The room's key light falls on the cloth as a soft-light pool: pendant lamps, a single spot, window shafts, a cove rim, neon two-tone or a lava edge glow. Corners fall into the room's own deep colour (multiply, at most about 30 percent). The rail gets a material sheen (wood, brass, chrome, stone) and a thin lamp reflection. All of it is a low-alpha overlay on the equipped felt, trim and rail, so every cloth and trim still reads, and Table Clarity halves it. Pockets stay black.
2. **Glow around the table** (`drawVenueHalo`, painted into the scene's existing static backdrop): the room colour spills around the table into the gutters, so the room's palette is visible even when the table fills the screen. Gradients only.
3. **Room backdrop** (`src/features/venue-stage.ts` and `.css`, registered after `venue-fx`): the venue's painted art composed once on a small canvas (360x640 portrait, 640x360 landscape). The bright upper room sits at the top edge, a mirrored floor reflection at the bottom, a dark room-tinted middle behind the table, and a thread of the room colour at the side walls. It fades in and settles with a one-time 3 s scale ease, with no steady animation on it. The art decodes with `Image.decode`; the other orientation bakes about 1.2 s later. Cached per room for the session.
4. **Ambient accents** (transform and opacity only, 8 to 14 tiny elements, none over the table or HUD, off under `.reduced`, the app setting and the OS setting): dust, fireflies, sparks, string lights, neon flicker, rain on the glass, light beams, stars. Chosen per room in the theme.
5. **Picker hero**: a slow Ken-Burns drift on the venue detail art (transform only).
6. The four V13 rooms keep their code-drawn backdrops and ambience (`venue-fx.ts`); they now also get the lit table and the halo.

`s.ext.rackLook` and the gameplay, physics, save format and economy are untouched. The only shared hook is the existing `match-start` event; no edits to `controller.ts`, `match.css` or HUD markup.

## Screenshots (scratchpad `/tmp/claude-0/-home-user-Rackside/2a197031-b005-50a7-9e18-a4a7aafcdaf7/scratchpad/stage/`)
- Before: `before-p/` (390x844), `before-p-m.png`, `before-l/` (844x390)
- After: `after-p/` (all 32, 390x844), `allp0.png`, `allp1.png` (contact sheets; a first visit to a room shows its arrival screen instead of the match), `after-l/` (844x390), `alll.png`, `after-s/` (320x568)

## Performance (4x CPU throttle, 390x844, career match, rAF frame times)
| | aim p95 | roll p95 |
| --- | --- | --- |
| before | 16.7 to 16.8 ms | 16.8 ms |
| after | 16.7 to 16.8 ms | 16.7 to 16.8 ms |

Occasional single 33 ms frames occur in both builds. At match start the long tasks are the same two as before (about 130 to 170 ms and 270 to 350 ms in a dev server at 4x); the lit table adds roughly 40 to 90 ms to the existing table bake task, not a new task. The first version used `shadowBlur` for the halo and added about 150 ms, so it was replaced with gradients.

## Size
No new image assets. New code: about 28.7 KB of source (theme 5.3, light 8.2, stage ts 9.9, css 5.2), roughly 12 KB minified in the single file. Budget used well under the 250 KB allowance; headroom stays above 100 KB.

## Open items
- Landscape shows little room by nature (the table fills the width); the halo and lit felt carry it there.
- Not done: coloured rim light on balls (would need per-room ball sprite bakes), Career banner and Results header treatments.
- Light strengths are tuned by eye; `k` in a theme record dials a room up or down.

## Unlock reveal: sharper image and a new unveil

### Why it looked pixelated
The reveal drew the 560x420 (400x300 for four rooms) painting `cover` over a whole phone screen and pushed in to 1.34x on top of that. On a 390x844 phone at 2 to 3x DPR that is a 4 to 6x upscale of a corner of the picture.

### Image quality
- The full-size originals (1168x880) were recovered from the Higgsfield history using the job ids already in `ASSETS.md`. No credits were spent and nothing was regenerated.
- New hero set: `src/assets/hero/hero_<room>.avif`, 672x504, 32 files, 286,418 bytes raw (about 382 KB as base64 in the single file). Loaded by `src/features/venue-hero.ts` for the unlock reveal, the venue detail card and the match backdrop; the small WebP thumbnails are unchanged and are the fallback layer under each AVIF, so a browser without AVIF shows the WebP. AVIF decodes in Chromium and in Safari 16.4 and later.
- Layout: the hero is fitted to the screen width at the top (it fills the visible band above the card) instead of cover-fitted to the whole screen, with a calm dolly from 1.16x to 1.04x instead of 1.34x. The area under it is a darkened floor reflection of the same image (no extra bytes). Net effect at DPR 3 is about 1.3 source pixels per CSS pixel instead of about 0.17.
- The reveal waits (dark, nothing shown) until the hero is decoded, at most 0.7 s, so the image never pops in; heroes of later pager scenes are preloaded.
- Before and after crops (rooftop, 390x844 at DPR 3 and 430x932 at DPR 2): `q390.png`, `q430.png` in the scratchpad folder below.

### The reveal (about 3.4 s, tap anywhere to skip, shorter for later scenes of a pager via the existing quick factor)
0.0 s a seam of light where the doors meet and the lock appears. 0.75 s the lock breaks: flash, rings, an anamorphic flare, the doors part (0.8 to 1.6 s) onto the room, which dollies back. 1.0 s a NEW VENUE ribbon sweeps in with a shine pass, the crest pops in and draws its strokes. 1.3 to 2.3 s the name rises letter by letter. 1.5 s a light sweep passes over the art. 2.5 s the card is live; the rivals and then the shelf items pop in one after another.
Each room has its own particles and light from its theme: embers (Caldera, Ember Theater, Cedar Lodge, Clocktower), snow (Pinnacle, Rinkside, Aurora), neon dashes (Arcade, Annex), rain (Rainline, Harbor, Ferry), stars (Observatory, Meridian, Lighthouse, Championship), fireflies (Glasshouse, Night Market, Neighborhood, Rooftop), gold glints (Vault, Gilded, Crown, Gallery), streaks (Monorail) and dust with light shafts for the rest. Every room now gets a crest (the four World Tour rooms keep their own glyph; the others a laurel and star emblem), and palette and glow come from the room colours already in `roomStyle`.
Only transform and opacity animate, except the crest strokes (a 36 px SVG dash draw). No blur, filter or blend mode on moving layers. Reduced motion (setting or OS) shows the settled card at once. The settle card, pager, Visit and Later buttons and the `.vu-body` scroll fix are unchanged. Audio timing is unchanged (the chime now lands at 0.75 s and the four World Tour stingers keep their offsets).

### Performance at 4x CPU throttle (390x844, DPR 2)
Frame time during the sequence: p50 16.7 ms, p95 33 to 50 ms, with a single worst frame of about 180 to 200 ms right as the reveal starts (the previous reveal measured p95 33 to 50 ms and a worst frame of about 150 to 170 ms). Long tasks during the animation are 50 to 80 ms, the same as before. The sheet markup and the AVIF decode happen in the held (dark) period before the sequence plays.

### Screenshots (scratchpad `.../stage/`)
- Before and after crops: `q390.png`, `q430.png`; before settled card: `ub-m.png` (old hero, Corner Diner)
- Mid-sequence frames: `uc-m.png` (Corner Diner, 0.4 to 3.4 s), `uc-m2.png` (Caldera Lounge and The Pinnacle)
- Settled states: `ud-m.png` (Vault, Rainline, Observatory, Glasshouse, Caldera), `ur-m.png` (reduced motion, landscape 844x390, 320x568, 430x932)

### Size
Heroes 286,418 raw (about 382 KB as base64 in the single file) plus about 13 KB of JS and CSS (hosted build delta of all current work, including other agents) gives about 395 KB, inside the 450 KB budget.
