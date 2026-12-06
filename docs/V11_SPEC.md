# Rackside V11: After Hours (owner's specification, verbatim in substance)

A major offline content and gameplay-feel update. After Hours gives players a new reason to care where the cue ball stops. Learn position play in short challenges, take over difficult racks against Velvet, and earn gear you can equip at the table. Five features, plus a better path from shot to reward.

## 1. Prove the core loop first
Build Stop Line first as a complete playable loop.
1. Open After Hours from Compete and start Stop Line with the target pocket and cue-ball zone visible before aiming.
2. Resolve the shot through the real physics. Show the pot result and cue-ball resting position, with feedback that explains the outcome, e.g. "Clean pot · left of the zone."
3. Show the medal and any first-time payout. Make Retry and Next available immediately after the shot settles. Keep results short and skippable.
4. Claim the first reward, reload, replay, verify the payout persists once. Test on portrait touch.
Carry that standard into the rest. Fix verified friction in shared controls, Shot Review, results or navigation when it affects this loop. Make the player's next objective visible and close to the current action. Default to the next unplayed challenge during onboarding, then surface the next Velvet encounter or unfinished board slot. Keep all unlocked content directly selectable.

## 2. The five features
Use the IDs below for new content. Resolve existing rivals, venues, sounds, cosmetics through their actual manifest IDs. Register V11 content through the existing data manifest and a dedicated chapter module (src/game/chapters-v11.ts). Use the existing table renderer, rules, menu components and reward system.

### A. Leave Lines — "Pot the ball. Leave the cue ball somewhere useful."
Unlock after the existing tutorial completion or first finished Career rack. Honor equivalent progress on established saves. Keep all six layouts available on unlock and recommend them in order. Teach aiming and speed with one short cue per layout. After two unsuccessful attempts on a layout, offer an optional aiming or power hint. Preserve the fast retry path.

Bronze = a legal pot of the designated ball into the specified pocket. Silver additionally requires the cue ball's final resting center inside the outer zone. Gold requires the smaller inner zone. A scratch or other foul earns no medal. The bank requires the object ball to touch a cushion before the pot. Last Order uses the existing called-8 endgame state.

Each layout pays 15 coins and 10 XP on first Bronze. The first Silver pays the remainder of that layout's lifetime total. A first-shot Silver or Gold grants both milestones in one save operation. Gold improves the permanent record.

| ID | Name | Shot goal | Total coins / XP |
|---|---|---|---:|
| v11-leave-stop-line | Stop Line | Pot the 3 in the upper side and stop the white near center. | 30 / 20 |
| v11-leave-back-in-frame | Back in Frame | Pot the 4 in the upper side and draw the white into a lower-center zone. | 35 / 25 |
| v11-leave-follow-through | Follow Through | Pot the 5 in the upper side and follow into a zone short of that pocket. | 40 / 30 |
| v11-leave-thread-the-gap | Thread the Gap | Cut the 6 into the upper-left corner and finish between two blockers. | 50 / 35 |
| v11-leave-night-switch | Night Switch | Bank the 7 off the lower long rail into the upper side and finish left of center. | 55 / 40 |
| v11-leave-last-order | Last Order | Call the upper-right pocket for the 8, pot it legally, and leave the white off the rail in the right half. | 70 / 50 |

Author all six layouts against the real table. Store explicit ball positions, required pockets, zone geometry and verified deterministic Gold solutions. Confirm Bronze is forgiving and that Silver and Gold measure the intended skill. Show the white's final location against the zone after each attempt.

### B. Midnight Board — "Three shots, one club card."
Unlock with Leave Lines. Spotlight one of four cards each UTC Monday, using whole weeks from 2026-01-05 00:00 UTC and a nonnegative modulo over four cards. Keep every card playable in All Cards. The clock controls the spotlight only.

A card saves progress slot by slot. Clear all three slots at Bronze or better to earn its first-completion reward. Track each slot's best medal and show a Gold card when all three reach Gold. Board attempts update board records. Standalone Leave Lines remains a separate reward path. A player can finish a card after the spotlight moves and can return directly to a missed slot.

| ID | Card | Required layouts | First completion |
|---|---|---|---|
| v11-board-vinyl-warmup | Vinyl Warmup | Stop Line, Back in Frame, Follow Through | 55 coins, 35 XP |
| v11-board-rooftop-angles | Rooftop Angles | Stop Line, Thread the Gap, Night Switch | 65 coins, 40 XP |
| v11-board-night-market-run | Night Market Run | Back in Frame, Thread the Gap, Last Order | 75 coins, 45 XP |
| v11-board-last-call | Last Call | Follow Through, Night Switch, Last Order | 85 coins, 50 XP, Last Call emblem |

### C. Velvet's Comeback Racks — "Take over a rack that looks lost. Find the shot that turns it around."
Add v11-velvet-after-hours, Velvet, tag "The house coach who never leaves an easy out." Reuse her artwork; short, skippable text scenes. Set the encounters in the Vinyl Room presentation without altering Career venue unlocks. Use legal mid-rack snapshots, visible ball groups, the player shooting first, ordinary Rackside 8-ball after the opening. Use existing calibrated AI presets nearest 650, 800, 950 (or documented equivalents). Physics and rules identical for both sides.

| ID | Name and setup | Unlock | First win |
|---|---|---|---|
| v11-velvet-one-visit | One Visit. Player has 2, 4, 7. Velvet has 14. The 8 is live and there's a clear opening pot on the 2. | Any two Bronze Leave Lines clears | 75 coins, 50 XP, Needle Drop cue |
| v11-velvet-rail-locked | Rail Locked. Player has 3 and 6. Velvet has 12. The 8 is live and the white is near a long rail, with a difficult pot and a playable safety. | Win One Visit | 100 coins, 65 XP, Blue Hour felt |
| v11-velvet-final-side | Final Side. Both groups are cleared. The 8 offers a called bank to a side pocket and a playable safety. | Win Rail Locked | 125 coins, 85 XP, House Lights frame |

