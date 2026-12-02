"""Offline check of a full-power break through the runtime's trigger rules (src/audio/engine.ts).

python3 scripts/audio/breaksim.py
Mixes a firm cue strike plus a burst of ball and cushion contacts inside 300 ms, applying the
same gain curves, pitch steps, per-family voice caps (and the V6 rules for comparison), over the
default music level, and reports the peak of the summed output.
"""
import os
import subprocess
import numpy as np

SR = 44100
A = os.environ.get('RACKSIDE_AUDIO_DIR') or os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'assets', 'audio')


def load(rel, ch=1):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(A, rel), '-f', 'f32le', '-ac', str(ch), '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64).reshape(-1, ch)


def events(seed=3, n=22):
    """Contacts of a 15-ball break: one huge first hit, then a cascade of fast clacks and cushions."""
    r = np.random.default_rng(seed)
    ev = [(0.0, 'strike', 1.0), (0.09, 'ball', 1700.0)]
    for _ in range(n):
        t = 0.09 + r.uniform(0.002, 0.3) ** 1.3 / 0.3 ** 0.3
        if r.random() < 0.25:
            ev.append((t, 'cushion', r.uniform(500, 1400)))
        else:
            ev.append((t, 'ball', r.uniform(300, 1700)))
    return sorted(ev)


def render(rules, ev, music, sfx_level=0.8, music_level=0.55):
    out = np.zeros(int(1.2 * SR))
    voices = []
    vi = [0]
    ball_times = []
    fx = sfx_level ** 1.4

    def vary():
        vi[0] = (vi[0] + 1) % 5
        return 1 + (vi[0] - 2) * (0.012 if rules == 'v7' else 0.018)

    def play(fid, gain, rate, cap, now):
        nonlocal voices
        voices = [v for v in voices if v[0] > now]
        fam = fid.split('-')[0]
        if sum(1 for v in voices if v[1] == fam) >= cap or len(voices) >= 14:
            return
        x = BUF[fid][:, 0]
        if rate != 1:
            x = np.interp(np.arange(0, len(x) - 1, rate), np.arange(len(x)), x)
        k = int(now * SR)
        seg = x[:len(out) - k] * gain * fx
        out[k:k + len(seg)] += seg
        voices.append((now + min(0.25, len(x) / SR), fam))

    for t, kind, val in ev:
        if kind == 'strike':
            p = val
            if rules == 'v7':
                play('cue-firm', 0.62 + p * 0.38, vary() * (0.985 if p > 0.85 else 1), 2, t)
            else:
                play('cue-firm', 0.75 + p * 0.25, vary(), 2, t)
        elif kind == 'ball':
            v = min(1, val / 1800)
            if rules == 'v7':
                ball_times = [b for b in ball_times if t - b < 0.04]
                crowd = 1 / (1 + 0.3 * len(ball_times))
                ball_times.append(t)
                fid = 'ball-soft' if v < 0.16 else ('ball-medium-a' if vi[0] % 2 else 'ball-medium-b') if v < 0.52 else ('ball-hard-a' if vi[0] % 2 else 'ball-hard-b')
                play(fid, min(1.0, 0.38 + 0.8 * v ** 0.8) * crowd, vary(), 4, t)
            else:
                fid = 'ball-soft' if v < 0.18 else ('ball-medium-a' if vi[0] % 2 else 'ball-medium-b') if v < 0.55 else ('ball-hard-a' if vi[0] % 2 else 'ball-hard-b')
                play(fid, 0.35 + v * 0.65, vary(), 4, t)
        else:
            v = min(1, val / 1600)
            if rules == 'v7':
                play('cushion-light' if v < 0.22 else ('cushion-a' if vi[0] % 2 else 'cushion-b'), 0.3 + v * 0.6, vary(), 3, t)
            else:
                play('cushion-light' if v < 0.25 else ('cushion-a' if vi[0] % 2 else 'cushion-b'), 0.35 + v * 0.65, vary(), 3, t)
    fx_only = out.copy()
    mus = music[:len(out)].mean(axis=1) * (music_level ** 1.6) * 0.8
    return fx_only, fx_only + mus


BUF = {}


def main():
    global BUF
    import sys
    for f in os.listdir(os.path.join(A, 'sfx')):
        BUF[f[:-4]] = load('sfx/' + f)
    music = load('music/chalk-lines.mp3', 2)[int(10 * SR):]
    rules = sys.argv[1] if len(sys.argv) > 1 else 'v7'
    worst = []
    for seed in range(12):
        fx, mix = render(rules, events(seed), music, sfx_level=float(sys.argv[2]) if len(sys.argv) > 2 else 0.8)
        pk = 20 * np.log10(np.max(np.abs(mix)) + 1e-12)
        fpk = 20 * np.log10(np.max(np.abs(fx)) + 1e-12)
        rms = 20 * np.log10(np.sqrt(np.mean(fx[:int(0.45 * SR)] ** 2)) + 1e-12)
        worst.append((pk, fpk, rms))
    w = np.array(worst)
    print(f"{rules}: break peak with music max {w[:,0].max():.1f} dBFS (mean {w[:,0].mean():.1f}); effects only max {w[:,1].max():.1f}; effects RMS first 450 ms mean {w[:,2].mean():.1f} dBFS; clipped runs {int((w[:,0] > 0).sum())}/12")


if __name__ == '__main__':
    main()
