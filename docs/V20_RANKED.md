# V20 Ranked: rewards, animations, menu

Request: "improvements to ranked rewards, ranked animations and the ranked menu". The V18.1 rating rules are unchanged: no floors, the same cushion, climb bonus and pairing. Placement, the Season Track and Milestones are unchanged too. `SAVE_VERSION` is still 9. The two new season fields are optional, and repair fills them in.

## 1. Rewards

### Ladder steps (each paid once, from the saved peak, and never taken back)

| Step | Before (V12) | After (V20) |
|---|---|---|
| Chalk II | 15 c · 10 XP | **40 c · 25 XP** + Chalk Line cue, Chalk Dust cloth |
| Chalk I | 15 · 10 + Dust Mark | **40 · 25** + Dust Mark, Powder Room balls, Chalk Ticket frame |
| Hustler (rank up) | 50 · 30 + Pewter Baize | **150 · 80** + Pewter Baize, Bankroll cue |
| Hustler II | 20 · 12 | **60 · 35** + Back Room Neon frame |
| Hustler I | 20 · 12 | **60 · 35** + High Stakes balls |
| Shark (rank up) | 75 · 45 + Shark Fin | **220 · 110** + Shark Fin, Reef Cutter cue |
| Shark II | 25 · 15 | **80 · 45** + Deep Water cloth |
| Shark I | 25 · 15 | **80 · 45** + Shark Line frame |
| Phantom (rank up) | 100 · 60 + Phantom Lace | **300 · 150** + Phantom Lace, Phantom Filigree frame |
| Phantom II | 30 · 18 | **100 · 60** + Midnight Veil cloth |
| Phantom I | 30 · 18 + Peak Seal | **100 · 60** + Peak Seal, Phantom Glass balls |
| Legend (rank up) | 150 · 90 + Legend Gilt | **450 · 220** + Legend Gilt, Crown of the Room cue, Legend Gold balls, Rose Velvet cloth |
| **Whole ladder** | 555 c · 335 XP | **1,680 c · 890 XP** (about 13 rack wins; one legendary shop cue still costs more) |

The older first-promotion rewards (Chalk Emblem, Brushed Silver, Gold Standard, and so on) are unchanged.

- **Rank sets.** Each rank now has an exclusive four-piece set in its own colours: cue, ball set, cloth and card frame (`RANK_SETS` in `src/game/chapters-v20-ranked.ts`). There are 16 new pieces, and 4 existing V12 pieces are reused. Every division and rank-up now pays coins, XP and at least one cosmetic. All of them are earned only, and the shop refuses them with "Earned in Ranked".
- **Older saves.** A step that was already paid before V20 gets its new set pieces once, on load (`healSetItems`). That adds looks only: no coins or XP are paid out again.

### Season Cache (new)

When a season (a UTC month) closes, a player who played at least **5 rated racks** in it opens one cache. Its size is set by the **highest rank reached that season**: `SeasonRec.peak`, recorded only once placed, and counting the rating carried into each rack.

| Season peak | Coins · XP | Season-exclusive cosmetics |
|---|---|---|
| Chalk | 150 · 60 | none |
| Hustler | 250 · 100 | that month's Laurel emblem |
| Shark | 400 · 150 | Laurel emblem |
| Phantom | 600 · 220 | Laurel emblem + that month's Gilt frame |
| Legend | 900 · 320 | Laurel emblem + Gilt frame |

There are 24 season cosmetics: a Laurel emblem and a Gilt frame for each of the 12 season themes. If a cosmetic is already owned, the cache pays 80 coins (emblem) or 120 coins (frame) instead. An opened cache also adds a **season honour** ("Phantom · Shadow League 2026") to the Recent racks card.

Rules: a cache is claimed once (`SeasonRec.cache`), only for a closed season that is still in the 12-season archive, and inside the same clone-then-assign commit as the V12 claims. The season clock only moves forward, so winding the device clock back neither reopens a season nor pays a cache again. The open season can never pay.

### Visible reward track

- The hero card shows the next ladder reward: the step's name, coins, XP and its pieces. On a finished ladder it shows the Season Cache earned so far.
- The Season banner shows the Season Cache earned so far, with its racks counter (for example "3/5 racks") or "Qualified".
- A **Rewards track** sheet lists every step in order: earned, next, or locked, with its pieces. Below that it shows the five Season Cache tiers, with this month's cosmetics and the player's current tier highlighted.

## 2. Animations (`src/features/ranked-fx.ts`, `ranked-reveal.ts`, `ranked.css`)

- **Rank up.** The old crest charges, a white flash fires, and the new crest lands. Light rays in the rank's colour spin slowly behind it, and a canvas particle burst in gold and the rank's colours goes off. The rating counts up from its old value, the division pips light one by one, and the reward rows fly out of the crest into the list. Rows include a "Shark set 2 of 4" line. The Skip button removes itself once the animation is over.
- **Division up.** The same sheet in a compact form: a smaller stage, softer rays, and a smaller burst.
- **Rank drop.** A short, calm card titled "New rank", with no red and no shaming. The old crest dims while the new one rises. It says how many rating points it takes to get back, and explains the comeback cushion (the exact percentage for the next loss), a held shield, and easier pairing. It also says that rewards, set pieces and the peak all stay. A division drop gets no sheet: the result card says "Your next loss is cushioned."
- **Result card.** The rating counts from its value before the rack to its value after, and the progress bar slides from where the rack started. The delta and season points count up as before. A rank-up result card gets a small burst.
- **Season Cache unboxing.** The chest wobbles until tapped. The claim is committed on that tap. Then the chest shakes, the lid lifts, rays in the season's colour spin, particles burst, the coins count up, and the rewards fly out of the chest.
- **Housekeeping.** The sheet queue still applies: the promotion and rank-drop sheets use the existing `promo` slot through `showPromo`. The cache only opens when the player taps, and never on top of another sheet. Under reduced motion (the OS setting, the game's setting, or `app.reducedMotion()`), every sheet appears in its finished state. While the tab is hidden, CSS animations pause (`html.rk-off`), and canvas loops and counters stop and jump to their final state.

## 3. Ranked menu

1. **Hero rank card.** A floating emblem with slow rank-colour rays behind it, the rank and division, rating and peak, the shield chip, the division meter with the next rank's crest, a "to next" line, the next-reward button (opens the Rewards track), and recent form with the trend line.
2. Season Cache ready card, shown only when a cache is waiting, with an Open button.
3. Next opponent card (unchanged).
4. Season card: countdown, day of the month, the Season Cache line, points, tiers, streak and claim.
5. Season Track (unchanged).
6. **Rank ladder.** Every rank is now a fold. The current rank (or the rank with the next reward) is open. Each summary shows the rank's four set pieces, with owned pieces lit. A "Rewards track" button sits under the ladder.
7. Milestones, then Recent racks (now with season honours). The rules sheet (the info button) explains the rank sets and the Season Cache.

Checked at 390x844 and 320x568: horizontal overflow is 0 and every control is at least 44 px tall. Screenshots: `docs/screenshots/v20/ranked-*.jpg`.
