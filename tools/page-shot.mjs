// Full-page screenshot of a page in headless Chrome, at a given width.
// Usage: node tools/page-shot.mjs <url> <out.png> <temp-profile-dir> <width> [eval-before-shot]
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const [url, out, prof, w, pre] = process.argv.slice(2);
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ['--headless=new', '--remote-debugging-port=9336', '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let t;
for (let i = 0; i < 50 && !t; i++) { await sleep(200); try { t = (await (await fetch('http://127.0.0.1:9336/json')).json()).find(x => x.type === 'page'); } catch {} }
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pend = {}; const errors = [];
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.text); };
const send = (method, params = {}) => new Promise(r => { pend[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
const ev = async e => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: +w, height: 900, deviceScaleFactor: 1, mobile: +w < 600 });
await send('Page.navigate', { url }); await sleep(2000);
if (pre) { await ev(pre); await sleep(500); }
const h = await ev('document.documentElement.scrollHeight');
const sw = await ev('document.documentElement.scrollWidth');
const png = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: +w, height: h, scale: +w < 600 ? 1 : 0.7 } });
fs.writeFileSync(out, Buffer.from(png.result.data, 'base64'));
console.log(`height ${h}, scrollWidth ${sw}, errors: ${errors.length ? errors.join('; ') : 'none'}`);
ws.close(); chrome.kill(); process.exit(0);
