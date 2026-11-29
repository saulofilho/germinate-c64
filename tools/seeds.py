#!/usr/bin/env python3
"""Rank 8-bit LFSR seeds by how musical their 2-bar melody is.

The intro clocks a Galois LFSR (taps $B8) once per sixteenth and reseeds it
every 2 bars, so each seed gives a 32-step phrase that plays twice per section.
The low 3 bits pick a scale degree; 0 is a rest.

Usage: tools/seeds.py [--top N] [--show SEED ...]

The score is a rough, by-numbers stand-in for listening (to be checked by ear):
  + phrase starts on a note on the downbeat, and on the tonic or the fifth
  + rests between 15 % and 35 % (room to breathe, but no long silences)
  + mostly small steps (scale-degree leaps of 1-2), few big jumps
  + ends on tonic/fifth/octave in the last 4 steps
  + uses at least 5 different notes
  - more than 3 rests in a row, or the same note more than 3 times in a row
"""
import sys

TAPS = 0xB8
NAMES = ["-", "D", "E", "F#", "A", "B", "C", "D'"]  # D mixolydian (pentatonic + b7)
STABLE = {1, 4, 7}                                   # tonic, fifth, octave


def phrase(seed, n=32):
    s, out = seed, []
    for _ in range(n):
        lsb = s & 1
        s >>= 1
        if lsb:
            s ^= TAPS
        out.append(s & 7)
    return out


def score(p):
    notes = [d for d in p if d]
    rests = p.count(0) / len(p)
    sc = 0.0
    if p[0] and p[0] in STABLE:
        sc += 3
    elif p[0]:
        sc += 1
    sc += 3 if 0.15 <= rests <= 0.35 else -abs(rests - 0.25) * 10
    steps = [abs(b - a) for a, b in zip(notes, notes[1:])]
    if steps:
        small = sum(1 for x in steps if x <= 2) / len(steps)
        big = sum(1 for x in steps if x >= 5) / len(steps)
        sc += 6 * small - 6 * big
    tail = [d for d in p[-4:] if d]
    if tail and tail[-1] in STABLE:
        sc += 2
    sc += 1 if len(set(notes)) >= 5 else -2
    run, best_rest, best_same = 1, 0, 0
    for a, b in zip(p, p[1:]):
        run = run + 1 if a == b else 1
        if a == b == 0:
            best_rest = max(best_rest, run)
        elif a == b:
            best_same = max(best_same, run)
    if best_rest > 3:
        sc -= 3
    if best_same > 3:
        sc -= 3
    return sc


def show(seed):
    p = phrase(seed)
    bars = [" ".join(f"{NAMES[d]:>2}" for d in p[i:i + 16]) for i in (0, 16)]
    return f"${seed:02X} score {score(p):5.2f} | {bars[0]} | {bars[1]}"


def main(argv):
    if "--show" in argv:
        for s in argv[argv.index("--show") + 1:]:
            print(show(int(s, 16)))
        return 0
    top = int(argv[argv.index("--top") + 1]) if "--top" in argv else 12
    ranked = sorted(range(1, 256), key=lambda s: -score(phrase(s)))
    for s in ranked[:top]:
        print(show(s))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
