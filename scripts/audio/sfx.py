"""Rackside sound effects, synthesized from first principles (modal resonators, filtered noise, FM).

Every effect starts on its first sample (no leading silence) and is scaled to a sample-peak
target in dBFS. Table sounds peak loudest (hard clack about -3 dBFS); interface sounds sit far lower.
"""
import numpy as np

import synth
from synth import SR, _t, _bandpass, _highpass, _lowpass

RNG_SEED = 777


def _modal(freqs, amps, taus, n):
    t = _t(n)
    x = np.zeros(n)
    for f, a, tau in zip(freqs, amps, taus):
        x += a * np.sin(2 * np.pi * f * t) * np.exp(-t / tau)
    return x


def _fade_out(x, ms=8):
    k = int(ms * SR / 1000)
    x = x.copy()
    x[-k:] *= np.linspace(1, 0, k) ** 2
    return x


def _onset(x):
    """Trim anything before the first audible sample so the effect starts instantly."""
    thr = 1e-3 * np.max(np.abs(x))
    i = int(np.argmax(np.abs(x) > thr))
    return x[i:]


# ---------------------------------------------------------------- table sounds
def ball_clack(rng, hard=0.6, variant=0):
    """Two phenolic resin balls: very short click, bright modal ring, small low knock."""
    n = int(0.16 * SR)
    t = _t(n)
    shift = 1 + 0.03 * variant
    click = _lowpass(_highpass(rng.standard_normal(n), 3000), 11000) * np.exp(-t / (0.0008 + 0.0005 * (1 - hard)))
    ring = _modal([2350 * shift, 3920 * shift, 5480 * shift, 7300 * shift],
                  [1.0, 0.7, 0.45, 0.25 * hard], [0.02, 0.013, 0.009, 0.006], n)
    knock = np.sin(2 * np.pi * 820 * shift * t) * np.exp(-t / 0.006) * 0.5
    x = 0.45 * click + 0.8 * ring + knock * (0.7 + 0.3 * (1 - hard))
    if hard < 0.4:
        x = _lowpass(x, 5200)
    return _fade_out(x)


def cue_tip(rng, firm=0.5):
    """Leather tip on the cue ball: a dull, woody tock with a little chalk scuff."""
    n = int(0.14 * SR)
    t = _t(n)
    tock = _modal([1150, 1720, 2600], [1.0, 0.5, 0.3 * firm], [0.009, 0.006, 0.004], n)
    thud = np.sin(2 * np.pi * 310 * t) * np.exp(-t / 0.012) * 0.6
    scuff = _bandpass(rng.standard_normal(n), 1500, 5000) * np.exp(-t / 0.003) * (0.4 + 0.5 * firm)
    x = tock + thud + scuff
    return _fade_out(_lowpass(x, 3500 + 3000 * firm))


def cushion(rng, f=180, light=False):
    """Ball into a rubber cushion: a padded thump with a dull wooden rail knock."""
    n = int(0.22 * SR)
    t = _t(n)
    fb = f * (1 + 0.25 * np.exp(-t / 0.01))
    thump = np.sin(2 * np.pi * np.cumsum(fb) / SR) * np.exp(-t / (0.03 if light else 0.045))
    rail = _modal([620, 1040], [0.35, 0.18], [0.02, 0.012], n)
    pad = _lowpass(rng.standard_normal(n), 1200) * np.exp(-t / 0.004) * 0.6
    x = thump + rail + pad
    return _fade_out(_lowpass(x, 2200 if light else 3000))


def jaw(rng):
    """Ball rattling in the jaws: two quick rail knocks and a short cushion bump."""
    n = int(0.35 * SR)
    x = np.zeros(n)
    for start, g in [(0, 1.0), (0.055, 0.75), (0.12, 0.45)]:
        k = int(start * SR)
        c = cushion(rng, 200 + 40 * g, light=True) * g
        c = c[:n - k]
        x[k:k + len(c)] += c
        knock = ball_clack(rng, 0.25, 2)[:n - k] * 0.25 * g
        x[k:k + len(knock)] += knock
    return _fade_out(x)


