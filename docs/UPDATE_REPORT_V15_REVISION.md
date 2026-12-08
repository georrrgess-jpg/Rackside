# V15 revision report

Review of the V15 update (venue stage, hero art, unlock reveal, aiming HUD) plus HUD tuning. Detail on the QA side is in `V15_REVIEW.md`.

## Fixed (QA)
1. Story scene backdrops were stretched and pixelated. They now use the sharp 672x504 heroes, fitted to width with a dim mirrored floor.
2. Unlock reveal XP pill ran about 5 px under the card at 320x568 with a two-line title. Head position raised, title smaller on short portrait phones.
3. Baked venue rooms were cached without limit (about 1.8 MB canvas each). Capped at the 4 most recent; test added.
4. Reduced-motion pager did not refresh the scroll chevron or Visit focus after "next venue".
5. Every World Tour stinger logged an out-of-range oscillator frequency warning (22603 Hz). Clamped.
6. Rival name in the scoreboard was clipped at 430 px wide ("Delphine AI" etc.). The "AI" tag now hides at 460 px and below.

## Tuned (HUD)
- Power gauge: stepped four-zone colour (teal, amber, orange, red at 50/75/90%), bigger matching % readout, haptic ticks at 25/50/75/100%.
- A brief graze of the power strip no longer fires a shot; cancelled pulls show a clear "Cancel" state.
- Spin ball label names the strike point (Top, Draw, Left, Right, combos); double-tap reset blinks; one-time tip added.
- Shorter toast and status-chip copy; Guide toast says what each strength draws; break text no longer truncated at 390 px.
- Break Lab subtitle stays inside its card.
- HUD dims to 45% while a shot rolls or the rival plays.
- Fine-aim arrows speed up while held (x1, x2 after 1 s, x3 after 2.2 s).
- Perf: removed a blurred shadow on the animating fill and an unused per-move write.

## Verification
- tsc clean; vitest 839/839 (one flaky test failed once in a full run and passed on rerun, as in earlier runs).
- Built `release/rackside-mobile.html`: 15,828,194 bytes (171,806 under the 16,000,000 limit).
- Built file smoke test at 390x844, 320x568, 844x390: 0 errors.
- QA: 32 venues in a match, 10+ matches in a row with no leaks, no console errors on 17 screens, AVIF-blocked fallback works.
- Perf at 4x CPU throttle: frame times unchanged (aim/roll p95 16.8-33 ms); pull phase lighter. Match start about 100 ms longer (median 567 ms vs 446 ms, inside the table bake).

## Not verified / open
- No real-phone testing; the single-file build was not opened from `file://`.
- Academy and Club Night matches were not started in QA; left-hand mode not checked on the new HUD.
- Spin label pill overhangs the 50 px ball by about 2 px at 320 px portrait; tutorial says "follow" where the spin label says "Top".
- Shop tab labels at 568x320 are cut off (pre-existing, not V15).
- The reveal scroll chevron sits over the last shelf row on small phones (it is a scroll cue).
- The all-viewport sweep did not finish.
