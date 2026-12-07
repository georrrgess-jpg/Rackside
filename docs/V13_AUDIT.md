# V13 UI audit (read-only)

Scope: every screen, with extra attention on the V12 additions (Ranked and its results, Quests and the Today strip, the 40 new shop items, the four new venues: Monorail Lounge, Sapphire Vault, Caldera Lounge, The Pinnacle) and V11 After Hours.

Method: production build served with `vite preview`, driven by Playwright. Fresh, mid (xp 2800) and veteran (xp 21500) saves at 390x844, 360x640, 320x568 and 844x390 landscape. The match HUD was checked in both handed layouts. DOM checks run per screen: sibling bounding-box intersections, `scrollWidth > clientWidth`, `elementFromPoint` hit tests at scroll end, and sticky/fixed bars against content. Every screenshot cited below was opened and looked at. No source was edited.

Screenshot paths: each finding cites `docs/screenshots/v13-audit/<name>.jpg` (JPEG copies, `~` in the original name becomes `_`). Lossless originals are in the audit scratchpad `.../scratchpad/audit/shots/<name>.png`, together with the harness (`audit/qa/*.mjs`) and the raw sweep (`audit/results.jsonl`).

Severity: **broken** = content is covered or unreadable, or a control cannot be used. **ugly** = visibly unpolished, text clipped or covered but the screen still works. **nit** = small polish.

Totals: 45 findings. 1 broken, 15 ugly, 29 nit. Plus the design-weakness list at the end.

Excluded as audit artefacts (not bugs): "0 to go" on a forced Day 7 quest rung, the story overlay appearing over Career after forced navigation, and pixel-contrast hits on translucent chips and sticky bars.

---

## Ranked (src/features/ranked.ts, ranked-v12.ts, ranked.css; `.sticky-cta` in src/styles.css)

| # | Sev | Screen / state | Viewport | Finding | Source / selector | Screenshot |
|---|-----|----------------|----------|---------|-------------------|------------|
| 1 | ugly | Ranked home, placed / unplaced / Legend | 390x844, 360x640, 320x568 | The sticky stack (`.rk-strip` + `.rk-play` + bottom nav) covers about 26% of the viewport and hides most of the rank card. Content peeks out above the strip, so it reads as a glitch rather than a deliberate dock. | `.sticky-cta.rk-cta`, `.rk-strip` (ranked.css ~245, styles.css ~2803) | p390-RK-placed, p320-RK-pts240, p360-RK-place0 |
| 2 | ugly | Ranked home, Legend, nothing left to earn | 390x844 | The strip still says "Season Track complete" with a bar when there is nothing further to chase. Dead chrome in the most expensive screen area. | `.rk-strip`, `.rk-strip-t` | p390-RK-legend |
| 3 | ugly | Ranked, phantom-warm-up card | 390x844, 360x640 | The secondary button in the warm-up row is clipped on its right edge. | `.rk-warm .row .btn-secondary` | p390-RK-phantom1, p360-RK-phantom1 |
| 4 | ugly | Ranked home | 360x640, 320x568 | The primary "Play ranked" button is clipped (label and chevron cut) when the sticky stack is tight. | `.rk-play` | p360-RK-place0 |
| 5 | ugly | Placement / Legend reveal sheet (7 reward rows) | 390x844, 844x390 | The reveal fills the whole screen. The Continue button sits on top of reward text and the "1230 rating" line, worst in landscape and below 640 tall. | `.rk-reveal`, its Continue button | p390-RES-placed, l844-late-ranked |
| 6 | ugly | Ranked match results (win, big win) | 360x640, 320x568, 844x390 | The fixed `.res-foot` is about 170px: 27% of a 640 viewport and 31% of 568. Its buttons (Shop 128px wide, Career, Ladder) are clipped, and `.rk-sres-claim` plus "Daily quest done · claim in Quests" are cut off or sit under it. | `.res-foot` (styles.css ~4365), `.rk-sres-claim` | p360-RES-winbig, p320-RES-win, p320-RES-winbig_1 |
| 7 | nit | Ranked strip | 320x568 | `.rk-strip-t b` ellipsizes with no `title`, so the full text is unreachable. | `.rk-strip-t b` | p320-RK-pts240 |
| 8 | nit | Ranked showcase grid | 390x844 | The grid ends with an orphan Tier 20 card on its own row. | showcase grid in ranked-v12.ts | p390-RK-placed_1 |
| 9 | nit | Ranked tier tooltip | 320x568 | The tier tooltip overlaps the rank banner. | `.rk-tier` tooltip | p320-RK-rk-tier-12 |
| 10 | nit | Rank-up ladder rows | 390x844 | Labels are detached from their values and the chips wrap raggedly. | ladder row markup in ranked.ts | p390-RK-placed_3 |
| 11 | nit | Ranked results, rank-up | 390x844 | The rank-up toast sits on top of the "VICTORY" hero. | toast over results hero | p390-RES-win |
| 12 | nit | Ranked results | 320x568 | The rank name wraps to two lines in the hero. | results hero title | p320-RES-win |

