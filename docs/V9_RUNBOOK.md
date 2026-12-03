# V9 "Last Call": integration runbook

V9 is a polish and story update on top of V8 (commit 476b652). Five workstreams run in parallel; the lead session integrates, commits and releases. The V8 rules in `docs/V8_RUNBOOK.md` still apply (IDs, prices, gates, rewards and saves are frozen; settlement only in `economy.ts`; no `src/core/*` changes; no commits, pushes, checkout, stash or reset by workstreams).

## Ownership

| Workstream | Owns (create or rewrite freely) | May touch with small targeted edits |
| --- | --- | --- |
| **Glass**: Liquid Glass bottom nav and glass material | `src/ui/glass.ts`, `src/ui/glass.css` | `navBar()` markup in `src/ui/screens.ts`; the `.bottom-nav` / `.nav-btn` rules in `src/styles.css` (remove the old indicator); `.sticky-cta`, top-bar icon buttons and `.sheet` surface rules; one import in `src/app.ts` |
| **Audio**: calmer soundtrack | `scripts/audio/*`, `src/assets/audio/music/*`, `src/assets/audio/manifest.json`, `docs/AUDIO_PRODUCTION_NOTES.md` | mix levels and defaults in `src/audio/engine.ts` |
| **Story**: campaign, scenes, journal | `src/game/story.ts`, `src/features/story.ts`, `src/features/story.css`, `tests/story.test.ts` | one `slot('home-story', s)` line in Home, one import in `src/features/index.ts` |
| **Flow**: menu layouts, guidance, discrepancies | layout rules in `src/styles.css`, screen templates in `src/ui/screens.ts`, `src/ui/onboarding.ts` | any feature screen's CSS when fixing a layout bug (say so in the report) |
| **Title**: cinematic intro | `src/ui/title.ts`, `src/ui/title.css`, new `title_*` art in `src/assets/art/` | the title hookup in `src/app.ts` |

Shared files (`src/app.ts`, `src/ui/screens.ts`, `src/styles.css`, `src/match.css`, `src/features/index.ts`): re-read the region right before each edit, use small `Edit` calls, never reformat or rewrite a whole file. If two workstreams need the same region, the owner in the table wins; leave a note in your report instead of fighting over it.

## Feature state

Persistent state for a new feature lives in `s.ext['<key>']` (JSON only, validated on read, under 64 KB). Story uses `ext.story`. Nothing in V9 changes the save version.

## Checks before reporting

- `npx tsc --noEmit` clean.
- `npx vitest run`: no new failures (report anything outside your area rather than fixing it).
- Look at your work in the real app with Playwright at 390×844, 320×568 and 844×390, plus 1280×800 for menus. The title screen covers every menu until Play is tapped: click `.ts-play` first. The app saves on unload, so set `window.__rackside.app.data` rather than writing localStorage before a reload.
- `node scripts/layout-sweep.mjs <url> <outDir> --quick` against a `vite preview` build must stay at 0 findings for the screens you touched.
- Put a few screenshots in `docs/update-v9/screenshots/` (jpg, small) named after your workstream.
- Style: body text 14–16 px DM Sans, headings Barlow Condensed, tabular numbers, never color alone for meaning, every icon-only control has an accessible name, reduced motion respected.
