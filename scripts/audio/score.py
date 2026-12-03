"""The Rackside score (V9 "late night" arrangements), written as data and rendered note by note.

Times are in 4/4 bars and quarter-note beats. Every track is rendered into a circular buffer
whose length is exactly the loop, so tails wrap onto the start and the loop seam is continuous.

V9 direction: relaxed, late-night, cool. 66-80 BPM, lazy swing, fewer notes and more space,
felt-damped electric piano, round bass, a muted dusty kit or soft brushes played behind the beat,
yarn-mallet vibes and thumb-picked guitar used sparingly, warm pads in the open sections, and a
faint tape-air bed. Every cue keeps its identity (keys, harmony, motifs) from V7.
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
# (beat, length in beats, velocity factor). Negative beats anticipate the bar (a lazy push).
COMP = {
    'float': [(0, 3.85, 0.8)],
    'push': [(-0.5, 3.6, 0.8)],
    'lazy': [(0, 2.3, 0.8), (2.5, 1.3, 0.55)],
    'breathe': [(0, 1.4, 0.78), (1.5, 2.3, 0.6)],
    'off': [(0.5, 1.6, 0.66), (2.5, 1.4, 0.56)],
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
        self.seed = seed
        self.swing = swing
        self.s16 = s16
        self.dyn = 1.0
        self.rich = True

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
    def place(self, sig, t, pan, gain, send, autopan=0.0, rate=3.1):
        n = len(sig)
        start = int(round(t * SR)) % self.L
        g = gain * self.dyn
        if autopan:
            tt = (start + np.arange(n)) / SR
            p = np.clip(pan + autopan * np.sin(2 * np.pi * rate * tt), -1, 1)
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
    def ep_chord(self, bar, beat, ch, dur, vel, gain=0.2, tone=0.5, voicing=None):
        notes = sorted(voicing if voicing is not None else ch.v)
        # rich voicings: add the 9th on top of major, minor and sus chords when it sits close and low
        if self.rich and ch.qual in ('maj7', 'm7', 'sus') and voicing is None:
            nine = ch.root + 14
            while nine <= notes[-1]:
                nine += 12
            if nine - notes[-1] <= 5 and nine <= 74:
                notes = notes + [nine]
        t0 = self.time(bar, beat) + self.hum(0.008) + 0.006  # keys sit a hair behind the beat
        # slow, humanised roll: 9-22 ms between voices, usually upward
        step = 0.009 + 0.013 * float(self.rng.random())
        order = range(len(notes)) if self.rng.random() < 0.85 else range(len(notes) - 1, -1, -1)
        for pos, k in enumerate(order):
            m = notes[k]
            shape = 0.88 if k == 0 else (1.06 if k == len(notes) - 1 else 0.96)
            v = self.hv(vel * shape, 0.06)
            sig = synth.felt_ep(m, dur * self.beat, v, tone=tone, detune=self.hum(2.5))
            pan = -0.24 + 0.36 * k / max(1, len(notes) - 1)
            self.place(sig, t0 + pos * step + abs(self.hum(0.002)), pan, gain * (0.9 if len(notes) > 4 else 1), 0.24, autopan=0.07)

    def lead(self, bar, beat, m, dur, vel, gain=0.3, inst='ep', pan=0.05, tone=0.6):
        t0 = self.time(bar, beat) + self.hum(0.007) + 0.008
        v = self.hv(vel, 0.05)
        if inst == 'ep':
            sig = synth.felt_ep(m, dur * self.beat, v, tone=tone)
            self.place(sig, t0, pan, gain, 0.3, autopan=0.05)
        elif inst == 'vibes':
            sig = synth.vibes_soft(m, dur * self.beat, v)
            self.place(sig, t0, -0.32, gain, 0.36)
        elif inst == 'guitar':
            sig = synth.guitar_soft(m, dur * self.beat, v, self.rng)
            self.place(sig, t0, 0.34, gain * 3.2, 0.26)

    def pad(self, bar, beat, notes, dur, vel, gain=0.1):
        t0 = self.time(bar, beat) + self.hum(0.01)
        for k, m in enumerate(sorted(notes)):
            sig = synth.warm_pad(m, dur * self.beat, self.hv(vel, 0.04))
            self.place(sig, t0 + 0.02 * k, -0.45 + 0.9 * k / max(1, len(notes) - 1), gain, 0.4)

    def bass_note(self, bar, beat, m, dur, vel, gain=0.55):
        while m < 33:
            m += 12
        while m > 50:
            m -= 12
        sig = synth.round_bass(m, dur * self.beat, self.hv(vel, 0.05))
        self.place(sig, self.time(bar, beat) + self.hum(0.005) + 0.007, 0.0, gain * 0.78, 0.03)

    def kick(self, bar, beat, vel, gain=0.5):
        self.place(synth.soft_kick(self.hv(vel), self.rng), self.time(bar, beat) + self.hum(0.004), 0.0, gain * 0.75, 0.04)

    def snare(self, bar, beat, vel, gain=0.5):
        # the backbeat leans back 14-22 ms: the head-nod lag of a relaxed hip-hop groove
        self.place(synth.soft_snare(self.hv(vel), self.rng), self.time(bar, beat) + 0.018 + self.hum(0.004), 0.06, gain, 0.14)

    def rim(self, bar, beat, vel, gain=0.5):
        self.place(synth.rim(self.hv(vel), self.rng), self.time(bar, beat) + 0.014 + self.hum(0.004), 0.12, gain, 0.12)

    def hat(self, bar, beat, vel, gain=0.5, open_=False):
        self.place(synth.soft_hat(self.hv(vel, 0.12), self.rng, open_), self.time(bar, beat) + 0.004 + self.hum(0.005), 0.3, gain, 0.08)

    def brush(self, bar, beat, vel, gain=0.5, length=0.45):
        self.place(synth.soft_brush(self.hv(vel), self.rng, length), self.time(bar, beat) + self.hum(0.008), -0.12, gain, 0.16)

    def shake(self, bar, beat, vel, gain=0.5):
        self.place(synth.shaker_soft(self.hv(vel, 0.12), self.rng), self.time(bar, beat) + self.hum(0.005), 0.42, gain, 0.1)

    def conga(self, bar, beat, m, vel, gain=0.5):
        self.place(synth.conga_soft(m, self.hv(vel), self.rng), self.time(bar, beat) + self.hum(0.005) + 0.006, -0.32, gain, 0.14)


# ---------------------------------------------------------------- section helpers
def comp(tr, bar0, prog, pattern, vel, gain=0.2, tone=0.5):
    for b, chords in enumerate(prog):
        if len(chords) == 1:
            for beat, dur, vf in COMP[pattern]:
                tr.ep_chord(bar0 + b, beat, chords[0], dur, vel * vf, gain, tone)
        else:
            first = -0.5 if pattern == 'push' else 0
            tr.ep_chord(bar0 + b, first, chords[0], 2 - first - 0.15, vel * 0.82, gain, tone)
            tr.ep_chord(bar0 + b, 1.5 if pattern in ('push', 'breathe') else 2, chords[1], 2.35, vel * 0.72, gain, tone)


def pads(tr, bar0, prog, vel=0.5, gain=0.1):
    """Held pad under each chord: the lower three voicing notes, an octave-safe warm bed."""
    for b, chords in enumerate(prog):
        for k, ch in enumerate(chords):
            span = 4 / len(chords)
            tr.pad(bar0 + b, k * span, sorted(ch.v)[:3], span - 0.1, vel, gain)


def bassline(tr, bar0, prog, style, vel=0.7, gain=0.55, next_root=None):
    flat = []
    for b, chords in enumerate(prog):
        span = 4 / len(chords)
        for k, ch in enumerate(chords):
            flat.append((bar0 + b, k * span, span, ch))
    for i, (bar, beat, span, ch) in enumerate(flat):
        nxt = flat[i + 1][3].root if i + 1 < len(flat) else (next_root if next_root is not None else ch.root)
        r = ch.root
        approach = nxt + (1 if tr.rng.random() < 0.5 else -1) if tr.rng.random() < 0.6 else nxt - 5
        if style == 'whole':
            tr.bass_note(bar, beat, r, span - 0.15, vel, gain)
        elif style == 'float':
            # one long note, sometimes a soft fifth late in the bar
            if span == 4 and tr.rng.random() < 0.35:
                tr.bass_note(bar, beat, r, 2.8, vel, gain)
                tr.bass_note(bar, beat + 3, ch.tone(2), 0.9, vel * 0.6, gain)
            else:
                tr.bass_note(bar, beat, r, span - 0.15, vel, gain)
        elif style == 'two':
            tr.bass_note(bar, beat, r, min(span, 2) - 0.2, vel, gain)
            if span == 4:
                tr.bass_note(bar, beat + 2, ch.tone(2) if tr.rng.random() < 0.7 else r + 12, 1.5, vel * 0.8, gain)
                if tr.rng.random() < 0.4:
                    tr.bass_note(bar, beat + 3.5, approach, 0.42, vel * 0.6, gain)
        elif style == 'lazy':
            # hip-hop bass: a long root, a late answer on the 'and' of three, a pickup now and then
            if span == 4:
                tr.bass_note(bar, beat, r, 2.2, vel, gain)
                tr.bass_note(bar, beat + 2.5, r if tr.rng.random() < 0.5 else ch.tone(2), 0.8, vel * 0.72, gain)
                if tr.rng.random() < 0.45:
                    tr.bass_note(bar, beat + 3.5, approach, 0.42, vel * 0.58, gain)
            else:
                tr.bass_note(bar, beat, r, span - 0.25, vel * (1 if beat == 0 else 0.85), gain)
        elif style == 'bossa':
            pat = [(0, r, 1.3, 1.0), (1.5, ch.tone(2), 0.42, 0.6), (2, ch.tone(2), 1.3, 0.8), (3.5, r, 0.42, 0.55)]
            for off, m, d, vf in pat:
                if off < span:
                    tr.bass_note(bar, beat + off, m, d, vel * vf, gain)


def drums(tr, bar0, bars, style, vel=0.6):
    for b in range(bars):
        bar = bar0 + b
        fill = b % 4 == 3
        if style in ('dusty', 'dusty_rim'):
            tr.kick(bar, 0, vel * 0.8)
            tr.kick(bar, 2.5, vel * 0.55)
            if b % 2 == 1:
                tr.kick(bar, 1.75 if b % 4 == 1 else 3.5, vel * 0.32)
            back = tr.snare if style == 'dusty' else tr.rim
            back(bar, 1, vel * 0.66)
            back(bar, 3, vel * (0.58 if fill else 0.7))
            if fill:
                tr.rim(bar, 3.75, vel * 0.28)
            for k in range(8):
                if k == 0 and b % 8 == 0:
                    continue
                tr.hat(bar, k * 0.5, vel * (0.55 if k % 2 == 0 else 0.32))
        elif style == 'brush':
            tr.brush(bar, 0, vel * 0.7, length=0.9)
            tr.brush(bar, 2, vel * 0.62, length=0.9)
            tr.snare(bar, 1, vel * 0.32)
            tr.snare(bar, 3, vel * 0.36)
            tr.kick(bar, 0, vel * 0.42)
            if fill:
                tr.rim(bar, 3.5, vel * 0.3)
        elif style == 'swish':
            tr.brush(bar, 1, vel * 0.55, length=0.6)
            tr.brush(bar, 3, vel * 0.6, length=0.6)
        elif style == 'halftime':
            tr.kick(bar, 0, vel * 0.7)
            if b % 2 == 1:
                tr.kick(bar, 2.5, vel * 0.4)
            tr.rim(bar, 2, vel * 0.66)
            for k in range(4):
                tr.hat(bar, k + 0.5, vel * 0.35)
        elif style == 'bossa':
            tr.kick(bar, 0, vel * 0.6)
            tr.kick(bar, 2, vel * 0.5)
            if b % 2 == 1:
                tr.kick(bar, 1.5, vel * 0.25)
            for beat in ((0, 1.5, 3) if b % 2 == 0 else (1, 2.5)):
                tr.rim(bar, beat, vel * 0.42)
            for k in range(8):
                tr.shake(bar, k * 0.5, vel * (0.6 if k % 2 == 1 else 0.4))
        elif style == 'heart':
            tr.kick(bar, 0, vel * 0.7)
            tr.kick(bar, 0.75, vel * 0.38)
            if b % 2 == 1:
                tr.rim(bar, 3, vel * 0.4)


def melody(tr, bar0, notes, inst='ep', gain=0.3, transpose=0, tone=0.6, pan=0.05):
    for (bar, beat, m, dur, vel) in notes:
        tr.lead(bar0 + bar, beat, m + transpose, dur, vel, gain, inst, pan, tone)


def shift(notes, bars=0, semis=0, vel=1.0):
    return [(b + bars, beat, m + semis, d, v * vel) for (b, beat, m, d, v) in notes]


def finish(tr, rel_db=-33.0):
    """The tape-air bed: a faint, loop-periodic hiss and room tone under everything, set relative
    to the cue's own level (about 33 dB below the music) so it reads as air, not noise."""
    rms = float(np.sqrt(np.mean(tr.dry ** 2)))
    tr.dry += synth.tape_air(tr.L, tr.seed + 17, 20 * np.log10(rms + 1e-12) + rel_db)


