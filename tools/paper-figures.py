#!/usr/bin/env python3
"""Draw the figures of the GERMINATE paper (docs/paper/fig/*.svg).

Usage: python3 tools/paper-figures.py

Everything is computed here or read from files the build already makes, so
the figures can be redrawn after any change to the intro:
  - the melody and the glyph come from the same logic as src/germinate.asm
    (mirrored from docs/sim.js);
  - the byte map comes from build/germinate.labels (run `make` first);
  - the variant study comes from docs/variants.json;
  - the audio figure comes from full-length renders, if present:
    build/germinate-8580.wav, build/germinate-6581.wav (make capture
    P=germinate SID=... SECONDS=82) and build/germinate-web-full.wav
    (node tools/render-emu.mjs build/emu-node.cjs build/germinate.prg
    build/germinate-web-full.wav 82).
Standard library only.
"""
import json
import math
import os
import re
import struct
import wave

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs", "paper", "fig")

SEEDS = [0x00, 0x13, 0x98, 0xC2, 0xC4, 0xA2, 0x48, 0xAE]
SECTIONS = ["SEED", "SPROUT", "ROOT", "STEM", "LEAF", "FLOWER", "DROUGHT", "FRUIT"]
NOTES = ["–", "D", "E", "F♯", "A", "B", "C", "D′"]
# C64 palette (Pepto), for the border colours = section number
C64 = ["#000000", "#ffffff", "#68372b", "#70a4b2", "#6f3d86", "#588d43", "#352879", "#b8c76f"]
INK = "#111"
GREY = "#999"
LIGHT = "#ddd"
ACCENT = "#352879"   # C64 blue
ACCENT2 = "#c0602a"  # orange, second series
FONT = "font-family='Helvetica Neue, Helvetica, Arial, sans-serif'"


def svg(w, h, body):
    return (f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {w} {h}' "
            f"width='{w}' height='{h}' {FONT} font-size='10' fill='{INK}'>\n{body}\n</svg>\n")


def text(x, y, s, size=10, anchor="start", weight="normal", fill=INK, extra=""):
    s = s.replace("&", "&amp;").replace("<", "&lt;")
    return (f"<text x='{x:.1f}' y='{y:.1f}' font-size='{size}' text-anchor='{anchor}' "
            f"font-weight='{weight}' fill='{fill}' {extra}>{s}</text>")


def rect(x, y, w, h, fill, stroke="none", sw=0.5):
    return f"<rect x='{x:.2f}' y='{y:.2f}' width='{w:.2f}' height='{h:.2f}' fill='{fill}' stroke='{stroke}' stroke-width='{sw}'/>"


def line(x1, y1, x2, y2, stroke=INK, sw=0.5, dash=""):
    d = f" stroke-dasharray='{dash}'" if dash else ""
    return f"<line x1='{x1:.2f}' y1='{y1:.2f}' x2='{x2:.2f}' y2='{y2:.2f}' stroke='{stroke}' stroke-width='{sw}'{d}/>"


def write(name, content):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name), "w") as f:
        f.write(content)
    print("wrote", os.path.relpath(os.path.join(OUT, name), ROOT))


# ------------------------------------------------------------------ the intro's logic
def lfsr_step(s):
    return (s >> 1) ^ 0xB8 if s & 1 else s >> 1


def melody(seed, n=32):
    """Scale degrees (0 = rest) of the 2-bar phrase a seed plays."""
    s, out = seed, []
    for _ in range(n):
        s = lfsr_step(s)
        out.append(s & 7)
    return out


RULES = {
    "r102": lambda g: ((g << 1) ^ g) & 255,
    "r90": lambda g: ((g << 1) ^ (g >> 1)) & 255,
    "r30": lambda g: ((g << 1) ^ (g | (g >> 1))) & 255,
}


def glyph_at(v, upto):
    """The 8 glyph bytes after sixteenth `upto`, for a variant spec (see docs/sim.js)."""
    lfsr = g = 0
    glyph = [0] * 8
    for p in range(upto + 1):
        x = p >> 6
        if p & 31 == 0:
            lfsr = SEEDS[x]
        lfsr = lfsr_step(lfsr)
        y = 7 - (p & 7)
        n = RULES[v["rule"]](g)
        if v.get("feed"):
            n ^= lfsr
        elif y == 7:
            n = lfsr & v["seed"]
        g = n
        out = n if v.get("mask") is None else n & v["mask"]
        row = y - 1 if v.get("blankrow") else y
        if row >= 0:
            glyph[row] = out
    return glyph


