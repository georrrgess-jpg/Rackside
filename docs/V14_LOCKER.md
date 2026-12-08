# V14 Club Locker picker

The Locker (Club > Locker) is where players pick their cue, ball set, cloth, trim and the smaller pieces. Players
called the V10 version "kind of confusing and hard to navigate". This redesign keeps the same data, save format,
economy and actions (`equip`, `sp-open`, loadouts, Studio). It changes how the picker is laid out and how it responds.

## What was wrong (V10)

- The equipped preview card scrolled away as soon as you browsed.
- The seven slots (Cue, Balls, Felt, Trim, Card, Room, Extras) sat in a small strip that scrolled sideways, below the
  preview, the After Hours promo and the loadout chips.
- The grid was one flat, unsorted wall: 68 owned cues that all looked alike, each with a tiny "Equip" label.
- Unowned items were hidden in a collapsed "201 more cue items" list, as rows with no art.
- Every equip re-rendered the whole Club.

## What changed

**One pane that stays put** (`.screen.club.lk-on`). The Club screen stops scrolling on the Locker tab. The showcase
and the slot tabs are fixed at the top, and only the grid below them scrolls, in its own container (`.lk-scroll`).
This keeps both in view without a sticky bar laid over the content, which the layout sweep's
`bar-covers-viewport` rule (12% of the viewport) would flag. In landscape (≤500px tall) the showcase and tabs form
a left column and the grid a right column.

**Showcase** (`lockerShowcase` in `src/ui/screens.ts`). It shows the open slot's equipped item, large:

- Cue: the cue art across the card, with a loupe on its inlay.
- Balls: four real balls (1, 10, 8 and the cue ball) on the player's own cloth colour. They come from the sliced,
  budgeted `warmBallPreview` bake, at 6ms per frame.
- Felt: the Shop's cloth close-up (`paintShowcase`), with the rail and a ball from the player's set.
- Trim: a corner close-up of the baked trim preview.
- Other slots: their swatch.

It also shows the name, a tier pill and an "Equipped" pill. It is 112px tall, 86px on short phones (≤720px tall).
When an item is equipped, the showcase swaps with a 240ms transform and opacity animation.

**Slot tabs**. Five equal tabs, each with an icon: Cue, Balls, Felt, Trim and More. They fit at 320px wide with no
horizontal scroll, and each is at least 48px tall. More opens a Card / Room / Extras sub-choice at the top of the
grid. The tabs use `role="tab"` and `aria-selected`. Tapping the open tab again scrolls its grid back to the top.

**Structured grid** (`lockerLayout` in `src/ui/locker-model.ts`, which is pure and tested):

- The equipped item comes first, as one compact full-width row.
- Then come tier sections in this order: Legendary, Epic, Rare, Classic, Earned. Each has a coloured header and a
  count.
- The Locker uses the Shop's own tier names, so the entry tier is "Classic", not "Common". A test keeps the
  Locker's tiers equal to the Shop's `tierOf` for every item that is sold. Rewards go under Earned, and free
  starters under Classic.
- An **Owned / All** switch sits above the grid. Owned is the default and shows counts. All mixes unowned items into
  the same sections, after the owned ones, cheapest first.
- Under Owned, a "See all N cues" row at the end leads to All.
- Cues and trim use 2 columns. Balls, felt and the More groups use 3.
- Tiles show a larger name (two lines kept free), the art, and one state line:
  - a turquoise **Equipped** pill, and the tile is highlighted;
  - an outlined **Equip** pill (the tap affordance) for owned items;
  - for unowned items, dimmed art with a lock and the price in coins, "Opens at <venue>", or the earn text.

**Locked items in context**. Tapping an unowned item that is sold opens the existing Shop sheet (`sp-open:<id>`).
Tapping an earned-only item opens a small sheet with "How to earn it" (`earn.text`) and a "Show me" button that
uses the same action as `itemState`. The buried details list is gone.

**Equip in place** (`lk-tap` in `src/features/locker.ts`). Tapping an owned item:

- calls `equip()` and persists;
- patches the open screen: the two affected tiles' classes, `aria-pressed`, labels and state lines, plus the
  showcase;
- does not re-render, so scroll position, focus and the grid are unchanged;
- pops the new tile's badge and swaps the showcase art;
- shows the toast "applies from the next rack" during a live rack, or "You will see it in your next rack"
  otherwise.

The live rack keeps its `rackLook` snapshot exactly as before. Tapping the equipped core item (cue, balls, felt or
trim) changes nothing; it pulses the tile and shows "<name> is equipped". Removable pieces (emblem, frame, lounge
pieces and so on) still come off when you tap them, as in V10. The equipped row stays where it is, so nothing moves
under the finger. It is re-sorted the next time the slot opens.

**Re-renders keep your place**. Switching slot or view re-renders, then plays a 200ms fade-in on the pane. Nothing
replays the old `stagger`. Any other re-render restores the grid's scroll position from `lockerUi.scroll`. This
covers buying from the Shop sheet, applying a loadout, and coming back to the Club.