# ---------------------------------------------------------------- the title motif (F major)
# C5 A4 Bb4 D5 C5 : a falling third, a step back up, a lift and a settle.
MOTIF = [(0, 0, 72, 0.5, 0.7), (0, 0.5, 69, 0.5, 0.6), (0, 1, 70, 1, 0.64), (0, 2, 74, 1.5, 0.72), (0, 3.5, 72, 2.5, 0.66)]
MOTIF_VAR = [(0, 0, 72, 0.5, 0.7), (0, 0.5, 69, 0.5, 0.6), (0, 1, 70, 1, 0.64), (0, 2, 77, 1.5, 0.72), (0, 3.5, 76, 2.5, 0.66)]


# =============================================================== 1. After the Break
def after_the_break():
    tr = Track('after-the-break', 72, 28, seed=101, swing=0.62)
    F = Ch(41, 'maj7', [57, 60, 64, 67])
    FA = Ch(45, 'm7', [57, 60, 64, 67])
    Em7b5 = Ch(40, 'm7b5', [58, 62, 64, 67])
    A7b9 = Ch(45, '7', [55, 58, 61, 64])
    Dm9 = Ch(38, 'm7', [53, 57, 60, 64])
    G13 = Ch(43, '7', [53, 57, 59, 64])
    Gm9 = Ch(43, 'm7', [53, 57, 58, 62])
    C13 = Ch(36, '7', [52, 57, 58, 62])
    C9s = Ch(36, 'sus', [55, 58, 62, 65])
    Bb = Ch(46, 'maj7', [57, 60, 62, 65])
    Am11 = Ch(45, 'm7', [55, 60, 62, 64])
    D7b9 = Ch(38, '7', [54, 57, 60, 63])
    A = [[F], [Em7b5, A7b9], [Dm9], [G13], [Gm9], [C13], [FA, Dm9], [Gm9, C9s]]
    BR = [[Bb], [Am11], [Gm9], [C13], [Am11], [D7b9], [Gm9], [C9s]]
    CODA = [[F], [Dm9], [Gm9], [C9s]]
    lead_A = (MOTIF + [(2, 1.5, 69, 0.5, 0.55), (2, 2, 70, 0.5, 0.55), (2, 2.5, 72, 1, 0.6), (3, 0, 69, 2.5, 0.58)]
              + shift(MOTIF_VAR, 4) + [(6, 1, 74, 0.5, 0.58), (6, 1.5, 72, 0.5, 0.52), (6, 2, 69, 1.5, 0.56), (6, 3.5, 67, 0.5, 0.5), (7, 0, 65, 3, 0.56)])
    ep_answer = [(2, 2.5, 65, 0.5, 0.5), (2, 3, 69, 1, 0.52), (3, 1, 67, 2, 0.5), (6, 2.5, 72, 0.5, 0.5), (6, 3, 69, 1, 0.5), (7, 1, 65, 2.5, 0.5)]
    gtr_resp = [(6, 2, 72, 0.5, 0.55), (6, 2.5, 69, 0.5, 0.5), (6, 3, 67, 1, 0.52), (7, 0, 65, 2, 0.55)]
    vib_bridge = [(0, 0, 74, 1.5, 0.6), (0, 2, 69, 2, 0.55), (1, 1.5, 69, 0.5, 0.5), (1, 2, 72, 2, 0.56), (2, 0, 70, 1.5, 0.58),
                  (2, 2, 67, 2, 0.54), (3, 2, 64, 1, 0.5), (3, 3, 65, 1, 0.5), (4, 0, 72, 2, 0.58), (4, 2, 76, 2, 0.58),
                  (5, 0, 75, 1.5, 0.56), (5, 2, 72, 2, 0.54), (6, 0, 70, 2, 0.54), (6, 2, 74, 2, 0.55), (7, 0, 72, 4, 0.54)]
    gtr_bridge = [(1, 3, 62, 0.5, 0.45), (1, 3.5, 65, 0.5, 0.42), (3, 0, 64, 1.5, 0.45), (5, 3, 66, 0.5, 0.42), (5, 3.5, 69, 0.5, 0.42), (7, 1.5, 67, 2, 0.45)]
    coda = [(0, 0, 72, 0.5, 0.6), (0, 0.5, 69, 0.5, 0.52), (0, 1, 70, 1, 0.56), (0, 2, 74, 1.5, 0.6), (0, 3.5, 72, 3, 0.56)]
    # A: felt keys alone state the motif; the bass floats in at bar 3, brushes from bar 5
    tr.dyn = 0.88
    comp(tr, 0, A, 'float', 0.42, 0.2, tone=0.45)
    melody(tr, 0, lead_A, 'ep', 0.3, tone=0.55)
    bassline(tr, 2, A[2:], 'float', 0.6, next_root=41)
    drums(tr, 4, 4, 'swish', 0.45)
    # B: the head-nod: dusty kit with a rim backbeat, lazy bass, motif on vibes, keys answer
    tr.dyn = 1.0
    comp(tr, 8, A, 'push', 0.46, 0.19, tone=0.5)
    melody(tr, 8, MOTIF + shift(MOTIF_VAR, 4), 'vibes', 0.28)
    melody(tr, 8, ep_answer[:3], 'ep', 0.24, tone=0.5)
    melody(tr, 8, gtr_resp, 'guitar', 0.26)
    bassline(tr, 8, A, 'lazy', 0.72, next_root=46)
    drums(tr, 8, 8, 'dusty_rim', 0.55)
    # C: bridge in Bb: brushes and pads, vibraphone sings the alternate phrase, guitar replies
    tr.dyn = 0.9
    comp(tr, 16, BR, 'float', 0.4, 0.17, tone=0.45)
    pads(tr, 16, BR, 0.5, 0.09)
    melody(tr, 16, vib_bridge, 'vibes', 0.3)
    melody(tr, 16, gtr_bridge, 'guitar', 0.2)
    bassline(tr, 16, BR, 'two', 0.64, next_root=41)
    drums(tr, 16, 8, 'brush', 0.55)
    # coda: the motif one more time over a softer kit, turning back to bar 1
    tr.dyn = 0.92
    comp(tr, 24, CODA, 'breathe', 0.42, 0.18, tone=0.48)
    pads(tr, 24, CODA, 0.4, 0.07)
    melody(tr, 24, coda, 'ep', 0.28, tone=0.55)
    melody(tr, 24, [(2, 2, 65, 1, 0.5), (2, 3, 67, 1, 0.5), (3, 0, 69, 3, 0.52)], 'vibes', 0.24)
    bassline(tr, 24, CODA, 'lazy', 0.66, next_root=41)
    drums(tr, 24, 3, 'dusty_rim', 0.44)
    drums(tr, 27, 1, 'swish', 0.42)
    finish(tr)
    return tr, {'key': 'F major', 'sections': [
        ('A', 8, 'felt electric piano alone states the motif; the bass floats in at bar 3, soft brushes from bar 5'),
        ('B', 8, 'head-nod groove: dusty kit with a rim backbeat behind the beat, lazy bass, motif on vibes, keys and guitar answer'),
        ('C', 8, 'bridge in Bb: brushes, warm pads, the vibraphone sings the alternate phrase, guitar replies'),
        ('Coda', 4, 'the motif once more on keys over a lighter kit, turning back to bar 1'),
    ], 'motif': 'stated bars 1-2 and 5-6 on keys, again on vibes in B, and in the coda'}


