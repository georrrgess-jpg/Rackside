# Rackside V10: "Pro Finish", update report

V10 is a quality update across the whole game. It started with three audits (`docs/update-v10/audit-visual.md`, `audit-ui.md`, `audit-content.md`), which ranked what fell short of professional standards. Each finding then went to a workstream (`docs/V10_RUNBOOK.md`). All checks ran in Chromium with device emulation; **no physical phone was used.**

## Release notes

### Balls (rebuilt)
- **Correct stripes.** Each stripe ball has a coloured band with two number discs on it and white caps at the poles. Before, the number sat on the white cap and was pushed to the edge of the ball. At rest, every ball shows its number facing you.
- **Numbers printed on the sphere.** They roll and foreshorten with the ball instead of sliding and snapping upright. Discs are real-ball size, the type is clean, and they stay sharp on DPR 3 screens.
- **Premium material:**
  - a soft key light and a crisp softbox reflection;
  - true white highlights, where whites used to clip to grey;
  - a clear-coat rim light in place of the dark sticker outline, and felt-coloured bounce;
  - soft contact shadows, and occlusion where balls touch.
- **Sharp at every size.** Auto quality draws the match at up to 2× (see the aim fix below); the High setting uses the device's full resolution, up to 3×.
- **Every moving ball repaints every frame**, so rolling no longer steps. Lighting is baked once; each frame only paints the rotating colour layer, with no allocations.
- **Pots.** The ball slides under the far lip of the pocket and drops, with a slight jaw rattle. This replaces the shrinking sticker with a teal ring.
- **Contacts.** A brief flash at the touch point replaces the crosshair sparks. The cue-ball paint smear is gone, and fast balls get a faint motion streak.
- **Ball sets.** All 32 sets read as distinct, with new finishes, numeral styles, cue-ball markings and spot colours. Shop and Studio swatches use the same renderer.

### Hitting animation
- **Stroke.** An eased backswing (220–320 ms) and a short hold, then a forward stroke that accelerates into the ball. An overshooting follow-through ends with a settle.
- **Pull strip.** Releasing it no longer jerks the cue back.
- **Rivals** take a practice stroke first. Tap to skip it; the Quick pace setting skips it too.
- **Impact.** A tip flash and a chalk puff in your equipped chalk's colour, plus a small camera kick on hard breaks (off with reduced motion).
- **Cue shadow.** Soft and tapered, growing away from the tip.
- **Rail hits** send a light ripple along the cushion.
- **Physics, timing and sound sync are unchanged.**

### Table
- **Pockets** have angled jaw facings, a lit leather liner and a throat that is darkest on the far side.
- **Cushions** have a lit crest, a bright nose line and an undercut shadow.
- **Rails** are 24% wider.
- **Cloth** has a finer, calmer texture with a gentle nap and edge falloff.
- **Fix.** Two cushion shadows had never drawn in V9 (a zero-length gradient); they now do.

### Interface
- **One button system:** three sizes (44/52/60 px), all pills, with primary, secondary and ghost variants and a real pressed state. There is at most one gold button per screen; Workshop had 7 and Career 6. Taps targets under 44 px went from 30 to 2, and those two have 44 px hit areas.
- **Shared header** on every screen, with a fixed rule for the right-hand slot.
- **Home rebuilt** in a fixed order: Up next (always a Play button), a compact Today strip, a mode grid, then Progress. A returning player reaches a rack in 2 taps after the title, and Home is 32% shorter.
- **Club is now a Locker** of what you own, by slot, with equip, saved looks and Preview and compare. **The Pro Shop is the only place to buy.** Studio drops its dropdowns and buying walls.
- **Long lists fold.** Academy shows open drills plus the next unlock (6239 → 2840 px). Nights, the Locker and Studio fold too, and Career's new-venue arrivals are a one-at-a-time pager.
- **Match HUD:**
  - the coach tip docks at the top instead of covering the table;
  - the toggle reads "Guide: Full";
  - Safety and Bank announce on/off to screen readers;
  - power is labelled once;
  - long names shrink before they truncate.
- **Settings** use switches and consistent segment order.
- **Results** copy is fixed for conceded racks.
- **Desktop** has a two-column layout.
- **CSS:** four `:root` blocks are merged into one token set, 51 dead selectors are removed, and shared components live in `src/ui/components.css`.

