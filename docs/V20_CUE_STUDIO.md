# V20 Cue Studio

Design your own cue part by part, forge it into a design slot, and play with it.

## Where
- **Club > Locker > Cue**: a "Cue Studio" tile at the top of *Your cues*, then *Your designs* (forged cues as normal Locker tiles tagged **Custom**: tap to equip).
- **Pro Shop**: the same tile on the Top and Cues shelves.
- Until the studio is opened once, both tiles carry a pulsing **New** badge. It is not a popup, so it never enters the sheet queue.

## Files
- `src/game/cuestudio.ts`: the pure model. It holds the part lists, palettes, store repair, unlock rules, prices, forge/equip/buy-slot and the synthetic items.
- `src/features/cuestudio.ts` + `cuestudio.css`: the screen (`cuestudio`), live preview, animations and entry slots.
- Small hooks in shared files:
  - `data.ts`: `setCustomItems`. `item()` resolves `cs-N`, and tip/ferrule colours read through `item()`.
  - `save.ts`: repair publishes the designs before it checks owned and equipped.
  - `controller.ts`: the match look carries a custom cue's full build.
  - `ui/cue.ts`: custom art is cached by look, not id.
  - `ui/screens.ts`: a `lk-cue-top` slot and the "Custom" tag.
  - `shop.ts`: a `shop-studio` slot.
  - `studio.ts`: collection counts skip `cs-N`.

## Data
`save.ext['cue-studio']` = `{ v, slots (3..8), designs[slot] | null, forges, seen, cur, draft }`. Every load repairs it field by field: unknown parts fall back, colours must be `#rrggbb`, and names are sanitised to 18 characters. `SAVE_VERSION` is unchanged.

A forged design becomes the item `cs-<slot+1>` (slot `cue`, price -1). It is added to `owned`, so `equip`, loadouts and the Locker all work. It never joins `ITEMS`, so counts, collections, the Shop and price tests are untouched. The trim choice sets the render tier: House = basic, Pearl = premium, Gold leaf = legendary.

## Unlocks
- **Free**:
  - Butt: maple, ash, walnut, ebony, lacquer.
  - Inlay: four-point, bands, rings, stripe, dots, chevron.
  - Wrap: nylon, linen, leather, no wrap.
  - Build: 0/4 points, plain sleeve, House/Pearl trim, steel/brass/black joint, maple shaft.
- **Everything else**: unlocks when you own any catalog cue that uses it. The lock tells you which cue, with a link to its Shop sheet. New renderer lists (`V20_CUE_*`) join automatically. A part no cue uses yet opens at level 6.
- **Studio exclusives**: Gold-leaf trim (Ranked Shark), Rose gold (level 5), Gunmetal (level 9), Platinum (Ranked Phantom).
- You can **preview** locked parts on your cue. Forging needs every part unlocked.

## Economy
- First forge is free.
- After that: 100 workshop time, plus 50 per collected butt/inlay/wrap, plus extras (6 points 25, checker/stack sleeve 40, carbon 60 / stained 30 shaft, ivory joint 30, Pearl 30 / Gold 150 trim, metallics 15 / rare 40). Rounded to 5, capped at 750.
- For scale: shop cues cost 350 to 4,700 (median 1,550).
- Extra design slots: 1,000 / 1,500 / 2,000 / 2,500 / 3,000, up to 8.

## UI and motion
- **Hero**: one inline SVG on a lit workshop stage.
  - Drag up/down rolls the light (the specular and shade bands follow the taper).
  - Drag sideways tilts the cue, or pans when zoomed.
  - Pinch or the mouse wheel zooms.
  - Tapping a part opens its tab and zooms to it.
- **Tabs**: Butt, Inlay, Wrap, Points (& veneer), Sleeve (& trim), Joint, Shaft, Tip (ferrule & tip), Colours, Name.
- **Controls**: chips with lazy SVG previews; 12 to 16 swatches per colour role plus metallics; Inspire me; Undo/Redo; a build sheet with the price breakdown; Forge, Equip, Play.
- **Animations**:
  - Intro: butt and shaft slide together, the collar screws in, sparks and chalk dust.
  - Every change: a light sweep, a cross-fade, and a pulse on the changed region.
  - Forge: heat glow and embers; the cue spins and lands; the name is engraved on the plate; sparks and confetti; haptics.
  - Idle: a CSS bob.
- **Cost when idle**: the particle canvas runs only while particles live. Everything stops on leaving the screen, and reduced motion turns it all off.

Screenshots: `docs/screenshots/v20/studio-*.jpg` (390x844 and 320x568).
