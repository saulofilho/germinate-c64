# GERMINATE

A 256-byte intro for the Commodore 64: a baião that sprouts from a seed. It runs on a real C64, in VICE, and in the browser.

**Status:** Phase 0 (tools) done. The intro itself is not written yet; `src/hello.asm` is a 76-byte test that flashes the border and plays a beat. See [PLAN.md](PLAN.md) for the plan and the open decisions, and [docs/moodboard](docs/moodboard/index.html) for a playable sketch of the sound and look.

## Build

Needs [64tass](https://tass64.sourceforge.net/), [VICE](https://vice-emu.sourceforge.io/) and, for the browser emulator, [Emscripten](https://emscripten.org/):

```bash
brew install tass64 vice emscripten
```

| Command | What it does |
|---|---|
| `make` | assembles every `src/*.asm` into `build/` and checks the 256-byte limit |
| `make run P=hello` | opens `build/hello.prg` in VICE |
| `make capture P=hello SID=8580` | runs VICE with no window and saves `build/hello-8580.wav` and `.png` |
| `make emu` | builds the browser emulator into `docs/emu/emu.js` |
| `make openroms` | copies the free MEGA65 Open ROMs into `docs/open-roms/` (used by the site) |
| `make roms` | copies Commodore's ROMs from VICE into `docs/roms/` (local only, not published) |
| `make web P=hello` | copies the `.prg` into `docs/prg/` |

Then serve `docs/` (for example `python3 -m http.server --directory docs`) and open `index.html?prg=hello`.

To test the page without a visible browser: `node tools/browser-test.mjs "http://localhost:8000/?prg=hello" shot.png /tmp/chrome-profile` (needs Google Chrome).

## ROMs

The emulator needs C64 KERNAL, BASIC and character ROMs. The site uses the free [MEGA65 Open ROMs](https://github.com/MEGA65/open-roms) (LGPL-3), included unmodified in [docs/open-roms](docs/open-roms/README.md); `make openroms` refreshes them. Commodore's original ROMs are copyrighted and are **not** in this repository: `make roms` copies them from a local VICE install, and `index.html?roms=original` uses them for comparison.

`make run ROMS=open` and `make capture ROMS=open` run VICE with the Open ROMs too.

## Credits

The browser emulator is [floooh/chips](https://github.com/floooh/chips) by Andre Weissflog, under the zlib licence ([docs/emu/LICENSE-chips.txt](docs/emu/LICENSE-chips.txt)). `docs/emu/emu.js` is a build of it with a small wrapper ([web/emu.c](web/emu.c)). The ROMs are the MEGA65 Open ROMs by Paul Gardner-Stephen and Roman Standzikowski (FeralChild64), under the LGPL-3.
