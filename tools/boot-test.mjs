// Test the loading screen (docs/boot.js) in headless Chrome with a slow network.
// Usage: node tools/boot-test.mjs <base-url> <profile-dir> <shot.png>
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const [base, prof, shot] = process.argv.slice(2);
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ['--headless=new', '--remote-debugging-port=9338', '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let t;
for (let i = 0; i < 50 && !t; i++) { await sleep(200); try { t = (await (await fetch('http://127.0.0.1:9338/json')).json()).find(x => x.type === 'page'); } catch {} }
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pend = {}; const errors = [];
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.text); };
const send = (method, params = {}) => new Promise(r => { pend[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
const ev = async e => (await send('Runtime.evaluate', { expression: e, returnByValue: true })).result?.result?.value;
const state = () => ev(`({boot: !document.getElementById('boot').hidden, lines: document.querySelectorAll('#boot-lines p').length,
  text: [...document.querySelectorAll('#boot-lines p')].map(p => p.textContent).join(' | '),
  anim: getComputedStyle(document.getElementById('boot')).animationName, go: document.getElementById('go').textContent,
  scrollW: document.documentElement.scrollWidth})`);
const fresh = async () => { await send('Storage.clearDataForOrigin', { origin: new URL(base).origin, storageTypes: 'all' }); };
const slow = on => send('Network.emulateNetworkConditions', { offline: false, latency: on ? 150 : 0, downloadThroughput: on ? 60000 : -1, uploadThroughput: -1 });
await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
const ok = (name, cond, info) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}  ${JSON.stringify(info)}`); if (!cond) process.exitCode = 1; };

// 1. slow first visit: the screen shows while loading, then gives way
await fresh(); await slow(true);
await send('Page.navigate', { url: base });
await sleep(900);
let a = await state();
const png = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(shot, Buffer.from(png.result.data, 'base64'));
ok('shows during the download', a.boot && a.lines > 0 && a.go.includes('loading'), a);
for (let i = 0; i < 60 && (await state()).go.includes('loading'); i++) await sleep(250);
await sleep(900);
a = await state();
ok('gives way when loaded', !a.boot && a.go.includes('PLANT') && a.text.includes('READY.'), a);

// 2. same session: not again
await send('Page.reload'); await sleep(500);
a = await state();
ok('once per session', !a.boot, a);

// 3. a key skips it
await fresh(); await send('Page.navigate', { url: base }); await sleep(500);
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'a', text: 'a' });
await sleep(100);
a = await state();
ok('a key skips it', !a.boot && a.go.includes('loading'), a);

// 4. reduced motion: no animation, lines at once
await fresh(); await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await send('Page.navigate', { url: base }); await sleep(400);
a = await state();
ok('reduced motion: still, all lines', a.boot && a.anim === 'none' && a.lines >= 6, a);
await send('Emulation.setEmulatedMedia', { features: [] });
await slow(false);

// 5. both ROM sets load and the page becomes ready (no loading screen: ?noboot)
for (const q of ['?noboot', '?noboot&roms=original']) {
  await send('Page.navigate', { url: base + q }); await sleep(2500);
  a = await state();
  ok('ready with ' + (q.includes('original') ? 'Commodore ROMs' : 'Open ROMs'), !a.boot && a.go.includes('PLANT'), { go: a.go });
}

// 6. phone width: no sideways scroll, with the loading screen up
await fresh(); await slow(true);
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 1, mobile: true });
await send('Page.navigate', { url: base }); await sleep(900);
a = await state();
ok('phone width', a.boot && a.scrollW <= 390, { scrollW: a.scrollW, boot: a.boot });
const png2 = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(shot.replace('.png', '-phone.png'), Buffer.from(png2.result.data, 'base64'));

console.log('page errors:', errors.length ? errors : 'none');
ws.close(); chrome.kill(); process.exit(process.exitCode || 0);
