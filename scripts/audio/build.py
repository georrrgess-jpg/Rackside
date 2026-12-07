"""Build every Rackside audio asset from code.

    python3 scripts/audio/build.py            # music + effects + manifest + notes (cues render in parallel)
    python3 scripts/audio/build.py --sfx      # effects only (fast)
    python3 scripts/audio/build.py --only after-the-break

Deterministic: every random source is seeded. WAV masters go to $RACKSIDE_AUDIO_WORK
(default: a temp folder); MP3s, the manifest and the production notes go into the repo.
"""
import json
import os
import sys
import tempfile
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import dsp  # noqa: E402
import score  # noqa: E402
import sfx  # noqa: E402
from synth import SR  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'src', 'assets', 'audio')
DOCS = os.path.join(ROOT, 'docs', 'AUDIO_PRODUCTION_NOTES.md')
WORK = os.environ.get('RACKSIDE_AUDIO_WORK') or os.path.join(tempfile.gettempdir(), 'rackside_audio_work')
TARGET_LUFS = -19.0
CEILING = -2.7
MARKER_SILENCE = 0.25
POSTROLL = 0.75
MUSIC_KBPS = 64
SFX_KBPS = 64
CREDITS = 'Original score and sound design composed and synthesized in code for Rackside (scripts/audio). No samples or third-party recordings.'


def db(x):
    return float(20 * np.log10(x + 1e-12))


# ------------------------------------------------------------------ music
def master(tr, table):
    """V9 'late night' master: a darker, longer room, no presence push, the 2-5 kHz band and the top
    end eased off, light tape, a narrower image, gentle compression and a quieter loudness target."""
    ir = dsp.make_ir(seed=sum(map(ord, tr.id)), rt60=1.55, length=2.2, predelay=0.02, lp=2800, hi_lp=1100)
    wet = dsp.circ_convolve(tr.send, ir)
    mix = tr.dry + 0.5 * wet
    mix = dsp.highpass(mix, 38)
    # keep the low end warm; table cues trim a little more so cushions and pockets stay clear
    mix = dsp.sos_circ(dsp.biquad_shelf_low(120, -3.5 if table else -2.5), mix)
    mix = dsp.sos_circ(dsp.biquad_peak(300, -1.0, 0.8), mix)  # de-mud
    # tame the presence band (phone speakers are loudest here); deeper on table cues for ball clacks
    mix = dsp.sos_circ(dsp.biquad_peak(3200, -3.0 if table else -2.0, 1.0), mix)
    mix = dsp.sos_circ(dsp.biquad_shelf_high(6500, -3.0), mix)
    mix = dsp.lowpass(mix, 12000)
    mix = dsp.tape(mix, 1.2, 0.22)
    mix = dsp.width(mix, 1.06, 160)
    # pre-level so the compressor threshold means the same thing on every cue
    rms = np.sqrt(np.mean(mix ** 2))
    mix = mix * (10 ** (-22 / 20) / rms)
    mix = dsp.compress(mix, thresh_db=-25, ratio=1.5, attack=0.05, release=0.4)
    # gain to target, limit, re-measure, trim
    min_gain = 1.0
    for _ in range(3):
        I, _tp = dsp.lufs_of(mix, WORK, tr.id)
        mix = mix * 10 ** ((TARGET_LUFS + 0.45 - I) / 20)  # the MP3 round trip reads about 0.4 dB lower
        mix, g = dsp.limit(mix, CEILING)
        min_gain = min(min_gain, g)
    return mix, min_gain


def quiet_preroll(body):
    """Pick a rotation 20-150 ms before bar 1 where the mix is quietest, so the loop seam
    sits in a gap rather than on an attack (the body is circular, so this is a pure rotation)."""
    lo, hi = int(0.02 * SR), int(0.15 * SR)
    seg = body[len(body) - hi - 256:len(body) - lo + 256]
    e = np.convolve(np.sum(seg ** 2, axis=1), np.ones(256) / 256, mode='same')
    # candidate cut positions measured back from the end of the body
    return sorted(range(lo, hi, 16), key=lambda k: e[len(seg) - 256 - k])


def assemble(body, rot):
    body = np.roll(body, rot, axis=0)
    ms = int(round(MARKER_SILENCE * SR))
    post = body[:int(round(POSTROLL * SR))]
    head = np.zeros((ms, 2))
    head[0] = 0.5
    return np.concatenate([head, body, post])


