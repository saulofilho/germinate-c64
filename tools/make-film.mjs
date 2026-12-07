// 15-second horizontal promo film (1920x1080, 50 fps) for YouTube.
// Picture: the real intro, frame by frame, from the browser emulator (floooh/chips,
// Open ROMs), scaled 4x. Sound: the VICE 8580 render, aligned to the emulator's
// own audio by onset correlation, so every sprout still lands on its note.
// Text: drawn with the Open ROMs character set, in the C64's own border.
//
// Usage: node tools/make-film.mjs [out-dir]     (needs build/emu-node.cjs,
//        build/germinate.prg, build/germinate-8580.wav from `make paper-audio`, ffmpeg)
//
// Timeline (50 fps, 750 frames):
//   0.0-1.2  LOAD / RUN on the blue screen   (sound: last 1.2 s of SPROUT)
//   1.2-6.0  STEM, first 2 bars              (the pulse melody comes in)
//   6.0-10.8 FLOWER, first 2 bars            (sawtooth, an octave up)
//   10.8-15  end card                        (sound: FRUIT, fading out)
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const OUT = process.argv[2] || 'build/film';
fs.mkdirSync(OUT, { recursive: true });
const W = 1920, H = 1080, FPS = 50, S = 4, RATE = 48000;
const SPF = RATE / FPS;                       // 960 samples per video frame

// ---------- run the emulator ----------
const require = createRequire(import.meta.url);
const M = await require(path.resolve('build/emu-node.cjs'))();
['docs/open-roms/chargen_openroms.rom', 'docs/open-roms/basic_generic.rom', 'docs/open-roms/kernal_generic.rom']
  .forEach((f, i) => M.HEAPU8.set(fs.readFileSync(f), M._emu_rom_ptr(i)));
M._emu_init(RATE);
const prg = fs.readFileSync('build/germinate.prg');
M.HEAPU8.set(prg, M._emu_prg_ptr());
M._emu_start(prg.length);

const ringPtr = M._emu_ring_ptr() >> 2, ringSize = M._emu_ring_size();
let read = M._emu_ring_w();
const emuAudio = [];                          // samples from here on
const sectionFrame = {};                      // section -> first frame
const sampleAtFrame = [];                     // audio index at the end of each frame
const frames = new Map();                     // frame -> RGBA copy (only those we need)
const keep = (f) => (f >= 1430 && f < 1730) || (f >= 2390 && f < 2690);
const border = [];                            // bottom-right border pixel per frame
let lastPos = -1;
for (let f = 0; f < 3700; f++) {
  M._emu_exec(20000);
  const w = M._emu_ring_w();
  for (; read < w; read++) emuAudio.push(M.HEAPF32[ringPtr + (read & (ringSize - 1))]);
  sampleAtFrame[f] = emuAudio.length;
  const pos = M._emu_peek(0xf9) | (M._emu_peek(0xfa) & 1) << 8;
  if (pos % 64 === 0 && pos !== lastPos && !(pos >> 6 in sectionFrame)) sectionFrame[pos >> 6] = f;
  lastPos = pos;
  const p = M._emu_video() >> 2;
  border[f] = M.HEAPU32[p + 392 * 272 - 1];
  if (keep(f)) frames.set(f, Uint32Array.from(M.HEAPU32.subarray(p, p + 392 * 272)));
}
const vw = M._emu_video_w(), vh = M._emu_video_h();
if (vw !== 392 || vh !== 272) throw new Error(`unexpected screen ${vw}x${vh}`);
// The counter at $f9 steps a sixteenth before the section is heard and seen; the
// border is set by the same interrupt that plays the section's first note. So a
// cut goes where the border changes: sound from the start of that frame, picture
// from the next one (the first drawn whole in the new colour).
const cut = {};
for (const s of [3, 5, 7]) {
  let f = sectionFrame[s];
  while (border[f] === border[f - 1]) f++;
  cut[s] = f;
}
console.log('section counter steps at frames', sectionFrame, 'borders change at', cut);
for (const s of [3, 5]) if (!frames.has(cut[s] + 240)) throw new Error('section timing moved; update keep()');

