# V13 size recovery

Artifact before: 15,955,870 bytes (44,130 under the 16,000,000 limit). After: 15,183,170 bytes (816,830 under).
Freed 772,700 artifact bytes (772,700 / 1.333 = 579,521 source bytes) from one change: the music re-render at 64 kbps. Target was 450 KB.
Nothing from V11 (title film, voice) was touched.

| Change | Artifact before | Artifact after | Freed |
|---|---:|---:|---:|
| Music: seven cues re-encoded from the code-rendered masters, ABR 72 to 64 kbps | 15,955,870 | 15,183,170 | 772,700 |
| terser with 3 passes and toplevel mangle (tried, reverted) | 15,955,870 | 15,948,460 | 7,410 |

## Music (the only shipped change)

The music is synthesized by `scripts/audio/build.py`, and the build is deterministic: re-running it at 72 kbps reproduced all seven shipped MP3s byte for byte.
So the new files are rendered from the original masters, not re-encoded from MP3 (no generation loss). `MUSIC_KBPS` is now 64; the pipeline, mix, loudness target and loop contract are unchanged.

| Cue | Before | After |
|---|---:|---:|
| after-the-break | 874,770 | 788,316 |
| chalk-lines | 775,199 | 696,554 |
| side-a-at-sunset | 824,046 | 742,319 |
| last-table-lit | 790,600 | 713,480 |
| find-the-angle | 816,816 | 737,090 |
| on-the-hill | 905,292 | 812,568 |
| ranked-night | 813,226 | 730,098 |
| Total | 5,799,949 | 5,220,425 |

Loop points (checked, not assumed):
- The build's own seam check passes on all seven (marker found at sample 0, post-roll lag 0, post-roll correlation 0.997 to 0.999).
- `last-table-lit` and `ranked-night` failed the strict seam check on the first rotation candidate at 64 kbps, so the build took its next quietest seam position (the loop body starts a few ms to tens of ms earlier or later relative to bar 1; the loop is the same length and musically identical). The other five kept their previous rotation.
- Re-checked in Chromium with `decodeAudioData` and the same marker search the engine uses: marker at index 0, decoded duration = 0.25 s + loopSeconds + 0.75 s on all seven, loop wrap correlation 0.997 to 0.999.
- Loudness is unchanged (-19.0 LUFS on all cues; true peak moved by 0.1 to 0.2 dB). `manifest.json` music entries carry the new byte counts and true peaks.

Trade-off (the only thing that could be audible): LAME's ABR lowpass moves from about 13 kHz to about 12 kHz, and the 10 to 12 kHz band drops about 2.5 dB. The masters are already low-passed at 12 kHz with the top end shelved down 3 dB, and the content is soft lo-fi jazz at 66 to 76 BPM, so this is the region phone speakers and most headphones barely reproduce. Overall waveform SNR against the master dropped by 0.3 dB (23.9 vs 24.2 dB), and every band under 8 kHz is within 0.1 dB of the 72 kbps encode. I could not listen to it; if anyone hears a difference on good headphones, set `MUSIC_KBPS = 68` and rerun `python3 scripts/audio/build.py` (about 3 minutes, needs numpy, scipy, ffmpeg) to give back roughly half of the saving (about 390 KB of artifact bytes). I did not go to 56 kbps: it cuts the 8 to 10 kHz band by 1 dB and 10 to 12 kHz by 7 dB.
To revert: `git checkout src/assets/audio/music src/assets/audio/manifest.json scripts/audio/build.py docs/AUDIO_PRODUCTION_NOTES.md`.

## Looked at and left alone

- Duplicates and unreferenced files: none. All 245 media files are inlined exactly once (no identical data URIs), so nothing to remove.
- `dailySheet`, `dailyCard`, `chestSheet` in `src/ui/screens.ts` are not dead: `src/app.ts` imports and calls `dailySheet` and `chestSheet`, and `dailyCard` is used by `dailySheet`. `refreshDailySheet` is a private method of `App` that is called (not an export of screens.ts). Nothing removed.
- Art webp (193 files, 2,707,526 bytes, all lossy VP8 at about q80 already). Re-encoding at q75 would save about 10 percent (about 360 KB of artifact) at SSIM 0.97 to 0.98 against the current decode, which is a second generation of loss with no originals in the repo to re-encode from. Not needed to hit the target, so skipped. Kept as the next lever if V13 content needs more room.
- Terser (3 passes, toplevel mangle, ecma 2020): only 7,410 bytes smaller, and it needs the `unsafe_*` options for that much, plus a new dev dependency and a 4x slower build. Reverted, `vite.config.ts` and `package.json` unchanged.
- `src/game/witnesses.json` is 14.7 KB and already compact after Vite's JSON handling; no meaningful win.
- Sound effects: 26 mono 64 kbps files, 190 KB total (about 250 KB base64); the four jingles are 77 KB of that. Going to 48 kbps would free about 25 KB of artifact; not worth any audible risk.
- Fonts: six latin woff2 files, 150 KB base64, all six `@font-face` entries are in use.
- Voice (11 files) and the title film: V11 settings kept.

## Checks

- `npx tsc --noEmit`: clean.
- `npx vitest run`: 37 files, 744 tests pass.
- Playwright on `release/rackside-mobile.html` (portrait 390x844 and landscape 844x390): the title film decodes and plays (780x1688 and 1478x682, readyState 4, currentTime advancing, `title-screen film run`), `.ts-play` click starts the first music cue (a looping buffer source with loopStart 0.25 s and loopEnd 93.58 s for after-the-break), 0 page errors, 0 failed requests.
- The build is `npm run build:artifact` (`release/rackside-mobile.html`, 15,183,170 bytes).
