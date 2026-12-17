# V23 plan: UI overhaul, game feel and a distinct Ranked

## Goals
1. **A new look.** Clearly different from V22 while keeping the purple-night pool hall identity: more depth, more light, more material.
2. **Better buttons.** Tactile, beveled and lit, with real press feedback, a shine sweep, a tap ripple and a clear hierarchy (primary, secondary, tertiary, icon, danger).
3. **Smoother, more satisfying play.** Juicier strikes, collisions, pockets, combos and the winning ball, with no frame-rate cost.
4. **Polished ranks.** New metallic emblems for every rank and division, a ladder screen that feels premium, and animated promotion and rating changes.
5. **A Ranked that feels like its own mode.** A dedicated arena table look, a ranked HUD skin, competitive rules on top of the usual rack, and higher-stakes moments.

## Constraints (all agents)
- **Size:** one offline file under 16,000,000 bytes. V22.2 is 15.19 MB, so V23 can add about 600 KB in total. No new raster images: CSS, SVG and canvas only.
- **Performance:** 60 fps on a mid phone, with no new long tasks while idle. Infinite animations must pause off screen (`src/ui/anim-pause.ts`) and respect Reduced Motion.
- **Layout:** no new clipping or overlap at 320x568, 390x844 or 844x390. The full layout sweep must stay at 0 issues.
- **Saves:** no breaking save changes. New settings or flags must have defaults and pass repair.
- **Accessibility:** keep 44 px touch targets, contrast, `aria-*` and focus rings.
- **Process:** agents do not commit, publish, run `build:artifact` or run the full layout sweep. Each agent verifies with `tsc`, `vitest` and its own screenshots.

## Wave 1 (parallel, separate files)
### A. Design system and buttons
- **Owns:** `src/styles.css` (tokens, buttons, cards, nav, headers), `src/ui/components.css`, `src/ui/glass.css`, `src/ui/glass.ts`, `src/ui/home.css`, `src/ui/flow.css`, `src/ui/fx.ts`, plus new `src/ui/press.ts` or `src/ui/ui-v23.css`.
- **New token set:** surfaces with an inner rim light and soft noise, a deeper background with a slow ambient light drift, refined type scale and spacing, and accent glows.
- **Buttons:**
  - primary: beveled gold with a shine sweep, a press-down with shadow collapse, and a tap ripple;
  - secondary: frosted glass with a rim light;
  - tertiary: text;
  - icon and danger variants;
  - disabled and loading states;
  - haptic tick where the Haptics setting is on.
- **Nav bar and headers:** new active pill, icon motion, and header treatments.
- **Transitions:** screen enter and exit choreography, with staggered card entrances on first show.

### B. Match feel and effects
- **Owns:** `src/render/scene.ts`, `src/match.css`, `src/features/hud-polish.ts` and `.css`, and new `src/render/fx-v23.ts`. It may make small hook edits in `src/game/controller.ts` (re-read before each edit; the Ranked agent also touches it).
- **Strike:** cue follow-through easing, impact flash, and camera micro-shake scaled by power (off with Reduced Motion).
- **Collisions:** contact sparks and rings scaled by speed, and cushion dust.
- **Pockets:** drop animation, a glow ring, and a pocket "pop" for called and important balls.
- **Combos:** multi-pot and run-out streak popups with escalating color and sound pitch.
- **Power strip:** a charge glow that ramps with power, a full-power shimmer, and a release snap.
- **Winning ball:** slow-motion track, a light bloom, and confetti that ties into results.
- **Smoothness:** check rAF pacing; no layout reads in the render loop.

### C. Ranked overhaul
- **Owns:** `src/features/ranked*.ts`, `rank-emblem.ts`, `ranked.css`, `src/render/venue-theme.ts` and `venue-light.ts` (for the arena look), plus ranked-only paths in `src/game/controller.ts`.
- **Emblems:** a new SVG set for Chalk, Hustler, Shark, Phantom and Legend. Metallic gradients, gem cores, division pips (III, II, I) and an animated shine. Sizes from the HUD (24 px) to the hero (160 px).
- **Ladder screen:** a hero card with the emblem on a light stage, an animated rating bar, division pips, and a redesigned next-opponent card.
- **Arena table** (Ranked matches only): graphite cloth with a rank-colored center spot and head string, rank-tinted rail inlays, a dark arena surround with a spotlight cone and vignette, and a rank banner on the table.
- **Ranked HUD skin:** a rank badge, a stakes chip (+27 / −25), and a "Ranked" frame on the scoreboard.
- **Competitive rules** (Ranked only, explained in the rules sheet):
  - a 45-second shot clock with a ring that warns at 10 s; when it runs out, the rival gets ball in hand;
  - the aim guide is capped at Short;
  - a "Match point" moment on the 8-ball, with a heartbeat and a vignette pulse.
- **Versus intro:** both players' emblems, ratings and stakes.
- **Results:** an animated rating delta, a progress bar sweep, and a promotion or demotion ceremony.

## Wave 2 (after wave 1 lands)
### D. Screen refresh
- Home, Career, Club, Shop, Locker, Quests, Settings and Results get the new system.
- Hero moments, coin and XP count-ups, unlock and level-up polish.
- Empty and loading states use the new skeletons.

### E. Celebrations and micro-interactions
- Reward reveals, toasts, sheet open and close physics, tab switches.
- List items reorder and animate in.
- Coin flights to the wallet.

## Wave 3: critic
- A read-only critic agent reviews the built game: code review of the diff, screenshots of every major screen and match state at three sizes, performance checks (long tasks, frame times, idle rAF), and Reduced Motion.
- It returns a ranked list of bugs and significant improvements.
- Every important finding is fixed (by me or a fix agent), then verified again.

## Verification (lead)
- `tsc` and `vitest`.
- `build:artifact`, with the size checked.
- Smoke test at three sizes.
- The full layout sweep.
- Phone-profile throttled screenshots.
- Before and after comparisons.
- Then `docs/UPDATE_REPORT_V23.md`, commit, push, and publish to the existing artifact.