# =============================================================== 2. Chalk Lines
def chalk_lines():
    tr = Track('chalk-lines', 70, 24, seed=202, swing=0.58)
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
    fills = [(3, 2.5, 69, 0.5, 0.48), (3, 3, 67, 1.5, 0.46), (7, 2, 72, 0.5, 0.45), (7, 2.5, 70, 0.5, 0.42), (7, 3, 69, 1.5, 0.46)]
    vib = [(0, 2, 74, 2, 0.5), (1, 2, 72, 2, 0.48), (2, 2, 70, 1, 0.46), (2, 3, 69, 1, 0.44), (3, 1, 67, 3, 0.46),
           (4, 2, 72, 2, 0.48), (5, 2, 70, 2, 0.46), (6, 1, 69, 1, 0.44), (6, 2, 74, 2, 0.48), (7, 2, 72, 2, 0.46)]
    gtr = [(4, 2, 67, 1, 0.45), (4, 3, 70, 1, 0.42), (5, 2, 72, 2, 0.45), (6, 2, 69, 1, 0.42), (6, 3, 65, 1, 0.42), (7, 1, 67, 3, 0.45)]
    # A: lazy jazz-hop: pushed felt chords, dusty kit, a long bass line
    tr.dyn = 0.95
    comp(tr, 0, A, 'push', 0.44, 0.2, tone=0.45)
    melody(tr, 0, fills, 'ep', 0.22, tone=0.5)
    bassline(tr, 0, A, 'lazy', 0.7, next_root=46)
    drums(tr, 0, 8, 'dusty', 0.5)
    # B: the same groove opens up; yarn-mallet vibes float a few long notes
    tr.dyn = 1.0
    comp(tr, 8, A, 'lazy', 0.44, 0.19, tone=0.45)
    melody(tr, 8, vib, 'vibes', 0.24)
    melody(tr, 8, shift(fills, 0, 2)[2:], 'ep', 0.2, tone=0.5)
    bassline(tr, 8, A, 'lazy', 0.72, next_root=39)
    drums(tr, 8, 8, 'dusty', 0.54)
    # C: stripped: pads and floating keys, half-time rim, bass in long notes, guitar line at the end
    tr.dyn = 0.86
    comp(tr, 16, C, 'float', 0.4, 0.18, tone=0.42)
    pads(tr, 16, C, 0.5, 0.09)
    bassline(tr, 16, C, 'two', 0.62, next_root=46)
    drums(tr, 16, 4, 'swish', 0.5)
    drums(tr, 20, 4, 'halftime', 0.46)
    melody(tr, 16, gtr, 'guitar', 0.22)
    finish(tr)
    return tr, {'key': 'Bb major', 'sections': [
        ('A', 8, 'lazy jazz-hop: chords pushed ahead of the bar, dusty kit with the snare behind the beat, long bass'),
        ('B', 8, 'the groove opens: yarn-mallet vibes float long notes, small keys fills'),
        ('C', 8, 'stripped: pads and floating keys, brushes then a half-time rim, guitar line into the top'),
    ], 'motif': 'none (leaves space for the table)'}


