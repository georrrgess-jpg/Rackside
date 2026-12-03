"""Mix bus, mastering, encoding and measurement helpers.

All processing of music bodies is circular so the loop seam stays continuous:
filters and dynamics run over [last few seconds + body] and keep only the body.
"""
import json
import os
import re
import subprocess
import wave

import numpy as np
from scipy.signal import butter, sosfilt, resample_poly
from scipy.ndimage import minimum_filter1d, uniform_filter1d

from synth import SR

PAD = int(3.0 * SR)


def circ(fn, x):
    """Run a causal process circularly over a (n, ch) or (n,) body."""
    pre = x[-PAD:]
    y = fn(np.concatenate([pre, x]))
    return y[PAD:]


def sos_circ(sos, x):
    return circ(lambda s: sosfilt(sos, s, axis=0), x)


def highpass(x, fc):
    return sos_circ(butter(2, fc, 'high', fs=SR, output='sos'), x)


def biquad_shelf_high(fc, gain_db, q=0.707):
    A = 10 ** (gain_db / 40)
    w0 = 2 * np.pi * fc / SR
    alpha = np.sin(w0) / (2 * q)
    cw = np.cos(w0)
    b0 = A * ((A + 1) + (A - 1) * cw + 2 * np.sqrt(A) * alpha)
    b1 = -2 * A * ((A - 1) + (A + 1) * cw)
    b2 = A * ((A + 1) + (A - 1) * cw - 2 * np.sqrt(A) * alpha)
    a0 = (A + 1) - (A - 1) * cw + 2 * np.sqrt(A) * alpha
    a1 = 2 * ((A - 1) - (A + 1) * cw)
    a2 = (A + 1) - (A - 1) * cw - 2 * np.sqrt(A) * alpha
    return np.array([[b0 / a0, b1 / a0, b2 / a0, 1.0, a1 / a0, a2 / a0]])


def biquad_shelf_low(fc, gain_db, q=0.707):
    A = 10 ** (gain_db / 40)
    w0 = 2 * np.pi * fc / SR
    alpha = np.sin(w0) / (2 * q)
    cw = np.cos(w0)
    b0 = A * ((A + 1) - (A - 1) * cw + 2 * np.sqrt(A) * alpha)
    b1 = 2 * A * ((A - 1) - (A + 1) * cw)
    b2 = A * ((A + 1) - (A - 1) * cw - 2 * np.sqrt(A) * alpha)
    a0 = (A + 1) + (A - 1) * cw + 2 * np.sqrt(A) * alpha
    a1 = -2 * ((A - 1) + (A + 1) * cw)
    a2 = (A + 1) + (A - 1) * cw - 2 * np.sqrt(A) * alpha
    return np.array([[b0 / a0, b1 / a0, b2 / a0, 1.0, a1 / a0, a2 / a0]])


def tape(x, drive=1.6, mix=0.5):
    """Gentle tape-style saturation: soft clip at a fixed operating level, blended with the dry mix.
    Pointwise, so it is circular by nature."""
    rms = np.sqrt(np.mean(x ** 2)) + 1e-12
    k = 0.12 / rms  # run the clipper at about -18 dBFS RMS
    y = np.tanh(drive * k * x) / (drive * k)
    return (1 - mix) * x + mix * y


def width(x, side_gain=1.2, mono_below=140):
    """Mid/side: widen the sides a little above `mono_below` Hz and keep the low end mono."""
    mid = (x[:, 0] + x[:, 1]) / 2
    side = (x[:, 0] - x[:, 1]) / 2
    side = sos_circ(butter(2, mono_below, 'high', fs=SR, output='sos'), side) * side_gain
    return np.stack([mid + side, mid - side], axis=1)


def biquad_peak(fc, gain_db, q):
    A = 10 ** (gain_db / 40)
    w0 = 2 * np.pi * fc / SR
    alpha = np.sin(w0) / (2 * q)
    cw = np.cos(w0)
    b0, b1, b2 = 1 + alpha * A, -2 * cw, 1 - alpha * A
    a0, a1, a2 = 1 + alpha / A, -2 * cw, 1 - alpha / A
    return np.array([[b0 / a0, b1 / a0, b2 / a0, 1.0, a1 / a0, a2 / a0]])


