#!/usr/bin/env python3
"""Visual study: build every visual variant for real and record its size.

Usage: tools/visual-study.py

Each variant is a small spec (rule, seed mask, column mask, blank bottom row,
or "feed" = the first version). From the spec this script writes the 6502 code
of the `visual` block, swaps it into src/germinate.asm, assembles the result
with 64tass into docs/prg/variants/<id>.prg (the site's emulator can run any
of them), and writes docs/variants.json with the real sizes. docs/sim.js
simulates the same specs in JavaScript (the site draws its previews with it); tools/check-study.mjs checks the
simulation against the emulator and prints a few measurements per variant.
"""
import json
import os
import re
import subprocess
import sys

VARIANTS = [
    # id, title, rule, seed, mask, blankrow, feed, note
    ("A", "First release", "r102", 0x11, None, False, False,
     "Rule 102 (each row from the row below and its right neighbour), one or two dots planted on the downbeat. Shapes lean, and cells join into stripes and grids."),
    ("B", "Rule 102, one dot", "r102", 0x08, None, False, False,
     "Same rule, a single dot in the middle (when the LFSR has that bit set)."),
    ("C", "Rule 90", "r90", 0x11, None, False, False,
     "Rule 90: each row from both neighbours below. Symmetric Sierpinski triangles; same seed as the current version."),
    ("D", "Rule 90, centre seed", "r90", 0x18, None, False, False,
     "Rule 90 from one or two dots in the centre: an upright, centred tree."),
    ("E", "Rule 90, centre, blank row", "r90", 0x18, None, True, False,
     "As D, written one row higher, so the glyph's bottom row stays empty: a gap between trees, for free."),
    ("F", "Rule 90, centre, gaps (the intro)", "r90", 0x18, 0x7E, True, False,
     "As E, plus the outer columns masked off: every tree sits in its own little frame. Chosen for the intro: no joins between cells, fullest trees, rarely empty."),
    ("G", "Rule 90, one dot, gaps", "r90", 0x08, 0x7E, True, False,
     "As F with a single seed dot: thinner trees that appear only when the melody sets that bit."),
    ("H", "Rule 30, one dot, gaps", "r30", 0x08, 0x7E, True, False,
     "Rule 30 (left XOR (centre OR right)): irregular, more organic growth."),
    ("K", "Rule 90, blank row", "r90", 0x11, None, True, False,
     "Rule 90 with the current seed (one or two dots), written one row higher: symmetric triangles with a gap between rows of trees."),
    ("L", "Rule 90, gaps", "r90", 0x11, 0x7E, True, False,
     "As K, plus the outer columns masked off: every tree in its own frame."),
    ("I", "First version (texture)", "r102", None, None, False, True,
     "The first Phase 3 version: the LFSR is mixed into every row. A dense woven texture."),
    ("J", "First release + gaps", "r102", 0x11, 0x7E, True, False,
     "The first release's rule and seed, with the blank row and the column mask."),
]

INTRO = "F"                     # the variant src/germinate.asm uses

RULE_ASM = {
    # A = new row. The glyph variable is overwritten right after, so the
    # rules may use it as scratch: shifting it in place saves a temp.
    "r102": ["lda glyph", "asl", "eor glyph               ; rule 102: (g<<1) ^ g"],
    "r90": ["lda glyph", "asl", "lsr glyph", "eor glyph               ; rule 90: (g<<1) ^ (g>>1)"],
    "r30": ["lda glyph", "lsr", "ora glyph", "asl glyph", "eor glyph               ; rule 30: (g|g>>1) ^ (g<<1)"],
}


def visual_block(rule, seed, mask, blankrow, feed):
    ins = ["lda pos0", "and #7", "eor #7", "tay"] + RULE_ASM[rule]
    if feed:
        ins += ["eor lfsr"]
    else:
        ins += ["cpy #7", "bne +", "lda lfsr", f"and #${seed:02x}"]
    lines = ["visual  " + ins[0]] + ["        " + i for i in ins[1:]]
    lines.append("+       sta glyph")
    if mask is not None:
        lines.append(f"        and #${mask:02x}")
    lines.append("        sta $38ff,y" if blankrow else "        sta $3900,y")
    return "\n".join(lines) + "\n"


def main():
    src = open("src/germinate.asm").read()
    m = re.search(r"^visual  lda pos0\n.*?^\s+sta \$(?:3900|38ff),y\n", src, re.S | re.M)
    if not m:
        print("could not find the visual block in src/germinate.asm")
        return 1
    if "tmp     =" not in src:
        src = src.replace("glyph   = $f8", "glyph   = $f8\ntmp     = $fe                   ; scratch (study variants)", 1)
        m = re.search(r"^visual  lda pos0\n.*?^\s+sta \$(?:3900|38ff),y\n", src, re.S | re.M)
    os.makedirs("build/study", exist_ok=True)
    os.makedirs("docs/prg/variants", exist_ok=True)
    out = []
    for vid, title, rule, seed, mask, blankrow, feed, note in VARIANTS:
        block = visual_block(rule, seed, mask, blankrow, feed)
        asm = src[:m.start()] + block + src[m.end():]
        path = f"build/study/{vid}.asm"
        open(path, "w").write(asm)
        prg = f"docs/prg/variants/{vid}.prg"
        r = subprocess.run(["64tass", "--cbm-prg", "-q", "-o", prg, path],
                           capture_output=True, text=True)
        if r.returncode:
            print(vid, r.stderr)
            return 1
        size = os.path.getsize(prg)
        out.append(dict(id=vid, title=title, intro=(vid == INTRO), rule=rule, seed=seed, mask=mask, blankrow=blankrow,
                        feed=feed, note=note, bytes=size, free=256 - size, asm=block))
        print(f"{vid}  {size:3d} bytes  {256 - size:+3d}  {title}")
    json.dump(out, open("docs/variants.json", "w"), indent=1)
    print("wrote docs/variants.json and docs/prg/variants/*.prg")
    return 0


if __name__ == "__main__":
    sys.exit(main())
