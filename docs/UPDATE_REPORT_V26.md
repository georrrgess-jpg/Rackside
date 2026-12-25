# V26 update report: the AAA polish pass

**Goal:** lift every part of Rackside (playability, animation, menus, rewards, audio, stability) toward the polish of a top-tier mobile game.

**How it was built:**
- **Audit:** 7 parallel auditors went over the live game and logged 120 findings.
- **Plan:** a planner split them into 8 workstreams with disjoint file ownership (`docs/PLAN_V26.md`).
- **Build:** each workstream had a build agent, an adversarial verifier that checked it in the live app, and a fix pass.
- **Polish:** two whole-game critics, grouped fix agents and an integrator ran a final round.

## What changed for the player

### The match: flow, input and moments (A, B, C)
- **Clear felt.**
  - Praise pops at the pocket the moment a ball drops, and is gone before you aim.
  - Rival quips are speech bubbles on the rival's nameplate.
  - The streak is a flame chip in your nameplate.
  - Coach tips sit in the status band.
  - Nothing covers the cue ball or the pockets while you aim.
- **The 8-ball moment.**
  - When the 8 drops you get a gold pocket flash, a short hit-stop, and "8 down…".
  - The banner follows in about 0.2 s.
  - An early 8 or wrong pocket gets an instant stamp.
- **Fouls explained where they happen.** A foul stamp shows a title and a reason ("SCRATCH · Cue ball potted"), the pocket flashes red, and a ball-in-hand chip appears on the right side.
- **Break.** The break gets a hit-stop, an impact burst, its own sound and haptic, and a speed chip ("Golden break", "Big spread").
- **Spin picker.** Tap the spin ball to open a large picker:
  - the tip marker follows your finger relatively, with no jump on touch-down;
  - it snaps to centre;
  - it has quick chips for Centre, Follow, Draw, Left and Right;
  - the aim updates live.
- **Power strip.** It sits in the thumb zone, and full power is now a 240–320 px pull on every phone (it was 182–615 px). Shoot mode draws the cue at the set power, and the backswing is 0.2 s or less.
- **Compact HUD on short phones.** It gives the table more room, and the fine-aim wheel is wider.
- **Rival turns.** The rival's ball in hand glides into place, and the rival's cue settles with small human corrections instead of snapping round.
- **Speed-up and turns.** Speed-up latches on one tap ("3× · tap to stop"). The status line is never blank. Your turn coming back gets a pulse and a cue sound.
- **Rack banner.** A new rack banner plate shows the portrait and chips, and the rack-in animation plays at the start of each rack.
- **Table visuals.** The table has pocket seams, contact sparks and a lamp-lit bake. The shot cam eases in on clutch slow motion. The called-pocket badge and the illegal-target ✕ are redrawn.
- **Pause sheet.** It has a header, quick toggles (Sound, Music, Guide) and a danger zone, and it fits at 320x568 and in landscape.

### Results and rewards (D, F)
- **Results.**
  - The hero is visible from the first frame, and one director sequences the whole reveal.
  - It tells the match story, itemises the payout, and shows a progress bar toward your next level reward.
- **Reward stage.** One shared stage (cards, bursts, wallet count-ups) powers level-ups, unlocks, the Champion moment and chest rewards, so every payoff feels the same high quality.
- **Level rewards.** Levels 2–17 now each pay a reward, with a preview of the next one. Claiming quest XP settles levels at once.
- **Daily chest.** It opens in two steps, with shared chest art. Claims get coin flights, a streak reveal, sounds and haptics.
- **Ranked.**
  - The screen is restructured, and short landscape no longer clips.
  - A chest or reward level-up can't be lost by closing the sheet.
  - Ball thumbnails are cached.

### Menus, navigation and shell (E, G)
- **Club, Career and collection.**
  - Club Goals is an actionable list, with a trophy cabinet.
  - Rival Files lose the giant padlock, and their Play and Back buttons are always visible.
  - Career layout is fixed, in landscape too.
  - Buying from a collection stays in the sheet.
