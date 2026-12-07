# V13 final review

Scope: re-audit of every screen after the five V13 owners (Ranked, Quests/Home, Shop/cosmetics, Venues, Global/After Hours) finished, a fix for the Shop sheet-open regression, a frame-pacing check of the new venue ambient layers, and a clean layout sweep. Source was edited with minimal fixes only. Nothing was committed, published or built as an artifact.

Method: Playwright (touch, `hasTouch`) against `vite preview` of a production build (`dist-rev2`) and `vite dev`, at 390x844, 360x640, 320x568 and 844x390, with fresh, mid (`save-established`) and veteran (`save-late`) saves. DOM checks plus opened screenshots. Performance: CDP `Emulation.setCPUThrottlingRate` 4x, `PerformanceObserver` longtask, rAF interval stats via `ctl.frameStats`.

## Result

| Gate | Result |
|---|---|
| `node scripts/layout-sweep.mjs --core --match --sheets` | clean: 0 issues, 660 states, 0 unique |
| `npx tsc --noEmit` | passes |
| `npx vitest run` | 794 / 794 pass (39 files) |
| Shop item sheet, heavy finish, 4x CPU | median 50 ms (was 233 ms in this build, 333-533 ms in the report, V12 50 ms) |
| Shop scroll p95, 4x CPU | at or below V12 baseline (see table) |
| In-match pacing at 4x, new venues | aim and roll p95 17-33 ms; isolated spikes noted below |

## Findings fixed

### Layout

| # | Screen | Viewport | Problem | Fix | Files |
|---|---|---|---|---|---|
| 1 | Ranked home, sticky `.rk-cta` "Play placement rack 1" | 360x640, 320x568 | Label and chevron clipped. Cause: `.sticky-cta > .btn-primary` (28px) has the same specificity as `.rk-cta .rk-play` and comes later in the cascade, so the V12 override never applied. | `.sticky-cta.rk-cta > .rk-play` selector, `font-size: clamp(18px, 6vw, 24px)`, `white-space: nowrap`, padding and gap shrink under 340px. | `src/features/ranked.css` |
| 2 | Ranked results footer, reveal and promo sheets | all | `.res-foot` is `display: contents`, so `--rk-foot` measured 0 and the reserve logic was dead code. Verified visually that nothing is covered; replaced the dead reserve with a static `calc(var(--sab) + 20px)` bottom padding. | removed the `--rk-foot` ResizeObserver block | `src/features/ranked.css`, `src/features/ranked.ts` |
| 3 | Home, Today strip (Quests v2) | 320x568 | Head row, rings and chest overlapped under 375px. | Under 375px the grid becomes `minmax(0,1fr) auto`, the head spans the row, rings spread. | `src/features/quests.css` |
| 4 | Shop `.sp-top` sticky bar | 320x568 (and other short portrait) | Bar covered more than 12% of the viewport. | `@media (max-height: 600px) and (orientation: portrait)` tightens padding and tab icons. Measured 10.4% at 320x568, 8.6% at 390x844. | `src/features/shop.css` |
| 5 | Shop Extras, global `.card-sw` in `.sp-ico` | 320, 360, 390, 844 | `.sp-ico .card-sw { transform: scale(1.35) }` grew emblem and frame swatches past the art box (169x105 inside 125x96 at 320; 215x46 inside 159x96 at 390), clipping the emblem and spilling the frame over the card. | Removed the scale. DOM check: 0 swatches larger than their parent at 320 and 390; screenshot checked. | `src/features/shop.css` |
| 6 | Venue arrival (unlock) | 360x640, 844x390 | The "more" chevron sat on top of the LATER button. | Chevron span moved inside `.vu-cta`, absolutely positioned above it (`top: -24px`). Re-shot at 360 and 844. | `src/features/unlock.ts`, `src/features/unlock.css` |

