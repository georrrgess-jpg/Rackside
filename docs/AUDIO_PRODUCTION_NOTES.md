# Rackside audio production notes

Everything you hear in Rackside is original: the six music cues and all 26 effects were composed and synthesized in code for this project by `scripts/audio/build.py`. No samples, loops, presets, sound libraries, recordings or AI audio services were used. The build is deterministic (every random source has a fixed seed), so running it again reproduces the same audio.

```
python3 scripts/audio/build.py          # everything (about 5 minutes)
python3 scripts/audio/build.py --sfx    # effects only
```

Requirements: Python 3 with numpy and scipy, and ffmpeg with libmp3lame (for EBU R128 metering and MP3 encoding). WAV masters are written to `$RACKSIDE_AUDIO_WORK` (a temp folder by default) and are not committed.

## Approach and instruments

The style is warm, unhurried lounge jazz and soft jazz-funk built from one shared palette, so every cue sounds like the same room on a different night. Each voice is a small synthesizer in `scripts/audio/synth.py`:

- **Electric piano**: two-operator FM with a decaying modulation index, a short tine partial at 7x and soft tanh saturation, then a velocity-dependent low pass. Chords are spread a few milliseconds and given a gentle stereo tremolo.
- **Bass**: a round fingered bass from a sine plus decaying 2nd and 3rd harmonics and a short pluck transient, low passed at 900 Hz.
- **Guitar**: Karplus-Strong plucked string (clean and palm-muted), retuned to exact pitch, with a small body resonance.
- **Vibraphone**: three inharmonic bar partials (1 : 3.98 : 9.9) with motor tremolo.
- **Brush kit**: band-passed noise swishes with a slow swell, brush ticks, and a soft pitch-dropping kick. Congas and shaker for the groove cues.
- **Room**: a synthetic stereo room impulse (early reflections plus darkening noise tail, RT60 about 1.15 s) applied by circular FFT convolution.

Timing is swung (the off-beat eighth lands at 55 to 62 percent of the beat depending on the cue) and humanized with small seeded timing and velocity variations.

## Loop file contract

Each music file is: a marker impulse (sample value 0.5 on both channels) at index 0, then exactly 0.25 s of silence, then the loop body, then the first 0.75 s of the body again as post-roll. MP3 encoders add a few hundred to a couple of thousand samples of delay that differs between decoders, so the runtime does not trust absolute times: it finds the marker in the first 0.2 s of the decoded buffer and sets

```
loopStart = markerTime + 0.25
loopEnd   = loopStart + loopSeconds   (loopSeconds from manifest.json)
```

The body is rendered circularly: notes and reverb tails that run past the end are wrapped onto the start, and every filter, compressor and limiter runs over the last 3 s of the body followed by the body, so the sample at loopEnd flows straight into the sample at loopStart. The body is rotated so it begins 20 to 150 ms before the downbeat of bar 1, at the quietest point in that window, so the loop seam sits in a gap rather than on an attack (the exact offset per cue is listed in the seam table). The post-roll means a decoder that reads slightly past loopEnd still hears the correct audio.

## Cues

### After the Break (`after-the-break`)

Menus: Play, Career, Club, Settings (main theme). F major, 82 BPM, 4/4, 32 bars, loop 93.66 s. Motif: stated bars 1-2 and 5-6, again in B and in the final A.

| Section | Bars | What happens |
| --- | --- | --- |
| A | 1-8 | EP alone states the motif; bass enters bar 5 |
| B | 9-16 | full band: walking bass, brushes and kick; guitar answers the motif |
| C | 17-24 | bridge in Bb: stripped to brush swishes, vibraphone alternate phrase |
| A'' | 25-32 | motif on EP doubled by vibes, guitar fills, turnaround into bar 1 |

### Chalk Lines (`chalk-lines`)

Standard racks: Neighborhood, Rooftop, Harbor, Championship, Corner Diner. Bb major, 78 BPM, 4/4, 28 bars, loop 86.15 s. Motif: none (leaves space for the table).

| Section | Bars | What happens |
| --- | --- | --- |
| A | 1-8 | unhurried charleston comp, two-feel bass, brushes |
| B | 9-16 | walking bass and soft kick, anticipated comping |
| C | 17-24 | stripped: sustained voicings, half-note bass, swishes only |
| D | 25-28 | turnaround back to Bbmaj9 |

