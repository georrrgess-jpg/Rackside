# Rackside

A mobile-first 2D 8-ball game: deterministic table physics, a full house-rules judge, 37 original AI rivals across 14 venues, 32 solvable Academy drills, 12 cups, 8 Club Nights (24 solved encounters), a 60-cue locker, Table Trim, Shot Review, technique tracks and an original six-track soundtrack. Plays in portrait or landscape, with touch, mouse or keyboard. New players meet Velvet, a voiced coach, for a short tutorial; a Daily Table of quests and streaks brings players back. See `docs/UPDATE_REPORT_V6.md` for the latest update (premium visuals, start-up sequence, simulation-checked pocket glow), `docs/UPDATE_REPORT_V5.md` for V5, `docs/UPDATE_REPORT_V4.md` for V4, `docs/UPDATE_REPORT_V3.md` for V3 and `docs/UPDATE_REPORT.md` for V2.

## Play

- **Mobile file:** `release/rackside-mobile.html` is the whole game in one file (about 8.4 MB including the soundtrack, no network needed). Open it in a mobile browser (Chrome, Safari or Firefox) with JavaScript enabled. A file-preview pane that only shows a thumbnail is not running the game.
- **Hosted:** the `Build and deploy Rackside` workflow publishes `dist/` to GitHub Pages once Pages is turned on for this repository (see Deploy below). The site also serves `rackside-mobile.html` and `version.txt` (the exact commit).

## Commands

| Task | Command |
| --- | --- |
| Install (reproducible) | `npm ci` |
| Dev server | `npm run dev` |
| Tests (physics, rules, AI, lessons, economy, save, guide) | `npm test` |
| Typecheck + hosted build to `dist/` | `npm run build` |
| Single-file build to `release/rackside-mobile.html` | `npm run build:artifact` |
| Both | `npm run release` |
| Re-solve drill and Night witnesses after changing physics or a layout | `npx vite-node scripts/solve-drills.ts [id or --missing]` |
| Rebuild the soundtrack and effects | `python3 scripts/audio/build.py` (numpy, scipy, ffmpeg) |

Node 22 is used in CI. The build stamps the current git commit into Settings → footer; set `RACKSIDE_COMMIT` to override.

## How it is built

TypeScript, Vite, a Canvas 2D table and plain HTML/CSS menus. No runtime dependencies.

```
src/core/      pure, deterministic, no DOM
  table.ts       canonical 880x440 table, pockets, cushions and jaws, constants
  physics.ts     1/120 s fixed step, <=4 unit substeps, swept ball contact, roll/slide/english, rack, respot
  rules.ts       Rackside 8-ball judge (golden break, open table, safety extension, called 8, banks)
  geometry.ts    geometry-only aim guide, pocket suggestions, lane checks
  ai.ts          candidates, pot-chance model, bounded look-ahead, safeties, ball in hand, break; a generator
  match.ts       rack state, stroke saved at cue contact, resolve once, resume
  rng.ts         seeded Mulberry32
src/game/      content and progression
  data.ts        venues, rivals, lessons, items, goals, badges, cups, economy values (stable IDs)
  economy.ts     settle racks and lessons transactionally, eligibility, pins, purchases
  save.ts        versioned save, repair/migration, backup, export/import
  lessons.ts     lesson setups and judging
  controller.ts  match state machine, input, HUD, AI time slicing, persistence points
src/render/    view transform, baked table layer, rolling-ball painter, scene
src/ui/        menu screens and icons
src/audio/     audio engine: music/effects/ambience buses, loops, routing (files in src/assets/audio)
src/assets/    fonts (OFL), art (src/assets/art/ASSETS.md), audio (docs/AUDIO_PRODUCTION_NOTES.md)
scripts/audio/ deterministic score and effects synthesis (python3 scripts/audio/build.py)
tests/         vitest fixtures
```

## Adding content without touching the simulation

Original content lives in `src/game/data.ts`; the V2 chapters live in `src/game/chapters.ts` and V3 (venues, rivals, cues, trims, drills, cups, Club Nights) in `src/game/chapters3.ts`, all appended to the same tables. Saves store only IDs, so new entries never need a save migration. `tests/content.test.ts` checks counts, unique IDs, references, gates, cup conditions and that every art file exists.

- **Venue chapter:** append a venue to `CHAPTER_VENUES` (XP gate on a `LEVELS` threshold, art, three rival IDs, cup, decor set), three rivals with `traits` and one `reward` signature cue, three shelf cues, a decor set (felt + prop), drills and a cup with `stages`.

- **Rival:** add an entry to `RIVALS` (unique `id`, `venue`, `style`, `portrait`, and an `ai` profile: `aim` in degrees, `look`, `pos`, `safe`, `bank`, `spin`, `power`). List its id in the venue's `rivals`. Add a 224x224 `rival_<id>.webp` to `src/assets/art/`. Calibrate with seeded sample racks as in `tests/ai.test.ts`.
- **Venue:** add to `VENUES` with a cumulative `xp` threshold and art `venue_<id>.webp` (560x420). Add its id to the `VenueId` type.
- **Cue or cosmetic:** add to `ITEMS` (`slot`, `price`, `venue`, `colors`). Cues render from their colors, so no art is required.
- **Academy drill:** add a lesson with ball positions, a category and a `goal` (`pot`, `pot-zone`, `bank`, `safety`, `kick`, `combo`, `route`, `call8`, `pattern`), then run `npx vite-node scripts/solve-drills.ts <id>` to store a verified solution. `tests/lessons.test.ts` replays every stored solution.
- **Club Night:** add to `NIGHTS` in `chapters3.ts` (XP gate, guide cap, three encounters with ball positions, a goal and a shot allowance, optional Gold cosmetics), then run the solver with `--missing`; `tests/v3.test.ts` replays every encounter.
- **Table Trim:** add an item with `slot: 'trim'` and `colors` (`wood`, `wood2`, `metal`, `dia`); it renders through `bakeTable` and previews automatically.
- **Cup:** add to `CUPS` with `stages` (rival and wins needed per stage), guide cap, shot clock and trophy, and reference it from the venue's `cup`.

## Saves and storage

One canonical key (`rackside.save`, schema v5, migrated automatically and idempotently from v1–v4) plus a last-known-good backup (`rackside.save.bak`). The stroke and pre-shot table are written at cue contact; a reload mid-roll replays that stroke and judges it exactly once. Results, coins, XP, pins and the cleared rack are committed in a single write, and each rack has an award ID so it can never pay twice. Corrupt or older saves are repaired or recovered from the backup.

The hosted site and the single file keep **separate** progress (browsers isolate storage by origin). Settings → Export save / Import save moves progress between them. If a host blocks storage, the game says so and still plays full racks for the session.

## Deploy

The workflow in `.github/workflows/pages.yml` builds and deploys on pushes to `main` and to the working branch. One-time repository settings are needed:

1. Settings → Pages → Build and deployment → Source: **GitHub Actions**.
2. Settings → Environments → `github-pages` → Deployment branches: allow `claude/magical-dirac-de545t` (or merge the branch to `main`).
3. Re-run the latest `Build and deploy Rackside` workflow. The URL will be `https://<owner>.github.io/<repo>/`.

All asset paths are relative, so the project path works without extra configuration. The page shell is network-first in the offline worker, so a new deploy is picked up on the next load.

See `docs/ACCEPTANCE.md` for verification evidence and known limits.