# =============================================================== 3. Side A at Sunset
def side_a_at_sunset():
    tr = Track('side-a-at-sunset', 76, 28, seed=303, swing=0.54)
    Am9 = Ch(45, 'm7', [55, 59, 60, 64])
    D9 = Ch(38, '7', [54, 57, 60, 64])
    G = Ch(43, 'maj7', [54, 57, 59, 62])
    Cmaj9 = Ch(48, 'maj7', [55, 59, 62, 64])
    F = Ch(41, 'maj7', [57, 60, 64, 67])
    Em9 = Ch(40, 'm7', [55, 59, 62, 66])
    Dm9 = Ch(38, 'm7', [53, 57, 60, 64])
    E7 = Ch(40, '7', [56, 62, 65])
    A = [[Am9], [D9], [G], [Cmaj9]] * 2
    C = [[F], [Em9], [Dm9], [E7]] * 2
    D = [[Am9], [D9], [F], [E7]]
    top = [(0, 1.5, 76, 0.5, 0.52), (0, 2, 74, 0.5, 0.48), (0, 2.5, 72, 1.5, 0.52), (1, 2.5, 72, 0.5, 0.46), (1, 3, 74, 1, 0.5),
           (2, 2, 71, 2, 0.5), (3, 2, 69, 2, 0.48), (4, 1.5, 76, 0.5, 0.52), (4, 2, 79, 0.5, 0.52), (4, 2.5, 76, 1.5, 0.52),
           (5, 2, 74, 1, 0.48), (6, 1.5, 71, 2, 0.48), (7, 2, 72, 2, 0.48)]
    quote = [(0, 0, 76, 0.5, 0.6), (0, 0.5, 72, 0.5, 0.54), (0, 1, 74, 1, 0.56), (0, 2, 77, 1.5, 0.6), (0, 3.5, 76, 2.5, 0.56)]
    quote_var = [(4, 0, 76, 0.5, 0.58), (4, 0.5, 72, 0.5, 0.52), (4, 1, 74, 1, 0.54), (4, 2, 79, 1.5, 0.58), (4, 3.5, 76, 2.5, 0.54)]

    def gtr_comp(bar0, prog, vel=0.5):
        # thumb-picked two-note shells on lazy off-beats, never more than two per bar
        for b, chords in enumerate(prog):
            v = sorted(chords[0].v)
            for beat, d in ([(0.5, 0.9), (2.5, 1.2)] if b % 2 == 0 else [(1.5, 0.9), (3, 0.8)]):
                for k, m in enumerate(v[1:3]):
                    tr.lead(bar0 + b, beat + 0.03 * k, m, d, vel * (1 if k else 0.85), 0.09, 'guitar')

    def congas(bar0, bars, vel):
        for b in range(bars):
            for beat, m, v in ([(1.5, 52, 0.5), (3.5, 57, 0.4)] if b % 2 == 0 else [(2.5, 52, 0.45)]):
                tr.conga(bar0 + b, beat, m, vel * v)

    # A: soft bossa-tinged groove: rim clave, low shaker, guitar shells, floating keys
    tr.dyn = 0.92
    comp(tr, 0, A, 'float', 0.44, 0.21, tone=0.45)
    gtr_comp(0, A)
    bassline(tr, 0, A, 'bossa', 0.6, next_root=45)
    drums(tr, 0, 8, 'bossa', 0.5)
    # B: a sparse keys topline over the groove, congas join
    tr.dyn = 1.0
    comp(tr, 8, A, 'off', 0.44, 0.2, tone=0.45)
    gtr_comp(8, A, 0.45)
    melody(tr, 8, top, 'ep', 0.25, tone=0.55)
    bassline(tr, 8, A, 'bossa', 0.62, next_root=41)
    drums(tr, 8, 8, 'bossa', 0.52)
    congas(8, 8, 0.5)
    # C: open: pads and soft congas, the guitar quotes the title motif
    tr.dyn = 0.86
    comp(tr, 16, C, 'float', 0.4, 0.19, tone=0.45)
    pads(tr, 16, C, 0.5, 0.09)
    melody(tr, 16, quote + quote_var, 'guitar', 0.25)
    bassline(tr, 16, C, 'two', 0.62, next_root=45)
    congas(16, 8, 0.45)
    drums(tr, 20, 4, 'swish', 0.42)
    # D: groove returns lightly, vibes hold the topline's last phrase
    tr.dyn = 0.95
    comp(tr, 24, D, 'off', 0.42, 0.19, tone=0.45)
    gtr_comp(24, D, 0.42)
    melody(tr, 24, shift(top[-4:], -4), 'vibes', 0.22)
    bassline(tr, 24, D, 'bossa', 0.58, next_root=45)
    drums(tr, 24, 4, 'bossa', 0.46)
    finish(tr)
    return tr, {'key': 'A minor', 'sections': [
        ('A', 8, 'soft bossa-tinged groove: rim clave, low shaker, thumb-picked guitar shells, floating keys'),
        ('B', 8, 'a sparse keys topline over the groove, soft congas join'),
        ('C', 8, 'open section: pads and congas; clean guitar quotes the title motif'),
        ('D', 4, 'the groove returns lightly, vibes hold the last phrase'),
    ], 'motif': 'guitar quote in section C'}


