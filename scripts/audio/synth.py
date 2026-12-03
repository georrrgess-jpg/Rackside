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


# ================================================================ V9 "late night" palette
# Softer voices for the calmer V9 score. The V7 voices above are kept unchanged because the
# table effects are built from them.

def _lp2(x, fc):
    return _lowpass(x, min(fc, SR * 0.45), 2)


def felt_ep(midi, dur, vel, tone=0.6, detune=0.0):
    """Felt-damped electric piano: two-operator FM with a low, quickly settling index (round,
    bell-free), a faint tine kept under 1.6 kHz, a soft felt thump and a gentle two-pole low pass
    that opens only a little with velocity. No asymmetric bark: the tone stays mellow when played hard."""
    f = mtof(midi) * 2 ** (detune / 1200)
    tail = 1.8
    n = int((dur + tail) * SR)
    t = _t(n)
    tau = 2.4 * (261.6 / f) ** 0.4
    env = (1 - np.exp(-t / 0.006)) * np.exp(-t / tau)
    env = _release(env, dur, 0.32)
    idx = (0.6 + 1.1 * vel * tone) * np.exp(-t / 0.28) + 0.42 + 0.16 * tone
    mod = idx * np.sin(2 * np.pi * f * t)
    car = np.sin(2 * np.pi * f * t + mod)
    car2 = np.sin(2 * np.pi * f * 1.0011 * t + 0.5 * mod)
    tf = f * 7.0
    while tf > 1600:
        tf /= 2
    tine = (0.012 + 0.025 * vel) * tone * np.sin(2 * np.pi * tf * t) * np.exp(-t / 0.05)
    felt = 0.05 * vel * np.sin(2 * np.pi * min(420.0, f * 1.5) * t) * np.exp(-t / 0.018)
    x = (0.7 * car + 0.3 * car2) * env + (tine + felt) * (1 - np.exp(-t / 0.002))
    x = np.tanh(1.1 * x) / np.tanh(1.1)  # symmetric and light: warmth, not bark
    x = _lp2(x, 1900 + 2200 * vel * tone + 0.8 * f)
    # a breath of tremolo, like a Suitcase amp turned almost off
    x *= 1 - 0.06 * (0.5 + 0.5 * np.sin(2 * np.pi * 4.2 * t + midi))
    return x * (0.38 + 0.62 * vel)


def round_bass(midi, dur, vel, rng=None):
    """Warm, round finger bass: fundamental with a soft 2nd and 3rd harmonic (so the line still
    reads on phone speakers around 100-300 Hz), a gentle thumb attack and no growl band."""
    f = mtof(midi)
    tail = 0.35
    n = int((dur + tail) * SR)
    t = _t(n)
    env = (1 - np.exp(-t / 0.008)) * np.exp(-t / 1.6)
    env = _release(env, dur, 0.09)
    x = (0.85 * np.sin(2 * np.pi * f * t) + 0.46 * np.sin(4 * np.pi * f * t) * np.exp(-t / 1.0)
         + 0.17 * np.sin(6 * np.pi * f * t) * np.exp(-t / 0.45) + 0.05 * np.sin(8 * np.pi * f * t) * np.exp(-t / 0.2))
    thumb = 0.10 * vel * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t / 0.03)
    x = np.tanh(1.1 * (x + thumb) * env)
    x = _lp2(x, 600 + 300 * vel)
    return x * (0.5 + 0.5 * vel)


def soft_kick(vel, rng):
    """Muted, dusty kick: a short pitch-dropping sine with a felt-beater knock, no click."""
    n = int(0.42 * SR)
    t = _t(n)
    f = 48 + 42 * np.exp(-t / 0.03)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = 0.8 * np.sin(ph) * np.exp(-t / 0.15)
    knock = np.sin(2 * np.pi * 118 * t) * np.exp(-t / 0.035) * 0.4
    thud = _lp2(rng.standard_normal(n), 600) * np.exp(-t / 0.006) * 0.12
    return np.tanh(1.2 * (x + knock + thud)) * (0.3 + 0.7 * vel)


