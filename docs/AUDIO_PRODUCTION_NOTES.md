# Rackside audio production notes

Everything you hear in Rackside is original: the seven music cues and all 26 effects were composed and synthesized in code for this project by `scripts/audio/build.py`. No samples, loops, presets, sound libraries, recordings or AI audio services were used. The build is deterministic (every random source has a fixed seed), so running it again reproduces the same audio.

```
python3 scripts/audio/build.py          # everything (about 3 minutes on 4 cores)
python3 scripts/audio/build.py --sfx    # effects only
python3 scripts/audio/build.py --only chalk-lines
python3 scripts/audio/analyze.py        # meter the shipped files
```

Requirements: Python 3 with numpy and scipy, and ffmpeg with libmp3lame (for EBU R128 metering and MP3 encoding). WAV masters are written to `$RACKSIDE_AUDIO_WORK` (a temp folder by default) and are not committed.

## Direction (V9 "late night")

The V7 score was busy, bright and loud for a game you play for an hour: jazz-funk grooves at up to 92 BPM, an electric piano with a driven, barking attack, a mastering chain that pushed presence (+2.5 dB at 1.1 kHz) and air (+2 dB above 6 kHz), tape drive and 1.18x widening, all mastered to -16 LUFS. On phone speakers, which are loudest between 1 and 4 kHz, that read as pungent and in your face.

V9 rewrites every cue as one calm, late-night family: warm lo-fi jazz-hop and smooth after-hours lounge. Tempos are 66 to 80 BPM with a lazy swing; parts play fewer notes with more space and longer phrases; chords are rich (maj9, min9/11, 13, sus and altered dominants) and voice-led, rolled slowly and often pushed ahead of the bar; drums sit behind the beat. Every cue keeps its V7 key, harmony and motifs, so it is still recognisably the same piece. The master is darker and quieter (-19 LUFS), with the 2-5 kHz band and the top end eased off instead of pushed.

## Instruments

Each voice is a small synthesizer in `scripts/audio/synth.py` (the V9 voices are in the "late night palette" block; the V7 voices above it are kept because the table effects are built from them):

- **Felt electric piano** (`felt_ep`): two-operator FM with a low modulation index that settles in about a quarter second, so notes are round with no bell; a faint tine kept under 1.6 kHz; a soft felt thump instead of a hammer; light symmetric saturation (no even-harmonic bark); a two-pole low pass that opens only a little with velocity (about 2 to 3.5 kHz); a breath of amp tremolo; a few cents of random detune per voice. Chords roll 9 to 22 ms, usually upward, and sit a few milliseconds behind the beat.
- **Round bass** (`round_bass`): fundamental with soft 2nd and 3rd harmonics (so the line still reads on phone speakers between 100 and 300 Hz), a gentle thumb attack and a two-pole low pass at 520 to 780 Hz. No growl band.
- **Dusty kit**: a muted pitch-dropping kick with a felt-beater knock and no click (`soft_kick`); a dampened, low-passed brushed snare (`soft_snare`) and a woody cross-stick (`rim`, modes at 510, 1180 and 1730 Hz under 2.4 kHz), both laid back 14 to 22 ms; a very quiet, short closed hat kept above 5 kHz (`soft_hat`); slow dark brush sweeps between 400 Hz and 2.8 kHz (`soft_brush`); a soft shaker and congas for the bossa-tinged cue.
- **Vibraphone** (`vibes_soft`): yarn mallets: the 4x bar partial lowered, the 10x partial removed, a slower 3.4 Hz motor, low-passed at 3.2 kHz.
- **Guitar** (`guitar_soft`): thumb-picked clean jazz guitar, Karplus-Strong with a dark initial burst, low-passed at 2.4 kHz with a small body resonance.
- **Warm pad** (`warm_pad`): two detuned band-limited saws (harmonics under 2.2 kHz), slow attack and release, low-passed at 1.4 kHz, used only in the open sections.
- **Tape air** (`tape_air`): a faint stereo bed of hiss and room tone, pink-ish between 150 Hz and 6 kHz, 33 dB under each cue, shaped in the frequency domain so it is exactly periodic over the loop. No crackle or pops (they read as distortion on phone speakers).
- **Room**: a synthetic stereo room impulse (early reflections plus a darkening noise tail, RT60 about 1.55 s, 20 ms pre-delay, low-passed at 2.8 kHz) applied by circular FFT convolution. Leads and pads get more of it than bass and kick.

