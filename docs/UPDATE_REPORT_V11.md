# Rackside V11: After Hours — update report

## Build
- Artifact: `release/rackside-mobile.html`, 15,643,272 bytes (limit 16,000,000; headroom 356,728; target was 8,000).
- Baseline before V11: 15,967,053 bytes. About 376 KB was freed first by re-encoding title film and voice audio (see `docs/V11_SIZE.md`).
- `npx tsc --noEmit` clean. `npx vitest run`: 33 files, 603 tests passing (baseline 521).

## What shipped
- **Leave Lines**: six layouts with Bronze/Silver/Gold, hint after two misses, one tip each, result strip with Retry and Next, first-claim payouts.
- **Midnight Board**: four cards, UTC-Monday spotlight, all cards always playable, per-slot saves, Last Call emblem.
- **Velvet's Comeback Racks**: One Visit, Rail Locked, Final Side with intro and win text, resume after reload, loss runback and shot review. Outside Ranked, Cup and Career counters.
- **After Hours Collection**: eight cosmetics (four earned, four purchasable with gates), Club shows N / 8.
- **Saved Shots**: up to four clips, practice only, never pays or mutates a match.
- Objective chip on Home and the hub points to the next unplayed challenge.
- Save version 8 with a compact `v11` namespace and claim keys. Migration pays nothing retroactively.

## Economy
First-claim totals across V11: 860 coins, 570 XP, four cosmetics (tested against the real content).

## Verification
- Real browser, touch, 390x844: fresh, established and late-game profiles (synthetic saves). First Bronze, two Bronze, One Visit win, Needle Drop equip. First-shot Gold paid both milestones once. Reload kept state and never repaid.
- Board rollover and clock reversal with mocked dates: archive cards stayed playable and paid once.
- Saved Shot practice left the whole save identical apart from the clip list.
- Layouts: 390x844, 360x640, 844x390, left- and right-handed, plus 740x360 and 667x375. No horizontal scroll, Retry never blocked.
- Frame pacing at 4x CPU throttle: Leave Lines p95 16.7-33 ms, worst 33-67 ms; Velvet rack with AI turn worst 50-133 ms, same range as a Quick match against a strong rival.

## QA fixes
Result strip no longer enters above the rail; landscape Velvet sheets use two columns so all buttons fit; larger dismiss tap area.

## Not checked / open
- No real phone was available; all checks used emulated touch.
- Club at 360x640 and landscape was not eyeballed (automated hit-test flagged items, probably the fixed nav).
- Pixel legibility of Midnight Ivory balls and Blue Hour felt was checked numerically only.
- Final Side: pot-led called bank wins about 57%; safety-led about 9%; a soft corner pot is easier than both. Left as is.
- Velvet's loss line was written by the UI worker, not the spec.

## Owner decisions
- Final Side difficulty: keep, or move the 8 or white so the corner pot is harder (re-pin tests).
- Custom Velvet art or voice: not included; text and her existing portrait only.
