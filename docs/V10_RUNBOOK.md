# V10 "Pro Finish": integration runbook

V10 is a quality update: ball rendering and the cue strike, one consistent UI system, and a large content expansion (levels 18–30, six venues, new cues, ball sets, felts, trims and cosmetic slots). The audits in `docs/update-v10/` are the brief:

- `audit-visual.md`: balls, table, cue and strike, frame cost (Render workstream)
- `audit-ui.md`: buttons, headers, Home, Club/Shop/Studio, HUD, CSS (Interface workstream)
- `audit-content.md`: levels, venues, cues, sets, slots, art (Content workstream; art is a separate agent)

The lead session integrates, verifies, commits and releases. **Workstreams never commit, push, stash, checkout or reset.**

## Ownership

| Workstream | Owns (rewrite freely) | Small targeted edits only |
| --- | --- | --- |
| **Render** | `src/render/*`, `src/ui/cue.ts`, the strike and impact animation plus shot FX in `src/game/controller.ts` | It implements the new look parameters (cue, ball set, felt and trim fields from audit-content 3.4 and 3.6) in the renderers, reading the `Item` fields that Content adds. `sfx` timing in `src/audio/engine.ts`. |
| **Interface** | `src/styles.css`, `src/ui/flow.css`, `src/ui/glass.css`, `src/match.css`, every `src/features/*.css`, `src/ui/screens.ts`, `src/ui/fx.ts`, `src/ui/icons.ts` | Screen templates in `src/features/*.ts` (markup and headers only, not logic), HUD markup and HUD handlers in `src/game/controller.ts`, flows in `src/app.ts`, `scripts/layout-sweep.mjs` |
| **Content** | `src/game/data.ts`, `src/game/chapters8.ts`, the new `src/game/chapters10.ts`, `src/game/economy.ts`, `src/game/save.ts`, `src/game/story.ts`, `src/game/daily.ts`, tours/ranked data, `tests/*` | It adds the `Item` interface fields first, with the names from audit-content 3.4 and 3.6, so Render can build against them. It removes the chalk and ferrule hard-coding in `controller.ts` (around line 1066). Level-up rewards go through existing hooks or toasts in `src/app.ts`. |
| **Art** (agent) | new files in `src/assets/art/`, `src/assets/art/ASSETS.md` | none |

Shared files (`src/game/controller.ts`, `src/app.ts`, `src/ui/screens.ts`, `src/game/data.ts`):

- Re-read the region right before each edit.
- Use small `Edit` calls; never reformat or rewrite a whole file.
- If two workstreams need the same region, the owner in the table wins. Leave a note in your report instead of fighting over it.

## Rules

- **IDs:** existing IDs, prices, gates and rewards stay frozen, except where audit-content explicitly changes them (the level curve extension, the cue material "remaster" that keeps IDs and prices). Settlement happens only in `economy.ts`. Nothing changes in `src/core/*` (physics and rules).
- **Saves:** a V9 save must load unchanged and keep everything it owns. New state lives in `s.ext['<key>']`, or behind a save version bump with migration and a test.
- **Performance:** no per-frame allocations in the match loop, and static layers are cached. At 4× CPU throttle and 390×844 DPR 2, aiming and the break must stay at 16.7 ms p95 or better. Measure with the scratchpad `perf8.cjs` pattern.
- **Size:** the single-file build (`npm run build:artifact` → `release/rackside-mobile.html`) must stay under 16 MB; it is about 15.0 MB today. New art goes in as WebP only, and anything big is generated in code.

## Checks before reporting

- `npx tsc --noEmit` clean; `npx vitest run` green, or say exactly which test changed and why.
- Look at the work in the real app with Playwright (`NODE_PATH=/opt/node22/lib/node_modules`). Use 390×844 at DPR 2, plus 320×568, 844×390 and 1280×800 for menus. Click `.ts-play` first. Set saves through `window.__rackside.app.data`, then call `app.persist()` and `app.go(screen)`.
- Use your own `vite preview` port: Render 4821, Interface 4822, Content 4823.
- Interface: `node scripts/layout-sweep.mjs <url> <outDir>` must stay at 0 findings.
- Save before and after screenshots, as small JPGs, to `docs/update-v10/screenshots/<workstream>-*.jpg`.
- Style: body text 14–16 px DM Sans, headings Barlow Condensed, tabular numbers. Never use colour alone for meaning. Every icon-only control has an accessible name. Reduced motion is respected.
- Final reply: what changed (files), before and after evidence, measured numbers, and anything left undone or blocked.
