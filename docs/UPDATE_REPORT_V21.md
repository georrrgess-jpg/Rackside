# Update report V21: Cue Studio overhaul

V21 makes the Cue Studio a focal point of the game. It also makes the studio more visually appealing, easier to use and more animated. Full design notes are in `V21_CUE_STUDIO.md`.

## What changed
- **Focal point**:
  - A Cue Studio feature card on Home, with a live mini cue, a +N new parts badge and an Open button.
  - A "New parts" link on Results.
  - A "Your cue" chip on the rival intro.
  - Custom designs listed in Collection Studio.
- **Stage**:
  - A lit set with a back wall, a lamp cone, a bench reflection and dust motes.
  - A turntable roll: drag to roll the cue, and a flick coasts then snaps back.
  - A detail loupe and a Not forged / Unsaved / Forged status pill.
- **Easier to use**:
  - A Style tab with 9 presets.
  - 10 colour palettes with a Fine-tune section.
  - A 5-step skippable Quick build guide.
  - Unsaved-change protection.
  - A cue Rack dialog with Equip, Edit, Copy and Delete.
- **Animations**:
  - Part lift and drop on swap.
  - Colour ripple.
  - Rack slide.
  - First-forge celebration.
  - Home card shine.
  - Reduced motion is respected.

## Verification
- `tsc --noEmit` is clean. Vitest: 56 files, 1014 tests passed, including 13 new V21 tests.
- Smoke test on the built file at 390x844, 320x568 and 844x390: 0 errors.
- Layout sweep (`--core --match --sheets`): 660 states, 0 issues.
- Performance at 4x CPU throttle:
  - Median frame time is 16.7 ms.
  - The studio requests no animation frames while idle.
  - Opening the studio from Home takes about 0.9 s.
- Save data: `SAVE_VERSION` is unchanged at 9. Two optional fields were added to `save.ext['cue-studio']`.

## Size
`release/rackside-mobile.html` is 15,135,377 bytes, an increase of about 47 KB. That leaves 864 KB of headroom under 16,000,000 bytes.

## Known gaps
- The roll is a shear, not true cylindrical foreshortening.
- Firefox shows no bench reflection.
- At 320x568 the Home card sits below the fold, under Play.
- Touch feel on a real device has not been tested.