Looked at and found fine at all four sizes (no change needed): venue picker and career, Quests chest reveal, 30-day streak ladder, match HUD with the longest rival names in both turn states, After Hours screens (320 and 844 re-shot), Ranked results (win, big win, reveal, promo).

### Shop sheet-open regression and scroll

Cause: V13 added heavy per-ball cube-map bakes, 20+ SVG loupe images per tab (each re-rasterised on the main thread), synchronous `toDataURL` for trim previews, and everything ran in one task.

Fixes:
- `src/render/balls.ts`: the ball painter is built in slices (face-ranged `buildTex`, ranged `buildLight`, `warmStep` with a ms budget) and exported as `warmBallPreview(...)`, so a sheet or card bake runs across frames instead of one 300-500 ms task.
- `src/features/shop-show.ts`: rack, hero and patch paints are queued as budgeted jobs in one stagger (sheet shell paints first); cards bake only when near the viewport; cue loupes on cards start as empty `<img data-lk>` and are converted to a bitmap (canvas to `toBlob` webp) lazily, only for near-viewport items, at most 3 at a time, only while input is quiet and no sheet is open. Product-sheet loupes still show their SVG at once. Guarded for the vitest environment (no `window`).
- `src/ui/screens.ts`: trim previews are baked with `toBlob` (off-thread encode) when input is quiet, instead of a synchronous `toDataURL`; new `inputQuiet(ms)` export.

Evidence (4x CPU throttle, production build):

| Metric | Before | After |
|---|---|---|
| Heavy finish sheet open, median | 233 ms (report: 333-533) | 50 ms |
| Sheet open p95 | 883 ms | 83-100 ms |
| Ball sheet, longest frame | 600 ms tasks | 50-133 ms |
| Featured scroll p95 | 133 ms | 50 ms |
| Cue scroll p95 | 116.7 ms | 16.8 ms |
| Ball scroll p95 | 200 ms | 33-50 ms |

### Venue ambient layers and match start

- `src/features/venue-fx.ts` / `venue-fx.css`: the ambient backdrop is baked asynchronously (`bakedBackdropAsync`, `fillBackdrops`) in the `match-start` hook, and fades in (`.vf-bg` opacity transition, none under `.reduced`). This removed about 250 ms from the match-start task.
- In-match pacing at 4x CPU, all venues including Monorail Lounge, Sapphire Vault, Caldera Lounge and The Pinnacle: aim and roll phases p95 17-33 ms. The new ambient layers use transform/opacity only; no blur on animated layers; reduced motion honoured.

## Remaining issues

1. Match-start ball bake: about 450-530 ms single task at 4x throttle (about 120 ms unthrottled) when the match scene paints the first time. V12 has the same bake; V13's slicing in `balls.ts` was applied to previews only. Mitigated by the app prewarm 1.5 s after Play. A cooperative bake of the table ball set would remove it.
2. Strict "worst frame <= 67 ms" is not met at 4x throttle: isolated spikes at stroke start (100-217 ms), AI think start (100-167 ms) and one occasional roll frame (133-233 ms, Sapphire Vault). These look pre-existing (V12 shows similar spikes) rather than caused by the ambient layers; not bisected further. p95 targets are met.
3. Club locker: no `.card-sw` was found by the DOM check, so the swatch overflow was verified for Shop Extras only. The shared fix is CSS-scoped to `.sp-ico`, so Club is not affected by it either way.
4. Emblem swatch art in Shop Extras is dense (ball against a banner band); it fits its box now but is a candidate for a design pass.
5. The final sweep was run against a `vite build` + `vite preview`; a run against `vite dev` failed because `window.__rackside` was undefined there (cause not investigated).

## Files changed in this review

`src/features/ranked.css`, `src/features/ranked.ts`, `src/features/quests.css`, `src/features/shop.css`, `src/features/shop-show.ts`, `src/features/unlock.css`, `src/features/unlock.ts`, `src/features/venue-fx.css`, `src/features/venue-fx.ts`, `src/render/balls.ts`, `src/ui/screens.ts`.
