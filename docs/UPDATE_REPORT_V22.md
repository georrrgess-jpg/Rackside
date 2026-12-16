# V22 update report: audit fixes P0–P3

This release works through the 29 items in `docs/AUDIT_V22_UPDATE_LIST.md`.

## P0: visible bugs
| # | Item | Result |
|---|---|---|
| 1 | Trim swatches blank while scrolling | Blank samples 175/187 → 0 (swatches now paint while input is active). |
| 2 | Title film first frame black | Mean first-frame brightness 9.5 → 29.7 (a poster frame paints first). |
| 3 | Blank art when a screen opens | Shop open blanks 1 → 0; cached art paints in the same frame. |
| 4 | Ball cards blank on a fast fling | Blank 70/183 → 0. Pre-baked across the whole tab; a placeholder shows until the real art arrives. |
| 5 | Canvases blank after a re-render | Drawn art carries over into the new markup. |
| 6 | Tutorial reappearing | Not a bug: the audit's test harness set the wrong save flag. |

## P1: performance
| # | Item | Result |
|---|---|---|
| 7 | Slow screen opens (first visit, 4x CPU throttle) | Workshop 343 → 15 ms, Studio 288 → 76, Cue Studio 123 → 44, Club 145 → 87, Shop 65 → 39, Tours 25 → 12. Career is unchanged at about 70 ms. |
| 8 | Long tasks while idle | Club 10 → 0 and Shop 3 → 0 long tasks while idle. The WebP bake now runs in idle slices. |
| 9 | Blob URL leak | Live blob URLs 575 → 293, revoked 0 → 183. A new LRU cache (`src/ui/blob-cache.ts`) never evicts an image that is on screen. |
| 10 | Leftover animation loop on Home | Frame callbacks per 1.2 s: 72 → 0. |
| 11 | Scroll smoothness | Shop top tab and Club p95 frame time is 16.7 ms. **Not fixed:** the Shop Cues and Balls tabs are still p95 50–66 ms under 4x throttle. |
| 12 | Heavy CSS | Infinite animations now pause when scrolled off screen, on a leaving screen and under a sheet. Running loops on Home 22 → 2. Fewer backdrop-filter and will-change rules. |
| 13 | Match loop running while idle | The loop sleeps when the table is at rest and there is no input: 181 frames → 0 over 3 s, with a 10 Hz heartbeat. |
| 14 | setInterval leak | The Shop carousel interval is now cleared. |

## P2: bare-bones areas
| # | Item | Result |
|---|---|---|
| 15 | Locked screens felt empty | Hero card with progress and a "What opens" preview on Ranked, After Hours, Story, Tours, Break Lab and Versus. |
| 16 | Walls of rules text | Icon chips with an (i) expander, and one lock pill per card. |
| 17 | Cue Studio in landscape | Two-column layout. |
| 18 | Clipping at 320 px | Fixed (the Shop "Cheapest" line, a rack strip that scrolls with an edge fade, and the Club "More" tile). |
| 19 | Placeholder art | CSS chalk cube used everywhere, "Cue's own" ferrule and chalk swatches, table diagrams in Break Lab, Story silhouettes. |
| 20 | Zero states | Friendly copy for empty streaks, quests and goals. At 0 coins an "Earn" pill appears on Career, Club, Shop and Home. |
| 21 | Match HUD | Larger chips, a teal-to-gold power fill, and coach tips moved under the top bar. |
| 22 | Settings | Animated control demo, consistent segment widths, and teal for switches that are on. |

## P3: consistency
| # | Item | Result |
|---|---|---|
| 23 | Buttons | Shared `--btn-*` tokens. `.btn-ghost` is now a text-only tertiary button. |
| 24 | Cue Studio promo shown three times | One promo per screen; the Shop shows it only on the Cues tab. |
| 25 | Section headers | One header style across Career, Club, Shop, Quests and Results. |
| 26 | Club Nights chips | Added a legend row. |
| 27 | Story thumbnails | Silhouettes for locked chapters. |
| 28 | Workshop code input | Added a Paste button. |
| 29 | Shop in landscape | Nav pinned to the left at 980 px and up. |

Also polished: the rival intro (with a two-column landscape layout) and the Results screen (scrim, the quest line as a teal text button, a duplicate line removed).

## Verification
- `tsc --noEmit` clean. Vitest: 57 files, 1021 tests passed (7 new in `tests/v22-perf.test.ts`).
- `release/rackside-mobile.html`: 15,191,757 bytes, under the 16 MB limit.
- Smoke test on the built file: 0 errors at 390x844, 320x568 and 844x390.
- Full layout sweep (core, match, sheets): 660 states, 0 issues, after fixing two narrow-width items it found (the Club Nights legend and the Tours lock pills).
- Before/after screenshots at a fixed seed show no unintended visual change from the performance work.

## Known gaps
- Shop Cues and Balls scrolling still drops frames under 4x CPU throttle. The cost is in ball and cue drawing.
- Long tasks right after opening: Shop about 130 ms, Cue Studio about 133 ms.
- Career's screen open is unchanged.
- The Quests and Cue Studio wallets still show a plain 0 with no "Earn" pill when the player has no coins.
- On a very fast fling, ball placeholders show briefly before the real art.
- None of this was tested on a real device; all numbers come from headless Chromium.

## V22.1: Shop ball cards showing half or missing icons
- Cause: a ball-set card was revealed after each of its three balls, so a card with one ball finished looked like half an item. The stand-in balls were flat and wrongly colored, and on a slow phone the real art took seconds.
- Fix: a card now appears only when all three balls are done, and until then it shows a soft skeleton. The first 20 ball sets (cheapest first) plus the equipped set are baked in idle time while Home is showing, so the cards on screen are ready when the Shop opens.
- Checked at 6x CPU slowdown with a phone profile: cards on screen at open are fully drawn, and a fast fling shows a skeleton that completes into the full set. Cues, Cloth and Trim already drew correctly under the same test.

## V22.2: playing alongside Apple Music
- Cause: the game asked the phone for the "playback" audio session (and, on older iOS, played a silent looping media element) so the silent switch could not mute it. That takes over the phone's audio and stops Apple Music and other apps.
- Fix: a new Settings > Audio switch, "Keep my music playing", on by default. While on, the game asks for the "ambient" session, which mixes with other apps, and skips the silent element. The game's own music stays paused so it does not play over yours; effects and ambience still play. The silent switch mutes the game in this mode. Turning the switch off restores the old behavior (game music plays, other apps are interrupted, the silent switch is ignored). Previewing a track under Music and credits still plays.
- Checked with a stubbed audio session: ambient after the first tap with no game music playing, playback when the switch is off, and ambient again when turned back on. Not tested against real Apple Music on a device.