# =============================================================== 4. Last Table Lit
def last_table_lit():
    tr = Track('last-table-lit', 68, 24, seed=404, swing=0.6)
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
    ans = [(0, 2.5, 71, 0.5, 0.5), (0, 3, 74, 1.5, 0.54), (2, 2.5, 76, 0.5, 0.5), (2, 3, 72, 1.5, 0.52), (4, 2.5, 79, 0.5, 0.5),
           (4, 3, 78, 1.5, 0.54), (6, 2, 75, 0.5, 0.5), (6, 2.5, 71, 0.5, 0.46), (6, 3, 72, 1.5, 0.5)]
    ans_b = [(1, 2.5, 74, 0.5, 0.48), (1, 3, 73, 1, 0.5), (3, 2, 71, 2, 0.5), (5, 2.5, 72, 0.5, 0.46), (5, 3, 70, 1, 0.48), (7, 1, 71, 3, 0.5)]
    # A: long felt chords over a warm pad, a single held bass note per bar, vibes answer in the gaps
    tr.dyn = 0.9
    comp(tr, 0, A, 'float', 0.38, 0.2, tone=0.4)
    pads(tr, 0, A, 0.45, 0.08)
    bassline(tr, 0, A, 'float', 0.6, next_root=43)
    melody(tr, 0, ans, 'vibes', 0.28)
    drums(tr, 4, 4, 'swish', 0.38)
    # B: new harmony; a half-time rim and soft kick, the keys move off the beat
    tr.dyn = 1.0
    comp(tr, 8, B, 'off', 0.4, 0.19, tone=0.4)
    bassline(tr, 8, B, 'two', 0.62, next_root=40)
    drums(tr, 8, 8, 'halftime', 0.46)
    melody(tr, 8, ans_b, 'vibes', 0.26)
    melody(tr, 8, [(3, 2.5, 66, 0.5, 0.42), (3, 3, 67, 1, 0.44), (7, 2.5, 64, 0.5, 0.42), (7, 3, 66, 1, 0.44)], 'guitar', 0.2)
    # A': quieter: keys and vibes, the bass and brushes return halfway
    tr.dyn = 0.78
    comp(tr, 16, A, 'float', 0.36, 0.2, tone=0.38)
    pads(tr, 16, A, 0.42, 0.08)
    melody(tr, 16, shift(ans, 0, -2), 'vibes', 0.26)
    bassline(tr, 20, A[4:], 'float', 0.58, next_root=40)
    drums(tr, 20, 4, 'swish', 0.4)
    finish(tr)
    return tr, {'key': 'E minor', 'sections': [
        ('A', 8, 'long felt chords over a warm pad, one held bass note a bar, vibes answer in the gaps'),
        ('B', 8, 'new harmony; half-time rim and soft kick, keys off the beat, a guitar sigh'),
        ("A'", 8, 'quieter: keys, pad and vibes; the bass and brushes return halfway'),
    ], 'motif': 'none (tension and space)'}