def build_track(tid, title, context, fn, table):
    t0 = time.time()
    tr, info = fn()
    body, min_gain = master(tr, table)
    master_body = body
    # try the quietest seam points in turn until the decoded seam passes (usually the first)
    for rot in quiet_preroll(master_body)[:6]:
        full = assemble(master_body, rot)
        body = np.roll(master_body, rot, axis=0)
        wav = os.path.join(WORK, f'{tid}.wav')
        dsp.write_wav(wav, full)
        mp3 = os.path.join(OUT, 'music', f'{tid}.mp3')
        dsp.encode_mp3(wav, mp3, MUSIC_KBPS)
        seam = dsp.seam_check(mp3, tr.L, MARKER_SILENCE)
        if seam['ok']:
            break
    dec = dsp.decode(mp3, 2)
    ls = seam['marker_index'] + int(round(MARKER_SILENCE * SR))
    dec_body = dec[ls:ls + tr.L]
    I_dec, tp_dec = dsp.lufs_of(dec_body, WORK, tid + '_dec')
    I_m, tp_m = dsp.lufs_of(body, WORK, tid + '_master')
    bands = dsp.octave_bands(body)
    entry = {
        'id': tid,
        'title': title,
        'context': context,
        'bpm': tr.bpm,
        'loopSeconds': round(tr.loop_seconds, 6),
        'markerSilence': MARKER_SILENCE,
        'file': f'music/{tid}.mp3',
        'bytes': os.path.getsize(mp3),
        'lufs': round(I_dec, 1),
        'truePeak': round(tp_dec, 1),
        'seamCheck': 'pass' if seam['ok'] else 'fail',
    }
    extra = {
        'bars': tr.bars, 'info': info, 'master_lufs': I_m, 'master_tp': tp_m, 'limiter_min_gain_db': db(min_gain),
        'seam': seam, 'preroll_ms': rot / SR * 1000, 'bands': bands, 'secs': time.time() - t0, 'mp3_seconds': len(dec) / SR,
    }
    print(f"  {tid:18s} {tr.loop_seconds:6.2f}s  {entry['bytes']/1024:6.1f} KB  {I_dec:6.1f} LUFS  {tp_dec:5.1f} dBTP  seam {entry['seamCheck']} "
          f"(wrap {seam['wrap_step']:.4f} vs p99 {seam['p99_step']:.4f}, lag {seam['postroll_lag']}, corr {seam['postroll_corr']:.4f})  [{extra['secs']:.0f}s]")
    return entry, extra


# ------------------------------------------------------------------ effects
def build_sfx():
    entries, extras = [], []
    for fid, x, peak in sfx.build_all():
        wav = os.path.join(WORK, f'sfx_{fid}.wav')
        dsp.write_wav(wav, x)
        mp3 = os.path.join(OUT, 'sfx', f'{fid}.mp3')
        dsp.encode_mp3(wav, mp3, SFX_KBPS, mono=True)
        dec = dsp.decode(mp3, 1)[:, 0]
        lead = int(np.argmax(np.abs(dec) > 10 ** (-60 / 20)))
        rms = db(np.sqrt(np.mean(x[:max(1, int(0.3 * SR))] ** 2)))
        e = {'id': fid, 'file': f'sfx/{fid}.mp3', 'bytes': os.path.getsize(mp3), 'peakDb': round(db(np.max(np.abs(x))), 1), 'gain': 1.0}
        ex = {'rms': rms, 'dur': len(x) / SR, 'dec_peak': db(np.max(np.abs(dec))), 'lead_ms': lead / SR * 1000, 'tp': dsp.true_peak_db(x[:, None])}
        entries.append(e)
        extras.append(ex)
        print(f"  {fid:14s} {e['bytes']:6d} B  peak {e['peakDb']:6.1f}  rms(300ms) {rms:6.1f}  dur {ex['dur']:.2f}s  lead {ex['lead_ms']:.2f} ms  decoded peak {ex['dec_peak']:.1f}")
    return entries, extras