Timing is swung (the off-beat eighth lands at 54 to 62 percent of the beat depending on the cue) and humanized with seeded timing and velocity variation; keys and bass sit 6 to 8 ms behind the grid and the backbeat 14 to 22 ms behind it, which is what makes the grooves feel relaxed rather than pushed.

## Mastering chain

Per cue, all circular (see the loop contract): room reverb return at 0.5, 38 Hz high pass, low shelf at 120 Hz (-3.5 dB on table cues, -2.5 dB on the menu theme), -1 dB at 300 Hz to de-mud, a -3 dB (table) or -2 dB (menu) dip at 3.2 kHz (Q 1) to clear the presence band for ball clacks and phone speakers, a -3 dB high shelf at 6.5 kHz and a gentle 12 kHz low pass, light tape saturation (22 percent blend, drive 1.2), mid/side width 1.06x above 160 Hz with the low end mono, a gentle RMS compressor (1.5:1 above -25 dBFS, 50 ms attack, 400 ms release), then loudness targeting to -19 LUFS and a 4x-oversampled true-peak limiter at -2.7 dBTP. Compared with V7 there is no presence or air boost, about half the saturation, a narrower image, a lower compressor ratio and 3 dB less loudness. The softer arrangements have low crest factors, so the limiter does not engage on any cue.

## Loop file contract

Each music file is: a marker impulse (sample value 0.5 on both channels) at index 0, then exactly 0.25 s of silence, then the loop body, then the first 0.75 s of the body again as post-roll. MP3 encoders add a few hundred to a couple of thousand samples of delay that differs between decoders, so the runtime does not trust absolute times: it finds the marker in the first 0.2 s of the decoded buffer and sets

```
loopStart = markerTime + 0.25
loopEnd   = loopStart + loopSeconds   (loopSeconds from manifest.json)
```

The body is rendered circularly: notes and reverb tails that run past the end are wrapped onto the start (chords pushed ahead of bar 1 are written at the end of the loop), and every filter, compressor and limiter runs over the last 3 s of the body followed by the body, so the sample at loopEnd flows straight into the sample at loopStart. The body is rotated so it begins 20 to 150 ms before the downbeat of bar 1, at the quietest point in that window, so the loop seam sits in a gap rather than on an attack (the exact offset per cue is listed in the seam table). The post-roll means a decoder that reads slightly past loopEnd still hears the correct audio.

## Cues

### After the Break (`after-the-break`)

Menus: Play, Career, Club, Settings (main theme). F major, 72 BPM (V7: 82), 4/4, 28 bars, loop 93.33 s. Motif: stated bars 1-2 and 5-6 on keys, again on vibes in B, and in the coda.

| Section | Bars | What happens |
| --- | --- | --- |
| A | 1-8 | felt electric piano alone states the motif; the bass floats in at bar 3, soft brushes from bar 5 |
| B | 9-16 | head-nod groove: dusty kit with a rim backbeat behind the beat, lazy bass, motif on vibes, keys and guitar answer |
| C | 17-24 | bridge in Bb: brushes, warm pads, the vibraphone sings the alternate phrase, guitar replies |
| Coda | 25-28 | the motif once more on keys over a lighter kit, turning back to bar 1 |

### Chalk Lines (`chalk-lines`)

Standard racks: Neighborhood, Rooftop, Harbor, Championship, Corner Diner. Bb major, 70 BPM (V7: 78), 4/4, 24 bars, loop 82.29 s. Motif: none (leaves space for the table).

| Section | Bars | What happens |
| --- | --- | --- |
| A | 1-8 | lazy jazz-hop: chords pushed ahead of the bar, dusty kit with the snare behind the beat, long bass |
| B | 9-16 | the groove opens: yarn-mallet vibes float long notes, small keys fills |
| C | 17-24 | stripped: pads and floating keys, brushes then a half-time rim, guitar line into the top |

### Side A at Sunset (`side-a-at-sunset`)

Racks: Night Market, Skyline Arcade, Rainline Station, Glasshouse, Vinyl Room, Ember Theater. A minor, 76 BPM (V7: 86), 4/4, 28 bars, loop 88.42 s. Motif: guitar quote in section C.

| Section | Bars | What happens |
| --- | --- | --- |
| A | 1-8 | soft bossa-tinged groove: rim clave, low shaker, thumb-picked guitar shells, floating keys |
| B | 9-16 | a sparse keys topline over the groove, soft congas join |
| C | 17-24 | open section: pads and congas; clean guitar quotes the title motif |
| D | 25-28 | the groove returns lightly, vibes hold the last phrase |

