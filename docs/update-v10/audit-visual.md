# V10 visual audit: balls, table, cue and strike, frame smoothness

Reviewer: tech-art pass on the V9 build (`npm run build`, `vite preview`, Playwright 390x844 at DPR 2 and 3).
Frames were captured by stopping the app's rAF loop and stepping `app.ctl.frame(1/60)` by hand, with
`ctl.debugAutoShot()` taking the shot. Screenshots are in `docs/update-v10/audit-shots/vis-*.jpg`.

Bottom line: the ball shader itself is technically ambitious (per-pixel normal map, analytic AA, rolling
orientation matrix) and the static table bake is solid. What makes the game look amateur is (a) the
**ball design** being wrong in ways any pool player sees (stripe numbers, oversized discs, sticker
outline), (b) **arcade-style effects** that read as UI rather than physics (reticle sparks, paint-smear
trail, shrinking pocket drops), (c) a **stiff, popping cue stroke**, and (d) everything being rendered
**tiny and soft** (15.7 CSS px balls, canvas capped at DPR 2).

---

## Ranked problems (worst first)

### 1. Stripe balls are built wrong: the number sits on the white cap, not on the band
- **What:** stripes put the number disc at the same pole as the white caps (`az > 0.8` inside `az > 0.44`),
  so the numeral floats on white with no circle and no band around it. Real stripes have the band at the
  equator and the number in a white circle centred on the band. The rest pose then turns the band to face
  the camera (`basePose`, +0.72 rad), which pushes the numeral to the limb, where it is squashed and clipped
  ("10", "11", "13" in the rack are barely legible). It is the most visible "this isn't a real pool ball" tell.
- **Where:** `src/render/balls.ts:625-627` (white amount), `:545` (disc), `:176-180` (basePose).
- **Evidence:** `vis-01-rack-closeup-d2.jpg`, `vis-02-studio-previews-d3.jpg` (the 9), `vis-10-shop-ballset-cards.jpg` (the 10).
- **Fix:** give stripes two number discs on the **band axis** (ball-frame ±X), keep caps on ±Z:
  `wht = max(capMask(|qz|), discMask(|qx|))`, and evaluate the numeral in the disc's tangent frame (below).
  Rest pose for stripes: show the band horizontally with one disc facing the camera (tilt ~20-25 deg so it
  reads as a sphere). Solids keep their two discs on ±Z.

### 2. Number discs are ~40% too big, and the glyph "swims" instead of rolling with the ball
- **What:** `disc = 0.8` gives a disc half-angle of 37 deg; a regulation ball's circle is ~26 deg
  (cos ~0.9). The result reads as an emoji/icon ball. Separately, the glyph is re-oriented every frame to stay
  upright on screen (`frame()`), so as the ball rolls the number counter-rotates and slides over the
  surface; when the disc normal passes near screen-horizontal the frame switches branch (`ul < 0.2`) and the
  glyph snaps ~90 deg. Rolling is the one thing that should sell 3D, and this undercuts it.
