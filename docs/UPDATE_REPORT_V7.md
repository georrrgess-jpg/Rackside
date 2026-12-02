# Rackside V7: Ranked Rivals, Turning Point, Table Workshop

## How it was run

- **Lead session:** the plugin and sandbox groundwork, Ranked Rivals end to end, the rival art (Higgsfield), integration and every fix.
- **Five parallel workstreams, each limited to its own files:**
  - Table Workshop;
  - Turning Point;
  - audio mix and Ranked theme;
  - cues, balls, animation and canvas performance;
  - menus and navigation.
- **Three review checkpoints:**
  1. Code review: 7 findings, all fixed with regression tests.
  2. UX walkthrough of the required routes at 390×780, 320×568 and 844×390: 10 findings, all fixed and re-verified.
  3. Final build, portable offline check and route re-runs (below).
- **Tests:** 162 → 225, all passing. `tsc` is clean.

Features plug in through `src/ui/plugins.ts` (screens, actions, slots, hooks). Each one lives in `src/features/` without editing the others.

## Ranked Rivals (flagship)

A separate offline 8-ball ladder against the cast at calibrated, fixed skill. Full method, numbers and limits: `docs/RANKED_CALIBRATION.md`.

- **Unlock:** after the first finished eligible rack. A Home card shows the tier, rating or placement progress and the next opponent.
- **Opponent ratings:** 22 profiles (real cast styles × 11 precision levels), measured with 2,610 self-play racks and a Bradley–Terry fit. Range 553–1155.
- **Matchmaking:**
  - opponents within 120 points of the target odds (58% new, 55%, then 53%), avoiding the last three rivals;
  - otherwise the nearest profile, with the real odds shown;
  - the pairing is committed to the save (id, opponent, seed, breaker, rating, rules), so a reload never rerolls it.
- **Rating:** Elo starting at 800 with a floor of 450. K 48 for the 5 placement racks, then K 24.
- **Tier rewards:**

  | Tier | Rating | Reward |
  | --- | --- | --- |
  | Bronze | 450 | Bronze emblem |
  | Silver | 700 | Brushed Silver frame |
  | Gold | 900 | Gold Standard cue |
  | Platinum | 1100 | Midnight Alloy trim |
  | Diamond | 1300 | Diamond Inlay cue |
  | Master | 1500 | Master Crest plus Club trophy |

  Each is credited once. All tiers up to the placed rank are credited when placement ends. Rewards and peak rank stay if the rating drops.
- **Ranked Milestones:** win +2, eligible completed loss +1. Rewards at 5 (Chalkline emblem), 15 (Dusk Circuit frame), 35 (Night Shift cue) and 65 (Copper Crown trim). New emblem and frame slots appear in Club Decor.
- **Concession and leaving:** a confirmed concession (two taps) is a rated loss with no Milestone step. Leaving before the first shot costs nothing and keeps the pairing.
- **Settlement:** done inside the normal rack settlement under the same result id, so there is no duplicate credit. Coins and XP pay as in any rack, and the early-8 rule is preserved. Ranked wins don't count toward Career rivals or Career defaults.
- **Results:**
  - the rating change, placement or distance to the next tier, promotions and Milestone progress;
  - **Play next** comes first;
  - after three losses in a row, an Academy drill or warm-up is suggested.
- **Recovery:** an unusable saved pairing (for example a profile removed in a future version) offers "Find a new opponent" and is never rated. The save moved to v6 with a ladder validator, and v5 saves migrate to a fresh ladder.

![Home card](update-v7/screenshots/ranked-home-card.jpg) ![Ladder](update-v7/screenshots/ranked-ladder.jpg) ![Results](update-v7/screenshots/ranked-results.jpg)

## Rival cast

- **New art:** for 12 featured rivals (Mia, Jay, Noor, Dex, Ines, Vale, Kit, Cleo, Cass, Jae, June, Sloane), a larger half-body intro portrait plus two restrained reactions, pleased and rueful. Each image uses that rival's existing portrait as a reference, so faces and outfits match (36 images, Higgsfield, recorded in `src/assets/art/ASSETS.md`).
- **Intro card:**
  - shown before a fresh rack, once per rival per session (every time in Ranked);
  - shows Ranked rating and odds;
  - skippable with a tap, Enter or Escape, and dismissed automatically after 4.2 s;
  - holds the table, including an AI break, without fighting app-level pause.
- **Reactions:** at most four per rack, never two within three shots, and only on meaningful moments (the 8, a run of 3, a scratch, a missed 8). They are announced to screen readers and static under reduced motion.

![Intros](update-v7/screenshots/cast-intros.jpg)

## Turning Point

- **Choosing the shot:** after an eligible rack, the one player shot that changed it is picked from at most six kept candidates. The order is: losing on the 8, scratch, other fouls, a miss on the 8 or with three or fewer balls left, a miss that ended a run, then a pot that left nothing.
- **Watch and retake:** Watch replays it. Retake rebuilds the exact table in an isolated practice sandbox. The comparison covers pot, foul and leave, with one tip.
- **No side effects:** it gives no rewards and doesn't touch rating, quests or the live rack. Back returns to Results at the same scroll position.
- **Determinism:** replay is checked on 8 seeded racks after a save round trip.
- **Review fixes:** an 8 in an uncalled pocket now counts as a loss. A retake no longer replaces the shot that Results "Review" replays.

## Table Workshop

