# V15 review and QA

Scope: venue stage (all 32 rooms), unlock reveal, Career/Results/story art, console, perf, offline build. The in-match HUD was owned by another agent and is not covered here except where noted.

## Issues found

| # | What | Where / viewport | Cause | Fix | File |
|---|------|------------------|-------|-----|------|
| 1 | Story scene backdrops stretched and pixelated (known issue) | story scenes, all viewports | 560 px thumbnail `cover`-fitted over the whole screen with a 4% overscan | Same approach as the reveal: sharp 672x504 hero fitted to the width at the top, mirrored dim floor reflection below, softened seam; landscape fills with the hero. Falls back to the WebP layer when AVIF cannot decode. No new bytes | `src/features/story.ts`, `story.css` |
| 2 | Reveal: the "N XP reached" pill ran 5 px under the card on a two-line title (Starlight Observatory) | unlock, 320x568 | head anchored at 9% with a 41 px title; card is 66% of a 568 px screen | Short portrait phones: head at 5%, title `clamp(34px, 11.5vw, 64px)`, tighter gap. Pill now ends above the card at 320x568 | `src/features/unlock.css` |
| 3 | Baked rooms were cached for every venue visited, about 1.8 MB of canvas pixels each (up to about 59 MB over a session) | match stage | unbounded `ROOMS` map | LRU capped at 8 canvases (4 rooms, both orientations); `ROOM_CAP`, `trimRooms` | `src/features/venue-stage.ts`, `tests/venue-stage-cache.test.ts` |
| 4 | Pager under reduced motion: the next scene did not refresh its "more below" chevron or focus Visit | unlock pager, reduced motion | `begin()` finds the sheet already `ready` and returns early | `vu-next` refreshes the cue and focus when motion is reduced | `src/features/unlock.ts` |
| 5 | Console warning on every World Tour stinger: oscillator frequency 22603 Hz outside the nominal range (also in V14) | audio stinger, any viewport | a shimmer partial above Nyquist | clamp to `sampleRate / 2 - 1` | `src/audio/venue-stinger.ts` |

## Checked and fine
- All 32 venues in a match at 390x844 (contact sheets) and 844x390 screenshots taken: no black or blank backdrop, felt and balls read, no banding seen. The backdrop never intercepts touches (hit tests at table, HUD and side points land on the match canvas or HUD).
- Break Lab, Local Versus, Ranked, Career and Practice start. Versus and Break Lab show the Neighborhood stage; Ranked shows its rival's venue; Practice, Academy and lessons have no live venue and stay neutral (by design).
- AVIF blocked (Safari-style): match backdrop and reveal fall back to the WebP and play normally; the only console errors are the blocked requests themselves.
- Slow hero (AVIF delayed 2.5 s): the reveal holds dark for 0.7 s then plays on the WebP layer, and the AVIF layers in.
- 12 matches in a row at different venues: DOM nodes 1527 to 1517, event listeners flat at 92, documents flat. No leaked canvases (4 in a match, 0 at home).
- Reveal: single and an 18-room pager; 4x skip, 6x rapid next and a skip mid-scene all leave one visible scene and consistent state; Later removes everything (no stray `.vu`, `.vu-wrap`, skip or hint; all 18 marked seen). `.vu-body` scrolls by touch (drag 0 to 105 px). Results path: arrival sheet, then the level-up sheet through the queue, at 390 and 320, also under reduced motion.
- Long titles (Starlight Observatory, Monorail Lounge, The Gilded Hotel, Lantern Library) at 320x568, 360x640, 390x844, 430x932 and 844x390: title wraps, no overlap except #2 above.
- Layout sweep `--core --match --sheets` (660 states, run before the fixes): 0 issues.
- Console errors across 17 screens and the match modes: none apart from the stinger warning (#5, fixed).

## Perf (4x CPU throttle, 390x844, static `vite build` served with `vite preview`, Gilded Hotel, 5 interleaved runs per side)
V14 is 95523d8; current is the working tree (V15 plus the finished HUD work).

| | V14 | current |
|---|---|---|
| Largest match-start long task | 392, 415, 446, 518, 520 ms (median 446) | 442, 530, 567, 600, 630 ms (median 567) |
| Aim p50 / p95 | 16.7 / 16.7-33 ms | 16.7 / 16.7-33 ms |
| Roll p95 | 16.8-33 ms | 16.8-33 ms |
| Worst frame, aim / roll | 33 / 33-50 ms | 17-50 / 33-50 ms |

Frame times are unchanged. Match start is about 100 ms (20%) longer in the single biggest task (the table bake with venue light, plus the HUD build). I left it, since it sits in the existing bake task and the figure matches the earlier 40-90 ms estimate plus HUD. The second-orientation backdrop bake runs 1.2 s later and is not in this task.

## HUD bugs handed over
- Spot sweep after the HUD agent finished (`--match`, veteran, 430x932): the rival name in the scoreboard (`.scoreboard .sb-side.r .sb-info .nm`: Delphine AI, Leander AI, Octavia AI, Vesper AI) is clipped by an ellipsis in both hand settings (`ellipsis-short`, 8 states). Repro: `node scripts/layout-sweep.mjs <url> out --vp=p430x932 --fixtures=veteran --match`. 320x568 and 568x320 showed no HUD issue. Not fixed here.
- At match start the rival's coach bubble covers the scoreboard row for a few seconds (V14 behaviour).
- Not V15: Shop tab labels (Cues, Balls, Cloth, Extras) are ellipsised without a full label at 568x320.

## Open items
- The full all-viewport sweep (10 viewports) did not finish in the time available; the core set (4 phones, 3 fixtures) was clean and a spot sweep after the fixes is in the lead's hands (320x568, 430x932 and 568x320, veteran save: only the HUD and Shop items above).
- The reveal's "more below" chevron sits over the last visible shelf row on small phones (it is a scroll cue; text under it stays reachable by scroll).
- Perf was not A/B-ed on other venues or in landscape; academy and night modes were not started (wrong test ids in my script, not a game fault).
- No real-device testing; the single-file `file://` build was not opened by me (the hero AVIFs load as blob URLs from inlined data, the same path as V15's own check).
