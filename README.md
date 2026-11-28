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
| `make roms` | copies the C64 ROMs from VICE into `docs/roms/` (local testing only) |
| `make web P=hello` | copies the `.prg` into `docs/prg/` |

Then serve `docs/` (for example `python3 -m http.server --directory docs`) and open `index.html?prg=hello`.

To test the page without a visible browser: `node tools/browser-test.mjs "http://localhost:8000/?prg=hello" shot.png /tmp/chrome-profile` (needs Google Chrome).

## ROMs

The emulator needs the C64 KERNAL, BASIC and character ROMs. They are copyrighted and are **not** in this repository; `make roms` copies them from a local VICE install. Until that is solved (decision D7 in the plan), the browser page only works locally.

## Credits

The browser emulator is [floooh/chips](https://github.com/floooh/chips) by Andre Weissflog, under the zlib licence ([docs/emu/LICENSE-chips.txt](docs/emu/LICENSE-chips.txt)). `docs/emu/emu.js` is a build of it with a small wrapper ([web/emu.c](web/emu.c)).
