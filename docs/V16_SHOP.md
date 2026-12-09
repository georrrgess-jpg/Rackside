# V16 Pro Shop redesign

The V15 shop had every feature it needed but was hard to scan. The Top tab stacked five horizontal carousels whose third card was always cut off at the screen edge. Counts appeared three times (tab badges, "57 you can buy", "57 you can afford"). The product sheet stacked three full-width buttons over a three-cell price table. V16 keeps every feature and gives them a clearer storefront layout.

Files: `src/features/shop.ts` (screen, sheet, actions), `src/features/shop.css`, `src/ui/shop-model.ts` (new, pure), `tests/v16-shop.test.ts` (new). `src/features/shop-show.ts` (the close-ups) is unchanged.

## What changed

**Header.** An **Earn** pill on the left (play a rack; it becomes an icon below 375 px), the title, and the coin counter on the right. The count strip under the tabs is gone.

**Shelf bar.** Six segments (Top, Cues, Balls, Cloth, Trim, Extras) sit in one slim pill bar, and the active segment is filled. The bar shows no counts. A shelf with new stock you could buy and don't own gets one small pink dot. In portrait the bar sticks under the header, at 7.6% of a 390x844 screen and 9.9% at 320x568 (the sweep's limit is 12%). In short landscape it scrolls with the page.

**Top tab.**
1. **Spotlight**: a carousel of 2 to 4 full-width slides with snap scrolling and page dots. The slides are the best item you can buy, a new arrival (it changes daily), your next savings goal with a progress bar, and the pick of the next venue. A player who owns everything sees their own Legendary pieces instead. The carousel advances every 5.5 s. It holds still for 9 s after a touch, wheel or dot tap, and while a sheet is open, the tab is hidden or the carousel is off screen. Under reduced motion it never advances on its own.
2. **Today's picks**: 6 items (4 on a phone) chosen from open, unowned stock with a different shelf in turn. The order is seeded from the local calendar day, so it changes at midnight. It needs no save field and changes no prices.
3. **Collections**: a rail of cards sized at 2.3 per row, so the third card peeks on purpose. Sets you've started come first, and each card shows its progress.
4. **New arrivals**: a grid with a **See all** link. It opens the shelf with the most new stock, with the New filter on.
5. **Coming with <venue>**: locked previews and the XP needed.
A compact "Win racks, earn coins" card with a Play button appears only when nothing is affordable.

On the Top tab, grids show 2 columns (4 items) on phones and 3 columns (6 items) on wider screens. No section is cut off at the edge.

**Shelves.** One row of compact chips: Can afford, All, New, Owned, Not owned, Sets, tier, sort, and Clear (only while a filter is on). Below the chips is a uniform product grid. It has 2 columns on phones and uses a container query to go to 3 columns at 500 px and 4 at 720 px. The sections are For sale, Yours, Opens later, and Earned, not bought. Each section header shows one quiet count. For sale shows 12 items before **Show N more**. The other sections show 6 before folding. Folded cards are not rendered until you unfold them, so a veteran's shelf stays light.

**Cards.** Every card has the same parts: an art area with a fixed 8:5 aspect ratio (no shift while art paints), the name (up to 2 lines), a meta line (a tier dot, tier and slot), and **one** state chip:
- price, gold when affordable and outlined when not
- Owned
- Equipped
- Locked, with a short reason and the full reason in the title and label
- Earned: no price ever, with the existing double gold frame

Tier sets the frame: Classic is a faint teal edge, Rare a blue edge, Epic a violet edge with glow, and Legendary a gold edge with glow and a glint. The tier names come from `TIER_LABEL` in `ui/locker-model.ts`, and the colours are the ones the shop already used, so the Shop and Locker share one vocabulary. An inlay loupe that hasn't loaded yet stays hidden instead of showing an empty ring.

**Product sheet.** The existing close-up stays at the top: cue loupes, the rack and hero ball, the cloth patch, and the "On your table" toggle. A round close button sits in the corner. Below that come the tier/New/slot/venue line, the name and description, and **one** price line: "● 1,950 · After buying ● 4,050". The sheet has **one** main button, which depends on the item's state:
- Buy & equip
- Equip
- Equipped (disabled)
- Need N more coins
- Unlocks at N XP
- Locked
- Open the Club Locker (for rewards)

Secondary actions are small text buttons: Try in the Studio, the collection (with x/y progress), Play a rack to earn, and Open After Hours. You can close the sheet with the close button, a tap on the backdrop, swiping down from the top, or Escape. Escape is handled by the app.

**Purchase feedback.** A chime plays. The sheet switches to "Bought and equipped" with a quick pop and glow, and its balance counts down from the old total. The header wallet counts down too. The card behind the sheet has already flipped to Equipped, and it glows briefly when the sheet closes. Under reduced motion there is no count-down, pop or glow.

**Kept as before.** The data-act names other screens use (`sp-open`, `sp-cat`, `sp-col`, `sp-club`, `sp-studio`, `sp-view`, `sp-buy`, `sp-equip`, `sp-afford`, `sp-show`, `sp-tier`, `sp-sort`, `sp-sets`, `sp-reset`) still work. New actions are `sp-more`, `sp-see`, `sp-slide` and `sp-close`. The bottom-nav dot, the Club and Results entry points, the locker cue loupes and `shop-show.ts` are unchanged. `tierOf`, `shopState`, `affordable` and `lockInfo` now live in `ui/shop-model.ts` and are re-exported from `features/shop.ts`. The save format, prices and economy are unchanged.

## Checks

- `npx tsc --noEmit` is clean, and `npx vitest run` passes. `tests/v16-shop.test.ts` adds 18 tests: the daily picks are deterministic and diverse and keep catalogue prices; the spotlight has 2 to 4 unique slides; the tab dot, folding, the price line and tier names match the Locker; tabs have no counts; each card has one chip; the sheet has one primary button.
- Layout sweep (`scripts/layout-sweep.mjs`, plus a scratch copy that also visits every shelf, the Sets and Can afford views, every sheet state and the collection sheet) at 320x568, 360x640, 390x844, 430x932, 568x320 and 844x390 with fresh, mid and veteran saves: 0 issues on shop states.
- Performance: static `vite build` + `vite preview` at 4x CPU throttle, 390x844 at DPR 2, mid save, compared with the V15 build. Figures are ms for the synchronous work, then to the next frame; runs vary by about ±30%.

  | | V15 | V16 |
  |---|---|---|
  | Enter the Shop | 170–230, then 675–690 | 136–195, then 400–520 |
  | First Cues visit | 530–780, then 3,660–4,150 | 190–310, then 740–1,150 |
  | Cloth, first visit | 290–320 | 256–318 (one-time weave bake in `ui/screens.ts`) |
  | Balls, Trim, Extras, Top revisits | 72–209 | 36–135 |
  | Long tasks in an 8-tab tour | 23–29, largest about 850 | 13–16, largest about 320 |

  With the veteran save (everything owned), every tab switch is 83 ms or less of synchronous work. The remaining first-visit cost is shared caches outside the shop: cue images in `ui/cue.ts` and cloth weaves in `ui/screens.ts`.