**Decluttered**. The loadout chips ("Looks"), the After Hours promo and a "Preview and compare" row (Studio) now sit
at the end of the grid. A small "Compare" link (44px target) sits next to the Owned/All switch. Studio is unchanged.
Goals and Trophies are unchanged.

## Performance

These are the choices made after profiling at 4x CPU throttle:

- **Off-screen tiles skip rendering** (`content-visibility: auto` per tile). Every tile in a grid has the same
  height, and the locker measures one into `--lk-th`. This makes the placeholder size exact, so a restored scroll
  position lands on the same row.
- **Cue loupes only near the viewport**, added through an IntersectionObserver on the pane. The Shop's loupe baker
  measures every loupe in the document. Measuring 200 skipped tiles forced each one to render, which cost about
  1 second in All.
- **The first 24 cue images load eagerly and the rest lazily.** An SVG cue image is decoded on the main thread.
  Loading 200 eagerly cost about 2s under All, while lazy-loading everything made the first screen pop in.
- **No `mask-image` on the scroller.**
- Ball tiles use the Shop's cached, near-viewport ball cards (`paintCardBalls`). The trim and felt swatches keep
  their existing idle bakes.

Measured with Playwright at 390x844, a third of items owned, under `Emulation.setCPUThrottlingRate` 4:

| | V10 (HEAD) | V14 |
|---|---|---|
| Equip tap, synchronous work | 45-66 ms | 17-37 ms |
| Equip tap to next frame | 94-161 ms | 32-150 ms (typically 45-85) |
| Scroll position after equip | kept (full re-render) | kept (no re-render) |
| Wheel scroll through Owned cues, frame p95 / max | 17-33 / 33-67 ms | 33 / 50-83 ms |
| Slot switch to next frame | (full re-render) | 58-305 ms (felt is the slowest on a first visit: weave swatches) |
| All cues (202 tiles) to first frame | n/a (40 rows max) | about 0.6-0.9 s (from 2.8 s before the fixes above) |
| Re-render keeps grid position | n/a | 4800 → 4800 px |

Layout sweep (`scripts/layout-sweep.mjs --core --match --sheets` against a `vite preview` of this build): 660 screen
states, 0 issues.

## Files

- `src/ui/locker-model.ts` (new): the groups, tiers, `lockerLayout`, `showcaseSlot` and session state
  (`lockerUi`).
- `src/ui/screens.ts`: `lockerArt`, `lockerTileState`, `lockerTile`, `lockerShowcase` and `locker`, which replace
  `LOCKER`, `lockerGroup` and `lockerMissingRow`. `clubScreen` adds `lk-on` on the Locker tab.
- `src/features/locker.ts` (new, imported from `src/features/index.ts`): the actions `lk-slot`, `lk-view` and
  `lk-tap`, the earn sheet, the in-place patch, the showcase painters, loupes and scroll memory.
- `src/features/locker.css` (new): all Locker styles. The dead V10 `.lk-preview`, `.lk-strip`, `.lk-slot` and
  `.lk-miss` rules were removed from `src/ui/flow.css` and `src/styles.css`. `.lk-item` stays because After Hours
  uses it.
- `src/features/shop-show.ts`: the cloth close-up accepts a stage narrower than 200px.
- `tests/locker.test.ts` (new): 10 tests for grouping, ordering, tiers against the Shop, the More groups, the
  rendered markup and Goals/Trophies.

The old `filter:` and `equip:` actions in `src/app.ts` are unchanged. Goals still uses `equip:`, and the Shop's
"See it in the Club Locker" still sets `clubUi.filter`. Both work with the new picker.

## Screenshots

The scratchpad is session-local and may be cleared:
`/tmp/claude-0/-home-user-Rackside/2a197031-b005-50a7-9e18-a4a7aafcdaf7/scratchpad/locker/`

- `before/`: V10 at 390x844, 360x640, 320x568 and 844x390, with fresh, a-third-owned and all-owned saves.
- `after/`: the same matrix plus More, All, a scrolled grid, equip mid-scroll (`390x844-equip-midscroll.png`) and
  the earn sheet.
- Scripts: `shots.mjs` (screenshot matrix), `perf.mjs` (behaviour and latency checks), `base-perf.mjs` (V10
  against V14) and `prof.mjs` (CPU profile).

## Open items

- **A "New" filter** (recently acquired) was skipped. It needs acquisition times, which the save does not store,
  and the brief ruled out save changes.
- **The tier label is "Classic", not "Common"**, to match the Shop, quests and chest drops.
- **`decorateLocker` in `src/features/shop.ts` is now a no-op.** It looks for `.lk-item` cue tiles on the Club
  screen. The new Locker adds its own loupes. Remove it when someone next touches shop.ts.
- **The felt tab's first open costs about 200ms at 4x throttle.** The cloth weave swatches are baked once per
  weave. This is unchanged from V10 and could move to an idle prewarm, like the trim previews.
- **On a 320x568 phone the grid pane is about 200px tall.** The Club header and the Locker/Goals/Trophies bar take
  about 130px above the showcase. Shrinking those is outside this change.
- **Tiles keep two lines for the name and the state** so heights stay uniform, which is needed for exact scroll
  restore. Cue tiles with short names show some empty space.
