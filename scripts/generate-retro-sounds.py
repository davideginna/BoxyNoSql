#!/usr/bin/env python3
"""Generates the retro theme's 8-bit sound cues into assets/audio/retro/.

The sounds are synthesized here from scratch (square/triangle waves, pitch
slides, short envelopes), so they belong to the project and can ship in the
installer. They are deliberately generic chiptune gestures — a rising
arpeggio, a falling one, a sweep — and do not copy any existing game's sound.

Standard library only. Run from the repo root:

    python3 scripts/generate-retro-sounds.py

then rebuild. Change a cue by editing its function below and re-running.
"""
import math
import os
import struct
import wave

RATE = 22050          # plenty for a square wave; keeps the files small
VOLUME = 0.28         # square waves are loud; the bundled mp3 cues sit about here
OUT_DIR = os.path.join(os.path.dirname(__file__), '..', 'assets', 'audio', 'retro')


def note(name: str) -> float:
    """'A4' -> 440.0, 'C#5' -> 554.37."""
    names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
    pitch, octave = name[:-1], int(name[-1])
    semitones = names.index(pitch) - 9 + (octave - 4) * 12
    return 440.0 * 2 ** (semitones / 12)


def tone(freq_start: float, seconds: float, freq_end: float | None = None,
         wave_kind: str = 'square', duty: float = 0.5, decay: float = 0.0) -> list[float]:
    """One tone, optionally sliding in pitch. `decay` > 0 fades it out exponentially."""
    freq_end = freq_start if freq_end is None else freq_end
    n = int(RATE * seconds)
    out, phase = [], 0.0
    for i in range(n):
        t = i / n
        freq = freq_start + (freq_end - freq_start) * t
        phase = (phase + freq / RATE) % 1.0
        if wave_kind == 'square':
            v = 1.0 if phase < duty else -1.0
        else:  # triangle
            v = 4 * abs(phase - 0.5) - 1
        env = math.exp(-decay * t) if decay else 1.0
        # 3 ms attack/release so the edges do not click
        edge = min(1.0, i / (RATE * 0.003), (n - i) / (RATE * 0.003))
        out.append(v * env * edge)
    return out


def silence(seconds: float) -> list[float]:
    return [0.0] * int(RATE * seconds)


def sequence(*parts: list[float]) -> list[float]:
    return [s for p in parts for s in p]


def connect() -> list[float]:
    # Power-on: quick rising major arpeggio, last note held.
    return sequence(*(tone(note(n), 0.06, duty=0.25) for n in ['C5', 'E5', 'G5']),
                    tone(note('C6'), 0.18, duty=0.25, decay=3))


def disconnect() -> list[float]:
    # Power-off: the same shape falling, on a softer triangle.
    return sequence(*(tone(note(n), 0.07, wave_kind='triangle') for n in ['C6', 'G5', 'E5']),
                    tone(note('C5'), 0.22, wave_kind='triangle', decay=3))


def refresh() -> list[float]:
    # Short upward sweep, twice.
    sweep = tone(300, 0.07, 900, duty=0.125)
    return sequence(sweep, silence(0.02), tone(450, 0.09, 1350, duty=0.125, decay=2))


def success() -> list[float]:
    # Pick-up: three quick ascending notes, the last ringing out.
    return sequence(tone(note('G5'), 0.05, duty=0.5), tone(note('D6'), 0.05, duty=0.5),
                    tone(note('G6'), 0.22, duty=0.5, decay=5))


def error() -> list[float]:
    # Two low buzzes and a falling one: unmistakably "no".
    buzz = lambda f, s: tone(f, s, duty=0.5)
    return sequence(buzz(note('A3'), 0.08), silence(0.04), buzz(note('A3'), 0.08), silence(0.04),
                    tone(note('A3'), 0.32, note('D3'), duty=0.5, decay=2))


def write(name: str, samples: list[float]) -> None:
    path = os.path.join(OUT_DIR, f'{name}.wav')
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, s)) * VOLUME * 32767))
                               for s in samples))
    print(f'{path}  {os.path.getsize(path)} bytes')


if __name__ == '__main__':
    os.makedirs(OUT_DIR, exist_ok=True)
    for name, fn in [('connect', connect), ('disconnect', disconnect), ('refresh', refresh),
                     ('success', success), ('error', error)]:
        write(name, fn())
