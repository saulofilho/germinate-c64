// Visual study check and measurements.
// 1. Runs every variant (docs/prg/variants/<id>.prg) in the emulator and
//    compares its glyph bytes with docs/sim.js at 48 moments over the piece.
// 2. Measures each variant from the simulation, over every sixteenth from
//    SPROUT to the end (when the melody is playing):
//      empty  share of time the glyph is blank (nothing on screen)
//      join   share of time a lit pixel touches a lit pixel of a neighbouring
//             cell (including diagonally), so the 1000 copies merge into
//             stripes, bands, grids or long diagonals instead of separate trees
//      fill   average share of lit pixels
// Usage: node tools/check-study.mjs   (needs `make emu-node` and
// `python3 tools/visual-study.py` first)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Emu = require(path.resolve('build/emu-node.cjs'));
const { simulate } = require(path.resolve('docs/sim.js'));
const variants = JSON.parse(fs.readFileSync('docs/variants.json', 'utf8'));
const roms = ['docs/open-roms/chargen_openroms.rom', 'docs/open-roms/basic_generic.rom', 'docs/open-roms/kernal_generic.rom'];
const pct = x => (100 * x).toFixed(0).padStart(3) + '%';

let bad = 0;
const rows = [];
for (const v of variants) {
  const M = await Emu();
  roms.forEach((f, i) => M.HEAPU8.set(fs.readFileSync(f), M._emu_rom_ptr(i)));
  M._emu_init(48000);
  const prg = fs.readFileSync(`docs/prg/variants/${v.id}.prg`);
  M.HEAPU8.set(prg, M._emu_prg_ptr());
  M._emu_start(prg.length);
  let checks = 0, fails = 0;
  for (let t = 0; t < 80; t += 1.7) {
    for (let k = 0; k < 85; k++) M._emu_exec(20000);
    const pos = M._emu_peek(0xf9) | (M._emu_peek(0xfa) & 1) << 8;
    const done = (pos + 511) & 511;            // pos is the next sixteenth
    const want = simulate(v, done).glyph;
    const got = [...Array(8)].map((_, i) => M._emu_peek(0x3900 + i));
    checks++;
    if (want.join() !== got.join()) fails++;
  }
  bad += fails;

  // does the glyph, tiled over the screen, touch its own neighbours?
  const joins = g => {
    const on = (r, c) => (g[(r + 8) % 8] >> (7 - ((c + 8) % 8))) & 1;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      if (!on(r, c)) continue;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr, cc = c + dc;
        if ((rr < 0 || rr > 7 || cc < 0 || cc > 7) && on(rr, cc)) return true;
      }
    }
    return false;
  };
  let empty = 0, join = 0, fill = 0, n = 0;
  for (let p = 64; p < 512; p++) {
    const g = simulate(v, p).glyph;
    n++;
    if (g.every(b => b === 0)) empty++;
    if (joins(g)) join++;
    fill += g.reduce((s, b) => s + b.toString(2).split('1').length - 1, 0) / 64;
  }
  const m = { empty: empty / n, join: join / n, fill: fill / n };
  v.metrics = Object.fromEntries(Object.entries(m).map(([k, x]) => [k, +x.toFixed(3)]));
  rows.push(`${v.id}  ${String(v.bytes).padStart(3)} B  emu ${checks - fails}/${checks}  empty ${pct(m.empty)}  join ${pct(m.join)}  fill ${pct(m.fill)}  ${v.title}`);
}
fs.writeFileSync('docs/variants.json', JSON.stringify(variants, null, 1));
console.log(rows.join('\n'));
console.log(bad ? `MISMATCHES: ${bad}` : 'simulation matches the emulator everywhere; metrics saved in docs/variants.json');
process.exit(bad ? 1 : 0);