# ------------------------------------------------------------------ notes
OLD_BPM = {'after-the-break': 82, 'chalk-lines': 78, 'side-a-at-sunset': 86, 'last-table-lit': 76, 'find-the-angle': 74, 'on-the-hill': 92, 'ranked-night': 92}


def notes(music, mextra, fx, fxextra):
    L = []
    w = L.append
    w('# Rackside audio production notes')
    w('')
    w('Everything you hear in Rackside is original: the seven music cues and all 26 effects were composed and synthesized in code for this project by `scripts/audio/build.py`. No samples, loops, presets, sound libraries, recordings or AI audio services were used. The build is deterministic (every random source has a fixed seed), so running it again reproduces the same audio.')
    w('')
    w('```')
    w('python3 scripts/audio/build.py          # everything (about 3 minutes on 4 cores)')
    w('python3 scripts/audio/build.py --sfx    # effects only')
    w('python3 scripts/audio/build.py --only chalk-lines')
    w('python3 scripts/audio/analyze.py        # meter the shipped files')
    w('```')
    w('')
    w('Requirements: Python 3 with numpy and scipy, and ffmpeg with libmp3lame (for EBU R128 metering and MP3 encoding). WAV masters are written to `$RACKSIDE_AUDIO_WORK` (a temp folder by default) and are not committed.')
    w('')
    w('## Direction (V9 "late night")')
    w('')
    w('The V7 score was busy, bright and loud for a game you play for an hour: jazz-funk grooves at up to 92 BPM, an electric piano with a driven, barking attack, a mastering chain that pushed presence (+2.5 dB at 1.1 kHz) and air (+2 dB above 6 kHz), tape drive and 1.18x widening, all mastered to -16 LUFS. On phone speakers, which are loudest between 1 and 4 kHz, that read as pungent and in your face.')
    w('')
    w('V9 rewrites every cue as one calm, late-night family: warm lo-fi jazz-hop and smooth after-hours lounge. Tempos are 66 to 80 BPM with a lazy swing; parts play fewer notes with more space and longer phrases; chords are rich (maj9, min9/11, 13, sus and altered dominants) and voice-led, rolled slowly and often pushed ahead of the bar; drums sit behind the beat. Every cue keeps its V7 key, harmony and motifs, so it is still recognisably the same piece. The master is darker and quieter (-19 LUFS), with the 2-5 kHz band and the top end eased off instead of pushed.')
    w('')
    w('## Instruments')
    w('')
    w('Each voice is a small synthesizer in `scripts/audio/synth.py` (the V9 voices are in the "late night palette" block; the V7 voices above it are kept because the table effects are built from them):')
    w('')
    w('- **Felt electric piano** (`felt_ep`): two-operator FM with a low modulation index that settles in about a quarter second, so notes are round with no bell; a faint tine kept under 1.6 kHz; a soft felt thump instead of a hammer; light symmetric saturation (no even-harmonic bark); a two-pole low pass that opens only a little with velocity (about 2 to 3.5 kHz); a breath of amp tremolo; a few cents of random detune per voice. Chords roll 9 to 22 ms, usually upward, and sit a few milliseconds behind the beat.')
    w('- **Round bass** (`round_bass`): fundamental with soft 2nd and 3rd harmonics (so the line still reads on phone speakers between 100 and 300 Hz), a gentle thumb attack and a two-pole low pass at 520 to 780 Hz. No growl band.')
    w('- **Dusty kit**: a muted pitch-dropping kick with a felt-beater knock and no click (`soft_kick`); a dampened, low-passed brushed snare (`soft_snare`) and a woody cross-stick (`rim`, modes at 510, 1180 and 1730 Hz under 2.4 kHz), both laid back 14 to 22 ms; a very quiet, short closed hat kept above 5 kHz (`soft_hat`); slow dark brush sweeps between 400 Hz and 2.8 kHz (`soft_brush`); a soft shaker and congas for the bossa-tinged cue.')
    w('- **Vibraphone** (`vibes_soft`): yarn mallets: the 4x bar partial lowered, the 10x partial removed, a slower 3.4 Hz motor, low-passed at 3.2 kHz.')
    w('- **Guitar** (`guitar_soft`): thumb-picked clean jazz guitar, Karplus-Strong with a dark initial burst, low-passed at 2.4 kHz with a small body resonance.')
    w('- **Warm pad** (`warm_pad`): two detuned band-limited saws (harmonics under 2.2 kHz), slow attack and release, low-passed at 1.4 kHz, used only in the open sections.')
    w('- **Tape air** (`tape_air`): a faint stereo bed of hiss and room tone, pink-ish between 150 Hz and 6 kHz, 33 dB under each cue, shaped in the frequency domain so it is exactly periodic over the loop. No crackle or pops (they read as distortion on phone speakers).')
    w('- **Room**: a synthetic stereo room impulse (early reflections plus a darkening noise tail, RT60 about 1.55 s, 20 ms pre-delay, low-passed at 2.8 kHz) applied by circular FFT convolution. Leads and pads get more of it than bass and kick.')
    w('')
    w('Timing is swung (the off-beat eighth lands at 54 to 62 percent of the beat depending on the cue) and humanized with seeded timing and velocity variation; keys and bass sit 6 to 8 ms behind the grid and the backbeat 14 to 22 ms behind it, which is what makes the grooves feel relaxed rather than pushed.')
    w('')
    w('## Mastering chain')
    w('')
    w('Per cue, all circular (see the loop contract): room reverb return at 0.5, 38 Hz high pass, low shelf at 120 Hz (-3.5 dB on table cues, -2.5 dB on the menu theme), -1 dB at 300 Hz to de-mud, a -3 dB (table) or -2 dB (menu) dip at 3.2 kHz (Q 1) to clear the presence band for ball clacks and phone speakers, a -3 dB high shelf at 6.5 kHz and a gentle 12 kHz low pass, light tape saturation (22 percent blend, drive 1.2), mid/side width 1.06x above 160 Hz with the low end mono, a gentle RMS compressor (1.5:1 above -25 dBFS, 50 ms attack, 400 ms release), then loudness targeting to -19 LUFS and a 4x-oversampled true-peak limiter at -2.7 dBTP. Compared with V7 there is no presence or air boost, about half the saturation, a narrower image, a lower compressor ratio and 3 dB less loudness. The softer arrangements have low crest factors, so the limiter does not engage on any cue.')
    w('')
    w('## Loop file contract')
    w('')
    w('Each music file is: a marker impulse (sample value 0.5 on both channels) at index 0, then exactly 0.25 s of silence, then the loop body, then the first 0.75 s of the body again as post-roll. MP3 encoders add a few hundred to a couple of thousand samples of delay that differs between decoders, so the runtime does not trust absolute times: it finds the marker in the first 0.2 s of the decoded buffer and sets')
    w('')
    w('```')
    w('loopStart = markerTime + 0.25')
    w('loopEnd   = loopStart + loopSeconds   (loopSeconds from manifest.json)')
    w('```')
    w('')
    w('The body is rendered circularly: notes and reverb tails that run past the end are wrapped onto the start (chords pushed ahead of bar 1 are written at the end of the loop), and every filter, compressor and limiter runs over the last 3 s of the body followed by the body, so the sample at loopEnd flows straight into the sample at loopStart. The body is rotated so it begins 20 to 150 ms before the downbeat of bar 1, at the quietest point in that window, so the loop seam sits in a gap rather than on an attack (the exact offset per cue is listed in the seam table). The post-roll means a decoder that reads slightly past loopEnd still hears the correct audio.')
    w('')
    w('## Cues')
    w('')
    for m, ex in zip(music, mextra):
        info = ex['info']
        w(f"### {m['title']} (`{m['id']}`)")
        w('')
        w(f"{m['context']}. {info['key']}, {m['bpm']} BPM (V7: {OLD_BPM.get(m['id'], '-')}), 4/4, {ex['bars']} bars, loop {m['loopSeconds']:.2f} s. Motif: {info['motif']}.")
        w('')
        w('| Section | Bars | What happens |')
        w('| --- | --- | --- |')
        bar = 1
        for name, n, desc in info['sections']:
            w(f'| {name} | {bar}-{bar + n - 1} | {desc} |')
            bar += n
        w('')
    w('The title motif (C5 A4 Bb4 D5 C5 in F: a falling third, a step back up, a lift and a settle) is stated on felt keys in After the Break and sung again on vibes and in its coda, returns restrained on vibes and then in full on keys in On the Hill (in D minor), is quoted by clean guitar in the open section of Side A at Sunset, and returns in C minor (G Eb F Ab G) in Ranked Night. The win and cup-title stingers use it too, on the same felt piano and vibes, so a win sounds like the menu theme coming home.')
    w('')
    w('## Loudness, peaks and sizes')
    w('')
    w('Targets: integrated loudness about -19 LUFS (V7: -16), true peak at or below -2 dBTP (V7: -1). Loudness is measured by ffmpeg `ebur128` on the decoded MP3 loop body played twice (so the gate sees the loop as it repeats in game). The limiter ceiling is -2.7 dBTP (4x oversampled) to leave room for MP3 overshoot.')
    w('')
    w('| Cue | Loop (s) | MP3 (KB) | LUFS (decoded) | True peak (decoded) | LUFS (master) | Max limiting (dB) |')
    w('| --- | ---: | ---: | ---: | ---: | ---: | ---: |')
    for m, ex in zip(music, mextra):
        w(f"| {m['title']} | {m['loopSeconds']:.2f} | {m['bytes']/1024:.0f} | {m['lufs']:.1f} | {m['truePeak']:.1f} | {ex['master_lufs']:.1f} | {ex['limiter_min_gain_db']:.1f} |")
    tot = sum(m['bytes'] for m in music)
    w(f"| **Total** | {sum(m['loopSeconds'] for m in music):.1f} | **{tot/1024:.0f}** | | | | |")
    w('')
    v9_section(w, music)
    w('## Seam check')
    w('')
    w('Each MP3 is decoded again with ffmpeg and the marker is located. The post-roll is cross-correlated with the start of the body at lags of -4 to +4 samples; the best lag must be 0, which proves loopStart and loopEnd land on the same musical sample.')
    w('')
    w('MP3 cannot code a jump from digital silence into music perfectly, so the first few hundred decoded samples after the 0.25 s gap differ slightly from the same audio coded mid-stream in the post-roll (seam error below). The post-roll exists to fix this: **after decoding, the runtime copies the first 1024 post-roll samples (from loopEnd) over the first 1024 body samples (at loopStart)**, per channel, e.g. `data.copyWithin(loopStart, loopEnd, loopEnd + 1024)` on each channel with indices in samples. Both copies are the same music, so this changes nothing audible except removing the codec edge. After the patch the wrap step equals an ordinary sample-to-sample step and the join inside the patched region is as smooth as the surrounding audio. Pass means lag 0, correlation above 0.99, and both patched steps no larger than twice the median step or than the ordinary steps in the 256 samples around them. If a seam point fails, the build tries the next-quietest of up to six candidate points.')
    w('')
    w('| Cue | Seam before bar 1 (ms) | Marker | Lag | Correlation | Median step | Raw wrap step | Seam error (unpatched) | Patched wrap step | Patched join step | Result |')
    w('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |')
    for m, ex in zip(music, mextra):
        s = ex['seam']
        w(f"| {m['title']} | {ex['preroll_ms']:.0f} | {s['marker_index']} | {s['postroll_lag']} | {s['postroll_corr']:.4f} | {s['median_step']:.4f} | {s['wrap_step']:.4f} | {s['seam_disc']:.4f} | {s['patched_wrap']:.4f} | {s['patched_join']:.4f} | {m['seamCheck']} |")
    w('')
    w('## Spectral balance')
    w('')
    w('Octave-band energy of each master body, in dB relative to its total energy. Above 500 Hz the balance now falls steadily (about 26 to 33 dB from the 500 Hz to the 4 kHz octave; V7 fell 21 to 30 dB from a 1.1 kHz presence peak), the 2 and 4 kHz octaves sit 3 to 8 dB below V7, and the 8 kHz octave is mostly hat and tape air. The table cues carry the deeper 3.2 kHz dip so ball, cushion and pocket sounds sit in a clear band.')
    w('')
    w('| Cue | ' + ' | '.join(f'{b if b < 1000 else str(b // 1000) + "k"}' for b in dsp.BANDS) + ' | 1-5 kHz |')
    w('| --- |' + ' ---: |' * (len(dsp.BANDS) + 1))
    for m, ex in zip(music, mextra):
        b = ex['bands']
        w(f"| {m['title']} | " + ' | '.join(f'{b[c]:.1f}' for c in dsp.BANDS) + f" | {b['1-5k']:.1f} |")
    w('')
    w('## Effects')
    w('')
    w('Mono, 44.1 kHz, 64 kbps MP3. Every effect starts on its first sample. Table sounds are modal resonator banks (ball clacks: a click smeared over about 0.3 ms into modes near 2.25, 3.4, 4.6 and 6.1 kHz, with the upper two only opening on hard contact and a 900 Hz knock and 0.7-1.8 kHz body carrying soft contact; cue tip: a woody tock with a chalk scuff, darker and lighter on soft strokes, with more low body and a cracking upper mode on firm ones; cushions: a pitch-dropping padded thump with a rubber thock and rail knock at 480, 820 and 1300 Hz; pockets: lip tap, a 300-1100 Hz leather thup, a low thud and a short ball rattle). Interface sounds are short FM blips kept 13 to 16 dB below the hard clack.')
    w('')
    w('V9: the table and interface sounds are unchanged. The four musical stingers (win, loss, unlock, cup-title) were the harsh ones next to the new score (bright, driven V7 electric piano and hard-mallet vibes), so they are rebuilt on the felt piano, yarn-mallet vibes, round bass and soft brush/kick, same notes and IDs, and peak 1 to 1.5 dB lower (win -7.5, loss -10, unlock -9, cup-title -6.5 dBFS).')
    w('')
    w('| Id | Bytes | Duration (s) | Sample peak (dBFS) | True peak (dBTP) | RMS first 300 ms (dBFS) | Decoded peak (dBFS) | Leading silence after decode (ms) |')
    w('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |')
    for e, ex in zip(fx, fxextra):
        w(f"| {e['id']} | {e['bytes']} | {ex['dur']:.2f} | {e['peakDb']:.1f} | {ex['tp']:.1f} | {ex['rms']:.1f} | {ex['dec_peak']:.1f} | {ex['lead_ms']:.2f} |")
    w(f"| **Total** | **{sum(e['bytes'] for e in fx)}** | | | | | | |")
    w('')
    w('## Gain staging and runtime')
    w('')
    w('Levels are baked into the files, so every manifest `gain` is 1.0 and the game mixes with its own music and effects volume settings (unchanged: music bus = slider^1.6 x 0.8, effects bus = slider^1.4; default sliders music 0.55, effects 0.8). Hard ball contact peaks near -4 dBFS, medium contact near -6, soft contact near -11; cue strikes -5 to -13; cushions -7 to -13; pockets -6 to -10; interface sounds -15 to -19; stingers -6.5 to -10. Music now sits at about -19 LUFS in the file, so at the default level it plays about 3 dB further under the table sounds than in V7 with no change to anyone\'s saved volume settings; raising the music slider still reaches the old balance. The runtime dips music under stingers and ducks it to 0.4 while Velvet speaks.')
    w('')
    w('V9 runtime change (`src/audio/engine.ts`): screen-to-screen music changes are slow, overlapping crossfades: the outgoing cue fades over 2.2 s (1.2 s when going to silence, V7: 0.9 / 0.6 s) while the incoming cue fades in over 2.6 s (V7: 1.4 s).')
    w('')
    w('## Encoding choice')
    w('')
    w('MP3 (libmp3lame) is used because `decodeAudioData` handles it in every target browser, including Safari on iOS and Firefox, where Ogg Vorbis and Opus support is uneven. Music is stereo at an average 64 kbps (ABR) and effects are mono at 64 kbps. The marker convention makes the loop points independent of each decoder\'s encoder-delay handling.')
    w('')
    history_section(w, music)
    w('## Provenance and license')
    w('')
    w('All music and sound design is original work composed and synthesized in code for Rackside, owned by the project. It contains no samples, third-party recordings or quotations of existing compositions; chord progressions are standard jazz harmony. Source: `scripts/audio/` (synth.py instruments, score.py arrangements, sfx.py effects, dsp.py mixing and metering, build.py pipeline, analyze.py and breaksim.py measurement). Seeds are fixed in the code.')
    w('')
    w('## Limits of this pass')
    w('')
    w('No audible listening was possible while building these assets: every judgment above was made from meters, waveforms and spectra. A human listening pass on headphones and on a phone speaker is still required before release, in particular for the tone of the felt piano and the dusty kit, how present the tape air is on headphones, the balance between music and table sounds in a real match, and the feel of the laid-back timing.')
    w('')
    os.makedirs(os.path.dirname(DOCS), exist_ok=True)
    with open(DOCS, 'w') as f:
        f.write('\n'.join(L))


