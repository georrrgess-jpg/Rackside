# V11 size recovery (W0)

Artifact before: 15,967,053 bytes. After (this change only, built with `vite build --mode artifact`): 15,591,201 bytes.
Source bytes freed: 283,670 (about 375,800 artifact bytes after base64). File names and keys are unchanged; no source edits.

| Asset | Before | After | Settings |
|---|---:|---:|---|
| film/title_tall.mp4 | 1,077,542 | 987,086 | x264 veryslow, CRF 28, 60 fps, 780x1688 kept, High@4.2, yuv420p, PSNR 44.9 dB / SSIM 0.989 vs original |
| film/title_wide.mp4 | 1,048,222 | 928,177 | same, 1478x682 kept, PSNR 43.6 dB / SSIM 0.986 |
| audio/vo/*.mp3 (11 files) | 449,504 | 376,335 | mono, 44.1 kHz 48 kbps to 32 kHz 40 kbps (lame CBR); decoded durations equal the originals to under 1 ms |

Not touched: music (loop marker detection and seam repair depend on the exact encode), sfx (tiny), art webp (already lossy and small,
the rival_* files are referenced through template strings), fonts. No duplicate or unreferenced files were found.

Checks: vitest 539/539 pass; Playwright title (portrait and landscape: film decodes and plays), full e2e (home, screens, a match to results) 0 errors, 0 failed loads; VO files decode in Chromium.
Owner decision (minor): the VO bandwidth/bitrate is the only change that could be audible on good headphones; revert with `git checkout src/assets/audio/vo` to regain 73 KB of source (97 KB artifact).
