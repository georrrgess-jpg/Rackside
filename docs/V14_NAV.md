# V14: seamless menu navigation

Goal: changing between menus, especially from the bottom bar, should feel instant and seamless.

## What changed
- **One persistent bottom nav.**
  - `App.render()` no longer replaces `#app` with `innerHTML`. It parses the new screen into a `<template>` and carries the live, already-bound nav element into it.
  - `adoptNav()` in `src/ui/glass.ts` diff-updates the live nav in place: the active tab, `aria-current`, labels, badge markup and `--i`. The glass state classes (`lg-*`) are kept.
  - The icons and labels never re-mount, and the Liquid Glass bar is not rebuilt. The spring lens glides from tab to tab and starts moving on touch-down.
  - Screens still emit `bottomNav()` in their HTML, so no call site changed (the Club screen included). The fresh copy is the source for the diff, and selectors such as `.screen:not(.leaving) .bottom-nav` (the Shop dot) keep working.
  - While a nav-less screen shows (a match), the element waits detached and comes back on the next tab screen. Settings and the drill-ins render the nav today, and they still do.
  - Keyboard focus on a tab survives the move.
  - `glass.ts` has a one-time `bind()` and a per-screen `attach()`. `attach()` no longer reads `scrollTop`, which forced a layout of the new screen in the middle of the swap.
- **Navigation on touch-down.** `pointerdown` on a bottom-nav tab that is not the current one runs `nav:<tab>` straight away.
  - The click that ends the same press is swallowed (`navPressSwallows`).
  - Keyboard (Enter/Space gives a click with no press), scrubbing across the bar (glass calls `click()` on another tab) and a tap on the current tab still go through the click path, so nothing fires twice.
  - The rules are pure functions in `src/ui/fx.ts` (`navTab`, `navOnPress`, `navPressSwallows`).
- **Screen swap** (`enterScreen` / `leaveScreen` / `carryEnter` in `src/ui/fx.ts`):
  - Web Animations, transform and opacity only, one layer per part: the column, the Home band and the top bar. A column that holds a fixed floating CTA slides its children instead, and the CTA only fades.
  - Tabs: a 220 ms slide of 28 px in tab order. The incoming layer fades in after a 60 ms delay over 150 ms, and the outgoing layer fades out over 120 ms. This is a fade-through, so text never doubles.
  - Drill-ins keep the list cascade (`.enter`). Results rises.
  - The outgoing screen is no longer detached and re-inserted. Before, that re-laid out and repainted the whole old screen and reset its scroll to the top mid-fade, so a scrolled screen visibly jumped to the top as it left.
  - The leaving layer gets no paint-affecting class changes (no `z-index`/`contain`), so its paint is reused. It is `inert`, has `pointer-events: none`, and its top-bar icon buttons drop `backdrop-filter`.
  - Fast repeated taps: any leaving layer is dropped at once (at most one), and a screen still sliding in leaves from its current opacity. Nothing stacks and nothing flashes.
  - A same-screen re-render mid-swap continues the slide on the animation clock instead of snapping to full opacity. Two examples: Ranked's `after()` re-rendering on entry, and a chip tap during the slide.
  - Reduced motion (the app setting or the OS preference) gives an instant swap with no leaving layer, as before.
- **Scroll memory** is restored on the new screen before its first frame (no visible jump).
- **Deferred work:** the Shop's cached card stills (`paintCardBalls` in `after()`) run through `deferPastSwap()`, which waits for the first frame and then a task. That draw was about 100 ms at 4x throttle, inside the tap. Same-screen Shop re-renders still paint synchronously, so a category tab shows no blank frame. Lazy loupes and sliced bakes are unchanged and verified: 15 loupes, all 8 card canvases filled, same as before.

