# V19 Match Recording

A short video of the match, saved from the Results screen. Code: `src/features/recording.ts` (+ `recording.css`), a 6-line frame tap in `src/render/scene.ts` / `src/render/frame-tap.ts`, an audio tap in `src/audio/engine.ts` (`tapMix` / `untapMix`), a `match-end` hook in `src/app.ts`, a `settings-display` slot in `src/ui/screens.ts` and the `recordMatches` setting in `src/game/save.ts` (default on, no save-version bump).

## Design

- **Frames.** `Scene.draw()` calls `frameTap.fn` only when it really painted (the existing idle-frame skip still short-circuits first), so an idle aim costs nothing. The recorder copies the table and the match canvas into one offscreen canvas and calls `track.requestFrame()` on a `captureStream(0)` track. At most 30 captures per second, with one trailing capture so the settled picture is never lost. If painted frames keep arriving slower than ~35 fps the recorder drops itself to 15 captures per second.
- **View.** The output is cropped to the table (rails plus a 22 px margin for the cue and glow), long side 720 px, even dimensions, aspect kept. The Scene's camera kick (`translate(..) scale(..)` on both canvases) is parsed from the canvas style and re-applied, so the video matches what the player saw. When a match reuses the previous table image the table canvas is empty and the image sits in a CSS background; the recorder draws that blob-URL image instead.
- **Audio.** `audio.tapMix()` connects a `MediaStreamAudioDestinationNode` after master gain and limiter (so Sound off records silence) and only exists while recording. No running audio context means a video-only recording.
- **Encoder.** First supported of `video/mp4`, `video/webm;codecs=vp9`, `vp8`, `video/webm`; 1.2 Mbps video, 64 kbps audio, 2 s timeslices. The recorder starts 400 ms after `match-start` and then in an idle callback, never in the frame that mounts the table.
- **Lifecycle.** Modes: career, quick, cup, ranked, tour (the racks that end on Results; `p.live` must exist). Not recorded: tutorial, academy, practice, night, Break Lab, Studio, Versus (a local rack that never settles). `rack-settled` stops the recorder (a "Finishing your video…" card shows until the blob is ready); `match-end` without a settle (leave, concede-less exit, new match) discards everything. Only the last finished recording is kept; leaving Results, starting a match or toggling off frees the blob and revokes its object URL. Hard cap 8 minutes: the recorder stops, the match carries on, the card says "Recording saved the first 8 minutes." Everything is in try/catch; a failed frame is skipped, nine failures in a row discard the recording.
- **Saving.** `claude.use('downloads')` when present: `save({filename, data: Blob})`; `declined` is silent, other codes show one short inline note, no retry. Otherwise the share sheet on touch devices where `canShare({files})` is true (a cancelled share is quiet, a failing share falls back), otherwise `<a download>` with an object URL. Filename `rackside-<venue>-<YYYY-MM-DD-HHMM>.<mp4|webm>`.
- **Inert** when `MediaRecorder`, `canvas.captureStream` or every mime is unavailable: nothing registers, no setting row, no card.

## Constants

| name | value |
|---|---|
| long side | 720 px |
| video / audio bitrate | 1,200,000 / 64,000 bps |
| capture rate | <= 30 fps (15 fps after 12 slow painted frames) |
| timeslice | 2000 ms |
| cap | 8 min |
| start delay | 400 ms, then idle (<= 1.5 s) |

## Measurements (headless Chromium, software canvas, 390x844 @2x, quick match, break + 3 shots, 6 runs per cell, ON/OFF interleaved)

| CPU | recording | frames | p50 | p95 | p99 | worst | frames over 25 ms (50 ms at 4x) | worst frame in first 5.5 s |
|---|---|---|---|---|---|---|---|---|
| 1x | off | 4081 | 16.7 | 16.8 | 16.8 | 33.4 | 0.1% | 99.9 |
| 1x | on | 4420 | 16.7 | 16.7 | 16.8 | 33.4 | 0.2% | 83.3 |
| 4x | off | 4533 | 16.7 | 16.8 | 16.8 | 183.4 | 0.3% | 333.3 |
| 4x | on | 3350 | 16.7 | 16.8 | 33.4 | 150.0 | 0.4% | 333.3 |

Frame times are quantised by the 60 Hz timer. The difference between on and off is inside run-to-run noise (worst frame is lower with recording on at 4x, p99 one tick higher). Issuing one composite plus `requestFrame` took under 1 ms of main-thread time per capture at 1x and about 0.6 ms (p95) at 4x; encoding happens off the main thread. Default stays ON. This environment cannot prove phone performance: the real cost on a low-end phone's GPU read-back and hardware encoder is not measured.

Typical output: 332x720, 26 to 43 fps while balls move, ~0.4 to 0.8 Mbps in practice (1.6 MB for 16 s, 3.4 MB for 43 s), VP9 + Opus in Chromium.

## Not verified

- Real iOS Safari (mp4/H.264, `captureStream` + `requestFrame` support, audio tap with the silent-switch keepalive) and Android Chrome behaviour.
- The hosted-artifact `downloads` prompt in claude.ai (only a stub `window.claude` was exercised) and the share-sheet path on a real phone (unit-tested with stubs).
- Chromium's `video/mp4` currently writes VP9 + Opus; some desktop players may not open that mp4. Chromium webm files carry no duration header until re-muxed (playback works).
- Match pause is not paused in the recording (wall-clock time counts toward the 8-minute cap; paused time adds no frames).
- A full 8-minute run: the cap is unit-tested, not run in real time. Memory at the cap is about 70 MB of chunks.