## Quests (src/features/quests*.ts/css, src/ui/quest-icons.ts, Today strip in src/ui/screens.ts)

| # | Sev | Screen / state | Viewport | Finding | Source / selector | Screenshot |
|---|-----|----------------|----------|---------|-------------------|------------|
| 13 | ugly | Quests, all done / chest ready | 390x844 | The sticky `.qs-cta` bar lets list content bleed above it, duplicates the chest card's own "OPEN IT!" call, and clips the line "Includes +15 for your 1-day streak". | `.qs-cta` (quests.css ~211) | p390-Qm-q-all, p390-mid-quests |
| 14 | nit | Quest streak copy | 390x844 | "1-/day" breaks at the hyphen. Use a non-breaking hyphen or reword. | streak chip text in quests.ts | p390-Qm-q-all |
| 15 | nit | Quests header | 320x568 | The "Back tomorrow..." header wraps. | quests header | p390-mid-quests |
| 16 | nit | Quests, landscape | 844x390 | The sticky bar covers the second column of cards. | `.qs-cta` | l844-late-quests |

## Catalog / Shop (src/features/shop*.ts, item renderers, chapters-v12.ts)

| # | Sev | Screen / state | Viewport | Finding | Source / selector | Screenshot |
|---|-----|----------------|----------|---------|-------------------|------------|
| 17 | nit | Item sheet for an earn-only unowned cue, reached by action | 390x844 | Shows "Buy & equip · -1". The shop list hides these, but the sheet has no guard for a negative price. | item sheet CTA in shop.ts | p390-SH-item-v12-cue-closer |
| 18 | nit | Item sheet price line | 390x844 | An orphan word "left" wraps onto its own line. | price line in item sheet | p390-SH-item-v12-balls-candy-twist |
| 19 | nit | Shop lock tags | 360x640, 320x568 | The lock-tag text ellipsizes with no `title`. | lock tag in shop card | p390-SH-late-balls |
| 20 | nit | Shop, landscape | 844x390 | The sticky tab bar leaves a narrow dark box on the side. | shop tab bar | l844-late-shop |
| 21 | nit | Shop spotlight card | 360x640, 320x568 | The spotlight card is very tall and pushes the first row of items off the first screen. | spotlight card | p390-SH-late-balls |
| 22 | nit | Item preview | 390x844 | The "Preview on your table" chip sits on top of a pocket on the preview table. | preview chip | p390-SH-item-v12-felt-cocoa-cord |

See the design-weakness section for the V12 patterns the previews cannot show.

## Venues (venues.ts, arrival.ts, unlock.ts, career, cup sheet)

Arrival sheets for all four new venues look good overall.

