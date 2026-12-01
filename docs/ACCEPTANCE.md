# Rackside release acceptance

Verification run on 2026-12-01 against the release acceptance matrix from the build pack. Environment: Linux cloud container, Node 22, headless Chromium (Playwright) with mobile emulation and CPU throttling. No physical phones, WebKit or Firefox were available in this environment, so those rows are marked **unverified** rather than passed.

Legend: **Pass** (verified here, with the evidence named), **Unverified** (needs a device or service this environment lacks).

| Gate | Result | Evidence |
| --- | --- | --- |
| Build provenance | Pass | `npm ci && npm test && npm run build && npm run build:artifact` from a clean checkout. The commit is stamped into Settings (footer) and into `version.txt` on the hosted site. No credentials or network calls at runtime. |
| First playable flow | Pass | Browser run: Home → pin Wall Sign → *Straight In* lesson cleared with a real pull-and-release on the power strip (+40 coins, +20 XP) → two full racks played through the live controller (+100/+60 each) → Wall Sign 2/2 earned → Apply sign → sign shows in the Home artwork. Three award IDs processed, each once. |
| Economy and access | Pass | `tests/economy.test.ts` (21 checks): win 100/60, completed loss 60/40, first Academy clear 40/20 and no repeat pay, opponent runout pays the defeat award, early-8 cutoff (2 turns or 4 legal strokes, terminal stroke excluded), concession pays nothing, four losses open Rooftop at 160 XP with 240 coins, lesson + win + two losses = 260 coins / 160 XP, Club Colors purchase and equip, cup bonus 120 exactly once, Rooftop Brass via all three routes, Bronze Bank after two called banks, pin recorded at rack start. Browser: Club purchase 690 → 490 coins and the cue renders in the next rack. |
| 8-ball adjudication | Pass | `tests/rules.test.ts` (20 checks) with seeded real breaks plus event fixtures: illegal break, golden break, scratch with the 8 and respot, open-table assignment by first chronological pot, 8 first on an open table, wrong first ball, scratch, no rail after contact, no contact, rail-first kick, called safety keeps the table open, real rail vs jaw for banks and called banks, early 8, wrong pocket, 8 on a foul, legal called 8. `tests/physics.test.ts` covers 8 respot without overlap. |
| Physics and AI | Pass | `tests/physics.test.ts` (13): 2:1 table and six pockets, 25 seeded full-power breaks with no tunnelling or recovery pots, ghost-ball line within 0.5°, draw/stun/follow ordering, running vs reverse english off a rail, scratch, rail-frozen ball into a corner, side pocket capture, bounded settle, bit-identical repeat. `tests/guide.test.ts`: guide first contact matches the simulator on random tables. `tests/ai.test.ts`: deterministic per seed, legal ball-in-hand placement checked every turn, complete racks. Live and headless share one `step()` and one judge. |
| Rotation | Pass (emulated) | Browser: rotated portrait → landscape mid-roll during the break: same rack id, shot resolved once (shotNo +1). Pulled the power strip, rotated before release: no shot fired. Home on a sideways handheld viewport shows the rotate card; desktop shows a centered column. Notch-side posture: safe-area insets are applied on all four sides but were not checked on a physical notched phone (**unverified**). |
| Touch and UI | Pass (emulated) | Sweep at 320×568, 390×844, 430×932, 568×320, 844×390, 932×430 and 1280×800, right- and left-handed: full table inside the viewport, every control on screen, no control overlapping the playing surface. CDP touch events: table drag aims; touch pull-and-release shoots. Sideways flick on the strip cancels. Guide/spin taps never move aim. Keyboard: arrows (fine aim), Shift for finer, Up/Down power, W/A/S/D spin, R reset, G guide, 1–6 pocket call, Space/Enter shoot only after aiming, Esc pause. |
| Save/resume | Pass | Reload mid-roll in the browser: Home offers Resume; resuming finished the stroke once (shotNo +1, no pending). Unit tests: resume at cue contact judged exactly once, malformed fields repaired, unknown items dropped, v1 → v2 migration, corrupt save recovered from the last-known-good backup, damaged live match dropped instead of crashing, duplicate settlement pays once. Results ignore Play Again for 0.7 s so a held tap cannot start a rack. Background/foreground: the loop suspends on `visibilitychange` and cancels held gestures on blur; verified by code path only (headless cannot hide the page) — **unverified on device**. |
| Performance | Pass (emulated) | Headless Chromium, DPR 2, 390×844: aim, break and AI phases all at median 16.7 ms frame interval, p95 16.8 ms; JS work per frame median 0.4 ms. With 4× CPU throttling: median 16.7 ms, p95 33 ms, JS work median 1.4 ms / p95 3.8–6.4 ms, no long tasks during play in portrait (two 50–71 ms tasks in the landscape run, attributed to the test harness choosing the player's shot synchronously). AI think cost per decision 15–25 ms median, sliced into 5 ms per frame. Optimizations made from these measurements: the static table moved to its own canvas (redrawn only on layout or felt change), ball sprites repainted only when they turn within a 2.2 ms budget, shake via compositor transform, DPR capped at 2 (Battery mode 1.25). Startup: hosted JS 51 KB gzip, CSS 6 KB gzip, art 274 KB, fonts 113 KB. Real phone frame times are **unverified**. |
| Compatibility | Partial | Chromium desktop and Chromium mobile emulation: pass, no console errors. WebKit/Safari, Firefox and physical phones: **unverified** (not installed here). Audio starts on first touch (autoplay policy). Reduced motion follows the system setting or the in-game override (disables shake, sign sway and the rotate-card animation). |
| Published build | Unverified | Pages workflow is committed (`.github/workflows/pages.yml`). GitHub Actions run 46741005756 on `b156e43` passed `npm ci`, `npm test`, the hosted build and the single-file build, then stopped at `configure-pages` because Pages is not enabled for the repository. No live URL could be checked. See README → Deploy for the one-time settings. |
| Mobile artifact | Pass (emulated) | Built from source commit `4147139` (later commits change docs only). Also published as a private Claude artifact. `release/rackside-mobile.html` (≈690 KB) opened from `file://` in Pixel 7 emulation: zero network requests, no errors, touch aim and touch pull-release work, rack plays in portrait and landscape, localStorage available. Storage is per origin, so the file and the hosted site keep separate progress (Export/Import bridges them). |

## Difficulty samples (seeded AI vs AI, same physics and rules)

| Pairing | Racks won by first rival |
| --- | ---: |
| Jay vs Mia | 13 / 20 |
| Noor vs Jay | 12 / 20 |
| Noor vs Mia | 12 / 20 |
| Dex vs Noor | 15 / 20 |
| Ines vs Noor | 10 / 16 |
| Rook vs Vale | 10 / 16 |
| Rook vs Mia | 15 / 16 |

These show that rivals get stronger venue by venue. They are not human win-rate promises; calibrate further with real play.

## Known limits

- Device testing (iPhone Safari, Android Chrome on hardware), notch posture and real-phone frame times still need a physical pass.
- Hosting needs Pages enabled once in repository settings.
- The AI chooses with a geometric pot-chance model plus up to 30 real-physics look-ahead simulations; it never sees noise in advance and plays the same physics as the player.
- Cross-device replay of a saved mid-roll shot uses stored strike velocities (no trigonometry at replay), so it is exact on the same engine; different JavaScript engines could differ in the last bit of a long multi-ball roll.
