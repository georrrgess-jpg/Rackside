# Rackside v2: what changed and what the game contains

Rackside is a finished, playable mobile-first 2D 8-ball pool game for the web, written in TypeScript with Vite. The table is drawn on an HTML canvas and the menus are plain HTML/CSS. It has no server and no runtime dependencies. Repository `georrrgess-jpg/Rackside`, branch `claude/magical-dirac-de545t`, source commit `e130860`.

This brief describes the build after the major update. Screenshots are in `screenshots/`, before/after pairs are in `compare/`, and `00_overview.jpg` puts the phone screens side by side. All are listed at the end.

## What changed in this update

| Area | Before | Now |
| --- | --- | --- |
| Venues | 4 | 10 (Night Market, Skyline Arcade, Rainline Station, Glasshouse, Meridian Hall and Crown Room added) |
| AI rivals | 7 | 25 (three per new venue, each with a distinct style) |
| Cue finishes | 6 | 36 (18 coin cues, 6 rival signature cues, 6 technique gold cues) |
| Academy drills | 8 | 24, each with a stored, replay-tested solution |
| Cups | 2 best-of-three | 8, including two-round cups and a best-of-five final |
| Decor sets | 0 | 6 (a felt and a room piece per new venue) |
| Technique tracks | Bank badges only | 6 tracks with bronze, silver and gold tiers |
| Career levels | none | 13, from lifetime XP |
| Payouts (win / loss / first drill / first cup title) | 100+60 / 60+40 / 40+20 / 120 | 125+60 / 75+40 / 50+25 / 180 |
| Save format | v2 | v3, migrated automatically from older saves |
| Navigation | Buttons on Home | Persistent Play / Career / Club bar |
| Single-file mobile build | 695 KB | 1.35 MB |
| Automated tests | 71 | 105 |

### Gameplay and feel
- **Messages off the felt:** fouls, safeties, group assignment and drill feedback appear in a reserved status line outside the table, never over the felt.
- **Turn state:** a "Your turn" / rival's turn badge and a remaining-ball count sit in the scoreboard.
- **Ball in hand:** if your finger is on an illegal spot, a red ghost marks it and the cue ball snaps to the nearest legal spot.
- **Shorter pauses:** after a pot 0.28 s, after a miss 0.40 s, after a foul 0.8 s.
- **Rival pace setting:** Quick or Normal shortens the AI's thinking pause. Tapping still skips it.
- **New AI behaviours:** some rivals avoid thin cuts; one plays two-ball combinations, which the AI finds and checks with the real physics.
- **Cue designs at the table:** each cue's inlay pattern is drawn on the cue during play, not only in the menus.
- **Unchanged rules:** physics, rules, rack, guides and controls are the same. Visual and pacing changes never change shot results.

### Progression
- **Levels:** your level comes from total career XP. The next venue is always named with the XP still needed. Spending coins never lowers XP.
- **Venue completion:** each venue tracks beating each rival once, its cup title and its drills. Finishing a new venue grants its decor set once.
- **Signature cues:** the first eligible win over a venue's signature rival earns that rival's cue.
- **Technique tracks:**
  - Called Banks
  - Clean Run: best run of legal scoring shots in one visit
  - Safety Craft: a called safety that forces a kick or a foul
  - Cushion Escape: cushion first, then a legal shot
  - Combo Pot
  - Closeout: winning on a called 8
- **Track rules:** tracks count only player shots in racks that pay. A gold tier awards a cue.
- **Records:** best run and fastest win. They show only when improved.
- **Recommendation:** Home suggests one useful next step: an untried rival, an affordable cue, or the next drill.

### Interface redesign
- **Home (Play):** a slim room illustration, coins, XP and level, then one main button:
  - Start rack on a fresh save
  - Resume rack during a rack
  - Continue career otherwise

  Below it sit Quick Rack (plus Resume Cup when a cup is in progress), tiles for Academy and Practice, a next-venue card, one goal line and one recommendation.
- **Career:** opens on your newest venue. It shows:
  - a large venue picture with a completion count;
  - buttons to switch between open venues;
  - rival cards with play-style tags, the signature reward, and a New or Beaten mark;
  - a cup card that opens a rules sheet;
  - the next locked venue;
  - a collapsible list of all venues.

  A "Play [rival]" button stays at the bottom.
- **Club:** four tabs.
  - **Cue Locker:** the selected cue sits at the top with its one action. Filters (All, Owned, Shop, Earned), a collected count, and shelves for each venue plus the technique cues.
  - **Decor:** felts with a one-tap return to the default teal, room pieces, and progress on each decor set.
  - **Goals:** pin one goal at a time.
  - **Trophies:** technique tracks, all 8 cup trophies and your records.
- **Academy:** drills grouped into Cue skills, Position, Defense and Patterns, with Continue and Practice cards. Each drill is labelled relaxed or precise.
- **Results:** coins and XP first, then one featured item (new reward, new venue, cup title, level up, or next venue). A "What moved" list holds cup progress, goal progress, track changes, records and first wins. Then Next rack, one relevant extra action, and links to Career and Home.
- **Settings:** grouped into Controls, Display, Audio and Save. Import asks for confirmation, and Reset offers to export a backup first.

