# GERMINATE

A 256-byte intro for the Commodore 64: a baião that sprouts from a seed. It runs on a real C64, in VICE, and in the browser.

![The GERMINATE title card in Commodore 64 colours, with a plant growing from a seed](docs/share.png)

**Live:** https://saulofilho.github.io/germinate-c64/ — run it, pick one of twelve visual variants, listen to the 8580 and 6581 recordings, download the `.prg` or the `.sid`, or read the [paper](https://saulofilho.github.io/germinate-c64/paper/).

## What it is

`src/germinate.asm` assembles to **252 bytes** (4 to spare):

- **Music.** The Kernal's 60 Hz interrupt drives a 9-bit counter of sixteenth notes (100 bpm, 32 bars, 8 sections). Voice 1 plays a zabumba groove (3+3+2): a triangle kick that falls onto the bass note, then sawtooth bass on D, D, C, B. Voice 2 plays a melody in D mixolydian picked by an 8-bit LFSR, reseeded every two bars with the section's seed. The low-pass filter opens over the whole piece.
- **The script is 8 bytes.** Each section is one seed: its bits also choose the melody waveform and whether the bass plays. Seed 0 keeps the opening section silent.
- **Visuals.** The font is moved to RAM, so every blank cell on screen is drawn from the same 8 bytes. On each half-bar downbeat the melody plants a seed; the rows above grow by rule 90 into a symmetric Sierpinski tree that fans out upward, with an empty bottom row and side columns so the 1000 copies never touch. The border colour is the section.

## Paper

[docs/paper/](docs/paper/index.html) is a short technical paper on the intro, in the format of a 1990s SIGGRAPH paper: the clock, the sound, the 8-byte script, the glyph, the byte budget, the visual study and an audio comparison of VICE 8580, VICE 6581 and the browser emulator. On the site: https://saulofilho.github.io/germinate-c64/paper/ ([PDF](docs/paper/germinate-paper.pdf)).

Every figure is drawn by `tools/paper-figures.py` from the build, `docs/variants.json` and full-length renders, and the PDF is printed from the HTML by headless Chrome (`tools/paper-pdf.mjs`):

```bash
make paper-audio   # once: 82-second renders in VICE (8580, 6581) and the browser emulator
make paper         # figures + docs/paper/germinate-paper.pdf
```

`make paper-audio` takes about 3–4 minutes (two 82-second recordings in real time, then a fast one). Its log has lines like `Main CPU: Error - cycle limit reached.` and `DriveROM: Error - ... not found`: they are normal, VICE stops at the requested length and probes file formats before it loads the `.prg`.

What the paper measured:

- Melody notes, stored as 8-bit frequency high bytes, are within 14 cents of equal temperament; the bass notes within 0.4 cents (PAL clock).
- The LFSR (taps `$B8`) has the full period of 255.
- Over the whole piece, VICE 8580 and 6581 follow each other almost exactly (correlation 0.995 for loudness per bar, 0.999 for brightness). The browser emulator follows the shape (0.88) but is about 1.5× louder and half as bright, so the music is composed by ear in VICE.
- Brightness rises about 7× when the pulse melody enters (STEM) and about 2× again with the sawtooth an octave up (FLOWER).

## Visual variants

The site lets you run any of twelve ways to grow the glyph, each a complete `.prg` of 256 bytes or less (`docs/prg/variants/`). They were compared with real numbers before choosing the intro's:

| | Variant | Bytes | Joins | Empty |
|---|---|---|---|---|
| A | First release (rule 102) | 248 | 63% | 11% |
| C | Rule 90 | 250 | 66% | 11% |
| E | Rule 90, centre seed, blank row | 250 | 69% | 11% |
| **F** | **Rule 90, centre seed, gaps — the intro** | **252** | **0%** | **11%** |
| J | First release + gaps | 250 | 0% | 15% |
| I | First version (texture) | 242 | 99% | 0% |

"Joins" is the share of time the copies touch each other (including diagonally) and merge into stripes, bands or grids; "empty" is the share of time with no tree. All twelve, with notes, are in [docs/variants.json](docs/variants.json).

How the numbers are made:

- `python3 tools/visual-study.py` writes each variant's 6502 code from a small spec, swaps it into `src/germinate.asm` and assembles it, so every size is real. Variant F is byte-identical to `germinate.prg`.
- `node tools/check-study.mjs` runs every variant in the emulator, checks its glyph against the JavaScript simulation in `docs/sim.js` at 48 moments (all equal), and measures joins, empty time and fill.

## Install it

GERMINATE is an app: install it from the browser menu ("Install", or "Add to Home Screen" on a phone) and it opens in its own window, also without internet. `sw.js` lists the files it keeps; it is generated, and needs a rebuild when a file is added, renamed or removed.