INTRO = {"rule": "r90", "seed": 0x18, "mask": 0x7E, "blankrow": True, "feed": False}


def draw_glyph(x0, y0, glyph, px, on=ACCENT, off="#e8e6f2", grid=True, fresh=None):
    out = [rect(x0, y0, 8 * px, 8 * px, off)]
    for r, byte in enumerate(glyph):
        col = on if fresh is None or r in fresh else "#b9b3d9"
        for c in range(8):
            if byte & (0x80 >> c):
                out.append(rect(x0 + c * px, y0 + r * px, px, px, col))
    if grid:
        for i in range(9):
            out.append(line(x0 + i * px, y0, x0 + i * px, y0 + 8 * px, "#fff", 0.3))
            out.append(line(x0, y0 + i * px, x0 + 8 * px, y0 + i * px, "#fff", 0.3))
    return "\n".join(out)


# ------------------------------------------------------------------ figure: growth
def fig_growth():
    """One half bar: the glyph after each of its 8 sixteenths, then tiled."""
    # pick a half bar in STEM (section 3) whose seed has both middle bits
    start = None
    for p in range(3 * 64, 4 * 64, 8):
        lf = 0
        for q in range(p + 1):
            if q & 31 == 0:
                lf = SEEDS[q >> 6]
            lf = lfsr_step(lf)
        if lf & 0x18 == 0x18:
            start = p
            break
    start = start if start is not None else 3 * 64
    px, gap = 7, 12
    w = 8 * (8 * px + gap) - gap + 20 + 3 * 8 * 3 + 16
    h = 24 * 3 + 50
    body = []
    for k in range(8):
        x = 10 + k * (8 * px + gap)
        fresh = set(range(6 - k, 7))  # rows written since the downbeat
        body.append(draw_glyph(x, 22, glyph_at(INTRO, start + k), px, fresh=fresh))
        lab = "downbeat" if k == 0 else f"+{k}"
        body.append(text(x + 4 * px, 22 + 8 * px + 14, lab, 9, "middle", fill="#444"))
        if k in (0, 3, 6):
            body.append(text(x + 4 * px, 15, "kick" if k == 0 else "bass", 8.5, "middle", "bold", ACCENT2))
    # the same 8 bytes, tiled 3x3 as the screen shows them
    tx = 10 + 8 * (8 * px + gap) + 4
    g = glyph_at(INTRO, start + 7)
    tp = 3
    for i in range(3):
        for j in range(3):
            body.append(draw_glyph(tx + i * 8 * tp * 1.0, 22 + j * 8 * tp * 1.0, g, tp, grid=False))
    body.append(text(tx + 12 * tp, 22 + 24 * tp + 12, "on screen", 9, "middle", fill="#444"))
    body.append(text(10, h - 2, f"sixteenths {start}–{start + 7} (section {SECTIONS[start >> 6]}); pale rows are left from the previous half bar", 8.5, fill="#666"))
    write("growth.svg", svg(round(w), h, "\n".join(body)))


