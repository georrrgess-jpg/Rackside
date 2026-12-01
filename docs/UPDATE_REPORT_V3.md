# Rackside V3 update: report

Branch `claude/magical-dirac-de545t`. This covers the V3 pack: an original soundtrack and effects, four new venues, Club Nights, Shot Review and Table Trim. Screenshots are in `docs/update-v3/screenshots/`. The V2 report (`docs/UPDATE_REPORT.md`) still describes everything that existed before.

## Content (counts checked by `tests/content.test.ts`)

| Content | V2 | Added | Total |
| --- | ---: | ---: | ---: |
| Venues | 10 | 4 (Corner Diner 280 XP, Vinyl Room 640, Ember Theater 3,600, Aurora Club 4,100) | 14 |
| AI rivals | 25 | 12 (Mara, Leo, Dani · Jae, Robin, June · Quinn, Sasha, Dante · Ren, Kira, Sloane) | 37 |
| Catalog cue finishes | 36 | 24 (12 coin, 4 rival signature, 4 cup title, 4 Club Night Gold) | 60 |
| Academy drills | 24 | 8 (Pocket Weight, Next in Line, Cut and Settle, Two-Beat Combo, Rail Breakout, Cover Shot, Long Route, Stay for the Eight) | 32 |
| Cups | 8 | 4 (Diner Open, Vinyl Sessions, Ember Invitational, Aurora Masters) | 12 |
| Club Nights | 0 | 8 Nights × 3 encounters | 8 / 24 |
| Table Trim | 0 | Classic + 12 (6 bought, 6 earned) | 13 |
| Career levels | 13 | 2 (3,600 and 4,100 XP) | 15 |
| Music tracks / effects | 0 / runtime synth | 6 tracks, 26 effects | 6 / 26 |

**No original gate, ID, price or unlock moved.** Corner Diner and Vinyl Room slot into the ladder at existing level thresholds (280 and 640 XP); Ember Theater and Aurora Club extend it after Crown Room. Venues are sorted by gate, so Career, Home and the "next venue" line follow the ladder automatically.

**Rivals play differently.** Each profile varies aim error, look-ahead, position weight, safety threshold and tries, bank preference, power and the thin-cut and combination behaviours. Examples: Mara rolls everything softly (power 0.84). Leo hits hard with almost no position play. Dani and Quinn prefer banks. Robin plays combinations. Sasha and Kira lean on safeties. Dante and Sloane look eight shots ahead. Every profile is distinct (test), but none has been tuned against human players.

**Drills and encounters are proven solvable.** `scripts/solve-drills.ts` now also solves all 24 Night encounters (multi-shot ones shot by shot from the resulting table) and stores the solutions in `src/game/witnesses.json`. Tests replay every stored solution through the live simulator and judge, confirm a clear miss fails, and check every setup is legal. Two new objective types were added: `breakout` (pot, the cue ball reaches the cluster, and the named ball ends at least 1.5 ball widths from every neighbour) and `sequence` (consecutive pots, optionally a called 8 and a final leave). Banks can now demand a leave ring and kicks a number of distinct cushions before contact. Tuning changes:
- Rail Breakout's cluster was nudged 1 unit apart because the first layout overlapped.
- Green Room 2 was moved to the other end of the table so it no longer duplicates Rail Breakout.

## Club Nights

- **Entry:** one entry on Play (Home tile), plus the Nights screen with an immediate Continue card and a compact list of best stars, prizes still unearned, guide cap and gate.
- **Run logic:** a Night sheet shows all three objectives with shot allowances. Each encounter starts from its own snapshot in the normal match UI. A single-shot objective with spare allowance resets and uses a shot on a miss; a multi-shot objective ends on its first failure.
- **Settled summary:** shown after each encounter, with the next encounter, Review last shot, or Leave (the run resumes later from the next encounter).
- **Skip:** asks for confirmation and scores zero. Previews of a single encounter are free practice with no rewards.
- **Rewards:** paid in a separate transaction keyed by Night and tier. They are 35 coins and 10 XP for Bronze, 60/15 for Silver and 90/25 for Gold, each once, so a first three-star run pays 185 coins and 50 XP. Bronze, then Silver, then Gold pays the same total. Repeats pay nothing; the best stars and the last result are recorded.
- **Gold cosmetics:** Counter Light, Warm Press, Exit Velvet, Prism Cap, plus the Harbor Pearl and Frostline trims.
- **Isolation:** Nights never touch technique tracks, cup titles, rival wins or rack stats (tested).