- **Where:** `src/render/balls.ts:545-582`, `:755-777`; 6/9 underline is a heavy detached bar at `:447`.
- **Evidence:** `vis-01`, `vis-03-break-sparks-f16.jpg` (the 9, 7, 3 mid-roll).
- **Fix:** `disc = 0.9` (0.87 in Table Clarity), numeral fixed in the **ball frame** (u = qx', v = qy' of
  the disc's own tangent basis, stored once per ball) so it rolls with the surface. Keep legibility at rest by
  choosing the rest pose, not by counter-rotating. Glyph atlas: render numerals at 128 px in a tighter,
  proper ball typeface (rounded grotesk, weight 700, not 900), and draw the 6/9 underline as a thin 0.08-em
  rule attached under the glyph. Mip the numeral atlas (64/32 px levels) and pick by `S` to stop
  shimmer at 31 px sprites.

### 3. Pocket drop is a shrinking sticker drawn on top of the rail
- **What:** a potted ball scales to 38% while sliding to the pocket centre, gets a black disc painted over it,
  and is drawn above the jaw, liner and brass collar. Nothing occludes it, so it looks like it shrinks into
  the sky. A teal glow sprite plus an expanding teal ring then wash over the pocket for 0.6 s (UI colour on
  a physical object).
- **Where:** `src/render/scene.ts:647-662` (drops), `:636-646` + `:733-751` (glow + rings); `DROP_T = 0.3` at `:13`.
- **Evidence:** `vis-05-pocket-drop-seq.jpg`.
- **Fix:** draw drops in a pass that **clips to the pocket hole circle** (`ctx.arc(P, rad); clip()`), move
  the ball along the entry vector past the centre toward the far wall (it disappears under the far lip), scale
  at most 0.85 (perspective drop), darken with a radial "depth" multiply rather than a flat black disc, and
  add a 2-3 px jaw rattle offset if the ball hit a facing (`e.j`). Duration 0.22-0.28 s, ease-in (gravity).
  Replace the teal ring with a short warm rim-light flicker on the liner, keep a gold accent only for the 8.

### 4. Ball-ball "sparks" read as targeting reticles; cue-ball trail reads as a paint smear
- **What:** every contact spawns a ring up to 27 table units (2.3 ball radii) with 4-6 tick-marks, lasting
  0.32 s and drawn **over** the balls. The break covers the rack in crosshairs. The cue-ball trail is a 1.3R
  wide translucent polyline that bends with the path, so it looks like a brush stroke left on the cloth.
  Neither exists in commercial pool games; they cheapen every shot.
- **Where:** `src/render/scene.ts:705-736` (sparks), `:555-597` (trail), spawn in `src/game/controller.ts:1035-1039`.
- **Evidence:** `vis-03-break-sparks-f16.jpg`, `vis-04-break-sparks-f22.jpg`, `vis-07-strike-sequence.jpg` (frames 9-16).
- **Fix:** replace with (a) a 2-frame additive **contact flash** (white radial sprite, 0.5R, alpha scaled by
  impulse, only above ~40% impulse) placed exactly at the contact point, and (b) **velocity motion blur**
  on fast balls: draw the sprite 3-4 times along `-v*dt` with alpha 0.25/0.15/0.08 (or one stretched,
  rotated sprite with an elongated shadow) when screen speed > ~8 px/frame. Drop the trail entirely.

### 5. The stroke pops and moves at constant speed
- **What:** (a) Power+Shoot and the AI jump the cue from rest to full pull-back (`20 + 70*pow`, up to 59 CSS
  px) in one frame; (b) the pull strip releases from `6 + 70*p` to `20 + 70*p`, so the cue **jerks back
  ~9 CSS px at release** before driving forward; (c) the forward stroke is linear over 75-150 ms
  (`pull*(1-k)`), so there is no acceleration into the ball; (d) the follow-through pushes only 6-22 units,
  then the cue hangs and fades. Net effect: mechanical, no weight.
- **Where:** `src/game/controller.ts:628` and `:1007` (stroke setup), `:1076-1079` (linear pull);
  `src/render/scene.ts:694-703` (follow-through), `:793-795` (followDur), `:804-840` (strokePull heuristics).
- **Evidence:** `vis-07-strike-sequence.jpg` (aim -> f1 pop -> f3-f5 contact -> hang).
- **Fix (presentation only, contact time unchanged):** stroke = backswing ease-in-out 220-320 ms from the
  current pull to `pull`, 50 ms hold, forward stroke ease-in (`k^2.2`) 90-140 ms so tip speed peaks at
  contact, then follow-through ease-out-back 120-160 ms to `reach = 12 + 28*pow` past contact, settle
  80 ms, fade 200 ms. The pull-strip release must start the forward stroke from the **displayed** pull
  (never bigger). AI: one slow practice stroke (amplitude 30%) before the real one. Add one-frame tip
  flash and 4-6 chalk-blue particles at the tip on contact, and fire `sfx.strike` at that exact frame (it
  already is, keep it).

### 6. Everything is small and soft: 15.7 CSS px balls, canvas capped at DPR 2
- **What:** in portrait at 390 px the table is 0.653 px/unit, so a ball is 31 device px at DPR 2. The default
  quality (`auto`) caps the canvas at DPR 2, so DPR 3 phones (most current iPhones) get a 1.5x upscaled,
  visibly blurrier table and balls; `high` only goes to 2.5. Studio close-ups also cap DPR at 2.
- **Where:** `src/game/controller.ts:488-490`; `src/features/studio.ts:324`; `src/render/balls.ts:240` (maxSize).
- **Evidence:** `vis-08-dpr2-vs-dpr3cap-vs-dpr3high.jpg` (left DPR 2, middle DPR 3 capped to 2, right DPR 3 high/2.5).
- **Fix:** render the **ball layer** at full device DPR (sprites are cheap; see perf) even when the table
  canvas is capped: draw balls into a separate full-DPR canvas, or composite ball sprites at
  `devicePixelRatio` while the static table stays a frozen image (it already is, so its cost is one upload).
  Allow `auto` to reach 3 when the frame budget measured over the first rack allows it. Separately, the right
  power-strip column steals ~20% of table width in portrait (layout owner should revisit).

### 7. Ball material: sticker outline, dull whites, weak specular, no ball-to-ball occlusion
- **What:** a dark limb line (24% darken) and, on the 8, a light grey halo ring make balls read as
  stickers/emoji; at 31 px the ring is ~1 px of solid outline. Whites are soft-clipped at 235, so cue ball and
  stripe caps look cream-grey under a lamp that should blow them out. The key specular is a tiny soft dot plus a
  blurry "window"; a lacquered ball needs a crisp, bright window highlight. Shadows are drawn in a pass
  before all balls, so touching rack balls get no contact occlusion between them (they look pasted).
- **Where:** `src/render/balls.ts:816-830` (limb), `:831-835` (shoulder), `:353-385` (light/spec/env),
  `:399-427` + `src/render/scene.ts:625-631` (shadow).
- **Evidence:** `vis-01`, `vis-02` (8 ball halo, grey whites).
- **Fix:** remove the limb line; get separation from a **cloth-tinted rim (fresnel) + dark terminator**
  instead. Shoulder at 248, true white peak. Specular = sharp rounded-rect window (2 px edge at match size)
  + small hot core 1.0 + broad 0.08 sheen; at match size bake the screen-fixed lighting into a cached
  per-size overlay sprite so only albedo is per-pixel. Add ambient occlusion between neighbours: for any two
  balls within 2.3R, draw a small dark radial (alpha 0.25) at the contact point **under** both.
  Shadow should stretch slightly away from the table's lamp centre (offset = (pos - lampCentre) * 0.04).

### 8. Pockets are black discs stamped on the rail; cushions do not read as raised
- **What:** pocket = flat black circle with a brown lip, sitting half on the rail with no cut jaws/facings;
  cushion noses end in square notches. Cushions are the same hue as the bed, so the nose line reads as a stray
  seam ~9 CSS px inside the rail rather than a rubber cushion. Rails are very thin in portrait. Brass pocket
  caps are clipped square by the outer frame at the corners.
- **Where:** `src/render/table.ts:309-344` (cushions), `:390-423` (pockets), `:217-256` (caps), `:362-388` (collars).
- **Evidence:** `vis-09-pockets-cushions-d3.jpg`, `vis-00-aim-full-d2.jpg`.
- **Fix:** build pockets as a stack: angled jaw facings (cushion polygons cut at 142 deg corner / 104 deg side
  with a lit facing strip), a liner ring with a top-lit gradient, then a throat gradient that is **offset
  away from the table** (dark crescent on the far side, visible liner on the near side). Cushions: 2-stop
  gradient darker than the bed along the back, plus a bright nose highlight and a thin dark undercut shadow
  on the bed (2-3 px). Thicken the wood rail ~30% in portrait and let corner caps follow the frame radius.

### 9. Cue shadow is a hard dark slab
- **What:** the shadow sprite is a quarter-res polygon scaled up, 12 units wider than the cue, starting square
  at the tip, at a fixed offset. It reads as a dark rectangle beside the cue, not a soft cast shadow.
- **Where:** `src/render/scene.ts:1104-1123` (bake), `:1155-1160` (draw).
- **Evidence:** `vis-06-cue-shadow.jpg`.
- **Fix:** bake the shadow with a real blur (`g.filter = 'blur(3px)'` on the bake canvas, or two
  downsample/upsample passes), tapered, width = cue width + 2 units, rounded tip. Offset grows from the
  tip (cue nearly touches the cloth: 2 units) to the butt (raised: 10 units), so shear it instead of
  translating it. Alpha 0.35.

### 10. Rail hits and impacts have no visual response; camera is dead
- **What:** cushion contacts (`cu` events) only play a sound. Hard banks, jaw rattles and the break have no
  visual weight except a 0.6 shake on break contacts. The cue-ball contact has no flash.
- **Where:** `src/game/controller.ts:1040-1041`, `:1039`.
- **Fix:** on `cu` with speed > 35% of max: a 120 ms highlight that slides along the cushion nose at the
  contact point (additive, 1.2R long) and a 1-2 px cushion "dent" on the nose highlight. Break: 80 ms
  0.6% zoom punch centred on the rack, plus the shake. Pocket on the 8: 1-frame warm vignette pulse.

### 11. Ball-set identity does not read at card size
- **What:** in the shop, Classic, Recreation Gloss and Pinstripe Lacquer are indistinguishable at 23 px; the
  finish deltas (spec power, env strength) vanish below ~60 px. 16 sets, ~4 visibly different.
- **Where:** `src/render/balls.ts:83-104` (FINISHES), card render `src/features/studio.ts:947`.
- **Evidence:** `vis-10-shop-ballset-cards.jpg`.
- **Fix:** card art should show one large hero ball (>=56 CSS px) at 3/4 turn plus two small ones, on a lit
  cloth vignette rather than a flat felt rectangle. Give each finish a signature at small sizes (rim colour,
  band edge colour, specular tint), not only micro-texture.

### 12. Studio close-up shows a clipped shadow square
- **What:** the preview shadow is 1.6x the ball and offset (+0.12d, +0.17d), but the close-up draws the ball
  at r = 0.44 of the canvas, so the shadow is cut by the canvas edge into a visible darker square.
- **Where:** `src/render/balls.ts:911-915`, `src/features/studio.ts:334`.
- **Evidence:** `vis-02-studio-previews-d3.jpg` (square behind the 1 and the 9).
- **Fix:** shrink the ball to r = 0.36 or pass `shadow:false` and draw a shadow sized to the canvas;
  render studio canvases at full DPR.

### 13. Cloth reads as TV static at DPR 2-3
- **What:** a 96 px random noise tile at one texel per device pixel with up to 18% alpha; with the 1.5x
  compositor upscale on DPR 3 it reads as grain/static, not nap.
- **Where:** `src/render/table.ts:33-53`, `:277-283`.
- **Fix:** halve the noise alpha, low-pass it (3x3 blur) and add a faint directional nap (slight brightness
  gradient along the table's long axis, darker toward the head). Keep the weave tiles.

---

## What is already good (keep)
- Orientation-matrix rolling with spin about z (`balls.ts:457-471`): correct axis, orthonormalised. Keep the
  approach; only fix the number-frame (item 2).
- Analytic per-pixel AA on the silhouette (4x4 coverage) and on band/disc edges (`edge[]`): edges are clean,
  no jaggies at DPR 2 or 3 in stills.
- Screen-fixed light with surface detail rolling underneath: the right model for top-down pool.
- Repaint only dirty sprites, idle-frame skip by signature (`scene.ts:397-457`), frozen table as a CSS
  background image (`scene.ts:205-251`): good mobile engineering; aim-idle frames cost ~0.
- Stroke contact is frame-exact with `sfx.strike` (`controller.ts:636-639`); sounds fire from sim events,
  so ball/cushion/pocket audio is in sync.
- Table bake: wood grain, lacquer bands, pearl diamonds, lamp pool. Rails need thickness, not a redo.
- Cue sprite from the shared SVG cue model at 1.5x oversampling: rich, consistent with the Locker.
- Reduced motion and `lite` paths are respected throughout.

---

## Performance notes
Measured in headless Chromium on desktop CPU (scale ~5-8x for a mid-range phone):
- **Ball paint**: 0.08-0.13 ms per sprite at S = 31-47, 0.33 ms at S = 112 (previews). On a phone that is
  ~0.6-1 ms per ball, so the 2.2 ms budget (`balls.ts:228`, min 4 per frame at `:500`) repaints only ~3-4
  moving balls per frame on the break. Measured on desktop: one frame painted 4 of 13 dirty balls. Result
  on phones: **rolling numbers/stripes update at 1/3-1/4 rate after the break (visible stepping)**.
  Fix: split the paint into a cached screen-fixed lighting overlay (one per size/set, drawn with
  `drawImage` + `globalCompositeOperation`) and a much cheaper albedo pass (stripe/disc/numeral only), or
  move ball shading to a single WebGL canvas (16 quads, one fragment shader) which removes the budget
  entirely. Also prioritise by screen speed, not round-robin.
- **putImageData per sprite per frame**: 16 uploads per frame on the break. With WebGL or a shared atlas
  canvas this becomes one upload.
- **Frame timings (desktop)**: rolling median 0.2-0.4 ms, p95 0.5-2.4 ms, max 4-7.5 ms (contact frame).
- **Contact frame does extra work**: `cloneBalls` x2, `beginShot`, and `saveLive()` -> `persist()` which
  `JSON.stringify`s the whole save, re-reads and `JSON.parse`s the previous save for the backup and writes
  localStorage twice, all on the strike frame (`controller.ts:653-655`, `save.ts:631-641`). Cheap on a fresh
  save (0.1 ms, 4 KB) but grows with save size; defer to the next idle frame (`queueMicrotask` is not enough,
  use `setTimeout(0)`/`requestIdleCallback`) so the impact frame never hitches.
- **Per-frame allocations in `controller.draw()`** (`controller.ts:1050-1125`): `rackEquipped` spreads the
  equipped object and runs `Object.entries`, a new `look` object, `own` via filter+map, `zones`, the
  DrawState literal; `frameSig` concatenates 9 look strings and hashes them every frame (`scene.ts:425`).
  Each is small; together ~1-2 KB/frame of garbage -> minor GC hitches on low-end Android. Cache `look`
  and its hash per rack-equipped change.
- **Per-draw gradients/strings**: guide makes 4-6 `createLinearGradient`s per redraw while dragging; the
  trail one per frame; sparks build `rgba()` strings per spark per frame; confetti does save/restore per
  piece (90). Pre-bake guide gradient strips into a 1D sprite stretched with `drawImage`.
- Static layers are handled well (table baked once per size/look, frozen to a CSS image). No redraw of static
  layers per frame was found.
