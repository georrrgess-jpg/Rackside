# Rackside: what the game contains (handoff brief)

Rackside is a finished, playable mobile-first 2D 8-ball pool game for the web. It is written in TypeScript with Vite, draws the table on an HTML canvas, and builds its menus in plain HTML/CSS. It has no runtime dependencies or server. Repository: `georrrgess-jpg/Rackside`, branch `claude/magical-dirac-de545t`.

Screenshots from the current build are in the `screenshots/` folder next to this file. They are listed at the end of this brief with what each one shows.

## How it ships
- **Hosted web build** (`npm run build` → `dist/`) with a PWA manifest, icons and an offline service worker. A GitHub Actions workflow builds, tests and deploys to GitHub Pages; Pages still has to be enabled in the repo settings.
- **Single-file mobile build** (`npm run build:artifact` → `release/rackside-mobile.html`, about 695 KB). Everything is inlined (code, art, fonts) and it runs offline from a file.
- Commands: `npm ci`, `npm run dev`, `npm test`, `npm run build`, `npm run build:artifact`.

## Core gameplay
- **Table:** a canonical 880×440 table (2:1) with six pockets, cushions and angled pocket jaws. The physics doesn't depend on screen size.
- **Physics:**
  - Deterministic fixed 1/120 s steps, split so no ball moves more than 4 units per sub-step (prevents tunnelling).
  - Swept ball-to-ball contact, so object balls leave on the true ghost-ball line.
  - Separate sliding and rolling friction, which makes draw, stun and follow work.
  - Side spin changes cushion rebounds.
  - A seeded rack, so the same seed replays identically.
- **Rules ("Rackside 8-ball"):**
  - Break: legal or illegal. A golden break (8 down on a clean break) wins. 8 plus scratch on the break respots the 8.
  - Open table. Groups go to the first ball legally potted.
  - Fouls: scratch, no contact, wrong ball first, no rail after contact, shot clock (in cups only).
  - Ball in hand: behind the line after a break foul, anywhere after other fouls.
  - Called safety. House rule: the table stays open after a safety.
  - The 8 must go in the called pocket. An early 8, wrong pocket or foul on the 8 loses.
  - Banks count only off a real rail, not a pocket jaw.
- **Controls (touch, mouse, keyboard):**
  - Drag on the table to aim. Tapping the HUD never moves the aim.
  - Shoot by pulling the power strip down and releasing. Sideways flicks and rotating the phone cancel the pull without firing. An optional "Power + Shoot" mode has a slider and a Shoot button.
  - Fine-aim arrows (hold to repeat), a spin picker that resets after each shot, and tap-a-pocket to call the 8 or a bank.
  - Buttons for Safety and Call bank. Guide modes Full, Short and Pro (geometry only; the guide never simulates the shot).
  - Hold to speed up a rolling shot without changing the result.
- **Layouts:** portrait (table vertical) and landscape (table horizontal), left- or right-handed. Rotating mid-shot keeps the same rack and never fires a shot. Home is portrait-only on phones and shows a "turn your phone upright" card when sideways.

## AI rivals
There are seven original rivals. They all use the same physics and rules as the player and differ only in skill profile (aim error, look-ahead depth, position play, safety preference, bank preference, spin).

| Venue | Rivals |
| --- | --- |
| Neighborhood | Mia (steady), Jay (bank gambler) |
| Rooftop | Noor (defender) |
| Harbor | Dex (banker), Ines (tactician) |
| Championship | Vale (shotmaker), Rook (champion) |

The AI:
- lists possible pots and one-rail banks and estimates each one's chance;
- tests the best candidates with real physics simulation, up to 30 sims per decision;
- plays safeties when pots are unlikely, otherwise kicks;
- places the cue ball smartly with ball in hand;
- adds seeded aim and power error;
- thinks in 5 ms slices per frame so the game never stutters. Tap to skip its thinking pause.

## Modes and progression
- **Modes:** Quick Rack (from Home), Career (pick venue and rival), Academy (8 lessons), Practice table (free play, no rewards), and two cups: Harbor Cup and Championship Invitational, each best of three. The Championship Invitational caps the guide at Short and adds a 45 s shot clock.
- **Economy:** you start with 0 coins and 0 XP.

  | Result | Coins | XP |
  | --- | ---: | ---: |
  | Win | 100 | 60 |
  | Completed loss | 60 | 40 |
  | First clear of each lesson | 40 | 20 |
  | First cup win per venue | 120 bonus | 0 |
  | Repeats, practice, conceded racks | 0 | 0 |

  An early 8 loss only pays once you've finished 2 turns or 4 legal shots in the rack.
- **Venues open by total XP** (spending coins never closes one): Neighborhood 0, Rooftop 160, Harbor 420, Championship 900.
- **Academy lessons:** Straight In, The Cut, Draw Back, Follow Through, Bank Shot, Safety Leave, Kick Around, Combination. All are proven solvable by automated tests.
- **Club (cosmetics only, no pay-for-power):**
  - Cues: House Maple (free), Club Colors 200, Dusk Stripe 350, Harbor Teal 450, Midnight Ebony 600, Championship Gold 800.
  - Felts: Classic Teal (free), Dusk Plum 250, Harbor Night 350.
  - Trophy Shelf: 300.
  - Rooftop Brass set: Ferrule costs 240 coins, Chalk comes from clearing Bank Shot, Rail comes from 3 racks while the set is pinned.
  - Wall Sign: earned by finishing 2 racks while it's pinned. Applying it hangs it in the Home room art.