| # | Sev | Screen / state | Viewport | Finding | Source / selector | Screenshot |
|---|-----|----------------|----------|---------|-------------------|------------|
| 23 | ugly | Venue career, landscape | 844x390 | The sticky "Play <venue>" bar covers the ledger pill. | `.sticky-cta` on career | l844-V-monorail-lounge-career |
| 24 | nit | Arrival shelf | 390x844 | Shelf price has no thousands separator ("1025" next to "2,350"). | shelf price in arrival.ts | p390-V-monorail-lounge-career_2 |
| 25 | nit | Venue rewards block | 390x844 | The heading spacing is cramped and the thumbnails are plain placeholders. | venue rewards block | p390-V-monorail-lounge-career_2 |
| 26 | nit | Arrival blurb | 320x568 | The blurb is truncated with an ellipsis. | arrival blurb | l844-V-pinnacle-hall-arrival |
| 27 | nit | Arrival rival role line | 320x568, 360x640 | The role line wraps unevenly between rivals. | arrival rival row | l844-V-pinnacle-hall-arrival |
| 28 | nit | Arrival shelf names | 360x640, 320x568 | Item names are ellipsized with no `title`. | arrival shelf | l844-V-pinnacle-hall-arrival |
| 29 | nit | Arrival, landscape | 844x390 | The right panel hides the blurb, and the cup and shelf scroll with no cue that more is below. | arrival right panel | l844-V-pinnacle-hall-arrival |

## After Hours (V11)

| # | Sev | Screen / state | Viewport | Finding | Source / selector | Screenshot |
|---|-----|----------------|----------|---------|-------------------|------------|
| 30 | ugly | After Hours "Next up" card | 320x568 | "Take on Rail Locked" wraps to 3 lines, so the card is taller than the rest of the page. | Next up card in the After Hours feature | p320-late-afterhours |
| 31 | ugly | After Hours collection | 390x844 | Collection thumbnails are cropped differently from each other, and the "Last Call" orb overflows its frame. | collection thumbs | p390-AHl-velvet_1 |
| 32 | nit | After Hours tabs | 390x844 | Unselected tabs have no pill and the spacing is uneven. | tab row | p390-AHl-velvet_1 |
| 33 | nit | After Hours descriptions | 360x640, 320x568 | Two-line description clamps ellipsize mid-sentence. | description clamp | p320-late-afterhours |
| 34 | nit | After Hours Next up copy | all | "Take on Rail Locked" reads like a state, not an action. | Next up card | p320-late-afterhours |

## Global / other (match HUD, cup sheet, welcome, home, club, rival file)

