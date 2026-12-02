# V8 World Tour: integration runbook

Shared rules for every V8 workstream. The integration owner (lead session) owns saves, reward IDs and the economy; workstreams own only the files listed for them.

## Ground rules

- **Never** change an existing ID, price, XP gate, rating, reward route or save field. New content lives in `src/game/chapters8.ts` (manifest) and `src/game/drills8.ts` (drills).
- **Saves (v7)** are owned by the lead: `tours`, `loadouts`, `rivalLog`, `rivalLogSince`, `settings.clarity`, `LiveMatch.tour`, `ResultSummary.tour` and `venuesOpened` already exist (see `src/game/save.ts`). A feature that needs its own persistent state uses `s.ext['<key>']` (JSON only, validated on read, under 64 KB) and never touches `s.live`.
- **Settlement:** coins, XP and first awards happen only in `settleRack` / `settleLesson` (`src/game/economy.ts`). Features read results and facts; they never grant items or currency.
- **Plugins:** add screens, actions, slots and hooks through `src/ui/plugins.ts` and register them in `src/features/index.ts` (one import line per feature). Use `data-act="name:arg"` for actions.
- **Shared files** (`src/app.ts`, `src/ui/screens.ts`, `src/game/controller.ts`, `src/styles.css`, `src/match.css`): change only with small, targeted `Edit` calls, re-read the region first (another workstream may have edited the file), and never reformat or rewrite whole files.
- **Simulation is untouchable:** no changes to `src/core/*` physics, rules, AI planner or the judge. Every animation and material is presentation only.
- **Do not** commit, push or run `git checkout`/`git stash`/`git reset`. The lead commits.
- **Copy:** body text 14–16 px in the readable face (DM Sans), headings in Barlow Condensed, tabular numbers for scores, coins and clocks. Never rely on color alone for turn, ownership, eligibility or focus. Every icon-only control gets an accessible name.
- **Checks before you report:** `npx tsc --noEmit` clean, `npx vitest run` with no new failures in your area (other workstreams may be mid-change; report anything outside your area rather than fixing it).

## Catalog quick reference (`chapters8.ts`)

| Venue (XP) | Rivals (last = signature) | Cup | Tour cue |
| --- | --- | --- | --- |
| maple-rec (80) | nell, benny, jo | rec-open | cue-recreation-line |
| bowling-annex (420) | kitra, milo, piper | annex-classic | cue-alley-lights |
| brickworks (900) | rue, cal, vera | foundry-cup | cue-shift-bell |
| sunset-motel (1530) | skye, marcel, tali | sunset-open | cue-coast-road |
| cedar-lodge (2280) | rhea, hollis, anton | timber-invitational | cue-lantern-trail |
| marble-gallery (3150) | dahlia, ivo, zuri | gallery-masters | cue-open-edition |
| seabreak-ferry (4550) | lark, bram, uma | seabreak-crossing | cue-crossing-line |
| gilded-hotel (5050) | celeste, dorian, esme | grand-suite-final | cue-champagne-hour |

- **Items:** cues carry `pattern`, `mat` (maple, ash, birch, cedar, teak, walnut, ebony, lacquer, metal, stone, glass) and `grip` (nylon, linen, leather, woven, rope, velvet). Ball sets are slot `balls` with `pattern` = finish (classic, gloss, enamel, lacquer, pearl, porcelain, marbled, sunset, ceramic, satin, resin, agate, glass, deco, opal) and optional `colors.band|edge|pin`. Felts carry `pattern` = weave (plain, twill, herringbone, fine, wool). Default set: `balls-classic` (owned and equipped by every save).
- **Earn kinds:** `rival` (Rival.reward), `cup`, `rivals` (beat all three), `ledger` (trim), `tour` (`<tour>:<stop>` cue at 2+ points on a new-venue stop; `<tour>:patch|silver|gold`).
- **Tours:** `TOURS` in the manifest. `tourOpen`, `tourBests`, `tourTotal`, `tourPoints`, `tourBonusMet`, `tourAwardMet` in economy. A Tour rack starts with `app.startMatch({ mode: 'tour', rivalId, venueId, tour: { tourId, stop } })` (untimed; guide capped at the Tour's `guideMax`).
- **Loadouts:** `saveLoadout`, `applyLoadout`, `restoreDefaultLook` in economy; slots `LOADOUT_SLOTS` = cue, balls, felt, trim.
- **Rival records:** `s.rivalLog[rivalId] = { w, l, first, recent, last }` from v7 on; `s.rivalLogSince` marks when recording began. Older wins exist only as `s.rivalWins` counts.