## What the game contains now

### Core 8-ball
- **Table and physics:** a fixed 880×440 table (2:1) with six pockets and angled pocket jaws. The physics is deterministic, so the same shot always plays out the same way. It models draw, stun and follow, and side spin on cushion rebounds.
- **Rules:**
  - golden break (the 8 on a legal break wins), and the 8 is respotted if the cue ball also drops;
  - open table, then solids or stripes;
  - fouls give ball in hand;
  - a called safety, with the house rule that an open table stays open after a safety;
  - the 8 must go in the called pocket;
  - banks count only off a real cushion, never a pocket jaw.
- **Controls:**
  - drag on the table to aim, with fine-aim buttons and a spin picker;
  - shoot by pulling the power strip and releasing, or set power and press Shoot;
  - Safety, Call bank, and Full, Short or Pro aim guides;
  - left- or right-handed layouts, and keyboard support.
- **Orientation:** matches and drills play in portrait or landscape. Home stays upright on phones and shows a "turn your phone upright" card when sideways.

### Modes
- **Quick Rack:** free, from Home.
- **Career:** choose a venue and a rival.
- **Academy:** 24 drills.
- **Practice:** a free table with no rewards.
- **Cups:** 8, free to enter.

### Venues and rivals

| Venue | XP to open | Rivals (style) | Cup |
| --- | ---: | --- | --- |
| Neighborhood | 0 | Mia (steady), Jay (bank gambler) | none |
| Rooftop | 160 | Noor (defender) | none |
| Harbor | 420 | Dex (banker), Ines (tactician) | Harbor Cup: best of 3 vs Ines |
| Championship | 900 | Vale (shotmaker), Rook (champion) | Championship Invitational: best of 3 vs Rook, Short guide, 45 s clock |
| Night Market | 1,200 | Tessa (direct, soft), Cam (early banks), Jules (two-ball planning, avoids thin cuts) | Market Open: best of 3 vs Jules |
| Skyline Arcade | 1,530 | Ellis (aggressive cuts), Remy (combinations), Kit (position play) | Arcade Double: 1 rack vs Remy, then best of 3 vs Kit, Short guide |
| Rainline Station | 1,890 | Beck (long straights), Sena (stun position), Mack (kicks and safeties) | Rainline Classic: best of 3 vs Mack, Short guide, 60 s clock |
| Glasshouse | 2,280 | Ari (soft leaves), Lin (draw), Cleo (two-way shots) | Glasshouse Open: 1 rack vs Lin, then best of 3 vs Cleo, Short guide |
| Meridian Hall | 2,700 | Niko (rail patterns), Avery (safety traps), Sol (run-outs) | Meridian Masters: 1 rack vs Avery, then best of 3 vs Sol, Short guide, 45 s clock |
| Crown Room | 3,150 | Rowan (position banks), Imani (tight safeties), Cass (grandmaster) | Crown Final: best of 5 vs Cass, Pro guide, 45 s clock |

### Levels

| Level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Total XP | 0 | 80 | 160 | 280 | 420 | 640 | 900 | 1,200 | 1,530 | 1,890 | 2,280 | 2,700 | 3,150 |

### Economy

| Event | Coins | XP |
| --- | ---: | ---: |
| Win | 125 | 60 |
| Completed loss | 75 | 40 |
| First clear of a drill | 50 | 25 |
| First cup title (on top of rack pay) | 180 + trophy | 0 |
| Practice, repeat clears, conceded racks | 0 | 0 |

An early-8 loss pays only after you've finished 2 turns or made 4 legal shots in that rack. Coins buy cosmetics only. Every cue plays identically.

### Academy (24 drills)
- **Cue skills:** Straight In, The Cut, Bank Shot, Combination, Corner Cut, Double Tap, Kitchen Start, Long Bank
- **Position:** Draw Back, Follow Through, Pace Check, Stop Line, Draw Window, Follow Window, Two-Rail Route, English Exit
- **Defense:** Safety Leave, Kick Around, Cushion First, Hide Behind, Kick and Leave
- **Patterns:** Pocket Choice, Two-Ball Pattern (two shots), Pressure Finish (Pro guide)

New drills open with their venue. Retries are free and reset the layout.