def rim(vel, rng):
    """Cross-stick: a few woody modes under 2 kHz with a short low-passed tick."""
    n = int(0.16 * SR)
    t = _t(n)
    x = (np.sin(2 * np.pi * 510 * t) * np.exp(-t / 0.028) * 0.8 + np.sin(2 * np.pi * 1180 * t) * np.exp(-t / 0.014) * 0.32
         + np.sin(2 * np.pi * 1730 * t) * np.exp(-t / 0.007) * 0.1)
    tick = _lp2(_highpass(rng.standard_normal(n), 400), 2200) * np.exp(-t / 0.004) * 0.3
    return _lp2(x + tick, 2400) * (0.2 + 0.8 * vel) * 0.45


def soft_snare(vel, rng):
    """Brushed, dampened snare for the head-nod cues: low-passed noise and a 185 Hz body."""
    n = int(0.3 * SR)
    t = _t(n)
    noise = _lp2(_bandpass(rng.standard_normal(n), 250, 3200), 3000) * (1 - np.exp(-t / 0.004)) * np.exp(-t / 0.09)
    body = np.sin(2 * np.pi * 185 * t) * np.exp(-t / 0.05) * 0.5
    return (noise * 0.7 + body) * (0.2 + 0.8 * vel) * 0.42


def soft_hat(vel, rng, open_=False):
    """Very quiet closed hat: band-limited noise kept mostly above the 2-5 kHz band and short."""
    n = int((0.25 if open_ else 0.08) * SR)
    t = _t(n)
    x = _lp2(_highpass(rng.standard_normal(n), 5200, 2), 10000) * (1 - np.exp(-t / 0.0015)) * np.exp(-t / (0.09 if open_ else 0.022))
    return x * (0.2 + 0.8 * vel) * 0.16


def soft_brush(vel, rng, length=0.45):
    """Slow brush sweep, darker than the V7 swish: noise between 400 Hz and 2.8 kHz with a swell."""
    n = int((length + 0.3) * SR)
    t = _t(n)
    lo = 380 + 200 * rng.random()
    hi = 2400 + 600 * rng.random()
    noise = _lp2(_bandpass(rng.standard_normal(n), lo, hi), 3200)
    env = (1 - np.exp(-t / 0.07)) * np.exp(-t / (length * 0.5))
    env *= 0.85 + 0.15 * np.sin(2 * np.pi * (5 + 3 * rng.random()) * t)
    return noise * env * (0.25 + 0.75 * vel) * 0.3


def shaker_soft(vel, rng):
    n = int(0.1 * SR)
    t = _t(n)
    x = _lp2(_bandpass(rng.standard_normal(n), 4500, 9000), 8000) * (1 - np.exp(-t / 0.01)) * np.exp(-t / 0.028)
    return x * (0.2 + 0.8 * vel) * 0.1


def conga_soft(midi, vel, rng):
    f = mtof(midi)
    n = int(0.45 * SR)
    t = _t(n)
    fb = f * (1 + 0.08 * np.exp(-t / 0.03))
    ph = 2 * np.pi * np.cumsum(fb) / SR
    x = np.sin(ph) * np.exp(-t / 0.2) + 0.25 * np.sin(ph * 1.5) * np.exp(-t / 0.05)
    hit = _lp2(rng.standard_normal(n), 1800) * np.exp(-t / 0.004) * 0.15
    return (x + hit) * (0.3 + 0.7 * vel) * 0.4


