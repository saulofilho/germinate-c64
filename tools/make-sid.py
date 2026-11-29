#!/usr/bin/env python3
"""Wrap the intro .prg into an RSID file for SID players (sidplayfp, VICE vsid, HVSC).

Usage: tools/make-sid.py build/germinate.prg docs/germinate.sid

RSID (not PSID) because the intro needs a real C64 environment: it installs
its own IRQ through the Kernal vector and never returns from its init. The
file is marked PAL, for both 6581 and 8580.

The intro installs its IRQ by writing only the vector's high byte, which
works because a freshly booted C64 points it at $ea31. SID players use their
own IRQ handlers, so the .sid appends a small preparation routine and uses it
as the init address: it writes the whole vector, enables IRQs and jumps into
the intro just after its screen clear ($0810): a SID player has no screen
editor set up, and nobody sees the screen there. The .prg is unchanged.
"""
import struct
import sys

NAME = "Germinate"
AUTHOR = "saulofilho"
RELEASED = "2026 saulofilho"
START = 0x0810                          # $080d is `jsr $e544` (clear screen)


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
    init = load + len(prg) - 2                # right after the program
    irq = 0x0831
    prep = bytes([
        0x78,                                 # sei
        0xA9, irq & 0xFF, 0x8D, 0x14, 0x03,   # lda #<irq / sta $0314
        0xA9, irq >> 8, 0x8D, 0x15, 0x03,     # lda #>irq / sta $0315
        0x58,                                 # cli
        0x4C, START & 0xFF, START >> 8,       # jmp start
    ])
    flags = (1 << 2) | (3 << 4)          # clock: PAL; SID model: 6581 and 8580
    header = (
        b"RSID"
        + struct.pack(">HHHHHHHI", 2, 0x7C, 0, init, 0, 1, 1, 0)
        + field(NAME) + field(AUTHOR) + field(RELEASED)
        + struct.pack(">HBBBB", flags, 0, 0, 0, 0)
    )
    assert len(header) == 0x7C, len(header)
    open(argv[1], "wb").write(header + prg + prep)  # data starts with the load address
    print(f"{argv[1]}: {len(header) + len(prg) + len(prep)} bytes, load ${load:04x}, init ${init:04x}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