### Club
- **Cues (36):**
  - **Legacy:** House Maple (free), Club Colors 200, Dusk Stripe 350, Harbor Teal 450, Midnight Ebony 600, Championship Gold 800.
  - **Night Market:** Lantern Ash 325, Mint Tile 500, Afterhours Rose 700.
  - **Skyline Arcade:** Violet Circuit 400, Arc Jade 600, High Score 825.
  - **Rainline Station:** Enamel Line 475, Platform Walnut 700, Midnight Signal 950.
  - **Glasshouse:** Fern Inlay 550, Greenhouse Pearl 800, Honeyglass 1,075.
  - **Meridian Hall:** Compass Oak 625, Blue Meridian 900, Copper Chime 1,200.
  - **Crown Room:** Satin Onyx 700, Palace Thread 1,000, Crown Pearl 1,350.
  - **Signature (first win over the rival):** Market Mosaic (Jules), Circuit Break (Kit), Signal Brass (Mack), Glasswing (Cleo), Meridian Inlay (Sol), Crown Standard (Cass).
  - **Technique gold:** Brass Angle, Six String, Soft Lock, Rail Runner, Relay Stripe, Last Light.
- **Decor:**
  - **Legacy:** felts Classic Teal, Dusk Plum and Harbor Night; Wall Sign; Trophy Shelf; Rooftop Brass set.
  - **Decor sets (felt and room piece):**
    - Market Tile Set: Market Jade felt, tile wall plaque
    - Skyline Set: Arcade Indigo felt, backlit geometric sign
    - Rainline Set: Station Teal felt, enamel station clock
    - Glasshouse Set: Canopy Green felt, botanical wall panel
    - Meridian Set: Meridian Blue felt, copper instrument plaque
    - Crown Set: Crown Burgundy felt, lacquer trophy surround

### Saving and builds
- **Saving:**
  - The save is versioned and keeps a last-known-good backup.
  - A shot is saved at cue contact, and reloading mid-roll finishes that shot exactly once.
  - Every rack pays only once.
  - Export/Import moves progress between the hosted site and the phone file.
- **Hosted build:** `npm run build` creates a PWA that works offline. Its GitHub Actions workflow builds and tests successfully but can't deploy until GitHub Pages is enabled in the repository settings.
- **Phone file:** `npm run build:artifact` creates `release/rackside-mobile.html`. It's self-contained and works offline from a file.
- **Claude artifact:** a private playable copy at https://claude.ai/artifact/R7ccJr42hR6kDP4UVNhfbE.

## How it was verified
All checks ran in Chromium with phone emulation:
- **Tests:** 105 automated tests pass locally and on GitHub. They cover physics, rules, AI, aim guide, economy, saves and migration, all 24 drill solutions, and content checks.
- **Browser runs:**
  - Full racks pay correctly.
  - New drills clear through the real controls.
  - Cups start against the right opponent with the right guide.
  - Rotating, a second finger or a cancelled touch never fires an extra shot.
  - Reloading mid-shot resumes once.
  - Save transfer works between the two builds.
- **Layout:** passes at nine screen sizes from 320×568 to 1280×800, with both left- and right-hand controls.
- **Smoothness:** 60 fps, with aim reaching the screen on the next frame. With the processor slowed 4×, the worst frames are 16.8 ms (was 33 ms).
- **Not tested yet:** real phones, Safari and Firefox.

## Screenshots

| File | What it shows |
| --- | --- |
| `screenshots/01_home_first_launch.jpg` | Home on a fresh save: Start rack, First lesson, Academy and Practice tiles, next venue, bottom navigation |
| `screenshots/02_home_progressed.jpg` | Home mid-career: level 5, Continue career, Quick Rack, next venue progress, pinned goal |
| `screenshots/03_career.jpg` | Career: venue picture with completion count, venue buttons, rival cards with styles and New/Beaten marks, Play button |
| `screenshots/04_cup_entry.jpg` | Cup rules sheet: format, guide limit, clock, free entry, title prize |
| `screenshots/05_academy.jpg` | Academy grouped by skill with Continue and Practice cards |
| `screenshots/06_club_cues.jpg` | Cue Locker: selected cue with Buy action, filters, 2/36 collected, shelves by venue |
| `screenshots/06b_club_goals.jpg` | Goals: pinnable goals including technique tracks and venue completion |
| `screenshots/06c_club_trophies.jpg` | Trophies: technique tracks with tiers, cup trophies, records |
| `screenshots/07_academy_drill.jpg` | A drill in play: drill card, target pocket, guide |
| `screenshots/08_lesson_cleared.jpg` | Drill cleared: +50 coins, +25 XP, Next drill |
| `screenshots/09_match_portrait_break.jpg` | Portrait rack at the break with turn badge and status line |
| `screenshots/10_match_portrait_midrack.jpg` | Portrait mid-rack with group balls and remaining count |
| `screenshots/11_match_landscape.jpg` | The same rack in landscape |
| `screenshots/12_settings.jpg` | Settings grouped into Controls, Display, Audio and Save |
| `screenshots/13_rules_card.jpg` | Rules card over a landscape rack |
| `screenshots/14_results.jpg` | Results: +125/+60, level-up card, What moved, Next rack |
| `screenshots/15_desktop_home.jpg` | Desktop Home as a centred column |
| `screenshots/16_desktop_match.jpg` | Desktop rack |
| `compare/*.jpg` | Before/after pairs: Home, Career, Cue Locker, Academy, Results, portrait and landscape match, Settings |