### Content
| | V9 | V10 |
| --- | ---: | ---: |
| Levels | 17 | **30**, then Club Mastery stars every 1,000 XP |
| Venues | 22 | **28** |
| Rivals | 61 | **79** |
| Cues | 112 | **149** (every look unique) |
| Ball sets | 17 | **32** |
| Cloths | 25 | **37** |
| Table trims | 23 | **30** |
| Chalk / ferrules (now real equippable slots) | 1 / 1 | **9 / 5** |
| Card frames | 2 | **8** |
| Drills | 48 | **60** |
| Tours | 4 | **7** |
| Story chapters | 10 | **11** ("Encore") |

- **New venues:** Lantern Library, Rinkside Lounge, Clocktower Loft, Starlight Observatory, Lighthouse Keep and The Grand Arena. Each has three rivals with distinct play styles, a cup, drills and shop stock.
- **Level rewards:** every level from 18 to 30 pays 200 coins, and some also give a frame, chalk, emblem, ferrule, trim or the level-30 cue. They appear on a new level-up sheet after the rack. Past 30, each Club Mastery star pays 100 coins.
- **Saves:** a V9 save is paid its owed level rewards on its first rack.
- **New cue design options:** carbon and stained shafts, 4- and 6-point splices, joints, sleeves, new grips and woods. Older cues whose names promised a material now use it.
- **New art (Higgsfield):** 6 venue scenes, 18 rival portraits, and 18 story expressions. All are original and logged in `src/assets/art/ASSETS.md`; they used 63 credits.

## Verification

- `npx tsc --noEmit`: clean. `npx vitest run`: **27 files, 480 tests** (V9: 411). New suites are `progression10` and `drills10`; every new drill has a solver witness.
- **End to end (390×844, DPR 2):** played full racks against Wren at Lantern Library, in both the hosted build and the offline single-file build. They reached Results, crossed three levels and showed the reward sheet, with 0 page errors.
- **Cloud save:** the two-device check passed (adopt, push and newer-wins).
- **Frame timing:** 4× CPU throttle, 390×844 DPR 2, V9 and V10 run alternately, 2 rounds × 2 runs.

| Scenario | V9 p95 | V10 p95 | V9 frames > 20 ms | V10 frames > 20 ms |
| --- | --- | --- | --- | --- |
| Aiming | 16.7–16.8 ms | 16.8 ms | 0% | 1.1–1.4% |
| Break and roll | 16.8 ms | 16.8 ms | 1.5–3.6% | 2.5–4.5% |
| Career scroll | 33.3–33.4 ms | 33.3–33.4 ms | 15–16% | 10–16% |
| Club browsing | 16.8 ms | 16.8 ms | 1.8–2.5% | 1.9–4.1% |

V10 is level with V9 even though every moving ball now repaints every frame (V9 repainted about 4). The extra aiming frames come from the cue's idle breathing. Screen changes got faster: Club repeat visits went from 136–204 to 46–72 ms, and Nights from 128 to 51 ms.

- **Layout sweep:** 378 states (14 screens × 9 sizes × 3 saves, including the Shop) give **0 findings** on the final build.
- **Single-file build:** `release/rackside-mobile.html` is **15.87 MB**, under the 16 MB limit with little room left. The next update should recompress older art or the title films before adding more images.

## Follow-up: smooth aiming

Dragging the cue from ball to ball stuttered on 3× phones, because the whole match canvas was redrawn at full 3× resolution on every aim move.
- **Auto quality** now draws the match at up to 2×. The **High** setting still uses the full 3×.
- **The cue turns at an even rate.** Drag speed is smoothed over about 60 ms, so precision aiming no longer jumps between fine and fast from one touch event to the next.
- **The HUD is rewritten only when the called pocket changes**, not on every aim move.

Aim drag at 4× CPU throttle on a 390×844 3× screen, old and new builds run alternately:

| | Before | After |
| --- | --- | --- |
| Frame p95 | 33.4–50.0 ms | **16.8 ms** |
| Frames over 20 ms | 20–24% | **about 2%** |

I also tried keeping the balls at 3× and moving the cue and guide to their own lighter layer. The extra layer cost more than it saved, so it was not kept. Tests pass (480), and a full played rack reached Results with 0 errors.

### Follow-up: table cut off at the bottom
The table was sized once from the space available when the match opened. If that space changed afterwards without a window resize (a wrapped status line, browser toolbars sliding in or out), the bottom pockets slid under the controls. The match now re-fits the table whenever its space changes. In a test that shrank the space after load, the old build overlapped the controls by 11 px and the new one stays clear.

