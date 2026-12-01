# Rackside major update: report

Branch `claude/magical-dirac-de545t`. This report covers the update from the release state described in `docs/GAME_BRIEF_FOR_CHATGPT.md` (baseline) to this build. Before/after comparisons are in `docs/update/compare/`; the full after-set is in `docs/update/screenshots/`.

## What changed

### Content (counts verified by `tests/content.test.ts`)

| Content | Before | Added | Total now |
| --- | ---: | ---: | ---: |
| Venues | 4 | 6 (Night Market, Skyline Arcade, Rainline Station, Glasshouse, Meridian Hall, Crown Room) | 10 |
| AI rivals | 7 | 18 (three per new venue) | 25 |
| Catalog cue finishes | 6 | 30 (18 coin, 6 rival signature, 6 technique gold) | 36 |
| Academy drills | 8 | 16 | 24 |
| Cups | 2 | 6 (Market Open, Arcade Double, Rainline Classic, Glasshouse Open, Meridian Masters, Crown Final) | 8 |
| Decor sets | 0 | 6 (felt + room piece each, earned by completing a new venue) | 6 |
| Technique tracks | 1 (bank badges) | 5 (Clean Run, Safety Craft, Cushion Escape, Combo Pot, Closeout) | 6 |
| Career levels | none | 13, from lifetime XP | 13 |

Legacy content, IDs, prices and earning routes are unchanged (House Maple free, Club Colors 200, Trophy Shelf 300, Brass Ferrule 240, Wall Sign and Rooftop Brass rules, original venue gates 0/160/420/900). Legacy Brass parts, felts, sign and shelf are counted separately from the 36 cues.

**Rivals play differently, not just better.** Profiles vary aim error, look-ahead depth, position weight, safety threshold and tries, bank preference, spin, power, and two new behaviors: thin-cut avoidance (Jules, Beck, Imani) and combination shots (Remy), which the AI now generates and verifies with the real simulator. Every card shows one or two of these tendencies.

**Drills are proven solvable.** `scripts/solve-drills.ts` searches the live simulator and judge for a solution to every drill and stores it in `src/game/witnesses.json`. Tests replay every stored solution through the same judge (24 of 24 pass) and confirm a miss fails. Each drill is labeled relaxed (still clears one fine-aim tap either side) or precise. New drill mechanics: ball in hand behind the line (Kitchen Start), calling the 8 (Pocket Choice, Pressure Finish), a two-shot pattern (Two-Ball Pattern), cushion-specific kicks, two distinct cue-ball cushions (Two-Rail Route), cue-ball cushion after the pot (English Exit), hide-behind with a verified blocked line, and red avoid zones (Corner Cut). Follow Window originally solved with draw; the ring was moved so only real follow clears it.

**Cups** support stages: a one-rack semifinal then a best-of-three final (Arcade Double, Glasshouse Open, Meridian Masters), best of three, and best of five (Crown Final). Guide caps and the 45/60 s shot clocks are shown before entry. A semifinal loss ends the attempt and keeps rack awards; re-entry starts a new series with new rack IDs.

### Economy and progression (`src/game/data.ts` ECONOMY, verified by `tests/economy.test.ts`)

| Event | Before | Now |
| --- | --- | --- |
| Eligible win | 100 coins, 60 XP | 125 coins, 60 XP |
| Eligible completed loss | 60, 40 | 75, 40 |
| First Academy clear | 40, 20 | 50, 25 |
| First cup title | 120 + trophy | 180 + trophy |

Pacing anchors pass as written: two wins = 250 coins; three losses = 225 coins / 120 XP; four losses = Rooftop at 160 XP with 300 coins; one drill + one win + two losses = 165 XP / 325 coins. The early-8 rule (two finished turns or four legal shots) is unchanged.

Rough length of a full career by XP alone (rack XP plus the 600 XP available from first drill clears):

| Path | XP per rack | Racks to Crown Room (3,150 XP) |
| --- | ---: | ---: |
| Mostly wins | 60 | about 43 |
| Even mix | 50 | about 51 |
| Mostly losses | 40 | about 64 |

During the final 420 and 450 XP gaps (seven or eight wins), each venue offers three new rivals with first-win tracking, one signature cue, three coin cues priced at 3 to 11 racks of income, two or three drills and a cup. These numbers are calculations, not measured play sessions.

New systems: lifetime-XP levels with the next venue named on Home; venue completion ledgers (rival first wins, cup title, drills) that grant a decor set once; per-rival win records; personal bests (best run, fastest win) shown only when they improve; a recommendation line on Home that suggests an untried rival, an affordable cue or the next drill.

### Interface

