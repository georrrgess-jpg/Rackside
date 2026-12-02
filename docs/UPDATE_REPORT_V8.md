# Rackside V8: World Tour, update report

V8 adds a second city layer on top of V7: eight illustrated venues with 24 new rivals, a full collection pass (cues, ball sets, felts, trims), four District Tours, Collection Studio, Rival Files, Break Lab, Local Versus, premium ball and cue rendering, Table Clarity, and a readability and layout audit backed by an automated sweep.

All checks in this report ran in Chromium (Playwright) with device emulation. **No physical phone or tablet was used.** Touch, pixel density and CPU speed were emulated; real-device feel (thermal throttling, Safari quirks, notch insets on hardware) is not covered.

## Release notes

- **World Tour:** eight new rooms open as you level, from Maple Rec at 80 XP to The Gilded Hotel at 5050 XP, each with three new rivals, a cup and two Academy drills.
- **District Tours:** four three-stop evenings. Score up to 3 points per stop, beat your best on replays, and earn a Tour cue and patches.
- **Collection Studio:** search everything you own or can earn, preview any cue, ball set, felt or trim on a real table before buying, inspect a cue up close, and save three named loadouts.
- **Rival Files:** how each rival plays, how to counter them, their reward and your record against them.
- **Break Lab:** six break setups with an honest read-out: legal or not, pots, spread and a tip.
- **Local Versus:** pass the phone and play a friend, single rack or best of 3 or 5.
- **New look on the table:** 16 ball sets with their own finishes, felt weaves, cue woods and grips, a follow-through after every stroke, and Table Clarity in Settings for crisper balls and a bolder guide.
- **Fixes:** the bottom nav stays put on desktop, the Club count fits on small phones, Results buttons no longer cut off, Shot Review shows your ball set, and a rack can never pay out twice.

## What shipped

| Area | Delivered |
| --- | --- |
| Venues | 8 illustrated venues (Maple Rec 80 XP → The Gilded Hotel 5050 XP), 22 in total |
| Rivals | 24 original rivals with portraits, profiles and tags, 61 in total |
| Cues | 48 new finishes (shop ×3, rival, cup and Tour per venue), 112 in total |
| Ball sets | 16 sets plus the default Classic set, 15 distinct finishes |
| Felts and trims | 16 felts (5 weaves), 8 venue trims |
| Cups | 8 cups with trophies, 20 in total |
| Academy | 16 drills with verified solutions, 48 in total |
| District Tours | 4 Tours × 3 stops, per-stop bests, patches at 5 and 8 points |
| Collection Studio | search and filters, real-rendered preview, cue inspection, 3 named loadouts |
| Break Lab | 6 presets with a measured read-out and a saved best |
| Local Versus | pass-and-play, best of 1, 3 or 5, handoff card at every turn |
| Rival Files | strength, tendencies, counter tip, reward and head-to-head record |
| Rendering | per-finish ball materials, felt weaves, cue materials and grips, stroke follow-through, Table Clarity |
| Levels | 17 (two new gates at 4550 and 5050 XP) |

Prices, XP gates and reward routes follow the brief exactly and are pinned by `tests/content.test.ts` ("ships the World Tour additions exactly as authored").

## Saves and awards

- Save version 7. New fields: `tours`, `loadouts`, `rivalLog`, `rivalLogSince`, `settings.clarity`, `LiveMatch.tour`, `ResultSummary.tour` and `venuesOpened`. Every field is validated by `repair`, and a V6 save migrates with ownership, equipment and a suspended rack intact (`tests/progression8.test.ts`).
- Every first award is granted from saved facts and only once: rival cues, cup cues and ball sets, all-three-rivals felts, ledger trims, Tour cues and patches. Tests cover repeat settlement, duplicate result ids, export and import, and reload through `repair`.
- New in this update: a rack whose result was already settled can no longer pay again after a later result has replaced it (for example an old rack restored from a backup or a second tab). It now settles as a no-pay replay (`tests/economy.test.ts`).
- Break Lab and Local Versus never touch `s.live`, coins, XP, ratings or records.

## Readability and layout audit

