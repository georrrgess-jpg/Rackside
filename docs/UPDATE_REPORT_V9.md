# Rackside V9: "Last Call", update report

V9 is a polish and story update on top of V8. It brings a Liquid Glass bottom bar, a calmer soundtrack, a new cinematic title intro, a ten-chapter storyline, a clearer Home and menu flow, a simpler aim guide, and fixes for the visual bugs that were reported.

All checks ran in Chromium (Playwright) with device emulation. **No physical phone was used, no WebKit/Safari browser was available, and the soundtrack was checked by measurement only, not by ear.**

## Release notes

- **Liquid Glass bottom bar.** The amber marker that overlapped the Play label is gone. A glass lens now slides between tabs on a spring. You can press and drag along the bar to choose a tab, and the bar shrinks slightly as you scroll down. Header buttons and the sticky Play button also get the glass treatment. Reduced motion and reduced transparency are both respected.
- **Calmer soundtrack.** Every music track was rebuilt slower (66–80 BPM) and about 3 dB quieter overall. Harsh upper-mid frequencies are cut by 5–10 dB and the transitions between tracks are longer. The win, loss, unlock and cup stingers are softer too.
- **Cinematic title intro (about 7.5 s).**
  - A rainy street at night pushes in through a lit window.
  - A brass lamp flickers on over the table and a real physics break plays out, using the game's own balls.
  - The RACKSIDE wordmark rises in, then Play appears.
  - Tap to skip. Reduced motion shows only the finished title screen. It uses new art in the game's style, with separate portrait and wide versions.
- **Storyline "Last Call".** Ten chapters run from the corner bar to the Gilded Hotel, following Velvet's past, gold cards and a rival called Esme. Short scenes play between racks. A Journal lets you replay scenes and see the next objective, and Home shows a story card.
- **Clearer Home.** One "Up next" card holds the only main button, and it always matches the story's next step. A rival objective starts the rack in one tap. Other modes are grouped under "More ways to play", "Learn and practise", "Today" and "Your progress".
- **Guidance everywhere.** Career, Club, Academy and Club Nights each have a one-line hint. Locked items say how to unlock them, and Club tabs have consistent names.
- **Aim guide.**
  - The green pocket highlight is gone.
  - The line from the object ball is a steadier cream line with a softer fade.
  - Once you are solids or stripes, nothing is drawn when you aim at the other group's balls.
- **Fixes:**
  - Bottom-bar overlap.
  - The stretched Collection Studio card on the Club screen, plus the clipped Club tabs.
  - Club Nights rows did nothing when tapped.
  - Settings' Back button always went Home; it now returns to the screen you came from.
  - Studio's table preview covered the screen in landscape.
  - Long screen titles wrapped onto two lines; they now shrink to fit.
  - The Ranked line on Home was cut off at 320 px.
  - The audio loop marker search was off.

## Workstreams

| Area | Main files | Details |
| --- | --- | --- |
| Glass | `src/ui/glass.ts`, `src/ui/glass.css` | refraction in Chromium only; Safari gets blur, rim and swell |
| Audio | `scripts/audio/*`, `src/assets/audio/*` | `docs/AUDIO_PRODUCTION_NOTES.md` |
| Story | `src/game/story.ts`, `src/features/story.ts` | `docs/V9_STORY.md`, 13 tests |
| Flow | `src/ui/screens.ts`, `src/ui/flow.css`, `src/app.ts` | Home rebuilt around `nextObjective` |
| Title | `src/ui/title.ts`, `src/ui/title.css`, `title_*` art | art logged in `ASSETS.md` |
| Aim guide | `src/game/controller.ts`, `src/render/scene.ts` | lead |

No IDs, prices, gates, rewards or save fields changed (save version 7; story state lives in `ext.story`).

## Layout sweep

The sweep drives every menu screen at nine sizes for three save fixtures.

| Build | States | Findings |
| --- | --- | --- |
| V8 final (as reported) | 324 | 0, but see the note below |
| V9 final | 351 (14 screens, including the Journal) | **0**, no page errors |

