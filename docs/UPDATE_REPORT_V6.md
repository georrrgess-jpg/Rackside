# Rackside V6: premium visual update

Branch `claude/magical-dirac-de545t`. Screenshots in `docs/update-v6/screenshots/`.

## How it was run

1. **Review.** An independent read-only review agent played every screen at 390×844, 390×664 and 844×390, plus the first-run flow. It reported 40 findings (10 P1, 24 P2, 6 P3) on polish, clarity and anything that looked placeholder.
2. **Parallel work.** Three workstreams ran at once on non-overlapping files:
   - table, balls, cue and aim guide (`src/render/*`, `src/ui/cue.ts`);
   - start-up sequence and menus (`src/ui/*`, `src/styles.css`, `src/app.ts`);
   - in-match HUD and integration (`src/game/controller.ts`, `src/match.css`).
3. **Fix pass.** A second menus pass and the fix lists below worked through the review findings.

## Start-up sequence

`src/ui/title.ts`, `src/ui/title.css`. It plays on every launch and lasts about 3 s; any tap skips it.
- **Intro:** a dark room, then a pendant lamp flickers on with a light cone and drifting dust. A table rises in and the cue breaks the rack with a flash and sparks.
- **Title card:** a glossy 8-ball spins in and the gold RACKSIDE wordmark assembles letter by letter over "Pool, after dark". A glowing PLAY button sits under a personal line ("Welcome back, Ace · Level 6", or a hint for new players).
- **Idle and audio:** there is idle motion. The Play tap unlocks audio, so the menu theme starts as the title dissolves into Home.
- **Layouts:** portrait and landscape each have their own layout. Reduced motion shows the finished card at once.

## Table, balls, cues

- **Table** (baked once per size and look):
  - Lacquered rails with grain and a gloss band.
  - Leather pocket liners with deep throats and metal collars.
  - Cushions shaded from rail to nose.
  - A lamp light pool on the cloth, with a fine nap texture.
  - Mother-of-pearl diamonds.
  - Table Trim and felt colours still apply.
- **Balls:**
  - Numbers stay upright on screen, so 6, 9 and 10 read correctly.
  - Sharper numerals and ringed number discs.
  - A clear-coat window reflection.
  - Clearer colours: the maroon 7 and 15 are separated from the red 3 and 11.
  - A slimmer stripe band, and a soft single-line motion trail instead of ring "scribbles".
- **Cues:** one shared model (`src/render/cuemodel.ts`) used by the Cue Locker (SVG) and the match (cached image), so the cue you buy is the cue you play.
  - Parts: leather tip with chalk, ferrule, maple shaft with grain, joint collar, forearm with the cue's own inlay (11 patterns), linen wrap, rings, butt cap and bumper.

## Aim guide and the green pocket

- **Visibility:**
  - Guide lines are drawn in screen pixels with dark halos, so they read on every cloth: a 2.5 px cream aim line, a 2.6 px object-ball line and a 2 px cue-ball path.
  - The ghost ball is a teal ring.
  - The stray tangent line that showed on full-ball hits and the break is gone.
- **Green pocket:**
  - The decision now comes from the real simulator. It lights a pocket only if the object ball drops there, with no scratch, at soft and hard power and with one fine-aim tap either side.
  - On 2,500 random mid-game strokes it was correct 100% of the time when lit (the old geometric rule was 92–97%). It lights on about a quarter of pots, so it is a reliable hint rather than an aimbot.
  - Any aim change turns it off until the new check finishes, about 0.1 s.
  - It looks like a soft lit rim, not a neon ring.

## In-match HUD

- **Layout:**
  - Docked top and bottom panels and a backing panel behind power and spin, so the cue passes under clean surfaces.
  - A 10 px gutter keeps the table off the screen edge.
- **Scoreboard:**
  - Glass pills with an amber turn ring. The ring pulses with an opacity-only animation, so it costs no repaint.
  - Ball trackers are a 4 + 3 grid that always fits.
- **Controls:**
  - Icon chips for Safety, Bank and Guide (Full, Short or Pro).
  - A labelled fine-aim wheel.
  - At least 40–44 px targets.
- **Status messages:**
  - Pocket calls use names as seen on screen ("top-right corner"); "Called pocket 0" is gone.
  - One style for every status message.
  - The speed-up pill uses an icon and sits at the table's lower edge.
  - Velvet's tips sit above the controls, not over the scoreboard.
- **Rack end:** a solid gold "Rack won" banner with confetti. The turn badge, status line and speed-up pill hide.
- **Drills and tutorial:**
  - Drills show their name once, not three times.
  - The tutorial waits for the winning ball to settle before its wrap-up.
- **Pause menu:** controls side is a Left/Right switch, matching Settings.

## Menus

- **Motion:**
  - Directional transitions: tabs slide sideways and screens you open push in from the right; going back slides the other way.
  - Results rises in.
  - Sheets spring up over a fading backdrop.
  - Content changes inside a screen cross-fade.
  - Press scaling on chips, tabs, icon buttons and the nav.
- **Results:** a docked primary action that is always on screen, with Career and Home buttons, "Victory" / "Good game" headlines, a level strip ("140 XP to level 7") and a short "This rack" list.
- **Navigation:** bottom-nav scrims and padding, so content never shows under the bar. The active tab is an outline, not a gold slab.
- **Career:**
  - The Play button no longer stacks on a gold tab.
  - A progress ring reads "0 of 6" (no check at zero).
  - The selected venue chip scrolls into view.
- **Club:**
  - Goals show real art and Buy / Equip actions once you can afford them.
  - Each technique track has its own medal icon.
  - Decor trims show full mini tables and the preview follows your selection.
- **Now Playing:** play/pause per track with a mood line; technical details sit behind an info button.
- **Club Nights and Academy:**
  - Tidier Club Nights copy, with tier cards and shot-count chips.
  - "Up next" highlights replace duplicated first items.
  - Drill badges are mini pool balls.
- **Home and Settings:**
  - A real gear icon.
  - A consistent currency row.
  - A flame streak icon with a 0-day hint.
- **Focus rings:** programmatic focus no longer paints a selection ring (keyboard focus still does).
- **Landscape:** menus now work in landscape, replacing the old "turn your phone" placeholder.
- **Art:** Velvet's cut-out art is re-cut with a clean edge.

## Measurements

| Check | Result |
| --- | --- |
| Normal CPU, headless Chromium, 390×844 at DPR 2 | Every scenario 16.7 ms median / 16.8 ms p95 |
| 4× CPU throttle, head-to-head with the V5 build | Both 16.7 ms median, both reaching 33 ms p95 in some runs. The new visuals cost nothing measurable. Throttled runs in this container are noisier than in earlier sessions. |
| Tests | 162 passing |
| Fresh first-run flow (title → welcome → tutorial → first rack → Daily Table) | Passes with no page errors |
| Overflow sweep: 320×568 to 844×390, 150%/200% text | Clean; the only flag is the intentionally cropped cue art |

## Known gaps

- Everything was verified in headless Chromium only; it has not been tried on a physical phone.
- Landscape Career is tight: the fixed Play button and nav take about 150 px of 390 px.
- Trophy medals at zero progress are line icons, deliberately quiet.