## Build

Needs [64tass](https://tass64.sourceforge.net/), [VICE](https://vice-emu.sourceforge.io/) and, for the browser emulator, [Emscripten](https://emscripten.org/):

```bash
brew install tass64 vice emscripten
```

Run every `make` command from this folder (`germinate-c64/`), where the Makefile is; elsewhere `make` answers `No rule to make target`.

| Command | What it does |
|---|---|
| `make` | assembles every `src/*.asm` into `build/` and checks the 256-byte limit |
| `make run P=germinate` | opens the intro in VICE (`ROMS=open` uses the Open ROMs, `SID=6581` the older chip) |
| `make capture P=germinate SID=8580` | runs VICE with no window and saves a WAV and a PNG in `build/` |
| `make release` | rebuilds `germinate.prg`, the RSID `docs/germinate.sid` (`tools/make-sid.py`) and the OGG recordings in `docs/audio/` |
| `make compare P=germinate SECONDS=60` | renders VICE 8580, VICE 6581 and the browser emulator, then compares them bar by bar |
| `make emu` / `make emu-node` | builds the browser emulator (`docs/emu/emu.js`) / a Node build for tests |
| `make openroms` | copies the free MEGA65 Open ROMs into `docs/open-roms/` (used by the site) |
| `make roms` | copies Commodore's ROMs from VICE into `docs/roms/` (local only, not published) |
| `python3 tools/seeds.py` | ranks the 255 LFSR seeds by a rough melodic score (`--show 13 98` prints phrases) |
| `python3 tools/visual-study.py` | rebuilds the visual variants and `docs/variants.json` |
| `node tools/check-study.mjs` | checks the variants against the emulator and measures them |
| `make paper-audio` / `make paper` | full-length renders for the paper / its figures and PDF |
| `node tools/make-film.mjs` | 15-second 1920×1080 promo film in `build/film/`: the emulator's picture with the VICE 8580 sound, cut on the beat (needs ffmpeg and `make paper-audio`) |

Then serve `docs/` (for example `python3 -m http.server --directory docs`) and open `index.html`. `?v=C` starts on a variant, `?prg=hello` runs another program (`src/hello.asm` is the 76-byte Phase 0 test), `?noboot` skips the loading screen.

While the emulator, the ROMs and the program download, a loading screen (`docs/boot.js`) shows C64 raster stripes around a blue screen that prints `LOAD"GERMINATE",8,1`; when the downloads finish it says READY. and gives way. It only prints loading lines: the machine's real start-up is the emulator's, when you press ▶ PLANT. A key or a click skips it, it plays once per session, and with reduced motion the stripes stand still.

Tools that use Google Chrome headless, with a throwaway profile:

- `node tools/browser-test.mjs <url> shot.png <profile-dir>` clicks ▶ PLANT and checks the border and audio.
- `node tools/boot-test.mjs <base-url> <profile-dir> shot.png` checks the loading screen on a slow network: shown while loading, gone when ready, once per session, a key skips it, reduced motion, both ROM sets, phone width.
- `node tools/page-shot.mjs <url> shot.png <profile-dir> <width>` saves a full-page screenshot.
- `node tools/make-share-images.mjs <profile-dir>` regenerates the favicons and the 1200×630 share image.

See [PLAN.md](PLAN.md) for the plan, decisions and history, and [docs/moodboard](docs/moodboard/index.html) for the first playable sketch.

## ROMs

The emulator needs C64 KERNAL, BASIC and character ROMs. The site uses the free [MEGA65 Open ROMs](https://github.com/MEGA65/open-roms) (LGPL-3), included unmodified in [docs/open-roms](docs/open-roms/README.md). Commodore's original ROMs are copyrighted and are **not** in this repository: `make roms` copies them from a local VICE install, and `index.html?roms=original` uses them for comparison.

## Credits

The browser emulator is [floooh/chips](https://github.com/floooh/chips) by Andre Weissflog, under the zlib licence ([docs/emu/LICENSE-chips.txt](docs/emu/LICENSE-chips.txt)). `docs/emu/emu.js` is a build of it with a small wrapper ([web/emu.c](web/emu.c)). The ROMs are the MEGA65 Open ROMs by Paul Gardner-Stephen and Roman Standzikowski (FeralChild64), under the LGPL-3. The loading screen, [docs/boot.js](docs/boot.js), is adapted from the MM SOUNDS manager's boot animation, originally by Michael P Jones (Quixotic7) with changes by saulofilho, under the Mozilla Public License 2.0 (that file only; the MPL is file-level, so the rest of this repository is unaffected). Inspired by [A Mind Is Born](https://www.linusakesson.net/scene/a-mind-is-born/index.php) by lft.