### Side A at Sunset (`side-a-at-sunset`)

Racks: Night Market, Skyline Arcade, Rainline Station, Glasshouse, Vinyl Room, Ember Theater. A minor, 86 BPM, 4/4, 32 bars, loop 89.30 s. Motif: rearranged guitar quote in section C.

| Section | Bars | What happens |
| --- | --- | --- |
| A | 1-8 | muted guitar 16th stabs, congas and shaker, syncopated bass |
| B | 9-16 | sparse EP topline over the groove |
| C | 17-24 | stripped to pads and congas; clean guitar quotes the title motif (transposed) |
| D | 25-32 | full groove, vibes double the topline |

### Last Table Lit (`last-table-lit`)

Racks: Meridian Hall, Crown Room, Aurora Club. E minor, 76 BPM, 4/4, 28 bars, loop 88.42 s. Motif: none (tension and space).

| Section | Bars | What happens |
| --- | --- | --- |
| A | 1-8 | long EP chords, low bass pulse, vibes answers in the gaps |
| B | 9-16 | brush swishes and a soft kick join; new harmony |
| C | 17-24 | quiet: EP and vibes alone, bass returns halfway |
| D | 25-28 | tense cadence back to Em(maj9) |

### Find the Angle (`find-the-angle`)

Academy, Practice and Club Nights. G major, 74 BPM, 4/4, 24 bars, loop 77.84 s. Motif: none (least busy track).

| Section | Bars | What happens |
| --- | --- | --- |
| A | 1-8 | soft EP pads, small EP melodies, half-note bass, quiet swishes |
| B | 9-16 | vibraphone melody over new harmony |
| C | 17-24 | pads and whole-note bass; swishes return for the last 4 bars |

### On the Hill (`on-the-hill`)

Cups in every venue. D minor, 92 BPM, 4/4, 36 bars, loop 93.91 s. Motif: restrained in B, full in D.

| Section | Bars | What happens |
| --- | --- | --- |
| A | 1-8 | driving 8th bass, brushes on every beat, EP comp |
| B | 9-16 | restrained return of the title motif on vibes (in D minor) |
| C | 17-24 | clean guitar riff over new harmony |
| D | 25-32 | motif on EP with vibes an octave above, full band |
| E | 33-36 | breakdown: bass and kit only, back to the top |

The title motif (C5 A4 Bb4 D5 C5 in F: a falling third, a step back up, a lift and a settle) is stated in After the Break, returns restrained and then in full in On the Hill (in D minor), and is quoted by clean guitar in the middle of Side A at Sunset. The win and cup-title stingers use it too, so a win sounds like the menu theme coming home.

## Loudness, peaks and sizes

Targets: integrated loudness about -16 LUFS, true peak at or below -1 dBTP. Loudness is measured by ffmpeg `ebur128` on the decoded MP3 loop body played twice (so the gate sees the loop as it repeats in game). The limiter ceiling is -1.5 dBTP (4x oversampled) to leave room for MP3 overshoot.