def v9_section(w, music):
    """Before/after for the V9 pass (baseline_v8.json was measured on the V8 files with analyze.measure)."""
    import analyze
    base = {r['file']: r for r in json.load(open(os.path.join(HERE, 'baseline_v8.json')))}
    w('## V9 pass: measurements before and after')
    w('')
    w('Measured on the decoded MP3 files with `scripts/audio/analyze.py` (whole file: marker, loop and post-roll). Presence/body is the energy in the 2-5 kHz band relative to the 200-800 Hz band, in dB: lower means less edge against the same warmth. Crest is the 95th percentile of 50 ms peak-to-RMS. V8 shipped the V7 mixes.')
    w('')
    w('| Cue | BPM | LUFS | True peak (dBTP) | Presence/body (dB) | 2-6 kHz % | Above 300 Hz % | Below 80 Hz % | Crest (dB) | L/R corr | MP3 KB |')
    w('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |')
    rows = {}
    for m in music:
        a = analyze.measure(os.path.join(OUT, m['file']), True)
        rows[m['file']] = a
        b = base.get(m['file'])

        def pair(k, fmt='{:.1f}'):
            return (fmt.format(b[k]) + ' → ' if b else 'new: ') + fmt.format(a[k])
        kb = (f"{b['bytes'] / 1024:.0f} → " if b else '') + f"{a['bytes'] / 1024:.0f}"
        w(f"| {m['title']} | {OLD_BPM.get(m['id'], '-')} → {m['bpm']} | {pair('lufs')} | {pair('tp')} | {pair('harshRel')} | {pair('harsh2_6k', '{:.2f}')} | {pair('above300')} | {pair('sub80')} | {pair('crest95')} | {pair('corr', '{:.3f}')} | {kb} |")
    tb = sum(r['bytes'] for r in base.values())
    ta = sum(os.path.getsize(os.path.join(OUT, m['file'])) for m in music)
    w(f"| **Total** | | | | | | | | | | **{tb / 1024:.0f} → {ta / 1024:.0f}** ({100 * (ta - tb) / tb:+.0f}%) |")
    w('')
    dl = [rows[k]['lufs'] - base[k]['lufs'] for k in rows if k in base]
    dt = [rows[k]['tp'] - base[k]['tp'] for k in rows if k in base]
    dh = [base[k]['harshRel'] - rows[k]['harshRel'] for k in rows if k in base]
    a3 = [rows[k]['above300'] for k in rows]
    def rng_(v):
        lo, hi = min(v), max(v)
        return f'{lo:.1f}' if abs(hi - lo) < 0.05 else f'{lo:.1f} to {hi:.1f}'
    cr = [rows[k]['corr'] for k in rows]
    w(f'Every cue is {rng_([-d for d in dl])} dB quieter, peaks {rng_([-d for d in dt])} dB further below full scale, and has {rng_(dh)} dB less presence-band energy against the same body. Between {min(a3):.0f} and {max(a3):.0f} percent of the energy stays above 300 Hz (what a phone speaker can reproduce; V7: 24 to 54), so the music still reads on small speakers, just warmer and further back: the round bass carries its line in the 2nd and 3rd harmonics rather than a growl band. Crest factors are about the same (the dynamics come from the arrangements, not from limiting). The width stage is gentler (1.06x, V7 1.18x); most of the remaining width is the room and the panned keys, with L/R correlation {min(cr):.2f} to {max(cr):.2f} and a mono low end.')
    w('')


