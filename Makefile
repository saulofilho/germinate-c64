# GERMINATE — build
#   make                assemble every .prg in src/ and check the size
#   make run P=hello    open build/hello.prg in VICE (window)
#   make capture P=hello SID=8580
#                       run with no window for ~6 s, save build/<P>-<SID>.wav and .png
#   make emu            build the browser emulator (docs/emu/emu.js)
#   make openroms       copy the free MEGA65 Open ROMs into docs/open-roms (used by the site)
#   make roms           copy the Commodore ROMs from VICE into docs/roms (local only, ?roms=original)
#   make web P=hello    copy the .prg into docs/prg
#   make release        germinate.prg + .sid + OGG recordings into docs/
#   make compare P=germinate SECONDS=60
#                       VICE 8580 + 6581 vs the browser emulator, bar by bar
#   make paper          figures + PDF of the paper (docs/paper/); make paper-audio first
#                       to record the full-length renders its audio figure uses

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

# ROMS=open runs VICE with the Open ROMs instead of its built-in Commodore ROMs
OPEN := third_party/open-roms/bin
VICE_ROMARGS_open := -kernal $(OPEN)/kernal_generic.rom -basic $(OPEN)/basic_generic.rom -chargen $(OPEN)/chargen_openroms.rom
VICE_ROMARGS := $(VICE_ROMARGS_$(ROMS))

run: build/$(P).prg
	$(VICE) -default $(VICE_ROMARGS) -autostartprgmode 1 -sidenginemodel $(SIDMODEL_$(SID)) -autostart $<

# ~985248 cycles per second on PAL
capture: build/$(P).prg
	$(VICE) -default $(VICE_ROMARGS) -console -sound -autostartprgmode 1 \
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

# Node build of the same emulator, for rendering WAVs with tools/render-emu.mjs
emu-node: build/emu-node.cjs
build/emu-node.cjs: web/emu.c | third_party/chips
	@mkdir -p build
	emcc -O2 -std=gnu11 -DNDEBUG -I third_party/chips $< -o $@ \
	  -sMODULARIZE=1 -sSINGLE_FILE=1 -sINITIAL_MEMORY=16MB -sENVIRONMENT=node \
	  -sEXPORTED_RUNTIME_METHODS=HEAPU8,HEAPF32,HEAPU32

# Compare VICE (reSID 8580/6581) with the browser emulator, bar by bar
compare: build/$(P).prg build/emu-node.cjs
	for sid in 8580 6581; do \
	  $(MAKE) -s capture P=$(P) SID=$$sid ROMS=open SECONDS=$(SECONDS) >/dev/null 2>&1; \
	  mv build/$(P)-$$sid.wav build/$(P)-vice-$$sid.wav; done
	node tools/render-emu.mjs build/emu-node.cjs build/$(P).prg build/$(P)-web.wav $(SECONDS)
	python3 tools/wavstats.py build/$(P)-vice-8580.wav build/$(P)-vice-6581.wav build/$(P)-web.wav

# Release files for the site: RSID for SID players, full-length OGG on both SIDs
sid: build/germinate.prg
	python3 tools/make-sid.py $< docs/germinate.sid

audio: build/germinate.prg
	@mkdir -p docs/audio
	for sid in 8580 6581; do \
	  model=$$( [ $$sid = 8580 ] && echo $(SIDMODEL_8580) || echo $(SIDMODEL_6581) ); \
	  rm -f docs/audio/germinate-$$sid.ogg; \
	  $(VICE) -default -console -sound -autostartprgmode 1 -sidenginemodel $$model \
	    -sounddev ogg -soundarg docs/audio/germinate-$$sid.ogg \
	    -limitcycles $$(( 80 * 985248 )) -autostart $< >/dev/null 2>&1; \
	  test -s docs/audio/germinate-$$sid.ogg || { echo "recording $$sid failed"; exit 1; }; done
	@ls -l docs/audio

release: all sid audio
	$(MAKE) web P=germinate

# Free replacement ROMs (MEGA65 Open ROMs, LGPL-3), used by the published site
OPENROMS_URL ?= https://github.com/MEGA65/open-roms.git
OPENROMS_REV ?= ad178dbe4d48cd6a317737a8e0e7e662f7e33d32
third_party/open-roms:
	git clone $(OPENROMS_URL) $@
	git -C $@ checkout -q $(OPENROMS_REV)

openroms: | third_party/open-roms
	@mkdir -p docs/open-roms
	cp third_party/open-roms/bin/kernal_generic.rom third_party/open-roms/bin/basic_generic.rom \
	   third_party/open-roms/bin/chargen_openroms.rom docs/open-roms/
	cp third_party/open-roms/LICENSE third_party/open-roms/COPYING third_party/open-roms/COPYING.LESSER docs/open-roms/

# Commodore ROMs copied from VICE, for local testing only (do not publish: D7)
VICE_ROMS ?= /opt/homebrew/share/vice/C64
roms:
	@mkdir -p docs/roms
	cp $(VICE_ROMS)/chargen-901225-01.bin docs/roms/chargen.bin
	cp $(VICE_ROMS)/basic-901226-01.bin docs/roms/basic.bin
	cp $(VICE_ROMS)/kernal-901227-03.bin docs/roms/kernal.bin

clean:
	rm -rf build

.PHONY: all run capture web emu emu-node compare sid audio release openroms roms clean paper paper-audio

# The paper (docs/paper/): figures from the build and the renders, then a PDF
# printed by headless Chrome from the HTML page.
paper: build/germinate.prg
	python3 tools/paper-figures.py
	node tools/paper-pdf.mjs file://$(CURDIR)/docs/paper/index.html docs/paper/germinate-paper.pdf build/chrome-prof-paper

# Full-length renders (82 s) for the paper's audio figure
paper-audio: build/germinate.prg build/emu-node.cjs
	$(MAKE) -s capture P=germinate SID=8580 SECONDS=82
	$(MAKE) -s capture P=germinate SID=6581 SECONDS=82
	node tools/render-emu.mjs build/emu-node.cjs build/germinate.prg build/germinate-web-full.wav 82
