# Rackside audio production notes

Everything you hear in Rackside is original: the seven music cues and all 26 effects were composed and synthesized in code for this project by `scripts/audio/build.py`. No samples, loops, presets, sound libraries, recordings or AI audio services were used. The build is deterministic (every random source has a fixed seed), so running it again reproduces the same audio.

```
python3 scripts/audio/build.py          # everything (about 5 minutes)
python3 scripts/audio/build.py --sfx    # effects only
```

Requirements: Python 3 with numpy and scipy, and ffmpeg with libmp3lame (for EBU R128 metering and MP3 encoding). WAV masters are written to `$RACKSIDE_AUDIO_WORK` (a temp folder by default) and are not committed.

## Approach and instruments

The style is warm, unhurried lounge jazz and soft jazz-funk built from one shared palette, so every cue sounds like the same room on a different night. Each voice is a small synthesizer in `scripts/audio/synth.py`:

- **Electric piano**: two-operator FM with a decaying modulation index, a short tine partial (moved down an octave on high notes so it never lands in the harsh band), a damped hammer thunk, and velocity-driven asymmetric saturation that adds even-harmonic bark the harder a note is played, then a velocity-dependent low pass. Chords are rolled 4 to 11 ms (usually upward, sometimes down), the top voice sings slightly louder, voicings are spread from left to centre, and major, minor and sus chords gain a 9th on top where it fits.
- **Bass**: a fingered bass from a sine plus decaying 2nd to 4th harmonics, a pluck transient, a little finger noise, and a filter that opens with velocity and closes as the note rings, so the line has a 600 to 900 Hz growl that phone speakers can reproduce.
- **Guitar**: Karplus-Strong plucked string (clean and palm-muted), retuned to exact pitch, with a small body resonance.
- **Vibraphone**: three inharmonic bar partials (1 : 3.98 : 9.9) with motor tremolo.
- **Brush kit**: band-passed noise swishes whose band wanders per stroke and tops out near 4.5 kHz, brush ticks with a small wooden body, and a soft pitch-dropping kick with a beater knock. Congas and shaker for the groove cues.
- **Room**: a synthetic stereo room impulse (early reflections plus darkening noise tail, RT60 about 1.15 s) applied by circular FFT convolution.

Timing is swung (the off-beat eighth lands at 55 to 62 percent of the beat depending on the cue) and humanized with small seeded timing and velocity variations.

Mastering chain (per cue, all circular): room reverb send, 35 Hz high pass, low shelf at 150 Hz (-4.5 dB for table cues, -3 dB for the menu theme), -1.5 dB at 280 Hz to de-mud, +2.5 dB broad presence at 1.1 kHz, +2 dB high shelf at 6 kHz, a -2 dB dip at 3 kHz on table cues to leave room for ball clacks, gentle tape-style saturation (45 percent blend of a tanh stage run at -18 dBFS RMS), mid/side widening of 1.18x above 140 Hz with the low end kept mono, then the bus compressor, loudness targeting and the true-peak limiter.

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

### Ranked Night (`ranked-night`)

Ranked Rivals. C minor, 92 BPM, 4/4, 34 bars, loop 88.70 s. Motif: minor-key restatement (G Eb F Ab G) in B and D.

| Section | Bars | What happens |
| --- | --- | --- |
| A | 1-8 | heartbeat kick, ticking 8ths and a pulsing bass under dark anticipated chords |
| B | 9-16 | match on: syncopated bass, driving brushes, the title motif in C minor on vibes |
| C | 17-24 | half-time breakdown in Ab and Eb; guitar arpeggios climb, ticks build |
| D | 25-32 | full band: motif on EP with vibes an octave up, off-beat guitar stabs |
| E | 33-34 | turnaround on Dm7b5 to G7alt |

