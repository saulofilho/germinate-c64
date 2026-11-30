// GERMINATE visual variants: a JavaScript mirror of the intro's per-sixteenth
// visual code, for every variant spec in variants.json. The site draws the
// variant previews with it; tools/check-study.mjs compares it with the emulator.
(function (root) {
  // section seeds, as in src/germinate.asm
  const SEEDS = [0x00, 0x13, 0x98, 0xc2, 0xc4, 0xa2, 0x48, 0xae];

  const RULES = {
    r102: g => ((g << 1) ^ g) & 255,
    r90: g => ((g << 1) ^ (g >> 1)) & 255,
    r30: g => ((g << 1) ^ (g | (g >> 1))) & 255,
  };

  // Run the intro's visual logic from the start up to and including sixteenth
  // `upto` (0..511). Returns the 8 glyph bytes and the section.
  function simulate(v, upto) {
    let lfsr = 0, g = 0;
    const glyph = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let p = 0; p <= upto; p++) {
      const x = p >> 6;
      if ((p & 31) === 0) lfsr = SEEDS[x];                // reseed every 2 bars
      lfsr = lfsr & 1 ? (lfsr >> 1) ^ 0xb8 : lfsr >> 1;    // Galois LFSR
      const y = 7 - (p & 7);
      let n = RULES[v.rule](g);
      if (v.feed) n ^= lfsr;
      else if (y === 7) n = lfsr & v.seed;                 // downbeat: plant a seed
      g = n;
      const out = v.mask == null ? n : n & v.mask;
      const row = v.blankrow ? y - 1 : y;                  // blank row: written one higher
      if (row >= 0) glyph[row] = out;
    }
    return { glyph, section: upto >> 6 };
  }

  const api = { SEEDS, RULES, simulate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GerminateSim = api;
})(this);