# ------------------------------------------------------------------ figure: score
def fig_score():
    """The 8-section script: melody piano roll, waveform, bass, octave, cutoff, border."""
    cw = 2.6                      # width of a sixteenth
    secw = 64 * cw                # 4 bars = 64 sixteenths
    left = 78
    w = left + 8 * secw / 2 + 10  # draw each section at half width: 2 phrase repeats -> show one
    # show one 2-bar phrase per section (32 sixteenths), since it repeats
    pw = 32 * cw
    w = left + 8 * pw + 8 * 4 + 10
    roll_top, roll_h = 30, 7 * 6
    rows_y = roll_top + roll_h + 12
    h = rows_y + 4 * 14 + 6
    body = []
    wave_name = {0x10: "tri", 0x20: "saw", 0x40: "pulse", 0x00: "—"}
    for s, seed in enumerate(SEEDS):
        x0 = left + s * (pw + 4)
        body.append(rect(x0, 4, pw, 12, C64[s], stroke="#888", sw=0.4))
        body.append(text(x0 + pw / 2, 13, SECTIONS[s], 9, "middle", "bold",
                         "#fff" if s in (0, 2, 4, 6) else INK))
        body.append(text(x0 + pw / 2, 25, f"seed ${seed:02X}", 9, "middle", fill="#555"))
        body.append(rect(x0, roll_top, pw, roll_h, "#f4f4f4"))
        mel = melody(seed)
        for i, d in enumerate(mel):
            if d:
                y = roll_top + roll_h - d * 6
                body.append(rect(x0 + i * cw, y, cw - 0.4, 5, ACCENT if s < 5 else ACCENT2))
        for b in range(1, 2):
            body.append(line(x0 + b * 16 * cw, roll_top, x0 + b * 16 * cw, roll_top + roll_h, "#bbb", 0.4))
        wf = seed & 0x70
        rows = [
            wave_name[wf] if seed else "silent",
            "on" if seed & 0x80 else "off",
            "+1 oct" if s >= 5 else "",
        ]
        for r, val in enumerate(rows):
            body.append(text(x0 + pw / 2, rows_y + r * 14 + 9, val, 9.5, "middle",
                             fill=INK if val not in ("off", "silent", "") else GREY))
    # cutoff ramp across the piece
    cy = rows_y + 3 * 14
    x_start, x_end = left, left + 8 * pw + 7 * 4
    body.append(f"<polygon points='{x_start},{cy + 12} {x_end},{cy + 1} {x_end},{cy + 12}' fill='#d8d4ea'/>")
    labels = ["melody wave", "bass (bit 7)", "octave", "filter cutoff"]
    for r, lab in enumerate(labels):
        body.append(text(left - 6, rows_y + r * 14 + 9, lab, 9.5, "end", fill="#444"))
    body.append(text(left - 6, roll_top + 4, "D′", 9, "end", fill="#666"))
    body.append(text(left - 6, roll_top + roll_h - 1, "D", 9, "end", fill="#666"))
    body.append(text(left - 6, roll_top + roll_h / 2 + 3, "melody", 9.5, "end", fill="#444"))
    body.append(text(x_end, h - 4, "one 2-bar phrase shown per section; each plays twice (4 bars, 9.6 s). Whole piece: 32 bars, 76.8 s, then it loops.",
                     7.5, "end", fill="#666"))
    write("score.svg", svg(round(w), round(h), "\n".join(body)))


# ------------------------------------------------------------------ figure: byte map
GROUPS = [
    ("BASIC line + load address", ["load", "basend"], "#bbb"),
    ("init", ["start"], "#8a8a8a"),
    ("IRQ + kick glide", ["irq"], ACCENT),
    ("clock, cutoff, LFSR, melody", ["tick"], "#5b4fa0"),
    ("glyph (rule 90)", ["visual"], "#3d8a5a"),
    ("kick + bass", ["bassline", "bass", "kick", "trig"], ACCENT2),
    ("counter", ["count"], "#d9a05b"),
    ("tables: bass, notes, seeds", ["basslo", "notes", "seeds"], "#6a6a6a"),
]


def read_labels():
    path = os.path.join(ROOT, "build", "germinate.labels")
    labs = {}
    for ln in open(path):
        m = re.match(r"\s*(\w+)\s*=\s*\$([0-9a-fA-F]+)", ln)
        if m:
            labs[m.group(1)] = int(m.group(2), 16)
    return labs