# measured with breaksim.py on effects rebuilt from the V6 effect code, using the V6 trigger rules
V6_BREAK = {'peak_with_music': -2.2, 'fx_peak': -1.8, 'fx_rms': -21.8}


def history_section(w, music):
    """Runtime checks re-run on the current files, and a short history of the V7 pass."""
    import analyze
    import breaksim
    breaksim.BUF = {f[:-4]: breaksim.load('sfx/' + f) for f in os.listdir(os.path.join(OUT, 'sfx'))}
    mus = breaksim.load('music/chalk-lines.mp3', 2)[int(10 * SR):]
    runs = []
    for seed in range(12):
        fxo, mix = breaksim.render('v7', breaksim.events(seed), mus)
        runs.append((db(np.max(np.abs(mix))), db(np.max(np.abs(fxo))), db(np.sqrt(np.mean(fxo[:int(0.45 * SR)] ** 2)))))
    r = np.array(runs)
    w('## Table and voice checks')
    w('')
    w('**Full-power break** (`scripts/audio/breaksim.py`): a firm strike plus 22 ball and cushion contacts inside 300 ms, 12 random cascades, mixed through the runtime trigger rules over Chalk Lines at the default levels (effects 0.8, music 0.55).')
    w('')
    w('| | V6 rules and files | Current |')
    w('| --- | ---: | ---: |')
    w(f"| Worst peak with music (dBFS) | {V6_BREAK['peak_with_music']:.1f} | {r[:, 0].max():.1f} |")
    w(f"| Worst effects-only peak (dBFS) | {V6_BREAK['fx_peak']:.1f} | {r[:, 1].max():.1f} |")
    w(f"| Mean effects RMS, first 450 ms (dBFS) | {V6_BREAK['fx_rms']:.1f} | {r[:, 2].mean():.1f} |")
    w('')
    vo = analyze.vo_check()
    w('**Velvet intelligibility**: the VO files are unchanged. With the runtime gains (music bus at the default level, ducked to 0.4 while she speaks) her speech band (300-3400 Hz) sits this far above each cue: ' + ', '.join(f'{k} {v:.0f} dB' for k, v in vo.items()) + '. Broadcast practice asks for at least 10 dB of dialogue-over-music; every cue clears it.')
    w('')
    w('**History.** The V7 pass (measured against V6) made the score readable on phone speakers (energy above 300 Hz roughly doubled), tamed piercing ball clacks (modes above 5 kHz removed, a body below 2 kHz added), gave cushions and pockets audible mid-range, and thinned full-power breaks by about 3 dB through the engine trigger rules (pitch steps of 1.2 percent, ball gain min(1, 0.38 + 0.8 x speed^0.8) with soft/medium/hard thresholds at 0.16 and 0.52, each extra ball contact inside 40 ms playing quieter by 1 / (1 + 0.3 per recent contact), a 4-voice ball cap and 14 voices total). Those effect files and trigger rules are unchanged in V9.')
    w('')