# =============================================================== 5. Find the Angle
def find_the_angle():
    tr = Track('find-the-angle', 66, 24, seed=505, swing=0.58)
    G = Ch(43, 'maj7', [54, 57, 59, 62])
    Em9 = Ch(40, 'm7', [54, 55, 59, 62])
    Am9 = Ch(45, 'm7', [55, 59, 60, 64])
    D11 = Ch(38, 'sus', [57, 60, 64, 67])
    C = Ch(36, 'maj7', [55, 59, 62, 64])
    Bm7 = Ch(47, 'm7', [54, 57, 59, 62])
    D7s = Ch(38, 'sus', [55, 60, 62, 64])
    A = [[G], [Em9], [Am9], [D11]] * 2
    B = [[C], [Bm7], [Am9], [D7s]] * 2
    small = [(1, 2, 71, 0.5, 0.42), (1, 2.5, 74, 1.5, 0.45), (3, 2, 72, 0.5, 0.4), (3, 2.5, 69, 1.5, 0.42),
             (5, 2, 74, 0.5, 0.42), (5, 2.5, 76, 0.5, 0.42), (5, 3, 74, 1, 0.45), (7, 2.5, 72, 1.5, 0.4)]
    vib = [(0, 2, 74, 2, 0.46), (1, 1, 74, 1, 0.44), (1, 2, 71, 2, 0.46), (2, 2, 76, 2, 0.46), (3, 2, 74, 2, 0.44),
           (4, 2, 76, 2, 0.46), (5, 1, 74, 1, 0.44), (5, 2, 78, 2, 0.46), (6, 2, 72, 2, 0.44), (7, 1, 74, 3, 0.44)]
    gtr_c = [(1, 2, 67, 1, 0.42), (1, 3, 66, 1, 0.4), (3, 2, 64, 2, 0.42), (5, 2, 71, 1, 0.42), (5, 3, 69, 1, 0.4), (7, 1, 67, 3, 0.42)]
    # A: soft pads and felt chords, small keys melodies, floating bass, the faintest brushes
    tr.dyn = 0.9
    comp(tr, 0, A, 'float', 0.36, 0.19, tone=0.4)
    pads(tr, 0, A, 0.42, 0.08)
    melody(tr, 0, small, 'ep', 0.22, tone=0.5)
    bassline(tr, 0, A, 'float', 0.56, next_root=36)
    drums(tr, 4, 4, 'swish', 0.36)
    # B: vibraphone melody over new harmony, brushes stay soft
    tr.dyn = 0.95
    comp(tr, 8, B, 'off', 0.36, 0.18, tone=0.4)
    melody(tr, 8, vib, 'vibes', 0.24)
    bassline(tr, 8, B, 'two', 0.56, next_root=43)
    drums(tr, 8, 8, 'swish', 0.4)
    # C: pads and long bass notes, guitar counterline, the keys echo the small melodies
    tr.dyn = 0.82
    comp(tr, 16, A, 'float', 0.34, 0.19, tone=0.38)
    pads(tr, 16, A, 0.42, 0.08)
    bassline(tr, 16, A, 'whole', 0.54, next_root=43)
    drums(tr, 20, 4, 'swish', 0.36)
    melody(tr, 16, gtr_c, 'guitar', 0.2)
    melody(tr, 16, shift(small, 0, 0, 0.9)[4:], 'ep', 0.2, tone=0.45)
    finish(tr)
    return tr, {'key': 'G major', 'sections': [
        ('A', 8, 'soft pads and felt chords, small keys melodies, floating bass, faint brushes'),
        ('B', 8, 'vibraphone melody over new harmony, keys off the beat'),
        ('C', 8, 'pads and long bass notes, guitar counterline, keys echo; brushes for the last 4 bars'),
    ], 'motif': 'none (least busy track)'}