// ---------- align the VICE 8580 render to the emulator's audio ----------
function readWav(file) {
  const b = fs.readFileSync(file);
  let o = 12, data = null, rate = 0;
  while (o < b.length) {
    const id = b.toString('ascii', o, o + 4), n = b.readUInt32LE(o + 4);
    if (id === 'fmt ') rate = b.readUInt32LE(o + 12);
    if (id === 'data') data = b.subarray(o + 8, o + 8 + n);
    o += 8 + n + (n & 1);
  }
  if (rate !== RATE) throw new Error(`${file}: ${rate} Hz`);
  const a = new Float32Array(data.length >> 1);
  for (let i = 0; i < a.length; i++) a[i] = data.readInt16LE(i * 2) / 32768;
  return a;
}
const vice = readWav('build/germinate-8580.wav');

// onset envelope: half-wave rectified rise of log energy per bin
function onsets(a, bin) {
  const n = Math.floor(a.length / bin), e = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = i * bin; j < (i + 1) * bin; j++) s += a[j] * a[j];
    e[i] = Math.log(1e-9 + s / bin);
  }
  const d = new Float32Array(n);
  for (let i = 1; i < n; i++) d[i] = Math.max(0, e[i] - e[i - 1]);
  return d;
}
// best lag (in bins) so that b[i + lag] ~ a[i], over a's bins [from, to)
function bestLag(a, b, from, to, lo, hi) {
  let best = -Infinity, at = 0;
  for (let L = lo; L <= hi; L++) {
    let s = 0;
    for (let i = from; i < to; i++) { const j = i + L; if (j >= 0 && j < b.length) s += a[i] * b[j]; }
    if (s > best) { best = s; at = L; }
  }
  return at;
}
// emu time 0 = sample at the frame SEED starts
const emu0 = sampleAtFrame[sectionFrame[0]];
const emuA = Float32Array.from(emuAudio.slice(emu0));
// The two clocks differ: VICE plays sixteenths of exactly 150 ms, the emulator's
// (Open ROMs) about 0.12% slower, so no single offset fits the whole piece. For
// each cut: a local coarse lag (5 ms bins, +-8 s of music) gets within half a
// sixteenth, then the start snaps to VICE's own beat grid, measured as the mean
// phase of its attacks. Cuts land on that grid, so the groove never stumbles.
const C = 240, ce = onsets(emuA, C), cv = onsets(vice, C);
const F = 48, fv = onsets(vice, F);
const STEP = 150;                                     // ms per sixteenth in VICE
function attackPhase(d, from, to) {                   // mean phase (ms) of strong attacks
  let cs = 0, sn = 0, last = -1e9;
  for (let i = Math.max(1, from); i < Math.min(d.length - 1, to); i++)
    if (d[i] > 1.5 && d[i] >= d[i - 1] && d[i] >= d[i + 1] && i - last > 60) {
      last = i; cs += Math.cos(2 * Math.PI * i / STEP); sn += Math.sin(2 * Math.PI * i / STEP);
    }
  return ((Math.atan2(sn, cs) / (2 * Math.PI)) * STEP + STEP) % STEP;
}
function viceDownbeat(emuSample) {                    // VICE sample of the same downbeat
  const c = Math.round(emuSample / C), span = Math.round(8 * RATE / C);
  const lag = bestLag(ce, cv, c - span, Math.min(ce.length, c + span), -60, 60) * C / F;  // in ms
  const guess = emuSample / F + lag;                  // ms in the VICE file
  const ph = attackPhase(fv, Math.round(guess) - 4000, Math.round(guess) + 4000);
  const snapped = ph + Math.round((guess - ph) / STEP) * STEP;
  console.log(`  cut at emu ${(emuSample / RATE).toFixed(3)} s: local lag ${lag.toFixed(0)} ms -> VICE downbeat ${(snapped / 1000).toFixed(3)} s`);
  return Math.round(snapped * F);
}