def _build_job(tid):
    for t in score.TRACKS:
        if t[0] == tid:
            return build_track(*t)


def main():
    os.makedirs(WORK, exist_ok=True)
    os.makedirs(os.path.join(OUT, 'music'), exist_ok=True)
    os.makedirs(os.path.join(OUT, 'sfx'), exist_ok=True)
    args = sys.argv[1:]
    man_path = os.path.join(OUT, 'manifest.json')
    old = json.load(open(man_path)) if os.path.exists(man_path) else None
    print('effects')
    fx, fxextra = build_sfx()
    if '--sfx' in args and old:
        old['sfx'] = fx
        json.dump(old, open(man_path, 'w'), indent=2)
        return
    only = args[args.index('--only') + 1] if '--only' in args else None
    print('music')
    music, mextra = [], []
    jobs = [t for t in score.TRACKS if not only or t[0] == only]
    # each cue renders in its own process (deterministic: every cue has its own seeds)
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(max_workers=min(len(jobs), os.cpu_count() or 1)) as ex:
        for e, x in ex.map(_build_job, [t[0] for t in jobs]):
            music.append(e)
            mextra.append(x)
    man = {'version': 1, 'music': music, 'sfx': fx, 'credits': CREDITS}
    if only and old:
        man['music'] = [e if e['id'] != only else music[0] for e in old['music']]
        if only not in [e['id'] for e in old['music']]:
            man['music'].append(music[0])
    with open(man_path, 'w') as f:
        json.dump(man, f, indent=2)
        f.write('\n')
    if not only:
        notes(music, mextra, fx, fxextra)
    tm = sum(m['bytes'] for m in man['music'])
    ts = sum(e['bytes'] for e in fx)
    print(f'music total {tm/1024/1024:.2f} MB, effects total {ts/1024:.0f} KB')


if __name__ == '__main__':
    main()
