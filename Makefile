# GERMINATE — build
#   make                assemble every .prg in src/ and check the size
#   make run P=hello    open build/hello.prg in VICE (window)
#   make capture P=hello SID=8580
#                       run with no window for ~6 s, save build/<P>-<SID>.wav and .png
#   make emu            build the browser emulator (docs/emu/emu.js)
#   make roms           copy the C64 ROMs from VICE into docs/roms (local testing only)
#   make web P=hello    copy the .prg into docs/prg

ASM     ?= 64tass
VICE    ?= x64sc
LIMIT   ?= 256
P       ?= hello
SID     ?= 8580
SECONDS ?= 6

SRCS := $(wildcard src/*.asm)
PRGS := $(patsubst src/%.asm,build/%.prg,$(SRCS))

# ReSID: 256 = 6581, 257 = 8580
SIDMODEL_6581 := 256
SIDMODEL_8580 := 257

all: $(PRGS)

build/%.prg: src/%.asm tools/size.py
	@mkdir -p build
	$(ASM) --cbm-prg -q -o $@ -l build/$*.labels -L build/$*.lst $<
	python3 tools/size.py $@ build/$*.labels --limit $(LIMIT)

run: build/$(P).prg
	$(VICE) -default -autostartprgmode 1 -sidenginemodel $(SIDMODEL_$(SID)) -autostart $<

# ~985248 cycles per second on PAL
capture: build/$(P).prg
	$(VICE) -default -console -sound -autostartprgmode 1 \
	  -sidenginemodel $(SIDMODEL_$(SID)) \
	  -sounddev wav -soundarg build/$(P)-$(SID).wav \
	  -limitcycles $$(( $(SECONDS) * 985248 )) \
	  -exitscreenshot build/$(P)-$(SID).png \
	  -autostart $< || true
	@ls -l build/$(P)-$(SID).wav build/$(P)-$(SID).png

web: build/$(P).prg
	@mkdir -p docs/prg
	cp $< docs/prg/

# browser emulator (floooh/chips in third_party/chips, built with Emscripten)
CHIPS_URL ?= https://github.com/floooh/chips.git
CHIPS_REV ?= 7ef8776f637a6424ac615da64de6b968b06de791
third_party/chips:
	git clone $(CHIPS_URL) $@
	git -C $@ checkout -q $(CHIPS_REV)

emu: docs/emu/emu.js
docs/emu/emu.js: web/emu.c | third_party/chips
	@mkdir -p docs/emu
	emcc -O2 -std=gnu11 -DNDEBUG -I third_party/chips $< -o $@ \
	  -sMODULARIZE=1 -sEXPORT_NAME=GerminateEmu -sSINGLE_FILE=1 \
	  -sINITIAL_MEMORY=16MB -sENVIRONMENT=web \
	  -sEXPORTED_RUNTIME_METHODS=HEAPU8,HEAPF32,HEAPU32
	cp third_party/chips/LICENSE docs/emu/LICENSE-chips.txt

# Commodore ROMs copied from VICE, for local testing only (do not publish: D7)
VICE_ROMS ?= /opt/homebrew/share/vice/C64
roms:
	@mkdir -p docs/roms
	cp $(VICE_ROMS)/chargen-901225-01.bin docs/roms/chargen.bin
	cp $(VICE_ROMS)/basic-901226-01.bin docs/roms/basic.bin
	cp $(VICE_ROMS)/kernal-901227-03.bin docs/roms/kernal.bin

clean:
	rm -rf build

.PHONY: all run capture web emu roms clean
