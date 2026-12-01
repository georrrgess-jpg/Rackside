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
    mix = dsp.sos_circ(dsp.biquad_shelf_high(8000, -3.0), mix)
    if table:
        # leave room for ball and cushion sounds in the 1-5 kHz band
        mix = dsp.sos_circ(dsp.biquad_peak(2500, -2.5, 0.8), mix)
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
    best = min(range(lo, hi, 16), key=lambda k: e[len(seg) - 256 - k])
    return best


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
    rot = quiet_preroll(body)
    full = assemble(body, rot)
    body = np.roll(body, rot, axis=0)
    wav = os.path.join(WORK, f'{tid}.wav')
    dsp.write_wav(wav, full)
    mp3 = os.path.join(OUT, 'music', f'{tid}.mp3')
    dsp.encode_mp3(wav, mp3, MUSIC_KBPS)
    seam = dsp.seam_check(mp3, tr.L, MARKER_SILENCE)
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
    w('Everything you hear in Rackside is original: the six music cues and all 26 effects were composed and synthesized in code for this project by `scripts/audio/build.py`. No samples, loops, presets, sound libraries, recordings or AI audio services were used. The build is deterministic (every random source has a fixed seed), so running it again reproduces the same audio.')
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
    w('- **Electric piano**: two-operator FM with a decaying modulation index, a short tine partial at 7x and soft tanh saturation, then a velocity-dependent low pass. Chords are spread a few milliseconds and given a gentle stereo tremolo.')
    w('- **Bass**: a round fingered bass from a sine plus decaying 2nd and 3rd harmonics and a short pluck transient, low passed at 900 Hz.')
    w('- **Guitar**: Karplus-Strong plucked string (clean and palm-muted), retuned to exact pitch, with a small body resonance.')
    w('- **Vibraphone**: three inharmonic bar partials (1 : 3.98 : 9.9) with motor tremolo.')
    w('- **Brush kit**: band-passed noise swishes with a slow swell, brush ticks, and a soft pitch-dropping kick. Congas and shaker for the groove cues.')
    w('- **Room**: a synthetic stereo room impulse (early reflections plus darkening noise tail, RT60 about 1.15 s) applied by circular FFT convolution.')
    w('')
    w('Timing is swung (the off-beat eighth lands at 55 to 62 percent of the beat depending on the cue) and humanized with small seeded timing and velocity variations.')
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
    w('The title motif (C5 A4 Bb4 D5 C5 in F: a falling third, a step back up, a lift and a settle) is stated in After the Break, returns restrained and then in full in On the Hill (in D minor), and is quoted by clean guitar in the middle of Side A at Sunset. The win and cup-title stingers use it too, so a win sounds like the menu theme coming home.')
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
    w('MP3 cannot code a jump from digital silence into music perfectly, so the first few hundred decoded samples after the 0.25 s gap differ slightly from the same audio coded mid-stream in the post-roll (seam error below, about -35 to -40 dBFS). The post-roll exists to fix this: **after decoding, the runtime copies the first 1024 post-roll samples (from loopEnd) over the first 1024 body samples (at loopStart)**, per channel, e.g. `data.copyWithin(loopStart, loopEnd, loopEnd + 1024)` on each channel with indices in samples. Both copies are the same music, so this changes nothing audible except removing the codec edge. After the patch the wrap step equals an ordinary sample-to-sample step and the join inside the patched region is as smooth as the surrounding audio. Pass means lag 0, correlation above 0.99, and both patched steps no larger than twice the median step.')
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
    w('Octave-band energy of each master body, in dB relative to its total energy. The table cues (everything except the menu theme) carry a -2.5 dB dip around 2.5 kHz and sparser parts so ball, cushion and pocket sounds sit in a clear 1-5 kHz band.')
    w('')
    w('| Cue | ' + ' | '.join(f'{b if b < 1000 else str(b // 1000) + "k"}' for b in dsp.BANDS) + ' | 1-5 kHz |')
    w('| --- |' + ' ---: |' * (len(dsp.BANDS) + 1))
    for m, ex in zip(music, mextra):
        b = ex['bands']
        w(f"| {m['title']} | " + ' | '.join(f'{b[c]:.1f}' for c in dsp.BANDS) + f" | {b['1-5k']:.1f} |")
    w('')
    w('## Effects')
    w('')
    w('Mono, 44.1 kHz, 64 kbps MP3. Every effect starts on its first sample. Table sounds are modal resonator banks (ball clacks: a sub-millisecond click into bright modes near 2.3, 3.9, 5.5 and 7.3 kHz; cue tip: a dull woody tock with a chalk scuff; cushions: a pitch-dropping padded thump with a rail knock; pockets: lip tap, leather thud and a short settle). Interface sounds are short FM blips kept 13 to 16 dB below the hard clack. The win, loss, unlock and cup-title stingers use the same EP, vibes, bass and brush voices as the score.')
    w('')
    w('| Id | Bytes | Duration (s) | Sample peak (dBFS) | True peak (dBTP) | RMS first 300 ms (dBFS) | Decoded peak (dBFS) | Leading silence after decode (ms) |')
    w('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |')
    for e, ex in zip(fx, fxextra):
        w(f"| {e['id']} | {e['bytes']} | {ex['dur']:.2f} | {e['peakDb']:.1f} | {ex['tp']:.1f} | {ex['rms']:.1f} | {ex['dec_peak']:.1f} | {ex['lead_ms']:.2f} |")
    w(f"| **Total** | **{sum(e['bytes'] for e in fx)}** | | | | | | |")
    w('')
    w('## Gain staging')
    w('')
    w('Levels are baked into the files, so every manifest `gain` is 1.0 and the game mixes with its own music and effects volume settings. Hard ball contact peaks near -3 dBFS, medium contact near -6, soft contact near -10; cue strikes -5 to -12; cushions -8 to -14; pockets -6 to -10; interface sounds -15 to -19; stingers -5 to -9. Music sits at about -16 LUFS, so with music at its default level the table sounds stay on top. The runtime should duck music by a few dB while stingers play.')
    w('')
    w('## Encoding choice')
    w('')
    w('MP3 (libmp3lame) is used because `decodeAudioData` handles it in every target browser, including Safari on iOS and Firefox, where Ogg Vorbis and Opus support is uneven. Music is stereo at an average 72 kbps (ABR) and effects are mono at 64 kbps. The marker convention makes the loop points independent of each decoder\'s encoder-delay handling.')
    w('')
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
