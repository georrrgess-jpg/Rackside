# V17 Content: new gear in every slot, and a new price scale

Owner: Content. Files: `src/game/chapters-v17-items.ts` (catalog), `src/game/prices.ts` (price scale), `src/game/collections.ts` (five outfits),
`src/ui/cardart.ts` (emblem and frame art), and the new look code in `src/render/cuemodel.ts`, `balls.ts` and `table.ts`.
Nothing here changes the save format (`SAVE_VERSION` is untouched) or any coin reward, XP value or level.

## 1. What was added

44 pieces, stable ids `v17-<slot>-<name>`. 37 are sold for coins at venues spread along the whole ladder (so each new venue has something fresh
to buy); 7 are earned at player levels and never show a price. Every item resolves through `item()`; a save that has never seen V17 simply owns none of it.

| Slot | Count | New look | Coin items (price, venue) | Earned |
| --- | --- | --- | --- | --- |
| Cue | 8 | six inlays: sunburst, knot, feather, constellation, filigree, ripple; four butt materials: amber, lapis, snakewood, obsidian; two wraps: python, ribbed | Tideline 450 (Maple Rec), Rattler 850 (Vinyl Room), Heather Knot 1,050 (Glasshouse), Crane Feather 1,650 (Ember Theater), Honey Scroll 1,950 (Lantern Library), Sunrise Deco 2,650 (Clocktower Loft), Night Atlas 3,400 (Lighthouse Keep) | Halo Opal, level 26 |
| Ball set | 8 | five finishes: terrazzo, topo, vinyl, lattice, aurora | Terrazzo Plaza 500, Topo Trail 800, Record Shop 950, Tortoise and Brass 1,300, Opaline Tide 1,750, Gilt Lattice 2,100, Aurora Veil 3,000 | Obsidian Gold, level 33 |
| Cloth | 8 | five weaves: seigaiha, honeycomb, meander, sashiko, bamboo | Bamboo Grove 400, Sashiko Indigo 550, Wave Crest 800, Wax Cell 950, Meander Teal 1,350, Petrol Moire 1,600, Claret Herringbone 2,500 | Fog Velour, level 24 |
| Trim | 6 | six table-trim finishes: burl, zebra, carbon, brushed, inlay, marble | Walnut Burl 700, Zebra Row 1,000, Stealth Carbon 1,300, Gilded Inlay 1,700, Steel Brush 2,000, Verde Marble 2,500 | none |
| Chalk | 4 | tinted dust cubes | Violet Dust 300, Rose Quartz 350, Citrus Pop 400, Gold Dust 600 | none |
| Ferrule | 2 | copper and jade | Ember Copper 400, Jade Ferrule 550 | none |
| Emblem | 4 | drawn SVG art: laurel, rack, comet, eclipse | Laurel Eight 750, Full Rack 600 | Comet Run (level 20), Total Eclipse (level 31) |
| Card frame | 4 | drawn SVG art: filigree, neon line, ticket, rope | Gilt Filigree 900, Neon Line 700 | Ticket Stub (level 22), Rope Line (level 28) |

Shelf tiers: classic, rare, epic and legendary are all represented (Tideline and the cheap cloth are classic; Night Atlas, Sunrise Deco, Aurora Veil,
Claret Herringbone and Verde Marble are legendary; the level rewards carry an explicit `tier`).
The V17 catalog is exempt from the legacy-price raise (it is authored directly on the new scale: see section 3) and is marked "newest" in the Shop.

### Outfits (collections)

| Outfit | Pieces |
| --- | --- |
| Indigo Tide | Tideline, Crane Feather, Sashiko Indigo, Wave Crest, Opaline Tide |
| Naturalist | Rattler, Bamboo Grove, Tortoise and Brass, Topo Trail |
| Gilded Age | Honey Scroll, Sunrise Deco, Meander Teal, Claret Herringbone, Gilt Lattice |
| Night Sky | Night Atlas, Petrol Moire, Aurora Veil |
| Sunday Market | Heather Knot, Wax Cell, Terrazzo Plaza, Record Shop |