def fig_bytes():
    labs = read_labels()
    order = ["basend", "start", "irq", "tick", "visual", "bassline", "bass", "kick", "trig",
             "count", "basslo", "notes", "seeds"]
    end = 0x0801 + os.path.getsize(os.path.join(ROOT, "build", "germinate.prg")) - 2
    sizes = {"load": 2 + (labs["basend"] - 0x0801)}  # 2-byte load address + BASIC line
    for a, b in zip(order, order[1:] + ["_end"]):
        sizes[a] = (labs[b] if b != "_end" else end) - labs[a]
    # the padding before irq belongs to init's 36 bytes in size.py's view; keep it there
    total = sum(sizes.values())
    W, bar_h = 470, 22
    scale = (W - 20) / 256
    body, x = [], 10
    legend_y = 48
    for i, (name, keys, col) in enumerate(GROUPS):
        n = sum(sizes[k] for k in keys)
        body.append(rect(x, 10, n * scale, bar_h, col, "#fff", 0.6))
        if n * scale > 16:
            body.append(text(x + n * scale / 2, 10 + bar_h / 2 + 3.5, str(n), 8.5, "middle", "bold", "#fff"))
        lx = 10 + (i // 4) * 235
        ly = legend_y + (i % 4) * 13
        body.append(rect(lx, ly - 7, 8, 8, col))
        body.append(text(lx + 11, ly, f"{name} ({n})", 9, fill="#333"))
        x += n * scale
    free = 256 - total
    body.append(rect(x, 10, free * scale, bar_h, "#fff", "#999", 0.6))
    body.append(text(x + free * scale + 3, 10 + bar_h / 2 + 3.5, f"{free} free", 8, fill="#666"))
    body.append(line(10 + 256 * scale, 6, 10 + 256 * scale, 10 + bar_h + 4, INK, 1))
    body.append(text(10 + 256 * scale, 6 - 1, "256", 7.5, "end", fill="#333"))
    write("bytes.svg", svg(W, legend_y + 48, "\n".join(body)))
    return sizes, total


# ------------------------------------------------------------------ figure: variants
def fig_variants():
    data = json.load(open(os.path.join(ROOT, "docs", "variants.json")))
    order = sorted(data, key=lambda v: (v["metrics"]["join"] > 0, v["metrics"]["join"], v["id"]))
    rowh, px = 30, 3
    W = 470
    top = 18
    rowh = 26
    bx, bw = 240, 222           # bar area for joins / empty
    body = [text(10, 11, "variant", 8, weight="bold"), text(64, 11, "glyph ×4", 8, weight="bold"),
            text(196, 11, "bytes", 8, "end", "bold"),
            text(bx, 11, "joins (copies touching)", 8, weight="bold", fill=ACCENT),
            text(bx + bw, 11, "empty time", 8, "end", "bold", ACCENT2)]
    for i, v in enumerate(order):
        y = top + i * rowh
        if v["intro"]:
            body.append(rect(4, y - 2, W - 8, rowh - 2, "#efedf8"))
        body.append(text(10, y + 16, v["id"], 11, weight="bold"))
        body.append(text(24, y + 16, v["rule"].replace("r", "rule "), 7.5, fill="#555"))
        # glyph at the end of a full half bar, tiled 2x2... pick a moment with a tree
        best = None
        for p in range(4 * 64 + 7, 6 * 64, 8):
            g = glyph_at(v, p)
            if best is None or sum(bin(b).count("1") for b in g) > sum(bin(b).count("1") for b in best):
                best = g
                if sum(bin(b).count("1") for b in g) > 10:
                    break
        # 4 copies in a row, as neighbouring cells, so joins at the edges show
        for a in range(4):
            body.append(draw_glyph(64 + a * 8 * px, y - 1, best, px, grid=False))
        body.append(text(196, y + 16, str(v["bytes"]), 9, "end"))
        j, e = v["metrics"]["join"], v["metrics"]["empty"]
        body.append(rect(bx, y + 4, bw * 0.55, 7, "#f0f0f0"))
        body.append(rect(bx, y + 4, bw * 0.55 * j, 7, ACCENT))
        body.append(text(bx + bw * 0.55 * j + 3, y + 10.5, f"{j * 100:.0f}%", 7.5, fill="#333"))
        body.append(rect(bx + bw * 0.6, y + 14, bw * 0.4, 7, "#f0f0f0"))
        body.append(rect(bx + bw * 0.6, y + 14, bw * 0.4 * e / 0.4, 7, ACCENT2))
        body.append(text(bx + bw * 0.6 - 3, y + 20.5, f"{e * 100:.0f}%", 7.5, "end", fill="#333"))
        body.append(text(202, y + 16, "intro" if v["intro"] else "", 7.5, weight="bold", fill=ACCENT))
    H = top + len(order) * rowh + 4
    write("variants.svg", svg(W, H, "\n".join(body)))
    return order


# ------------------------------------------------------------------ figure: audio
def load_wav(path):
    w = wave.open(path)
    n, ch, sw, sr = w.getnframes(), w.getnchannels(), w.getsampwidth(), w.getframerate()
    raw = w.readframes(n)
    data = struct.unpack("<%dh" % (n * ch), raw)[::ch]
    return sr, [x / 32768 for x in data]


def bar_stats(path, bars=32, bar_s=2.4):
    sr, x = load_wav(path)
    onset = next(i for i, v in enumerate(x) if abs(v) > 0.01)
    rms, hf = [], []
    for b in range(bars):
        seg = x[onset + int(b * bar_s * sr): onset + int((b + 1) * bar_s * sr)]
        if len(seg) < sr:
            break
        e = sum(v * v for v in seg) / len(seg)
        d = sum((b2 - a) ** 2 for a, b2 in zip(seg, seg[1:])) / len(seg)
        rms.append(math.sqrt(e) * 100)
        hf.append(d / e if e > 0 else 0)
    return rms, hf


def fig_audio():
    files = [("VICE 8580", "germinate-8580.wav", ACCENT),
             ("VICE 6581", "germinate-6581.wav", "#6fa0d0"),
             ("browser (floooh)", "germinate-web-full.wav", ACCENT2)]
    series = []
    for name, fn, col in files:
        p = os.path.join(ROOT, "build", fn)
        if os.path.exists(p):
            series.append((name, col) + bar_stats(p))
    if not series:
        print("skip audio.svg: no renders in build/")
        return None
    W, ph, left, gap = 470, 92, 38, 26
    bars = 32
    pw = W - left - 12
    H = 18 + 2 * ph + gap + 34
    body = []

    def panel(y0, idx, label, ymax, fmt):
        out = [rect(left, y0, pw, ph, "#fafafa", "#ccc", 0.5)]
        for s in range(8):
            out.append(rect(left + s * 4 * pw / bars, y0 + ph + 2, 4 * pw / bars, 4, C64[s], "#999", 0.3))
            if s:
                out.append(line(left + s * 4 * pw / bars, y0, left + s * 4 * pw / bars, y0 + ph, "#e2e2e2", 0.5))
        for t in range(0, 5):
            v = ymax * t / 4
            yy = y0 + ph - ph * t / 4
            out.append(text(left - 4, yy + 3, fmt(v), 7, "end", fill="#666"))
        out.append(text(left - 30, y0 + ph / 2, label, 8, "middle", fill="#333",
                        extra=f"transform='rotate(-90 {left - 30} {y0 + ph / 2})'"))
        for name, col, *vals in series:
            ys = vals[idx]
            pts = " ".join(f"{left + (i + 0.5) * pw / bars:.1f},{y0 + ph - ph * min(v, ymax) / ymax:.1f}"
                           for i, v in enumerate(ys))
            out.append(f"<polyline points='{pts}' fill='none' stroke='{col}' stroke-width='1.4'/>")
        return out

    rmax = math.ceil(max(max(s[2]) for s in series) / 2) * 2
    hmax = math.ceil(max(max(s[3]) for s in series) * 10) / 10
    body += panel(10, 0, "loudness (rms %)", rmax, lambda v: f"{v:.0f}")
    body += panel(10 + ph + gap, 1, "brightness (hf)", hmax, lambda v: f"{v:.1f}")
    yb = 10 + 2 * ph + gap + 18
    for i, (name, col, *_) in enumerate(series):
        body.append(line(left + i * 120, yb - 3, left + i * 120 + 16, yb - 3, col, 2))
        body.append(text(left + i * 120 + 20, yb, name, 8, fill="#333"))
    body.append(text(left + pw, yb, "bar →", 8, "end", fill="#666"))
    write("audio.svg", svg(W, round(H), "\n".join(body)))
    return series


def main():
    fig_growth()
    fig_score()
    sizes, total = fig_bytes()
    fig_variants()
    series = fig_audio()
    summary = {"bytes": total, "sizes": sizes}
    if series:
        summary["audio"] = {name: {"rms": [round(v, 2) for v in rms], "hf": [round(v, 3) for v in hf]}
                            for name, _, rms, hf in series}
    with open(os.path.join(OUT, "numbers.json"), "w") as f:
        json.dump(summary, f, indent=1)
    print("wrote docs/paper/fig/numbers.json")


if __name__ == "__main__":
    main()
