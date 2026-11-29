#!/usr/bin/env python3
"""Summarise WAV files bar by bar, to compare emulators by numbers as well as by ear.

Usage: tools/wavstats.py [--bar SECONDS] [--skip SECONDS] a.wav [b.wav ...]

For each file and each bar it prints:
  rms   loudness (0-100, % of full scale)
  hf    share of energy in the sample-to-sample differences, a rough
        "brightness" measure that rises when the low-pass filter opens
The first audible onset is detected and used as bar 0, so captures with
different boot times line up (use --skip to add a fixed offset).
"""
import math
import struct
import sys
import wave


def load(path):
    w = wave.open(path)
    n, ch, sw = w.getnframes(), w.getnchannels(), w.getsampwidth()
    raw = w.readframes(n)
    assert sw == 2, "16-bit WAV only"
    data = struct.unpack("<%dh" % (n * ch), raw)[::ch]
    return w.getframerate(), [x / 32768 for x in data]


def main(argv):
    bar, skip, files = 2.4, 0.0, []
    i = 0
    while i < len(argv):
        if argv[i] == "--bar":
            bar = float(argv[i + 1]); i += 2
        elif argv[i] == "--skip":
            skip = float(argv[i + 1]); i += 2
        else:
            files.append(argv[i]); i += 1
    if not files:
        print(__doc__); return 2

    table = {}
    for f in files:
        sr, d = load(f)
        onset = next((k for k, v in enumerate(d) if abs(v) > 0.02), 0)
        start = onset + int(skip * sr)
        rows = []
        k = start
        step = int(bar * sr)
        while k + step <= len(d):
            seg = d[k:k + step]
            e = sum(v * v for v in seg) / len(seg)
            de = sum((seg[j] - seg[j - 1]) ** 2 for j in range(1, len(seg))) / len(seg)
            rows.append((100 * math.sqrt(e), 100 * de / e if e else 0))
            k += step
        table[f] = rows
        print(f"{f}: {len(d) / sr:.1f} s, onset {onset / sr:.2f} s, {len(rows)} bars")

    nbars = max(len(r) for r in table.values())
    names = [f.split("/")[-1].replace(".wav", "") for f in files]
    print("\nbar  " + "  ".join(f"{n[:16]:>16}" for n in names))
    print("     " + "  ".join(f"{'rms':>7} {'hf':>8}" for _ in names))
    for b in range(nbars):
        cells = []
        for f in files:
            r = table[f]
            cells.append(f"{r[b][0]:7.1f} {r[b][1]:8.3f}" if b < len(r) else " " * 16)
        print(f"{b:3d}  " + "  ".join(cells))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