## 2. Look techniques

Everything is drawn in code and baked lazily, once. No image files, no new fonts.

**Cues** (`cueMarkup`, SVG). Each new inlay is a short generator of paths in the butt colour, accent and accent 2:
- `sunburst`: a rising sun, alternating gold rays fanning from a disc at the centre, framed by a thin band at each end
- `knot`: a two-strand interlace weaving over and under down the forearm, a bead at every crossing
- `feather`: a single plume, a spine with slanted barbs on both sides and a notched vane outline
- `constellation`: a star chart, hair lines joining a handful of four-point stars and dust dots
- `filigree`: a scrolling vine, curls spiralling off a centre stem on alternating sides with leaf buds between
- `ripple`: water rings spreading from a drop at the centre, alternating colours fading outward, clipped by the cue's edges

Patterns that are made of thin line work are listed in `INK_PATTERNS`, so at match scale they get an ink underlay (`#07050a`) and still read against the butt.
New butt materials are gradients plus a pattern layer: `amber` (lit translucent resin with trapped bubbles and a fracture line), `lapis` (deep blue stone with gold pyrite flecks and calcite veins), `snakewood`
(red-brown with dark rosette speckle) and `obsidian` (near-black glass with a violet sheen band and fracture arcs). Wraps `python` (offset scale rows) and `ribbed` (alternating lit and shaded ribs).
Amber, obsidian and lapis join the glossy list; sunburst joins the `broad` list (no pearl sheen over a wide inlay).

**Balls** (`balls.ts`, per-texel in `buildTex`, projected on the cube map the sprite sampler already uses):
- `terrazzo`: poured stone, chips of cream, deep and bright aggregate scattered through the body (cell noise)
- `topo`: closed height lines of a fractal noise field wandering over the ball, every fifth heavier (a trail map)
- `vinyl`: fine concentric grooves around each number disc and a bright ring at the label edge
- `lattice`: quilted diamonds in gold line on the bias, a stud at every crossing and a soft puff in each diamond (line width 0.13 at match size, 0.075 close up)
- `aurora`: wavy curtains of teal, violet and rose glow drifting over the body colour, bent by two sine fields

Each uses the existing `Finish` (spec, depth, rim) and `small` / `det` scaling for in-match size versus the product sheet.
The existing rule for the 8 ball (clamped near black) covers the new finishes, and now also tortoiseshell and abalone, whose flecks ran bright.

**Cloth** (`weaveTile` in `table.ts`): five new weaves as per-pixel tiles with a hard alpha cap of about 22 of 255 (the cloth stays flat enough that balls
read): `seigaiha` (overlapping wave arcs, 32 px tile), `honeycomb` (hex lattice with lit cells, 84 px, visits only the cells that can be nearest: 7 ms),
`meander` (Greek key in 3 px steps, 24 px), `sashiko` (stitch dashes and a cross per square, 32 px), `bamboo` (end-to-end canes with a node ring, 32 px).
All are baked once per weave (1 to 7 ms each) and cached.

**Trim** (`paintTrimFinish` in `table.ts`): after the wood gradient, grain and gloss, the finish is painted on the frame, clipped to it: `burl` (swirled
knots), `zebra` (bold dark stripes across each rail), `carbon` (satin twill), `brushed` (steel with fine streaks), `inlay` (a gold marquetry line, a diamond
at each corner), `marble` (pale clouds and two vein weights). The finish key is the trim's `pattern`; it is part of the baked-table cache key.
Because a material cannot show on a whole-table thumbnail, a V17 trim preview is baked at 0.8 scale and cropped to one corner (pocket, cap, sights and both
rails): the Shop card, the product sheet and the Locker all use it.

**Cards** (`cardart.ts`): emblems and frames are inline SVGs on a 160 x 100 plate in the item's three colours (`a` main, `b` deep, `c` highlight),
returned by `cardArt()` and used by `cardSwatch`. A CSS rule lets the drawn emblem take the whole plate (the global `.emblem` badge rule is 34 px).

