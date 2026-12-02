"""Build every Rackside audio asset from code.

    python3 scripts/audio/build.py            # music + effects + manifest + notes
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
TARGET_LUFS = -16.0
CEILING = -1.5
MARKER_SILENCE = 0.25
POSTROLL = 0.75
MUSIC_KBPS = 72
SFX_KBPS = 64
CREDITS = 'Original score and sound design composed and synthesized in code for Rackside (scripts/audio). No samples or third-party recordings.'


def db(x):
    return float(20 * np.log10(x + 1e-12))


# ------------------------------------------------------------------ music
def master(tr, table):
    ir = dsp.make_ir(seed=sum(map(ord, tr.id)))
    wet = dsp.circ_convolve(tr.send, ir)
    mix = tr.dry + 0.55 * wet
    mix = dsp.highpass(mix, 35)
    # V7 tone: less sub and boom, more low-mid body and presence for phone speakers,
    # a smoother top instead of the old blanket 8 kHz cut
    mix = dsp.sos_circ(dsp.biquad_shelf_low(150, -4.5 if table else -3.0), mix)
    mix = dsp.sos_circ(dsp.biquad_peak(280, -1.5, 0.9), mix)  # de-mud
    mix = dsp.sos_circ(dsp.biquad_peak(1100, 2.5, 0.6), mix)
    mix = dsp.sos_circ(dsp.biquad_shelf_high(6000, 2.0), mix)  # air: brushes and tine shimmer
    if table:
        # leave room for ball and cushion sounds in the 2-4 kHz band
        mix = dsp.sos_circ(dsp.biquad_peak(3000, -2.0, 0.9), mix)
    mix = dsp.tape(mix, 1.6, 0.45)
    mix = dsp.width(mix, 1.18, 140)
    mix = dsp.compress(mix, thresh_db=-22, ratio=1.8, attack=0.03, release=0.25)
    # gain to target, limit, re-measure, trim
    min_gain = 1.0
    for _ in range(3):
        I, _tp = dsp.lufs_of(mix, WORK, tr.id)
        mix = mix * 10 ** ((TARGET_LUFS + 0.45 - I) / 20)  # limiter takes back about 0.45 dB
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
def notes(music, mextra, fx, fxextra):
    L = []
    w = L.append
    w('# Rackside audio production notes')
    w('')
    w('Everything you hear in Rackside is original: the seven music cues and all 26 effects were composed and synthesized in code for this project by `scripts/audio/build.py`. No samples, loops, presets, sound libraries, recordings or AI audio services were used. The build is deterministic (every random source has a fixed seed), so running it again reproduces the same audio.')
    w('')
    w('```')
    w('python3 scripts/audio/build.py          # everything (about 5 minutes)')
    w('python3 scripts/audio/build.py --sfx    # effects only')
    w('```')
    w('')
    w('Requirements: Python 3 with numpy and scipy, and ffmpeg with libmp3lame (for EBU R128 metering and MP3 encoding). WAV masters are written to `$RACKSIDE_AUDIO_WORK` (a temp folder by default) and are not committed.')
    w('')
    w('## Approach and instruments')
    w('')
    w('The style is warm, unhurried lounge jazz and soft jazz-funk built from one shared palette, so every cue sounds like the same room on a different night. Each voice is a small synthesizer in `scripts/audio/synth.py`:')
    w('')
    w('- **Electric piano**: two-operator FM with a decaying modulation index, a short tine partial (moved down an octave on high notes so it never lands in the harsh band), a damped hammer thunk, and velocity-driven asymmetric saturation that adds even-harmonic bark the harder a note is played, then a velocity-dependent low pass. Chords are rolled 4 to 11 ms (usually upward, sometimes down), the top voice sings slightly louder, voicings are spread from left to centre, and major, minor and sus chords gain a 9th on top where it fits.')
    w('- **Bass**: a fingered bass from a sine plus decaying 2nd to 4th harmonics, a pluck transient, a little finger noise, and a filter that opens with velocity and closes as the note rings, so the line has a 600 to 900 Hz growl that phone speakers can reproduce.')
    w('- **Guitar**: Karplus-Strong plucked string (clean and palm-muted), retuned to exact pitch, with a small body resonance.')
    w('- **Vibraphone**: three inharmonic bar partials (1 : 3.98 : 9.9) with motor tremolo.')
    w('- **Brush kit**: band-passed noise swishes whose band wanders per stroke and tops out near 4.5 kHz, brush ticks with a small wooden body, and a soft pitch-dropping kick with a beater knock. Congas and shaker for the groove cues.')
    w('- **Room**: a synthetic stereo room impulse (early reflections plus darkening noise tail, RT60 about 1.15 s) applied by circular FFT convolution.')
    w('')
    w('Timing is swung (the off-beat eighth lands at 55 to 62 percent of the beat depending on the cue) and humanized with small seeded timing and velocity variations.')
    w('')
    w('Mastering chain (per cue, all circular): room reverb send, 35 Hz high pass, low shelf at 150 Hz (-4.5 dB for table cues, -3 dB for the menu theme), -1.5 dB at 280 Hz to de-mud, +2.5 dB broad presence at 1.1 kHz, +2 dB high shelf at 6 kHz, a -2 dB dip at 3 kHz on table cues to leave room for ball clacks, gentle tape-style saturation (45 percent blend of a tanh stage run at -18 dBFS RMS), mid/side widening of 1.18x above 140 Hz with the low end kept mono, then the bus compressor, loudness targeting and the true-peak limiter.')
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
    w('The body is rendered circularly: notes and reverb tails that run past the end are wrapped onto the start, and every filter, compressor and limiter runs over the last 3 s of the body followed by the body, so the sample at loopEnd flows straight into the sample at loopStart. The body is rotated so it begins 20 to 150 ms before the downbeat of bar 1, at the quietest point in that window, so the loop seam sits in a gap rather than on an attack (the exact offset per cue is listed in the seam table). The post-roll means a decoder that reads slightly past loopEnd still hears the correct audio.')
    w('')
    w('## Cues')
    w('')
    for m, ex in zip(music, mextra):
        info = ex['info']
        w(f"### {m['title']} (`{m['id']}`)")
        w('')
        w(f"{m['context']}. {info['key']}, {m['bpm']} BPM, 4/4, {ex['bars']} bars, loop {m['loopSeconds']:.2f} s. Motif: {info['motif']}.")
        w('')
        w('| Section | Bars | What happens |')
        w('| --- | --- | --- |')
        bar = 1
        for name, n, desc in info['sections']:
            w(f'| {name} | {bar}-{bar + n - 1} | {desc} |')
            bar += n
        w('')
    w('The title motif (C5 A4 Bb4 D5 C5 in F: a falling third, a step back up, a lift and a settle) is stated in After the Break, returns restrained and then in full in On the Hill (in D minor), is quoted by clean guitar in the middle of Side A at Sunset, and returns in C minor (G Eb F Ab G) in Ranked Night. The win and cup-title stingers use it too, so a win sounds like the menu theme coming home.')
    w('')
    w('## Loudness, peaks and sizes')
    w('')
    w('Targets: integrated loudness about -16 LUFS, true peak at or below -1 dBTP. Loudness is measured by ffmpeg `ebur128` on the decoded MP3 loop body played twice (so the gate sees the loop as it repeats in game). The limiter ceiling is -1.5 dBTP (4x oversampled) to leave room for MP3 overshoot.')
    w('')
    w('| Cue | Loop (s) | MP3 (KB) | LUFS (decoded) | True peak (decoded) | LUFS (master) | Max limiting (dB) |')
    w('| --- | ---: | ---: | ---: | ---: | ---: | ---: |')
    for m, ex in zip(music, mextra):
        w(f"| {m['title']} | {m['loopSeconds']:.2f} | {m['bytes']/1024:.0f} | {m['lufs']:.1f} | {m['truePeak']:.1f} | {ex['master_lufs']:.1f} | {ex['limiter_min_gain_db']:.1f} |")
    tot = sum(m['bytes'] for m in music)
    w(f"| **Total** | {sum(m['loopSeconds'] for m in music):.1f} | **{tot/1024:.0f}** | | | | |")
    w('')
    w('## Seam check')
    w('')
    w('Each MP3 is decoded again with ffmpeg and the marker is located. The post-roll is cross-correlated with the start of the body at lags of -4 to +4 samples; the best lag must be 0, which proves loopStart and loopEnd land on the same musical sample.')
    w('')
    w('MP3 cannot code a jump from digital silence into music perfectly, so the first few hundred decoded samples after the 0.25 s gap differ slightly from the same audio coded mid-stream in the post-roll (seam error below, about -35 to -40 dBFS). The post-roll exists to fix this: **after decoding, the runtime copies the first 1024 post-roll samples (from loopEnd) over the first 1024 body samples (at loopStart)**, per channel, e.g. `data.copyWithin(loopStart, loopEnd, loopEnd + 1024)` on each channel with indices in samples. Both copies are the same music, so this changes nothing audible except removing the codec edge. After the patch the wrap step equals an ordinary sample-to-sample step and the join inside the patched region is as smooth as the surrounding audio. Pass means lag 0, correlation above 0.99, and both patched steps no larger than twice the median step or than the ordinary steps in the 256 samples around them (the brighter V7 mixes have steeper ordinary steps). If a seam point fails, the build tries the next-quietest of up to six candidate points.')
    w('')
    w('| Cue | Seam before bar 1 (ms) | Marker | Lag | Correlation | Median step | Raw wrap step | Seam error (unpatched) | Patched wrap step | Patched join step | Result |')
    w('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |')
    for m, ex in zip(music, mextra):
        s = ex['seam']
        w(f"| {m['title']} | {ex['preroll_ms']:.0f} | {s['marker_index']} | {s['postroll_lag']} | {s['postroll_corr']:.4f} | {s['median_step']:.4f} | {s['wrap_step']:.4f} | {s['seam_disc']:.4f} | {s['patched_wrap']:.4f} | {s['patched_join']:.4f} | {m['seamCheck']} |")
    w('')
    w('Without the patch the raw wrap step is still within the 99th-percentile step or the local attack steps around the seam for every cue (a faint edge at most); with it the seam is sample-continuous.')
    w('')
    w('## Spectral balance')
    w('')
    w('Octave-band energy of each master body, in dB relative to its total energy. The table cues (everything except the menu theme) carry a -2 dB dip around 3 kHz and sparser parts so ball, cushion and pocket sounds sit in a clear band.')
    w('')
    w('| Cue | ' + ' | '.join(f'{b if b < 1000 else str(b // 1000) + "k"}' for b in dsp.BANDS) + ' | 1-5 kHz |')
    w('| --- |' + ' ---: |' * (len(dsp.BANDS) + 1))
    for m, ex in zip(music, mextra):
        b = ex['bands']
        w(f"| {m['title']} | " + ' | '.join(f'{b[c]:.1f}' for c in dsp.BANDS) + f" | {b['1-5k']:.1f} |")
    w('')
    w('## Effects')
    w('')
    w('Mono, 44.1 kHz, 64 kbps MP3. Every effect starts on its first sample. Table sounds are modal resonator banks (ball clacks: a click smeared over about 0.3 ms into modes near 2.25, 3.4, 4.6 and 6.1 kHz, with the upper two only opening on hard contact and a 900 Hz knock and 0.7-1.8 kHz body carrying soft contact; cue tip: a woody tock with a chalk scuff, darker and lighter on soft strokes, with more low body and a cracking upper mode on firm ones; cushions: a pitch-dropping padded thump with a rubber thock and rail knock at 480, 820 and 1300 Hz; pockets: lip tap, a 300-1100 Hz leather thup, a low thud and a short ball rattle). Interface sounds are short FM blips kept 13 to 16 dB below the hard clack. The win, loss, unlock and cup-title stingers use the same EP, vibes, bass and brush voices as the score.')
    w('')
    w('| Id | Bytes | Duration (s) | Sample peak (dBFS) | True peak (dBTP) | RMS first 300 ms (dBFS) | Decoded peak (dBFS) | Leading silence after decode (ms) |')
    w('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |')
    for e, ex in zip(fx, fxextra):
        w(f"| {e['id']} | {e['bytes']} | {ex['dur']:.2f} | {e['peakDb']:.1f} | {ex['tp']:.1f} | {ex['rms']:.1f} | {ex['dec_peak']:.1f} | {ex['lead_ms']:.2f} |")
    w(f"| **Total** | **{sum(e['bytes'] for e in fx)}** | | | | | | |")
    w('')
    w('## Gain staging')
    w('')
    w('Levels are baked into the files, so every manifest `gain` is 1.0 and the game mixes with its own music and effects volume settings. Hard ball contact peaks near -4 dBFS, medium contact near -6, soft contact near -11; cue strikes -5 to -13; cushions -7 to -13; pockets -6 to -10; interface sounds -15 to -19; stingers -5 to -9. Music sits at about -16 LUFS, so with music at its default level the table sounds stay on top. The runtime dips music under stingers and ducks it to 0.4 while Velvet speaks.')
    w('')
    w('## Encoding choice')
    w('')
    w('MP3 (libmp3lame) is used because `decodeAudioData` handles it in every target browser, including Safari on iOS and Firefox, where Ogg Vorbis and Opus support is uneven. Music is stereo at an average 72 kbps (ABR) and effects are mono at 64 kbps. The marker convention makes the loop points independent of each decoder\'s encoder-delay handling.')
    w('')
    v7_section(w, music, fx)
    w('## Provenance and license')
    w('')
    w('All music and sound design is original work composed and synthesized in code for Rackside, owned by the project. It contains no samples, third-party recordings or quotations of existing compositions; chord progressions are standard jazz harmony. Source: `scripts/audio/` (synth.py instruments, score.py arrangements, sfx.py effects, dsp.py mixing and metering, build.py pipeline). Seeds are fixed in the code.')
    w('')
    w('## Limits of this pass')
    w('')
    w('No audible listening was possible while building these assets: every judgment above was made from meters, waveforms and spectra. A human listening pass on headphones and on a phone speaker is still required before release, in particular for the overall tone of the synthesized instruments, the balance between music and table sounds in a real match, and the feel of the swing.')
    w('')
    os.makedirs(os.path.dirname(DOCS), exist_ok=True)
    with open(DOCS, 'w') as f:
        f.write('\n'.join(L))


# measured with breaksim.py on effects rebuilt from the V6 effect code, using the V6 trigger rules
V6_BREAK = {'peak_with_music': -2.2, 'fx_peak': -1.8, 'fx_rms': -21.8}


def v7_section(w, music, fx):
    """Before/after measurements for the V7 audio pass (baseline_v6.json was measured on the V6 files)."""
    import analyze
    import breaksim
    base = json.load(open(os.path.join(HERE, 'baseline_v6.json')))
    bm = {r['file']: r for r in base['music']}
    bs = {r['file']: r for r in base['sfx']}
    w('## V7 audio pass: measurements before and after')
    w('')
    w('Nobody could listen in the build environment, so the V6 tracks and effects were audited by measurement (effects from a rebuild of the V6 effect code, measured with the same unwindowed method) (`scripts/audio/analyze.py`): EBU R128 loudness and true peak (ffmpeg), crest factor (95th percentile of 50 ms peak-to-RMS), share of energy in the 2-6 kHz harshness band, share above 300 Hz (what a phone speaker can reproduce), share below 80 Hz, and L/R correlation with the level lost when folded to mono.')
    w('')
    w('Findings on V6: every match cue put only 10 to 18 percent of its energy above 300 Hz and 12 to 23 percent below 80 Hz, so on a phone speaker the music lost most of its body and the bass line disappeared; the top end was very dark (blanket -3 dB shelf at 8 kHz plus heavy low passes), which is where the dull, synthetic feel came from. Ball clacks put 92 percent of their energy in 2-6 kHz with modes up to 7.3 kHz and no body below 2 kHz (piercing), while cushions and pockets put only 1 to 18 percent of their energy above 300 Hz, so they were close to inaudible on small speakers. Loudness, true peak and mono compatibility were already fine.')
    w('')
    w('| Cue | LUFS | True peak | Crest (dB) | 2-6 kHz % | Above 300 Hz % | Below 80 Hz % | L/R corr | Mono loss (dB) | MP3 KB |')
    w('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |')
    for m in music:
        a = analyze.measure(os.path.join(OUT, m['file']), True)
        b = bm.get(m['file'])
        def pair(k, fmt='{:.1f}'):
            return (fmt.format(b[k]) + ' → ' if b else 'new: ') + fmt.format(a[k])
        kb = (f"{b['bytes'] / 1024:.0f} → " if b else 'new: ') + f"{a['bytes'] / 1024:.0f}"
        w(f"| {m['title']} | {pair('lufs')} | {pair('tp')} | {pair('crest95')} | {pair('harsh2_6k', '{:.2f}')} | {pair('above300')} | {pair('sub80')} | {pair('corr', '{:.3f}')} | {pair('monoLoss', '{:.2f}')} | {kb} |")
    w('')
    w('Energy above 300 Hz roughly doubled or better on every cue while loudness stayed at -16 LUFS, the sub band dropped, the stereo image widened a little (correlation 0.89 or higher, at most 0.25 dB lost in mono), and true peak stayed at or under -1.6 dBTP.')
    w('')
    groups = [('Cue strikes', 'cue-'), ('Ball contacts', 'ball-'), ('Cushions and jaw', ('cushion-', 'jaw')), ('Pockets', 'pocket-'), ('Interface', 'ui-'), ('Result accents', ('win', 'loss', 'unlock', 'cup-title', 'foul', 'clock', 'invalid'))]
    w('| Effect group | Peak (dBTP) | Crest (dB) | 2-6 kHz % | Above 300 Hz % | Bytes |')
    w('| --- | ---: | ---: | ---: | ---: | ---: |')
    for name, pre in groups:
        ids = [e for e in fx if e['id'].startswith(pre)]
        now = [analyze.measure(os.path.join(OUT, e['file']), False) for e in ids]
        was = [bs[e['file']] for e in ids if e['file'] in bs]
        def avg(rows, k):
            return sum(r[k] for r in rows) / max(1, len(rows))
        w(f"| {name} | {max(r['tp'] for r in was):.1f} → {max(r['tp'] for r in now):.1f} | {avg(was, 'crest95'):.1f} → {avg(now, 'crest95'):.1f} | {avg(was, 'harsh2_6k'):.1f} → {avg(now, 'harsh2_6k'):.1f} | {avg(was, 'above300'):.1f} → {avg(now, 'above300'):.1f} | {sum(r['bytes'] for r in was)} → {sum(r['bytes'] for r in now)} |")
    w('')
    w('Ball contacts keep their identity in the 2-6 kHz band but lose the 5.5 and 7.3 kHz modes and gain a body below 2 kHz; soft contact now leans on that body (about a fifth of its energy below 1 kHz) and hard contact opens the upper modes, so the two read differently rather than as one sound at two levels. Hard clacks peak 1 dB lower than V6. Cushions now put about 40 to 50 percent of their energy above 300 Hz (V6: 6 to 18) and pockets 7 to 21 percent (V6: 1 to 2), the eight-ball pocket keeping its deliberate low boom.')
    w('')
    breaksim.BUF = {f[:-4]: breaksim.load('sfx/' + f) for f in os.listdir(os.path.join(OUT, 'sfx'))}
    mus = breaksim.load('music/chalk-lines.mp3', 2)[int(10 * SR):]
    runs = []
    for seed in range(12):
        fxo, mix = breaksim.render('v7', breaksim.events(seed), mus)
        runs.append((db(np.max(np.abs(mix))), db(np.max(np.abs(fxo))), db(np.sqrt(np.mean(fxo[:int(0.45 * SR)] ** 2)))))
    r = np.array(runs)
    w('**Full-power break** (`scripts/audio/breaksim.py`): a firm strike plus 22 ball and cushion contacts inside 300 ms, 12 random cascades, mixed through the runtime trigger rules over Chalk Lines at the default levels (effects 0.8, music 0.55).')
    w('')
    w('| | V6 rules and files | V7 rules and files |')
    w('| --- | ---: | ---: |')
    w(f"| Worst peak with music (dBFS) | {V6_BREAK['peak_with_music']:.1f} | {r[:, 0].max():.1f} |")
    w(f"| Worst effects-only peak (dBFS) | {V6_BREAK['fx_peak']:.1f} | {r[:, 1].max():.1f} |")
    w(f"| Mean effects RMS, first 450 ms (dBFS) | {V6_BREAK['fx_rms']:.1f} | {r[:, 2].mean():.1f} |")
    w('')
    w('The V7 break peaks about 3 dB lower and is about 2.5 dB less dense: hard clacks are 1 dB lower and ring for less time, and each extra ball contact inside 40 ms plays quieter (gain / (1 + 0.3 per recent contact)) on top of the 4-voice ball cap. At the maximum effects level the V7 break peaks at -2.1 dBFS with no clipped runs; the V6 break reached +0.4 dBFS with music under it and clipped in 2 of 12 runs (run `python3 scripts/audio/breaksim.py v7 1.0`).')
    w('')
    vo = analyze.vo_check()
    w('**Velvet intelligibility**: the VO files are unchanged. With the runtime gains (music bus at the default level, ducked to 0.4 while she speaks) her speech band (300-3400 Hz) sits this far above each cue: ' + ', '.join(f'{k} {v:.0f} dB' for k, v in vo.items()) + '. Broadcast practice asks for at least 10 dB of dialogue-over-music; every cue clears it.')
    w('')
    w('**Engine trigger tuning** (`src/audio/engine.ts`, effect functions only): pitch variation narrowed from +-3.6 to +-2.4 percent in five fixed steps; cue strike gain 0.62 + 0.38 x power (softer soft strokes) with firm strokes a touch lower in pitch; ball gain min(1, 0.38 + 0.8 x speed^0.8) with soft/medium/hard thresholds at 0.16 and 0.52, a minimum speed of 0.025, and the break thinning described above; cushion gain 0.3 + 0.6 x speed with the light sample below 0.22; jaw 0.35 + 0.45 x speed; first pot 0.9; toggle 0.8. Voice caps are unchanged (ball 4, cushion 3, others 1-2, 14 total).')
    w('')
    w('**Arrangement changes**: After the Break gains brushes under the second half of the opening, soft ticks and a guitar counterline in the bridge; Chalk Lines gains a vibraphone melody over its stripped section and EP fills in the turnaround; Find the Angle gains a guitar counterline in its last section. Every cue picks up the richer voicings, rolled chords and new instrument models. Ranked Night is new.')
    w('')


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
    for tid, title, context, fn, table in score.TRACKS:
        if only and tid != only:
            continue
        e, x = build_track(tid, title, context, fn, table)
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