One Visit intro/win: "Where are you leaving the white?" / "That's one visit I'd pay to watch again."
Rail Locked intro/win: "You can make the hard ball. You can also make me take the hard shot." / "You made the table play your game."
Final Side intro/win: "Call your pocket. I'll wait." / "Table's yours. Turn the lights out when you're done."

Reset a replay to its authored starting state. Verify a viable pot-led opening and a viable safety-led opening for Final Side. After a loss, show the existing shot review where available and offer a one-tap runback. Reward only the listed first wins. Keep encounters outside Ranked ratings, Cup standings and Career win counters.

### D. After Hours Collection — "Take what you earn back to the table."
Use existing cosmetic types, shop sheets, Locker and equip flows. The reward screen shows the actual earned item and an Equip or View in Club action. Compact procedural visuals, existing drawing primitives, shared palette values. Prices follow existing tiers.

| ID | Item and appearance | Tier and price | Source |
|---|---|---|---|
| v11-cue-needle-drop | Needle Drop cue, dark maple with a fine turquoise grip ring | Rare, earned | Win One Visit |
| v11-felt-blue-hour | Blue Hour felt, deep indigo with clear ball contrast | Epic, earned | Win Rail Locked |
| v11-frame-house-lights | House Lights frame, ink-purple with a thin amber border | Legendary, earned | Win Final Side |
| v11-emblem-last-call | Last Call emblem, crescent over a side pocket | Epic, earned | Complete Last Call |
| v11-chalk-pocket-mint | Pocket Mint chalk, mint with a cream wrapper | Common, 280 coins | Open After Hours |
| v11-cue-corner-tape | Corner Tape cue, matte plum with a cream tape band | Rare, 480 coins | Open After Hours |
| v11-trim-vinyl-edge | Vinyl Edge trim, dark rails with engraved grooves | Epic, 950 coins | Finish any Board card |
| v11-balls-midnight-ivory | Midnight Ivory balls, warm stripe panels and clear numbers | Legendary, 1,650 coins | Win Final Side |

Show progress toward 8 / 8 in Club. The completed collection pays 0 additional coins and XP. Every item is cosmetic. Check ball and number recognition across shipped felts at actual phone size. (Items with a "Source" other than Open After Hours are earned-only or unlocked for purchase by that event; 'Open After Hours' means purchasable once After Hours is unlocked; Vinyl Edge is purchasable after finishing any Board card; Midnight Ivory is purchasable after winning Final Side.)

### E. Saved Shots — "Save the shot you want another try at."
Add v11-saved-shots under After Hours and link to it from Shot Review. Save a completed player stroke only when the engine can restore its starting state. Keep up to four private clips using a persisted ID sequence. Store a compact versioned starting snapshot, original stroke and call metadata, final cue-ball position and compact result label. Target at most 8 KiB for all four, subject to the verified host budget.

| ID | Action | Behavior and reward |
|---|---|---|
| v11-shot-save | Save Shot | Save to an empty slot or offer explicit replacement. 0 coins, 0 XP. |
| v11-shot-retry | Try This Shot | Open an isolated Practice copy and compare original and new cue-ball endpoints after the attempt. 0 coins, 0 XP. |
| v11-shot-delete | Delete Shot | Remove only the confirmed clip. 0 coins, 0 XP. |

Validate saved numbers, ball IDs, calls and restorable state. Explain when a clip cannot load and let the player delete it. Practice uses the installed simulation and never modifies the original match, inventory or rating.

## 3. Protect the build and save data
Total new first-claim payout: 860 coins, 570 XP, four cosmetics. Validate totals against the manifest. Suppress any generic payouts from reused modes in the V11 context. Cosmetic purchases use existing transactions.

Use the next save version. Add a compact V11 namespace for best Leave Lines medals, three slot medals per card, encounter first wins, and Saved Shots with its sequence. Use the existing claim ledger or bounded V11 claim keys. Distinguish the Bronze and Silver claims per layout. Commit progress, rewards and claims together. Handle repeated results, reloads, retryable save errors and interrupted commits. Migrate existing saves without retroactive V11 payouts and preserve existing items, loadouts, balances, ratings and unlocks.

Build and measure the actual offline HTML after each integration. Under 16,000,000 bytes; aim for >= 8,000 bytes headroom. Reuse Velvet's portrait, present dialogue as text, use SVG/CSS or existing assets for new visuals. Recover bytes from shared representations or nonessential ornamentation if needed. The full artifact must work offline through the existing save integration.

## 5. Verification (summary)
Vitest coverage for stable IDs, deterministic fixture solutions, medal boundaries, fouls, calls, bank contact, first-claim milestones, reward totals, migration, duplicate results, Board rollover and clock reversal, and bounded Saved Shot restoration. All existing tests and the production build. Full path from first Bronze to first Velvet win and equip Needle Drop; first-shot Gold pays both milestones once; archive cards remain available after rollover; Saved Shot practice cannot pay out or mutate an active match. 390×844 and 360×640 portrait, both handed layouts, representative phone landscape: no overlap, clipped labels, unreachable controls, horizontal scroll, or results that block retry. Animations transform/opacity only with reduced-motion handling; no blur/backdrop-filter on animated layers. Preserve fixed-step physics, idle rendering and AI time slicing.
