"""Rackside instruments: every voice is synthesized from first principles (no samples).

Each function returns a mono float64 numpy array at SR. Callers place notes into a
circular stereo buffer (see score.Renderer).
"""
import numpy as np

SR = 44100


def mtof(m):
    return 440.0 * 2 ** ((m - 69) / 12.0)


def _t(n):
    return np.arange(n) / SR


def _release(env, dur, rel):
    """Apply a note-off release starting at `dur` seconds."""
    n = len(env)
    k = int(dur * SR)
    if k < n:
        tail = np.exp(-np.arange(n - k) / (rel * SR))
        env[k:] *= tail
    return env


def _onepole_lp(x, fc):
    from scipy.signal import lfilter
    a = np.exp(-2 * np.pi * fc / SR)
    return lfilter([1 - a], [1, -a], x)


def _bandpass(x, lo, hi, order=2):
    from scipy.signal import butter, sosfilt
    sos = butter(order, [lo, hi], btype='band', fs=SR, output='sos')
    return sosfilt(sos, x)


def _highpass(x, fc, order=2):
    from scipy.signal import butter, sosfilt
    sos = butter(order, fc, btype='high', fs=SR, output='sos')
    return sosfilt(sos, x)


def _lowpass(x, fc, order=2):
    from scipy.signal import butter, sosfilt
    sos = butter(order, fc, btype='low', fs=SR, output='sos')
    return sosfilt(sos, x)


# ---------------------------------------------------------------- electric piano
def epiano(midi, dur, vel, bright=1.0, rng=None):
    """FM electric piano (Rhodes-like): 1:1 modulator with decaying index, tine ping, hammer
    thunk and a velocity-driven asymmetric 'bark' (even harmonics) like a pickup driven hard."""
    f = mtof(midi)
    tail = 1.4
    n = int((dur + tail) * SR)
    t = _t(n)
    # decay time longer for low notes
    tau = 1.9 * (261.6 / f) ** 0.35
    env = (1 - np.exp(-t / 0.0022)) * np.exp(-t / tau)
    env = _release(env, dur, 0.13)
    idx = (0.6 + 2.1 * vel * bright) * np.exp(-t / 0.3) + 0.28 * bright
    mod = idx * np.sin(2 * np.pi * f * t)
    car = np.sin(2 * np.pi * f * t + mod)
    # slight detuned second operator for warmth
    car2 = np.sin(2 * np.pi * f * 1.0015 * t + 0.6 * mod)
    # tine: a short metallic partial, kept below the harsh band for high notes
    tf = f * 7.02 if f * 7.02 < 3800 else f * 3.51
    tine = (0.05 + 0.09 * vel) * bright * np.sin(2 * np.pi * tf * t) * np.exp(-t / 0.04)
    # hammer thunk: a damped mid resonance that gives each note a readable front on phone speakers
    thunk = 0.10 * vel * np.sin(2 * np.pi * min(1100.0, f * 3) * t) * np.exp(-t / 0.012)
    x = (0.72 * car + 0.28 * car2) * env + (tine + thunk) * (1 - np.exp(-t / 0.001))
    drive = 1.2 + 1.1 * vel * bright
    x = np.tanh(drive * (x + 0.18 * vel)) - np.tanh(drive * 0.18 * vel)  # asymmetric: even-order bark
    x = x / np.tanh(drive)
    x = x - _onepole_lp(x, 8)  # remove the DC the asymmetry adds
    # velocity-dependent low pass, opened up a little from the V6 build
    x = _onepole_lp(x, 4200 + 4200 * vel * bright)
    return x * (0.35 + 0.65 * vel)


# ---------------------------------------------------------------- bass
def bass(midi, dur, vel, rng=None):
    """Fingered upright-ish bass: sine plus harmonics with a pluck envelope, a finger-noise attack
    and a growl band around 600-900 Hz so the line reads on small speakers."""
    f = mtof(midi)
    tail = 0.25
    n = int((dur + tail) * SR)
    t = _t(n)
    env = (1 - np.exp(-t / 0.0035)) * np.exp(-t / 1.0)
    env = _release(env, dur, 0.06)
    h2 = 0.45 + 0.2 * vel
    x = (np.sin(2 * np.pi * f * t) + h2 * np.sin(4 * np.pi * f * t) * np.exp(-t / 0.6)
         + 0.22 * np.sin(6 * np.pi * f * t) * np.exp(-t / 0.3) + 0.10 * np.sin(8 * np.pi * f * t) * np.exp(-t / 0.15))
    # finger pluck: a short damped thump around 2x f
    pluck = 0.25 * vel * np.sin(2 * np.pi * f * 2.0 * t) * np.exp(-t / 0.018)
    x = (x + pluck) * env
    x = np.tanh(1.35 * x)
    rs = np.random.default_rng(int(midi * 1000 + vel * 997))
    finger = _bandpass(rs.standard_normal(n), 500, 1800) * np.exp(-t / 0.009) * 0.10 * vel
    # low-pass opens with velocity and closes as the note rings
    bright_part = _lowpass(x, 1500) * np.exp(-t / 0.25)
    x = _lowpass(x, 750) * 0.8 + 0.35 * bright_part + finger
    return x * (0.45 + 0.55 * vel)