- **Navigation motion.**
  - Tab switches are directional, with no double exposure.
  - Taps answer on the first frame.
  - Sheets get animated exits and swaps.
  - A sliding selection pill marks the active segment.
- **Title and loading.** The title flows into Home, toasts never truncate, and a cheaper nav lens is used.
- **Idle and calm.** Idle prewarm work waits for real idle time, and calm mode stops all infinite animations once you've been idle.

### Audio, haptics and the first session (H)
- **Audio.** New sound cues: rolling, ratchet, detents, aim lock, the break, turns, praise tiers, coins, tallies, the XP fill, level-up, rank-up, chests, equip, purchase, sheets, and music tone changes. Pockets and collisions now pan across the stereo field.
- **Haptics.** One haptics module with named patterns for the strike, break, pot, the 8, fouls, wins and rewards.
- **First session.**
  - A soundtrack offer appears on first run.
  - The tutorial copy is fixed: it no longer promises a missing green line.
  - Fine aim is taught, coach tips no longer cover the table, and a tutorial-done sheet closes it out.

## Verification (V26a, artifact Version 52)
- **Types and tests:** tsc clean; vitest 1210/1210 in 75 files (up from 1067).
- **Release size:** 15,613,099 bytes, +227 KB over V25, under the 16,000,000-byte limit with about 387 KB of headroom.
- **Smoke tests:** load, Home, a practice match with a real shot, then Shop, Ranked, Locker and Club, at 390x844, 320x568 and 844x390. 0 console errors.
- **Full layout sweep (660 states):** running on V26a; results go in the critic-round section below.

## Left for later
- Rank-up takeover and placement drumroll (META-07).
- After Hours win reward card.
- Converting the remaining sheets (shop.ts, afterhours.ts, tours.ts, breaklab.ts) to `dismissSheet`.
- Cue Studio collapse on small phones.
- Ball highlight offset toward the nearest lamp.
- Removing two unused tutorial voice clips (about 82 KB).
- Some timing re-measures that agents ran out of time for.
- The 15 findings the planner deferred, listed in `docs/PLAN_V26.md`.

## Critic round (V26b, artifact Version 53)
Two whole-game critics, one on the match and one on everything else, played the merged build and logged 19 findings (8 major). Four fix agents, each owning a disjoint group of workstream files, and an integrator closed them.

**Fixed:**
- **Match:**
  - The rack no longer shows, vanishes and re-racks behind the rival intro card.
  - The ball-in-hand chip no longer hides under the tray balls.
  - When the rival wins, the rack banner no longer shows an empty speech slot.
  - The early-8 stamp no longer sits on the banner.
  - The spin picker no longer hides the aim line.
- **Results:**
  - The level-up jingle and haptic play once.
  - The director recovers after a story scene.
  - Queued sheets have no dead time between them.
- **Menus and Ranked:**
  - The landscape Settings rows are fixed (the "Shot control" label had stacked one letter per line).
  - Ranked in short landscape fits.
  - Toasts and swapped sheets keep their full text and close button.
