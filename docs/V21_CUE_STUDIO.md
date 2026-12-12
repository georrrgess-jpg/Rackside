# V21 Cue Studio

V21 builds on the V20 studio (see `V20_CUE_STUDIO.md`). It makes the studio a focal point of the game, gives it a lit stage with a real turntable roll, and adds a guided flow, presets, palettes and a cue rack. Prices and the economy are unchanged.

## Where it shows up
- **Home**: a feature card (`home-studio` slot) sits under Up next. It shows a live mini preview of your cue with a slow shine and an Open/Create pill, plus a **+N new** badge when parts have unlocked since your last visit. The card is hidden while the tutorial is pending. At 390x844 it is above the fold. At 320x568 it is just below Play, so Play stays on screen.
- **Results**: a "New parts N" link (`results-links`) appears when parts have unlocked.
- **Rival intro**: a "Your cue" chip (`ci-cue`) when a custom cue is equipped.
- **Collection Studio** (Club): a "Your Cue Studio designs" section. The preview uses the full build (shaft, points, joint, sleeve), and the detail panel has an *Edit in Cue Studio* button.
- The Locker and Shop entries are unchanged.

## Stage
- The stage has a back wall, a lamp cone, a bench with a reflection, a cue shadow, a pool of light and slow dust motes.
- **Turntable roll**: drag up or down to roll the cue. The butt texture scrolls around its circumference using a taper-aware shear, with two copies so the texture tiles seamlessly. The light layer stays fixed. A flick coasts and then springs back to the hero angle.
- An animation frame (rAF) runs only while the cue is moving. The idle studio requests 0 frames.
- **Detail loupe**: a round inset that zooms the part being edited. It reuses the hero SVG through `<use>` and costs no extra render.
- A **state pill** shows Not forged, Unsaved or Forged.

## Flow
- **Style tab** (first): 9 presets. Classic, Neon, Ember, Ocean, Tuxedo, Garden and Sunset use free parts. Royal and Stealth each need one collected part and show the lock flow.
- **Colours tab**: 10 palettes set every colour role at once, with animated swatch transitions and a ripple on the cue. A *Fine-tune* section below has the per-role swatches.
- **Quick build**: a 5-step coach card (style, butt, colours, name, forge). It starts automatically for players who have never forged, never blocks the screen, and can be skipped or restarted with the wand button.
- **Unsaved state**: a dot on the slot. Switching slots with unsaved changes asks "Leave?" inline first.
- **Rack**: a cue rack dialog. Tap a cue to select it, then Equip, Edit, Copy (into a free slot, as a draft) or Delete (with an in-page confirm).

## Animations
- Screen enter and leave.
- Part swap: the old segment lifts away and the new one drops in.
- Colour crossfade with a ripple.
- Rack slide in and out.
- First-forge celebration (banner, rays, confetti).
- Idle shine on the Home card and dust motes.
- Animations use transforms and opacity only, and dragging never re-renders the SVG. With reduced motion on, everything snaps.

## Data
`save.ext['cue-studio']` keeps the V20 shape and adds two optional fields:
- `guided`: the guide was finished or skipped. Older saves that already forged read as `true`.
- `known`: the unlocked-part count at the last visit. `-1` means never counted, which shows no badge.

`readStore` repairs both fields defensively. `SAVE_VERSION` is unchanged.

## Files
- `src/game/cuestudio.ts`: presets, schemes, `newParts`, `deleteDesign`, `duplicateDesign`, and the roll math (`rollFrac`, `heroSnap`, `rollMatrix`).
- `src/render/cuemodel.ts`: `cueMarkup` also returns the unlit and light layers.
- `src/features/cuestudio.ts` and `cuestudio.css`: the screen, stage, rack, guide, animations and slots.
- `src/features/studio.ts`: custom cues in Collection Studio.
- `src/ui/screens.ts` and `src/features/cast.ts`: the new slots.
- `tests/v21-cue-studio.test.ts`: the tests.
- Screenshots: `docs/screenshots/v21/studio-*.jpg`.

## Known gaps
- The roll is a linear shear, not true cylindrical foreshortening, and the loupe does not follow it.
- The bench reflection uses `-webkit-box-reflect`, which works in Chromium and Safari. Firefox draws no reflection.
- There is one draft per store: editing another slot replaces the unsaved draft, after the "Leave?" check.