**Correction to V8:** the V8 sweep only ever tested the fresh save. It wrote the fixture to storage and reloaded, and the app's save-on-unload overwrote the fixture. V9 sets the fixture in memory after the title screen, so mid and veteran saves are now really covered. That is how the Studio landscape overlap was found.

Report: `docs/update-v9/sweep/report.md`.

## Performance

Frame interval at 4× CPU throttle, 390×844 at DPR 2. V8 and V9 builds were run alternately, two rounds of two runs each (`docs/update-v9/perf-ab.jsonl`).

| Scenario | V8 p95 | V9 p95 | V8 frames > 20 ms | V9 frames > 20 ms |
| --- | --- | --- | --- | --- |
| Aiming | 16.7 ms | 16.8 ms | 0% | 0% |
| Break and roll | 16.8 ms | 16.7–16.8 ms | 0.8–1.2% | 0.6–1.5% |
| Career scroll | 16.8–33.3 ms | 16.7–33.3 ms | 0–8.6% | 1.1–11.3% |
| Club browsing | 16.8 ms | 16.8 ms | 2.1–3.2% | 2.4–3.2% |

- **Bug caught here:** the first V9 run showed Career scrolling at 33 ms p95, with 45% of frames slow. Career had a full-screen sheet open, and the new glass blur on sheets was stacked on the blur behind them. The sheet blur was removed; the sheet is about 90% opaque and looks the same.
- The final round was noisy on both builds, with V8's Career p95 also at 33.3 ms in one round. Across runs, the two builds are level.
- **Title intro:** 16.8 ms p95 at 390×844 and 844×390 (Title workstream, three runs each).

## Builds

- `npx tsc --noEmit`: clean.
- `npx vitest run`: 23 files, 397 tests passing.
- `npm run build` and `npm run build:artifact`: both succeed.
- **Single-file build** (`release/rackside-mobile.html`, 12.1 MB): offline, it makes no network requests and shows no errors. It is interactive in about 0.5 s, plays the new intro, and the glass bar and menus work.

## Screenshots

In `docs/update-v9/screenshots/`:

- `title-*`: the intro sequence and title screens at five sizes, plus reduced motion.
- `glass-*`: the bar on Home, Club and Career, mid-slide, three other sizes, and reduced transparency.
- `flow-before-*` and `flow-after-*`: Home, Career, Nights and Club before and after.
- `lead-*`: the final integrated Home, Club, Career, Journal and table at 390×844.

## Known limits

- Testing is emulation only. Safari/WebKit was not available, so the glass bar on iPhone has not been seen. It is built to fall back to blur without refraction there.
- The soundtrack was measured (loudness, presence band, tempo) but not listened to. Check it on headphones and a phone speaker.
- **Title intro:** the table in the art is not a perfect rectangle, so ball placement is approximate. In portrait the cue is short on screen during the strike. On desktop the title column is fairly small.
- **Glass:** the highlight does not follow tilt or the pointer, and the bar tint does not adapt to what is behind it.
- **Still inconsistent:** Ranked, Tours, Break Lab and Versus have no bottom bar, unlike Academy and Nights. Ranked hides its rules behind a header icon.
- **Studio class names:** Story and Studio share the class `.st-stage`. The Studio side is protected in `flow.css`; the cleaner fix is to scope Story's rule to `.st-scene`.

## V9.1: smoothness pass (after phone feedback)

The intro was reported laggy on a real phone, although emulation had measured it at 60 fps. Emulated Chromium does not reproduce a phone GPU compositing many full-screen layers (rain, ripples, light layers with blend modes, a moving table canvas). The fixes remove that work rather than tune it.

- **The intro is now a video on phones.** `scripts/record-title.mjs` renders the same sequence frame by frame on a paused clock and encodes H.264 at 60 fps: 780×1688 portrait and 1478×682 landscape, about 1 MB each (`src/assets/film/`). The text and Play button stay live over it, and the video holds on its last frame for the title card.
  - **Desktop and tablets:** screens far from the video's shape still use the live renderer.
  - **Fallback:** if a phone refuses to autoplay (for example in Low Power Mode) or the video fails, the title card is drawn instead within 3 s.
  - **Skip:** jumps to the video's last frame.
