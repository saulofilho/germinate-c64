// Render audio from the browser emulator (floooh/chips) to a WAV, with no browser.
// Usage: node tools/render-emu.mjs build/emu-node.cjs <prg> <out.wav> <seconds> [open|original]
// build/emu-node.cjs comes from `make emu-node`.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const [emuPath, prgPath, outPath, secs = '20', roms = 'open'] = process.argv.slice(2);
const require = createRequire(import.meta.url);
const Emu = require(path.resolve(emuPath));
const RATE = 48000;

const romFiles = roms === 'original'
  ? ['docs/roms/chargen.bin', 'docs/roms/basic.bin', 'docs/roms/kernal.bin']
  : ['docs/open-roms/chargen_openroms.rom', 'docs/open-roms/basic_generic.rom', 'docs/open-roms/kernal_generic.rom'];

const M = await Emu();
romFiles.forEach((f, i) => M.HEAPU8.set(fs.readFileSync(f), M._emu_rom_ptr(i)));
M._emu_init(RATE);
const prg = fs.readFileSync(prgPath);
M.HEAPU8.set(prg, M._emu_prg_ptr());
M._emu_start(prg.length);

// run in 20 ms slices and copy each slice's new samples out of the ring
const ringPtr = M._emu_ring_ptr() >> 2, size = M._emu_ring_size();
let read = M._emu_ring_w();
const out = [];
for (let t = 0; t < Number(secs) * 1000; t += 20) {
  M._emu_exec(20000);
  const w = M._emu_ring_w();
  for (; read < w; read++) out.push(M.HEAPF32[ringPtr + (read & (size - 1))]);
}

const pcm = Buffer.alloc(44 + out.length * 2);
pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + out.length * 2, 4); pcm.write('WAVEfmt ', 8);
pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22);
pcm.writeUInt32LE(RATE, 24); pcm.writeUInt32LE(RATE * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34);
pcm.write('data', 36); pcm.writeUInt32LE(out.length * 2, 40);
out.forEach((v, i) => pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), 44 + i * 2));
fs.writeFileSync(outPath, pcm);
console.log(`${outPath}: ${(out.length / RATE).toFixed(1)} s`);