### Last Table Lit (`last-table-lit`)

Racks: Meridian Hall, Crown Room, Aurora Club. E minor, 68 BPM (V7: 76), 4/4, 24 bars, loop 84.71 s. Motif: none (tension and space).

| Section | Bars | What happens |
| --- | --- | --- |
| A | 1-8 | long felt chords over a warm pad, one held bass note a bar, vibes answer in the gaps |
| B | 9-16 | new harmony; half-time rim and soft kick, keys off the beat, a guitar sigh |
| A' | 17-24 | quieter: keys, pad and vibes; the bass and brushes return halfway |

### Find the Angle (`find-the-angle`)

Academy, Practice and Club Nights. G major, 66 BPM (V7: 74), 4/4, 24 bars, loop 87.27 s. Motif: none (least busy track).

| Section | Bars | What happens |
| --- | --- | --- |
| A | 1-8 | soft pads and felt chords, small keys melodies, floating bass, faint brushes |
| B | 9-16 | vibraphone melody over new harmony, keys off the beat |
| C | 17-24 | pads and long bass notes, guitar counterline, keys echo; brushes for the last 4 bars |

### On the Hill (`on-the-hill`)

Cups in every venue. D minor, 80 BPM (V7: 92), 4/4, 32 bars, loop 96.00 s. Motif: restrained in B, full in D.

| Section | Bars | What happens |
| --- | --- | --- |
| A | 1-8 | head-nod groove: dusty kit, lazy bass, chords pushed ahead of the bar |
| B | 9-16 | restrained return of the title motif on vibes (in D minor) |
| C | 17-24 | thumb-picked guitar broken chords over new harmony, rim backbeat |
| D | 25-32 | motif on keys with soft vibes an octave above; the kit drops out in the last bar |

### Ranked Night (`ranked-night`)

Ranked Rivals. C minor, 78 BPM (V7: 92), 4/4, 28 bars, loop 86.15 s. Motif: minor-key restatement (G Eb F Ab G) in B and D.

| Section | Bars | What happens |
| --- | --- | --- |
| Intro | 1-4 | slow heartbeat kick and a held bass under dark pushed chords and a pad |
| B | 5-12 | match on: dusty kit, lazy bass, the title motif in C minor on vibes |
| C | 13-20 | half-time in Ab and Eb: guitar broken chords climb, pads breathe |
| D | 21-28 | motif on keys with vibes an octave up; turnaround on Dm7b5 to G7alt |

The title motif (C5 A4 Bb4 D5 C5 in F: a falling third, a step back up, a lift and a settle) is stated on felt keys in After the Break and sung again on vibes and in its coda, returns restrained on vibes and then in full on keys in On the Hill (in D minor), is quoted by clean guitar in the open section of Side A at Sunset, and returns in C minor (G Eb F Ab G) in Ranked Night. The win and cup-title stingers use it too, on the same felt piano and vibes, so a win sounds like the menu theme coming home.

## Loudness, peaks and sizes

Targets: integrated loudness about -19 LUFS (V7: -16), true peak at or below -2 dBTP (V7: -1). Loudness is measured by ffmpeg `ebur128` on the decoded MP3 loop body played twice (so the gate sees the loop as it repeats in game). The limiter ceiling is -2.7 dBTP (4x oversampled) to leave room for MP3 overshoot.

