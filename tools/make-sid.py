#!/usr/bin/env python3
"""Wrap the intro .prg into an RSID file for SID players (sidplayfp, VICE vsid, HVSC).

Usage: tools/make-sid.py build/germinate.prg docs/germinate.sid

RSID (not PSID) because the intro needs a real C64 environment: it installs
its own IRQ through the Kernal vector and never returns from its init. The
init address is the code right after the BASIC line ($080d), and the file is
marked PAL, for both 6581 and 8580.
"""
import struct
import sys

NAME = "Germinate"
AUTHOR = "saulofilho"
RELEASED = "2026 saulofilho"
INIT = 0x080D


def field(text):
    raw = text.encode("latin-1")[:32]
    return raw + b"\0" * (32 - len(raw))


def main(argv):
    if len(argv) != 2:
        print(__doc__)
        return 2
    prg = open(argv[0], "rb").read()
    load = prg[0] | prg[1] << 8
    assert load >= 0x07E8, "RSID data must load at $07e8 or above"
    flags = (1 << 2) | (3 << 4)          # clock: PAL; SID model: 6581 and 8580
    header = (
        b"RSID"
        + struct.pack(">HHHHHHHI", 2, 0x7C, 0, INIT, 0, 1, 1, 0)
        + field(NAME) + field(AUTHOR) + field(RELEASED)
        + struct.pack(">HBBBB", flags, 0, 0, 0, 0)
    )
    assert len(header) == 0x7C, len(header)
    open(argv[1], "wb").write(header + prg)   # data starts with the load address
    print(f"{argv[1]}: {len(header) + len(prg)} bytes, load ${load:04x}, init ${INIT:04x}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