def guitar_soft(midi, dur, vel, rng):
    """Clean jazz guitar, thumb-picked: Karplus-Strong with a dark initial burst and a gentle low pass."""
    f = mtof(midi)
    total = int((dur + 1.4) * SR)
    N = max(2, int(round(SR / f)))
    f_act = SR / N
    init = _onepole_lp(rng.standard_normal(N), 700 + 1200 * vel)
    init -= init.mean()
    y = np.zeros(total + N + 1)
    y[1:N + 1] = init
    k = N + 1
    while k < len(y):
        end = min(k + N, len(y))
        y[k:end] = 0.9968 * 0.5 * (y[k - N:end - N] + y[k - N - 1:end - N - 1])
        k = end
    y = y[1:]
    r = f / f_act
    y = np.interp(np.arange(int(len(y) / r)) * r, np.arange(len(y)), y)[:total]
    t = _t(len(y))
    env = _release(np.ones(len(y)), dur, 0.15) * (1 - np.exp(-t / 0.003))
    y = _lp2(y * env, 2400)
    y += 0.18 * _bandpass(y, 150, 380, 1)
    return y * (0.35 + 0.65 * vel) * 0.9


def vibes_soft(midi, dur, vel, rng=None, motor=3.4):
    """Vibraphone with soft yarn mallets: the 4x bar partial lowered and the 10x one removed, a slower motor."""
    f = mtof(midi)
    n = int((dur + 2.2) * SR)
    t = _t(n)
    p1 = np.sin(2 * np.pi * f * t) * np.exp(-t / 2.8)
    p2 = 0.09 * np.sin(2 * np.pi * f * 3.98 * t) * np.exp(-t / 0.4)
    trem = 1 - 0.2 * (0.5 + 0.5 * np.sin(2 * np.pi * motor * t))
    x = (p1 * trem + p2) * (1 - np.exp(-t / 0.004))
    x = x * _release(np.ones(n), dur, 0.5)
    return _lp2(x, 3200) * (0.3 + 0.7 * vel)


def warm_pad(midi, dur, vel, rng=None):
    """Soft analogue-style pad: two detuned band-limited saws (additive, harmonics below 2.2 kHz
    weighted 1/n^1.4), slow attack and release, for long held colour under the keys."""
    f = mtof(midi)
    n = int((dur + 1.6) * SR)
    t = _t(n)
    x = np.zeros(n)
    for det in (-5.0, 5.0):
        fd = f * 2 ** (det / 1200)
        h = 1
        while h * fd < 2200 and h <= 24:
            x += np.sin(2 * np.pi * h * fd * t + h * 0.7 + det) / h ** 1.4
            h += 1
    env = (1 - np.exp(-t / 0.7))
    env = _release(env, dur, 0.9)
    x = _lp2(x * env, 1400)
    return x * (0.3 + 0.7 * vel) * 0.35


def tape_air(L, seed, level_db=-52.0):
    """A loop-length stereo bed of soft tape hiss and room tone, shaped in the frequency domain
    so it is exactly periodic over the loop (no seam). Pink-ish, 150 Hz to 6 kHz, no crackle."""
    rng = np.random.default_rng(seed)
    f = np.fft.rfftfreq(L, 1 / SR)
    shape = 1 / np.sqrt(np.maximum(f, 20) / 1000)
    shape *= 1 / (1 + (150 / np.maximum(f, 1)) ** 4) / (1 + (f / 6000) ** 4)
    out = np.zeros((L, 2))
    common = rng.standard_normal(len(f)) + 1j * rng.standard_normal(len(f))
    for ch in range(2):
        own = rng.standard_normal(len(f)) + 1j * rng.standard_normal(len(f))
        spec = (0.6 * common + 0.4 * own) * shape
        out[:, ch] = np.fft.irfft(spec, n=L)
    # slow, loop-periodic breathing of the bed (about a 9 s cycle)
    k = max(1, round(L / SR / 9))
    ph = 2 * np.pi * k * np.arange(L) / L
    out *= (1 + 0.15 * np.sin(ph))[:, None]
    rms = np.sqrt(np.mean(out ** 2))
    return out / rms * 10 ** (level_db / 20)