The title motif (C5 A4 Bb4 D5 C5 in F: a falling third, a step back up, a lift and a settle) is stated in After the Break, returns restrained and then in full in On the Hill (in D minor), is quoted by clean guitar in the middle of Side A at Sunset, and returns in C minor (G Eb F Ab G) in Ranked Night. The win and cup-title stingers use it too, so a win sounds like the menu theme coming home.

## Loudness, peaks and sizes

Targets: integrated loudness about -16 LUFS, true peak at or below -1 dBTP. Loudness is measured by ffmpeg `ebur128` on the decoded MP3 loop body played twice (so the gate sees the loop as it repeats in game). The limiter ceiling is -1.5 dBTP (4x oversampled) to leave room for MP3 overshoot.

| Cue | Loop (s) | MP3 (KB) | LUFS (decoded) | True peak (decoded) | LUFS (master) | Max limiting (dB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| After the Break | 93.66 | 835 | -16.0 | -3.6 | -15.5 | 0.0 |
| Chalk Lines | 86.15 | 764 | -16.0 | -1.9 | -15.5 | -1.7 |
| Side A at Sunset | 89.30 | 799 | -16.0 | -1.8 | -15.5 | -0.9 |
| Last Table Lit | 88.42 | 792 | -16.0 | -2.6 | -15.5 | 0.0 |
| Find the Angle | 77.84 | 691 | -16.0 | -2.1 | -15.5 | 0.0 |
| On the Hill | 93.91 | 859 | -16.0 | -2.8 | -15.6 | 0.0 |
| Ranked Night | 88.70 | 815 | -16.0 | -1.9 | -15.5 | -0.6 |
| **Total** | 618.0 | **5555** | | | | |

## Seam check

Each MP3 is decoded again with ffmpeg and the marker is located. The post-roll is cross-correlated with the start of the body at lags of -4 to +4 samples; the best lag must be 0, which proves loopStart and loopEnd land on the same musical sample.

MP3 cannot code a jump from digital silence into music perfectly, so the first few hundred decoded samples after the 0.25 s gap differ slightly from the same audio coded mid-stream in the post-roll (seam error below, about -35 to -40 dBFS). The post-roll exists to fix this: **after decoding, the runtime copies the first 1024 post-roll samples (from loopEnd) over the first 1024 body samples (at loopStart)**, per channel, e.g. `data.copyWithin(loopStart, loopEnd, loopEnd + 1024)` on each channel with indices in samples. Both copies are the same music, so this changes nothing audible except removing the codec edge. After the patch the wrap step equals an ordinary sample-to-sample step and the join inside the patched region is as smooth as the surrounding audio. Pass means lag 0, correlation above 0.99, and both patched steps no larger than twice the median step or than the ordinary steps in the 256 samples around them (the brighter V7 mixes have steeper ordinary steps). If a seam point fails, the build tries the next-quietest of up to six candidate points.

| Cue | Seam before bar 1 (ms) | Marker | Lag | Correlation | Median step | Raw wrap step | Seam error (unpatched) | Patched wrap step | Patched join step | Result |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| After the Break | 136 | 0 | 0 | 0.9971 | 0.0065 | 0.0212 | 0.0215 | 0.0017 | 0.0046 | pass |
| Chalk Lines | 136 | 0 | 0 | 0.9994 | 0.0044 | 0.0432 | 0.0348 | 0.0084 | 0.0068 | pass |
| Side A at Sunset | 136 | 0 | 0 | 0.9988 | 0.0045 | 0.0059 | 0.0239 | 0.0181 | 0.0132 | pass |
| Last Table Lit | 35 | 0 | 0 | 0.9996 | 0.0037 | 0.0082 | 0.0050 | 0.0041 | 0.0052 | pass |
| Find the Angle | 136 | 0 | 0 | 0.9996 | 0.0043 | 0.0087 | 0.0134 | 0.0110 | 0.0041 | pass |
| On the Hill | 83 | 0 | 0 | 0.9990 | 0.0041 | 0.0155 | 0.0148 | 0.0009 | 0.0067 | pass |
| Ranked Night | 136 | 0 | 0 | 0.9994 | 0.0040 | 0.0118 | 0.0104 | 0.0015 | 0.0003 | pass |

Without the patch the raw wrap step is still within the 99th-percentile step or the local attack steps around the seam for every cue (a faint edge at most); with it the seam is sample-continuous.

## Spectral balance

Octave-band energy of each master body, in dB relative to its total energy. The table cues (everything except the menu theme) carry a -2 dB dip around 3 kHz and sparser parts so ball, cushion and pocket sounds sit in a clear band.

| Cue | 63 | 125 | 250 | 500 | 1k | 2k | 4k | 8k | 16k | 1-5 kHz |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| After the Break | -9.8 | -6.1 | -7.8 | -4.5 | -9.3 | -19.9 | -28.8 | -40.6 | -60.3 | -11.0 |
| Chalk Lines | -6.9 | -5.0 | -5.3 | -7.7 | -17.6 | -26.8 | -32.8 | -41.5 | -58.5 | -22.5 |
| Side A at Sunset | -9.4 | -3.9 | -6.0 | -7.5 | -14.2 | -21.0 | -30.4 | -39.7 | -62.0 | -15.4 |
| Last Table Lit | -9.1 | -5.4 | -5.1 | -6.1 | -15.2 | -25.8 | -35.9 | -48.5 | -69.7 | -24.0 |
| Find the Angle | -8.9 | -4.7 | -5.3 | -6.9 | -14.7 | -26.1 | -34.4 | -46.5 | -70.1 | -20.5 |
| On the Hill | -9.8 | -3.3 | -6.1 | -9.2 | -12.8 | -24.9 | -31.0 | -40.5 | -57.5 | -17.8 |
| Ranked Night | -8.2 | -4.2 | -5.4 | -8.8 | -13.7 | -24.2 | -31.2 | -41.3 | -58.5 | -16.7 |

## Effects

Mono, 44.1 kHz, 64 kbps MP3. Every effect starts on its first sample. Table sounds are modal resonator banks (ball clacks: a click smeared over about 0.3 ms into modes near 2.25, 3.4, 4.6 and 6.1 kHz, with the upper two only opening on hard contact and a 900 Hz knock and 0.7-1.8 kHz body carrying soft contact; cue tip: a woody tock with a chalk scuff, darker and lighter on soft strokes, with more low body and a cracking upper mode on firm ones; cushions: a pitch-dropping padded thump with a rubber thock and rail knock at 480, 820 and 1300 Hz; pockets: lip tap, a 300-1100 Hz leather thup, a low thud and a short ball rattle). Interface sounds are short FM blips kept 13 to 16 dB below the hard clack. The win, loss, unlock and cup-title stingers use the same EP, vibes, bass and brush voices as the score.

| Id | Bytes | Duration (s) | Sample peak (dBFS) | True peak (dBTP) | RMS first 300 ms (dBFS) | Decoded peak (dBFS) | Leading silence after decode (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| cue-soft | 1715 | 0.14 | -13.0 | -13.0 | -30.9 | -13.5 | 0.00 |
| cue-medium | 1715 | 0.14 | -8.0 | -8.0 | -26.8 | -8.6 | 0.00 |
| cue-firm | 1715 | 0.14 | -5.0 | -5.0 | -22.9 | -5.4 | 0.02 |
| ball-soft | 1924 | 0.16 | -11.0 | -10.9 | -31.7 | -11.4 | 0.00 |
| ball-medium-a | 1924 | 0.16 | -6.0 | -6.0 | -27.0 | -6.6 | 0.02 |
| ball-medium-b | 1924 | 0.16 | -6.5 | -6.5 | -27.0 | -6.7 | 0.00 |
| ball-hard-a | 1924 | 0.16 | -4.0 | -3.9 | -25.0 | -4.5 | 0.00 |
| ball-hard-b | 1924 | 0.16 | -4.3 | -4.3 | -24.5 | -5.0 | 0.00 |
| cushion-a | 2342 | 0.22 | -7.0 | -7.0 | -24.4 | -7.4 | 0.00 |
| cushion-b | 2342 | 0.22 | -7.5 | -7.5 | -24.9 | -7.9 | 0.00 |
| cushion-light | 2342 | 0.22 | -13.0 | -13.0 | -31.5 | -13.4 | 0.00 |
| jaw | 3387 | 0.35 | -7.0 | -7.0 | -25.0 | -7.4 | 0.00 |
| pocket-drop | 5059 | 0.55 | -7.0 | -7.0 | -23.9 | -7.4 | 0.00 |
| pocket-short | 2969 | 0.30 | -10.0 | -10.0 | -27.1 | -10.7 | 0.02 |
| pocket-eight | 5059 | 0.55 | -6.0 | -6.0 | -19.4 | -6.3 | 0.02 |
| ui-select | 1088 | 0.06 | -18.0 | -18.0 | -26.6 | -18.3 | 0.00 |
| ui-confirm | 2133 | 0.20 | -16.0 | -16.0 | -25.4 | -16.7 | 0.00 |
| ui-back | 1715 | 0.15 | -18.0 | -18.0 | -27.2 | -18.4 | 0.02 |
| ui-toggle | 879 | 0.05 | -19.0 | -19.0 | -33.8 | -19.5 | 0.00 |
| foul | 4014 | 0.42 | -11.0 | -11.0 | -19.8 | -11.5 | 0.05 |
| clock | 1297 | 0.08 | -15.0 | -15.0 | -31.2 | -15.5 | 0.00 |
| invalid | 1924 | 0.16 | -15.0 | -15.0 | -28.0 | -15.4 | 0.07 |
| win | 19688 | 2.40 | -6.0 | -6.0 | -16.1 | -6.5 | 0.00 |
| loss | 16553 | 2.00 | -9.0 | -9.0 | -20.2 | -9.4 | 0.05 |
| unlock | 13418 | 1.60 | -8.0 | -8.0 | -21.7 | -8.7 | 0.02 |
| cup-title | 27838 | 3.40 | -5.0 | -5.0 | -14.7 | -5.5 | 0.02 |
| **Total** | **128812** | | | | | | |

## Gain staging

Levels are baked into the files, so every manifest `gain` is 1.0 and the game mixes with its own music and effects volume settings. Hard ball contact peaks near -4 dBFS, medium contact near -6, soft contact near -11; cue strikes -5 to -13; cushions -7 to -13; pockets -6 to -10; interface sounds -15 to -19; stingers -5 to -9. Music sits at about -16 LUFS, so with music at its default level the table sounds stay on top. The runtime dips music under stingers and ducks it to 0.4 while Velvet speaks.

## Encoding choice

MP3 (libmp3lame) is used because `decodeAudioData` handles it in every target browser, including Safari on iOS and Firefox, where Ogg Vorbis and Opus support is uneven. Music is stereo at an average 72 kbps (ABR) and effects are mono at 64 kbps. The marker convention makes the loop points independent of each decoder's encoder-delay handling.

## V7 audio pass: measurements before and after

Nobody could listen in the build environment, so the V6 tracks and effects were audited by measurement (effects from a rebuild of the V6 effect code, measured with the same unwindowed method) (`scripts/audio/analyze.py`): EBU R128 loudness and true peak (ffmpeg), crest factor (95th percentile of 50 ms peak-to-RMS), share of energy in the 2-6 kHz harshness band, share above 300 Hz (what a phone speaker can reproduce), share below 80 Hz, and L/R correlation with the level lost when folded to mono.

Findings on V6: every match cue put only 10 to 18 percent of its energy above 300 Hz and 12 to 23 percent below 80 Hz, so on a phone speaker the music lost most of its body and the bass line disappeared; the top end was very dark (blanket -3 dB shelf at 8 kHz plus heavy low passes), which is where the dull, synthetic feel came from. Ball clacks put 92 percent of their energy in 2-6 kHz with modes up to 7.3 kHz and no body below 2 kHz (piercing), while cushions and pockets put only 1 to 18 percent of their energy above 300 Hz, so they were close to inaudible on small speakers. Loudness, true peak and mono compatibility were already fine.

| Cue | LUFS | True peak | Crest (dB) | 2-6 kHz % | Above 300 Hz % | Below 80 Hz % | L/R corr | Mono loss (dB) | MP3 KB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| After the Break | -16.0 → -16.0 | -2.9 → -3.6 | 9.6 → 9.9 | 0.22 → 0.54 | 29.0 → 53.7 | 13.7 → 7.6 | 0.947 → 0.890 | 0.12 → 0.25 | 833 → 835 |
| Chalk Lines | -16.0 → -16.0 | -2.0 → -1.9 | 9.2 → 10.1 | 0.05 → 0.13 | 10.1 → 28.9 | 22.5 → 13.1 | 0.981 → 0.926 | 0.05 → 0.17 | 775 → 764 |
| Side A at Sunset | -15.9 → -16.0 | -3.1 → -1.8 | 9.8 → 10.4 | 0.10 → 0.29 | 10.7 → 27.9 | 14.7 → 8.7 | 0.971 → 0.935 | 0.07 → 0.14 | 798 → 799 |
| Last Table Lit | -16.0 → -16.0 | -2.0 → -2.6 | 9.4 → 9.9 | 0.06 → 0.14 | 17.7 → 36.0 | 14.1 → 8.2 | 0.958 → 0.905 | 0.10 → 0.23 | 796 → 792 |
| Find the Angle | -16.0 → -16.0 | -3.3 → -2.1 | 9.0 → 9.6 | 0.06 → 0.18 | 11.0 → 29.3 | 16.8 → 9.5 | 0.967 → 0.907 | 0.08 → 0.22 | 705 → 691 |
| On the Hill | -16.0 → -16.0 | -4.0 → -2.8 | 9.5 → 10.4 | 0.08 → 0.18 | 10.1 → 24.4 | 11.7 → 7.2 | 0.975 → 0.937 | 0.06 → 0.14 | 856 → 859 |
| Ranked Night | new: -16.0 | new: -1.9 | new: 10.2 | new: 0.20 | new: 26.6 | new: 11.1 | new: 0.911 | new: 0.21 | new: 815 |

Energy above 300 Hz roughly doubled or better on every cue while loudness stayed at -16 LUFS, the sub band dropped, the stereo image widened a little (correlation 0.89 or higher, at most 0.25 dB lost in mono), and true peak stayed at or under -1.6 dBTP.

| Effect group | Peak (dBTP) | Crest (dB) | 2-6 kHz % | Above 300 Hz % | Bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Cue strikes | -5.4 → -5.4 | 15.3 → 13.5 | 2.9 → 1.4 | 86.4 → 79.4 | 5145 → 5145 |
| Ball contacts | -3.4 → -4.4 | 14.6 → 15.4 | 92.2 → 86.4 | 99.6 → 100.0 | 9620 → 9620 |
| Cushions and jaw | -7.7 → -7.4 | 9.5 → 11.8 | 0.8 → 0.5 | 10.4 → 43.5 | 10413 → 10413 |
| Pockets | -6.5 → -6.3 | 10.1 → 12.1 | 0.4 → 1.6 | 1.4 → 14.7 | 13087 → 13087 |
| Interface | -16.7 → -16.7 | 10.5 → 9.3 | 5.3 → 3.1 | 99.9 → 99.9 | 5815 → 5815 |
| Result accents | -5.4 → -5.5 | 9.9 → 10.0 | 1.8 → 2.0 | 62.9 → 63.7 | 84732 → 84732 |

Ball contacts keep their identity in the 2-6 kHz band but lose the 5.5 and 7.3 kHz modes and gain a body below 2 kHz; soft contact now leans on that body (about a fifth of its energy below 1 kHz) and hard contact opens the upper modes, so the two read differently rather than as one sound at two levels. Hard clacks peak 1 dB lower than V6. Cushions now put about 40 to 50 percent of their energy above 300 Hz (V6: 6 to 18) and pockets 7 to 21 percent (V6: 1 to 2), the eight-ball pocket keeping its deliberate low boom.

**Full-power break** (`scripts/audio/breaksim.py`): a firm strike plus 22 ball and cushion contacts inside 300 ms, 12 random cascades, mixed through the runtime trigger rules over Chalk Lines at the default levels (effects 0.8, music 0.55).

| | V6 rules and files | V7 rules and files |
| --- | ---: | ---: |
| Worst peak with music (dBFS) | -2.2 | -4.9 |
| Worst effects-only peak (dBFS) | -1.8 | -4.7 |
| Mean effects RMS, first 450 ms (dBFS) | -21.8 | -24.2 |

The V7 break peaks about 3 dB lower and is about 2.5 dB less dense: hard clacks are 1 dB lower and ring for less time, and each extra ball contact inside 40 ms plays quieter (gain / (1 + 0.3 per recent contact)) on top of the 4-voice ball cap. At the maximum effects level the V7 break peaks at -2.1 dBFS with no clipped runs; the V6 break reached +0.4 dBFS with music under it and clipped in 2 of 12 runs (run `python3 scripts/audio/breaksim.py v7 1.0`).

**Velvet intelligibility**: the VO files are unchanged. With the runtime gains (music bus at the default level, ducked to 0.4 while she speaks) her speech band (300-3400 Hz) sits this far above each cue: after-the-break 19 dB, chalk-lines 21 dB, find-the-angle 21 dB, last-table-lit 21 dB, on-the-hill 22 dB, ranked-night 22 dB, side-a-at-sunset 21 dB. Broadcast practice asks for at least 10 dB of dialogue-over-music; every cue clears it.

**Engine trigger tuning** (`src/audio/engine.ts`, effect functions only): pitch variation narrowed from +-3.6 to +-2.4 percent in five fixed steps; cue strike gain 0.62 + 0.38 x power (softer soft strokes) with firm strokes a touch lower in pitch; ball gain min(1, 0.38 + 0.8 x speed^0.8) with soft/medium/hard thresholds at 0.16 and 0.52, a minimum speed of 0.025, and the break thinning described above; cushion gain 0.3 + 0.6 x speed with the light sample below 0.22; jaw 0.35 + 0.45 x speed; first pot 0.9; toggle 0.8. Voice caps are unchanged (ball 4, cushion 3, others 1-2, 14 total).

**Arrangement changes**: After the Break gains brushes under the second half of the opening, soft ticks and a guitar counterline in the bridge; Chalk Lines gains a vibraphone melody over its stripped section and EP fills in the turnaround; Find the Angle gains a guitar counterline in its last section. Every cue picks up the richer voicings, rolled chords and new instrument models. Ranked Night is new.

## Provenance and license

All music and sound design is original work composed and synthesized in code for Rackside, owned by the project. It contains no samples, third-party recordings or quotations of existing compositions; chord progressions are standard jazz harmony. Source: `scripts/audio/` (synth.py instruments, score.py arrangements, sfx.py effects, dsp.py mixing and metering, build.py pipeline). Seeds are fixed in the code.

## Limits of this pass

No audible listening was possible while building these assets: every judgment above was made from meters, waveforms and spectra. A human listening pass on headphones and on a phone speaker is still required before release, in particular for the overall tone of the synthesized instruments, the balance between music and table sounds in a real match, and the feel of the swing.