| # | Sev | Screen / state | Viewport | Finding | Source / selector | Screenshot |
|---|-----|----------------|----------|---------|-------------------|------------|
| 35 | **broken** | In-match scoreboard, both handed layouts | 320x568 | `.turn-badge` overlaps the rival's name. Measured overlap in px at 390/360/320: Vesper 0/2/6, Delphine 4/13/17, Octavia 0/6/10, Leander 1/10/14, Ysolde 0/1/6, Halden 0/3/7. After Hours "Velvet" reads "ELVET". | `.match.v5 .turn-badge` (match.css ~457-470, narrow-phone block ~810), `.sb-side.r .nm` | p320-M-right-monorail-0, p320-M-left-pinnacle-aim, p320-M-left-afterhours-toast |
| 36 | ugly | In-match scoreboard | 360x640, 390x844 | Same overlap on the longer names: 13px for Delphine and 10px for Leander at 360, 4px for Delphine at 390. | same as 35 | p360-M-left-monorail-0 |
| 37 | ugly | Aim wheel, landscape | 844x390 | "Fine aim" label is clipped by the narrow wheel. | `.aimwheel .aw-label` | l844-M-right-quick-0 |
| 38 | ugly | Cup sheet (all venues, worst Sapphire Vault and Pinnacle) | 390x844 | `.terms li b` is `inline-block`, so a value that wraps drops back under its label instead of staying beside it. | `.terms li b` (styles.css ~2481), `cupSheet` (screens.ts ~969) | p390-V-sapphire-vault-cup, p390-V-pinnacle-hall-cup |
| 39 | ugly | Welcome, name step | 390x844 | The suggestion chips have 2.42:1 contrast. | `.wl-chips .chip-btn` | p390-W-welcome-go |
| 40 | ugly | Home wallet, level 38 (top level) | 390x844 | "Top level" is clipped on the right: the final "l" is cut by the chip edge. Counts at the max level. | `.wl-row` / `.wl-body` in `wallet()` (screens.ts ~75) | p390-late-home |
| 41 | nit | After Hours match scoreboard | 390x844 | Plain initial circles instead of portraits, and 8px score digits. | scoreboard in After Hours match | p390-M-right-afterhours-0 |
| 42 | nit | Cup sheet copy | 390x844 | "World Final Trophy trophy": screens.ts ~977 appends " trophy" to a name that already ends with it. | `cupSheet` | p390-V-pinnacle-hall-cup |
| 43 | nit | Club, equipped card | 390x844, 320x568 | The subtitle is ellipsized. | equipped card subtitle | p390-late-club, p320-late-club |
| 44 | nit | Rival file | 390x844 | A bare "Profile numbers" heading, and the record "0W·0L" renders as "O W · O L" (digits and letters spaced apart). | rival file stats block | p390-RF-halden, p390-RF-ilse |
| 45 | nit | Home "Up next" kicker | 320x568 | "Up next · The Pinnacle" wraps to two lines. | home kicker | p320-late-home |

---

## Design weakness: V12 features that look plain

Where the new content works but looks flat, and what would make it richer.

**Ranked**
- Rank emblems are generic shapes with a number. Give each division its own silhouette (rail, bolt, crown, wings), with a metallic gradient and a faint glint animation on the current tier.
- The Tier 4/20 showcase uses gold-circle placeholders. Replace them with the real cue, felt or ball render of the reward, so the grid previews what you are playing toward.
- Season tiles are plain boxes. Add a themed season banner with a header illustration and a colour wash that changes per season.
- The results hero always shows the Neighborhood art, whatever the venue or rank (p390-V-sapphire-vault-results). Use venue art with a rank crest overlay and a rating-delta ticker.

**Quests**
- Quest cards and the chest card are text rows with a small icon. Use larger spot illustrations per quest type (pot, bank, combo, streak), a progress ring in place of the thin bar, and an animated lid on the chest.
- The Today strip on Home is a text list. Add a tiny ring per quest so progress reads at a glance.

**Shop**
- Ball, cue and felt previews cannot show the V12 patterns. Balls are ~25px swatches in which all new sets look the same, and the table preview rack has ~5px balls (p390-SH-item-v12-balls-*, p390-SH-item-v12-cue-*, p390-SH-item-v12-felt-*). Add a large hero ball that rotates or tilts to show stripe, camo and twist patterns, a full-length cue close-up with the butt and tip detail, and a zoomed felt swatch with nap direction and a rail.
- "Earn only" and "Closer" items need a distinct frame so a quest or ranked reward looks different from a purchase.

**Venues**
- The Pinnacle, as the final venue, has no flourish. Give it a gold or black foil card frame, a crest, and a short unlock fanfare. The other three venue cards also use the same layout and no venue art.
- The arrival shelf shows names and prices only. Show real item thumbnails (the same renders as the shop) so a player can see what they are chasing.
- The rival file is text only. Add stat bars or a small radar (power, control, safety, nerves) and a portrait.
- Venue cup sheets are all one template. Add the venue's palette and trophy illustration.

**After Hours**
- The match scoreboard uses plain initial circles (see #41). Use the same portraits as the standard scoreboard.
- The collection thumbnails need one consistent frame so the "Last Call" orb and the cue silhouettes look like one set.
