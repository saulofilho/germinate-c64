// Generate the site icons and the social share thumbnail.
// Usage: node tools/make-share-images.mjs /path/to/temp-chrome-profile
// Writes docs/favicon.svg, docs/favicon-32.png, docs/apple-touch-icon.png and
// docs/share.png (1200×630). Text uses the Open ROMs character set (LGPL-3).
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const prof = process.argv[2] || '/tmp/germinate-chrome';
const PAL = { bg: '#352879', border: '#6C5EB5', L: '#9AD284', S: '#588D43', Y: '#B8C76F', O: '#6F4F25', W: '#FFFFFF', C: '#70A4B2' };

// 16×16 icon: a seed with a sprout. L light green, S green, Y yellow
const ICON = [
  '................',
  '................',
  '...LLL..........',
  '..LLLLL...LLL...',
  '..LLLLLL.LLLLL..',
  '...LLLLLSLLLLL..',
  '.....LLLSLLLL...',
  '........S.......',
  '........S.......',
  '........S.......',
  '.......SS.......',
  '.....YYYYYY.....',
  '....YYYYYYYY....',
  '....YYYYYYYY....',
  '.....YYYYYY.....',
  '................',
];

// favicon.svg straight from the grid
let rects = '';
ICON.forEach((row, y) => [...row].forEach((c, x) => {
  if (c !== '.') rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${PAL[c]}"/>`;
}));
fs.writeFileSync('docs/favicon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">` +
  `<rect width="16" height="16" rx="2" fill="${PAL.bg}"/>${rects}</svg>\n`);

const chargen = fs.readFileSync('docs/open-roms/chargen_openroms.rom').toString('base64');

const page = `<!doctype html><html><body style="margin:0;background:#000">
<canvas id="share" width="1200" height="630"></canvas>
<canvas id="i32" width="32" height="32"></canvas>
<canvas id="i180" width="180" height="180"></canvas>
<script>
const PAL = ${JSON.stringify(PAL)};
const ICON = ${JSON.stringify(ICON)};
const CH = Uint8Array.from(atob('${chargen}'), c => c.charCodeAt(0));
// screen code for A-Z, 0-9, space and a few signs (upper-case set)
const code = ch => ch >= 'A' && ch <= 'Z' ? ch.charCodeAt(0) - 64 : ch === ' ' ? 32 : ch.charCodeAt(0);
function text(g, s, x, y, scale, col) {
  g.fillStyle = col;
  [...s].forEach((ch, i) => {
    const base = code(ch) * 8;
    for (let r = 0; r < 8; r++) for (let b = 0; b < 8; b++)
      if (CH[base + r] & (128 >> b)) g.fillRect(x + (i * 8 + b) * scale, y + r * scale, scale, scale);
  });
}
// glyphs for the plant (same idea as the mood board)
const GLYPH = {
  seed:   [0x00,0x00,0x18,0x3c,0x3c,0x18,0x00,0x00],
  stem:   [0x18,0x18,0x18,0x18,0x18,0x18,0x18,0x18],
  branch: [0x81,0x42,0x24,0x18,0x18,0x24,0x42,0x81],
  leaf:   [0x00,0x0e,0x1f,0x3e,0x7c,0xf8,0x70,0x00],
  flower: [0x18,0x5a,0x3c,0xff,0xff,0x3c,0x5a,0x18],
  up:     [0x03,0x07,0x0e,0x1c,0x38,0x70,0xe0,0xc0],   // '/'
  down:   [0xc0,0xe0,0x70,0x38,0x1c,0x0e,0x07,0x03],   // '\\'
};
function glyph(g, gl, x, y, s, col) {
  g.fillStyle = col;
  for (let r = 0; r < 8; r++) for (let b = 0; b < 8; b++)
    if (gl[r] & (128 >> b)) g.fillRect(x + b * s, y + r * s, s, s);
}

// ---- share.png
const g = document.getElementById('share').getContext('2d');
g.fillStyle = PAL.border; g.fillRect(0, 0, 1200, 630);
const X0 = 48, Y0 = 39, S = 3, COLS = 46, ROWS = 23;   // inner screen 1104×552
g.fillStyle = PAL.bg; g.fillRect(X0, Y0, COLS * 8 * S, ROWS * 8 * S);
// rule 90 from one seed in the bottom row, growing upward on the right.
// A cell whose parent is down-left draws '/', down-right draws '\\';
// the top generation gets leaves and a few flowers.
let row = new Array(COLS).fill(0); const mid = 34, GENS = 11; row[mid] = 1; let tips = 0;
glyph(g, GLYPH.seed, X0 + mid * 24, Y0 + (ROWS - 1) * 24, S, PAL.Y);
for (let gen = 1; gen <= GENS; gen++) {
  const prev = row;
  row = prev.map((_, x) => (prev[x - 1] || 0) ^ (prev[x + 1] || 0));
  const y = ROWS - 1 - gen;
  row.forEach((v, x) => {
    if (!v) return;
    const px = X0 + x * 24, py = Y0 + y * 24;
    if (gen === GENS) {
      const fl = (++tips) % 3 === 2;
      glyph(g, fl ? GLYPH.flower : GLYPH.leaf, px, py, S, fl ? PAL.Y : PAL.L);
    } else {
      glyph(g, prev[x - 1] ? GLYPH.up : GLYPH.down, px, py, S, PAL.S);
    }
  });
}
text(g, 'GERMINATE', X0 + 48, Y0 + 60, 9, PAL.W);
text(g, '256-BYTE COMMODORE 64 INTRO', X0 + 48, Y0 + 168, 3, PAL.C);
text(g, 'A BAIAO THAT SPROUTS FROM A SEED', X0 + 48, Y0 + 210, 3, PAL.L);
text(g, 'READY.', X0 + 48, Y0 + 300, 3, PAL.C);
g.fillStyle = PAL.C; g.fillRect(X0 + 48, Y0 + 330, 24, 24);   // cursor

// ---- icons
for (const [id, n] of [['i32', 32], ['i180', 180]]) {
  const c = document.getElementById(id).getContext('2d');
  c.fillStyle = PAL.bg; c.fillRect(0, 0, n, n);
  const s = n / 16;
  ICON.forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch !== '.') { c.fillStyle = PAL[ch]; c.fillRect(Math.round(x * s), Math.round(y * s), Math.ceil(s), Math.ceil(s)); }
  }));
}
window.out = {
  share: document.getElementById('share').toDataURL('image/png'),
  i32: document.getElementById('i32').toDataURL('image/png'),
  i180: document.getElementById('i180').toDataURL('image/png'),
};
</script></body></html>`;

const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ['--headless=new', '--remote-debugging-port=9335', '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let t;
for (let i = 0; i < 50 && !t; i++) { await sleep(200); try { t = (await (await fetch('http://127.0.0.1:9335/json')).json()).find(x => x.type === 'page'); } catch {} }
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pend = {};
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; } };
const send = (method, params = {}) => new Promise(r => { pend[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
await send('Page.enable');
const frame = (await send('Page.getFrameTree')).result.frameTree.frame.id;
await send('Page.setDocumentContent', { frameId: frame, html: page });
await sleep(500);
const r = await send('Runtime.evaluate', { expression: 'window.out', returnByValue: true });
const out = r.result.result.value;
const save = (f, url) => fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
save('docs/share.png', out.share);
save('docs/favicon-32.png', out.i32);
save('docs/apple-touch-icon.png', out.i180);
console.log('wrote docs/favicon.svg, docs/favicon-32.png, docs/apple-touch-icon.png, docs/share.png');
ws.close(); chrome.kill(); process.exit(0);