# =============================================================== 6. On the Hill
def on_the_hill():
    tr = Track('on-the-hill', 80, 32, seed=606, swing=0.57)
    Dm9 = Ch(38, 'm7', [53, 57, 60, 64])
    Bb = Ch(46, 'maj7', [57, 60, 62, 65])
    Gm9 = Ch(43, 'm7', [53, 57, 58, 62])
    A7s = Ch(45, 'sus', [55, 57, 62, 64])
    A7b9 = Ch(45, '7', [55, 58, 61, 64])
    F = Ch(41, 'maj7', [57, 60, 64, 67])
    C9 = Ch(48, '7', [52, 55, 58, 62])
    A = [[Dm9], [Bb], [Gm9], [A7s, A7b9]] * 2
    C = [[Dm9], [F], [Gm9], [Bb, C9]] * 2
    motif_dm = [(0, 0, 69, 0.5, 0.62), (0, 0.5, 65, 0.5, 0.55), (0, 1, 67, 1, 0.58), (0, 2, 70, 1.5, 0.64), (0, 3.5, 69, 2.5, 0.6)]
    answer = [(2, 1.5, 65, 0.5, 0.52), (2, 2, 67, 0.5, 0.52), (2, 2.5, 69, 1, 0.56), (3, 0, 64, 2.5, 0.54)]
    motif_var = [(0, 0, 69, 0.5, 0.62), (0, 0.5, 65, 0.5, 0.55), (0, 1, 67, 1, 0.58), (0, 2, 72, 1.5, 0.64), (0, 3.5, 70, 2.5, 0.6)]
    phrase = motif_dm + answer + shift(motif_var, 4) + shift(answer, 4)

    def guitar_riff(bar0, prog):
        # a slow broken-chord figure, four notes a bar, the top note moving
        for b in range(8):
            for beat, i in [(0, 0), (1.5, 2), (2.5, 1), (3.5, 3 if b % 2 else 2)]:
                chords = prog[b]
                ch = chords[0 if beat < 2 or len(chords) == 1 else 1]
                m = sorted(ch.v)[i % len(ch.v)] + 12
                tr.lead(bar0 + b, beat, m, 0.9, 0.5 if beat == 0 else 0.42, 0.18, 'guitar')

    # A: head-nod groove: dusty kit, lazy bass, chords pushed ahead of the bar
    tr.dyn = 0.94
    comp(tr, 0, A, 'push', 0.44, 0.19, tone=0.48)
    bassline(tr, 0, A, 'lazy', 0.72, next_root=38)
    drums(tr, 0, 8, 'dusty', 0.56)
    # B: the title motif returns, restrained, on vibes
    tr.dyn = 1.0
    comp(tr, 8, A, 'lazy', 0.44, 0.18, tone=0.48)
    melody(tr, 8, phrase, 'vibes', 0.26)
    bassline(tr, 8, A, 'lazy', 0.74, next_root=38)
    drums(tr, 8, 8, 'dusty', 0.58)
    # C: guitar broken chords over new harmony, the kit lightens to a rim backbeat
    tr.dyn = 0.95
    comp(tr, 16, C, 'float', 0.42, 0.18, tone=0.46)
    guitar_riff(16, C)
    bassline(tr, 16, C, 'two', 0.68, next_root=38)
    drums(tr, 16, 8, 'dusty_rim', 0.52)
    # D: the motif on keys with soft vibes an octave above, full groove; last bar drops out
    tr.dyn = 1.0
    comp(tr, 24, A, 'push', 0.44, 0.18, tone=0.48)
    melody(tr, 24, phrase, 'ep', 0.27, tone=0.58)
    melody(tr, 24, motif_dm + shift(motif_var, 4), 'vibes', 0.15, transpose=12)
    bassline(tr, 24, A, 'lazy', 0.74, next_root=38)
    drums(tr, 24, 7, 'dusty', 0.58)
    drums(tr, 31, 1, 'swish', 0.5)
    finish(tr)
    return tr, {'key': 'D minor', 'sections': [
        ('A', 8, 'head-nod groove: dusty kit, lazy bass, chords pushed ahead of the bar'),
        ('B', 8, 'restrained return of the title motif on vibes (in D minor)'),
        ('C', 8, 'thumb-picked guitar broken chords over new harmony, rim backbeat'),
        ('D', 8, 'motif on keys with soft vibes an octave above; the kit drops out in the last bar'),
    ], 'motif': 'restrained in B, full in D'}


