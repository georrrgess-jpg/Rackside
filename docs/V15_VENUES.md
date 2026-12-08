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
- Not done: coloured rim light on balls (would need per-room ball sprite bakes), upscaling the four 400x300 V13 images, generating new art, Career banner and Results header treatments.
- First-visit venues show the arrival hero first; its Ken-Burns was not changed.
- Light strengths are tuned by eye; `k` in a theme record dials a room up or down.