- **Goals:** pin one at a time; progress is kept when you switch.
- **Badges:** Bronze, Silver and Gold Bank (2, 5 and 10 called-bank pots).
- **Trophies:** cup trophies show on the Trophy Shelf.

## Screens
- **Home:** room art, coins and XP, pinned goal card, Play Rack or Resume Rack, Career, Academy, Club, Settings.
- **Career:** venue cards with XP bars, rival picker, cups.
- **Academy:** lessons grouped by venue, plus the practice table.
- **Club:** Cues, Decor, Goals and Trophies tabs.
- **Settings:**
  - Sound and ambience volume, guide mode, control type and side.
  - Haptics, reduced motion, quality, and an on-screen performance overlay.
  - Save export/import and progress reset.
- **Results:** outcome, coins and XP, next venue, goal progress, Play Again and one relevant action (Apply sign, Visit venue, Buy cue…).
- **Pause menu and rules card.** A one-sentence explanation appears after every foul.

## Saving
- **Format:** a versioned save in browser storage plus a last-known-good backup. Damaged or older saves are repaired.
- **Mid-shot:** the shot is saved at the moment of cue contact. Reloading mid-roll replays it and scores it exactly once.
- **Payouts:** every rack pays once only, even after refreshes or double taps.
- **Two copies of progress:** the hosted site and the single file keep separate progress. Export/Import moves it between them.

## Art, sound and performance
- **Art:** 15 original illustrations generated for the game (Home room, match backdrop, four venues, eight portraits, the Wall Sign), about 274 KB in total. Fonts are Barlow Condensed and DM Sans (open-licensed). Palette: deep plum and indigo, teal felt, turquoise progress bars, amber main buttons.
- **Balls:** painted pixel by pixel so stripes and numbers visibly roll under a fixed highlight.
- **Sound:** generated in code (no audio files).
- **Performance:** the table is drawn once on its own layer. In emulated testing it holds 60 fps.

## Testing status
- 71 automated tests (physics, rules, AI, lessons, economy, saves, aim guide), all passing locally and on GitHub.
- End-to-end runs in mobile-emulated Chromium covered: onboarding, purchases, cups, rotation, reload mid-shot, and seven screen sizes in both orientations.
- Not yet tested on real phones, Safari or Firefox.

## Adding content
All content (rivals, venues, lessons, items, goals, cups, prices) lives in `src/game/data.ts` with stable IDs. New entries don't need physics changes or save migrations.

## Screenshots
All captured from the live game in Chromium. Phone shots are 390×844 portrait or 844×390 landscape at 2× pixel density.

| File | What it shows |
| --- | --- |
| `01_home_first_launch.jpg` | Home on first launch: room art, 0 coins / 0 XP, the "New here?" lesson prompt, the Wall Sign goal to pin, Play Rack, Career, Academy, Club, Settings |
| `02_home_progressed.jpg` | Home later on: Wall Sign hung in the room, pinned Rooftop Brass goal with progress, quick rack against the last rival |
| `03_career.jpg` | Career: venue cards (open, XP progress), Harbor expanded with rivals Dex and Ines, the Harbor Cup entry |
| `04_cup_entry.jpg` | Harbor Cup sheet: you vs Ines, posted conditions, free entry, one-time bonus |
| `05_academy.jpg` | Academy: practice table, lessons grouped by venue, cleared lessons, first-clear rewards |
| `06_club_cues.jpg` | Club, Cues tab: owned, equipped, priced and locked cues, buy bar for the selected cue, trophy shelf in the room |
| `06b_club_goals.jpg` | Club, Goals tab: pinnable goals with progress bars |
| `06c_club_trophies.jpg` | Club, Trophies tab: cup trophies and bank mastery badges |
| `07_academy_lesson_pulling_power.jpg` | Lesson "Straight In": target pocket marked, aim guide, power strip being pulled (32%) |
| `08_lesson_cleared.jpg` | Lesson cleared: +40 coins, +20 XP, Next Lesson |
| `09_match_portrait_break.jpg` | Portrait rack at the break: table vertical, scoreboard with portraits, power strip, fine aim, spin, Safety / Call bank / Guide |
| `10_match_portrait_midrack.jpg` | Portrait mid-rack: player on solids, group balls in the scoreboard, draw spin set, aim guide with ghost ball |
| `11_match_landscape.jpg` | Same rack rotated to landscape: table horizontal, controls in a side column |
| `12_settings.jpg` | Settings: sound, guide, shot control, handedness, haptics, motion, quality, performance stats, save export/import |
| `13_rules_card.jpg` | In-game rules card over a landscape rack |
| `14_results_wall_sign.jpg` | Results after a won rack: +100 coins, +60 XP, next venue progress, Wall Sign earned, Play Again and Apply Sign |
| `15_desktop_home.jpg` | Desktop: Home as a centered portrait column |
| `16_desktop_match.jpg` | Desktop: landscape rack at the break |
