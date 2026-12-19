"""An original instrumental bed, generated once for the full picture edit."""

import numpy as np


SAMPLE_RATE = 48000


def score():
    rate = SAMPLE_RATE
    mix = np.zeros(18 * rate)
    rng = np.random.default_rng(42)

    def tone(at, midi, level, decay, sweep=0):
        start = round(at * rate)
        window = mix[start : start + round(6 * rate * decay)]
        t = np.arange(window.size) / rate
        freq = 440 * 2 ** ((midi - 69) / 12)
        phase = 2 * np.pi * (freq * t + sweep * (1 - np.exp(-43 * t)))
        wave = np.sin(phase) + 0.12 * np.sin(phase * 2)
        window += level * np.minimum(t * 220, 1) * np.exp(-t / decay) * wave

    chords = [
        (38, 57, 62, 65, 72),
        (34, 57, 62, 65, 69),
        (41, 57, 60, 65, 67),
        (36, 55, 60, 64, 67),
        (38, 57, 62, 65, 72),
        (31, 55, 58, 62, 69),
        (33, 55, 61, 64, 69),
        (34, 53, 57, 62, 65),
        (38, 57, 62, 65, 72),
    ]
    for bar, chord in enumerate(chords):
        start = bar * 2
        for offset in (0, 0.75, 1.5):
            tone(start + offset, chord[0], 0.25, 0.25)
        for i, midi in enumerate(chord[1:]):
            tone(start + i * 0.02, midi, 0.062, 0.52)
        for i, note in enumerate((3, 4, 2, 1)):
            beat = start + i * 0.5
            tone(beat, 33, 0.26, 0.085, 3.8)
            tone(beat + 0.25, chord[note] + 12, 0.084, 0.085)
            pos = round((beat + 0.25) * rate)
            mix[pos : pos + 2400] += 0.026 * rng.normal(size=2400) * np.exp(-np.arange(2400) / 580)
    for i, midi in enumerate([62, 65, 67, 69, 72, 74, 77, 79, 81, 84]):
        tone(4 + i * 0.084, midi, 0.082, 0.063)
    for start in [0, 10, 12, 14]:
        tone(start + 0.18, 81, 0.085, 0.068)
        tone(start + 0.30, 86, 0.087, 0.13)
    mix[-24000:] *= np.linspace(1, 0, 24000)
    return (np.tanh(mix * 1.45) * 32000).astype("<i2").tobytes()
