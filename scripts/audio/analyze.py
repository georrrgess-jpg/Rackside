"""Measure the shipped audio: loudness, true peak, crest, harshness, mono and small-speaker readability.

python3 scripts/audio/analyze.py [--json out.json]
Decodes every music and sfx mp3 and prints one line per file.
"""
import json, os, subprocess, sys
import numpy as np
from scipy import signal

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
A = os.path.join(ROOT, 'src', 'assets', 'audio')
SR = 44100


def decode(path, ch=2):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', str(ch), '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).reshape(-1, ch)
    return x.astype(np.float64)


def lufs(path):
    r = subprocess.run(['ffmpeg', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'],
                       capture_output=True, text=True).stderr
    tail = r[r.rfind('Summary:'):]
    def grab(k):
        for ln in tail.splitlines():
            if ln.strip().startswith(k):
                try:
                    return float(ln.split(':')[1].split()[0])
                except ValueError:
                    return None
        return None
    return grab('I:'), grab('Peak:'), grab('LRA:')


def band_share(m, lo, hi):
    if len(m) < 4 * 4096:
        # short effects: one unwindowed transform of the whole sound, so the attack is not
        # tapered away by an analysis window
        p = np.abs(np.fft.rfft(m, 1 << 16)) ** 2
        f = np.fft.rfftfreq(1 << 16, 1 / SR)
    else:
        f, p = signal.welch(m, SR, nperseg=4096)
    tot = p[(f >= 20)].sum() + 1e-20
    return float(p[(f >= lo) & (f < hi)].sum() / tot)


def crest_db(m):
    # transient crest: peak vs rms over 50 ms windows, 95th percentile
    w = int(0.05 * SR)
    n = len(m) // w
    if n < 1:
        return 20 * np.log10(np.max(np.abs(m)) / (np.sqrt(np.mean(m ** 2)) + 1e-12) + 1e-12)
    seg = m[:n * w].reshape(n, w)
    rms = np.sqrt(np.mean(seg ** 2, axis=1)) + 1e-12
    pk = np.max(np.abs(seg), axis=1)
    keep = rms > 10 ** (-50 / 20)
    if not keep.any():
        keep = rms > 0
    return float(np.percentile(20 * np.log10(pk[keep] / rms[keep]), 95))


def measure(path, stereo):
    x = decode(path, 2 if stereo else 1)
    m = x.mean(axis=1)
    I, tp, lra = lufs(path)
    out = {
        'file': os.path.relpath(path, A), 'bytes': os.path.getsize(path), 'sec': round(len(m) / SR, 2),
        'lufs': I, 'tp': tp, 'lra': lra,
        'crest95': round(crest_db(m), 1),
        'harsh2_6k': round(100 * band_share(m, 2000, 6000), 2),
        'air6k+': round(100 * band_share(m, 6000, 20000), 2),
        'above300': round(100 * band_share(m, 300, 20000), 1),
        'sub80': round(100 * band_share(m, 20, 80), 1),
        # V9: presence-band energy (2-5 kHz) relative to the warm low-mids (200-800 Hz), in dB
        'harshRel': round(10 * np.log10(band_share(m, 2000, 5000) / (band_share(m, 200, 800) + 1e-20) + 1e-20), 1),
    }
    if stereo:
        L, R = x[:, 0], x[:, 1]
        out['corr'] = round(float(np.sum(L * R) / (np.sqrt(np.sum(L * L) * np.sum(R * R)) + 1e-12)), 3)
        mono = 10 * np.log10(np.mean(m ** 2) + 1e-20)
        st = 10 * np.log10(np.mean((L ** 2 + R ** 2) / 2) + 1e-20)
        out['monoLoss'] = round(st - mono, 2)
    return out


def vo_check(music_level=0.55, sfx_level=0.8, duck=0.4):
    """Velvet over each music cue at the runtime gains (engine.ts: music bus level^1.6*0.8, ducked to
    0.4 while she speaks; voice 0.9*max(0.55, sfx^0.7)). Returns speech-band (300-3400 Hz) margins."""
    vo_dir = os.path.join(A, 'vo')
    vo = np.concatenate([decode(os.path.join(vo_dir, f), 1)[:, 0] for f in sorted(os.listdir(vo_dir)) if f.endswith('.mp3')])
    vo = vo * 0.9 * max(0.55, sfx_level ** 0.7)
    sos = signal.butter(4, [300, 3400], 'band', fs=SR, output='sos')
    def band_db(x):
        y = signal.sosfilt(sos, x)
        return 10 * np.log10(np.mean(y ** 2) + 1e-20)
    act = np.abs(vo) > 10 ** (-40 / 20)
    v = band_db(vo[act]) if act.any() else band_db(vo)
    out = {}
    for f in sorted(os.listdir(os.path.join(A, 'music'))):
        if f.endswith('.mp3'):
            m = decode(os.path.join(A, 'music', f), 2).mean(axis=1) * music_level ** 1.6 * 0.8 * duck
            out[f[:-4]] = round(v - band_db(m), 1)
    return out


def main():
    res = {'music': [], 'sfx': []}
    for f in sorted(os.listdir(os.path.join(A, 'music'))):
        if f.endswith('.mp3'):
            res['music'].append(measure(os.path.join(A, 'music', f), True))
    for f in sorted(os.listdir(os.path.join(A, 'sfx'))):
        if f.endswith('.mp3'):
            res['sfx'].append(measure(os.path.join(A, 'sfx', f), False))
    for k in ('music', 'sfx'):
        for r in res[k]:
            print(' '.join(f'{a}={b}' for a, b in r.items()))
    res['vo_margin_db'] = vo_check()
    print('velvet speech-band margin over ducked music (dB):', res['vo_margin_db'])
    if '--json' in sys.argv:
        with open(sys.argv[sys.argv.index('--json') + 1], 'w') as fh:
            json.dump(res, fh, indent=1)


if __name__ == '__main__':
    main()
