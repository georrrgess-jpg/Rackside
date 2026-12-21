# V24 update report: full revamp of menus, Shop, table and match feel

Plan: `docs/PLAN_V24.md`. The work ran in three waves:
1. Four parallel build agents: menus, Shop and Locker, table and balls, and match feel.
2. A read-only critic agent.
3. Two fix agents, then verification by the lead.

## Menus, buttons and transitions
- **New "felt and brass" palette** in place of the old violet. Menu surfaces are deep felt, with brass hairline rims, parchment text and a warm lamp glow. The match HUD and the Pause sheet use the same palette. Ranked keeps its own arena colours.
- **Top bar and bottom nav:**
  - The top bar has a brass-ruled title with a gem and a brass coin purse.
  - The bottom nav is a walnut and brass dock with a lit felt pill that slides between tabs. The active icon lifts.
- **Section headers and rules:**
  - Section headers are brass small caps with a fading rule.
  - Rule chips sit on one scrolling line instead of wrapping into rows.
- **Buttons:**
  - They press down deeper and spring back on release, on tiles, cards and chips as well.
  - Disabled buttons now look clearly disabled.
- **Transitions:**
  - Switching tabs slides both screens along one axis, in tab order.
  - Opening a sub-screen slides it in while the parent recedes. Going back slides it away while the parent comes forward.
  - Fast repeated taps never stack screens.
- **Home layout:**
  - One hero call to action, with Today directly under it.
  - Compete modes sit on a swipe rail, and Improve modes on a three-across row. A new Spotlight rail is added.
  - Home is about a third shorter, and uses two columns in landscape.

## Shop and Locker
- **Shop top page:** a Featured today hero under a lamp, with a restock timer, plus Shop-by-category tiles with buyable counts and a new-stock dot.
- **Category rail:** a brass rail that sits on a felt band when stuck.
- **Product cards:**
  - Felt cards of equal height, with rarity gems and a lit top edge.
  - An "On table" ribbon on equipped items.
  - The price pill is brass when you can afford the item and muted when you can't.
  - Locked items show dimmed art with a small lock badge.
- **Collections:** cards show an icon row with a "+N" counter.
- **New arrivals:** buyable items come first.
- **Product sheet:** a showroom-style sheet with a facts strip and a staged reveal (art, then facts, then the button).
- **Locker:**
  - A taller stage with a brass nameplate.
  - Equip moments: the cue slides in, a ball set drops in, a lamp sweeps a new cloth, and a brass ring pulses round the table.

## Table and balls
**Table bake.** All of these are drawn once into the cached table, so per-frame cost is unchanged.
- **Rails:** open-grain wood, a lit rail crown and a reflection from the lamp.
- **Cushions:** crisper edges.
- **Cloth:** a warm light pool, vignette, brushed nap, and a faint chalk outline of the rack.
- **Pockets:** a deep cup with a metal rim and a stitched leather liner.
- **Diamonds:** inlaid in a metal setting.

**Balls.**
- **Speed trail:** fast balls leave a four-copy trail, or two copies on busy breaks.
- **Pocket drop:** balls shrink and darken smoothly into the pocket.
- **No more strobing:** at break speed a ball's spin no longer flickers or looks reversed. The shown spin is capped at a rate that displays cleanly.
- **Shadows:** they stretch away from the lamp.

**Bug fix:** changing the Clarity setting no longer leaves the old table showing.

## Match feel and countdowns
- **Shot clocks:**
  - A ring drains smoothly, the number pops on each second, and the colour ramps from teal to gold to red.
  - New procedural tick sounds play for the last 5 seconds, firmer for the last 3. A buzzer and a "Time!" stamp with a burst mark the end.
- **Rival intro card:** builds in stages (portrait, name, VS, button) and lifts away when it closes.
- **"Rack 'em… Break!":** a short lead-in that any tap skips. The AI waits for it to finish.
- **Shot feel:**
  - The power charge eases in and its handle grows. It snaps back on release.
  - A small camera nudge on hard hits.
  - Ball in hand lifts with a lit ring and drops back with a settle.
  - The aim line fades in.
- **HUD:**
  - The active side gets a light sweep and its avatar pops.
  - Potted balls fly into their tray slot.
  - Status messages slide in, and a foul shakes the status.
- **End of rack:**
  - A lost rack gets its own banner, and Run out! / Break & run! appear in the banner.
  - Praise popups clear at rack end so they never cover the banner.
  - The HUD fades and the table dims into Results, and Results has no blank frame.

## Critic findings (all fixed)
| Finding | Fix |
|---|---|
| Results briefly blank, with only the recording card showing | The recording card is the last step of the reveal, and the hero is visible from frame 0. |
| Category tiles cut off at 844x390 | Names wrap, and the icon stacks above the text in the five-across row. |
| Collection icons clipped, NEW pill on top of them | Icons that fit, then "+N"; NEW sits as a corner tab. |
| Gap above the sticky rail | A felt band behind it. |
| 320 px Earn shown as a bare ▶ | Coin icon plus "Earn", and the title stays centred. |
| New arrivals mostly locked | Buyable items first, at most 2 locked, and a small lock badge. |
| Busier break draw | Two-copy smear when more than 6 balls are fast. Ball layer about 5.8 → 4.4 ms under 4x throttle. |
| AI could strike during the lead-in | The AI waits. |
| 844x390 Next Rack covering a card | The button is in the page flow in short landscape. |
| Ranked HUD names "A…" at 320 | Single-column centre, so names fit. |

## Verification
- **Type check and tests:** `tsc` is clean, and all 1067 Vitest tests pass, including the new v24-menu, v24-shop, v24-feel and v24-roll tests.
- **Release file:** `release/rackside-mobile.html` is 15,382,096 bytes, under the 16,000,000 limit.
- **Smoke tests:** 0 errors at 390x844, 320x568 and 844x390.
- **Critic's checks:**
  - No idle animation loops on menus.
  - The match loop sleeps at rest.
  - No blank cards when flinging the Shop.
  - Reduced Motion shows end states only, with nothing stuck invisible.
  - No console errors.
- **Layout sweep:** the first full sweep found 14 truncated labels in the new Shop. All are fixed, and the final full sweep (660 states) found 0 issues.
