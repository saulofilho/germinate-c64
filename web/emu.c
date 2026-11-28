// GERMINATE — a C64 in the browser.
// Minimal wrapper around the floooh/chips C64 emulator (zlib licence, see
// docs/emu/LICENSE-chips.txt). Built with Emscripten into docs/emu/emu.js.
//
// JS flow: write the ROMs into emu_rom_ptr(0..2), emu_init(rate), write the
// .prg into emu_prg_ptr(), emu_start(size), then every frame call
// emu_exec(microseconds), emu_video() and read audio from the ring.
#include <emscripten/emscripten.h>
#include <string.h>

#define CHIPS_IMPL
#include "chips/chips_common.h"
#include "chips/m6502.h"
#include "chips/m6526.h"
#include "chips/m6569.h"
#include "chips/m6581.h"
#include "chips/kbd.h"
#include "chips/mem.h"
#include "chips/clk.h"
#include "systems/c1530.h"
#include "chips/m6522.h"
#include "systems/c1541.h"
#include "systems/c64.h"

static c64_t sys;
static uint8_t rom_chars[0x1000], rom_basic[0x2000], rom_kernal[0x2000];
static uint8_t prg[0x10000];

// audio ring: the emulator writes, JS reads
#define RING (1 << 15)
static float ring[RING];
static volatile uint32_t ring_w = 0;

// video converted to RGBA
static uint32_t rgba[M6569_FRAMEBUFFER_WIDTH * M6569_FRAMEBUFFER_HEIGHT];
static int vid_w = 0, vid_h = 0;

static void push_audio(const float* s, int n, void* user) {
    (void)user;
    for (int i = 0; i < n; i++) ring[(ring_w + i) & (RING - 1)] = s[i];
    ring_w += n;
}

EMSCRIPTEN_KEEPALIVE uint8_t* emu_rom_ptr(int which) {
    return which == 0 ? rom_chars : which == 1 ? rom_basic : rom_kernal;
}
EMSCRIPTEN_KEEPALIVE uint8_t* emu_prg_ptr(void) { return prg; }
EMSCRIPTEN_KEEPALIVE float* emu_ring_ptr(void) { return ring; }
EMSCRIPTEN_KEEPALIVE uint32_t emu_ring_w(void) { return ring_w; }
EMSCRIPTEN_KEEPALIVE int emu_ring_size(void) { return RING; }

EMSCRIPTEN_KEEPALIVE void emu_init(int sample_rate) {
    c64_init(&sys, &(c64_desc_t){
        .audio = {
            .callback = { .func = push_audio },
            .sample_rate = sample_rate,
            .volume = 0.9f,
        },
        .roms = {
            .chars  = { .ptr = rom_chars,  .size = sizeof(rom_chars) },
            .basic  = { .ptr = rom_basic,  .size = sizeof(rom_basic) },
            .kernal = { .ptr = rom_kernal, .size = sizeof(rom_kernal) },
        },
    });
}

// Power on, wait for READY., load the .prg into memory and RUN it.
EMSCRIPTEN_KEEPALIVE int emu_start(int size) {
    c64_reset(&sys);
    for (int i = 0; i < 30; i++) c64_exec(&sys, 100000); // 3 s of boot
    if (!c64_quickload(&sys, (chips_range_t){ .ptr = prg, .size = (size_t)size })) return 0;
    c64_basic_run(&sys);
    return 1;
}

EMSCRIPTEN_KEEPALIVE uint32_t emu_exec(uint32_t micro_seconds) {
    return c64_exec(&sys, micro_seconds);
}

// Copy the visible area (with border) to RGBA and return the pointer.
EMSCRIPTEN_KEEPALIVE uint32_t* emu_video(void) {
    chips_display_info_t info = c64_display_info(&sys);
    const uint32_t* pal = (const uint32_t*)m6569_palette().ptr;
    const uint8_t* fb = (const uint8_t*)info.frame.buffer.ptr;
    const int fw = info.frame.dim.width;
    vid_w = info.screen.width;
    vid_h = info.screen.height;
    for (int y = 0; y < vid_h; y++) {
        const uint8_t* src = fb + (info.screen.y + y) * fw + info.screen.x;
        uint32_t* dst = rgba + y * vid_w;
        for (int x = 0; x < vid_w; x++) dst[x] = pal[src[x] & 15] | 0xFF000000u;
    }
    return rgba;
}
EMSCRIPTEN_KEEPALIVE int emu_video_w(void) { return vid_w; }
EMSCRIPTEN_KEEPALIVE int emu_video_h(void) { return vid_h; }

// Read a byte of CPU-visible RAM (for debugging and tests from JS).
EMSCRIPTEN_KEEPALIVE int emu_peek(int addr) { return mem_rd(&sys.mem_cpu, (uint16_t)addr); }
