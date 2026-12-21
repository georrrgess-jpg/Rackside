# V24 plan: a full revamp of menus, the table and how the game feels

## Goal
Make the game feel noticeably more professional, smoother and more satisfying:
- a full menu revamp (layout, hierarchy, style consistency);
- a reworked Shop and Locker;
- a more detailed table;
- better ball rolling;
- better countdowns and in-match animation;
- more satisfying buttons and smoother screen changes.

## Constraints
- The release file stays under 16,000,000 bytes, with at least 100 KB of headroom. That leaves about 580 KB of budget.
- 60 fps on a mid phone. The idle match loop still sleeps, and there are no new idle rAF loops on menus.
- Reduced Motion shows end states.
- No breaking save changes (SAVE_VERSION stays 9).
- tsc and vitest stay clean. The layout sweep must report 0 issues at 320x568, 390x844 and 844x390.

## Workflow
**Wave 1: four parallel build agents, each owning its own files.**

1. **Agent M (menus, buttons, transitions)**
   - Files: `src/ui/*` (except `cue.ts`), `src/styles.css`, `src/ui/screens*.css`, `src/features/menu-v23.ts`, home, career, venues, club, quests, settings, academy, nights, studio, tours, `rivalfiles`.
   - Work:
     - A new layout system: section headers, card grid rhythm, a clearer main call to action and fewer walls of cards.
     - The bottom nav and top bar redone.
     - Button press feel: depth, a spring-back on release, a sound tick, and disabled and loading states.
     - Screen transitions: a shared-axis slide between tabs, depth push and pop for sub-screens, with no layout jank.
2. **Agent S (Shop and Locker)**
   - Files: `src/features/shop*`, `locker*`, `cuestudio*`, `unlock*`, `src/ui/locker-model.ts`, `src/ui/cardart.ts`.
   - Work:
     - A storefront layout: a featured hero, category rail, clean product grid, filters and sort, a clearer price and owned state, and a better product sheet.
     - The Locker as a showroom with a live preview.
3. **Agent T (table and balls)**
   - Files: `src/render/table.ts`, `balls.ts`, `venue-*.ts`, `look.ts`, `cuemodel.ts` (visual only).
   - Work:
     - Table detail: rail wood grain and bevels, diamonds with inlay, leather pocket liners and depth, cloth nap and weave, a light pool and soft shadows.
     - Ball rolling: correct rotation of the number and stripes from velocity, spin smear at speed, a specular highlight that stays fixed to the light, a contact shadow, and slight squash on impact.
     - All of this pre-baked or cached, so frame cost stays flat.
4. **Agent G (match feel, HUD, countdowns)**
   - Files: `src/game/controller.ts`, `src/match.css`, `src/features/hud-polish.*`, `src/render/fx-v23.ts`, `src/render/scene.ts` (fx and camera only), `cast.*`, `celebrate.*`, `levelup.ts`, ranked-arena and the ranked HUD CSS.
   - Work:
     - Countdowns: the rival intro, the shot clock, cup clocks and the start-of-rack "3-2-1" with ticks, a scale pop, a colour ramp and a final burst.
     - Shot feel: cue strike recoil, a power-meter charge and release, a camera nudge, and ball-in-hand pickup and drop.
     - Smoother HUD turn handoff, and a cleaner, animated scoreboard.

**Wave 2: critic agent (read-only).** It screenshots every screen and match state at three sizes, profiles performance, checks Reduced Motion and reviews the diff for bugs.

**Wave 3: fix agents** for the critic's findings, then lead verification: tsc, vitest, `build:artifact`, smoke tests, the full layout sweep, then the report and the release.

## Rules for agents
- No commits, publishing, `build:artifact` or full layout sweep.
- Each agent uses its own preview port and stops only its own PID.
- Each agent builds to its own scratch outDir.
- Don't edit files owned by another agent. If a change outside your files is needed, report it instead.