## Metrics
Method:
- `vite build` + `vite preview` (before: the tree before this work, on port 4175; after: port 4174).
- Playwright Chromium at 390x844, DPR 2, `hasTouch`/`isMobile`, CPU throttle 4x (`Emulation.setCPUThrottlingRate`).
- Real touch input through CDP: touchStart, an 80 ms hold, then touchEnd.
- Fresh, mid and veteran saves, all 12 ordered tab pairs each (36 tab switches), plus Settings and Ranked drill-ins and Back (10; Ranked is locked on the fresh save).
- **Tap to frame:** touch-down to the next paint of the event that ran the render (Event Timing, as INP measures it).
- **Longest task:** Long Tasks API during the switch.
- **rAF gap / dropped:** the largest rAF interval, and the 16.7 ms frames lost within 400 ms after the swap.
- **Overlap:** the per-frame min(outgoing opacity, incoming opacity), i.e. how much doubled text is visible.

Tab switches, n = 36 (median / p90 or max):

| Metric (4x throttle) | Before | After |
|---|---|---|
| Tap to first painted frame, median | 395 ms | 183 ms |
| Tap to first painted frame, p90 | 651 ms | 302 ms |
| Longest task, median / max | 152 / 580 ms | 94 / 211 ms |
| Largest rAF gap, median / max | 200 / 400 ms | 100 / 300 ms |
| Dropped frames per switch, median | 15 | 10 |
| Nav element re-created | 36 / 36 | 0 / 36 |
| Lens glides (≥3 intermediate positions) | 35 / 36 | 33 / 36 (3 had only 2 frames) |
| Layer overlap, max | 0.84 | 0.13 |
| Leaving screen keeps its scroll | no (snaps to 0) | yes |
| Navigation fires on | click (finger up) | pointerdown |

By save (tab switches, median tap-to-frame / longest task): fresh 354 / 119 → 153 / 86 ms, mid 411 / 188 → 211 / 121 ms, veteran 566 / 249 → 181 / 112 ms.

Drill-ins (Settings, Ranked, Back; click path, n = 10): tap to frame median 410 → 354 ms, longest task median 133 → 131 ms, overlap max 0.84 → 0.13.

Notes on the numbers:
- About 80 ms of the before tap-to-frame is the finger hold, which touch-down now removes. The rest of the gain comes from less work in the tap's task and frame.
- The tap's frame is still dominated by style, layout and paint of the incoming screen, about 100–140 ms at 4x (about 30 ms unthrottled). The event handler itself is 20–50 ms.
- The runs are noisy in this container (software raster shares the CPU), so read single rows with care.

## Targets
- Tap to first frame ≤ 100 ms at 4x: **not met** (median 183 ms). The lens and press feedback move on the first frame after touch-down. The screen content shows in the same frame, but that frame takes about 100–140 ms at 4x to produce.
- Longest task ≤ 50 ms: **not met** (median 94 ms). The event task is below 50 ms on most switches. The long task is the frame's style, layout and paint of a full menu screen.
- No rAF gap over 50 ms during the slide: **not met on the first frame** (median gap 100 ms, which is that same frame). After it, the slide is compositor-driven (Web Animations on transform and opacity), so it does not stall on main-thread work. The JS lens spring does, which is why 3 heavy swaps showed only 2 lens frames.

## Tried and dropped
- `content-visibility: auto` on below-the-fold sections: no measurable gain (it added a second layout pass), plus clipping and scroll-restore risks.
- `will-change: opacity` on every screen, to reuse the leaving screen's paint: inside the noise, and it makes every screen a stacking context. Reverted.
- Caching rendered HTML per tab: HTML generation and parsing are 5–15 ms of the task, not worth the invalidation risk.

## Still open
- The incoming screen's first style, layout and paint is the remaining cost. It could be cut by keeping tab screens alive (hidden) between visits and diffing them, which is a larger change to how screens own their state.
- `screen-render` hooks still run synchronously in the tap. Career's venue-pass centring (`centre` in `src/features/venues.ts`) forces the first layout early. Deferring hooks generally would make the Shop dot on the nav flicker, because `adoptNav` resets badge markup and the hook re-adds it.
- Story arrival scenes (`src/features/story.ts`) can open over a screen as it slides in, and closing a scene on a screen change costs a `focus()` with forced layout (about 30–40 ms at 4x). Not changed here.
- Drill-ins (Settings gear, Ranked tile, Back) still navigate on click, not touch-down.