def pocket(rng, kind='drop'):
    """Ball into the pocket: a soft lip tap, a leather-pocket thud, then a short settle."""
    n = int((0.55 if kind != 'short' else 0.3) * SR)
    t = _t(n)
    x = np.zeros(n)
    lip = cushion(rng, 220, light=True)[:n] * 0.45
    x[:len(lip)] += lip
    k = int(0.035 * SR)
    tt = t[:n - k]
    f0 = 95 if kind == 'eight' else 120
    thud = np.sin(2 * np.pi * np.cumsum(f0 * (1 + 0.5 * np.exp(-tt / 0.012))) / SR) * np.exp(-tt / (0.09 if kind == 'eight' else 0.06))
    leather = _lowpass(rng.standard_normal(len(tt)), 900) * np.exp(-tt / 0.02) * 0.5
    x[k:] += thud + leather
    if kind != 'short':
        for s, g in [(0.16, 0.22), (0.24, 0.12), (0.3, 0.07)]:
            j = int(s * SR)
            c = ball_clack(rng, 0.2, 3)[:n - j] * g
            x[j:j + len(c)] += _lowpass(c, 3000)
    if kind == 'eight':
        boom = np.sin(2 * np.pi * 62 * tt) * np.exp(-tt / 0.16) * 0.55
        x[k:] += boom
    return _fade_out(x, 20)


# ---------------------------------------------------------------- interface sounds
def ui_blip(freq, dur=0.07, bright=0.5):
    n = int(dur * SR)
    t = _t(n)
    mod = (1.2 * bright) * np.exp(-t / 0.02) * np.sin(2 * np.pi * freq * 2 * t)
    x = np.sin(2 * np.pi * freq * t + mod) * np.exp(-t / (dur * 0.35))
    return _fade_out(x * (1 - np.exp(-t / 0.0005)), 6)


def ui_confirm():
    a = ui_blip(880, 0.08, 0.6)
    b = ui_blip(1318.5, 0.14, 0.5)
    x = np.zeros(int(0.06 * SR) + len(b))
    x[:len(a)] += a
    x[int(0.06 * SR):] += b * 0.9
    return x


def ui_back():
    a = ui_blip(740, 0.07, 0.4)
    b = ui_blip(554.4, 0.1, 0.35)
    x = np.zeros(int(0.05 * SR) + len(b))
    x[:len(a)] += a
    x[int(0.05 * SR):] += b * 0.85
    return x


def ui_toggle(rng):
    n = int(0.05 * SR)
    t = _t(n)
    click = _bandpass(rng.standard_normal(n), 1800, 6000) * np.exp(-t / 0.002)
    tone = np.sin(2 * np.pi * 1600 * t) * np.exp(-t / 0.008) * 0.5
    return _fade_out(click + tone, 4)


def foul():
    """Two low, slightly detuned soft tones falling: clear but not punishing."""
    n = int(0.42 * SR)
    t = _t(n)
    f = np.where(t < 0.16, 330, 262)
    ph = 2 * np.pi * np.cumsum(f) / SR
    env = np.where(t < 0.16, np.exp(-t / 0.08), np.exp(-(t - 0.16) / 0.1)) * (1 - np.exp(-np.mod(t, 0.16) / 0.003))
    x = (np.sin(ph) + 0.3 * np.sin(2 * ph) + 0.12 * np.sin(3 * ph * 1.003)) * env
    return _fade_out(_lowpass(x, 2500), 10)


def clock():
    """Shot-clock tick: a short woodblock."""
    n = int(0.08 * SR)
    x = _modal([1800, 2950, 4600], [1, 0.4, 0.15], [0.012, 0.007, 0.004], n)
    return _fade_out(x, 5)


def invalid():
    n = int(0.16 * SR)
    t = _t(n)
    x = (np.sin(2 * np.pi * 196 * t) + 0.5 * np.sin(2 * np.pi * 207.7 * t)) * np.exp(-t / 0.05)
    x += 0.4 * np.sin(2 * np.pi * 392 * t) * np.exp(-t / 0.03)
    return _fade_out(_lowpass(x * (1 - np.exp(-t / 0.001)), 1800), 6)


# ---------------------------------------------------------------- musical stingers
def _mix(parts, total):
    x = np.zeros(int(total * SR))
    for t0, sig in parts:
        k = int(t0 * SR)
        s = sig[:len(x) - k]
        x[k:k + len(s)] += s
    return x


def win():
    """The title motif (C5 A4 Bb4 D5 C5) on EP over Fmaj9, vibes doubling the last note."""
    beat = 0.2
    parts = [(0, synth.epiano(m, 1.6, 0.5, 0.8) * 0.5) for m in (53, 57, 60, 64)]
    for i, (m, d) in enumerate([(72, 0.5), (69, 0.5), (70, 1), (74, 1.5), (72, 3)]):
        on = sum([0.5, 0.5, 1, 1.5][:i]) * beat
        parts.append((on, synth.epiano(m, d * beat, 0.75, 1.0)))
    parts.append((4 * beat - 0.004, synth.vibes(84, 0.6, 0.55) * 0.5))
    return _fade_out(_mix(parts, 2.4), 120)