## 3. Price scale

One central place, `src/game/prices.ts`; applied once in `data.ts` where `ITEMS` is assembled (the catalog files still state their own authored prices).

| Shelf tier (legacy price) | Multiplier |
| --- | --- |
| Classic (under 400) | x1.38 |
| Rare (400 to 799) | x1.45 |
| Epic (800 to 1,499) | x1.52 |
| Legendary (1,500 and up) | x1.60 |

The product is rounded to the nearest 25 under 1,000 and the nearest 50 from 1,000 (never less than legacy + 25). The function is monotone, so an item never
moves to another shelf; the tier edges (400 / 800 / 1,500) and the cue-material edges (300 / 600 / 1,000) go through the same function and become
575 / 1,200 / 2,400 and 425 / 875 / 1,500. The legacy price of every raised item is kept in `LEGACY_PRICE` (read by the tests and this document).
Earned items (price -1) and free defaults (price 0) are never touched. The only exemption is the `v17-` prefix.

Measured over the 199 items that were raised (before and after, by the tier they sit in now):

| Tier | Items | Average rise | Range | Mean price |
| --- | --- | --- | --- | --- |
| Classic | 37 | +37.6% | +33% to +42% | 298 to 410 |
| Rare | 65 | +44.8% | +42% to +47% | 593 to 858 |
| Epic | 72 | +51.9% | +50% to +54% | 1,083 to 1,645 |
| Legendary | 25 | +60.1% | +59% to +61% | 1,778 to 2,846 |

The whole raised catalogue goes from 171,965 to 260,550 coins (+51.5%). Examples: Club Colors 200 to 275, Dusk Stripe 350 to 475, Brass Ferrule 240 to 325,
Trophy Shelf 300 to 425; the dearest legacy cue, Marble Peak, goes 2,350 to 3,750. The cheapest starters are 200 (two chalks) and 275 (the first cues);
`STARTER_CAP` is 350 for anything that was 250 or less.

Text that quoted a price now reads it from the item (the result-screen cue button, the economy recommendation, the Goals descriptions for Club Colors,
Trophy Shelf and the Brass Rail).

## 4. Does the player stay unblocked?

Progress is gated by XP (venues, rivals, cups, levels) and never by coins; coins only buy cosmetics. Earned items are granted from XP, wins and quests
exactly as before, so nothing a player needs for a venue got more expensive.

Coin income is unchanged: a rack pays 125 coins for a win and 75 for a loss (60 and 40 XP), the first academy clear pays 50, a first cup title adds 180,
and levels 18 to 38 add 200 each. Playing all wins from zero to the last venue (20,300 XP) pays about 42,300 coins from racks alone.

| Venue (opens at XP) | Venue shelf | Cheapest piece | Median piece | Wins in the gap to the next venue |
| --- | --- | --- | --- | --- |
| Maple Rec (80) | 6 | 275 | 450 | 2 (250 coins) |
| Corner Diner (280) | 5 | 375 | 525 | 3 (375) |
| Vinyl Room (640) | 5 | 575 | 850 | 5 (625) |
| Night Market (1,200) | 4 | 450 | 800 | 6 (750) |
| Glasshouse (2,280) | 4 | 800 | 1,200 | 7 (875) |
| Ember Theater (3,600) | 5 | 900 | 1,350 | 9 (1,125) |
| Lantern Library (5,575) | 6 | 1,000 | 1,550 | 19 (2,375) |
| Clocktower Loft (7,925) | 6 | 1,200 | 1,800 | 23 (2,875) |
| Lighthouse Keep (10,675) | 6 | 1,350 | 2,000 | 26 (3,250) |
| Sapphire Vault (16,450) | 6 | 1,600 | 2,500 | 32 (4,000) |

