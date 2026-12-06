# Rackside: full game brief, and a request for a new content update prompt

Copy everything below into ChatGPT.

---

## Part 1. What Rackside is and everything it contains today

Rackside is a mobile-first 2D 8-ball pool game for the web, built with TypeScript, Vite and Vitest. The table is drawn on an HTML canvas and the menus are HTML/CSS. It runs offline as a single 15.97 MB HTML file (hard limit 16 MB) and is played inside a Claude artifact on phones, so progress saves in the artifact's cloud save. The art style is purple and turquoise with amber accents, in a stylised illustrated look. Characters and venues use generated illustrations; everything else (icons, emblems, effects) is procedural SVG and CSS.

All content lives in one data manifest (`src/game/data.ts`) plus chapter files (`src/game/chapters*.ts`). Every item, venue, rival, lesson and cup has a stable string id. Saves are versioned and migrated, and existing players must never lose items or be paid twice.

### Gameplay
- **Physics and rules:** deterministic physics at 1/120 s steps, spin (draw, follow, side), banks and combos. The rules are "Rackside 8-ball": open table, groups, called 8, ball in hand on fouls, golden break, called safeties, an early 8 loses.
- **Controls:** drag to aim, pull the power strip down to shoot, fine-aim arrows, a spin picker, tap a pocket to call the 8 or a bank, Safety and Bank buttons, and three guide modes (Full, Short, Pro). Left- and right-handed layouts, portrait and landscape.
- **Hold to speed up:** speeds up a rolling shot and also the rival's whole turn, with a speed-lines animation.
- **Feel:** a pocket predictor, praise popups (NICE, GREAT SHOT, SUPERB, INCREDIBLE, COMBO, BANK, N DOWN) that stack without overlapping, streak banners, slow-motion on key shots, confetti, camera kick on hard strokes, haptics and sound effects.
- **Performance:** frame-skipping when nothing moves, Auto resolution capped at 2x and stepping down on slow phones between shots, background table art that stays static, the rival thinking in 4 ms slices.

### Rivals and AI
- **79 rivals**, each with a portrait, a one-line tag, a play style (aim error, look-ahead, position weight, safety and bank preference, spin, power) and intro/reaction lines.
- Rivals play with the same physics and rules as the player, with no cheating.
- **Rival Files:** per-rival records and history.

### Venues and Career
- **28 venues** (Neighborhood, Maple Rec, Rooftop, Corner Diner, Harbor, Bowling Annex, Vinyl Room, Championship, Brickworks, Night Market, Skyline Arcade, Sunset Motel, Rainline Station, Glasshouse, Cedar Lodge, Meridian Hall, Crown Room, Marble Gallery, Ember Theater, Aurora Club, Seabreak Ferry, The Gilded Hotel, Lantern Library, Rinkside Lounge, Clocktower Loft, Starlight Observatory, Lighthouse Keep, The Grand Arena). They unlock by XP from 0 up to 12,200. Each has art, a room palette, three rivals, a cup, a shop shelf and decor.
- **Career:** play the three rivals of a venue to progress, with 26 cups. A **story** runs through chapters, with scenes and a voiced coach character (Velvet) for the tutorial.
- **Venue unlock moment:** a cinematic sequence (doors close on a lock, the lock breaks, art pushes in, the name slams in, sparkles) that is skippable, shown once per venue, and ends on a venue card with the rivals, the cup, the new shelf items and a Visit button.
- **Venue picker:** a snap-scrolling carousel with rival and cup progress, and the next venue teased as a locked card with "N XP to go".

### Modes
- **Quick Rack, Career, Practice** (free play, no rewards).
- **Academy:** 60 drills in six tracks (banks, clean-run, safety, escape, combo, closeout), each with stored solutions.
- **Club Nights:** 8 nights of "beat three shots" challenges with Bronze, Silver and Gold tiers.
- **Tours:** 7 three-stop tours with best-score tracking and patch rewards.
- **Break Lab:** a break-practice mode.
- **Local Versus:** pass-and-play for two players.
- **Workshop:** build and play a custom shot.
- **Ranked Rivals** (see below).
- **Cups:** timed shot clock and best-of formats in 26 cups.