- **Editor:** 2–6 object balls plus the cue ball. Drag with snapping, or use the keyboard: N picks a ball, arrows move it (Shift for fine, Alt for coarse), T sets the target, P sets the pocket.
- **Challenge types:** called pot, bank, pot-and-leave (with a ring) and a two-shot finish (last group ball, then the called 8).
- **Sharing:**
  - the creator must solve the table before a code is issued;
  - the code (`RW1-…`) is versioned, checksummed and about 100 characters;
  - an import is bounded (600 characters, strict ranges) and replays the stored solution, so a code that doesn't solve is rejected with a clear message.
- **Content:** six starter tables and a local collection of up to 40.
- **Independence:** no economy, Ranked or Career effects.
- **Review fix:** entry ids are validated and escaped, closing an injection path through an imported save.

![Workshop](update-v7/screenshots/workshop-home.jpg) ![Share](update-v7/screenshots/workshop-share.jpg)

## Look and feel

- **Cues:** four visual tiers, set by price or how the cue is earned:
  - basic: nylon wrap, plastic rings;
  - standard;
  - premium: figured wood, pearl inlays, steel collar;
  - legendary: ebony streaks, gold rings and wire inlays, stitched leather, extra gloss.

  High-tier and Ranked title cues are now visibly distinct.
- **Balls:** stripes start tilted so the band reads in the rack (before, a stripe read as a white ball at 12 px), with bolder numerals.
- **Animation:**
  - shorter follow-through and a faster pocket drop;
  - the double ring only for the 8;
  - break sparks merged and capped;
  - reduced motion: no sparks, drops, rings or confetti;
  - Low quality skips trails.
- **Menus:**
  - per-screen scroll memory, restored on back, tab return and after a match;
  - a real back stack;
  - a side rail for short-landscape Career;
  - 44 px targets;
  - fixed a Club crash caused by the new reward types;
  - concede is now two-tap in every mode;
  - narrow-phone HUD names no longer truncate;
  - the Workshop and share views open at the top.

![Cue tiers](update-v7/screenshots/cues-tiers.jpg) ![Balls](update-v7/screenshots/balls-before-after.jpg)

## Audio

Full before and after tables: `docs/AUDIO_PRODUCTION_NOTES.md`.

- **Mix:** rebuilt so phone speakers carry it. The energy above 300 Hz went from 10–18% to 24–54% per track, with less sub-bass and mud, gentle saturation, and a 3 kHz dip under match music to leave room for ball sounds. Loudness stays at −16 LUFS, all seams pass, and mono loss is ≤0.25 dB.
- **Arrangements:** richer piano and bass voices, plus counterlines and fills in After the Break, Chalk Lines and Find the Angle.
- **New Ranked Night theme:** C minor, 92 BPM, 88.7 s, five sections. It plays on the Ranked screen and in Ranked racks.
- **Effects:**
  - ball clacks have less piercing top modes, and soft and hard contacts now sound different;
  - cushions (10% → 44% above 300 Hz) and pockets (1.4% → 15%) are now audible on phones;
  - cue strikes are reshaped.
- **Breaks:** a dense break no longer clips. The worst peak at maximum effects volume went from +0.4 dBFS (2 of 12 simulated breaks clipped) to −2.1 dBFS (none clipped).
- **Velvet:** her speech band sits 19–22 dB above every ducked track.

## Performance

At 4× CPU throttle, headless Chromium, 390×844 at DPR 2:

| Measure | Before | After |
|---|---|---|
| Break frame interval p95 | 33.3 ms | 16.8 ms |
| Aim frame interval p95 (landscape) | 33.3 ms | 16.7 ms |
| Idle aim JS work, median | ~1.0 ms | 0.1 ms |
| Idle canvas commit time (2 s trace) | 1,542 ms | 432 ms |
| Idle canvas draw calls per 30 frames | 1,350 | 0 |
| Pot predictor, worst frame | 3.4 ms | 1.8 ms |
| Long tasks over 50 ms | — | none |

- **Redraws:** the table redraws only when something changes. The static table is handed to the browser as an image.
- **Pot predictor:** time-sliced at 1.5 ms per frame, restarted on any aim, spin or table change, and skipped while the aim is still sweeping. It agreed with the full synchronous check on 144 of 144 shots, so it never shows a stale green.

The 33 ms p95 reproduced with the V6 build and is gone in V7 under the same conditions.

## Release checks

- **Tests:** `tsc` clean, vitest 225/225.
- **Builds:** the hosted build (`npm run build`) and the single file (`release/rackside-mobile.html`, 10.9 MB) both succeed.
- **Portable file, opened from disk:**
  - interactive in 364 ms, with no network requests and no errors;
  - menu, match and Ranked themes all play;
  - voice-over decodes;
  - a quick rack and the Ranked screen work.
- **Routes rechecked in the browser:** Launch→Rack, Play→Ranked→Results→Play next, Results→Turning Point→Back, and Play→Workshop→Share.

## Known limits

- **Ranked ceiling:** AI strength flattens above level 7, so the strongest calibrated opponent is about 1155. Diamond and Master are reached by consistently beating the top profiles, with the real odds shown. Holding Master needs about an 88% win rate against them. In simulation an expert climbs steadily but slowly (about 1290 after 80 racks). Raising this needs stronger AI decision-making or real player data, not adjusted numbers.
- **Calibration anchor:** the level-3 mean is pinned at 760. This is a modelling assumption to revisit with human results.
- **Audio:** judged by measurement only, so a listening pass on headphones and a phone speaker is still due. The six stingers were not redesigned.
- **Idle frames:** the animation loop still runs while aiming, so the browser re-uploads the canvas each frame even when nothing is drawn. Pausing the loop when idle is a follow-up.
- **Workshop codes:** guaranteed to verify only on the same physics version. Older codes fail import cleanly if the physics changes.