## Shot Review

The last player stroke is kept in memory only: the pre-shot table and the stroke. Review re-runs the deterministic simulator on a private copy and shows:
- the table with a cue-ball path and object-ball paths;
- power and spin;
- one factual line about first contact, pots and the cushions the cue ball used afterwards.

You can pause, slow it down or replay it. Reduced motion shows the static path at once.

It is offered from:
- Results after racks, cups and drills;
- the drill-miss sheet;
- each settled Night encounter;
- a Review button in Practice.

It refuses while a competitive rack is still live. A test confirms the source table, save and payouts are unchanged. Nothing is saved, and resumed mid-roll shots are never recorded twice, because recording happens only at a fresh cue contact.

## Table Trim

A new `trim` slot sits under Club → Decor, with Classic as the default. A save that names a missing or unowned trim falls back to Classic (tested).
- **What changes:** only the outer rail material, pocket caps and sight dots, inside the existing baked table layer. Cloth, cushions, pockets, geometry and hit areas are untouched.
- **Previews:** tiles and the selected-item card show a close-up of a corner rendered with the same `bakeTable` code the match uses, so preview and play match.
- **Buying:** the coin trims open with their venue: Satin Cherry 225, Copper Dot 375, Warm Walnut 525, Blue Enamel 650, Ember Lacquer 900, Midnight Nickel 1,150.
- **Earning:** each earned trim names its source and links to it.

| Earned trim | Source |
| --- | --- |
| Copperline | All three Corner Diner rivals |
| Soft Brass | Both Vinyl Room drills |
| Harbor Pearl | Gold at Harbor Verses |
| Velvet Edge | Ember Invitational title |
| Frostline | Gold at Last Light Trials |
| Northern Chrome | Aurora Club ledger |

## Audio

Six original tracks and 26 effects, all composed and synthesized in code by `scripts/audio/build.py`. No samples, libraries or AI audio services were used, and every random source has a fixed seed. Full provenance, arrangement maps and measurements are in `docs/AUDIO_PRODUCTION_NOTES.md`.

| Track | Context | BPM | Loop | Size | Integrated | True peak |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| After the Break | Menus | 82 | 93.7 s | 853 KB | −16.0 LUFS | −2.9 dBTP |
| Chalk Lines | Neighborhood, Rooftop, Harbor, Championship, Corner Diner | 78 | 86.2 s | 794 KB | −16.0 | −2.0 |
| Side A at Sunset | Market, Arcade, Rainline, Glasshouse, Vinyl, Ember | 86 | 89.3 s | 817 KB | −16.0 | −3.1 |
| Last Table Lit | Meridian, Crown, Aurora | 76 | 88.4 s | 815 KB | −16.0 | −2.0 |
| Find the Angle | Academy, Practice, Club Nights | 74 | 77.8 s | 722 KB | −16.0 | −3.4 |
| On the Hill | Cups | 92 | 93.9 s | 876 KB | −16.0 | −4.0 |

Effects total 129 KB:
- three cue strikes;
- five ball contacts;
- three cushions and a jaw;
- three pocket drops, including a weighted 8;
- four UI sounds;
- foul, clock and invalid;
- win, loss, unlock and cup title.

**Runtime (`src/audio/engine.ts`).**
- **Gain:** separate music, effects and ambience gains feed a master gain and a gentle bus limiter.
- **Unlock and background:** audio starts on the first pointer or key press. The game plays normally if the browser withholds sound. Output is suspended in the background and resumed on return.
- **Loops:** loop points come from a marker in each file, with the seam repair the producer specified.
- **Memory:** at most two decoded tracks are kept.
- **Context routing:** the same track continues across menu pages and resets. Fades happen only on real context changes. Results lowers the music bed instead of restarting it. A newer request always wins over an older one still loading, so two tracks never start together.
- **Stingers:** win, loss, unlock and cup title play over a short music dip.
- **Impacts:** sounds are binned by physical impact speed, with voice caps per family and overall. Variation comes from a counter, not gameplay randomness.

**Settings → Audio** has Music, Effects and Ambience sliders with live percentages, a master Sound On/Muted switch and a status line (waiting for a tap, blocked, background, playing). **Now Playing** lists all six tracks with context and loop length, a Preview button for each and credits.
- **Migration:** v3 saves keep their effects and ambience levels. Music starts at 55% unless effects were set to zero, in which case music stays at zero. A save with everything at zero becomes muted.
- **Offline:** the hosted build fetches every audio file once, in idle time, so the offline worker caches it (cache name bumped to `rackside-v3`). The single file embeds everything.