def loss():
    """A gentle descending close: Dm9 down to Bbmaj7, EP only."""
    parts = []
    for i, ch in enumerate([(62, 65, 69, 72), (58, 62, 65, 69)]):
        for k, m in enumerate(ch):
            parts.append((i * 0.42 + k * 0.012, synth.epiano(m, 0.38 if i == 0 else 1.0, 0.45, 0.6) * 0.5))
    parts.append((0.0, synth.bass(38, 0.4, 0.5) * 0.7))
    parts.append((0.42, synth.bass(34, 1.0, 0.5) * 0.7))
    return _fade_out(_mix(parts, 2.0), 150)


def unlock():
    """Rising vibraphone arpeggio with a soft EP bed."""
    parts = [(i * 0.075, synth.vibes(m, 0.5, 0.6) * 0.8) for i, m in enumerate((69, 72, 76, 79, 84))]
    parts += [(0.3, synth.epiano(m, 0.8, 0.4, 0.6) * 0.35) for m in (60, 64, 67, 71)]
    return _fade_out(_mix(parts, 1.6), 150)


def cup_title():
    """Cup win: brushed swell, Fmaj9 on EP, the motif in full, vibes resolve an octave up."""
    rng = np.random.default_rng(RNG_SEED + 9)
    beat = 0.22
    parts = [(0, synth.brush_swish(0.8, rng, 0.5) * 0.6), (0, synth.kick(0.6, rng) * 0.5)]
    parts += [(0, synth.bass(41, 2.6, 0.7) * 0.7)]
    parts += [(k * 0.01, synth.epiano(m, 2.6, 0.55, 0.8) * 0.45) for k, m in enumerate((57, 60, 64, 67))]
    on = 0.0
    for m, d in [(72, 0.5), (69, 0.5), (70, 1), (74, 1.5), (77, 4)]:
        parts.append((on, synth.epiano(m, d * beat, 0.8, 1.0)))
        on += d * beat
    for i, m in enumerate((77, 81, 84, 88)):
        parts.append((3.5 * beat + i * 0.08, synth.vibes(m, 1.2, 0.55) * 0.45))
    return _fade_out(_mix(parts, 3.4), 200)


# ---------------------------------------------------------------- registry: id -> (builder, peak dBFS)
def build_all():
    rng = np.random.default_rng(RNG_SEED)
    fx = [
        ('cue-soft', lambda: cue_tip(rng, 0.2), -12),
        ('cue-medium', lambda: cue_tip(rng, 0.5), -8),
        ('cue-firm', lambda: cue_tip(rng, 0.9), -5),
        ('ball-soft', lambda: ball_clack(rng, 0.25, 0), -10),
        ('ball-medium-a', lambda: ball_clack(rng, 0.55, 0), -6),
        ('ball-medium-b', lambda: ball_clack(rng, 0.55, 1), -6.5),
        ('ball-hard-a', lambda: ball_clack(rng, 0.95, 0), -3),
        ('ball-hard-b', lambda: ball_clack(rng, 0.9, -1), -3.3),
        ('cushion-a', lambda: cushion(rng, 175), -8),
        ('cushion-b', lambda: cushion(rng, 195), -8.5),
        ('cushion-light', lambda: cushion(rng, 210, light=True), -14),
        ('jaw', lambda: jaw(rng), -7),
        ('pocket-drop', lambda: pocket(rng, 'drop'), -8),
        ('pocket-short', lambda: pocket(rng, 'short'), -10),
        ('pocket-eight', lambda: pocket(rng, 'eight'), -6),
        ('ui-select', lambda: ui_blip(1046.5, 0.06, 0.5), -18),
        ('ui-confirm', ui_confirm, -16),
        ('ui-back', ui_back, -18),
        ('ui-toggle', lambda: ui_toggle(rng), -19),
        ('foul', foul, -11),
        ('clock', clock, -15),
        ('invalid', invalid, -15),
        ('win', win, -6),
        ('loss', loss, -9),
        ('unlock', unlock, -8),
        ('cup-title', cup_title, -5),
    ]
    out = []
    for fid, fn, peak in fx:
        x = _onset(fn())
        x = x / (np.max(np.abs(x)) + 1e-12) * 10 ** (peak / 20)
        out.append((fid, x, peak))
    return out
