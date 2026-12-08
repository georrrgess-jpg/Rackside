# V15 match HUD: aiming and shot controls

One coherent pass over the in-match HUD: a glass power tube, a lit cue-ball spin control, a custom icon set,
tray slots that fill as balls are pocketed, and one enamel material for the keys, wheel, chip and top buttons.
Presentation only. No gameplay, physics, gesture, hit-area, save or economy code changed.

## What changed

| Area | Before | After |
|---|---|---|
| Power | plain dark strip, tiny pill handle, faint ticks, gradient squashed into the fill | glass tube, 20 LED cells, a notch every 10% (long at 50%), colours fixed to absolute power (teal, amber, red), glowing handle that carries the live number, release flare |
| Spin | flat white disc, red dot that left the ball at full offset | sphere gradient with specular, crosshair, dashed zone ring, contact dot with ring that stays inside the zone; bezel lights amber when off-centre |
| Icons | generic outline set | `hud-pause`, `hud-info`, `hud-safety`, `hud-bank`, `hud-guide`, `hud-ff`, `hud-left`, `hud-right`, `hud-bih`: 24px grid, 2 to 2.4px round strokes |
| Trays | rows of empty outlined circles | recessed slots; each pocketed ball drops in as a glossy solid or striped pip in its real colour; remaining balls show a faint colour hint; count unchanged |
| Keys | thin outline chips | one enamel material for Safety, Bank, Guide, fine-aim arrows, pause and rules; pressed state; lit corner indicator |
| Fine-aim wheel | dark ridge bar | knurled roller with cylinder shading and a neutral notch; glows amber while dragged |
| Status chip | plain capsule | icon and accent per state: your turn (amber), ball in hand (teal), rival (lavender), shot rolling, done, announcement (teal), foul (red). An empty chip is hidden (it still holds its row) |

### Power meter details
- Gesture, strip size, hit area and the numeric power mapping are untouched (`pullPower`, `setPowerFromY`, `stripLen`).
- The fill is painted against the whole strip length (`--len`), so a colour always means the same power. Before, the full gradient was squeezed into whatever was filled.
- The handle glow colour is `--pc`, stepped in 20 buckets by `powerStep` / `powerColor` in `src/ui/hud-math.ts`, so the style is written only when the bucket changes.
- Release flare (`flare()` in the controller, called from `shoot()`): an echo of the pulled fill retracts and fades, a ring leaves the handle, and the handle settles with a short spring. Transform and opacity only. Skipped when `host.reducedMotion()`; `.reduced` and `prefers-reduced-motion` also disable it in CSS.
- No sweet-spot band: the controller has no such mechanic (power maps straight to `pow`), so none was invented.

### Spin details
- The zone ring is the real limit: `setSpin` clamps to `|a|, |b| <= 1`, and the dot travels `spin * 15px` inside a 30px ring. The old code moved the dot 26px, which put it outside the 40px ball at full offset. The finger mapping (`spinFromEvent`, `rad = width * 0.38`) and double-tap reset are unchanged.

### Trays
- `traySlots()` in `hud-math.ts` builds the slots from the real group, ball-on-table state and `BALL_COLORS` from the render code. Only newly pocketed balls get the drop-in, tracked per side so a re-render never replays it. Open table shows seven empty slots. Same grid and 9px slots, so the scoreboard does not reflow.

### State and attributes
- Kept: every `data-act`, `data-fine`, `aria-pressed`, role and aria-label. Guide still writes "Guide: Full" into its span.
- Added: `data-g` on the Guide key (full, short, pro; lights 3, 2, 1 bars), `data-k` on the status chip, `hp` class on `.match` (scopes the new CSS), `.echo` and `.hp` elements inside the strip, `.zone` and `.hl` inside the spin ball.

## Files
- `src/features/hud-polish.css` (new, 16 KB source) and `hud-polish.ts` (registered in `src/features/index.ts`).
- `src/ui/hud-math.ts` (new): power ramp and tray model. `tests/hud-math.test.ts`: 6 tests.
- `src/ui/icons.ts`: nine `hud-*` icons added. Existing names untouched; only the match HUD uses the new ones.
- `src/game/controller.ts`: HUD markup, `updatePower`, `updateSpinHud`, `renderMiniBalls`, `flare`, chip state and Guide state.
- `src/match.css`: not edited; the new rules sit in `hud-polish.css` with higher specificity.

## Verification
- `npx tsc --noEmit` clean. `npx vitest run`: 43 files, 825 tests pass (819 before plus 6 new).
- Layout sweep (`--core --match --sheets`, built preview): 660 states, 0 issues. Output dir and preview server removed.
- Screenshots driven with real CDP touch events at 390x844, 360x640, 320x568 and 844x390, right-hand and left-hand, plus Break Lab and Local Versus. After Hours and Practice could not be reached with the script used (the encounter picker needs a longer click path; Practice rendered no table from a bare `startMatch`). They share the same markup and CSS, and the sweep covers the HUD, but they were not screenshotted.
- Performance, 4x CPU throttle, production build, interleaved A/B on the same machine, 6 runs per side, rAF deltas:

| | aim p95 | roll p95 | roll max |
|---|---|---|---|
| before (HUD files from HEAD) | 16.8 / 33.3 ms | 33.3 / 33.4 ms | 66 to 217 ms |
| after | 33.3 / 33.4 ms | 33.4 / 33.4 ms | 66 to 233 ms |

  p50 is 16.7 ms in every run. The two sides sit in the same 17 to 33 ms band; the largest single frames are first-shot outliers that appear on both sides. Dev-server runs were discarded: HMR reloads from parallel work corrupted them.
- Size: about 29 KB of built JS and CSS added (1,518,877 to 1,547,641 bytes), under the 60 KB budget. `build:artifact` was not run, so the final artifact size is not re-measured.

## Screenshots
Before and after, `docs/screenshots/v15_hud/` (`before-<viewport>-pow45.jpg`, `after-<viewport>-pow45.jpg`, same for `-trays`):
- `before-p390x844-pow45.jpg`, `after-p390x844-pow45.jpg` (mid-pull)
- `before-p390x844-trays.jpg`, `after-p390x844-trays.jpg` (trays after pocketing 1, 3, 4, 10, 12, 13, 14)
- the same pairs for `p360x640`, `p320x568`, `l844x390`
- `after-left-p390x844-pow90.jpg` (left-hand), `after-versus-p390.jpg` (Local Versus)

Full-size captures with spin-drag and 90% pull states are in the scratchpad (`.../scratchpad/hud/`).

## Open items
- After Hours and Practice HUDs were not screenshotted (see above).
- The status chip icon is hidden below 340px portrait, where the line already wraps.
- The mid-power colour ramp (teal into amber) passes through a light green; a stepped LED palette would be crisper if a designer wants it.
- Toggle keys in lesson and drill modes (Retry, Hint, Re-rack) get the new enamel but no indicator, since they are actions, not states.
- `ballCss` in the controller still carries its own colours (they differ slightly from `BALL_COLORS`); only the new tray uses the render colours.
