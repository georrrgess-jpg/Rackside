# V17 performance: match start, break and hit, menu switches

Goal from the brief: less lag in a match and when switching menus, most noticeable when breaking and hitting.
This pass measured first, fixed what the profile pointed at, and re-measured. It changes no visuals, layout, save
format, physics constant or `src/core/*` file.

## Result in one paragraph

Match start is much cheaper: the first painted frame of a rematch (same table look) drops from about 400 to 630 ms
to about 90 to 280 ms at 4x CPU throttle, and its longest task from about 330 to 530 ms to about 70 to 130 ms. The
first match of a session improves less (longest task about 400 to 580 ms to about 260 to 430 ms) because the table bake
itself still has to run once. **Break and hit frame times and menu tap-to-frame did not move**: in the headless
build they are not limited by JavaScript, and the targets for them are still not met (see "Still above target").

## Method

- Static production build served by `python3 -m http.server` (vite preview kept dying), Playwright Chromium,
  390x844 at DPR 3, touch, `Emulation.setCPUThrottlingRate` 4.
- Every shot is a real touch pull on the power strip; the first shot of each run is the break; the rack, rival and
  seed are identical in every build. Frame times are rAF deltas, split by phase (aim idle, pull, stroke, contact
  window, first and later second of the roll). Long tasks come from a `PerformanceObserver`.
- A/B runs are interleaved (base, candidate, base, ...), 5 runs of 5 shots per side at 4x, plus 3 runs at 1x.
- CPU numbers (CPU profile, `ThreadTime`) are only read at 1x: under throttling the thread spins, so thread time
  is inflated and meaningless.
- Builds: `base` is V16 (`8c4a2a8`). `mine` is V16 plus only the V17 perf changes in `scene.ts` and `controller.ts`
  (isolates my effect from the other V17 work). `after` is the working tree, with the V17 content and physics.
- Caveat: frame times quantise to 16.7 / 33 / 50 ms, so the slow-frame percentages move by a few points between
  identical runs.

## What the profile showed

1. Headless Chrome composites in software. The per-frame main-thread cost at 4x is mostly `Commit` and
   `Canvas2DResourceProvider::ProduceCanvasResource`, which scale with canvas pixels (a model of dpr squared fits:
   low 163, auto 262, high 456 ms per second of rendering). JavaScript is about 2 to 4 ms per frame at 4x. So
   JS micro-optimisation has little leverage here, and a real GPU phone may behave differently. **Not verified on a
   device.**
2. The first draw of a match was one task of about 500 ms at 4x: the table bake (`bakeTable`), its deferred raster
   inside the first `drawImage` (it lands in `paintBg`), and the `toBlob` freeze of the backdrop, all in one frame.
3. Menu switches: the cost is style, layout and paint of a whole screen, plus a few forced layouts
   (`wirePicker`, the Career `centre` hook, `revealSelectedChip`, `focus`).
4. Idle aim frames still ask the browser for a canvas resource every frame even when `frameSig` skips the draw.

## Fixes kept

| Fix | Where | Saved |
|---|---|---|
| Bake cache: the last two table bakes outlive the match (key is scale plus every baked look field plus venue) | `bakeLayer` in `src/render/scene.ts` | rematch or next rack at the same size and look skips the bake and its raster |
| Frozen backdrop cache: the last PNG blob URL is reused when the same table image is wanted | `paintBg`, `encodeBg` in `scene.ts` | skips the read-back, about 60 ms native and about 240 ms at 4x |
| Staged first draws: draw 1 only sets up (HUD and any intro card paint), draw 2 bakes and paints the backdrop, draw 3 onward is normal; a table held behind the rival intro card finishes these draws while held | `Scene.draw`, `Scene.warm` in `scene.ts`; hold branch in `MatchController.frame` | no single task is the whole first frame |

Match start, 4x, 4 interleaved runs each (first painted frame in ms, then longest task in ms):

| | match 1 (cold) | match 2 (rematch, same look) | match 3 (practice) |
|---|---|---|---|
| base, first painted | 783 / 538 / 771 / 993 | 476 / 628 / 401 / 423 | 435 / 1162 / 390 / 932 |
| mine, first painted | 550 / 403 / 702 / 576 | 101 / 87 / 91 / 280 | 466 / 408 / 459 / 413 |
| base, longest task | 498 / 433 / 584 / 404 | 400 / 530 / 329 / 360 | 284 / 572 / 359 / 483 |
| mine, longest task | 288 / 264 / 431 / 352 | 71 / 71 / 0 / 126 | 366 / 331 / 369 / 342 |

At 1x the longest task at match start went from 97 to 107 ms (base) to 58 to 61 ms (mine).