// ---------- the sound: VICE, cut where the picture cuts ----------
const sec = (s) => sampleAtFrame[cut[s] - 1] - emu0;       // emu sample where section s starts
const PRE = 480;                                            // switch 10 ms before each downbeat, so no attack is lost
const X = 96;                                               // 2 ms crossfade at each switch
const pieces = [                                            // [film frame of the downbeat, VICE downbeat]
  [60, viceDownbeat(sec(3))],                               // STEM (preceded by the end of SPROUT)
  [300, viceDownbeat(sec(5))],                              // FLOWER
  [540, viceDownbeat(sec(7))],                              // FRUIT
];
const mix = new Float32Array(750 * SPF);
const edges = [0, 300 * SPF - PRE, 540 * SPF - PRE, mix.length];
pieces.forEach(([frame, down], k) => {
  for (let m = edges[k]; m < edges[k + 1]; m++) {
    const g = Math.min(1, k > 0 ? (m - edges[k] + 1) / X : 1, k < 2 ? (edges[k + 1] - m) / X : 1);
    mix[m] = g * (vice[down + m - frame * SPF] || 0);
  }
});
// fade out over the last 1.4 s
const fadeLen = 70 * SPF;
for (let i = 0; i < fadeLen; i++) mix[mix.length - fadeLen + i] *= Math.cos((i / fadeLen) * Math.PI / 2) ** 2;
let peak = 0;
for (const v of mix) peak = Math.max(peak, Math.abs(v));
const gain = 0.89 / peak;                                   // -1 dBFS
const wav = Buffer.alloc(44 + mix.length * 4);
wav.write('RIFF', 0); wav.writeUInt32LE(36 + mix.length * 4, 4); wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34);
wav.write('data', 36); wav.writeUInt32LE(mix.length * 4, 40);
mix.forEach((v, i) => {
  const s = Math.round(Math.max(-1, Math.min(1, v * gain)) * 32767);
  wav.writeInt16LE(s, 44 + i * 4); wav.writeInt16LE(s, 46 + i * 4);
});
const wavPath = path.join(OUT, 'germinate-film.wav');
fs.writeFileSync(wavPath, wav);

// ---------- drawing ----------
const font = fs.readFileSync('docs/open-roms/chargen_openroms.rom').subarray(0x800);  // upper/lower set
function screenCode(ch) {
  const c = ch.charCodeAt(0);
  if (c >= 97 && c <= 122) return c - 96;     // a-z
  if (c >= 65 && c <= 90) return c;           // A-Z (shifted set)
  if (ch === '@') return 0;
  if (c >= 32 && c <= 63) return c;
  return 32;
}
const rgb = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255];   // emulator RGBA (little endian)
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

const buf = Buffer.alloc(W * H * 3);
function fill(x0, y0, w, h, c) {
  for (let y = Math.max(0, y0); y < Math.min(H, y0 + h); y++)
    for (let x = Math.max(0, x0); x < Math.min(W, x0 + w); x++) {
      const o = (y * W + x) * 3; buf[o] = c[0]; buf[o + 1] = c[1]; buf[o + 2] = c[2];
    }
}
function text(str, x, y, scale, c) {
  for (let k = 0; k < str.length; k++) {
    const g = screenCode(str[k]) * 8;
    for (let r = 0; r < 8; r++) {
      const bits = font[g + r];
      for (let b = 0; b < 8; b++) if (bits & (0x80 >> b)) fill(x + (k * 8 + b) * scale, y + r * scale, scale, scale, c);
    }
  }
}
const centred = (str, y, scale, c) => text(str, Math.round((W - str.length * 8 * scale) / 2), y, scale, c);
const typed = (str, t, perChar = 2) => str.slice(0, Math.max(0, Math.floor(t / perChar)));

// the C64 picture: 392x272 scaled 4x, one C64 row cropped top and bottom; sides in border colour
const X0 = (W - 392 * S) / 2;
const TOP = 35 * S, INNER_X = X0 + 36 * S, INNER_Y = 35 * S;   // border height on screen; inner 320x200
function c64(img) {
  fill(0, 0, W, H, rgb(img[0]));
  for (let y = 0; y < 270; y++)
    for (let x = 0; x < 392; x++) {
      const c = rgb(img[(y + 1) * 392 + x]);
      for (let dy = 0; dy < S; dy++) {
        let o = ((y * S + dy) * W + X0 + x * S) * 3;
        for (let dx = 0; dx < S; dx++, o += 3) { buf[o] = c[0]; buf[o + 1] = c[1]; buf[o + 2] = c[2]; }
      }
    }
}

