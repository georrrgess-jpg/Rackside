# Rackside V12 runbook

Owner request (2026-12-07): a large content update. More ranked rewards and a better ranked system; a more visually appealing, polished quests menu; more cues, felts and ball designs; more venues. Large, real improvements.

Baseline: V11 shipped. 603 tests, artifact 15,643,272 bytes. Limit 16,000,000, so only about 356 KB of headroom: every new asset must be small (webp, tiny dimensions) and total V12 growth must stay under about 300 KB minified; keep 8,000+ bytes headroom after. Prefer code-drawn visuals (SVG, CSS, canvas patterns) over images.

## Ownership (do not edit another owner's files; do not commit; do not publish)
- Catalog: src/game/chapters-v12.ts (V12_ITEMS), render code for new cue/felt/ball looks (src/render/*, cue/ball/felt generators), tests/v12-catalog.test.ts, shop tier/legibility.
- Venues: new src/game/chapters-v12-venues.ts and the only one who edits the remaining data.ts wiring (venues, rivals, levels, cups, rooms, goals, tours), venue art in src/assets/art, venue screens CSS, tests/v12-venues.test.ts.
- Ranked: src/game/rating.ts, ranked.ts, src/features/ranked.ts/.css, rank-emblem.ts, src/game/chapters-v12-ranked.ts (V12_RANKED_ITEMS), a new src/game/v12.ts for ranked season/reward state, save.ts/economy.ts changes for it (the only owner of SAVE_VERSION and save.ts), tests/v12-ranked.test.ts.
- Quests: the Today strip and daily sheet in src/ui/screens.ts (dailyCard, the Today strip), the daily/quest engine files, new src/features/quests.ts/.css, tests/v12-quests.test.ts. Persist any new quest state in `s.ext['v12-quests']` (no save version change), never in save.ts.
- Integrator (lead): src/game/data.ts import lines for items are pre-wired; src/features/index.ts imports.

## Shared rules
- Stable IDs prefixed `v12-`. Reward items from earlier code keep their IDs. Existing saves must migrate with no retroactive payouts except where a feature explicitly says so.
- Animations transform/opacity only; honour app.reducedMotion(); no blur/backdrop-filter on animated layers.
- Check 390x844 and 360x640 portrait, both handed layouts where relevant. Retry/primary buttons never blocked.
- Run `npx tsc --noEmit` and `npx vitest run` before reporting. Do not run `npm run build:artifact` (lead does).
- Final report: short, no code dumps: files changed, items/IDs added, bytes added (estimate), what was verified in a real browser, anything not done.