## Break and hit, 4x, 5 interleaved runs x 5 shots

Share of frames slower than 20 ms, base against mine (V16 plus only my changes):

| Phase | base | mine |
|---|---|---|
| aim idle | 6.4% | 4.4% |
| pull | 30.8% | 25.1% |
| stroke | 29.2% | 22.8% |
| break, contact window | 75.0% | 60.5% |
| break, first second | 53.2% | 42.6% |
| hit, contact window | 25.6% | 21.5% |
| hit, first second | 12.2% | 11.6% |
| hit, after first second | 2.8% | 2.8% |

Those differences are mostly inside run-to-run noise (base against base varied by 2 to 4 points between sets; p95
frame time is 33 ms in both builds for hits and 50 ms for the break contact window in both). Treat this as
"no regression, no measurable win". At 1x every phase is at 16.7 ms p95 with no slow frames in both builds.

### The full V17 tree against base

`after` (all V17 work) against `mine` in 5 interleaved runs: the same within noise, except one signal. The pull
phase had 37 tasks over 50 ms in `after` against 6 in `mine` in that set (13 against 6 in an earlier set against
base), always 53 to 63 ms at 4x. I did not find the cause. A 1x CPU profile of one break showed `frame` at about
17 ms in `after` and about 7 ms in `mine`, which is consistent with the new physics below but is one profile, not a
proof.

## Core hot spot for the lead (not changed)

A Node microbenchmark of 120 seeded opening breaks, V16 `src/core/physics.ts` against the V17 one:

| | V16 | V17 |
|---|---|---|
| steps per break | 414 | 416 |
| median step | 5.4 us | 6.6 to 8.6 us |
| p99 step | 40 to 45 us | 85 to 105 us |
| p99.9 step | 200 to 220 us | 400 to 490 us |
| whole break | 3.2 to 3.3 ms | 4.9 to 6.0 ms |

The new `advance()` (rounds of exact collisions with per-pair scratch arrays sized n*n) is about 1.5 to 1.8 times
slower per step. That is under a millisecond per frame even at 4x, so it is not the cause of the slow frames
above, but it is the only per-frame cost that grew in V17. The worst single step seen was about 2.7 ms (one run
showed 33 ms, which I put down to GC or a JIT pause). I did not change it (core is off limits for this pass and it
must stay deterministic).

## Tried and removed (no gain, or worse)

- A region canvas (draw only the dirty table region while aiming): worse 4x frame metrics, reverted fully.
- Deferred nav refocus after the screen swap: no gain.
- `content-visibility: auto` on tab content: revisit tap-to-frame 153 ms against 156 ms, longest task 103 against
  106 ms; first visit was worse. No CSS change made.
- `desynchronized` canvas context: no gain.

## Still above target

Targets: break and hit p95 at or under 20 ms at 4x with under 5% slow frames; no task over 50 ms during a shot;
menu tap-to-first-frame at or under 100 ms with the longest task at or under 50 ms.

- Break and hit p95 at 4x is 33 to 50 ms (the compositor misses a vsync) and the slow-frame share is 20 to 60% in the
  pull, stroke and contact windows. Not met. At 1x it is met everywhere.
- Tasks over 50 ms during a shot at 4x still occur (up to about 190 ms in the first second of the break roll and about 350 ms in the
  first second of a hit, over runs of 5 shots). Not met.
- Menu switch: revisit tap-to-first-frame is about 150 to 170 ms and the longest task about 100 to 125 ms at 4x. Not
  met, and nothing I tried moved it.
- First match of a session still has a longest task of about 260 to 430 ms at 4x, from the table bake itself.

Ideas not tried, in order of expected value:

1. Stop the rAF loop while the aim is idle and nothing animates (idle frames cost about 4 ms native each in the
   browser's canvas resource production even when the draw is skipped).
2. Pre-warm the table bake in idle time on the home screen, using a persisted scale, so the first match also hits
   the cache. Or slice `bakeTable` across tasks (it is in `src/render/table.ts`, which another agent edits).
3. Defer the music `loadTrack` (about 90 ms at 4x) past the first frame.
4. Lower the canvas pixel budget in the pull and roll windows only when frames are actually dropping (the existing
   `governQuality` already steps the cap down between shots after 45 roll samples).

## Cost

Net change to the built JS: +671 bytes (`index-*.js` 1,168,008 to 1,168,679). Source: about 2.2 KB in `scene.ts`
and `controller.ts`. No tests were added: the changes are caching and scheduling inside canvas code with no pure
logic to unit-test. `npx tsc --noEmit` is clean and `npx vitest run` passes (50 files, 897 tests).
No markup or CSS changed, so the layout sweep was not needed.