- **Audio:** the shop purchase, rank-up and placement cues are wired to their own sounds.
- **Layout sweep tooling:**
  - Screen-reader-only labels (the compact HUD's icon keys) are no longer flagged as clipped.
  - A side panel laid out beside the content (the landscape Career "Up next" panel) is no longer flagged as a covering bar.

**Verification:**
- tsc clean; vitest 1219/1219.
- Release 15,621,962 bytes (+236 KB over V25).
- Deep smoke at 390x844, 320x568 and 844x390, with 0 console errors.
- **Full layout sweep, 660 states:**
  - V26a had 84 flags: 48 clipped-x, 33 covering bars and 3 text overlaps.
  - V26b has no clipping or overlap left. The only flag left was the landscape Career side panel, which is intentional (it sits beside the content; screenshot checked).
  - With the sweep's side-panel rule fixed, a landscape re-run of that panel and its cup sheets (17 states) returns 0 flags.

## V27 finishing round (artifact Version 54)
Four timeboxed agents, on the same disjoint file groups, then an integrator. They cleared the leftovers above.

- **Rank-up takeover and placement drumroll.**
  - On a rank-up, the old crest charges, cracks and splits apart. The new crest then slams in with a flash, rings, a burst and a haptic, a light sweep crosses it, and the rank name stamps in, all in about 1.2 s.
  - On placement, the rating counts up with a drumroll while a five-pip ladder lights each rank it passes, and the rank lands on the drum hit.
  - Skip and Reduced Motion show the end state.
- **After Hours win reward card.** A first win against Velvet pays out on the shared reward stage: rays and sparks behind her, a large reward card with Equip, and coins flying into the wallet.
- **Spin picker at the break.** When the full card would hide the target, it switches to a compact layout. The rack, ghost ball and cue ball stay visible at 320x568 and 844x390.
- **Small-phone footer.** The practice keys fit on one line at 320 ('Full', 'Undo').
- **Wrong-ball foul copy.** The stamp names the ball and its group ("Hit the 11, a stripe").
- **Results tally.** Your side counts your own pots, so it matches the Pots chip. Ranked at 320x568 gives the Play button its own space.
- **Lighter tab transitions.**
  - The wallet glide no longer forces a layout in the tap.
  - The outgoing screen's animation hold moves a frame later.
  - Far Shop shelves render lazily.
  - Career to Club is now mostly under 100 ms at a 4x CPU throttle.
- **Sound.**
  - A synthesized title sting (lamp hum, break crack, a warm chord).
  - Gentle per-venue ambience beds (rain, crowd, hum, wind) about 10 dB under the music. They respect the Sound, Music and "keep my music playing" settings.
  - Two unused tutorial voice clips are removed (82 KB).

**Verification:**
- tsc clean; vitest 1242/1242 in 79 files.
- Release 15,530,658 bytes, smaller than V26b.
- Deep smoke at 3 sizes with 0 console errors.
- Full layout sweep: 660 states, 0 issues.

**Still open:**
- Shop "bought" flip in place (META-12).
- Cue Studio panel collapse at 320x568.
- One Club to Shop render task of about 100 ms at 4x.
- Ball highlight offset toward the nearest lamp.

## V28 mini round (artifact Version 55)
Two agents with a 25-minute timebox; the lead verified.

- **Shop "bought" in place.**
  - A purchase flips the open product sheet to Owned or Equipped in place: a stamp, a coin burst, and a shine sweep for cues.
  - The cards behind it update without a full re-render flash, and the scroll position is kept.
- **Product sheet.** It opens on the first frame with a static skeleton, then the art fades in about 16–50 ms later. The spring is faster.
- **Cue Studio at 320x568.** The preview collapses to a cue strip, so the editor panel grows from 203 to 301 px and Forge stays visible.
- **Tour route strip on Results.**
  - A 3-stop route with venue thumbnails, this rack's pips, the current stop lit, and the next stop named.
  - An animated Tour total bar.
  - Scoring rules tucked into a collapsible section.
- **Locked Tours.** The wall of locked cards becomes one featured "closest to opening" card with XP progress bars, plus a compact "N more Tours" row. With nothing open, the page shrinks from about 2,476 px to 740 px.
- **Versus face-off plates.** Two facing player plates with a brass VS stamp, and the shared table cue shown underneath.

**Verification:**
- tsc clean; vitest 1248/1248 in 81 files.
- Release 15,553,066 bytes.
- Deep smoke at 3 sizes with 0 console errors.
- Full layout sweep: 660 states, 0 issues.

**Known follow-ups:**
- After a purchase, the Shop category tiles' "N to buy now" counts refresh on the next Shop render, not instantly.
- The Club Nights locked wall is unchanged (it lives in `screens.ts`, outside this round's files).