| Cue | Loop (s) | MP3 (KB) | LUFS (decoded) | True peak (decoded) | LUFS (master) | Max limiting (dB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| After the Break | 93.33 | 854 | -19.0 | -6.1 | -18.6 | 0.0 |
| Chalk Lines | 82.29 | 757 | -19.0 | -5.3 | -18.5 | 0.0 |
| Side A at Sunset | 88.42 | 805 | -19.0 | -5.5 | -18.6 | 0.0 |
| Last Table Lit | 84.71 | 772 | -19.0 | -5.8 | -18.5 | 0.0 |
| Find the Angle | 87.27 | 798 | -19.0 | -4.9 | -18.6 | 0.0 |
| On the Hill | 96.00 | 884 | -19.0 | -5.0 | -18.5 | 0.0 |
| Ranked Night | 86.15 | 794 | -19.0 | -5.5 | -18.6 | 0.0 |
| **Total** | 618.2 | **5664** | | | | |

## V9 pass: measurements before and after

Measured on the decoded MP3 files with `scripts/audio/analyze.py` (whole file: marker, loop and post-roll). Presence/body is the energy in the 2-5 kHz band relative to the 200-800 Hz band, in dB: lower means less edge against the same warmth. Crest is the 95th percentile of 50 ms peak-to-RMS. V8 shipped the V7 mixes.

| Cue | BPM | LUFS | True peak (dBTP) | Presence/body (dB) | 2-6 kHz % | Above 300 Hz % | Below 80 Hz % | Crest (dB) | L/R corr | MP3 KB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| After the Break | 82 → 72 | -16.0 → -19.0 | -3.6 → -6.1 | -19.8 → -29.5 | 0.54 → 0.06 | 53.7 → 39.6 | 7.6 → 11.8 | 9.9 → 10.0 | 0.890 → 0.896 | 835 → 854 |
| Chalk Lines | 78 → 70 | -16.0 → -19.0 | -1.9 → -5.3 | -25.5 → -30.7 | 0.13 → 0.04 | 28.9 → 32.9 | 13.1 → 14.2 | 10.1 → 10.0 | 0.926 → 0.924 | 764 → 757 |
| Side A at Sunset | 86 → 76 | -16.0 → -19.0 | -1.8 → -5.5 | -21.5 → -27.2 | 0.29 → 0.08 | 27.9 → 18.5 | 8.7 → 9.5 | 10.4 → 10.1 | 0.935 → 0.928 | 799 → 805 |
| Last Table Lit | 76 → 68 | -16.0 → -19.0 | -2.6 → -5.8 | -25.7 → -31.5 | 0.14 → 0.04 | 36.0 → 35.4 | 8.2 → 6.7 | 9.9 → 10.0 | 0.905 → 0.906 | 792 → 772 |
| Find the Angle | 74 → 66 | -16.0 → -19.0 | -2.1 → -4.9 | -24.2 → -29.5 | 0.18 → 0.05 | 29.3 → 23.9 | 9.5 → 11.4 | 9.6 → 10.0 | 0.907 → 0.917 | 691 → 798 |
| On the Hill | 92 → 80 | -16.0 → -19.0 | -2.8 → -5.0 | -23.0 → -29.0 | 0.18 → 0.06 | 24.4 → 26.4 | 7.2 → 8.7 | 10.4 → 10.0 | 0.937 → 0.901 | 859 → 884 |
| Ranked Night | 92 → 78 | -16.0 → -19.0 | -1.9 → -5.5 | -23.1 → -29.7 | 0.20 → 0.05 | 26.6 → 25.7 | 11.1 → 12.7 | 10.2 → 10.0 | 0.911 → 0.938 | 815 → 794 |
| **Total** | | | | | | | | | | **5555 → 5664** (+2%) |

Every cue is 3.0 dB quieter, peaks 2.2 to 3.7 dB further below full scale, and has 5.2 to 9.7 dB less presence-band energy against the same body. Between 18 and 40 percent of the energy stays above 300 Hz (what a phone speaker can reproduce; V7: 24 to 54), so the music still reads on small speakers, just warmer and further back: the round bass carries its line in the 2nd and 3rd harmonics rather than a growl band. Crest factors are about the same (the dynamics come from the arrangements, not from limiting). The width stage is gentler (1.06x, V7 1.18x); most of the remaining width is the room and the panned keys, with L/R correlation 0.90 to 0.94 and a mono low end.

## Seam check

Each MP3 is decoded again with ffmpeg and the marker is located. The post-roll is cross-correlated with the start of the body at lags of -4 to +4 samples; the best lag must be 0, which proves loopStart and loopEnd land on the same musical sample.

MP3 cannot code a jump from digital silence into music perfectly, so the first few hundred decoded samples after the 0.25 s gap differ slightly from the same audio coded mid-stream in the post-roll (seam error below). The post-roll exists to fix this: **after decoding, the runtime copies the first 1024 post-roll samples (from loopEnd) over the first 1024 body samples (at loopStart)**, per channel, e.g. `data.copyWithin(loopStart, loopEnd, loopEnd + 1024)` on each channel with indices in samples. Both copies are the same music, so this changes nothing audible except removing the codec edge. After the patch the wrap step equals an ordinary sample-to-sample step and the join inside the patched region is as smooth as the surrounding audio. Pass means lag 0, correlation above 0.99, and both patched steps no larger than twice the median step or than the ordinary steps in the 256 samples around them. If a seam point fails, the build tries the next-quietest of up to six candidate points.

| Cue | Seam before bar 1 (ms) | Marker | Lag | Correlation | Median step | Raw wrap step | Seam error (unpatched) | Patched wrap step | Patched join step | Result |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| After the Break | 136 | 0 | 0 | 0.9973 | 0.0038 | 0.0137 | 0.0143 | 0.0012 | 0.0039 | pass |
| Chalk Lines | 79 | 0 | 0 | 0.9991 | 0.0031 | 0.0081 | 0.0075 | 0.0017 | 0.0054 | pass |
| Side A at Sunset | 31 | 0 | 0 | 0.9987 | 0.0029 | 0.0426 | 0.0409 | 0.0035 | 0.0024 | pass |
| Last Table Lit | 144 | 0 | 0 | 0.9982 | 0.0032 | 0.0038 | 0.0047 | 0.0026 | 0.0027 | pass |
| Find the Angle | 136 | 0 | 0 | 0.9983 | 0.0032 | 0.0088 | 0.0028 | 0.0060 | 0.0013 | pass |
| On the Hill | 61 | 0 | 0 | 0.9991 | 0.0031 | 0.0197 | 0.0207 | 0.0011 | 0.0029 | pass |
| Ranked Night | 111 | 0 | 0 | 0.9991 | 0.0029 | 0.0072 | 0.0102 | 0.0030 | 0.0091 | pass |

## Spectral balance

Octave-band energy of each master body, in dB relative to its total energy. Above 500 Hz the balance now falls steadily (about 26 to 33 dB from the 500 Hz to the 4 kHz octave; V7 fell 21 to 30 dB from a 1.1 kHz presence peak), the 2 and 4 kHz octaves sit 3 to 8 dB below V7, and the 8 kHz octave is mostly hat and tape air. The table cues carry the deeper 3.2 kHz dip so ball, cushion and pocket sounds sit in a clear band.

| Cue | 63 | 125 | 250 | 500 | 1k | 2k | 4k | 8k | 16k | 1-5 kHz |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| After the Break | -8.2 | -6.2 | -5.5 | -5.2 | -16.7 | -26.6 | -39.1 | -44.9 | -57.3 | -18.9 |
| Chalk Lines | -6.4 | -5.9 | -5.3 | -7.0 | -18.8 | -30.6 | -39.5 | -41.6 | -53.4 | -24.4 |
| Side A at Sunset | -7.8 | -4.4 | -4.5 | -10.2 | -17.9 | -24.4 | -38.0 | -47.2 | -72.5 | -19.2 |
| Last Table Lit | -9.3 | -5.2 | -5.2 | -6.1 | -15.5 | -29.6 | -40.4 | -46.6 | -59.7 | -25.7 |
| Find the Angle | -7.7 | -5.1 | -4.7 | -7.8 | -16.6 | -28.4 | -39.7 | -50.5 | -73.2 | -20.0 |
| On the Hill | -9.7 | -4.0 | -4.9 | -8.3 | -16.7 | -28.6 | -38.2 | -40.7 | -52.2 | -21.0 |
| Ranked Night | -7.6 | -4.8 | -4.6 | -9.0 | -16.4 | -28.7 | -38.9 | -41.7 | -53.5 | -20.4 |

## Effects

Mono, 44.1 kHz, 64 kbps MP3. Every effect starts on its first sample. Table sounds are modal resonator banks (ball clacks: a click smeared over about 0.3 ms into modes near 2.25, 3.4, 4.6 and 6.1 kHz, with the upper two only opening on hard contact and a 900 Hz knock and 0.7-1.8 kHz body carrying soft contact; cue tip: a woody tock with a chalk scuff, darker and lighter on soft strokes, with more low body and a cracking upper mode on firm ones; cushions: a pitch-dropping padded thump with a rubber thock and rail knock at 480, 820 and 1300 Hz; pockets: lip tap, a 300-1100 Hz leather thup, a low thud and a short ball rattle). Interface sounds are short FM blips kept 13 to 16 dB below the hard clack.

V9: the table and interface sounds are unchanged. The four musical stingers (win, loss, unlock, cup-title) were the harsh ones next to the new score (bright, driven V7 electric piano and hard-mallet vibes), so they are rebuilt on the felt piano, yarn-mallet vibes, round bass and soft brush/kick, same notes and IDs, and peak 1 to 1.5 dB lower (win -7.5, loss -10, unlock -9, cup-title -6.5 dBFS).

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
| win | 19688 | 2.40 | -7.5 | -7.5 | -19.2 | -8.0 | 0.07 |
| loss | 16553 | 2.00 | -10.0 | -10.0 | -21.1 | -10.4 | 0.07 |
| unlock | 13418 | 1.60 | -9.0 | -9.0 | -23.2 | -9.4 | 0.05 |
| cup-title | 27838 | 3.40 | -6.5 | -6.5 | -17.4 | -7.0 | 0.00 |
| **Total** | **128812** | | | | | | |

## Gain staging and runtime

Levels are baked into the files, so every manifest `gain` is 1.0 and the game mixes with its own music and effects volume settings (unchanged: music bus = slider^1.6 x 0.8, effects bus = slider^1.4; default sliders music 0.55, effects 0.8). Hard ball contact peaks near -4 dBFS, medium contact near -6, soft contact near -11; cue strikes -5 to -13; cushions -7 to -13; pockets -6 to -10; interface sounds -15 to -19; stingers -6.5 to -10. Music now sits at about -19 LUFS in the file, so at the default level it plays about 3 dB further under the table sounds than in V7 with no change to anyone's saved volume settings; raising the music slider still reaches the old balance. The runtime dips music under stingers and ducks it to 0.4 while Velvet speaks.

V9 runtime change (`src/audio/engine.ts`): screen-to-screen music changes are slow, overlapping crossfades: the outgoing cue fades over 2.2 s (1.2 s when going to silence, V7: 0.9 / 0.6 s) while the incoming cue fades in over 2.6 s (V7: 1.4 s).

## Encoding choice

MP3 (libmp3lame) is used because `decodeAudioData` handles it in every target browser, including Safari on iOS and Firefox, where Ogg Vorbis and Opus support is uneven. Music is stereo at an average 72 kbps (ABR) and effects are mono at 64 kbps. The marker convention makes the loop points independent of each decoder's encoder-delay handling.

## Table and voice checks

**Full-power break** (`scripts/audio/breaksim.py`): a firm strike plus 22 ball and cushion contacts inside 300 ms, 12 random cascades, mixed through the runtime trigger rules over Chalk Lines at the default levels (effects 0.8, music 0.55).

| | V6 rules and files | Current |
| --- | ---: | ---: |
| Worst peak with music (dBFS) | -2.2 | -4.6 |
| Worst effects-only peak (dBFS) | -1.8 | -4.7 |
| Mean effects RMS, first 450 ms (dBFS) | -21.8 | -24.2 |

**Velvet intelligibility**: the VO files are unchanged. With the runtime gains (music bus at the default level, ducked to 0.4 while she speaks) her speech band (300-3400 Hz) sits this far above each cue: after-the-break 23 dB, chalk-lines 24 dB, find-the-angle 25 dB, last-table-lit 24 dB, on-the-hill 25 dB, ranked-night 25 dB, side-a-at-sunset 26 dB. Broadcast practice asks for at least 10 dB of dialogue-over-music; every cue clears it.

**History.** The V7 pass (measured against V6) made the score readable on phone speakers (energy above 300 Hz roughly doubled), tamed piercing ball clacks (modes above 5 kHz removed, a body below 2 kHz added), gave cushions and pockets audible mid-range, and thinned full-power breaks by about 3 dB through the engine trigger rules (pitch steps of 1.2 percent, ball gain min(1, 0.38 + 0.8 x speed^0.8) with soft/medium/hard thresholds at 0.16 and 0.52, each extra ball contact inside 40 ms playing quieter by 1 / (1 + 0.3 per recent contact), a 4-voice ball cap and 14 voices total). Those effect files and trigger rules are unchanged in V9.

## Provenance and license

All music and sound design is original work composed and synthesized in code for Rackside, owned by the project. It contains no samples, third-party recordings or quotations of existing compositions; chord progressions are standard jazz harmony. Source: `scripts/audio/` (synth.py instruments, score.py arrangements, sfx.py effects, dsp.py mixing and metering, build.py pipeline, analyze.py and breaksim.py measurement). Seeds are fixed in the code.

## Limits of this pass

No audible listening was possible while building these assets: every judgment above was made from meters, waveforms and spectra. A human listening pass on headphones and on a phone speaker is still required before release, in particular for the tone of the felt piano and the dusty kit, how present the tape air is on headphones, the balance between music and table sounds in a real match, and the feel of the laid-back timing.