# =============================================================== 7. Ranked Night
def ranked_night():
    """Ranked Rivals theme: focused and a little tense, but cool. C minor at 78 BPM. The title motif
    returns in minor (G Eb F Ab G: the same falling third, step and lift, landing on the flat sixth)."""
    tr = Track('ranked-night', 78, 28, seed=707, swing=0.56)
    Cm9 = Ch(36, 'm7', [51, 55, 58, 62])
    Ab = Ch(44, 'maj7', [55, 58, 60, 63])
    Fm9 = Ch(41, 'm7', [51, 55, 56, 60])
    G7alt = Ch(43, '7', [53, 56, 59, 63])
    Dm7b5 = Ch(38, 'm7b5', [53, 56, 60, 62])
    Eb = Ch(39, 'maj7', [55, 58, 62, 65])
    Bbsus = Ch(46, 'sus', [56, 58, 63, 65])
    I = [[Cm9], [Ab], [Fm9], [G7alt]]
    B = [[Cm9], [Ab], [Dm7b5, G7alt], [Cm9], [Cm9], [Ab], [Fm9], [G7alt]]
    C = [[Ab], [Eb], [Fm9], [Bbsus], [Ab], [Eb], [Dm7b5], [G7alt]]
    D = [[Cm9], [Ab], [Fm9], [G7alt], [Cm9], [Ab], [Dm7b5], [G7alt]]
    motif = [(0, 0, 67, 0.5, 0.64), (0, 0.5, 63, 0.5, 0.56), (0, 1, 65, 1, 0.6), (0, 2, 68, 1.5, 0.68), (0, 3.5, 67, 2.5, 0.62)]
    answer = [(2, 1.5, 63, 0.5, 0.52), (2, 2, 65, 0.5, 0.52), (2, 2.5, 67, 1, 0.56), (3, 0, 62, 2.5, 0.54)]
    motif_up = [(0, 0, 67, 0.5, 0.64), (0, 0.5, 63, 0.5, 0.56), (0, 1, 65, 1, 0.6), (0, 2, 72, 1.5, 0.68), (0, 3.5, 70, 2.5, 0.62)]
    answer_up = [(2, 1.5, 68, 0.5, 0.52), (2, 2, 67, 0.5, 0.5), (2, 2.5, 65, 1, 0.56), (3, 0, 66, 0.5, 0.5), (3, 0.5, 67, 2, 0.56)]
    phrase = motif + answer + shift(motif_up, 4) + shift(answer_up, 4)

    def arp(bar0, prog, vel=0.46, gain=0.15):
        for b, chords in enumerate(prog):
            for k, beat in enumerate((0, 1, 2.5, 3)):
                ch = chords[0] if (beat < 2 or len(chords) == 1) else chords[1]
                v = sorted(ch.v)
                m = v[[0, 2, 1, 3][k] % len(v)] + 12
                tr.lead(bar0 + b, beat, m, 0.9, vel * (1 if k == 0 else 0.82), gain, 'guitar')

    # intro: a slow heartbeat kick and a held bass under dark pushed chords
    tr.dyn = 0.88
    comp(tr, 0, I, 'push', 0.42, 0.19, tone=0.42)
    pads(tr, 0, I, 0.45, 0.08)
    bassline(tr, 0, I, 'float', 0.66, next_root=36)
    drums(tr, 0, 4, 'heart', 0.55)
    # B: the match is on: dusty kit, lazy bass, the motif in C minor on vibes
    tr.dyn = 1.0
    comp(tr, 4, B, 'lazy', 0.44, 0.18, tone=0.45)
    bassline(tr, 4, B, 'lazy', 0.74, next_root=44)
    drums(tr, 4, 8, 'dusty', 0.56)
    melody(tr, 4, phrase, 'vibes', 0.26)
    # C: half-time in the relative major; guitar broken chords climb, pads breathe
    tr.dyn = 0.9
    comp(tr, 12, C, 'float', 0.4, 0.18, tone=0.42)
    pads(tr, 12, C, 0.45, 0.08)
    bassline(tr, 12, C, 'two', 0.66, next_root=36)
    drums(tr, 12, 8, 'halftime', 0.5)
    arp(12, C)
    # D: the motif on keys with vibes an octave above, turnaround on Dm7b5 to G7alt
    tr.dyn = 1.0
    comp(tr, 20, D, 'push', 0.44, 0.18, tone=0.46)
    bassline(tr, 20, D, 'lazy', 0.74, next_root=36)
    drums(tr, 20, 8, 'dusty', 0.58)
    melody(tr, 20, phrase, 'ep', 0.27, tone=0.58)
    melody(tr, 20, motif + shift(motif_up, 4), 'vibes', 0.15, transpose=12)
    finish(tr)
    return tr, {'key': 'C minor', 'sections': [
        ('Intro', 4, 'slow heartbeat kick and a held bass under dark pushed chords and a pad'),
        ('B', 8, 'match on: dusty kit, lazy bass, the title motif in C minor on vibes'),
        ('C', 8, 'half-time in Ab and Eb: guitar broken chords climb, pads breathe'),
        ('D', 8, 'motif on keys with vibes an octave up; turnaround on Dm7b5 to G7alt'),
    ], 'motif': 'minor-key restatement (G Eb F Ab G) in B and D'}


TRACKS = [
    ('after-the-break', 'After the Break', 'Menus: Play, Career, Club, Settings (main theme)', after_the_break, False),
    ('chalk-lines', 'Chalk Lines', 'Standard racks: Neighborhood, Rooftop, Harbor, Championship, Corner Diner', chalk_lines, True),
    ('side-a-at-sunset', 'Side A at Sunset', 'Racks: Night Market, Skyline Arcade, Rainline Station, Glasshouse, Vinyl Room, Ember Theater', side_a_at_sunset, True),
    ('last-table-lit', 'Last Table Lit', 'Racks: Meridian Hall, Crown Room, Aurora Club', last_table_lit, True),
    ('find-the-angle', 'Find the Angle', 'Academy, Practice and Club Nights', find_the_angle, True),
    ('on-the-hill', 'On the Hill', 'Cups in every venue', on_the_hill, True),
    ('ranked-night', 'Ranked Night', 'Ranked Rivals', ranked_night, True),
]
