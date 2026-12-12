# V20 content: five collections, 56 cosmetics

Catalog: `src/game/chapters-v20-items.ts`. Collections: `src/game/collections.ts`. All art is drawn in code and cached; there are no new image files.

## Collections
| Collection | Colours | Cues | Cloth | Balls | Trim |
|---|---|---|---|---|---|
| Koi Garden | vermilion, ink blue, gold leaf, jade | Koi Pond, Vermilion Fan, Golden Seam | Shippo Jade | Koi Scale, Golden Mend | Vermilion Lacquer |
| Velvet Hour | black lacquer, champagne, emerald, oxblood | Fanfare, Champagne Damask, Skyline Club | Emerald Fan, Oxblood Waffle | Champagne Chrome | Oxblood Tufted |
| Mesa Bloom | terracotta, sand, sage, turquoise | Flame Stitch, Mesa Dusk, Turquoise Trail | Sage Waffle, Rust Bargello | Desert Geode, Amethyst Geode | Rattan Cane, Turquoise Mosaic |
| Deep Orbit | midnight, chrome, nova pink, cyan | Nova, Iron Meteor, Event Horizon | Navy Starfield, Plum Nebula | Comet Smoke, Satellite | Launch Stripe |
| Tide Pool | coral, aqua, sea teal, pearl | Coral Shell, Rip Current | Lagoon Ripstop, Tidewater Stitch | Pearl Diver, Sea Foam | Sea Copper |

Earned at a player level, never sold, and in no collection: Planet emblem (22), Graphite Fan (24), Mesa Mirage (28), Orbit frame (31), Jade Koi (35), Platinum Mend (37).

The extras are 3 chalks, 3 ferrules, 4 emblems (koi, mesa, fanfare, planet) and 4 frames (stitch, deco, kintsugi, orbit).

## Prices
Prices are set directly on the final scale. `PRICE_FINAL` in `game/prices.ts` exempts these items from the legacy raise.

| Slot | Coins |
|---|---|
| Cues | 600 to 3,600 |
| Cloth | 500 to 2,300 |
| Ball sets | 700 to 3,200 |
| Trims | 875 to 3,300 |
| Chalk | 375 to 525 |
| Ferrules | 500 to 675 |
| Emblems | 800 to 950 |
| Frames | 950 to 1,250 |

## Render vocabulary
These lists are exported for the Cue Studio and other code to use.
- `render/cuemodel.ts`
  - `V20_CUE_PATTERNS` (inlays): koi, fan, kintsugi, bargello, nova, mesa, nautilus, skyline. All have an ink underlay and get thicker strokes at match scale.
  - `V20_CUE_MATS` (butt materials): malachite, damascus, birdseye, meteorite.
  - `V20_CUE_GRIPS` (wraps): shagreen, rattan, quilted.
  - All of these are drawn from the item colours, so they work with any colour combination.
- `render/balls.ts`: `V20_FINISHES` are kintsugi, nacre, smoke, chrome, geode and scale. Each is baked into the per-ball texture, and the 8-ball darkness is capped so it stays legible.
- `render/table.ts`
  - `V20_WEAVES`: shippo, decofan, bargello, starfield, ripstop, waffle. These are baked into the table.
  - `V20_TRIM_FINISHES`: verdigris, rattan, tufted, piano, mosaic, racing.
- `ui/cardart.ts`: `V20_EMBLEMS` and `V20_FRAMES`.

## Shop
- New stock shows under "New" (`collections.isNewest` is now V20 only).
- Fix: "Show N more" in the shop now opens. Section keys like `cue:sale` were being split by the action router.

Screenshots are in `docs/screenshots/v20/content-*.jpg`. Tests are in `tests/v20-content.test.ts`.