### Follow-up: hold to speed up
- **Lasts the whole rival turn.** Hold the button once and it stays on through every shot of the rival's turn: thinking, aim, practice stroke, roll and pause, and into the next shot if they keep the table. It lets go when you lift your finger or when your own aim begins. Space or Enter works the same way.
- **Reliable hold.** The button captures the finger, so sliding off it no longer drops the speed-up. A hidden button releases cleanly, and long-press menus are blocked.
- **New animation.** While held: long amber and cyan streaks rush along both table edges (along the table's length in landscape), the rim glows and breathes, and a soft light bar sweeps the felt. The button swells and glows, a shine runs across it, its chevrons run, and it shows "Fast forward 3×". There is a small buzz on phones that support it. It uses transforms only and is still under Reduced Motion.

## Evidence

`docs/update-v10/screenshots/`:
- **Balls:** `balls-compare-rack-d3.jpg`, `balls-compare-closeup-d3.jpg`, `balls-compare-drop-d3.jpg`, plus before/after for each state.
- **Stroke:** `cue-before|after-break|soft|ai.jpg` filmstrips, and `cue-table-*.jpg` pocket and cushion close-ups.
- **Interface:** `interface-home|club|studio|settings|academy|shop|career|hud|desktop|levelup|taps-to-play.jpg`.
- **Content:** `content-*.jpg`.

## Known limits

- Emulation only; real phone GPUs have not been measured.
- **Rival shots** now start about 0.8 s later because of the practice stroke. The Quick pace setting or a tap skips it.
- **Interface items not done:** a left navigation rail on desktop, Versus as a sheet, power percentage shown in the handle, a larger spin control, and the full split of the CSS into separate files.
- **On a 320–390 px scoreboard**, a very long player name still ends in an ellipsis after shrinking.
- **Live saves** are still written on the strike frame. Deferring the write would save mid-roll positions.

## Follow-up: Shop redesign and lag fixes

**Shop.** Rarity tiers (common/rare/epic/legendary by price) with a per-item accent colour, lit art stage (spotlight, rays, floor glow, sparkles, glint), per-slot icon treatments, a sticky icon tab bar, a spotlight hero card, and a "can afford" filter. Layout sweep: 54 states, 0 findings.

**Lag (measured at 4x CPU throttle, 390x844, emulation only).**
- Foul messages wrapped to two lines and resized the table, forcing a full table re-bake. The portrait status line is now fixed height. Worst shot-time frames dropped from 200-300 ms to about 33-67 ms.
- Trim previews, ball-set swatches and the cue prewarm no longer run inside the tab-switch render. First visit: Club 331-409 -> 140-210 ms, Shop 797-862 -> 441-578 ms.
- Cached strip length and reduced-motion query; one JSON serialisation per save.

Not tested on a real phone or at the 3x High setting.

## Follow-up: smoothness pass

Measured at 4x CPU throttle, 390x844, DPR 2 (emulation only).
- Hidden speed-up effects no longer run: their six looping animations ticked every frame for the whole match.
- Small table resizes (a phone toolbar sliding, a status line) reuse the current table art scaled and
  re-render it sharply after a second of stillness; the background image freeze waits for the size to settle.
  Resize freezes: 267-350 ms -> 100-167 ms (the rest is the browser's own page relayout).
- A same-size layout no longer re-renders the table (removed a ~190 ms stall near the start of a match).
- Rival thinking yields after every simulated shot within a 4 ms slice: its 20-38 ms frames are gone.
- Auto graphics steps the render resolution down (2x -> 1.75x -> 1.5x) between shots when a shot renders
  below ~50 fps, for phones whose GPU cannot keep up at 2x.
- Shot run: worst frame 150-250 ms -> 33-50 ms; frames over 33 ms 7-17 -> 2-3; p99 16.8 ms.

## Follow-up: Home, Ranked and venue unlock update

- **Home:** a new Play hero, a single player strip, Compete and Improve mode groups, and bespoke multi-colour mode icons on lit plates with calm transform/opacity-only animation. Locked tiles say how they open. Break Lab now has a Home tile.
- **Ranked:** five ranks (Chalk, Hustler, Shark, Phantom, Legend) with three divisions each below Legend; procedural emblems. Dynamic step size (starts large, settles, streak momentum). Placement is hidden (no rating, odds or deltas) and revealed in a rank-reveal sheet after rack five. Old saves migrate and no reward is paid twice. New Ranked layout with a sticky Play button. See docs/RANKED_CALIBRATION.md.
- **Venues:** a cinematic unlock sequence (doors, lock break, art push-in, name reveal, sparkles) that is skippable, shown once, and settles into a venue card. A snap-scrolling venue picker in Career with rival and cup progress and a teased next venue.
- Tests: 521 pass (41 ranked, 9 unlock). Emulation only; no real-phone check.