### Ranked (new)
- Five ranks: **Chalk, Hustler, Shark, Phantom, Legend**. The first four have three divisions (III, II, I); Legend shows the raw rating. Each rank has its own colour and an SVG emblem.
- A dynamic rating system: the step size starts large, settles over about 25 racks, and gets a bounded boost from win or loss streaks. The floor is 450.
- **Five hidden placement racks:** no rating, odds or deltas are shown during placement. After rack five a rank-reveal sheet shows the rank, rating and the rewards unlocked up to that rank.
- Opponents are 22 calibrated profiles (rating 553 to 1155) in the style of cast members. Matchmaking aims for about 50% odds in placement, then 54% and 52%.
- Each rank pays out first-promotion reward items. Ranked Milestones (steps at 5, 15, 35 and 65) give permanent rewards. Old saves migrate with no reward paid twice.

### Economy and collection
- **Coins and XP:** wins pay coins and XP, with bonuses for cups, tours, nights, banks and daily goals. Levels 1 to 30 unlock items, then Club Mastery stars.
- **304 items:** 149 cues, 37 felts, 32 ball sets, 30 table trims, 25 card emblems, 8 card frames, 9 chalks, 5 ferrules and others (props, signs, a rail, a shelf).
- **Shop:** items are tiered by price (Common, Rare, Epic, Legendary), each with an accent colour and a lit art stage. It has a sticky icon tab bar, a spotlight hero item, a "can afford" filter and a product sheet.
- **Cue Locker (Club):** equip loadouts, a ball-set Studio, table decoration and trophies.
- **Daily quests, streaks and a daily chest.** Goals, badges and bank badges.

### Menus and presentation
- **Home (redesigned):** a Play hero, a player strip (level, XP, coins), Today quests, a Compete group (Ranked, Tours, Club Nights, Versus) and an Improve group (Academy, Workshop, Break Lab), with bespoke multi-colour icons on lit plates and locked tiles that say how they open.
- A liquid-glass bottom nav (Play, Career, Club, Shop), a title sequence, onboarding, settings (audio, quality, hand, guide, haptics, stats overlay), shot review, results screens and level-up sheets.
- **Audio:** music tracks per context, sound effects, ambience and voice lines.

### What does not exist yet (opportunities)
- No online or real multiplayer. No seasons, events or live-ops. No other game types (9-ball, straight pool), no trick-shot or story-boss encounters beyond the current ones, no cue crafting or upgrading, no social features, no replays sharing.

### Hard constraints for any new content
- The single-file build must stay under 16 MB; it is now at 15.97 MB, so there is almost no room for new images or audio. New content must be procedural (SVG, CSS, code) or very small, or must replace existing assets. Say so if something would need real art.
- All items, venues and rivals need stable ids, reward values that fit the existing economy, and must not change existing unlock rules or break old saves.
- Animations must use transform and opacity only, and respect reduced motion. 390x844 and 360x640 portrait must work with no horizontal scroll.
- No personal data. Fair play: no artificial misses or boosts for AI.

---

## Part 2. What I want from you (ChatGPT)

Read everything above. Then write me **a brand new content update prompt** that I can paste into Claude Code (the coding agent that builds this game) to make a major "V11" content update. Make it ambitious and original, and tell me briefly which parts you chose and why.

Your prompt for Claude Code must:
1. **Name and theme the update**, with a short pitch of why it makes the game better and more replayable.
2. **Propose 4 to 6 new pieces of content or features** that fit the existing systems (for example a new mode, a story chapter or venue arc, a seasonal or weekly event system that works offline, new rival types or a boss, a collection or crafting layer, new game variants, or new progression goals). For each, give the player-facing description, how it connects to existing modes, items and economy, and a concrete reward table.
3. **Give exact content lists** where it adds content: names, ids (kebab-case), one-line descriptions, rarity or price bands that match the existing ones (Common under 400 coins, Rare 400+, Epic 800+, Legendary 1500+), unlock conditions, and any dialogue or story beats. Do not leave placeholders such as "etc." or "more to come".
4. **Respect the hard constraints** in Part 1, especially the 16 MB limit and save compatibility, and spell out the save-data changes and migration needed.
5. **Split the work into parallel workstreams** for different agents, each with the files it owns (the game data manifest, game logic, feature screens, styles, tests), so they do not clash.
6. **List acceptance checks:** unit tests to add, layout checks at 390x844 and 360x640, performance rules (no blur or backdrop filters on animated layers), and what must still pass (all existing tests).
7. **End with a short list of risks and open questions** I should decide.

Format it as one copy-paste block that starts with "You are updating the Rackside game in /home/user/Rackside..." and is written as direct instructions to the coding agent. Keep my preference in mind: the agent should report progress in short one-sentence updates and not dump code into chat.
