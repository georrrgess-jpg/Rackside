# V16 Club Locker

The Locker (Club > Locker) is where players change their cue, balls, cloth, trim and smaller pieces. V14 made it a
fixed pane with a scrolling grid (docs/V14_LOCKER.md). Players still found it plain and cluttered. On a fresh save,
over half the screen was buttons and empty space: an Owned/All switch, "Compare", a "See all 202 cues" row, a dashed
"Save this look" button and a "Preview and compare" row. It also never showed the whole loadout at once. V16 keeps
the pane, the data, the save format, the economy and the actions. It changes what the pane shows.

## What changed

**Your setup stage** (`lockerStage` in `src/ui/screens.ts`). The top of the pane is a little table in the player's
own gear:

- the cloth, with its weave;
- the trim's woods on the rails, with metal pocket caps and sights;
- the cue ball and a small rack, in the player's ball set;
- the cue, lined up behind the cue ball.

The stage is built from layers so that an equip repaints only what changed. The cloth and trim are CSS variables
(`lockerStageVars`). The cue is the cached cue image. The balls share one canvas, painted with the real ball renderer
in 6ms slices (`paintStage` in `src/features/locker.ts`). Changing the cue swaps one image. Changing the cloth or
trim only recalculates style. Changing the balls repaints four balls, sliced across frames. The stage's Studio
button is the one "try it in the Studio" path.

**Slot tabs with thumbnails**. There are five tabs: Cue, Balls, Cloth, Trim and More. Each shows what is equipped
in that slot: a small cue, one real ball, a cloth swatch, or a rail-and-cloth trim swatch. The open tab is lit
turquoise. "Felt" is now called "Cloth", the Shop's word. More still opens a Card / Room / Extras sub-choice.

**One uniform card grid**. The grid has 3 columns on phones and fills automatically on wider screens and in
landscape.

- "Your cues" shows only what the player owns. Tap a card to equip it.
- Collections of more than 9 items get tier headers. The equipped card leads its own tier group, so no row is left
  mostly empty; the stage already shows the whole setup. Short collections stay one grid, with the equipped card
  first.
- The equipped card has a turquoise frame, a glow and an "Equipped" pill.
- Other owned cards show their tier name in the tier colour, right under the name. Cards are compact: 54px art, then
  the name and the tier or price chip with no gap. That is about 1.5 more rows above the fold at 390x844 than the
  first V16 draft.
- Cue cards show the cue on a diagonal, so it reads at card size, with the inlay loupe.

**Tier frames**. Every card is framed in its tier's colour. These are the Shop's colours: Rare #6aa8ff, Epic #b68cff,
Legendary #ffc45f, and earned gold #ffd680. Cards above Classic also carry a tier gem, and Legendary cards have a soft
gold glow. Classic is neutral, because turquoise means Equipped.

**Get more** (`lockerSuggest` in `src/ui/locker-model.ts`, which is pure and tested). This shelf shows up to 6 Pro
Shop items for the slot that the player does not own, with price chips. Items the player can afford come first, best
first. Then come open items they need more coins for, cheapest first, then items at later venues. Rewards are never
listed, since they are earned, not sold. Tapping a card opens the existing Shop sheet (`sp-open`). "Shop all ..."
(`lk-shop:<cat>`) opens the Pro Shop on that category (`sp-cat`). This replaces the Owned/All switch, the "See all"
row and "Compare".

**Saved looks**. The saved loadouts are a row of chips, with a solid "Save current look" chip (`st-lo-save`). When
all three slots are full, it becomes "Manage looks", which opens the Studio. The After Hours promo stays between Get
more and Saved looks.

**Equip in place**. As in V14, an equip patches the open screen instead of re-rendering it:

- the two affected cards;
- the stage layer that changed, which slides or glows in;
- the slot tab's thumbnail and label;
- the stage's accessible label.

The new card pops. Scroll position and focus are kept, and nothing in the grid moves. All motion is transform and
opacity, and it is off under reduced motion.

**Slot switches swap only the picker**. `lk-slot` replaces the scroll pane's contents and toggles the tabs. It no
longer re-renders the Club, so the stage's canvases are not repainted.

## Removed

- The V14 showcase (`lockerShowcase`), the Owned/All switch (`lk-view`), "Compare", "See all N" and "Preview and
  compare". The model's `lockerLayout(…, 'all')` is still there and tested.
- The Locker's earn sheet. Unowned cards always open the Shop sheet, which already explains rewards.

## Measurements

These were taken on a static `vite build` + `vite preview`, at 390x844 under 4x CPU throttle, with a veteran save
(every item owned):

| | V14 | V16 |
|---|---|---|
| Equip tap, synchronous work | 17-37 ms | 16-33 ms |
| Equip tap to next frame | 32-150 ms | 38-89 ms (the first toast of a session adds ~200 ms, as before) |
| Slot switch, synchronous work | full re-render | 26-61 ms (Cue, 202 cards, is the slowest) |
| Slot switch to next frame | 58-305 ms | 68-189 ms |
| Re-render keeps grid position | 4800 → 4800 px | 1500 → 1500 px |

The remaining long tasks (50-80 ms) after a switch come from the shared background bakes: Shop ball cards, cue
loupes and trim previews. These are unchanged.

## Files

- `src/ui/locker-model.ts`: adds `lockerSuggest`, `pluralOf` and each group's Shop category, and drops `cols`.
- `src/ui/screens.ts` (Locker part only): `lockerStage`, `lockerStageVars`, `lockerCloth`, `lockerThumb`,
  `lockerSlotLabel`, `lockerPicker`, `lockerTile`, `lockerTileState` and `locker`.
- `src/features/locker.ts`: the stage and thumbnail ball painter, `lk-slot` (swaps the picker only), `lk-shop`,
  `lk-tap` and the in-place patch.
- `src/features/locker.css`: rewritten.
- `tests/locker.test.ts`: covers the Get more ordering, Shop links, the stage and tabs, Yours/Get more card counts
  and a fresh save.

## Screenshots

`docs/screenshots/v16/`, taken at device scale 2:

- `locker-390-fresh.png`: a fresh save, with one cue and the Get more shelf;
- `locker-390-veteran-cues.png` and `locker-390-veteran-balls.png`: everything owned, with tier headers;
- `locker-320-veteran-cloth.png`: the smallest phone, with the round Studio button;
- `locker-844-landscape-cloth.png`: landscape, with the stage and tabs on the left.