# ---------------------------------------------------------------- drums
def kick(vel, rng):
    n = int(0.45 * SR)
    t = _t(n)
    f = 46 + 58 * np.exp(-t / 0.028)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * np.exp(-t / 0.15)
    click = _bandpass(rng.standard_normal(n), 900, 3000) * np.exp(-t / 0.004) * 0.22
    knock = np.sin(2 * np.pi * 150 * t) * np.exp(-t / 0.03) * 0.3
    return (x + click + knock) * (0.3 + 0.7 * vel)


def brush_swish(vel, rng, length=0.32):
    """Brush sweep: band-passed noise with a slow swell and decay, plus a soft tap on the head.
    The band wanders per stroke and tops out near 4.5 kHz so it stays smooth, not hissy."""
    n = int((length + 0.25) * SR)
    t = _t(n)
    lo = 700 + 300 * rng.random()
    hi = 3600 + 1000 * rng.random()
    noise = _lowpass(_bandpass(rng.standard_normal(n), lo, hi), 5000)
    env = (1 - np.exp(-t / 0.04)) * np.exp(-t / (length * 0.45))
    env *= 0.82 + 0.18 * np.sin(2 * np.pi * (7 + 4 * rng.random()) * t)
    tap = _bandpass(rng.standard_normal(n), 600, 2600) * np.exp(-t / 0.007) * 0.55
    body = np.sin(2 * np.pi * 200 * t) * np.exp(-t / 0.04) * 0.4
    x = noise * env * 0.6 + tap + body
    return x * (0.25 + 0.75 * vel) * 0.5


def brush_tick(vel, rng):
    n = int(0.12 * SR)
    t = _t(n)
    x = _bandpass(rng.standard_normal(n), 1800, 5200) * np.exp(-t / 0.016)
    x += _bandpass(rng.standard_normal(n), 500, 1500) * np.exp(-t / 0.005) * 0.4
    return x * (0.2 + 0.8 * vel) * 0.25


def shaker(vel, rng):
    n = int(0.12 * SR)
    t = _t(n)
    x = _lowpass(_bandpass(rng.standard_normal(n), 3000, 7500), 7000) * (1 - np.exp(-t / 0.008)) * np.exp(-t / 0.03)
    return x * (0.2 + 0.8 * vel) * 0.2


def conga(midi, vel, rng, slap=False):
    f = mtof(midi)
    n = int(0.5 * SR)
    t = _t(n)
    fb = f * (1 + 0.12 * np.exp(-t / 0.025))
    ph = 2 * np.pi * np.cumsum(fb) / SR
    x = np.sin(ph) * np.exp(-t / (0.12 if slap else 0.22))
    x += 0.35 * np.sin(ph * 1.5) * np.exp(-t / 0.06)
    hit = _bandpass(rng.standard_normal(n), 800, 4000) * np.exp(-t / (0.01 if slap else 0.004)) * (0.6 if slap else 0.25)
    return (x + hit) * (0.3 + 0.7 * vel) * 0.55


# ---------------------------------------------------------------- guitar (Karplus-Strong)
def guitar(midi, dur, vel, rng, muted=False):
    f = mtof(midi)
    total = int((dur + (0.15 if muted else 1.6)) * SR)
    N = max(2, int(round(SR / f)))
    f_act = SR / N
    init = rng.standard_normal(N)
    init = _onepole_lp(init, 1500 + 3500 * vel)  # pick brightness
    init -= init.mean()
    y = np.zeros(total + N + 1)
    y[1:N + 1] = init
    d = 0.985 if muted else 0.9975
    k = N + 1
    while k < len(y):
        end = min(k + N, len(y))
        a = y[k - N:end - N]
        b = y[k - N - 1:end - N - 1]
        y[k:end] = d * 0.5 * (a + b)
        k = end
    y = y[1:]
    # retune to the exact pitch
    r = f / f_act
    m = int(len(y) / r)
    y = np.interp(np.arange(m) * r, np.arange(len(y)), y)[:total]
    t = _t(len(y))
    env = np.ones(len(y))
    env = _release(env, dur, 0.03 if muted else 0.09)
    y = y * env * (1 - np.exp(-t / 0.0015))
    y = _lowpass(y, 2400 if muted else 4200)
    # body resonance
    y += 0.15 * _bandpass(y, 180, 420, 1)
    return y * (0.35 + 0.65 * vel) * 0.9


# ---------------------------------------------------------------- vibraphone
def vibes(midi, dur, vel, rng=None, motor=5.2):
    f = mtof(midi)
    tail = 1.8
    n = int((dur + tail) * SR)
    t = _t(n)
    p1 = np.sin(2 * np.pi * f * t) * np.exp(-t / 2.6)
    p2 = 0.2 * np.sin(2 * np.pi * f * 3.98 * t) * np.exp(-t / 0.55)
    p3 = 0.045 * np.sin(2 * np.pi * f * 9.9 * t) * np.exp(-t / 0.14)
    trem = 1 - 0.28 * (0.5 + 0.5 * np.sin(2 * np.pi * motor * t))
    x = (p1 * trem + p2 + p3) * (1 - np.exp(-t / 0.0015))
    env = _release(np.ones(n), dur, 0.35)
    x = x * env
    return _onepole_lp(x, 6500) * (0.3 + 0.7 * vel)