## Saves

Schema v4 adds `settings.music`, `settings.muted`, `nights` (best, tiers paid, plays, last result) and `nightRun` (a resumable attempt). Malformed Night data is dropped on repair. Earned items are granted idempotently from saved facts (titles, rival wins, drills cleared, Night tiers, ledgers), so older saves that already meet a condition receive the item on their next settled event. Migration is covered by tests and was also run in the browser from a v3 save.

## Measurements

Environment: Linux container, headless Chromium (Playwright), phone emulation at 390×844 and 844×390, DPR 2, production build, software rendering. Figures are frame intervals, p50 / p95.

| Scenario | Audio playing | Muted |
| --- | --- | --- |
| Aim, normal CPU | 16.7 / 16.8 ms | – |
| Break and settle, normal CPU | 16.7 / 16.7 ms | – |
| Aim, 4× CPU throttle | 16.7 / 16.7 ms | 16.7 / 16.8 ms |
| Break and settle, 4× CPU | 16.7 / 16.8 ms (JS work p95 4.3 ms) | 16.7 / 16.8 ms (JS p95 3.8 ms) |
| AI turn, 4× CPU | 16.7 / 16.7 ms | 16.7 / 16.7 ms |
| Landscape break, 4× CPU | 16.7 / 16.8 ms, one 50 ms long task | – |

| Single file (`release/rackside-mobile.html`) | Value |
| --- | --- |
| Size | 8.39 MB (audio about 4.8 MB, art 0.94 MB, as base64 inside the file) |
| Load from `file://` | DOM interactive at 235 ms; load event at 297 ms |
| First music | 281 ms from the first tap to the menu theme decoding and playing |
| Network requests | Zero |
| Memory | JS heap 86 MB after a rack with music |
| Flow | Menu theme to Chalk Lines on rack start, no decode failures |

The hosted JS is 117 KB gzip; the extra over V2 is mostly the small effects inlined as data URLs. The music files are separate assets.

## Test evidence

- **Automated:** 152 tests pass (V2 had 105). New coverage:
  - Night tier payouts: 185/50 once, cumulative tiers, idempotence, isolation from tracks, cups and rival wins, gates, trim grants.
  - All 24 encounter witnesses, plus a miss for each.
  - Earned trims and cues from saved facts; Classic fallback.
  - v4 audio migration and Night repair.
  - Shot Review isolation.
  - Updated content counts.
- **Browser runs, all passing:**
  - **Early Table:** all three encounters through the real controller (+185 coins, +50 XP), with a review of encounter 2.
  - **New cups:** all four start against the right opponent with the right guide and clock (Dani; Robin; Sasha with 60 s; Sloane with Pro and 45 s).
  - **New drill:** Two-Beat Combo cleared through the controller (+50).
  - **Migration:** a v3 save with mid-level settings migrated in the browser.
  - **Trim:** bought, equipped and rendered in a rack.
  - **Audio:** Now Playing previews; music routing from menu to table.
  - **Portable file:** no network and no errors.
- **Menu sweep:** 13 screens and sheets at:
  - 320×568, 390×844 and 844×390;
  - 390×844 with text at 150% and 200%;
  - 412×915 with text at 200%.

  Text scaling was emulated by enlarging every element's font while keeping layout width, as Android font scaling does. After fixes (wrapping settings rows, tiles, scrolling tabs, versus names, a fixed-size logo), no screen overflows sideways. At 200% some long display titles break inside a word. The only remaining flag is the intentionally clipped cue swatch.

## Known gaps

- **Nobody has listened to the audio.** This environment has no speakers. Every mix judgement (loudness, peaks, spectrum, the loop seam) was made from meters and waveforms. A listening pass on headphones and a phone speaker is still needed, especially for instrument tone and the music level against table sounds.
- **Only headless Chromium was tested.** That excludes physical phones, Safari/WebKit and Firefox, and so iOS audio unlock and background behaviour, codec quirks and thermal behaviour.
- **The offline worker's audio cache is untested end to end.** It only runs over HTTPS, and the local preview is HTTP, so the warm-cache code path compiles and runs but the cached-offline replay is unverified. The single file works offline.
- **Difficulty is untuned.** The 12 new rival profiles are distinct by design but uncalibrated.
- **Text scaling was emulated**, not done with a real OS font-size setting.
- **There is no live site.** GitHub Pages is still not enabled for the repository (see README → Deploy).