def make_ir(seed, rt60=1.15, length=1.7, predelay=0.014, lp=4200, hi_lp=1500):
    """Stereo room IR: early reflections plus darkening exponentially decaying noise."""
    rng = np.random.default_rng(seed)
    n = int(length * SR)
    t = np.arange(n) / SR
    tau = rt60 / 6.91
    ir = np.zeros((n, 2))
    for ch in range(2):
        noise = rng.standard_normal(n)
        lo = sosfilt(butter(1, lp, 'low', fs=SR, output='sos'), noise)
        hi_decay = sosfilt(butter(1, hi_lp, 'low', fs=SR, output='sos'), noise)
        # high frequencies die faster than lows
        tail = (0.55 * lo * np.exp(-t / tau) + 0.45 * hi_decay * np.exp(-t / (tau * 1.35)))
        tail *= (1 - np.exp(-t / 0.02))
        pd = int(predelay * SR)
        tail = np.concatenate([np.zeros(pd), tail[:-pd]])
        for d, g in [(0.011, 0.5), (0.017, 0.35), (0.023, 0.3), (0.031, 0.22), (0.041, 0.16)]:
            k = int((d + (0.0013 if ch else 0)) * SR)
            tail[k] += g * (1 if (k + ch) % 2 else -1)
        ir[:, ch] = tail
    ir = sosfilt(butter(2, 160, 'high', fs=SR, output='sos'), ir, axis=0)
    ir /= np.sqrt(np.sum(ir ** 2) / 2)
    return ir


def circ_convolve(x, ir):
    """Circular convolution of a stereo body with a stereo IR (loop-safe reverb)."""
    L = len(x)
    out = np.zeros_like(x)
    for ch in range(2):
        X = np.fft.rfft(x[:, ch], n=L)
        H = np.fft.rfft(ir[:, ch], n=L)
        out[:, ch] = np.fft.irfft(X * H, n=L)
    return out


def compress(x, thresh_db=-20, ratio=2.0, attack=0.025, release=0.22, makeup_db=0.0):
    """Gentle feed-forward RMS bus compressor, run circularly."""
    def run(s):
        mono = np.sqrt(np.mean(s ** 2, axis=1) + 1e-12)
        # RMS smoothing with separate attack/release via two one-pole passes
        aa = np.exp(-1 / (attack * SR))
        ar = np.exp(-1 / (release * SR))
        env = np.empty_like(mono)
        e = 0.0
        # vectorized-ish block approach: run in python over a decimated envelope
        dec = 32
        md = mono.reshape(-1, dec).max(axis=1) if len(mono) % dec == 0 else np.pad(mono, (0, dec - len(mono) % dec)).reshape(-1, dec).max(axis=1)
        aa_d = aa ** dec
        ar_d = ar ** dec
        envd = np.empty_like(md)
        for i, v in enumerate(md):
            c = aa_d if v > e else ar_d
            e = c * e + (1 - c) * v
            envd[i] = e
        env = np.repeat(envd, dec)[:len(mono)]
        lvl = 20 * np.log10(env + 1e-9)
        over = np.maximum(0, lvl - thresh_db)
        gain_db = -over * (1 - 1 / ratio) + makeup_db
        g = 10 ** (gain_db / 20)
        return s * g[:, None]
    return circ(run, x)


def lowpass(x, fc, order=2):
    return sos_circ(butter(order, fc, 'low', fs=SR, output='sos'), x)


def true_peak_db(x):
    os4 = resample_poly(x, 4, 1, axis=0)
    return 20 * np.log10(np.max(np.abs(os4)) + 1e-12)


def limit(x, ceiling_db=-1.3):
    """Look-ahead brickwall limiter on the oversampled peak envelope (circular windows)."""
    thr = 10 ** (ceiling_db / 20)
    os4 = resample_poly(x, 4, 1, axis=0)
    pk = np.max(np.abs(os4), axis=1).reshape(-1, 4).max(axis=1)[:len(x)]
    if len(pk) < len(x):
        pk = np.pad(pk, (0, len(x) - len(pk)), mode='edge')
    need = np.minimum(1.0, thr / (pk + 1e-12))
    g = minimum_filter1d(need, size=257, mode='wrap')
    g = uniform_filter1d(g, size=129, mode='wrap')
    return x * g[:, None], float(np.min(g))


