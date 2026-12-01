"""The Rackside score: six original arrangements written as data and rendered note by note.

Times are in 4/4 bars and quarter-note beats. Every track is rendered into a circular buffer
whose length is exactly the loop, so tails wrap onto the start and the loop seam is continuous.
"""
import numpy as np

import synth
from synth import SR

QUAL = {
    'maj7': [0, 4, 7, 11],
    'm7': [0, 3, 7, 10],
    '7': [0, 4, 7, 10],
    'm7b5': [0, 3, 6, 10],
    'sus': [0, 5, 7, 10],
    'mmaj7': [0, 3, 7, 11],
}


class Ch:
    """A chord: bass root (MIDI), quality for bass lines, and the EP voicing."""

    def __init__(self, root, qual, voicing):
        self.root = root
        self.qual = qual
        self.v = list(voicing)

    def tone(self, i):
        iv = QUAL[self.qual]
        return self.root + iv[i % 4] + 12 * (i // 4)


# ---------------------------------------------------------------- rhythm vocabularies
COMP = {
    'pad': [(0, 3.9, 0.8)],
    'half': [(0, 1.9, 0.85), (2, 1.9, 0.72)],
    'charleston': [(0, 1.3, 0.9), (1.5, 2.3, 0.78)],
    'neo': [(0, 0.9, 0.85), (1.5, 0.45, 0.66), (2.5, 1.4, 0.8)],
    'anticip': [(0, 2.4, 0.85), (3.5, 0.45, 0.68)],
    'sparse': [(0.5, 1.4, 0.7), (2.5, 1.4, 0.62)],
}


class Track:
    def __init__(self, tid, bpm, bars, seed, swing=0.6, s16=0.0):
        self.id = tid
        self.bpm = bpm
        self.bars = bars
        self.beat = 60.0 / bpm
        self.L = int(round(bars * 4 * self.beat * SR))
        self.loop_seconds = self.L / SR
        self.dry = np.zeros((self.L, 2))
        self.send = np.zeros((self.L, 2))
        self.rng = np.random.default_rng(seed)
        self.swing = swing
        self.s16 = s16
        self.dyn = 1.0

    # timing ---------------------------------------------------------------
    def time(self, bar, beat):
        whole = np.floor(beat)
        frac = beat - whole
        if abs(frac - 0.5) < 1e-6:
            frac = self.swing
        elif abs(frac - 0.25) < 1e-6 or abs(frac - 0.75) < 1e-6:
            frac = frac + self.s16
        return (bar * 4 + whole + frac) * self.beat

    def hum(self, sd=0.006):
        return float(self.rng.normal(0, sd))

    def hv(self, v, sd=0.07):
        return float(np.clip(v * (1 + self.rng.normal(0, sd)), 0.05, 1.0))

    # placement ------------------------------------------------------------
    def place(self, sig, t, pan, gain, send, autopan=0.0):
        n = len(sig)
        start = int(round(t * SR)) % self.L
        g = gain * self.dyn
        if autopan:
            tt = (start + np.arange(n)) / SR
            p = np.clip(pan + autopan * np.sin(2 * np.pi * 4.6 * tt), -1, 1)
        else:
            p = np.full(n, pan)
        ang = (p + 1) * np.pi / 4
        st = np.stack([sig * np.cos(ang), sig * np.sin(ang)], axis=1) * g
        self._add(self.dry, start, st)
        if send:
            self._add(self.send, start, st * send)

    def _add(self, buf, start, st):
        n = len(st)
        pos = 0
        while pos < n:
            i = (start + pos) % self.L
            k = min(n - pos, self.L - i)
            buf[i:i + k] += st[pos:pos + k]
            pos += k

    # instruments ----------------------------------------------------------
    def ep_chord(self, bar, beat, ch, dur, vel, gain=0.2, bright=0.8, voicing=None):
        notes = voicing if voicing is not None else ch.v
        t0 = self.time(bar, beat) + self.hum()
        for k, m in enumerate(sorted(notes)):
            v = self.hv(vel)
            sig = synth.epiano(m, dur * self.beat, v, bright=bright)
            self.place(sig, t0 + k * 0.006 + abs(self.hum(0.002)), -0.12, gain, 0.18, autopan=0.22)

    def lead(self, bar, beat, m, dur, vel, gain=0.3, inst='ep', pan=0.05, bright=1.0):
        t0 = self.time(bar, beat) + self.hum(0.005)
        v = self.hv(vel, 0.05)
        if inst == 'ep':
            sig = synth.epiano(m, dur * self.beat, v, bright=bright)
            self.place(sig, t0, pan, gain, 0.26, autopan=0.08)
        elif inst == 'vibes':
            sig = synth.vibes(m, dur * self.beat, v)
            self.place(sig, t0, -0.35, gain, 0.32)
        elif inst == 'guitar':
            sig = synth.guitar(m, dur * self.beat, v, self.rng)
            self.place(sig, t0, 0.42, gain, 0.22)

    def bass_note(self, bar, beat, m, dur, vel, gain=0.55):
        while m < 31:
            m += 12
        while m > 52:
            m -= 12
        sig = synth.bass(m, dur * self.beat, self.hv(vel, 0.05))
        self.place(sig, self.time(bar, beat) + self.hum(0.004), 0.0, gain, 0.04)

    def kick(self, bar, beat, vel, gain=0.5):
        self.place(synth.kick(self.hv(vel), self.rng), self.time(bar, beat) + self.hum(0.003), 0.0, gain, 0.05)

    def swish(self, bar, beat, vel, gain=0.5, length=0.32):
        self.place(synth.brush_swish(self.hv(vel), self.rng, length), self.time(bar, beat) + self.hum(0.006), 0.18, gain, 0.12)

    def tick(self, bar, beat, vel, gain=0.5):
        self.place(synth.brush_tick(self.hv(vel), self.rng), self.time(bar, beat) + self.hum(0.005), 0.35, gain, 0.1)

    def shake(self, bar, beat, vel, gain=0.35):
        self.place(synth.shaker(self.hv(vel), self.rng), self.time(bar, beat) + self.hum(0.004), 0.5, gain, 0.1)

    def conga(self, bar, beat, m, vel, slap=False, gain=0.42):
        self.place(synth.conga(m, self.hv(vel), self.rng, slap), self.time(bar, beat) + self.hum(0.004), -0.3, gain, 0.12)

    def gtr_stab(self, bar, beat, notes, dur, vel, gain=0.2):
        t0 = self.time(bar, beat) + self.hum(0.004)
        for k, m in enumerate(sorted(notes)):
            sig = synth.guitar(m, dur * self.beat, self.hv(vel), self.rng, muted=True)
            self.place(sig, t0 + k * 0.008, 0.42, gain, 0.16)


# ---------------------------------------------------------------- section helpers
def comp(tr, bar0, prog, pattern, vel, gain=0.2, bright=0.8):
    for b, chords in enumerate(prog):
        if len(chords) == 1:
            for beat, dur, vf in COMP[pattern]:
                tr.ep_chord(bar0 + b, beat, chords[0], dur, vel * vf, gain, bright)
        else:
            for k, ch in enumerate(chords):
                tr.ep_chord(bar0 + b, 2 * k, ch, 1.8, vel * (0.85 if k == 0 else 0.75), gain, bright)


def bassline(tr, bar0, prog, style, vel=0.8, gain=0.55, next_root=None):
    flat = []
    for b, chords in enumerate(prog):
        span = 4 / len(chords)
        for k, ch in enumerate(chords):
            flat.append((bar0 + b, k * span, span, ch))
    for i, (bar, beat, span, ch) in enumerate(flat):
        nxt = flat[i + 1][3].root if i + 1 < len(flat) else (next_root if next_root is not None else ch.root)
        r = ch.root
        approach = nxt + (1 if tr.rng.random() < 0.5 else -1)
        if style == 'whole':
            tr.bass_note(bar, beat, r, span - 0.1, vel, gain)
        elif style == 'half':
            tr.bass_note(bar, beat, r, span / 2 - 0.1, vel, gain)
            tr.bass_note(bar, beat + span / 2, ch.tone(2) if span == 4 else r, span / 2 - 0.1, vel * 0.85, gain)
        elif style == 'two':
            tr.bass_note(bar, beat, r, 1.8, vel, gain)
            if span == 4:
                tr.bass_note(bar, beat + 2, ch.tone(2), 1.4, vel * 0.85, gain)
                if tr.rng.random() < 0.5:
                    tr.bass_note(bar, beat + 3.5, approach, 0.45, vel * 0.7, gain)
        elif style == 'walk':
            if span == 4:
                mid = [ch.tone(1), ch.tone(2)] if tr.rng.random() < 0.5 else [ch.tone(2), ch.tone(3) - 12 if ch.tone(3) - 12 > r - 5 else ch.tone(1)]
                notes = [r] + mid + [approach]
            else:
                notes = [r, approach]
            for k, m in enumerate(notes):
                tr.bass_note(bar, beat + k, m, 0.92, vel * (1.0 if k == 0 else 0.82), gain)
        elif style == 'pulse':
            for k in range(int(span)):
                tr.bass_note(bar, beat + k, r, 0.45, vel * (0.9 if k == 0 else 0.7), gain)
        elif style == 'drive':
            pat = [(0, r, 1.0), (0.5, r, 0.55), (1, ch.tone(2), 0.75), (1.5, r, 0.5), (2, r + 12, 0.85), (2.5, ch.tone(3), 0.55), (3, ch.tone(2), 0.75), (3.5, approach, 0.6)]
            for off, m, vf in pat:
                if off < span:
                    tr.bass_note(bar, beat + off, m, 0.42, vel * vf, gain)
        elif style == 'sync':
            pat = [(0, r, 0.7, 1.0), (0.75, r, 0.22, 0.6), (1.5, r + 12, 0.4, 0.7), (2, ch.tone(2), 0.45, 0.8), (2.75, r, 0.22, 0.6), (3.5, approach, 0.4, 0.7)]
            for off, m, d, vf in pat:
                if off < span:
                    tr.bass_note(bar, beat + off, m, d, vel * vf, gain)


def drums(tr, bar0, bars, style, vel=0.8):
    for b in range(bars):
        bar = bar0 + b
        if style == 'brushes' or style == 'brushes_kick':
            tr.swish(bar, 1, vel * 0.85)
            tr.swish(bar, 3, vel * 0.9)
            for beat, v in [(0, 0.55), (1, 0.7), (1.5, 0.45), (2, 0.55), (3, 0.7), (3.5, 0.45)]:
                tr.tick(bar, beat, vel * v)
            if style == 'brushes_kick':
                tr.kick(bar, 0, vel * 0.55)
                if b % 2 == 1:
                    tr.kick(bar, 2.5, vel * 0.35)
        elif style == 'swish24':
            tr.swish(bar, 1, vel * 0.6, gain=0.42)
            tr.swish(bar, 3, vel * 0.65, gain=0.42)
        elif style == 'drive':
            for beat in range(4):
                tr.swish(bar, beat, vel * (0.55 if beat % 2 == 0 else 0.8), length=0.22)
            for k in range(8):
                tr.tick(bar, k * 0.5, vel * (0.6 if k % 2 == 0 else 0.4))
            tr.kick(bar, 0, vel * 0.7)
            tr.kick(bar, 2, vel * 0.55)
            if b % 2 == 1:
                tr.kick(bar, 3.5, vel * 0.35)
        elif style == 'groove':
            tr.kick(bar, 0, vel * 0.7)
            tr.kick(bar, 2.5, vel * 0.5)
            if b % 2 == 1:
                tr.kick(bar, 3.75, vel * 0.35)
            tr.swish(bar, 1, vel * 0.6, length=0.18)
            tr.swish(bar, 3, vel * 0.65, length=0.18)
            for k in range(16):
                tr.shake(bar, k * 0.25, vel * (0.55 if k % 2 == 0 else 0.35))
            perc(tr, bar, vel)
        elif style == 'perc':
            perc(tr, bar, vel * 0.8)
        elif style == 'kick1':
            tr.kick(bar, 0, vel * 0.45)


def perc(tr, bar, vel):
    for beat, m, slap, v in [(0.5, 52, False, 0.6), (1.75, 59, True, 0.45), (2.5, 52, False, 0.55), (3, 57, False, 0.4), (3.5, 59, True, 0.4)]:
        tr.conga(bar, beat, m, vel * v, slap)


def melody(tr, bar0, notes, inst='ep', gain=0.3, transpose=0, bright=1.0, pan=0.05):
    for (bar, beat, m, dur, vel) in notes:
        tr.lead(bar0 + bar, beat, m + transpose, dur, vel, gain, inst, pan, bright)


# ---------------------------------------------------------------- the title motif (F major)
# C5 A4 Bb4 D5 C5 : a falling third, a step back up, a lift and a settle.
MOTIF = [(0, 0, 72, 0.5, 0.8), (0, 0.5, 69, 0.5, 0.7), (0, 1, 70, 1, 0.75), (0, 2, 74, 1.5, 0.85), (0, 3.5, 72, 2.5, 0.8)]
MOTIF_VAR = [(0, 0, 72, 0.5, 0.8), (0, 0.5, 69, 0.5, 0.7), (0, 1, 70, 1, 0.75), (0, 2, 77, 1.5, 0.85), (0, 3.5, 76, 2.5, 0.8)]


def shift(notes, bars=0, semis=0, vel=1.0):
    return [(b + bars, beat, m + semis, d, v * vel) for (b, beat, m, d, v) in notes]


# =============================================================== 1. After the Break
def after_the_break():
    tr = Track('after-the-break', 82, 32, seed=101, swing=0.62)
    F = Ch(41, 'maj7', [57, 60, 64, 67])
    Em7b5 = Ch(40, 'm7b5', [58, 62, 64, 67])
    A7b9 = Ch(45, '7', [55, 58, 61, 64])
    Dm9 = Ch(38, 'm7', [53, 57, 60, 64])
    G13 = Ch(43, '7', [53, 57, 59, 64])
    Gm9 = Ch(43, 'm7', [53, 57, 58, 62])
    C13 = Ch(36, '7', [52, 57, 58, 62])
    F7 = Ch(41, 'maj7', [53, 57, 60, 64])
    Dm7 = Ch(38, 'm7', [53, 57, 60, 62])
    Bb = Ch(46, 'maj7', [57, 58, 62, 65])
    C9s = Ch(48, 'sus', [55, 58, 62, 65])
    Am7 = Ch(45, 'm7', [55, 60, 64, 67])
    D7b9 = Ch(38, '7', [54, 57, 60, 63])
    A = [[F], [Em7b5, A7b9], [Dm9], [G13], [Gm9], [C13], [F7, Dm7], [Bb, C9s]]
    BR = [[Bb], [Am7], [Gm9], [C13], [Am7], [D7b9], [Gm9], [C9s]]
    lead_A = MOTIF + [(2, 1.5, 69, 0.5, 0.65), (2, 2, 70, 0.5, 0.65), (2, 2.5, 72, 1, 0.72), (3, 0, 69, 2.5, 0.7)] + shift(MOTIF_VAR, 4) + [(6, 1, 74, 0.5, 0.7), (6, 1.5, 72, 0.5, 0.65), (6, 2, 70, 1, 0.7), (6, 3, 69, 1, 0.68), (7, 0, 65, 3, 0.72)]
    gtr_resp = [(2, 2.5, 62, 0.5, 0.7), (2, 3, 65, 0.5, 0.65), (2, 3.5, 67, 0.5, 0.7), (3, 0, 69, 1.5, 0.75), (6, 2, 72, 0.5, 0.7), (6, 2.5, 69, 0.5, 0.65), (6, 3, 67, 0.5, 0.65), (6, 3.5, 64, 0.5, 0.6), (7, 0, 65, 2, 0.7)]
    vib_bridge = [(0, 0, 74, 1.5, 0.75), (0, 1.5, 72, 0.5, 0.6), (0, 2, 69, 2, 0.7), (1, 1, 67, 0.5, 0.6), (1, 1.5, 69, 0.5, 0.6), (1, 2, 72, 2, 0.7), (2, 0, 70, 1.5, 0.7), (2, 1.5, 69, 0.5, 0.6), (2, 2, 67, 2, 0.68), (3, 1, 64, 1, 0.6), (3, 2, 65, 1, 0.6), (3, 3, 67, 1, 0.62), (4, 0, 72, 2, 0.72), (4, 2, 76, 2, 0.72), (5, 0, 75, 1.5, 0.7), (5, 1.5, 74, 0.5, 0.6), (5, 2, 72, 2, 0.68), (6, 0, 70, 2, 0.66), (6, 2, 74, 2, 0.68), (7, 0, 72, 4, 0.66)]
    # A: keys and the motif alone, bass joins at bar 5
    tr.dyn = 0.9
    comp(tr, 0, A, 'pad', 0.55, 0.18)
    melody(tr, 0, lead_A, 'ep', 0.33)
    bassline(tr, 4, A[4:], 'half', 0.7, next_root=41)
    # B: full band, motif and guitar answers
    tr.dyn = 1.0
    comp(tr, 8, A, 'charleston', 0.62, 0.2)
    melody(tr, 8, MOTIF + shift(MOTIF_VAR, 4), 'ep', 0.32)
    melody(tr, 8, gtr_resp, 'guitar', 0.3)
    bassline(tr, 8, A, 'walk', 0.8, next_root=46)
    drums(tr, 8, 8, 'brushes_kick', 0.8)
    # C: bridge, brushes only, vibes sing the alternate phrase
    tr.dyn = 0.85
    comp(tr, 16, BR, 'pad', 0.5, 0.17)
    melody(tr, 16, vib_bridge, 'vibes', 0.36)
    bassline(tr, 16, BR, 'two', 0.7, next_root=41)
    drums(tr, 16, 8, 'swish24', 0.7)
    # A'': full band, motif on EP doubled by vibes, guitar fills, turnaround to bar 1
    tr.dyn = 1.0
    comp(tr, 24, A, 'neo', 0.62, 0.2)
    melody(tr, 24, lead_A, 'ep', 0.3)
    melody(tr, 24, shift(MOTIF, 0) + shift(MOTIF_VAR, 4), 'vibes', 0.2)
    melody(tr, 24, gtr_resp, 'guitar', 0.24)
    bassline(tr, 24, A, 'walk', 0.82, next_root=41)
    drums(tr, 24, 8, 'brushes_kick', 0.85)
    return tr, {'key': 'F major', 'sections': [('A', 8, 'EP alone states the motif; bass enters bar 5'), ('B', 8, 'full band: walking bass, brushes and kick; guitar answers the motif'), ('C', 8, 'bridge in Bb: stripped to brush swishes, vibraphone alternate phrase'), ("A''", 8, 'motif on EP doubled by vibes, guitar fills, turnaround into bar 1')], 'motif': 'stated bars 1-2 and 5-6, again in B and in the final A'}


# =============================================================== 2. Chalk Lines
def chalk_lines():
    tr = Track('chalk-lines', 78, 28, seed=202, swing=0.6)
    Bb = Ch(46, 'maj7', [57, 60, 62, 65])
    Gm9 = Ch(43, 'm7', [57, 58, 62, 65])
    Cm9 = Ch(36, 'm7', [58, 62, 63, 67])
    F13 = Ch(41, '7', [57, 62, 63, 67])
    Dm7 = Ch(38, 'm7', [57, 60, 62, 65])
    G7b9 = Ch(43, '7', [56, 59, 62, 65])
    F13s = Ch(41, 'sus', [58, 62, 63, 67])
    Eb = Ch(39, 'maj7', [55, 58, 62, 65])
    Ebm9 = Ch(39, 'm7', [54, 58, 61, 65])
    Ab13 = Ch(44, '7', [54, 58, 60, 65])
    A = [[Bb], [Gm9], [Cm9], [F13], [Dm7, G7b9], [Cm9], [F13s], [F13]]
    C = [[Eb], [Ebm9, Ab13], [Dm7], [Gm9], [Cm9], [F13], [Bb], [F13s]]
    D = [[Cm9], [F13], [Dm7, G7b9], [Cm9, F13s]]
    fills = [(3, 2.5, 69, 0.5, 0.5), (3, 3, 67, 0.5, 0.45), (3, 3.5, 65, 1.5, 0.5), (7, 2, 72, 0.5, 0.45), (7, 2.5, 70, 0.5, 0.42), (7, 3, 69, 1, 0.48)]
    tr.dyn = 0.95
    comp(tr, 0, A, 'charleston', 0.5, 0.18, bright=0.6)
    melody(tr, 0, fills, 'ep', 0.22, bright=0.6)
    bassline(tr, 0, A, 'two', 0.75, next_root=46)
    drums(tr, 0, 8, 'brushes', 0.65)
    tr.dyn = 1.0
    comp(tr, 8, A, 'anticip', 0.52, 0.18, bright=0.6)
    melody(tr, 8, shift(fills, 0, 2), 'ep', 0.2, bright=0.6)
    bassline(tr, 8, A, 'walk', 0.8, next_root=39)
    drums(tr, 8, 8, 'brushes_kick', 0.7)
    tr.dyn = 0.8
    comp(tr, 16, C, 'pad', 0.48, 0.17, bright=0.55)
    bassline(tr, 16, C, 'half', 0.65, next_root=36)
    drums(tr, 16, 8, 'swish24', 0.55)
    tr.dyn = 0.95
    comp(tr, 24, D, 'half', 0.5, 0.18, bright=0.6)
    bassline(tr, 24, D, 'walk', 0.78, next_root=46)
    drums(tr, 24, 4, 'brushes', 0.68)
    return tr, {'key': 'Bb major', 'sections': [('A', 8, 'unhurried charleston comp, two-feel bass, brushes'), ('B', 8, 'walking bass and soft kick, anticipated comping'), ('C', 8, 'stripped: sustained voicings, half-note bass, swishes only'), ('D', 4, 'turnaround back to Bbmaj9')], 'motif': 'none (leaves space for the table)'}


# =============================================================== 3. Side A at Sunset
def side_a_at_sunset():
    tr = Track('side-a-at-sunset', 86, 32, seed=303, swing=0.55, s16=0.02)
    Am9 = Ch(45, 'm7', [55, 59, 60, 64])
    D9 = Ch(38, '7', [54, 57, 60, 64])
    G = Ch(43, 'maj7', [54, 57, 59, 62])
    Cm = Ch(48, 'maj7', [55, 59, 62, 64])
    F = Ch(41, 'maj7', [57, 60, 64, 67])
    Em9 = Ch(40, 'm7', [55, 59, 62, 66])
    Dm9 = Ch(38, 'm7', [53, 57, 60, 64])
    E7 = Ch(40, '7', [56, 62, 67])
    A = [[Am9], [D9], [G], [Cm]] * 2
    C = [[F], [Em9], [Dm9], [E7]] * 2
    top = [(0, 1.5, 76, 0.5, 0.6), (0, 2, 74, 0.5, 0.55), (0, 2.5, 72, 1.5, 0.6), (1, 1, 69, 1, 0.55), (1, 2.5, 72, 0.5, 0.5), (1, 3, 74, 1, 0.55), (2, 2, 71, 2, 0.55), (3, 1.5, 67, 0.5, 0.5), (3, 2, 69, 2, 0.55), (4, 1.5, 76, 0.5, 0.6), (4, 2, 79, 0.5, 0.6), (4, 2.5, 76, 1.5, 0.6), (5, 2, 74, 1, 0.55), (6, 0, 74, 1.5, 0.55), (6, 1.5, 71, 2, 0.5), (7, 2, 72, 2, 0.52)]
    quote = [(0, 0, 76, 0.5, 0.7), (0, 0.5, 72, 0.5, 0.62), (0, 1, 74, 1, 0.66), (0, 2, 77, 1.5, 0.72), (0, 3.5, 76, 2.5, 0.68)]

    def stabs(bar0, prog, vel=0.6):
        for b, chords in enumerate(prog):
            v = chords[0].v
            notes = [m for m in v[-3:]]
            for beat, d in [(0.5, 0.2), (1.75, 0.18), (2.5, 0.2), (3.75, 0.15)]:
                tr.gtr_stab(bar0 + b, beat, notes, d, vel * (1 if beat in (0.5, 2.5) else 0.75))

    tr.dyn = 0.95
    comp(tr, 0, A, 'neo', 0.45, 0.15)
    stabs(0, A)
    bassline(tr, 0, A, 'sync', 0.8, next_root=45)
    drums(tr, 0, 8, 'groove', 0.7)
    tr.dyn = 1.0
    comp(tr, 8, A, 'neo', 0.48, 0.15)
    stabs(8, A)
    melody(tr, 8, top, 'ep', 0.26, bright=0.85)
    bassline(tr, 8, A, 'sync', 0.82, next_root=41)
    drums(tr, 8, 8, 'groove', 0.75)
    tr.dyn = 0.82
    comp(tr, 16, C, 'pad', 0.46, 0.16)
    melody(tr, 16, quote + shift(quote, 4, -2), 'guitar', 0.3)
    bassline(tr, 16, C, 'half', 0.7, next_root=45)
    drums(tr, 16, 8, 'perc', 0.65)
    tr.dyn = 1.0
    comp(tr, 24, A, 'neo', 0.5, 0.15)
    stabs(24, A, 0.65)
    melody(tr, 24, shift(top, 0, 0, 0.95), 'ep', 0.24, bright=0.85)
    melody(tr, 24, top, 'vibes', 0.18)
    bassline(tr, 24, A, 'sync', 0.84, next_root=45)
    drums(tr, 24, 8, 'groove', 0.78)
    return tr, {'key': 'A minor', 'sections': [('A', 8, 'muted guitar 16th stabs, congas and shaker, syncopated bass'), ('B', 8, 'sparse EP topline over the groove'), ('C', 8, 'stripped to pads and congas; clean guitar quotes the title motif (transposed)'), ('D', 8, 'full groove, vibes double the topline')], 'motif': 'rearranged guitar quote in section C'}


# =============================================================== 4. Last Table Lit
def last_table_lit():
    tr = Track('last-table-lit', 76, 28, seed=404, swing=0.6)
    Emm = Ch(40, 'mmaj7', [54, 59, 63, 67])
    C11 = Ch(36, 'maj7', [54, 59, 64, 67])
    Am9 = Ch(45, 'm7', [55, 59, 60, 64])
    B7a = Ch(47, '7', [57, 60, 63, 67])
    G11 = Ch(43, 'maj7', [59, 61, 62, 66])
    Fsh = Ch(42, 'm7b5', [54, 57, 60, 64])
    B7b9 = Ch(47, '7', [57, 60, 63, 66])
    Em9 = Ch(40, 'm7', [54, 55, 59, 62])
    A = [[Emm], [C11], [Am9], [B7a]] * 2
    B = [[G11], [Fsh], [B7b9], [Em9]] * 2
    D = [[Am9], [B7a], [C11], [B7b9]]
    ans = [(0, 2.5, 71, 0.5, 0.55), (0, 3, 74, 1, 0.6), (2, 2.5, 76, 0.5, 0.55), (2, 3, 72, 1, 0.58), (4, 2.5, 79, 0.5, 0.55), (4, 3, 78, 1, 0.6), (6, 2, 75, 0.5, 0.55), (6, 2.5, 71, 0.5, 0.5), (6, 3, 72, 1, 0.55)]
    ans_b = [(1, 2.5, 74, 0.5, 0.5), (1, 3, 73, 1, 0.55), (3, 2, 71, 2, 0.55), (5, 2.5, 72, 0.5, 0.5), (5, 3, 70, 1, 0.52), (7, 1, 71, 3, 0.55)]
    tr.dyn = 0.9
    comp(tr, 0, A, 'pad', 0.42, 0.18, bright=0.55)
    bassline(tr, 0, A, 'pulse', 0.7, next_root=43)
    melody(tr, 0, ans, 'vibes', 0.32)
    tr.dyn = 1.0
    comp(tr, 8, B, 'sparse', 0.45, 0.18, bright=0.55)
    bassline(tr, 8, B, 'pulse', 0.72, next_root=40)
    drums(tr, 8, 8, 'swish24', 0.55)
    drums(tr, 8, 8, 'kick1', 0.6)
    melody(tr, 8, ans_b, 'vibes', 0.3)
    tr.dyn = 0.7
    comp(tr, 16, A, 'pad', 0.38, 0.18, bright=0.5)
    melody(tr, 16, shift(ans, 0, -2), 'vibes', 0.3)
    bassline(tr, 20, A[4:], 'half', 0.6, next_root=45)
    tr.dyn = 0.9
    comp(tr, 24, D, 'half', 0.44, 0.18, bright=0.55)
    bassline(tr, 24, D, 'pulse', 0.72, next_root=40)
    drums(tr, 24, 4, 'swish24', 0.5)
    return tr, {'key': 'E minor', 'sections': [('A', 8, 'long EP chords, low bass pulse, vibes answers in the gaps'), ('B', 8, 'brush swishes and a soft kick join; new harmony'), ('C', 8, 'quiet: EP and vibes alone, bass returns halfway'), ('D', 4, 'tense cadence back to Em(maj9)')], 'motif': 'none (tension and space)'}


# =============================================================== 5. Find the Angle
def find_the_angle():
    tr = Track('find-the-angle', 74, 24, seed=505, swing=0.58)
    G = Ch(43, 'maj7', [54, 57, 59, 62])
    Em9 = Ch(40, 'm7', [54, 55, 59, 62])
    Am9 = Ch(45, 'm7', [55, 59, 60, 64])
    D11 = Ch(38, 'sus', [57, 60, 64, 67])
    C = Ch(36, 'maj7', [55, 59, 62, 64])
    Bm7 = Ch(47, 'm7', [54, 57, 59, 62])
    D7s = Ch(38, 'sus', [55, 60, 62, 64])
    A = [[G], [Em9], [Am9], [D11]] * 2
    B = [[C], [Bm7], [Am9], [D7s]] * 2
    small = [(1, 2, 71, 0.5, 0.45), (1, 2.5, 74, 1.5, 0.48), (3, 2, 72, 0.5, 0.42), (3, 2.5, 69, 1.5, 0.45), (5, 2, 74, 0.5, 0.45), (5, 2.5, 76, 0.5, 0.45), (5, 3, 74, 1, 0.48), (7, 2.5, 72, 1.5, 0.42)]
    vib = [(0, 1, 76, 1, 0.5), (0, 2, 74, 2, 0.5), (1, 1, 74, 1, 0.48), (1, 2, 71, 2, 0.5), (2, 1, 72, 1, 0.48), (2, 2, 76, 2, 0.5), (3, 2, 74, 2, 0.48), (4, 1, 79, 1, 0.5), (4, 2, 76, 2, 0.5), (5, 1, 74, 1, 0.48), (5, 2, 78, 2, 0.5), (6, 1, 76, 1, 0.48), (6, 2, 72, 2, 0.48), (7, 1, 74, 3, 0.48)]
    tr.dyn = 0.9
    comp(tr, 0, A, 'pad', 0.4, 0.17, bright=0.5)
    melody(tr, 0, small, 'ep', 0.22, bright=0.55)
    bassline(tr, 0, A, 'half', 0.62, next_root=36)
    drums(tr, 0, 8, 'swish24', 0.45)
    tr.dyn = 0.95
    comp(tr, 8, B, 'sparse', 0.4, 0.17, bright=0.5)
    melody(tr, 8, vib, 'vibes', 0.26)
    bassline(tr, 8, B, 'half', 0.62, next_root=43)
    drums(tr, 8, 8, 'swish24', 0.45)
    tr.dyn = 0.8
    comp(tr, 16, A, 'pad', 0.38, 0.17, bright=0.5)
    bassline(tr, 16, A, 'whole', 0.58, next_root=43)
    drums(tr, 20, 4, 'swish24', 0.4)
    melody(tr, 16, shift(small, 0, 0, 0.9), 'ep', 0.2, bright=0.5)
    return tr, {'key': 'G major', 'sections': [('A', 8, 'soft EP pads, small EP melodies, half-note bass, quiet swishes'), ('B', 8, 'vibraphone melody over new harmony'), ('C', 8, 'pads and whole-note bass; swishes return for the last 4 bars')], 'motif': 'none (least busy track)'}


# =============================================================== 6. On the Hill
def on_the_hill():
    tr = Track('on-the-hill', 92, 36, seed=606, swing=0.6)
    Dm9 = Ch(38, 'm7', [53, 57, 60, 64])
    Bb = Ch(46, 'maj7', [57, 58, 62, 65])
    Gm9 = Ch(43, 'm7', [53, 57, 58, 62])
    A7s = Ch(45, 'sus', [55, 57, 62, 64])
    A7b9 = Ch(45, '7', [55, 58, 61, 64])
    F = Ch(41, 'maj7', [53, 57, 60, 64])
    C9 = Ch(48, '7', [52, 55, 58, 62])
    A = [[Dm9], [Bb], [Gm9], [A7s, A7b9]] * 2
    C = [[Dm9], [F], [Gm9], [Bb, C9]] * 2
    motif_dm = [(0, 0, 69, 0.5, 0.7), (0, 0.5, 65, 0.5, 0.62), (0, 1, 67, 1, 0.66), (0, 2, 70, 1.5, 0.72), (0, 3.5, 69, 2.5, 0.68)]
    answer = [(2, 1.5, 65, 0.5, 0.6), (2, 2, 67, 0.5, 0.6), (2, 2.5, 69, 1, 0.65), (3, 0, 64, 2.5, 0.62)]
    motif_var = [(0, 0, 69, 0.5, 0.7), (0, 0.5, 65, 0.5, 0.62), (0, 1, 67, 1, 0.66), (0, 2, 72, 1.5, 0.72), (0, 3.5, 70, 2.5, 0.68)]
    riff = []
    for b in range(8):
        for beat, i in [(0, 0), (0.5, 2), (1.5, 1), (2, 3), (3, 2), (3.5, 1)]:
            riff.append((b, beat, i))

    def guitar_riff(bar0, prog):
        for (b, beat, i) in riff:
            ch = prog[b][0 if beat < 2 or len(prog[b]) == 1 else 1]
            m = sorted(ch.v)[i % len(ch.v)] + 12
            tr.lead(bar0 + b, beat, m, 0.45, 0.6 if beat == 0 else 0.5, 0.2, 'guitar')

    tr.dyn = 0.95
    comp(tr, 0, A, 'neo', 0.5, 0.17)
    bassline(tr, 0, A, 'drive', 0.8, next_root=38)
    drums(tr, 0, 8, 'drive', 0.72)
    tr.dyn = 1.0
    comp(tr, 8, A, 'neo', 0.5, 0.16)
    melody(tr, 8, motif_dm + answer + shift(motif_var, 4) + shift(answer, 4), 'vibes', 0.27)
    bassline(tr, 8, A, 'drive', 0.82, next_root=38)
    drums(tr, 8, 8, 'drive', 0.75)
    comp(tr, 16, C, 'charleston', 0.52, 0.17)
    guitar_riff(16, C)
    bassline(tr, 16, C, 'drive', 0.82, next_root=38)
    drums(tr, 16, 8, 'drive', 0.78)
    comp(tr, 24, A, 'neo', 0.55, 0.17)
    melody(tr, 24, motif_dm + answer + shift(motif_var, 4) + shift(answer, 4), 'ep', 0.28)
    melody(tr, 24, motif_dm + shift(motif_var, 4), 'vibes', 0.2, transpose=12)
    bassline(tr, 24, A, 'drive', 0.85, next_root=38)
    drums(tr, 24, 8, 'drive', 0.82)
    tr.dyn = 0.9
    bassline(tr, 32, A[:4], 'drive', 0.8, next_root=38)
    drums(tr, 32, 4, 'drive', 0.75)
    return tr, {'key': 'D minor', 'sections': [('A', 8, 'driving 8th bass, brushes on every beat, EP comp'), ('B', 8, 'restrained return of the title motif on vibes (in D minor)'), ('C', 8, 'clean guitar riff over new harmony'), ('D', 8, 'motif on EP with vibes an octave above, full band'), ('E', 4, 'breakdown: bass and kit only, back to the top')], 'motif': 'restrained in B, full in D'}


TRACKS = [
    ('after-the-break', 'After the Break', 'Menus: Play, Career, Club, Settings (main theme)', after_the_break, False),
    ('chalk-lines', 'Chalk Lines', 'Standard racks: Neighborhood, Rooftop, Harbor, Championship, Corner Diner', chalk_lines, True),
    ('side-a-at-sunset', 'Side A at Sunset', 'Racks: Night Market, Skyline Arcade, Rainline Station, Glasshouse, Vinyl Room, Ember Theater', side_a_at_sunset, True),
    ('last-table-lit', 'Last Table Lit', 'Racks: Meridian Hall, Crown Room, Aurora Club', last_table_lit, True),
    ('find-the-angle', 'Find the Angle', 'Academy, Practice and Club Nights', find_the_angle, True),
    ('on-the-hill', 'On the Hill', 'Cups in every venue', on_the_hill, True),
]