- **Images in the single-file build** were inlined as base64 text in every screen's HTML. Career, Club and Club Nights carried 1.2–1.6 MB of markup per visit. Each image is now converted once to a short blob link.
- **Cue artwork in Club** was 112 inline SVG drawings (1.5 MB of markup). Each cue is now an image, pre-drawn as a bitmap in idle time after Play, and never during a match or the intro.
- **Table-trim and Workshop previews** use blob links too.
- **Glass bar:** SVG edge refraction is now desktop-only, since it is not GPU-accelerated on phones. On phones the small header buttons no longer blur what is behind them.
- **Looping animations:**
  - The primary-button sheen moved from animating `left` (layout and paint every frame on every primary button) to `transform`.
  - The Now Playing equaliser moved from `height` to `scaleY`.
  - The title wordmark's large blurred drop-shadow is smaller.
- **Earlier in V9:** removed the stacked sheet blur that had doubled Career's frame cost.

Screen change time at 4× CPU throttle, single-file build (first visit / repeat visit):

| Screen | Before | After |
| --- | --- | --- |
| Club | 856 / 740 ms | 229 / 104 ms |
| Career | 341 / 106 ms | 272 / 67 ms |
| Club Nights | 428 ms | 101 ms |

Frame timing (`docs/update-v9/perf-ab-v9.1.jsonl`) stays level with V8 for aiming, the break, Career and Club, and Club scrolling has fewer slow frames than V8. Still emulation only: the real check is the phone that showed the lag.

## V9.2: Pro Shop

Buying used to happen inside Club's Cue Locker and Decor tabs, mixed in with earned rewards, and a bought item still had to be equipped in a second step. V9.2 adds a dedicated shop and makes buying one tap.

- **Pro Shop screen** (`src/features/shop.ts`, `shop.css`).
  - **Your coins** card at the top, with an Earn button that starts a rack.
  - **Section tabs:** Featured, Cues, Ball sets, Cloth, Table trim and Extras. Each tab shows how many items you can afford.
  - **Featured:** "Ready to buy" (what you can afford, mixing cues, balls, cloth and trim), "Saving up" (closest first), "New at" your newest venue, and "Coming with" the next venue.
  - **Each section:** For sale, Yours and Opens later. A card links to Club for items that are earned rather than bought.
  - **Every card shows its price.** Gold price tags mark what you can afford, and locked items name their venue.
- **Product sheet.** Tapping an item shows it on a still of your own table, with the price and your coins before and after, and a single **Buy & equip** button. After buying, the sheet confirms "Bought and equipped" and offers Play a rack or Keep shopping.
  - If you are short, it shows a savings bar, "Need N more coins" and a Play button.
  - Locked items show the XP they unlock at.
  - Cues, balls, cloth and trim can be compared in Collection Studio.
- **Ways in:**
  - A fourth **Shop** tab in the bottom bar. It shows a dot when something new becomes affordable; the dot is cleared by visiting the shop and stored in `ext.shop-seen`.
  - The coin counter on Home, Career and Club is now a button with a bag icon.
  - A Pro Shop card at the top of Club.
  - A Shop link on Results when you can afford something.
- **One-tap buying everywhere.** Club's Buy button and Studio's confirm now buy and equip together.

No prices, items or save fields changed, apart from the optional `ext.shop-seen` list.

Checks:

- `npx tsc --noEmit` is clean.
- `npx vitest run`: 25 files, 411 tests, including 9 new Shop tests.
- The buy flow was driven at 390×844, 320×568 and 844×390 for a rich save and an early save. No page errors and no horizontal overflow.
- **Layout sweep** (now including `shop`): 378 states. The only 3 findings were on the Shop, where cards scrolling up under its pinned section tabs were reported as hidden. The sweep's end-of-scroll check now counts only bars at the bottom of the screen. A rerun of Shop, Club, Home and Studio (108 states) found **0** issues.