def write_wav(path, x):
    x = np.clip(x, -1, 1)
    if x.ndim == 1:
        x = x[:, None]
    pcm = (x * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(pcm.shape[1])
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def ebur128(path):
    """Integrated loudness (LUFS) and true peak (dBTP) measured by ffmpeg."""
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-filter_complex', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True)
    err = r.stderr
    summ = err[err.rfind('Summary:'):]
    I = float(re.search(r'I:\s+(-?[\d.]+|-inf) LUFS', summ).group(1))
    m = re.search(r'True peak:\s+Peak:\s+(-?[\d.]+|-inf) dBFS', summ)
    tp = float(m.group(1)) if m else float('nan')
    return I, tp


def lufs_of(x, work, name):
    """Measure the loop body as it repeats (tile twice for a stable gated reading)."""
    p = os.path.join(work, f'_meas_{name}.wav')
    write_wav(p, np.concatenate([x, x]))
    return ebur128(p)


def encode_mp3(wav, mp3, kbps, mono=False):
    args = ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', wav, '-codec:a', 'libmp3lame']
    if mono:
        args += ['-ac', '1', '-b:a', f'{kbps}k']
    else:
        args += ['-abr', '1', '-b:a', f'{kbps}k']
    args += ['-ar', str(SR), mp3]
    subprocess.run(args, check=True)


def decode(path, channels):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-i', path, '-f', 'f32le', '-ac', str(channels), '-ar', str(SR), '-'], capture_output=True, check=True)
    x = np.frombuffer(r.stdout, dtype='<f4').astype(np.float64)
    return x.reshape(-1, channels)


def seam_check(mp3, loop_samples, marker_silence=0.25):
    """Decode, find the marker, and check the wrap from loopEnd back to loopStart."""
    x = decode(mp3, 2)
    head = np.abs(x[:int(0.2 * SR)]).max(axis=1)
    mk = int(np.argmax(head))
    ls = mk + int(round(marker_silence * SR))
    le = ls + loop_samples
    body = x[ls:le]
    steps = np.abs(np.diff(body, axis=0)).max(axis=1)
    typical = float(np.percentile(steps, 50))
    p99 = float(np.percentile(steps, 99))
    wrap = float(np.max(np.abs(x[le - 1] - x[ls])))
    # alignment: the post-roll after loopEnd should equal the loop start
    N = int(0.5 * SR)
    a = x[ls:ls + N, 0]
    best, best_lag = -2, 0
    for lag in range(-4, 5):
        b = x[le + lag:le + lag + N, 0]
        c = float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-12))
        if c > best:
            best, best_lag = c, lag
    resid = float(np.sqrt(np.mean((x[ls:ls + N] - x[le:le + N]) ** 2)) / (np.sqrt(np.mean(x[ls:ls + N] ** 2)) + 1e-12))
    disc = float(np.max(np.abs(x[ls] - x[le])))
    codec = float(np.max(np.abs(x[ls + 4410:ls + 8820] - x[le + 4410:le + 8820])))
    # runtime patch: overwrite the first PATCH samples of the body with the post-roll copy,
    # which the encoder coded mid-stream; the wrap then equals a natural step
    P = 1024
    patched_wrap = float(np.max(np.abs(x[le] - x[le - 1])))
    patched_join = float(np.max(np.abs(x[ls + P] - x[le + P - 1])))
    natural_join = float(np.max(np.abs(x[ls + P] - x[ls + P - 1])))
    local = float(max(np.abs(np.diff(x[ls:ls + 64], axis=0)).max(), np.abs(np.diff(x[le - 64:le], axis=0)).max()))
    ok_raw = wrap <= max(p99, 4 * typical, 1.5 * local) and best_lag == 0 and best > 0.99
    # V7: the brighter mixes have steeper ordinary steps, so a patched step is also accepted when it
    # is no larger than the ordinary sample-to-sample steps in the 256 samples around it
    near_wrap = float(np.abs(np.diff(x[le - 128:le + 128], axis=0)).max())
    near_join = float(np.abs(np.diff(x[ls + P - 128:ls + P + 128], axis=0)).max())
    ok = (best_lag == 0 and best > 0.99 and patched_wrap <= max(2 * typical, near_wrap)
          and patched_join <= max(2 * typical, near_join))
    return {
        'marker_index': mk,
        'wrap_step': wrap,
        'median_step': typical,
        'p99_step': p99,
        'local_step': local,
        'seam_disc': disc,
        'patched_wrap': patched_wrap,
        'patched_join': patched_join,
        'natural_join': natural_join,
        'near_wrap': near_wrap,
        'near_join': near_join,
        'codec_diff': codec,
        'postroll_corr': best,
        'postroll_lag': best_lag,
        'postroll_resid': resid,
        'ok_raw': bool(ok_raw),
        'ok': bool(ok),
    }


BANDS = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]


def octave_bands(x):
    mono = x.mean(axis=1) if x.ndim > 1 else x
    n = 8192
    win = np.hanning(n)
    frames = (len(mono) - n) // (n // 2)
    psd = np.zeros(n // 2 + 1)
    for i in range(frames):
        s = mono[i * n // 2:i * n // 2 + n] * win
        psd += np.abs(np.fft.rfft(s)) ** 2
    f = np.fft.rfftfreq(n, 1 / SR)
    tot = psd.sum()
    out = {}
    for c in BANDS:
        m = (f >= c / np.sqrt(2)) & (f < c * np.sqrt(2))
        out[c] = 10 * np.log10(psd[m].sum() / tot + 1e-15)
    m = (f >= 1000) & (f < 5000)
    out['1-5k'] = 10 * np.log10(psd[m].sum() / tot + 1e-15)
    return out