`scripts/layout-sweep.mjs` drives the real build through every menu screen for three save fixtures (fresh, mid, veteran) at nine sizes: 320×568, 390×664, 390×844, 430×932, 568×320, 844×390, 1280×800, and 1280×800 at 150% and 200% zoom. At each scroll position it checks horizontal overflow, clipped text, ellipsis without a full label, text off the viewport edge, tap targets under 28 px, controls without an accessible name, overlapping controls, and controls covered by a bar at the end of the scroll.

| Build | States | Findings |
| --- | --- | --- |
| V7 baseline | 216 (8 screens) | 6: Club collection count off-screen at 320 px; desktop Home content covered by the nav |
| V8 final | 324 (12 screens) | 0, and no page errors |

Fixes made from the sweep:

- **Desktop nav (also in V7):** the wide-screen Home column was centred with a transform, which made the "fixed" bottom nav scroll with the page and cover the last cards. It is now centred with margins.
- **Club at 320 px:** the filter row wraps so the collection count stays on screen.
- **Results footer:** four links (Tour or Ranked, Replay, Career, Home) wrap two by two on phones instead of cutting off Home.

Full reports: `docs/update-v8/sweep/v7-baseline.md` and `docs/update-v8/sweep/v8-final.md`.

## Performance

Frame interval at 4× CPU throttle, 390×844 at DPR 2, two alternating V7/V8 rounds of two runs each, intervals pooled (`docs/update-v8/perf-ab.jsonl`).

| Scenario | V7 p95 | V8 p95 | V7 frames > 20 ms | V8 frames > 20 ms |
| --- | --- | --- | --- | --- |
| Aiming | 16.7–16.8 ms | 16.7 ms | 0% | 0% |
| Break and roll | 16.7–16.8 ms | 16.7–16.8 ms | 0–0.5% | 0–0.2% |
| Career scroll | 16.7 ms | 16.7 ms | 0% | 0–1.2% |
| Club browsing (cues and decor) | 16.7 ms | 16.7–16.8 ms | 0.5–1.3% | 1.6–2.4% |

V8 holds 60 fps at the 95th percentile everywhere. Club browsing shows slightly more frames over 20 ms; it now lists 205 items, and the ball-set tiles paint with the real renderer. An earlier reading of 33 ms p95 during development was measured while five workstreams were building and simulating on the same machine, and did not reproduce once the machine was idle.

The single-file build (`release/rackside-mobile.html`, 11.6 MB) opens offline with no network requests and no errors, is interactive in about 0.4 s, and shows the World Tour art, Tours, Studio, Break Lab and Versus from the one file.

## Screenshots

In `docs/update-v8/screenshots/`:

- `before-v7-rack.jpg`, `after-v8-rack.jpg`, `after-v8-rack-grand-opal-clarity.jpg` and `before-after-balls-closeup.jpg`: the same table and equipment on V7 and V8, then Grand Opal with Table Clarity (rack order is shuffled per rack).
- Tours: `tours-*` (list, detail, rewards, locked, Career line, rack, Results, resume).
- Arrival: `arrival-*`. Studio: `studio-*`. Rival Files: `rivalfile*`.
- Break Lab: `breaklab-*`. Local Versus: `versus-*`.
- Rendering: `balls-*`, `cues-*`, `cue-inspect-regions.jpg`, `break-standard-vs-low.jpg`.

## Drills and rivals

All 16 new drills have stored solutions that replay within tolerances that tighten along the tour (±0.40° and ±15% power at Maple Rec down to ±0.10° and ±5% at The Gilded Hotel), and near misses fail. All 24 rival profiles pass the measured check (42 of 42): difficulty rises venue by venue and same-venue rivals differ in measurable ways. Details: `docs/V8_DRILLS_AND_RIVALS.md` and `docs/v8-rivals.json`.

## Checks

- `npx tsc --noEmit`: clean.
- `npx vitest run`: 22 files, 384 tests passing.
- `npm run build` and `npm run build:artifact`: both succeed.

## Known limits

- Testing is emulation only (see the top of this report).
- The sweep checks layout and labelling, not colour contrast; contrast was reviewed by eye on the screenshots.
- A Tour win counts like a Quick Rack, so it can also grant a rival's signature cue or advance venue completion. This is by design ("counts like Quick Rack").