const BLACK = [0, 0, 0], WHITE = [255, 255, 255];
const BLUE = hex('#352879'), LIGHTBLUE = hex('#6C5EB5');     // C64 6 and 14 (as on the site)

function blueScreen() {
  fill(0, 0, W, H, LIGHTBLUE);
  fill(INNER_X, INNER_Y, 320 * S, 200 * S, BLUE);
}
const row = (r) => INNER_Y + r * 8 * S;
const cursorOn = (f) => Math.floor(f / 16) % 2 === 0;

function bootFrame(f) {                     // 0..59
  blueScreen();
  text('LOAD"GERMINATE",8,1', INNER_X, row(1), S, LIGHTBLUE);
  if (f >= 6) text('SEARCHING FOR GERMINATE', INNER_X, row(3), S, LIGHTBLUE);
  if (f >= 14) text('LOADING', INNER_X, row(4), S, LIGHTBLUE);
  if (f >= 24) text('READY.', INNER_X, row(5), S, LIGHTBLUE);
  if (f >= 24) {
    const t = typed('RUN', f - 30, 4);
    text(t, INNER_X, row(6), S, LIGHTBLUE);
    if (f < 50 || cursorOn(f)) fill(INNER_X + t.length * 8 * S, row(6), 8 * S, 8 * S, LIGHTBLUE);
  }
}
function captions(top, bottom, t) {         // black text in the C64's own border
  centred(typed(top, t), (TOP - 8 * S) / 2, S, BLACK);
  centred(typed(bottom, t - 10), H - TOP + (TOP - 8 * S) / 2, S, BLACK);
}
function endFrame(f) {                      // 0..209
  blueScreen();
  const big = 12;
  centred('GERMINATE', row(2), big, WHITE);
  centred(typed('A 256-byte Commodore 64 intro', f - 6, 1), row(6) + 16, S, LIGHTBLUE);
  centred(typed('Run it in your browser:', f - 40, 1), row(10), S, LIGHTBLUE);
  centred(typed('saulofilho.github.io/germinate-c64', f - 66, 1), row(12), S, WHITE);
  if (f >= 110) {
    text('READY.', INNER_X, row(18), S, LIGHTBLUE);
    if (cursorOn(f)) fill(INNER_X, row(19), 8 * S, 8 * S, LIGHTBLUE);
  }
}

function render(i) {
  if (i < 60) return bootFrame(i);
  if (i < 300) {
    c64(frames.get(cut[3] + 1 + i - 60));
    return captions('GERMINATE', 'Music and graphics in 252 bytes', i - 60);
  }
  if (i < 540) {
    c64(frames.get(cut[5] + 1 + i - 300));
    return captions('The whole score is 8 bytes', 'Runs on a real C64 and in your browser', i - 300);
  }
  return endFrame(i - 540);
}

// ---------- encode ----------
const mp4 = path.join(OUT, 'germinate-film.mp4');
const ff = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y',
  '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-',
  '-i', wavPath,
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '12', '-tune', 'animation', '-pix_fmt', 'yuv420p',
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
  '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', '-shortest', mp4], { stdio: ['pipe', 'inherit', 'inherit'] });
const stills = { 20: 'boot', 200: 'stem', 470: 'flower', 700: 'end' };
for (let i = 0; i < 750; i++) {
  render(i);
  if (stills[i]) fs.writeFileSync(path.join(OUT, `still-${stills[i]}.ppm`), Buffer.concat([Buffer.from(`P6\n${W} ${H}\n255\n`), buf]));
  if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
}
ff.stdin.end();
await new Promise((r, j) => ff.on('close', (c) => (c ? j(new Error('ffmpeg ' + c)) : r())));
for (const name of Object.values(stills)) {
  const p = path.join(OUT, `still-${name}`);
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', p + '.ppm', p + '.png']);
  fs.unlinkSync(p + '.ppm');
}
console.log(`${mp4}: 15.0 s, ${W}x${H}, ${FPS} fps`);
