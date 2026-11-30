// Check the study simulator (docs/study/sim.js) against the real intro running
// in the emulator, for every variant in docs/study/variants.json.
// Usage: node tools/check-study.mjs   (needs build/emu-node.cjs: make emu-node,
// and build/study/*.prg: tools/visual-study.py)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Emu = require(path.resolve('build/emu-node.cjs'));
const { simulate } = require(path.resolve('docs/study/sim.js'));
const variants = JSON.parse(fs.readFileSync('docs/study/variants.json', 'utf8'));
const roms = ['docs/open-roms/chargen_openroms.rom', 'docs/open-roms/basic_generic.rom', 'docs/open-roms/kernal_generic.rom'];

let bad = 0;
for (const v of variants) {
  const M = await Emu();
  roms.forEach((f, i) => M.HEAPU8.set(fs.readFileSync(f), M._emu_rom_ptr(i)));
  M._emu_init(48000);
  const prg = fs.readFileSync(`build/study/${v.id}.prg`);
  M.HEAPU8.set(prg, M._emu_prg_ptr());
  M._emu_start(prg.length);
  let checks = 0, fails = 0;
  for (let t = 0; t < 80; t += 1.7) {               // sample ~47 moments over the piece
    for (let k = 0; k < 85; k++) M._emu_exec(20000);
    // pos counts the *next* sixteenth; the glyph reflects the one before it
    const pos = (M._emu_peek(0xf9) | (M._emu_peek(0xfa) & 1) << 8);
    const done = (pos + 511) & 511;
    const want = simulate(v, done).glyph;
    const got = [...Array(8)].map((_, i) => M._emu_peek(0x3900 + i));
    checks++;
    if (want.join() !== got.join()) {
      fails++;
      if (fails <= 2) console.log(`  ${v.id} at sixteenth ${done}: sim ${want.map(b => b.toString(16)).join(' ')} | emu ${got.map(b => b.toString(16)).join(' ')}`);
    }
  }
  bad += fails;
  console.log(`${v.id} ${v.title.padEnd(28)} ${checks - fails}/${checks} moments match`);
}
process.exit(bad ? 1 : 0);