- **Navigation:** Play, Career and Club are persistent destinations on the bottom bar. Academy and Practice are one tap from Play.
- **Home:** slimmer room band, one leading action (Start rack, Resume rack or Continue career) with Quick Rack and Resume Cup kept separate, the level and next venue, then one goal line and one recommendation.
- **Career:** opens on the newest venue with a hero card, completion pill, venue chips, rival cards (tendencies, signature reward, New or Beaten state), a short cup card that opens a rules sheet, the next locked venue, and an all-venues list collapsed by default. Play Rival is sticky.
- **Club:** a Cue Locker with a sticky selected-cue card holding its single action (Equip, Buy, Show me, View goal), All/Owned/Shop/Earned filters, a collection count, and shelves by venue plus technique finishes. All 36 cues are drawn in code from data, with distinct inlays (bands, mosaic, circuit, leaf, chevron, dots, wave, rings, diamond, crown, stripe), and the same inlay renders in matches. Decor shows felts with a Classic Teal fallback, room pieces and set progress. Trophies covers technique tracks, all 8 cup trophies and records.
- **Academy:** drills grouped into Cue skills, Position, Defense and Patterns, with Continue and Practice cards, venue gates and precision labels.
- **Results:** payouts first, then one feature card (new reward, new venue, cup title, level up, or next venue), a "What moved" disclosure (cup progress, goal, tracks, records, first rival win), Next rack, one context action, and Career/Home links.
- **Settings:** grouped into Controls (with a live description of the shot mode), Display, Audio and Save. Import and Reset ask for confirmation, and Reset offers a backup export first.

### Table feel

- Fouls, safeties, group assignment and drill feedback now appear in the reserved status slot outside the felt, never over the table.
- A turn badge (Your turn / Rival's turn) and a remaining-group count are in the scoreboard.
- Ball in hand shows a red ghost where your finger is whenever that spot is illegal and the cue ball snapped elsewhere.
- Pacing is shorter after a pot (0.45 → 0.28 s), a miss (0.55 → 0.40 s) and a foul (1.0 → 0.8 s). A Rival pace setting (Quick/Normal) shortens the AI's thinking pause and cue sweep; tap still skips. None of this changes simulation or adjudication.
- The offline cache version was bumped so returning players receive the new build.

## Measurements

Environment: Linux container, headless Chromium (Playwright), mobile emulation 390×844, production build, software rendering. Same scripts before and after.

| Scenario | Before (p50 / p95 frame interval) | After |
| --- | --- | --- |
| Aim, normal CPU | 16.7 / 16.8 ms | 16.7 / 16.8 ms |
| Busy break + settle, normal CPU | 16.7 / 16.8 ms | 16.7 / 16.8 ms |
| AI turn, normal CPU | 16.7 / 16.7 ms | 16.7 / 16.7 ms |
| Aim, 4× CPU throttle | 16.7 / 33.3 ms | 16.7 / 16.8 ms |
| Break + settle, 4× CPU throttle | 16.7 / 33.3 ms | 16.7 / 16.8 ms |
| AI turn, 4× CPU throttle | 16.7 / 33.3 ms | 16.7 / 16.8 ms |
| Main-thread tasks ≥ 50 ms during play | 0 (portrait) | 0 |
| Aim input → next drawn frame | not measured | 16.6 ms median, 17.8 ms p95 |
| AI think time per decision (spread over frames in 5 ms slices) | 15–25 ms median | similar; combo profiles add candidates |

Build sizes: hosted JS 68 KB gzip (was 51 KB), single-file `release/rackside-mobile.html` 1.35 MB (was 695 KB, target about 2 MB), art 717 KB across 45 images (30 new).

## Test evidence

- **Automated:** 105 tests passing (was 71): physics, rules, AI, guide, economy and saves (now including staged cups, signature cues, tracks, closeout, ledgers, levels, v2→v3 migration and a legacy mid-shot rack), 24 drill witnesses, and content validation (counts, unique IDs, references, gates, cup conditions, art present).
- **Browser runs, all passing:**
  - Fresh rack to results (+125/+60, four tracks moved).
  - Kitchen Start, Pocket Choice, Two-Ball Pattern, English Exit and Stop Line cleared through the real controller (+50 each).
  - Crown Final starts against Cass with the Pro guide; Arcade Double starts against Remy.
  - Rotation mid-roll keeps the rack and resolves the shot once.
  - Rotation mid-pull, sideways flick, touchcancel and a second finger during a pull never fire an extra shot.
  - HUD taps never move aim.
  - Reload mid-roll resumes and judges exactly once.
  - Save export from the hosted build imports into the single file, and re-import does not multiply anything.
  - The single file makes zero network requests from `file://`.
- **Layout sweep:** 320×568, 360×800, 390×844, 412×915, 430×932, 568×320, 844×390, 932×430 and 1280×800, right- and left-handed. The full table is visible, no control is off-screen or over the felt, and menu primary actions are visible at 320, 360 and 412 widths with large balances.

## Known gaps

- **Not tested:** physical phones, Safari/WebKit, Firefox, enlarged browser text, real audio on Safari and a long thermal session. Only headless Chromium is available here.
- **Untuned difficulty:** the 18 new rival profiles are ordered by aim error and style but have not been calibrated against human players.
- **No live site:** GitHub Pages is still not enabled for the repository, so there is no live URL (see README → Deploy).
