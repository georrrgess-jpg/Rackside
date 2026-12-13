# V22 audit: prioritized update list

This audit covers four things: bugs where elements go blank or pop in late, performance, lag and stutter, and visual polish. Measurements were taken on the built file at 390x844, with the CPU throttled 4x for the performance numbers. Effort: S = hours, M = about a day, L = several days.

## P0: Bugs players can see (fix first)
| # | Issue | Where | Measured | Fix | Effort |
|---|---|---|---|---|---|
| 1 | Trim previews stay plain felt while scrolling, the same bug as the cue loupes | Shop > Trim; `pumpTrims` in `src/ui/screens.ts:605` (`inputQuiet` gate) | 5 of 6 visible swatches unfilled for the whole 7 s scroll | Bake swatches on or near the screen even while scrolling, nearest first. Draw a rail-colour placeholder instead of flat teal | S |
| 2 | Title screen is a black frame when it first appears | Title | Fully black capture, with no logo or loader | Show a static logo on a gradient, then fade the art in | S |
| 3 | Cue close-ups and ball cards are blank for 150–400 ms when a screen opens | Shop, Club; `shop.ts:626` (deferred past the screen swap) | 3 to 6 blank images at 150 ms | Put cached bitmap URLs straight into `src` and paint cached balls synchronously. Defer only items that still need baking | S |
| 4 | Ball-set cards can blank when you fling the list fast | Shop > Balls | 2 of 6 visible cards blank mid-scroll (improved in V21.1) | Bake the whole tab ahead of time in idle frames once the tab opens | S |
| 5 | Two canvases blank after a re-render (seen once, not reproduced) | Shop, default tab | Seen once | Keep painted canvases across a re-render by `data-set` | S |
| 6 | Tutorial and locks seemed to come back after onboarding was marked done (needs a check: the test may have set only one flag) | Home: Play leads to Velvet's lesson | Seen in an automated run | Check the onboarding flags and stop re-showing the lesson once it is done | S |

## P1: Performance, lag and stutter
| # | Issue | Where | Measured | Fix | Effort |
|---|---|---|---|---|---|
| 7 | Slow screen opens cause jank on the transition | Workshop, Cue Studio, Shop, Club, Tours, Career | 189, 125, 109 and 81 ms inside `go()`. Shop's longest long task is 221 ms; Club has 5 long tasks totalling 365 ms | Render the first screenful at once and fill the rest in idle time. Prewarm art on Home. Reuse the DOM when returning to a screen | M |
| 8 | Long tasks while Shop and Club sit idle | `cue.ts:165-176` (the WebP bake runs on the main thread) | Up to 88 ms per task, 212 ms per 2 s | `createImageBitmap` plus OffscreenCanvas, or a `requestIdleCallback` deadline, or keep the SVG | M |
| 9 | Blob URLs are never released (fixed memory cost) | `cue.ts:69/176`, `screens.ts:627`, `venue-fx.ts:333` | 611 created, 6 revoked | Revoke the SVG URL once the WebP replaces it, cap the cache with an LRU limit, and create art only when it is seen | S |
| 10 | An animation loop keeps running after some Home taps | Home (hero, goal, coin pill) | 60–74 rAF callbacks per 1.2 s; the coin pill caused a 101 ms long task | Cancel loops when their element disconnects or an overlay closes | S |
| 11 | Scrolling Shop and Club drops every other frame | Shop and Club lists | p95 33 ms | `contain: paint` on cards; no `backdrop-filter` on cards that scroll | S |
| 12 | Heavy CSS | `glass.css` and others | 40 `backdrop-filter`, 110 `infinite` animations, 38 `will-change` | Keep `backdrop-filter` on fixed bars and sheets only. Pause animations on inactive screens. Use `will-change` only during a transition | M |
| 13 | The match loop runs while idle | Match, during aiming | rAF every frame while nothing moves | Sleep the loop when the balls are still and there is no input (saves battery) | S |
| 14 | Intervals are never cleared | Unknown screens | `setInterval` calls went from 2 to 6 over 10 rounds of navigation | Clear them when the screen is left | S |

## P2: Feels bare-bones or unfinished
| # | Issue | Where | Fix | Effort |
|---|---|---|---|---|
| 15 | Locked mode screens are about 75% empty | Ranked, After Hours, Story | Add hero art, a dimmed preview, a progress line such as "1 lesson to go" and the call to action | M |
| 16 | Walls of rules text | Tours, District Tour, Break Lab, Local Versus, Career | Turn rules into icon chips with an (i) sheet; use one lock pill per card | M |
| 17 | Landscape Cue Studio is cramped and clipped | Studio, 844x390 | Two columns: the stage on the left and a scrolling panel with a pinned Forge button on the right | M |
| 18 | Text clipped at 320 px | Shop ("Cheapest here"), the Studio rack strip | Shorten the labels; let the strip scroll horizontally with a fade edge | S |
| 19 | Placeholder-looking art | Chalk items (flat blobs), the Studio chalk and ferrule rows, the Club "More" tile, Break Lab cards | Real thumbnails and swatches; a small table diagram on each break preset | M |
| 20 | Zero states read like errors | "0/3", a "0" streak, "0" coins | Day 1 prompts, a starter coin grant, or "Earn your first coins" copy | S |
| 21 | Weak match HUD details | HUD chips are about 8 px; the power rail is grey; the "You are solids" toast covers the score | Chips at about 12 px, a gradient power fill, and the toast below the top bar | M |
| 22 | Settings are plain | Help paragraph; the Haptics toggle has no clear on state; segmented controls differ in size | An animated mini demo, a teal on state, segments the same width | S |

## P3: Consistency polish
| # | Issue | Fix | Effort |
|---|---|---|---|
| 23 | Four button styles do the same job | Define primary, secondary and tertiary styles and apply them everywhere | S |
| 24 | The Cue Studio promo appears three times, with a NEW badge each time | One entry point per screen; drop the badge after the first visit | S |
| 25 | Inconsistent section headers | One header component | S |
| 26 | Club Nights reward chips wrap and look like buttons | One compact reward legend row | S |
| 27 | Story's locked chapters are a plain row | Silhouetted chapter thumbnails | S |
| 28 | Workshop share-code field is a large empty box | A single-line input with a Paste button | S |
| 29 | Landscape Shop has an empty left gutter | Pin the side nav to the edge and widen the content | S |

## Suggested order
1. Bug and quick-win pass (all S): 1, 2, 3, 4, 9, 10, 18, 20, 23, 24, 25.
2. Performance pass: 7, 8, 11, 12, 13, 14.
3. Polish pass: 15, 16, 17, 19, 21, 22, and the rest of P3.

## Not covered
- The rival intro and Results screens were not captured for review (the automated run could not reach them).
- Nothing was tested on a real phone. GPU tile blanking on iOS cannot be reproduced in headless Chromium.
- Screenshots: `/tmp/claude-0/-home-user-Rackside/2a197031-b005-50a7-9e18-a4a7aafcdaf7/scratchpad/polish/`.