Reading the table: through the first venues the cheapest new piece costs about one gap of play, so a player who keeps winning can afford the newest cheap piece
at each stop. Deeper in, the gaps grow faster than the prices (a venue gap pays 2,400 to 4,100 coins from Lantern Library on, against cheapest pieces of
1,000 to 1,750), so one shelf item per venue stays within reach while the full set is a long-term collection. That was already true before V17: the whole
catalogue (305,850 coins with V17) is several times what racks alone pay by the last venue, and the raise stretches that goal rather than blocking any step.
The first purchase moved from two wins (200) to three (275) at Maple Rec; two of the economy tests state exactly that.

## 5. Tests

- `tests/v17-content.test.ts`: counts per slot (8, 8, 8, 6, 4, 2, 4, 4), unique ids, stable id pattern, name and description length caps, coin items on real
  venues with round prices, earned items unpriced and level-earned, all four shelf tiers present, every look name handled by its renderer (inlays, mats, grips,
  finishes, weaves, trim finishes, emblem and frame art), no repeated cue look, every cue drawn without NaN and with an ink underlay at match scale for the
  new inlays, cloth lightness and contrast, white parts and the 8 ball readable on every new cloth, numerals in ink on a bright disc, the 8 ball black and
  stripes distinct from solids at match and close-up detail on every new ball set, the outfits (five, all V17 coin items, each in one collection).
- `tests/prices.test.ts`: the multiplier grows with tier, round numbers, monotone, tier edges move with the prices, every purchasable item raised (the only
  exemption is the V17 catalog), average rise per tier inside +35% to +65% and increasing, no earned item priced, starters at or under `STARTER_CAP`, prices rise by
  tier within each slot on average, tier preserved.

Existing expectations that legitimately changed with the new prices or the new stock:
- `content.test.ts`: authored-venue counts and the venue price rows are measured on the pre-V17 set (`BASE` excludes V17) and use `raisePrice` for expected prices;
  Club Colors, Trophy Shelf and Brass Ferrule are checked as legacy 200 / 300 / 240 and now 275 / 425 / 325.
- `progression10.test.ts` (remastered cue prices through `raisePrice`; cue count excludes V17), `v11-content.test.ts` (prices through `raisePrice`, tier by `tierOfPrice`),
  `v12-catalog.test.ts` (tier by `tierOfPrice`; V17 is not "old" stock), `v12-venues.test.ts` (shelf and trim counts exclude V17 items placed in V12 venues),
  `v3.test.ts` (225-coin purchase on the new scale leaves 300, not 175), `studio.test.ts` (Maple Rec has six coin pieces: the V17 Tideline).
- `economy.test.ts`: four losses open Rooftop with 300 coins and afford the 275-coin cue (25 coins left, not 100). `progression8.test.ts`: two wins open Maple Rec,
  a third affords Gym Maple (375 coins, then 100 left after buying, not 50).
- `v13-shop.test.ts`: V17 is the newest stock; V13 and V12 are "New" only.

## 6. Size and performance

About 31 KB minified for everything V17 added or changed (catalog 8.7, card art 5.4, cue looks 6.8, trim and cloth 4.3, ball looks 2.4, price scale 0.7,
collections 1.1, the rest small), well inside the 70 KB budget.

Measured in a browser (single run, desktop CPU): cloth weaves 0.3 to 7 ms each (once); trim bake at 0.8 scale plus crop 1.5 to 4 ms; one ball texture build of
a new finish 1 to 12 ms at match size and 7 to 23 ms at close-up size (the painter builds one cube face per task when warming). Trim previews still bake
one per idle task, off the main thread's critical path, exactly as before. The Shop and Locker code is unchanged apart from the swatch art.

## 7. Verified

Screenshots at 390 x 844, device scale 2, in `docs/screenshots/v17/`: `content-shop-cues.png`, `content-shop-balls.png`, `content-shop-cloth.png`,
`content-shop-trims.png`, `content-shop-cards-extras.png` (chalk, ferrule, emblem and frame cards, with the earned section that shows no price),
`content-sheet-night-atlas.png` (a product sheet), `content-locker.png` and `content-match.png` (Wave Crest cloth, Aurora Veil balls, Gilded Inlay trim).