| Cue | Loop (s) | MP3 (KB) | LUFS (decoded) | True peak (decoded) | LUFS (master) | Max limiting (dB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| After the Break | 93.66 | 833 | -16.0 | -2.9 | -15.6 | 0.0 |
| Chalk Lines | 86.15 | 775 | -16.0 | -2.0 | -15.5 | 0.0 |
| Side A at Sunset | 89.30 | 798 | -16.0 | -3.1 | -15.5 | 0.0 |
| Last Table Lit | 88.42 | 796 | -16.0 | -2.0 | -15.5 | -0.5 |
| Find the Angle | 77.84 | 705 | -16.0 | -3.4 | -15.6 | 0.0 |
| On the Hill | 93.91 | 856 | -16.0 | -4.0 | -15.5 | 0.0 |
| **Total** | 529.3 | **4763** | | | | |

## Seam check

Each MP3 is decoded again with ffmpeg and the marker is located. The post-roll is cross-correlated with the start of the body at lags of -4 to +4 samples; the best lag must be 0, which proves loopStart and loopEnd land on the same musical sample.

MP3 cannot code a jump from digital silence into music perfectly, so the first few hundred decoded samples after the 0.25 s gap differ slightly from the same audio coded mid-stream in the post-roll (seam error below, about -35 to -40 dBFS). The post-roll exists to fix this: **after decoding, the runtime copies the first 1024 post-roll samples (from loopEnd) over the first 1024 body samples (at loopStart)**, per channel, e.g. `data.copyWithin(loopStart, loopEnd, loopEnd + 1024)` on each channel with indices in samples. Both copies are the same music, so this changes nothing audible except removing the codec edge. After the patch the wrap step equals an ordinary sample-to-sample step and the join inside the patched region is as smooth as the surrounding audio. Pass means lag 0, correlation above 0.99, and both patched steps no larger than twice the median step.

| Cue | Seam before bar 1 (ms) | Marker | Lag | Correlation | Median step | Raw wrap step | Seam error (unpatched) | Patched wrap step | Patched join step | Result |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| After the Break | 136 | 0 | 0 | 0.9980 | 0.0050 | 0.0238 | 0.0238 | 0.0011 | 0.0024 | pass |
| Chalk Lines | 140 | 0 | 0 | 0.9994 | 0.0028 | 0.0302 | 0.0299 | 0.0003 | 0.0007 | pass |
| Side A at Sunset | 111 | 0 | 0 | 0.9990 | 0.0033 | 0.0268 | 0.0274 | 0.0050 | 0.0050 | pass |
| Last Table Lit | 147 | 0 | 0 | 0.9997 | 0.0030 | 0.0069 | 0.0090 | 0.0021 | 0.0049 | pass |
| Find the Angle | 136 | 0 | 0 | 0.9998 | 0.0032 | 0.0114 | 0.0071 | 0.0043 | 0.0024 | pass |
| On the Hill | 126 | 0 | 0 | 0.9988 | 0.0031 | 0.0171 | 0.0156 | 0.0016 | 0.0023 | pass |

Without the patch the raw wrap step is still within the 99th-percentile step or the local attack steps around the seam for every cue (a faint edge at most); with it the seam is sample-continuous.

## Spectral balance

Octave-band energy of each master body, in dB relative to its total energy. The table cues (everything except the menu theme) carry a -2.5 dB dip around 2.5 kHz and sparser parts so ball, cushion and pocket sounds sit in a clear 1-5 kHz band.

| Cue | 63 | 125 | 250 | 500 | 1k | 2k | 4k | 8k | 16k | 1-5 kHz |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| After the Break | -6.8 | -4.1 | -8.3 | -6.9 | -14.0 | -24.2 | -32.1 | -39.4 | -57.6 | -15.7 |
| Chalk Lines | -4.7 | -3.5 | -7.6 | -13.5 | -25.4 | -36.3 | -34.9 | -38.5 | -56.0 | -30.2 |
| Side A at Sunset | -7.1 | -2.5 | -7.9 | -11.8 | -20.4 | -27.0 | -34.1 | -39.7 | -56.7 | -21.7 |
| Last Table Lit | -6.7 | -3.7 | -6.3 | -9.4 | -20.0 | -30.6 | -38.2 | -46.1 | -63.1 | -29.1 |
| Find the Angle | -6.4 | -3.0 | -7.3 | -11.5 | -20.6 | -32.7 | -37.8 | -43.7 | -60.9 | -27.2 |
| On the Hill | -7.8 | -2.1 | -8.2 | -13.4 | -18.3 | -31.2 | -33.3 | -38.0 | -55.7 | -23.7 |

## Effects

Mono, 44.1 kHz, 64 kbps MP3. Every effect starts on its first sample. Table sounds are modal resonator banks (ball clacks: a sub-millisecond click into bright modes near 2.3, 3.9, 5.5 and 7.3 kHz; cue tip: a dull woody tock with a chalk scuff; cushions: a pitch-dropping padded thump with a rail knock; pockets: lip tap, leather thud and a short settle). Interface sounds are short FM blips kept 13 to 16 dB below the hard clack. The win, loss, unlock and cup-title stingers use the same EP, vibes, bass and brush voices as the score.

| Id | Bytes | Duration (s) | Sample peak (dBFS) | True peak (dBTP) | RMS first 300 ms (dBFS) | Decoded peak (dBFS) | Leading silence after decode (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| cue-soft | 1715 | 0.14 | -12.0 | -12.0 | -32.6 | -12.4 | 0.00 |
| cue-medium | 1715 | 0.14 | -8.0 | -8.0 | -27.2 | -8.6 | 0.00 |
| cue-firm | 1715 | 0.14 | -5.0 | -5.0 | -24.4 | -5.4 | 0.00 |
| ball-soft | 1924 | 0.16 | -10.0 | -9.9 | -29.7 | -10.6 | 0.00 |
| ball-medium-a | 1924 | 0.16 | -6.0 | -6.0 | -26.2 | -7.2 | 0.00 |
| ball-medium-b | 1924 | 0.16 | -6.5 | -6.4 | -26.4 | -7.0 | 0.00 |
| ball-hard-a | 1924 | 0.16 | -3.0 | -3.0 | -23.2 | -3.4 | 0.00 |
| ball-hard-b | 1924 | 0.16 | -3.3 | -3.3 | -23.3 | -3.8 | 0.00 |
| cushion-a | 2342 | 0.22 | -8.0 | -8.0 | -21.2 | -8.4 | 0.00 |
| cushion-b | 2342 | 0.22 | -8.5 | -8.5 | -22.7 | -8.9 | 0.00 |
| cushion-light | 2342 | 0.22 | -14.0 | -14.0 | -31.0 | -14.4 | 0.02 |
| jaw | 3387 | 0.35 | -7.0 | -7.0 | -23.9 | -7.7 | 0.00 |
| pocket-drop | 5059 | 0.55 | -8.0 | -8.0 | -20.6 | -8.5 | 0.00 |
| pocket-short | 2969 | 0.30 | -10.0 | -10.0 | -23.9 | -10.4 | 0.00 |
| pocket-eight | 5059 | 0.55 | -6.0 | -6.0 | -17.8 | -6.5 | 0.02 |
| ui-select | 1088 | 0.06 | -18.0 | -18.0 | -26.6 | -18.3 | 0.00 |
| ui-confirm | 2133 | 0.20 | -16.0 | -16.0 | -25.4 | -16.7 | 0.00 |
| ui-back | 1715 | 0.15 | -18.0 | -18.0 | -27.2 | -18.4 | 0.02 |
| ui-toggle | 879 | 0.05 | -19.0 | -19.0 | -38.9 | -19.5 | 0.00 |
| foul | 4014 | 0.42 | -11.0 | -11.0 | -19.8 | -11.5 | 0.05 |
| clock | 1297 | 0.08 | -15.0 | -15.0 | -31.2 | -15.5 | 0.00 |
| invalid | 1924 | 0.16 | -15.0 | -15.0 | -28.0 | -15.4 | 0.07 |
| win | 19688 | 2.40 | -6.0 | -6.0 | -15.9 | -6.4 | 0.00 |
| loss | 16553 | 2.00 | -9.0 | -9.0 | -20.0 | -9.5 | 0.05 |
| unlock | 13418 | 1.60 | -8.0 | -8.0 | -21.5 | -8.6 | 0.05 |
| cup-title | 27838 | 3.40 | -5.0 | -5.0 | -15.2 | -5.4 | 0.00 |
| **Total** | **128812** | | | | | | |

## Gain staging

Levels are baked into the files, so every manifest `gain` is 1.0 and the game mixes with its own music and effects volume settings. Hard ball contact peaks near -3 dBFS, medium contact near -6, soft contact near -10; cue strikes -5 to -12; cushions -8 to -14; pockets -6 to -10; interface sounds -15 to -19; stingers -5 to -9. Music sits at about -16 LUFS, so with music at its default level the table sounds stay on top. The runtime should duck music by a few dB while stingers play.

## Encoding choice

MP3 (libmp3lame) is used because `decodeAudioData` handles it in every target browser, including Safari on iOS and Firefox, where Ogg Vorbis and Opus support is uneven. Music is stereo at an average 72 kbps (ABR) and effects are mono at 64 kbps. The marker convention makes the loop points independent of each decoder's encoder-delay handling.

## Provenance and license

All music and sound design is original work composed and synthesized in code for Rackside, owned by the project. It contains no samples, third-party recordings or quotations of existing compositions; chord progressions are standard jazz harmony. Source: `scripts/audio/` (synth.py instruments, score.py arrangements, sfx.py effects, dsp.py mixing and metering, build.py pipeline). Seeds are fixed in the code.

## Limits of this pass

No audible listening was possible while building these assets: every judgment above was made from meters, waveforms and spectra. A human listening pass on headphones and on a phone speaker is still required before release, in particular for the overall tone of the synthesized instruments, the balance between music and table sounds in a real match, and the feel of the swing.
