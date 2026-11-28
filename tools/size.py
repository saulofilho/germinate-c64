#!/usr/bin/env python3
"""Check the size of a .prg and print a byte map per label.

Usage: tools/size.py build/x.prg [build/x.labels] [--limit 256]

The limit counts the whole file, including the 2-byte load address.
The map uses the 64tass label list (option -l): each label "owns" the bytes
from its address up to the next label.
"""
import re
import sys


def main(argv):
    limit = 256
    args = []
    i = 0
    while i < len(argv):
        if argv[i] == "--limit":
            limit = int(argv[i + 1])
            i += 2
        else:
            args.append(argv[i])
            i += 1
    if not args:
        print(__doc__)
        return 2

    data = open(args[0], "rb").read()
    load = data[0] | data[1] << 8
    end = load + len(data) - 2
    print(f"{args[0]}: {len(data)} bytes (load ${load:04x}-${end - 1:04x}), limit {limit}")

    if len(args) > 1:
        labels = []
        for line in open(args[1]):
            m = re.match(r"\s*([A-Za-z_][\w.]*)\s*=\s*\$([0-9a-fA-F]+)", line)
            if m:
                addr = int(m.group(2), 16)
                if load <= addr < end:
                    labels.append((addr, m.group(1)))
        labels.sort()
        bounds = labels + [(end, None)]
        for (a, name), (b, _) in zip(bounds, bounds[1:]):
            print(f"  ${a:04x}  {b - a:4d}  {name}")

    free = limit - len(data)
    if free < 0:
        print(f"OVER BY {-free} bytes")
        return 1
    print(f"{free} bytes free")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
