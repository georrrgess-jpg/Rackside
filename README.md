# Rackside

A mobile-first 2D 8-ball game: deterministic table physics, a full house-rules judge, original AI rivals, an Academy of solvable lessons, and a club that shows what you earn. Plays in portrait or landscape, with touch, mouse or keyboard.

## Play

- **Mobile file:** `release/rackside-mobile.html` is the whole game in one file (about 690 KB, no network needed). Open it in a mobile browser (Chrome, Safari or Firefox) with JavaScript enabled. A file-preview pane that only shows a thumbnail is not running the game.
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
src/audio/     synthesized sound (Web Audio, no files)
src/assets/    fonts (OFL) and art (see src/assets/art/ASSETS.md)
tests/         vitest fixtures
```

## Adding content without touching the simulation

All content lives in `src/game/data.ts`. Saves store only IDs, so new entries never need a save migration.

- **Rival:** add an entry to `RIVALS` (unique `id`, `venue`, `style`, `portrait`, and an `ai` profile: `aim` in degrees, `look`, `pos`, `safe`, `bank`, `spin`, `power`). List its id in the venue's `rivals`. Add a 224x224 `rival_<id>.webp` to `src/assets/art/`. Calibrate with seeded sample racks as in `tests/ai.test.ts`.
- **Venue:** add to `VENUES` with a cumulative `xp` threshold and art `venue_<id>.webp` (560x420). Add its id to the `VenueId` type.
- **Cue or cosmetic:** add to `ITEMS` (`slot`, `price`, `venue`, `colors`). Cues render from their colors, so no art is required.
- **Academy challenge:** add to `LESSONS` with ball positions and a `goal` (`pot`, `pot-zone`, `bank`, `safety`, `kick`, `combo`). `tests/lessons.test.ts` automatically proves it is solvable with the real simulator.
- **Cup:** add to `CUPS` (rival, wins needed, guide cap, shot clock, trophy id) and reference it from the venue's `cup`.

## Saves and storage

One canonical key (`rackside.save`, schema v2) plus a last-known-good backup (`rackside.save.bak`). The stroke and pre-shot table are written at cue contact; a reload mid-roll replays that stroke and judges it exactly once. Results, coins, XP, pins and the cleared rack are committed in a single write, and each rack has an award ID so it can never pay twice. Corrupt or older saves are repaired or recovered from the backup.

The hosted site and the single file keep **separate** progress (browsers isolate storage by origin). Settings → Export save / Import save moves progress between them. If a host blocks storage, the game says so and still plays full racks for the session.

## Deploy

The workflow in `.github/workflows/pages.yml` builds and deploys on pushes to `main` and to the working branch. One-time repository settings are needed:

1. Settings → Pages → Build and deployment → Source: **GitHub Actions**.
2. Settings → Environments → `github-pages` → Deployment branches: allow `claude/magical-dirac-de545t` (or merge the branch to `main`).
3. Re-run the latest `Build and deploy Rackside` workflow. The URL will be `https://<owner>.github.io/<repo>/`.

All asset paths are relative, so the project path works without extra configuration. The page shell is network-first in the offline worker, so a new deploy is picked up on the next load.

See `docs/ACCEPTANCE.md` for verification evidence and known limits.
